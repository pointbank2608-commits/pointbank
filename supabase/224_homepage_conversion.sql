-- Release 4ffb19b8. Reference time = Last-Modified of the first verified public HTML (KST).
-- The old visits expire at 90 days. Keep only the three final, anonymous reports.
begin;
create table public.homepage_conversion_archive (
  days integer primary key check (days in (7,14,21)),
  report jsonb not null
);
alter table public.homepage_conversion_archive enable row level security;
revoke all on public.homepage_conversion_archive from public, anon, authenticated;

-- Internal, invoker only. Clock parameter also enables deterministic regression tests.
create function public.homepage_conversion_counts(p_days integer,p_at timestamptz)
returns jsonb language plpgsql stable set search_path='' set timezone='UTC' as $$
declare
  launch constant timestamptz := '2027-01-02 16:13:35+09';
  span interval := make_interval(days=>p_days);
  report jsonb;
begin
  if p_days is null or p_days not in (7,14,21) then raise exception 'invalid_period'; end if;
  if p_at is null or p_at < launch or p_at >= launch-span+interval '90 days'
     or not exists(select from public.traffic_collection where started_at<=launch-span)
  then raise exception 'homepage_history_incomplete'; end if;

  with visits as (
    select v.*, v.started_at>=launch as after_launch
    from public.traffic_visits v
    where v.member_id is null and v.started_at>=launch-span and v.started_at<launch+span and v.started_at<=p_at
      and not exists (
        select from public.traffic_signups s join auth.users u on u.id=s.user_id
        left join public.profiles p on p.id=u.id left join public.academies a on a.id=p.academy_id
        where s.visit_id=v.id and (a.is_test or p.role='admin' or u.email like 'pointbank2608+guestqa%@gmail.com')
      )
  ), entries as (
    select distinct on (after_launch,visitor) after_launch,visitor,source,started_at
    from visits order by after_launch,visitor,started_at,id
  ), first_payment as (
    -- Renewals cannot replace a cancelled first charge.
    select distinct on (h.academy_id) h.academy_id,h.billed_at,h.portone_payment_id
    from public.billing_history h
    where h.status='success' and h.amount_krw>0 and nullif(btrim(h.portone_payment_id),'') is not null
      and h.billed_at<=p_at
    order by h.academy_id,h.billed_at,h.id
  ), conversions as (
    select v.after_launch,v.visitor,u.email_confirmed_at as signed_at,b.billed_at as paid_at
    from visits v join public.traffic_signups s on s.visit_id=v.id
    join auth.users u on u.id=s.user_id
    left join public.profiles p on p.id=u.id
    left join public.academies a on a.id=p.academy_id
    left join first_payment b on b.academy_id=a.id and p.role='owner' and b.billed_at>=u.email_confirmed_at
      and not exists (select from public.payment_events pe where pe.payment_id=b.portone_payment_id
        and pe.event_type='Transaction.Cancelled' and pe.received_at<=p_at)
    where (p.id is null or p.role in ('owner','teacher')) and not coalesce(a.is_test,false)
      and u.created_at between v.started_at and v.last_seen+interval '30 minutes'
      and u.email_confirmed_at between u.created_at and p_at
  ), browsers as (
    select e.after_launch,e.source,e.visitor,
      -- Same part of the week, same full follow-up time on each side.
      e.started_at + case when e.after_launch then interval '0' else span end as aligned,
      count(c.signed_at)>0 as signed, count(c.paid_at) filter(where c.paid_at<e.started_at+interval '30 days')>0 as paid
    from entries e left join conversions c on c.after_launch=e.after_launch and c.visitor=e.visitor
      and c.signed_at<e.started_at+interval '24 hours'
    group by e.after_launch,e.source,e.visitor,e.started_at
  ), totals as (
    select after_launch,coalesce(source,'all') as channel,
      count(*) as visits,count(*) filter(where signed) as signups,count(*) filter(where paid) as paid,
      count(*) filter(where aligned+interval '24 hours'<=p_at) as visits24,
      count(*) filter(where aligned+interval '24 hours'<=p_at and signed) as signups24,
      count(*) filter(where aligned+interval '30 days'<=p_at) as visits30,
      count(*) filter(where aligned+interval '30 days'<=p_at and signed) as signups30,
      count(*) filter(where aligned+interval '30 days'<=p_at and paid) as paid30
    from browsers group by grouping sets ((after_launch),(after_launch,source))
  )
  select jsonb_build_object('launch',launch,'asOf',p_at,'days',p_days,
    'before',coalesce(jsonb_object_agg(channel,to_jsonb(t)-'channel'-'after_launch') filter(where not after_launch),'{}'::jsonb),
    'after',coalesce(jsonb_object_agg(channel,to_jsonb(t)-'channel'-'after_launch') filter(where after_launch),'{}'::jsonb))
  into report from totals t;
  return report;
end $$;
revoke all on function public.homepage_conversion_counts(integer,timestamptz) from public,anon,authenticated;

create function public.admin_homepage_conversion(p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare saved jsonb;
begin
  if public.is_platform_admin() is not true then raise insufficient_privilege; end if;
  select report into saved from public.homepage_conversion_archive where days=p_days;
  if found then return saved || '{"archived":true}'::jsonb; end if;
  return public.homepage_conversion_counts(p_days,now());
end $$;
revoke all on function public.admin_homepage_conversion(integer) from public,anon,authenticated;
grant execute on function public.admin_homepage_conversion(integer) to authenticated;

-- Run as the job owner only. Stop after the last 30-day follow-up, before source retention expires.
create function public.archive_homepage_conversion()
returns void language plpgsql set search_path='' set timezone='UTC' as $$
declare n integer;
begin
  foreach n in array array[7,14,21] loop
    if now()>=timestamptz '2027-01-02 16:13:35+09'+make_interval(days=>n+30)
       and not exists(select from public.homepage_conversion_archive where days=n) then
      insert into public.homepage_conversion_archive values(n,public.homepage_conversion_counts(n,now()))
      on conflict do nothing;
    end if;
  end loop;
  if (select count(*) from public.homepage_conversion_archive)=3 then
    perform cron.unschedule('homepage-4ffb19b8-archive'::text);
  end if;
end $$;
revoke all on function public.archive_homepage_conversion() from public,anon,authenticated;
select cron.schedule('homepage-4ffb19b8-archive','30 8 * * *','select public.archive_homepage_conversion()');
commit;
