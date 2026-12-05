begin;

-- Retain the purchase intent even if the student is archived or deleted.
alter table public.homework_seat_orders add column target_student_id uuid;
drop function public.open_homework_seat_order(uuid,uuid,integer,integer,integer,date,text,text);

create function public.open_homework_seat_order(p_academy uuid,p_owner uuid,p_quantity integer,p_today_total integer,
  p_next_total integer,p_end date,p_channel text,p_store text,p_student uuid default null)
returns public.homework_seat_orders language plpgsql set search_path='' as $$
declare plan public.homework_seat_plans; ord public.homework_seat_orders; today date := (now() at time zone 'Asia/Seoul')::date; amount integer;
begin
  select * into strict plan from public.homework_seat_plans where academy_id=p_academy for update;
  if not exists(select 1 from public.profiles where id=p_owner and role='owner' and academy_id=p_academy) then raise exception 'owner_required'; end if;
  if not plan.reviewer and not exists(select 1 from public.academies a where a.id=p_academy and a.plan_status='active'
      and a.plan='paid' and a.next_billing_at=plan.period_end) then raise exception 'inactive_subscription'; end if;
  amount := public.homework_seat_quote(plan,p_quantity,today);
  if amount is null or amount is distinct from p_today_total or plan.period_end is distinct from p_end
     or plan.seats+p_quantity>10000 or p_next_total is distinct from 9900+4900*(plan.renewal_seats+p_quantity)
     then raise exception 'quote_changed'; end if;
  if exists(select 1 from public.subscription_period_prices where academy_id=p_academy and due_date=p_end)
    then raise exception 'renewal_frozen'; end if;
  if p_student is not null then
    perform 1 from public.students where id=p_student and academy_id=p_academy and archived_at is null for update;
    if not found or p_quantity<>1
       or exists(select 1 from public.homework_seat_students where student_id=p_student)
       or (select count(*) from public.homework_seat_students where academy_id=p_academy)<>plan.seats
       then raise exception 'roster_changed'; end if;
    if exists(select 1 from public.homework_seat_orders where academy_id=p_academy and target_student_id=p_student and status='needs_review')
       then raise exception 'review_required'; end if;
  end if;
  select * into ord from public.homework_seat_orders where academy_id=p_academy and status='pending';
  if found then
    if ord.target_student_id is not distinct from p_student and ord.owner_id=p_owner and ord.quantity=p_quantity and ord.total=amount and ord.next_total=p_next_total and
       ord.quote_day=today and ord.period_end=p_end and ord.channel_key=p_channel and ord.store_id=p_store then return ord; end if;
    raise exception 'pending_checkout';
  end if;
  insert into public.homework_seat_orders(academy_id,owner_id,quote_day,period_end,quantity,total,next_total,seats_before,next_before,channel_key,store_id,target_student_id)
    values(p_academy,p_owner,today,p_end,p_quantity,amount,p_next_total,plan.seats,plan.renewal_seats,p_channel,p_store,p_student) returning * into ord;
  return ord;
end $$;

create or replace function public.settle_homework_seat_order(p_id uuid,p_result text)
returns text language plpgsql set search_path='' as $$
declare plan public.homework_seat_plans; ord public.homework_seat_orders; aid uuid;
begin
  select academy_id into strict aid from public.homework_seat_orders where id=p_id;
  select * into strict plan from public.homework_seat_plans where academy_id=aid for update;
  select * into strict ord from public.homework_seat_orders where id=p_id for update;
  if ord.status = 'needs_review' then return ord.status; end if;
  if p_result='paid' and ord.status='applied' then return ord.status; end if;
  if p_result='failed' and ord.status in ('failed','pending') then
    update public.homework_seat_orders set status='failed' where id=p_id; return 'failed';
  end if;
  if p_result='paid' and ord.status='pending' and plan.period_end=ord.period_end and plan.seats=ord.seats_before
     and plan.renewal_seats=ord.next_before and (now() at time zone 'Asia/Seoul')::date < ord.period_end
     and not exists(select 1 from public.subscription_period_prices where academy_id=aid and due_date=ord.period_end) then
    if ord.target_student_id is not null then
      perform 1 from public.students where id=ord.target_student_id and academy_id=aid and archived_at is null for update;
      if not found or exists(select 1 from public.homework_seat_students where student_id=ord.target_student_id) then
        update public.homework_seat_orders set status='needs_review' where id=p_id;
        return 'needs_review';
      end if;
      -- Keep any period-only occupant outside the new renewal boundary.
      if plan.renewal_seats < plan.seats then
        update public.homework_seat_students set slot=plan.seats+1
          where academy_id=aid and slot=plan.renewal_seats+1;
      end if;
      insert into public.homework_seat_students(academy_id,student_id,slot)
        values(aid,ord.target_student_id,plan.renewal_seats+1);
    end if;
    update public.homework_seat_plans set seats=seats+ord.quantity,renewal_seats=renewal_seats+ord.quantity where academy_id=aid;
    update public.homework_seat_orders set status='applied' where id=p_id; return 'applied';
  end if;
  update public.homework_seat_orders set status='needs_review' where id=p_id;
  return 'needs_review';
end $$;
revoke all on function public.open_homework_seat_order(uuid,uuid,integer,integer,integer,date,text,text,uuid),
  public.settle_homework_seat_order(uuid,text) from public,anon,authenticated;
grant execute on function public.open_homework_seat_order(uuid,uuid,integer,integer,integer,date,text,text,uuid),
  public.settle_homework_seat_order(uuid,text) to service_role;

commit;
