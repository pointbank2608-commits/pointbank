begin;

lock table public.homework_seat_plans, public.homework_seat_students in share row exclusive mode;

-- Callers hold the academy's plan lock. Only move occupied slots into holes,
-- so the unique constraint holds throughout and student IDs never change.
create function public.fit_homework_seats(p_academy uuid, p_capacity int, p_old_limit int)
returns void language sql set search_path='' as $$
  with holes as (
    select i, row_number() over(order by i) as n
    from generate_series(1,p_capacity) i
    where not exists (select 1 from public.homework_seat_students
                      where academy_id=p_academy and slot=i)
  ), moves as (
    select student_id, row_number() over(order by slot) as n
    from public.homework_seat_students
    where academy_id=p_academy and slot between p_capacity+1 and p_old_limit
  )
  update public.homework_seat_students a set slot=h.i
  from moves m join holes h using(n)
  where a.academy_id=p_academy and a.student_id=m.student_id
$$;
revoke all on function public.fit_homework_seats(uuid,int,int) from public,anon,authenticated;
grant execute on function public.fit_homework_seats(uuid,int,int) to service_role;

-- Clear old archived assignments, and release future ones in the archive transaction.
delete from public.homework_seat_students a using public.students s
where a.student_id=s.id and s.archived_at is not null;
-- Repair previously scheduled reductions before any more assignments are made.
select public.fit_homework_seats(p.academy_id,p.renewal_seats,p.seats)
from public.homework_seat_plans p where p.seats>p.renewal_seats;
create function public.release_archived_homework_seat() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from public.homework_seat_students where academy_id=new.academy_id and student_id=new.id;
  return new;
end $$;
create trigger release_archived_homework_seat after update of archived_at on public.students
for each row when (old.archived_at is null and new.archived_at is not null)
execute function public.release_archived_homework_seat();

-- Older roster clients and staff without billing permissions can withdraw a
-- student too. Keep the prepaid capacity and the student's original records.
create function public.archive_seat_plan_student() returns trigger language plpgsql
security definer set search_path='' as $$
begin
  if pg_trigger_depth()=1 and exists(select 1 from public.homework_seat_plans where academy_id=old.academy_id) then
    update public.students set archived_at=coalesce(archived_at,now()) where id=old.id;
    return null;
  end if;
  return old;
end $$;
create trigger seat_plan_archive_student before delete on public.students
for each row execute function public.archive_seat_plan_student();

create or replace function public.manage_homework_seats(p_action text,p_student uuid default null,p_count integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare plan public.homework_seat_plans; free_slot int;
begin
  select s.* into strict plan from public.homework_seat_plans s join public.profiles p using (academy_id)
    where p.id=auth.uid() and p.role='owner' for update of s;
  if (now() at time zone 'Asia/Seoul')::date not between plan.period_start and plan.period_end-1 then
    raise exception 'seat_cycle_expired';
  end if;
  if p_action='renewal' then
    if p_count is null or p_count not between 0 and plan.seats then raise exception 'invalid_seat_count'; end if;
    if exists(select 1 from public.homework_seat_orders where academy_id=plan.academy_id and status='pending')
      or exists(select 1 from public.subscription_period_prices where academy_id=plan.academy_id and due_date=plan.period_end)
      then raise exception 'pending_checkout'; end if;
    if p_count < plan.renewal_seats then
      if p_count < (select count(*) from public.homework_seat_students
                    where academy_id=plan.academy_id and slot<=plan.renewal_seats)
        then raise exception 'seat_in_use'; end if;
      perform public.fit_homework_seats(plan.academy_id,p_count,plan.renewal_seats);
    end if;
    update public.homework_seat_plans set renewal_seats=p_count where academy_id=plan.academy_id;
  elsif p_action='release' then
    delete from public.homework_seat_students where academy_id=plan.academy_id and student_id=p_student;
  elsif p_action in ('assign','assign_period') then
    perform 1 from public.students where id=p_student and academy_id=plan.academy_id and archived_at is null for update;
    if not found then raise exception 'seat_unavailable'; end if;
    select min(i) into free_slot from generate_series(1,plan.seats) i
      where not exists(select 1 from public.homework_seat_students where academy_id=plan.academy_id and slot=i);
    if free_slot is null then raise exception 'seat_unavailable'; end if;
    if (free_slot>plan.renewal_seats) <> (p_action='assign_period') then raise exception 'seat_terms_changed'; end if;
    insert into public.homework_seat_students(academy_id,student_id,slot) values(plan.academy_id,p_student,free_slot);
  else raise exception 'invalid_seat_action'; end if;
end $$;

create function public.change_roster_homework_seat(p_academy uuid,p_student uuid,p_action text,p_target uuid,
  p_expected_slot int,p_expected_renewal int,p_period_end date)
returns void language plpgsql security definer set search_path='' as $$
declare plan public.homework_seat_plans; previous_slot int;
begin
  select s.* into strict plan from public.homework_seat_plans s join public.profiles p using (academy_id)
    where p.id=auth.uid() and p.role='owner' and s.academy_id=p_academy for update of s;
  if plan.renewal_seats is distinct from p_expected_renewal or plan.period_end is distinct from p_period_end
    then raise exception 'seat_terms_changed'; end if;
  if p_action='reduce_empty' then
    perform public.manage_homework_seats('renewal',null,plan.renewal_seats-1);
    return;
  end if;
  perform 1 from public.students where id=p_student and academy_id=plan.academy_id and archived_at is null for update;
  if not found then raise exception 'student_inactive'; end if;
  select slot into previous_slot from public.homework_seat_students where academy_id=plan.academy_id and student_id=p_student;
  if previous_slot is distinct from p_expected_slot then raise exception 'seat_terms_changed'; end if;
  if p_action in ('assign','assign_period') then
    perform public.manage_homework_seats(p_action,p_student,null);
    return;
  elsif p_action='transfer' then
    if (now() at time zone 'Asia/Seoul')::date not between plan.period_start and plan.period_end-1
      then raise exception 'seat_cycle_expired'; end if;
    if previous_slot is null or p_target=p_student then raise exception 'seat_unavailable'; end if;
    perform 1 from public.students where id=p_target and academy_id=plan.academy_id and archived_at is null for update;
    if not found then raise exception 'seat_unavailable'; end if;
    update public.homework_seat_students set student_id=p_target where academy_id=plan.academy_id and student_id=p_student;
  elsif p_action='reduce' then
    if previous_slot is null or previous_slot>plan.renewal_seats then raise exception 'seat_terms_changed'; end if;
    delete from public.homework_seat_students where academy_id=plan.academy_id and student_id=p_student;
    perform public.manage_homework_seats('renewal',null,plan.renewal_seats-1);
  elsif p_action is distinct from 'keep' then raise exception 'invalid_seat_action';
  end if;
  update public.students set archived_at=now() where id=p_student and academy_id=plan.academy_id;
end $$;
revoke all on function public.change_roster_homework_seat(uuid,uuid,text,uuid,int,int,date) from public,anon;
grant execute on function public.change_roster_homework_seat(uuid,uuid,text,uuid,int,int,date) to authenticated;

-- Return one consistent snapshot, including academy-wide transfer candidates.
create function public.homework_seat_roster() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('plan',to_jsonb(p),'students',coalesce((
    select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'className',c.name,'slot',a.slot) order by s.name,c.name,s.id)
    from public.students s left join public.classes c on c.id=s.class_id
    left join public.homework_seat_students a on a.student_id=s.id and a.academy_id=p.academy_id
    where s.academy_id=p.academy_id and s.archived_at is null
  ),'[]'::jsonb))
  from public.homework_seat_plans p where p.academy_id=public.my_academy_id() and public.is_owner()
$$;
revoke all on function public.homework_seat_roster() from public,anon;
grant execute on function public.homework_seat_roster() to authenticated;

commit;
