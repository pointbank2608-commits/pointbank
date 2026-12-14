-- Preserve @classddak's closed days while @classddak_english is authorized.
begin;
set local lock_timeout='4s';
alter table public.social_channel_view_days add column account_key text not null default '';
update public.social_channel_view_days set account_key='legacy:classddak' where channel='instagram';
alter table public.social_channel_view_days
  drop constraint social_channel_view_days_pkey,
  add primary key(channel,account_key,day),
  add constraint social_views_account_required check (
    (channel='instagram' and (account_key='legacy:classddak' or account_key ~ '^[0-9]+$'))
    or (channel<>'instagram' and account_key=''));
alter table public.social_channel_view_sync
  add column account_key text not null default '',
  add column last_success_at timestamptz,
  add column issue text,
  add constraint social_views_account_valid check (
    account_key='' or (channel='instagram' and account_key ~ '^[0-9]+$'));
insert into public.social_channel_view_sync(channel,status,checked_at,issue)
  values ('instagram','not_connected',now(),'setup')
  on conflict(channel) do update set status='not_connected',checked_at=now(),issue='setup';

create or replace function public.admin_acquisition_with_views(p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  report jsonb;
  metrics jsonb;
  period_start timestamptz;
begin
  -- This RPC enforces the platform admin role and validates the period.
  report := public.admin_acquisition_traffic(p_days);
  period_start := (((now() at time zone 'Asia/Seoul')::date-p_days+1)::timestamp at time zone 'Asia/Seoul');
  with channels(channel,zone) as (
    values ('instagram','America/Los_Angeles'),('youtube','America/Los_Angeles'),('tiktok','UTC')
  ), buckets as (
    select d.*, d.day::timestamp at time zone c.zone as starts,
      (d.day+1)::timestamp at time zone c.zone as ends
    from public.social_channel_view_days d join channels c using(channel)
    left join public.social_channel_view_sync sync on sync.channel=d.channel
    where d.account_key=coalesce(sync.account_key,'') and d.day between (period_start at time zone 'UTC')::date-1 and (now() at time zone 'UTC')::date
  ), covered as (
    select b.*, b.starts >= (select started_at from public.traffic_collection) as paired
    from buckets b where starts>=period_start and ends<=now()
  ), first_entries as (
    select distinct on (visitor) source,started_at from public.traffic_visits
    where member_id is null and started_at between period_start and now()
    order by visitor,started_at,id
  ), results as (
    select c.channel, c.zone, s.status,s.checked_at,
      sum(d.views) as views, count(d.day) as days,
      min(d.day) as first_day,max(d.day) as last_day,
      sum(d.views) filter(where d.paired) as paired_views,
      count(d.day) filter(where d.paired) as paired_days,
      (select count(*) from first_entries e where e.source=c.channel and exists (
        select from covered b where b.channel=c.channel and b.paired and e.started_at>=b.starts and e.started_at<b.ends
      )) as paired_visitors
    from channels c left join public.social_channel_view_sync s using(channel)
    left join covered d using(channel)
    group by c.channel,c.zone,s.status,s.checked_at
  )
  select jsonb_object_agg(channel,to_jsonb(r)-'channel') into metrics from results r;
  -- Visits remain channel-wide. Only days of the verified account enter the ratio.
  metrics := jsonb_set(metrics,'{instagram}', (metrics->'instagram') || jsonb_build_object(
    'target','classddak_english',
    'verified',coalesce((select account_key<>'' from public.social_channel_view_sync where channel='instagram'),false),
    'last_success_at',(select last_success_at from public.social_channel_view_sync where channel='instagram'),
    'issue',(select issue from public.social_channel_view_sync where channel='instagram'),
    'legacy_views',(select sum(views) from public.social_channel_view_days where channel='instagram'
      and account_key='legacy:classddak' and (day::timestamp at time zone 'America/Los_Angeles')>=period_start
      and ((day+1)::timestamp at time zone 'America/Los_Angeles')<=now())
  ));
  return report || jsonb_build_object('social_views',metrics);
end $$;
revoke all on function public.admin_acquisition_with_views(integer) from public,anon,authenticated;
grant execute on function public.admin_acquisition_with_views(integer) to authenticated;
commit;
