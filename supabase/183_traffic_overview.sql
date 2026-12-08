begin;
create table public.traffic_collection (
  singleton boolean primary key check(singleton), started_at timestamptz not null default now()
);
insert into public.traffic_collection(singleton) values(true);
alter table public.traffic_collection enable row level security;
revoke all on public.traffic_collection from public,anon,authenticated;
create table public.traffic_visits (
  id uuid primary key,
  visitor uuid not null,
  member_id uuid references auth.users on delete cascade,
  source text not null,
  started_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  demo_at timestamptz,
  seconds integer not null default 0 check(seconds between 0 and 86400)
);
create index traffic_visits_period on public.traffic_visits(started_at);
create table public.traffic_signups (
  user_id uuid primary key references auth.users on delete cascade,
  visit_id uuid not null,
  first_game_at timestamptz
);
create index traffic_signups_visit on public.traffic_signups(visit_id);
alter table public.traffic_visits enable row level security;
alter table public.traffic_signups enable row level security;
revoke all on public.traffic_visits,public.traffic_signups from public,anon,authenticated;

-- The caller supplies a cumulative clock. Retries and out-of-order packets cannot add time twice.
create function public.record_traffic_visit(p_visit uuid,p_visitor uuid,p_surface text,p_seconds integer,p_demo boolean,p_source text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
  if p_visit is null or p_visitor is null or p_seconds is null or p_seconds not between 0 and 86400
    or p_surface is null or p_surface not in ('landing','member') then return; end if;
  if p_surface='member' then
    uid:=auth.uid();
    if uid is distinct from p_visitor or not exists(select from public.profiles p join public.academies a on a.id=p.academy_id
        where p.id=uid and p.role in ('teacher','owner') and not a.is_test) then return; end if;
  end if;
  insert into public.traffic_visits as v(id,visitor,member_id,source,demo_at,seconds)
    values(p_visit,p_visitor,uid,case when p_source in ('naver','instagram','google','direct') then p_source else 'other' end,
      case when uid is null and p_demo then now() end,least(20,p_seconds))
  on conflict(id) do update set
    last_seen=greatest(v.last_seen,now()), demo_at=coalesce(v.demo_at,excluded.demo_at),
    seconds=greatest(v.seconds,least(p_seconds, floor(extract(epoch from now()-v.started_at))::integer+20))
  where v.visitor=p_visitor and v.member_id is not distinct from uid and v.started_at>now()-interval '25 hours';
end $$;
revoke all on function public.record_traffic_visit(uuid,uuid,text,integer,boolean,text) from public;
grant execute on function public.record_traffic_visit(uuid,uuid,text,integer,boolean,text) to anon,authenticated;

-- Capture only the original signup metadata, including when confirmation opens on another device.
create function public.capture_traffic_signup() returns trigger language plpgsql security definer set search_path='' as $$
declare ref text:=new.raw_user_meta_data->>'traffic_visit';
begin
  if ref ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    insert into public.traffic_signups(user_id,visit_id) values(new.id,ref::uuid) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger capture_traffic_signup after insert on auth.users for each row execute function public.capture_traffic_signup();
alter table public.game_templates add column automatic_starter boolean not null default false;
create function public.capture_first_traffic_game() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' and new.automatic_starter then return new; end if;
  if tg_op='UPDATE' and (not old.automatic_starter or
      (new.items,new.name,new.config) is not distinct from (old.items,old.name,old.config)) then return new; end if;
  if new.created_by=auth.uid() then
    update public.traffic_signups set first_game_at=now() where user_id=new.created_by and first_game_at is null;
  end if;
  return new;
end $$;
create trigger capture_first_traffic_game after insert or update of items,name,config on public.game_templates
for each row execute function public.capture_first_traffic_game();
revoke all on function public.capture_traffic_signup(),public.capture_first_traffic_game() from public,anon,authenticated;

create function public.admin_traffic_overview(p_days integer default 7) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Seoul')::date;
  day_start timestamptz:=today::timestamp at time zone 'Asia/Seoul';
  period_start timestamptz; report jsonb;
begin
  if public.is_platform_admin() is not true then raise insufficient_privilege; end if;
  if p_days is null or p_days not in (1,7,30) then raise exception 'invalid_period'; end if;
  period_start:=((today-p_days+1)::timestamp at time zone 'Asia/Seoul');
  with members as (
    select u.id,u.created_at,u.email_confirmed_at,u.last_sign_in_at,p.role
    from auth.users u left join public.profiles p on p.id=u.id left join public.academies a on a.id=p.academy_id
    where (p.id is null or p.role in ('owner','teacher')) and not coalesce(a.is_test,false)
  ), visits as (
    select v.* from public.traffic_visits v where started_at>=period_start and
      (member_id is null or exists(select from members m where m.id=v.member_id))
  ), cohort as (
    select v.visitor,bool_or(v.demo_at is not null) demo,
      bool_or(m.email_confirmed_at between m.created_at and v.started_at+interval '30 days') signup,
      bool_or(s.first_game_at between m.email_confirmed_at and v.started_at+interval '30 days') game
    from visits v left join public.traffic_signups s on s.visit_id=v.id left join members m on m.id=s.user_id
      and m.created_at>=v.demo_at and m.created_at<=v.last_seen+interval '30 minutes'
    where v.member_id is null group by v.visitor
  ), days as (select today-i as day from generate_series(0,p_days-1) i),
  daily_visits as (
    select (v.started_at at time zone 'Asia/Seoul')::date as day,count(distinct visitor) n
    from visits v where member_id is null group by 1
  ), daily_signups as (
    select (m.email_confirmed_at at time zone 'Asia/Seoul')::date as day,count(*) n
    from members m where m.email_confirmed_at>=period_start group by 1
  ), sources as (
    select distinct on(visitor) visitor,source from visits where member_id is null order by visitor,started_at,id
  )
  select jsonb_build_object('asOf',now(),'since',(select started_at from public.traffic_collection),
    'visitors',(select count(distinct visitor) from visits where member_id is null and started_at>=day_start),
    'signups',(select count(*) from members where email_confirmed_at>=day_start),
    'logins',(select count(*) from members where role is not null and last_sign_in_at>=day_start),
    'active',(select count(distinct member_id) from visits where started_at>=day_start),
    'landingSeconds',(select percentile_disc(0.5) within group(order by seconds) from visits where member_id is null and started_at>=day_start),
    'memberSeconds',(select percentile_disc(0.5) within group(order by seconds) from visits where member_id is not null and started_at>=day_start),
    'funnel',(select jsonb_build_array(count(*),count(*) filter(where demo),count(*) filter(where signup),count(*) filter(where signup and game)) from cohort),
    'trend',(select jsonb_agg(jsonb_build_object('day',d.day,'visitors',case when d.day >=
      (select (started_at at time zone 'Asia/Seoul')::date from public.traffic_collection) then coalesce(v.n,0) end,'signups',coalesce(s.n,0)) order by d.day)
      from days d left join daily_visits v using(day) left join daily_signups s using(day)),
    'sources',(select coalesce(jsonb_object_agg(source,n),'{}'::jsonb) from (select source,count(*) n from sources group by source)t))
    into report;
  return report;
end $$;
revoke all on function public.admin_traffic_overview(integer) from public,anon;
grant execute on function public.admin_traffic_overview(integer) to authenticated;
-- Same pg_cron installation used by the existing operational cleanup jobs.
select cron.schedule('traffic-retention','41 18 * * *',$job$
  update auth.users u set raw_user_meta_data=u.raw_user_meta_data-'traffic_visit'
    from public.traffic_signups s where u.id=s.user_id and u.created_at<now()-interval '90 days'
      and u.raw_user_meta_data->>'traffic_visit'=s.visit_id::text;
  delete from public.traffic_signups s using auth.users u where u.id=s.user_id and u.created_at<now()-interval '90 days';
  delete from public.traffic_visits where started_at<now()-interval '90 days';
$job$);
commit;
