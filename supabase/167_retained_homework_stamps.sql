begin;
set local lock_timeout='5s';

-- These calendar records outlive an assignment. Student/academy deletion still removes them.
create table public.homework_retained_stamps (
  assignment_id uuid not null,
  student_id uuid not null references public.students(id) on delete cascade,
  academy_id uuid not null references public.academies(id) on delete cascade,
  class_id uuid,
  assigned boolean not null,
  title text not null,
  marked_at timestamptz not null,
  kind text not null check (kind in ('done','missing')),
  revision integer not null default 0,
  edited_by uuid,
  primary key (assignment_id,student_id)
);
create index homework_retained_student_day on public.homework_retained_stamps(student_id,marked_at);
alter table public.homework_retained_stamps enable row level security;
revoke all on public.homework_retained_stamps from public,anon,authenticated;

create function public.hw_retain_closed_stamps() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  insert into homework_retained_stamps(assignment_id,student_id,academy_id,class_id,assigned,title,marked_at,kind)
  select distinct on (r.student_id) old.id,r.student_id,old.academy_id,old.class_id,t.student_id is not null,
    old.title,r.marked_at,r.kind
  from (
    select student_id,finished_at as marked_at,'done' as kind from homework_attempts
    where assignment_id=old.id and finished_at is not null
    union all
    select student_id,marked_at,'missing' from homework_missing_stamps where assignment_id=old.id
  ) r
  join students s on s.id=r.student_id and s.academy_id=old.academy_id
  join academies a on a.id=s.academy_id
  left join homework_assignment_targets t on t.assignment_id=old.id and t.student_id=r.student_id
  order by r.student_id,r.kind,r.marked_at;
  return old;
end $$;
create trigger retain_closed_homework_stamps before delete on public.homework_assignments
for each row when (old.closed_at is not null) execute function public.hw_retain_closed_stamps();

create function public.hw_retained_calendar(p_student uuid,p_from date,p_to date,p_view text) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
  select coalesce(jsonb_agg(jsonb_build_object('day',(r.marked_at at time zone 'Asia/Seoul')::date,
    'kind',r.kind,'title',r.title) || case when p_view='staff' then
    jsonb_build_object('retainedId',r.assignment_id,'revision',r.revision) else '{}'::jsonb end
    order by r.marked_at,r.assignment_id),'[]')
  from homework_retained_stamps r join students s on s.id=r.student_id and s.academy_id=r.academy_id
  left join parent_class_channels c on c.class_id=s.class_id
  left join parent_class_channels origin on origin.class_id=r.class_id
  cross join lateral (select case r.kind when 'done' then 'completed' else 'overdue' end as channel) k
  where r.student_id=p_student and r.marked_at>=p_from::timestamp at time zone 'Asia/Seoul'
    and r.marked_at<(p_to+1)::timestamp at time zone 'Asia/Seoul'
    and (p_view<>'parent' or (r.assigned and s.archived_at is null and academy_feature(r.academy_id,'homework')
      and (parent_channels(s.class_id)->>k.channel)::boolean
      and r.marked_at>=coalesce((c.enabled_since->>k.channel)::timestamptz,'-infinity')
      and (r.kind<>'missing' or ((parent_channels(r.class_id)->>'overdue')::boolean
        and r.marked_at>=coalesce((origin.enabled_since->>'overdue')::timestamptz,'-infinity')))))
$$;

alter function public.staff_student_calendar(uuid,date,date) rename to staff_student_live_calendar;
create function public.staff_student_calendar(p_student uuid,p_from date,p_to date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare live jsonb:=staff_student_live_calendar(p_student,p_from,p_to);
begin
  return live || hw_retained_calendar(p_student,p_from,p_to,'staff');
end $$;

alter function public.parent_calendar(text,date,date) rename to parent_live_calendar;
create function public.parent_calendar(p_token text,p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare live jsonb:=parent_live_calendar(p_token,p_from,p_to);
begin
  return live || hw_retained_calendar((parent_resolve(p_token)).student_id,p_from,p_to,'parent');
end $$;

create or replace function public.student_stamps(p_token uuid,p_from date,p_to date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare done jsonb:=student_completed_stamps(p_token,p_from,p_to); sid uuid;
begin
  if jsonb_typeof(done)<>'array' then return done; end if;
  sid:=student_session_student(p_token);
  return done || hw_missing_calendar(sid,p_from,p_to) || hw_retained_calendar(sid,p_from,p_to,'student');
end $$;

create or replace function public.hw_teacher_missing_calendar(p_student uuid,p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  if not exists(select from students where id=p_student and academy_id=hw_staff_academy()) then raise exception 'not_found'; end if;
  return hw_missing_calendar(p_student,p_from,p_to) || hw_retained_calendar(p_student,p_from,p_to,'teacher_list');
end $$;

create function public.staff_edit_retained_stamp(p_student uuid,p_assignment uuid,p_revision int,p_kind text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform parent_staff_student(p_student);
  if p_kind is null or p_kind not in ('done','missing') then raise exception 'invalid_kind'; end if;
  update homework_retained_stamps set kind=p_kind,revision=revision+1,edited_by=auth.uid()
    where student_id=p_student and assignment_id=p_assignment and academy_id=my_academy_id() and revision=p_revision;
  if not found then raise exception 'stamp_changed'; end if;
end $$;

revoke all on function public.hw_retain_closed_stamps(),public.hw_retained_calendar(uuid,date,date,text),
  public.staff_student_live_calendar(uuid,date,date),public.parent_live_calendar(text,date,date),
  public.staff_student_calendar(uuid,date,date),public.parent_calendar(text,date,date),
  public.staff_edit_retained_stamp(uuid,uuid,int,text) from public,anon,authenticated;
grant execute on function public.staff_student_calendar(uuid,date,date),public.staff_edit_retained_stamp(uuid,uuid,int,text) to authenticated;
grant execute on function public.parent_calendar(text,date,date) to anon,authenticated;
notify pgrst,'reload schema';
commit;
