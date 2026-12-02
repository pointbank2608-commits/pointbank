begin;

-- Only explicitly enrolled academies use seat billing. The review tenant has
-- a sample billing period and no billing key.
create table public.homework_seat_plans (
  academy_id uuid primary key references public.academies on delete cascade,
  period_start date not null,
  period_end date not null check (period_end > period_start),
  seats integer not null default 0 check (seats between 0 and 10000),
  renewal_seats integer not null default 0 check (renewal_seats between 0 and seats),
  reviewer boolean not null default false,
  consent_by uuid,
  consent_at timestamptz,
  check (reviewer or (consent_by is not null and consent_at is not null))
);
create table public.homework_seat_orders (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.homework_seat_plans,
  owner_id uuid not null,
  quote_day date not null,
  period_end date not null,
  quantity integer not null check(quantity between 1 and 10000),
  total integer not null check(total > 0),
  next_total integer not null,
  seats_before integer not null,
  next_before integer not null,
  channel_key text not null,
  store_id text not null,
  status text not null default 'pending' check(status in ('pending','applied','failed','needs_review')),
  created_at timestamptz not null default now()
);
create unique index homework_one_open_checkout on public.homework_seat_orders(academy_id) where status='pending';
create index homework_seat_orders_recent on public.homework_seat_orders(created_at desc);
alter table public.homework_seat_plans enable row level security;
alter table public.homework_seat_orders enable row level security;
revoke all on public.homework_seat_orders, public.homework_seat_plans from public, anon, authenticated;
grant select on public.homework_seat_orders, public.homework_seat_plans to authenticated;
grant all on public.homework_seat_orders, public.homework_seat_plans to service_role;
create policy seat_plan_read on public.homework_seat_plans for select to authenticated using (
  academy_id=public.my_academy_id() and public.is_owner() or public.is_platform_admin());
create policy seat_order_read on public.homework_seat_orders for select to authenticated using (
  academy_id=public.my_academy_id() and public.is_owner() or public.is_platform_admin());

create function public.homework_seat_quote(p_plan public.homework_seat_plans, p_qty integer, p_day date)
returns integer language sql immutable strict set search_path='' as $$
  select case when p_day >= p_plan.period_start and p_day < p_plan.period_end and p_qty between 1 and 10000
    then round(4900::numeric * p_qty * (p_plan.period_end-p_day) / (p_plan.period_end-p_plan.period_start))::integer end
$$;

create function public.open_homework_seat_order(p_academy uuid,p_owner uuid,p_quantity integer,p_today_total integer,
  p_next_total integer,p_end date,p_channel text,p_store text)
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
  select * into ord from public.homework_seat_orders where academy_id=p_academy and status='pending';
  if found then
    if ord.owner_id=p_owner and ord.quantity=p_quantity and ord.total=amount and ord.next_total=p_next_total and
       ord.quote_day=today and ord.period_end=p_end and ord.channel_key=p_channel and ord.store_id=p_store then return ord; end if;
    raise exception 'pending_checkout';
  end if;
  insert into public.homework_seat_orders(academy_id,owner_id,quote_day,period_end,quantity,total,next_total,seats_before,next_before,channel_key,store_id)
    values(p_academy,p_owner,today,p_end,p_quantity,amount,p_next_total,plan.seats,plan.renewal_seats,p_channel,p_store) returning * into ord;
  return ord;
end $$;

create function public.settle_homework_seat_order(p_id uuid,p_result text)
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
     and plan.renewal_seats=ord.next_before and (now() at time zone 'Asia/Seoul')::date < ord.period_end then
    update public.homework_seat_plans set seats=seats+ord.quantity,renewal_seats=renewal_seats+ord.quantity where academy_id=aid;
    update public.homework_seat_orders set status='applied' where id=p_id; return 'applied';
  end if;
  update public.homework_seat_orders set status='needs_review' where id=p_id;
  return 'needs_review';
end $$;
revoke all on function public.open_homework_seat_order(uuid,uuid,integer,integer,integer,date,text,text),
  public.settle_homework_seat_order(uuid,text) from public,anon,authenticated;
grant execute on function public.open_homework_seat_order(uuid,uuid,integer,integer,integer,date,text,text),
  public.settle_homework_seat_order(uuid,text) to service_role;

-- The existing renewal job freezes the quote, then records the verified charge.
create function public.freeze_homework_seat_renewal() returns trigger language plpgsql set search_path='' as $$
declare plan public.homework_seat_plans;
begin
  select * into plan from public.homework_seat_plans where academy_id=new.academy_id for update;
  if found and not plan.reviewer then
    if plan.period_end<>new.due_date then raise exception 'seat_cycle_mismatch'; end if;
    new.student_count:=plan.renewal_seats;
    new.amount_krw:=9900+4900*plan.renewal_seats;
  end if;
  return new;
end $$;
create trigger freeze_seat_price before insert on public.subscription_period_prices for each row execute function public.freeze_homework_seat_renewal();
create function public.advance_homework_seat_period() returns trigger language plpgsql set search_path='' as $$
begin
  if new.status='success' then
    update public.homework_seat_plans set period_start=new.period_start,period_end=new.period_end,
      seats=renewal_seats where academy_id=new.academy_id and not reviewer and period_end=new.period_start
      and new.amount_krw=9900+4900*renewal_seats;
    if found then
      delete from public.homework_seat_students where academy_id=new.academy_id and slot>(new.amount_krw-9900)/4900;
    end if;
  end if;
  return new;
end $$;
create trigger advance_seat_period after insert on public.billing_history for each row execute function public.advance_homework_seat_period();
create table public.homework_seat_students (
  academy_id uuid not null references public.homework_seat_plans on delete cascade,
  student_id uuid primary key references public.students on delete cascade,
  slot integer not null check(slot>0),
  unique(academy_id,slot)
);
alter table public.homework_seat_students enable row level security;
revoke all on public.homework_seat_students from public,anon,authenticated;
grant select on public.homework_seat_students to authenticated;
create policy owner_read_seat_students on public.homework_seat_students for select to authenticated
  using (academy_id=public.my_academy_id() and public.is_owner());
create function public.manage_homework_seats(p_action text,p_student uuid default null,p_count integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare plan public.homework_seat_plans; free_slot integer; today date:=(now() at time zone 'Asia/Seoul')::date;
begin
  select s.* into strict plan from public.homework_seat_plans s join public.profiles p using (academy_id)
    where p.id=auth.uid() and p.role='owner' for update of s;
  if today not between plan.period_start and plan.period_end-1 then raise exception 'seat_cycle_expired'; end if;
  delete from public.homework_seat_students a using public.students s where a.academy_id=plan.academy_id and a.student_id=s.id and s.archived_at is not null;
  if p_action='renewal' then
    if p_count is null or p_count not between 0 and plan.seats then raise exception 'invalid_seat_count'; end if;
    if exists(select 1 from public.homework_seat_orders where academy_id=plan.academy_id and status='pending') then raise exception 'pending_checkout'; end if;
    update public.homework_seat_plans set renewal_seats=p_count where academy_id=plan.academy_id;
  elsif p_action='release' then
    delete from public.homework_seat_students where academy_id=plan.academy_id and student_id=p_student;
  elsif p_action='assign' then
    select min(i) into free_slot from generate_series(1,plan.seats) i where not exists(
      select 1 from public.homework_seat_students where academy_id=plan.academy_id and slot=i);
    if free_slot is null or not exists(select 1 from public.students where id=p_student
      and academy_id=plan.academy_id and archived_at is null) then raise exception 'seat_unavailable'; end if;
    insert into public.homework_seat_students(academy_id,student_id,slot) values(plan.academy_id,p_student,free_slot);
  else raise exception 'invalid_seat_action'; end if;
end $$;
revoke all on function public.manage_homework_seats(text,uuid,integer) from public,anon;
grant execute on function public.manage_homework_seats(text,uuid,integer) to authenticated;

create function public.require_homework_seat() returns trigger language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
  select academy_id into aid from public.students where id=new.student_id;
  if exists(select 1 from public.homework_seat_plans where academy_id=aid)
     and not exists(select 1 from public.homework_seat_students where academy_id=aid and student_id=new.student_id)
     then raise exception '숙제를 배정하려면 학생에게 유료 숙제 자리를 먼저 배정해 주세요.'; end if;
  return new;
end $$;
create trigger require_homework_seat before insert or update of student_id on public.homework_assignment_targets
  for each row execute function public.require_homework_seat();
-- Preserve the approved roster limit for every pre-existing pricing agreement.
create or replace function public.guard_student_price_limit() returns trigger
language plpgsql security definer set search_path='' as $$
declare lim integer;
begin
  if new.archived_at is not null then return new; end if;
  if tg_op='UPDATE' then
    if old.academy_id=new.academy_id and old.archived_at is null then return new; end if;
  end if;
  perform 1 from public.academies where id=new.academy_id and plan='paid' and next_billing_at is not null for update;
  if found and not exists(select 1 from public.homework_seat_plans where academy_id=new.academy_id) then
    select student_price_limit into lim from public.academy_billing_keys where academy_id=new.academy_id;
    if lim is not null and (select count(*) from public.students where academy_id=new.academy_id and archived_at is null)>=lim then
      raise exception 'student_price_limit';
    end if;
  end if;
  return new;
end $$;
commit;
