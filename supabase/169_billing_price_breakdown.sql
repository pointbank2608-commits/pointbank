begin;

alter table public.billing_history
  add column if not exists base_amount_krw integer,
  add column if not exists student_unit_amount_krw integer,
  add column if not exists billed_student_count integer,
  add column if not exists price_snapshot_source text;

alter table public.billing_history add constraint billing_price_breakdown_valid check (
  (base_amount_krw is null and student_unit_amount_krw is null and billed_student_count is null and price_snapshot_source is null)
  or
  (base_amount_krw is not null and student_unit_amount_krw is not null and billed_student_count is not null
    and price_snapshot_source is not null and price_snapshot_source in ('recorded', 'reconstructed')
    and base_amount_krw >= 0 and student_unit_amount_krw >= 0
    and billed_student_count >= 0 and billed_student_count <= student_count
    and base_amount_krw::bigint + student_unit_amount_krw::bigint * billed_student_count = amount_krw)
);

-- The first charge, renewals and failed attempts all insert billing_history.
-- Freeze the current tariff using the amount actually recorded for this attempt.
-- student_count remains the roster snapshot. The charged count can be smaller
-- because subscription_period_quote applies the customer's approved price limit.
create or replace function public.snapshot_billing_price_breakdown()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.base_amount_krw is null and new.student_unit_amount_krw is null
     and new.billed_student_count is null and new.price_snapshot_source is null
     and new.amount_krw >= 9900 and (new.amount_krw - 9900) % 4900 = 0
     and (new.amount_krw - 9900) / 4900 <= new.student_count then
    new.base_amount_krw := 9900;
    new.student_unit_amount_krw := 4900;
    new.billed_student_count := (new.amount_krw - 9900) / 4900;
    new.price_snapshot_source := 'recorded';
  end if;
  return new;
end $$;
revoke all on function public.snapshot_billing_price_breakdown() from public, anon, authenticated;
create trigger billing_price_breakdown before insert on public.billing_history
  for each row execute function public.snapshot_billing_price_breakdown();

-- Older flat-rate charges are evidenced by 019/119. For per-student charges,
-- require a matching frozen period quote or initial subscription consent.
update public.billing_history h set base_amount_krw = 9900, student_unit_amount_krw = 4900,
  billed_student_count = (h.amount_krw - 9900) / 4900, price_snapshot_source = 'reconstructed'
where h.base_amount_krw is null and h.amount_krw >= 9900 and (h.amount_krw - 9900) % 4900 = 0
  and (h.amount_krw - 9900) / 4900 <= h.student_count
  and (h.amount_krw = 9900
    or exists (select 1 from public.subscription_period_prices q
      where q.academy_id = h.academy_id and q.due_date = h.period_start
        and q.amount_krw = h.amount_krw and q.student_count = h.student_count)
    or exists (select 1 from public.student_pricing_consents c
      where c.academy_id = h.academy_id and c.effective_on = h.period_start
        and c.maximum_krw = h.amount_krw and c.student_limit = h.student_count));

create index if not exists billing_history_academy_date_idx
  on public.billing_history (academy_id, billed_at desc, id desc);

create or replace function public.admin_billing_history(p_academy_id uuid default null, p_page integer default 0)
returns table (
  id uuid, academy_id uuid, academy_name text, owner_accounts text,
  billed_at timestamptz, period_start date, period_end date, student_count integer,
  amount_krw integer, status text, failure_reason text,
  base_amount_krw integer, student_unit_amount_krw integer, billed_student_count integer,
  price_snapshot_source text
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
      h.base_amount_krw, h.student_unit_amount_krw, h.billed_student_count, h.price_snapshot_source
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
