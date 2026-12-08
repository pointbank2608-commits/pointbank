begin;

create or replace function public.record_post_visit(p_visit uuid,p_visitor uuid,p_surface text,p_seconds integer,p_demo boolean,p_source text,p_post uuid,p_profile boolean)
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
  origin:=case when p_source in ('instagram','youtube','tiktok','google','naver','google_search','naver_search','direct') then p_source else 'other' end;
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

create function public.admin_acquisition_traffic(p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  period_start timestamptz;
  report jsonb;
begin
  if public.is_platform_admin() is not true then raise insufficient_privilege; end if;
  if p_days is null or p_days not in (1,7,30) then raise exception 'invalid_period'; end if;
  period_start := (((now() at time zone 'Asia/Seoul')::date - p_days + 1)::timestamp at time zone 'Asia/Seoul');

  with visits as (
    select v.* from public.traffic_visits v
    where v.member_id is null and v.started_at between period_start and now()
  ), ordered as (
    select v.*, row_number() over w as position,
      lead(post_id) over w as next_post, lead(source) over w as next_source,
      lead(profile_choice) over w as next_choice, lead(started_at) over w as next_start
    from visits v window w as (partition by visitor order by started_at,id)
  ), entries as (
    select visitor,started_at,source,post_id, profile_choice,
      case when post_id is null and next_choice and source=next_source
        and next_start <= last_seen + interval '30 minutes' then next_post end as profile_post,
      next_start
    from ordered where position=1
  ), conversions as (
    select v.visitor,u.created_at,u.email_confirmed_at,s.first_game_at
    from visits v join public.traffic_signups s on s.visit_id=v.id
    join auth.users u on u.id=s.user_id
    left join public.profiles p on p.id=u.id left join public.academies a on a.id=p.academy_id
    where (p.id is null or p.role in ('owner','teacher')) and not coalesce(a.is_test,false)
      and u.created_at between v.started_at and v.last_seen + interval '30 minutes'
      and u.email_confirmed_at between u.created_at and now()
  ), browsers as (
    select e.visitor,e.source,
      coalesce(e.post_id,case when min(c.created_at) is null or min(c.created_at)>=e.next_start then e.profile_post end) as post_id,
      (e.profile_choice or e.profile_post is not null) as via_profile,
      count(c.created_at)>0 as signed,
      coalesce(bool_or(c.first_game_at between c.email_confirmed_at and least(now(),e.started_at+interval '30 days')),false) as saved
    from entries e left join conversions c on c.visitor=e.visitor
      and c.email_confirmed_at<=e.started_at+interval '30 days'
    group by e.visitor,e.source,e.post_id,e.profile_choice,e.next_start,e.profile_post
  ), totals as (
    select source,post_id,grouping(post_id) as channel_total,count(*) as visitors,
      count(*) filter(where signed) as signups,count(*) filter(where saved) as games,
      count(*) filter(where via_profile) as profile_visitors
    from browsers group by grouping sets ((source),(source,post_id))
  ), posts as (
    select l.channel,l.title,l.post_key,coalesce(t.visitors,0) as visitors,coalesce(t.signups,0) as signups,
      coalesce(t.games,0) as games,coalesce(t.profile_visitors,0) as profile_visitors
    from public.social_post_links l left join totals t on t.channel_total=0 and t.post_id=l.id
    union all
    select source,null,null,visitors,signups,games,0 from totals
      where channel_total=0 and post_id is null and source in ('instagram','youtube','tiktok')
  )
  select jsonb_build_object(
    'sources',coalesce((select jsonb_object_agg(source,jsonb_build_object('visitors',visitors,'signups',signups,'games',games))
      from totals where channel_total=1),'{}'::jsonb),
    'posts',coalesce((select jsonb_agg(to_jsonb(p) order by p.visitors desc,p.games desc,p.title,p.post_key) from posts p),'[]'::jsonb)
  ) into report;
  return report;
end $$;
revoke all on function public.admin_acquisition_traffic(integer) from public,anon,authenticated;
grant execute on function public.admin_acquisition_traffic(integer) to authenticated;
commit;
