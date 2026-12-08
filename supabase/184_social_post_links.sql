begin;

create table public.social_post_links (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('instagram','youtube','tiktok')),
  post_key text not null check (post_key ~ '^[A-Za-z0-9_-]{1,96}$'),
  title text not null check (length(trim(title)) between 1 and 150),
  demo text not null check (demo in ('home','wheel','matchup','quiz')),
  listed boolean not null default false,
  created_at timestamptz not null default now(),
  unique(channel, post_key)
);
alter table public.social_post_links enable row level security;
revoke all on public.social_post_links from public,anon,authenticated;
alter table public.traffic_visits add column post_id uuid references public.social_post_links,
  add column profile_choice boolean not null default false;
create index traffic_visits_post_period on public.traffic_visits(post_id,started_at) where post_id is not null;

create function public.admin_save_post_link(p_channel text,p_key text,p_title text,p_demo text,p_listed boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare link_id uuid;
begin
  if public.is_platform_admin() is not true then raise insufficient_privilege; end if;
  insert into public.social_post_links as l(channel,post_key,title,demo,listed)
    values(p_channel,p_key,trim(p_title),p_demo,p_listed)
  on conflict(channel,post_key) do update set listed=excluded.listed
    where l.title=excluded.title and l.demo=excluded.demo
  returning id into link_id;
  if link_id is null then raise exception '같은 게시물 ID에 다른 제목이나 목적지가 등록되어 있습니다.'; end if;
  return link_id;
end $$;

-- Exact lookups serve direct links; the public directory exposes only listed posts.
create function public.public_post_links(p_channel text,p_key text default null)
returns table(id uuid,post_key text,title text,demo text) language sql stable security definer set search_path='' as $$
  select l.id,l.post_key,l.title,l.demo from public.social_post_links l
  where l.channel=p_channel and (case when p_key is null then l.listed else l.post_key=p_key end)
  order by l.created_at desc,l.id
$$;

create function public.admin_post_traffic(p_days integer)
returns table(channel text,post_key text,title text,demo text,listed boolean,visitors bigint,
  profile_visitors bigint,players bigint,signups bigint,games bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if public.is_platform_admin() is not true then raise insufficient_privilege; end if;
  if p_days is null or p_days not in (1,7,30) then raise exception 'invalid_period'; end if;
  return query
    with cohorts as (
      select v.post_id,v.visitor,bool_or(v.profile_choice) as via_profile,bool_or(v.demo_at is not null) as played,
        bool_or(m.confirmed between v.demo_at and v.started_at+interval '30 days') as signed,
        bool_or(m.confirmed>=v.demo_at and s.first_game_at between m.confirmed and v.started_at+interval '30 days') as saved
      from public.traffic_visits v
      left join public.traffic_signups s on s.visit_id=v.id
      left join (
        select u.id,u.created_at,u.email_confirmed_at as confirmed from auth.users u
        left join public.profiles p on p.id=u.id left join public.academies a on a.id=p.academy_id
        where (p.id is null or p.role in ('owner','teacher')) and not coalesce(a.is_test,false)
      ) m on m.id=s.user_id and m.created_at between v.demo_at and v.last_seen+interval '30 minutes'
      where v.member_id is null and v.post_id is not null
        and v.started_at>=(((now() at time zone 'Asia/Seoul')::date-p_days+1)::timestamp at time zone 'Asia/Seoul')
      group by v.post_id,v.visitor
    )
    select l.channel,l.post_key,l.title,l.demo,l.listed,count(c.visitor),count(*) filter(where c.via_profile),
      count(*) filter(where c.played),count(*) filter(where c.signed),count(*) filter(where c.saved)
    from public.social_post_links l left join cohorts c on c.post_id=l.id
    group by l.id order by l.created_at desc,l.id;
end $$;
revoke all on function public.admin_save_post_link(text,text,text,text,boolean),public.admin_post_traffic(integer),
  public.public_post_links(text,text) from public,anon,authenticated;
grant execute on function public.admin_save_post_link(text,text,text,text,boolean),public.admin_post_traffic(integer) to authenticated;
grant execute on function public.public_post_links(text,text) to anon,authenticated;
create function public.record_post_visit(p_visit uuid,p_visitor uuid,p_surface text,p_seconds integer,p_demo boolean,p_source text,p_post uuid,p_profile boolean)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid; origin text;
begin
  if p_visit is null or p_visitor is null or p_seconds is null or p_seconds not between 0 and 86400
    or p_surface is null or p_surface not in ('landing','member') then return; end if;
  if p_surface='member' then
    uid:=auth.uid();
    if uid is distinct from p_visitor or not exists(select from public.profiles p join public.academies a on a.id=p.academy_id
        where p.id=uid and p.role in ('teacher','owner') and not a.is_test) then return; end if;
  end if;
  origin:=case when p_source in ('instagram','youtube','tiktok','google','naver','direct') then p_source else 'other' end;
  if p_post is not null then
    select l.channel into origin from public.social_post_links l where l.id=p_post;
    if not found or p_surface<>'landing' then return; end if;
  end if;
  insert into public.traffic_visits as v(id,visitor,member_id,source,post_id,profile_choice,demo_at,seconds)
    values(p_visit,p_visitor,uid,origin,p_post,p_post is not null and coalesce(p_profile,false),
      case when uid is null and p_demo then now() end,least(20,p_seconds))
  on conflict(id) do update set
    last_seen=greatest(v.last_seen,now()), demo_at=coalesce(v.demo_at,excluded.demo_at),
    seconds=greatest(v.seconds,least(p_seconds, floor(extract(epoch from now()-v.started_at))::integer+20))
  where v.post_id is not distinct from p_post and v.visitor=p_visitor and v.member_id is not distinct from uid and v.started_at>now()-interval '25 hours';
end $$;
revoke all on function public.record_post_visit(uuid,uuid,text,integer,boolean,text,uuid,boolean) from public;
grant execute on function public.record_post_visit(uuid,uuid,text,integer,boolean,text,uuid,boolean) to anon,authenticated;
commit;
