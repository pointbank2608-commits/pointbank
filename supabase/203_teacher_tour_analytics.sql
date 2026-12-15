-- Teacher onboarding only. No student answers, free text, URLs or client-supplied identity/time.
begin;
create table public.teacher_tour_collection (
  singleton boolean primary key check(singleton),
  since timestamptz not null default now()
);
insert into public.teacher_tour_collection(singleton) values(true);
create table public.teacher_tour_activity (
  teacher_id uuid not null references auth.users(id) on delete cascade,
  academy_id uuid not null references public.academies(id) on delete cascade,
  topic text not null,
  action text not null,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key(teacher_id, academy_id, topic, action)
);
alter table public.teacher_tour_activity enable row level security;
alter table public.teacher_tour_collection enable row level security;
revoke all on public.teacher_tour_activity, public.teacher_tour_collection from public, anon, authenticated;

create function public.record_teacher_tour(p_topic text, p_action text) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); aid uuid;
begin
  if p_topic is null or p_action is null or not (
    (p_topic='' and p_action in ('welcome','menu','later')) or
    (p_topic in ('sample','game','words','roster','lesson','present','preview','send')
      and p_action in ('start','complete','navigate','select','input','play','save','class','student',
        'material','duration','change','advance','end','configure','review','preview','recipients','send','results',
        'title','schedule','seats','need_words'))
  ) then raise exception 'invalid_tour_action'; end if;
  select a.id into aid from public.profiles p join public.academies a on a.id=p.academy_id
    where p.id=uid and p.role in ('owner','teacher') and not a.is_test;
  if aid is null then return; end if;
  insert into public.teacher_tour_activity as t(teacher_id,academy_id,topic,action)
    values(uid,aid,p_topic,p_action)
  on conflict (teacher_id,academy_id,topic,action) do update
    set first_at=least(t.first_at,excluded.first_at),last_at=greatest(t.last_at,excluded.last_at);
end $$;
revoke all on function public.record_teacher_tour(text,text) from public,anon;
grant execute on function public.record_teacher_tour(text,text) to authenticated;

create index if not exists hw_tour_author_idx on public.homework_assignments(created_by,academy_id,created_at);
create index if not exists wm_tour_author_idx on public.wm_plans(created_by,academy_id,created_at);
create index if not exists solo_tour_author_idx on public.solo_assignments(assigned_by,academy_id,assigned_at) where kind='homework';
create index if not exists grammar_tour_author_idx on public.grammar_plans(approved_by,academy_id,approved_at) where mode='homework';

create function public.admin_teacher_tour(p_days integer default 7, p_filter text default 'all', p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare period_start timestamptz; report jsonb; tracking timestamptz;
begin
  if public.is_platform_admin() is not true then raise insufficient_privilege; end if;
  if p_days is null or p_days not in (1,7,30) or p_page is null or p_page not between 0 and 100000
    or p_filter is null or p_filter not in ('all','started','waiting','converted','no_start') then
    raise exception 'invalid_filter'; end if;
  period_start := (((now() at time zone 'Asia/Seoul')::date-p_days+1)::timestamp at time zone 'Asia/Seoul');
  select since into strict tracking from public.teacher_tour_collection;
  with members as materialized (
    select u.id, u.email_confirmed_at joined, p.academy_id, p.display_name, a.name academy
    from auth.users u join public.profiles p on p.id=u.id join public.academies a on a.id=p.academy_id
    where u.email_confirmed_at between period_start and now() and p.role in ('owner','teacher') and not a.is_test
  ), events as materialized (
    select e.* from members m join public.teacher_tour_activity e on e.teacher_id=m.id and e.academy_id=m.academy_id
    where e.first_at between m.joined and now()
  ), progress as (
    select teacher_id, min(first_at) filter(where topic='') opened,
      min(first_at) filter(where action='welcome') welcome,
      min(first_at) filter(where action='later') later,
      min(first_at) filter(where topic<>'') started,
      array_agg(distinct topic) filter(where topic<>'') attempted,
      array_agg(topic) filter(where action='complete') completed
    from events group by teacher_id
  ), latest as (
    select distinct on (teacher_id) teacher_id,topic,action,last_at from events where topic<>''
      order by teacher_id,last_at desc,(action='complete') desc,topic,action
  ), deliveries as (
    -- Match the actual author AND academy. Seat requests and saved drafts do not create targets.
    select m.id,h.created_at sent from members m join public.homework_assignments h
      on h.created_by=m.id and h.academy_id=m.academy_id
    where h.created_at between m.joined and now()
      and exists(select from public.homework_assignment_targets t where t.assignment_id=h.id)
    union all
    select m.id,w.created_at from members m join public.wm_plans w on w.created_by=m.id and w.academy_id=m.academy_id
    where w.created_at between m.joined and now() and exists(select from public.wm_targets t where t.plan_id=w.id)
    union all
    select m.id,s.assigned_at from members m join public.solo_assignments s on s.assigned_by=m.id and s.academy_id=m.academy_id
    where s.kind='homework' and s.assigned_at between m.joined and now()
    union all
    select m.id,g.approved_at from members m join public.grammar_plans g on g.approved_by=m.id and g.academy_id=m.academy_id
    where g.mode='homework' and g.approved_at between m.joined and now()
      and exists(select from public.grammar_assignments ga where ga.plan_id=g.id and ga.revoked_at is null)
  ), sent as (
    select d.id,min(d.sent) first_send,min(d.sent) filter(where d.sent>=p.started) after_start,
      min(d.sent) filter(where d.sent>=v.first_at) after_preview
    from deliveries d left join progress p on p.teacher_id=d.id
    left join events v on v.teacher_id=d.id and v.topic='preview' and v.action='complete'
    group by d.id
  ), cohort as materialized (
    select m.*,p.opened,p.welcome,p.later,p.started,p.attempted,p.completed,l.topic,l.action,l.last_at,
      s.first_send,s.after_start,s.after_preview
    from members m left join progress p on p.teacher_id=m.id left join latest l on l.teacher_id=m.id
    left join sent s on s.id=m.id
  ), filtered as (
    select * from cohort where case p_filter
      when 'started' then started is not null
      when 'waiting' then started is not null and after_start is null
      when 'converted' then after_start is not null
      when 'no_start' then started is null
      else true end
  ), page as (
    select * from filtered order by joined desc,id limit 15 offset 15*p_page
  ), topics as (
    select topic,count(distinct teacher_id) started,count(*) filter(where action='complete') completed
    from events where topic<>'' group by topic
  ), last_hints as (
    select topic,action,count(*) people from cohort
    where action not in ('start','complete') and not (topic=any(coalesce(completed,'{}'::text[])))
    group by topic,action order by people desc,topic,action limit 3
  )
  select jsonb_build_object('since',tracking,'asOf',now(),'total',count(*),
    'partial',count(*) filter(where joined<tracking),'opened',count(opened),'welcome',count(welcome),
    'later',count(later),'started',count(started),'completed',count(*) filter(where cardinality(completed)>0),
    'allDone',count(*) filter(where cardinality(completed)=8),'sent',count(first_send),
    'converted',count(after_start),'firstAfter',count(*) filter(where first_send>=started),
    'afterPreview',count(after_preview),'withoutStart',count(*) filter(where started is null and first_send is not null),
    'topics',coalesce((select jsonb_agg(t) from topics t),'[]'::jsonb),
    'lastHints',coalesce((select jsonb_agg(h order by people desc,topic,action) from last_hints h),'[]'::jsonb),
    'matching',(select count(*) from filtered),
    'rows',coalesce((select jsonb_agg(to_jsonb(r)-'id'-'academy_id' order by joined desc,id) from page r),'[]'::jsonb))
    into report from cohort;
  return report;
end $$;
revoke all on function public.admin_teacher_tour(integer,text,integer) from public,anon;
grant execute on function public.admin_teacher_tour(integer,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
