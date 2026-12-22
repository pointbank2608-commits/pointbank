-- Scheduled subscriptions only. Freeze the discount after freeze_seat_price, keep the
-- tariff gross, give charge-subscriptions the net amount and spend only on success.
begin;
alter table public.billing_history add column referral_credit_krw integer not null default 0
  check(referral_credit_krw in (0,5000));
create unique index referral_once_per_renewal on public.billing_history(academy_id,period_start)
  where status='success' and referral_credit_krw>0;
alter table public.billing_history drop constraint billing_price_breakdown_valid;
alter table public.billing_history add constraint billing_price_breakdown_valid check (
  (base_amount_krw is null and student_unit_amount_krw is null and billed_student_count is null and price_snapshot_source is null)
  or
  (base_amount_krw is not null and student_unit_amount_krw is not null and billed_student_count is not null
    and price_snapshot_source is not null and price_snapshot_source in ('recorded', 'reconstructed')
    and base_amount_krw >= 0 and student_unit_amount_krw >= 0
    and billed_student_count >= 0 and billed_student_count <= student_count
    and base_amount_krw::bigint + student_unit_amount_krw::bigint * billed_student_count = amount_krw + referral_credit_krw)
);


create function public.freeze_referral_credit() returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- The quote function holds the academy lock. All deployed monthly tariffs start at 9,900.
  if new.amount_krw>=9900 and exists(select from public.academies where id=new.academy_id and not is_test)
    and (select sum(amount) from public.referral_ledger where academy_id=new.academy_id)>=5000 then
    new.referral_credit_krw:=5000;
  end if;
  return new;
end $$;
create trigger renewal_referral_credit before insert on public.subscription_period_prices
  for each row execute function public.freeze_referral_credit();

create or replace function public.subscription_period_quote(p_academy uuid,p_due date)
returns table(student_count integer, amount_krw integer) language plpgsql set search_path='' as $$
declare n integer; lim integer;
begin
  perform 1 from public.academies where id=p_academy and next_billing_at=p_due and plan_status <> 'pending_cancel' for update;
  if not found then raise exception 'subscription_period_changed'; end if;
  select count(*) into n from public.students where academy_id=p_academy and archived_at is null;
  select student_price_limit into strict lim from public.academy_billing_keys where academy_id=p_academy;
  insert into public.subscription_period_prices(academy_id,due_date,student_count,amount_krw) values(p_academy,p_due,n,
    9900 + case when lim is null then 0 else least(n,lim)*4900 end) on conflict do nothing;
  return query select q.student_count,q.amount_krw-q.referral_credit_krw from public.subscription_period_prices q
    where q.academy_id=p_academy and q.due_date=p_due;
end $$;

-- Determine the credit from the frozen price, never from a client argument.
create function public.attach_referral_credit() returns trigger language plpgsql security definer set search_path='' as $$
begin
  new.referral_credit_krw:=coalesce((select q.referral_credit_krw from public.subscription_period_prices q
    where q.academy_id=new.academy_id and q.due_date=new.period_start and q.amount_krw-q.referral_credit_krw=new.amount_krw),0);
  return new;
end $$;
create trigger apply_referral_credit before insert on public.billing_history for each row execute function public.attach_referral_credit();

create function public.redeem_referral_credit() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='success' and new.referral_credit_krw>0 then
    insert into public.referral_ledger(academy_id,kind,payment_id,amount)
      values(new.academy_id,'spend',new.portone_payment_id,-new.referral_credit_krw);
  end if;
  return new;
end $$;
create trigger redeem_referral_credit after insert on public.billing_history for each row execute function public.redeem_referral_credit();
revoke all on function public.freeze_referral_credit(),public.attach_referral_credit(),public.redeem_referral_credit()
  from public,anon,authenticated;

-- Preserve seat progression and tariff snapshots (169 and 180) for discounted charges.
create or replace function public.advance_homework_seat_period() returns trigger language plpgsql set search_path='' as $$
declare renewed integer;
begin
  if new.status='success' then
    update public.homework_seat_plans as p set awaiting_first_charge=false, ai_pages=public.teacher_monthly_pages(tier)*(teacher_seats+1), period_start=new.period_start,period_end=new.period_end,
      seats=renewal_seats where academy_id=new.academy_id and not reviewer and period_end=new.period_start
      and (new.amount_krw + new.referral_credit_krw)=public.seat_monthly_total(p,p.renewal_seats) returning seats into renewed;
    if found then
      delete from public.homework_seat_students where academy_id=new.academy_id and slot>renewed;
    end if;
  end if;
  return new;
end $$;
create or replace function public.snapshot_tier_price() returns trigger language plpgsql set search_path='' as $$
declare p public.homework_seat_plans;
begin
  select * into p from public.homework_seat_plans where academy_id=new.academy_id;
  if p.tier is not null and (new.amount_krw + new.referral_credit_krw)=public.seat_monthly_total(p,new.student_count) then
    new.billed_student_count:=new.student_count;
    new.base_amount_krw:=public.teacher_monthly_price(p.tier)*(1+p.teacher_seats);
    new.student_unit_amount_krw:=4900;
    new.price_snapshot_source:='recorded';
  end if;
  return new;
end $$;
create or replace function public.snapshot_billing_price_breakdown()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.base_amount_krw is null and new.student_unit_amount_krw is null
     and new.billed_student_count is null and new.price_snapshot_source is null
     and (new.amount_krw + new.referral_credit_krw) >= 9900 and ((new.amount_krw + new.referral_credit_krw) - 9900) % 4900 = 0
     and ((new.amount_krw + new.referral_credit_krw) - 9900) / 4900 <= new.student_count then
    new.base_amount_krw := 9900;
    new.student_unit_amount_krw := 4900;
    new.billed_student_count := ((new.amount_krw + new.referral_credit_krw) - 9900) / 4900;
    new.price_snapshot_source := 'recorded';
  end if;
  return new;
end $$;

drop function public.admin_billing_history(uuid,integer);
create or replace function public.admin_billing_history(p_academy_id uuid default null, p_page integer default 0)
returns table (
  id uuid, academy_id uuid, academy_name text, owner_accounts text,
  billed_at timestamptz, period_start date, period_end date, student_count integer,
  amount_krw integer, status text, failure_reason text,
  base_amount_krw integer, student_unit_amount_krw integer, billed_student_count integer,
  price_snapshot_source text, referral_credit_krw integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.is_platform_admin() is not true then
    raise sqlstate '42501' using message = 'admin_required';
  end if;
  return query
    select h.id, h.academy_id, a.name, owners.accounts,
      h.billed_at, h.period_start, h.period_end, h.student_count,
      h.amount_krw, h.status, h.failure_reason,
      h.base_amount_krw, h.student_unit_amount_krw, h.billed_student_count, h.price_snapshot_source,h.referral_credit_krw
    from public.billing_history h join public.academies a on a.id = h.academy_id
    left join lateral (
      select string_agg(u.email::text, ', ' order by u.email) as accounts
      from public.profiles p join auth.users u on u.id = p.id
      where p.academy_id = h.academy_id and p.role = 'owner'
    ) owners on true
    where p_academy_id is null or h.academy_id = p_academy_id
    order by h.billed_at desc, h.id desc
    limit 50 offset greatest(0, least(coalesce(p_page, 0), 2000)) * 50;
end $$;
revoke all on function public.admin_billing_history(uuid, integer) from public, anon;
grant execute on function public.admin_billing_history(uuid, integer) to authenticated;

commit;
