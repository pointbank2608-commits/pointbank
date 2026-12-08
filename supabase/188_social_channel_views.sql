begin;

create table public.social_channel_view_days (
  channel text not null check (channel in ('instagram','youtube','tiktok')),
  day date not null,
  views bigint not null check (views >= 0),
  primary key(channel,day)
);
create table public.social_channel_view_sync (
  channel text primary key check (channel in ('instagram','youtube','tiktok')),
  status text not null check (status in ('ok','not_connected','error')),
  checked_at timestamptz not null
);
alter table public.social_channel_view_days enable row level security;
alter table public.social_channel_view_sync enable row level security;
revoke all on public.social_channel_view_days,public.social_channel_view_sync from public,anon,authenticated;
grant select,insert,update on public.social_channel_view_days,public.social_channel_view_sync to service_role;

create function public.admin_acquisition_with_views(p_days integer)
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
    where d.day between (period_start at time zone 'UTC')::date-1 and (now() at time zone 'UTC')::date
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
  return report || jsonb_build_object('social_views',metrics);
end $$;
revoke all on function public.admin_acquisition_with_views(integer) from public,anon,authenticated;
grant execute on function public.admin_acquisition_with_views(integer) to authenticated;
commit;
