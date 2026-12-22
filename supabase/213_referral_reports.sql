begin;
alter table public.subscription_period_prices add column referral_credit_krw integer not null default 0
  check(referral_credit_krw in (0,5000) and referral_credit_krw<=amount_krw);
create function public.my_referral() returns jsonb language plpgsql security definer set search_path='' as $$
declare aid uuid; own boolean; c text; bal bigint; entries jsonb;
begin
  select p.academy_id,p.role='owner' into aid,own from public.profiles p join public.academies a on a.id=p.academy_id
    where p.id=auth.uid() and p.role in ('teacher','owner') and not a.is_test;
  if not found then return null; end if;
  insert into public.referral_codes(staff_id,academy_id) values(auth.uid(),aid) on conflict(staff_id,academy_id) do nothing;
  select code into strict c from public.referral_codes where staff_id=auth.uid() and academy_id=aid;
  if own then
    select coalesce(sum(amount),0) into bal from public.referral_ledger where academy_id=aid;
    select coalesce(jsonb_agg(x order by x.created_at desc),'[]') into entries from
      (select kind,amount,created_at from public.referral_ledger where academy_id=aid order by created_at desc limit 20) x;
  end if;
  return jsonb_build_object('code',c,'balance',bal,'entries',entries,
    'nextCredit',case when own then coalesce((select q.referral_credit_krw from public.subscription_period_prices q
      join public.academies a on a.id=q.academy_id and a.next_billing_at=q.due_date where a.id=aid),
      case when bal>=5000 then 5000 else 0 end) end,
    'bonus',exists(select from public.referral_signups where user_id=auth.uid() and academy_id=aid),
    'joined',(select count(*) from public.referral_signups s join public.academies a on a.id=s.academy_id where s.code=c and not a.is_test),
    'earned',(select coalesce(sum(amount),0) from public.referral_ledger where code=c));
end $$;
revoke all on function public.my_referral() from public,anon;
grant execute on function public.my_referral() to authenticated;

-- Signups are a KST cohort. Show their later conversions, and separate period-based ledger totals.
create function public.admin_referral_report(p_days integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Seoul')::date; first_day date; since timestamptz; result jsonb;
begin
  if public.is_platform_admin() is not true then raise exception 'admin_required' using errcode='42501'; end if;
  if p_days is null or p_days not in (1,7,30) then raise exception 'invalid_period'; end if;
  first_day:=today+1-p_days;
  since:=first_day::timestamp at time zone 'Asia/Seoul';
  with visits as (
    select code,count(distinct visitor) visitors from public.referral_visits where day between first_day and today group by code
  ), signups as (
    select s.code,count(*) joined,count(*) filter(where s.via_link) linked,
      count(s.first_game_at) games,count(*) filter(where s.first_paid_at is not null and s.cancelled_at is null) paid,
      count(s.cancelled_at) cancelled,coalesce(sum(s.paid_krw) filter(where s.cancelled_at is null),0) revenue,
      coalesce(sum(l.amount) filter(where s.cancelled_at is null),0) earned
    from public.referral_signups s join public.academies a on a.id=s.academy_id
      left join public.referral_ledger l on l.payment_id=s.payment_id and l.kind='earn'
    where s.signed_up_at>=since and not a.is_test group by s.code
  ), ranking as (
    select r.code,r.academy_id,a.name academy,coalesce(p.display_name,'—') staff,coalesce(v.visitors,0) visitors,
      coalesce(s.joined,0) joined,coalesce(s.linked,0) linked,coalesce(s.games,0) games,coalesce(s.paid,0) paid,
      coalesce(s.cancelled,0) cancelled,coalesce(s.revenue,0) revenue,coalesce(s.earned,0) earned
    from public.referral_codes r join public.academies a on r.academy_id=a.id
    left join public.profiles p on r.staff_id=p.id left join visits v on r.code=v.code left join signups s on r.code=s.code
    where not a.is_test and (v.code is not null or s.code is not null)
  ), ledger as (
    select coalesce(sum(l.amount) filter(where l.kind='earn' and l.created_at>=since),0) issued,
      coalesce(-sum(l.amount) filter(where l.kind='reverse' and l.created_at>=since),0) reversed,
      coalesce(-sum(l.amount) filter(where l.kind in ('spend','restore') and l.created_at>=since),0) spent,
      coalesce(sum(l.amount),0) balance
    from public.referral_ledger l join public.academies a on l.academy_id=a.id where not a.is_test
  )
  select jsonb_build_object('rows',coalesce((select jsonb_agg(r order by paid desc,joined desc,visitors desc,code) from ranking r),'[]'),
    'ledger',(select to_jsonb(l) from ledger l)) into result;
  return result;
end $$;
revoke all on function public.admin_referral_report(integer) from public,anon;
grant execute on function public.admin_referral_report(integer) to authenticated;
commit;
