begin;

-- NULL identifies pre-existing agreements, including the payment review tenant.
alter table public.homework_seat_plans
  add column tier text check (tier in ('standard','pro')),
  add column teacher_seats integer not null default 0 check (teacher_seats between 0 and 10000),
  add column ai_pages integer not null default 0 check (ai_pages >= 0),
  add column awaiting_first_charge boolean not null default false;
alter table public.homework_seat_orders
  add column seat_kind text not null default 'student' check (seat_kind in ('student','teacher')),
  add column ai_grant integer not null default 0 check (ai_grant >= 0);

create function public.teacher_monthly_price(t text) returns integer language sql immutable
as $$ select case when t='pro' then 14900 else 9900 end $$;
create function public.teacher_monthly_pages(t text) returns integer language sql immutable
as $$ select case t when 'pro' then 200 when 'standard' then 20 else 0 end $$;
create function public.seat_monthly_total(p public.homework_seat_plans, students integer)
returns integer language sql immutable as $$
  select public.teacher_monthly_price(p.tier)*(1+p.teacher_seats)+4900*students
$$;

-- Authenticated callers cannot invoke the order or settlement functions directly.
create function public.open_teacher_seat_order(p_academy uuid,p_owner uuid,p_quantity int,
  p_today_total int,p_next_total int,p_end date,p_channel text,p_store text,p_ai int)
returns public.homework_seat_orders language plpgsql set search_path='' as $$
declare p public.homework_seat_plans; o public.homework_seat_orders;
  today date:=(now() at time zone 'Asia/Seoul')::date; days int; remaining int; amount int; pages int;
begin
  select * into strict p from public.homework_seat_plans where academy_id=p_academy for update;
  if p.tier is null or p.awaiting_first_charge or p.period_end is distinct from p_end or
    today not between p.period_start and p_end-1 or p_quantity is null or p_quantity not between 1 and 10000-p.teacher_seats
    or not exists(select from public.profiles where id=p_owner and role='owner' and academy_id=p_academy)
    or not exists(select from public.academies where id=p_academy and plan='paid' and plan_status='active' and next_billing_at=p_end)
    or exists(select from public.subscription_period_prices where academy_id=p_academy and due_date=p_end)
    then raise exception 'quote_changed'; end if;
  days:=p_end-p.period_start; remaining:=p_end-today;
  amount:=round(public.teacher_monthly_price(p.tier)::numeric*p_quantity*remaining/days);
  pages:=floor(public.teacher_monthly_pages(p.tier)::numeric*p_quantity*remaining/days);
  if amount is distinct from p_today_total or pages is distinct from p_ai or p_next_total is distinct from
    public.seat_monthly_total(p,p.renewal_seats)+public.teacher_monthly_price(p.tier)*p_quantity then raise exception 'quote_changed'; end if;
  select * into o from public.homework_seat_orders where academy_id=p_academy and status='pending';
  if found then
    if o.seat_kind='teacher' and o.owner_id=p_owner and o.quantity=p_quantity and o.quote_day=today
      and o.period_end=p_end and o.total=amount and o.next_total=p_next_total and o.ai_grant=pages
      and o.channel_key=p_channel and o.store_id=p_store then return o; end if;
    raise exception 'pending_checkout';
  end if;
  insert into public.homework_seat_orders(academy_id,owner_id,quote_day,period_end,quantity,total,next_total,
    seats_before,next_before,channel_key,store_id,seat_kind,ai_grant)
    values(p_academy,p_owner,today,p_end,p_quantity,amount,p_next_total,p.teacher_seats,p.renewal_seats,p_channel,p_store,'teacher',pages)
    returning * into o;
  return o;
end $$;
revoke all on function public.open_teacher_seat_order(uuid,uuid,int,int,int,date,text,text,int) from public,anon,authenticated;
grant execute on function public.open_teacher_seat_order(uuid,uuid,int,int,int,date,text,text,int) to service_role;

alter function public.settle_homework_seat_order(uuid,text) rename to settle_student_seat_order;
revoke all on function public.settle_student_seat_order(uuid,text) from service_role;
create function public.settle_homework_seat_order(p_id uuid,p_result text) returns text
language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans; o public.homework_seat_orders; aid uuid; outcome text;
begin
  select academy_id into strict aid from public.homework_seat_orders where id=p_id;
  select * into strict p from public.homework_seat_plans where academy_id=aid for update;
  select * into strict o from public.homework_seat_orders where id=p_id for update;
  if o.seat_kind='student' then return public.settle_student_seat_order(p_id,p_result); end if;
  if o.status='needs_review' or (o.status='applied' and p_result='paid') then return o.status; end if;
  outcome:='needs_review';
  if p_result='failed' and o.status in ('pending','failed') then outcome:='failed';
  elsif p_result='paid' and o.status='pending' and p.period_end=o.period_end and p.teacher_seats=o.seats_before
    and p.renewal_seats=o.next_before and (now() at time zone 'Asia/Seoul')::date<p.period_end
    and not exists(select from public.subscription_period_prices where academy_id=aid and due_date=p.period_end)
    and exists(select from public.academies where id=aid and plan='paid' and plan_status='active' and next_billing_at=p.period_end) then
    update public.homework_seat_plans set teacher_seats=teacher_seats+o.quantity,ai_pages=ai_pages+o.ai_grant where academy_id=aid;
    outcome:='applied';
  end if;
  update public.homework_seat_orders set status=outcome where id=p_id;
  return outcome;
end $$;
revoke all on function public.settle_homework_seat_order(uuid,text) from public,anon;
grant execute on function public.settle_homework_seat_order(uuid,text) to service_role;
revoke all on function public.settle_homework_seat_order(uuid,text) from authenticated;

create function public.check_teacher_capacity() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans;
begin
  if new.role <> 'teacher' then return new; end if;
  if tg_op='UPDATE' and old.role='teacher' and old.academy_id=new.academy_id then return new; end if;
  select * into p from public.homework_seat_plans where academy_id=new.academy_id for update;
  if p.tier is not null and exists(select from public.academies where id=new.academy_id and plan='paid') and (select count(*) from public.profiles where academy_id=new.academy_id and role='teacher')>=p.teacher_seats then
    raise exception '선생님 자리를 먼저 추가해 주세요.';
  end if;
  return new;
end $$;
create trigger teacher_capacity before insert or update of role,academy_id on public.profiles
for each row execute function public.check_teacher_capacity();

create or replace function public.open_homework_seat_order_172(p_academy uuid,p_owner uuid,p_quantity integer,p_today_total integer,
  p_next_total integer,p_end date,p_channel text,p_store text,p_student uuid default null)
returns public.homework_seat_orders language plpgsql set search_path='' as $$
declare plan public.homework_seat_plans; ord public.homework_seat_orders; today date := (now() at time zone 'Asia/Seoul')::date; amount integer;
begin
  select * into strict plan from public.homework_seat_plans where academy_id=p_academy for update;
  if not exists(select 1 from public.profiles where id=p_owner and role='owner' and academy_id=p_academy) then raise exception 'owner_required'; end if;
  if not plan.reviewer and not exists(select 1 from public.academies a where a.id=p_academy and a.plan_status='active'
      and a.plan='paid' and a.next_billing_at=plan.period_end) then raise exception 'inactive_subscription'; end if;
  amount := public.homework_seat_quote(plan,p_quantity,today);
  if plan.awaiting_first_charge or amount is null or amount is distinct from p_today_total or plan.period_end is distinct from p_end
     or plan.seats+p_quantity>10000 or p_next_total is distinct from public.seat_monthly_total(plan,plan.renewal_seats+p_quantity)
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
    if ord.seat_kind='student' and ord.target_student_id is not distinct from p_student and ord.owner_id=p_owner and ord.quantity=p_quantity and ord.total=amount and ord.next_total=p_next_total and
       ord.quote_day=today and ord.period_end=p_end and ord.channel_key=p_channel and ord.store_id=p_store then return ord; end if;
    raise exception 'pending_checkout';
  end if;
  insert into public.homework_seat_orders(academy_id,owner_id,quote_day,period_end,quantity,total,next_total,seats_before,next_before,channel_key,store_id,target_student_id)
    values(p_academy,p_owner,today,p_end,p_quantity,amount,p_next_total,plan.seats,plan.renewal_seats,p_channel,p_store,p_student) returning * into ord;
  return ord;
end $$;

create or replace function public.hw_dispatch_quote(d public.homework_seat_dispatches,p public.homework_seat_plans)
returns jsonb language plpgsql stable set search_path='' as $$
declare held int; available int; needed int; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if (select count(*) from public.students where id=any(d.recipients) and academy_id=d.academy_id
      and class_id=d.class_id and archived_at is null)<>cardinality(d.recipients) then raise exception 'roster_changed'; end if;
  select count(*) filter(where student_id=any(d.recipients)), p.seats-count(*) into held,available
    from public.homework_seat_students where academy_id=p.academy_id;
  needed:=greatest(0,cardinality(d.recipients)-held-available);
  return jsonb_build_object('id',d.id,'title',d.draft->>'title','state',d.state,'count',cardinality(d.recipients),
    'held',held,'free',least(available,cardinality(d.recipients)-held),'needed',needed,'end',p.period_end,
    'todayTotal',case when needed=0 then 0 else public.homework_seat_quote(p,needed,today) end,
    'nextTotal',public.seat_monthly_total(p,p.renewal_seats+needed));
end $$;

create or replace function public.freeze_homework_seat_renewal() returns trigger language plpgsql set search_path='' as $$
declare plan public.homework_seat_plans;
begin
  select * into plan from public.homework_seat_plans where academy_id=new.academy_id for update;
  if found and not plan.reviewer then
    if plan.period_end<>new.due_date then raise exception 'seat_cycle_mismatch'; end if;
    new.student_count:=plan.renewal_seats;
    new.amount_krw:=public.seat_monthly_total(plan,plan.renewal_seats);
  end if;
  return new;
end $$;

create or replace function public.advance_homework_seat_period() returns trigger language plpgsql set search_path='' as $$
declare renewed integer;
begin
  if new.status='success' then
    update public.homework_seat_plans as p set awaiting_first_charge=false, ai_pages=public.teacher_monthly_pages(tier)*(teacher_seats+1), period_start=new.period_start,period_end=new.period_end,
      seats=renewal_seats where academy_id=new.academy_id and not reviewer and period_end=new.period_start
      and new.amount_krw=public.seat_monthly_total(p,p.renewal_seats) returning seats into renewed;
    if found then
      delete from public.homework_seat_students where academy_id=new.academy_id and slot>renewed;
    end if;
  end if;
  return new;
end $$;

create table public.subscription_tier_consents(
  id uuid primary key default gen_random_uuid(), academy_id uuid not null references public.academies on delete cascade,
  owner_id uuid not null, tier text not null, teacher_count int not null, student_count int not null,
  monthly_amount int not null, first_charge_on date not null, agreed_at timestamptz not null default now()
);
alter table public.subscription_tier_consents enable row level security;
revoke all on public.subscription_tier_consents from public,anon,authenticated;
grant select on public.subscription_tier_consents to service_role;

create function public.activate_tier_subscription(p_academy_id uuid,p_billing_key text,p_first_charge_on date,
 p_next_charge_on date,p_student_count int,p_amount_krw int,p_paid_payment_id text,p_tier text,p_teacher_count int,p_owner uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Seoul')::date;
begin
  perform 1 from public.academies where id=p_academy_id for update;
  if p_tier not in ('standard','pro') or p_student_count not between 0 and 10000 or p_teacher_count not between 1 and 10001
    or p_amount_krw <> public.teacher_monthly_price(p_tier)*p_teacher_count+4900*p_student_count
    or not exists(select from public.profiles where id=p_owner and academy_id=p_academy_id and role='owner')
    then raise exception 'quote_changed'; end if;
  if exists(select from public.academies where id=p_academy_id and plan='paid' and next_billing_at is not null) then
    return exists(select from public.billing_history where academy_id=p_academy_id and portone_payment_id=p_paid_payment_id and status='success');
  end if;
  insert into public.homework_seat_plans(academy_id,period_start,period_end,seats,renewal_seats,consent_by,consent_at,
    tier,teacher_seats,ai_pages,awaiting_first_charge)
    values(p_academy_id,case when p_paid_payment_id is null then least(today,p_first_charge_on-1) else p_first_charge_on end,
      p_next_charge_on,p_student_count,p_student_count,p_owner,now(),p_tier,p_teacher_count-1,
      public.teacher_monthly_pages(p_tier)*p_teacher_count,p_paid_payment_id is null)
    on conflict (academy_id) do update set tier=excluded.tier,seats=excluded.seats,renewal_seats=excluded.renewal_seats,
      period_start=excluded.period_start,period_end=excluded.period_end,consent_by=excluded.consent_by,consent_at=excluded.consent_at,
      teacher_seats=excluded.teacher_seats,ai_pages=excluded.ai_pages,awaiting_first_charge=excluded.awaiting_first_charge
    where homework_seat_plans.tier is not null and not homework_seat_plans.reviewer;
  if not found then raise exception 'existing_agreement'; end if;
  delete from public.homework_seat_students where academy_id=p_academy_id;
  insert into public.homework_seat_students(academy_id,student_id,slot)
    select p_academy_id,id,row_number() over(order by id) from public.students
    where academy_id=p_academy_id and archived_at is null order by id limit p_student_count;
  insert into public.subscription_tier_consents(academy_id,owner_id,tier,teacher_count,student_count,monthly_amount,first_charge_on)
    values(p_academy_id,p_owner,p_tier,p_teacher_count,p_student_count,p_amount_krw,p_first_charge_on);
  return public.activate_monthly_subscription(p_academy_id,p_billing_key,p_first_charge_on,p_next_charge_on,p_student_count,p_amount_krw,p_paid_payment_id);
end $$;
revoke all on function public.activate_tier_subscription(uuid,text,date,date,int,int,text,text,int,uuid) from public,anon,authenticated;
grant execute on function public.activate_tier_subscription(uuid,text,date,date,int,int,text,text,int,uuid) to service_role;

create function public.snapshot_tier_price() returns trigger language plpgsql set search_path='' as $$
declare p public.homework_seat_plans;
begin
  select * into p from public.homework_seat_plans where academy_id=new.academy_id;
  if p.tier is not null and new.amount_krw=public.seat_monthly_total(p,new.student_count) then
    new.billed_student_count:=new.student_count;
    new.base_amount_krw:=public.teacher_monthly_price(p.tier)*(1+p.teacher_seats);
    new.student_unit_amount_krw:=4900;
    new.price_snapshot_source:='recorded';
  end if;
  return new;
end $$;
create trigger billing_before_breakdown before insert on public.billing_history for each row execute function public.snapshot_tier_price();

-- Only the extraction service can spend or release an academy's page allowance.
create table public.vocab_page_reservations (
  request_id uuid primary key, academy_id uuid not null references public.academies on delete cascade,
  period_start date not null, requested int not null check(requested between 1 and 6),
  delivered int check(delivered between 0 and requested), created_at timestamptz not null default now()
);
create index vocab_usage_by_period on public.vocab_page_reservations(academy_id,period_start);
alter table public.vocab_page_reservations enable row level security;
revoke all on public.vocab_page_reservations from public,anon,authenticated;

create function public.tier_vocab_scan_available(p_academy_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select p_academy_id=public.my_academy_id() and public.is_staff() and exists(
    select from public.homework_seat_plans p join public.academies a on a.id=p.academy_id
    where a.id=p_academy_id and a.plan='paid' and p.tier is not null and not p.awaiting_first_charge
      and (now() at time zone 'Asia/Seoul')::date >= p.period_start
      and (now() at time zone 'Asia/Seoul')::date < p.period_end)
$$;
revoke all on function public.tier_vocab_scan_available(uuid) from public,anon;
grant execute on function public.tier_vocab_scan_available(uuid) to authenticated;

create function public.reserve_vocab_pages(p_academy uuid,p_request uuid,p_pages int) returns boolean
language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans; used int;
begin
  select * into p from public.homework_seat_plans where academy_id=p_academy for update;
  if p.tier is null then return true; end if;
  if p_pages not between 1 and 6 or p.awaiting_first_charge or
    (now() at time zone 'Asia/Seoul')::date not between p.period_start and p.period_end-1 or
    not exists(select from public.academies where id=p_academy and plan='paid') then return false; end if;
  select coalesce(sum(coalesce(delivered,requested)),0) into used from public.vocab_page_reservations
    where academy_id=p_academy and period_start=p.period_start
      and (delivered is not null or created_at>now()-interval '30 minutes');
  if used+p_pages>p.ai_pages then return false; end if;
  insert into public.vocab_page_reservations(request_id,academy_id,period_start,requested)
    values(p_request,p_academy,p.period_start,p_pages);
  return true;
end $$;
create function public.finish_vocab_scan(p_request uuid,p_delivered int) returns void
language sql security definer set search_path='' as $$
  update public.vocab_page_reservations set delivered=p_delivered where request_id=p_request and delivered is null
$$;
revoke all on function public.reserve_vocab_pages(uuid,uuid,int),public.finish_vocab_scan(uuid,int) from public,anon,authenticated;
grant execute on function public.reserve_vocab_pages(uuid,uuid,int),public.finish_vocab_scan(uuid,int) to service_role;

-- A tier student uses one paid seat from registration until withdrawal.
create function public.assign_registered_tier_student() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans; slot_number int;
begin
  if new.archived_at is not null or (tg_op='UPDATE' and old.academy_id=new.academy_id and old.archived_at is null) then return new; end if;
  select plan.* into p from public.homework_seat_plans plan join public.academies a on a.id=plan.academy_id
    where a.id=new.academy_id and a.plan='paid' and a.next_billing_at is not null and plan.tier is not null for update of plan;
  if not found then return new; end if;
  select min(i) into slot_number from generate_series(1,p.renewal_seats) i
    where not exists(select from public.homework_seat_students where academy_id=p.academy_id and slot=i);
  if slot_number is null then raise exception 'paid_student_seat_required'; end if;
  insert into public.homework_seat_students(academy_id,student_id,slot) values(p.academy_id,new.id,slot_number);
  return new;
end $$;
create trigger assign_registered_tier_student after insert or update of archived_at,academy_id on public.students
for each row execute function public.assign_registered_tier_student();

create or replace function public.manage_homework_seats(p_action text,p_student uuid default null,p_count integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare plan public.homework_seat_plans; free_slot int;
begin
  select s.* into strict plan from public.homework_seat_plans s join public.profiles p using (academy_id)
    where p.id=auth.uid() and p.role='owner' for update of s;
  if (now() at time zone 'Asia/Seoul')::date not between plan.period_start and plan.period_end-1 then
    raise exception 'seat_cycle_expired';
  end if;
  if plan.tier is not null and p_action='release' then raise exception 'withdraw_student_first'; end if;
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

-- An add-student form may only buy the shortfall it actually displayed.
create function public.open_registration_seat_order(p_academy uuid,p_owner uuid,p_quantity int,p_today_total int,
 p_next_total int,p_end date,p_channel text,p_store text) returns public.homework_seat_orders
language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans;
begin
  select * into strict p from public.homework_seat_plans where academy_id=p_academy for update;
  if p.tier is null or p_quantity<>1 or p.renewal_seats>(select count(*) from public.homework_seat_students
    where academy_id=p_academy and slot<=p.renewal_seats) then raise exception 'roster_changed'; end if;
  return public.open_homework_seat_order(p_academy,p_owner,p_quantity,p_today_total,p_next_total,p_end,p_channel,p_store,null,null);
end $$;
revoke all on function public.open_registration_seat_order(uuid,uuid,int,int,int,date,text,text) from public,anon,authenticated;
grant execute on function public.open_registration_seat_order(uuid,uuid,int,int,int,date,text,text) to service_role;
commit;
