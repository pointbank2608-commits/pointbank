-- 201. Confirm a viewing day explicitly. Keep 093/164/189 as the only
-- playback validator, quota and per-view ledger. No historical data updates.
begin;
set local lock_timeout='5s';

create table public.homework_watch_submissions (
  attempt_id uuid not null,
  assignment_id uuid not null,
  student_id uuid not null references public.students on delete cascade,
  academy_id uuid not null references public.academies on delete cascade,
  title text not null,
  submitted_at timestamptz not null default now(),
  day date not null default (now() at time zone 'Asia/Seoul')::date,
  regular_stamp boolean not null,
  final boolean not null,
  receipt jsonb not null,
  primary key(attempt_id,day)
);
-- Like 189, keep earned stamps when the assignment is removed.
create unique index hw_one_regular_stamp on public.homework_watch_submissions(assignment_id,student_id) where regular_stamp;
create unique index hw_one_final_watch on public.homework_watch_submissions(attempt_id) where final;
create index hw_watch_submission_calendar on public.homework_watch_submissions(student_id,day);
alter table public.homework_watch_submissions enable row level security;
revoke all on public.homework_watch_submissions from public,anon,authenticated;

-- Exclude separate spaced-practice policies. No new daily minimum: exhaust
-- the existing playlist allowance, stopping at each video's lifetime goal.
create function public.hw_watch_day(t public.homework_attempts)
returns jsonb language sql stable set search_path=pg_catalog,public as $$
  with clock as (select (now() at time zone 'Asia/Seoul')::date as d),
  videos as (
    select i.id, greatest(1,least(coalesce((i.config->>'targetViews')::int,1),
      case when i.config->>'youtubePlaylist'='true' then 20 else 10 end)) goal,
      (i.config->>'watchDailyMax')::int cap, v.*
    from homework_items i join homework_assignments a on a.id=i.assignment_id
    cross join lateral (
      select count(*) views,count(*) filter(where (w.completed_at at time zone 'Asia/Seoul')::date=(select d from clock)) today,
        count(s.view_id) filter(where (s.earned_at at time zone 'Asia/Seoul')::date=(select d from clock)) stamps
      from homework_watch_views w left join homework_watch_stamps s on s.view_id=w.id
      where w.attempt_id=t.id and w.item_id=i.id and w.completed_at is not null
    ) v
    where i.assignment_id=t.assignment_id and i.id=any(hw_attempt_layout(t)) and i.config->>'watch'='true'
      and not (a.settings ?| array['dailySchedule','shortRepeat'])
  )
  select jsonb_build_object('day',(select d from clock),'views',sum(views),'goal',sum(goal),'videos',count(*),
    'stamps',sum(stamps),'today',sum(today),'final',bool_and(views>=goal),
    'ready',bool_and(views>=goal or today>=coalesce(cap,goal)),
    'capped',coalesce(jsonb_agg(id) filter(where views<goal and today>=cap),'[]'),
    'regularDone',exists(select from homework_watch_submissions r where r.attempt_id=t.id and r.regular_stamp),
    'receipt',(select r.receipt from homework_watch_submissions r where r.attempt_id=t.id and r.day=(select d from clock)))
  from videos having count(*)>0
$$;

-- An accepted last view can complete its item, never the assignment.
alter function public.hw_finish_watched_assignment(uuid) rename to hw_auto_finish_before_watch_days;
create function public.hw_finish_watched_assignment(p_token uuid) returns void
language plpgsql set search_path=pg_catalog,public as $$
begin
  if exists(select from homework_attempts t join homework_assignments a on a.id=t.assignment_id
      where t.token=p_token and a.settings ?| array['dailySchedule','shortRepeat']) then
    perform hw_auto_finish_before_watch_days(p_token);
  end if;
end $$;

alter function public.hw_state(uuid) rename to hw_state_before_watch_days;
create function public.hw_state(p_token uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=hw_state_before_watch_days(p_token); status jsonb;
begin
  if doc->>'finished'='false' or exists(select from homework_watch_submissions r
      join homework_attempts t on r.attempt_id=t.id where t.token=p_token and r.final and r.day=(now() at time zone 'Asia/Seoul')::date) then
    select hw_watch_day(t) into status from homework_attempts t where t.token=p_token;
    if status is not null then return doc||jsonb_build_object('watchDay',status||jsonb_build_object('serverTime',now())); end if;
  end if;
  return doc;
end $$;

-- Keep the ordinary finisher (including grading, submission and sensors)
-- private for watch days so stale clients cannot submit on item_complete.
alter function public.hw_finish(uuid) rename to hw_finish_before_watch_days;
create function public.hw_finish(p_token uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if exists(select from homework_attempts t where t.token=p_token and t.finished_at is null
    and hw_watch_day(t) is not null) then raise exception 'incomplete'; end if;
  return hw_finish_before_watch_days(p_token);
end $$;

create function public.hw_submit_watch_day(p_token uuid,p_day date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  t homework_attempts:=hw_attempt_for(p_token,true); a homework_assignments;
  status jsonb; result jsonb; award boolean; final_day boolean; layout uuid[];
begin
  select * into strict a from homework_assignments where id=t.assignment_id for share;
  select * into strict t from homework_attempts where id=t.id for update;
  select receipt into result from homework_watch_submissions where attempt_id=t.id and day=p_day;
  if found then return result; end if;
  if t.finished_at is not null or a.closed_at is not null or now()>a.due_at then raise exception 'closed'; end if;
  t:=hw_attempt_for(p_token);
  status:=hw_watch_day(t);
  if status is null or p_day is null or p_day<>(status->>'day')::date or status->>'ready'<>'true' then raise exception 'incomplete'; end if;
  -- Only retry missing awards for THIS attempt and server day. Never backfill older days.
  if status->>'today'<>status->>'stamps' then
    perform hw_store_watch_stamps(t.assignment_id,t.id,w.item_id,w.id)
      from homework_watch_views w where w.attempt_id=t.id and (w.completed_at at time zone 'Asia/Seoul')::date=p_day
        and not exists(select from homework_watch_stamps s where s.view_id=w.id);
    status:=hw_watch_day(t);
    if status->>'today'<>status->>'stamps' then raise exception 'incomplete'; end if;
  end if;
  layout:=hw_attempt_layout(t);
  if exists(select from unnest(layout) slot where not (status->'capped' ? slot::text)
     and not exists(select from homework_item_attempts x where x.attempt_id=t.id and x.item_id=slot and x.finished_at is not null))
     then raise exception 'incomplete'; end if;
  perform hw_require_reviews(t);
  award:=status->>'regularDone'='false' and exists(select from homework_items i
    where i.id=any(layout) and i.config->>'watch' is distinct from 'true');
  final_day:=(status->>'final')::boolean;
  if final_day then
    result:=hw_finish_before_watch_days(p_token);
    if not exists(select from homework_attempts where id=t.id and finished_at is not null) then raise exception 'incomplete'; end if;
  else
    select jsonb_build_object('score',count(*) filter(where correct),'total',count(*)) into result
      from homework_answers where attempt_id=t.id and item_id=any(layout);
  end if;
  result:=result||jsonb_build_object('reward',jsonb_build_object('final',final_day,'views',status->'views',
    'goal',status->'goal','videos',status->'videos','regular',award,'stamps',(status->>'stamps')::int+award::int));
  insert into homework_watch_submissions(attempt_id,assignment_id,student_id,academy_id,title,regular_stamp,final,receipt)
    values(t.id,a.id,t.student_id,a.academy_id,a.title,award,final_day,result);
  return result;
end $$;

revoke all on function public.hw_watch_day(homework_attempts),public.hw_finish_watched_assignment(uuid),
  public.hw_state_before_watch_days(uuid),public.hw_finish_before_watch_days(uuid),
  public.hw_state(uuid),public.hw_finish(uuid),public.hw_submit_watch_day(uuid,date) from public,anon,authenticated;
grant execute on function public.hw_state(uuid),public.hw_finish(uuid),public.hw_submit_watch_day(uuid,date) to anon,authenticated;

create or replace function public.hw_submission_candidate(a public.homework_assignments, t public.homework_attempts)
returns jsonb language plpgsql set search_path=pg_catalog,public as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
  layout uuid[] := public.hw_attempt_layout(t);
  round_key text := coalesce(t.short_round,1)::text;
  reviews jsonb;
  status jsonb:=public.hw_watch_day(t);
begin
  if t.finished_at is not null or a.closed_at is not null or a.due_at < now() then return null; end if;
  if a.settings ? 'dailySchedule' then
    if t.completed_day=today or coalesce(t.practice_day,(t.started_at at time zone 'Asia/Seoul')::date)<>today then return null; end if;
    round_key := today::text;
    layout := array(select id from unnest(layout) id where id in
      (select item_id from public.hw_daily_work(a,t,today)));
  end if;

  if status is not null then
    if status->>'ready'<>'true' or status->>'receipt' is not null then return null; end if;
    layout:=array(select slot from unnest(layout) slot where not (status->'capped' ? slot::text));
  elsif not exists(select from public.homework_items i where i.id=any(layout)
      and not coalesce((i.config->>'watch')::boolean,false)
      and not (i.kind='shadowing' and coalesce((i.config->>'kids')::boolean,false))) then return null;
  end if;
  if exists(select from unnest(layout) slots(required_id) where not exists(
      select from public.homework_item_attempts x where x.attempt_id=t.id and x.item_id=required_id and x.finished_at is not null))
    then return null;
  end if;
  if status->>'regularDone'='true' then return 'true'; end if;
  -- Use the same required choice review check as final submission (197). A wrong retry counts.
  begin
    perform public.hw_require_reviews(t);
  exception when raise_exception then
    if sqlerrm='incomplete' then return null; end if;
    raise;
  end;

  -- Older meaning retries and word practice use device bookmarks. Only send items
  -- with potential outstanding work, never voice paths, transcripts or the attempt token.
  select jsonb_agg(jsonb_build_object('item',public.hw_public_item(i),
    'meta',jsonb_build_object('recordingCheck',x.meta->'recordingCheck','missedRounds',x.meta->'missedRounds'),
    'misses',misses.data) order by i.position) into reviews
  from public.homework_items i join public.homework_item_attempts x on x.item_id=i.id and x.attempt_id=t.id
  cross join lateral (
    select jsonb_agg(jsonb_build_object('index',h.q_index,'answer',public.hw_answer_text(i.content->'questions'->h.q_index))) data
    from public.homework_answers h where h.attempt_id=t.id and h.item_id=i.id and not h.correct
  ) misses
  where i.id=any(layout) and (x.meta->>'recordingCheck'='different' or x.meta->'missedRounds' <> '[]'::jsonb
    or (misses.data is not null and not coalesce(i.config#>>'{block,method}'='material:choice'
      and i.config->'block' ? 'autoReview',false)));
  if reviews is null then return 'true'::jsonb; end if;
  return jsonb_build_object('round',round_key,'reviews',reviews,
    'scope',encode(sha256(convert_to(t.token::text,'UTF8')),'hex'));
end $$;
create or replace function public.student_home(p_token uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare home jsonb := public.student_home_before_submission_status(p_token); rows jsonb;
begin
  if jsonb_typeof(home->'homework') is distinct from 'array' or home#>>'{features,homework}' is distinct from 'true' then return home; end if;
  select coalesce(jsonb_agg(case when t.id is null then entry else
    entry || jsonb_build_object('submission',public.hw_submission_candidate(a,t),
      'watchSubmitted',exists(select from homework_watch_submissions r where r.attempt_id=t.id and r.day=(now() at time zone 'Asia/Seoul')::date)) end order by ord),'[]'::jsonb) into rows
  from jsonb_array_elements(home->'homework') with ordinality e(entry,ord)
  left join public.homework_assignment_targets g on g.access_token=entry->>'access' and entry->>'started'='true' and entry->>'done'='false'
  left join public.homework_assignments a on a.id=g.assignment_id
  left join public.homework_attempts t on t.assignment_id=a.id and t.student_id=g.student_id and t.finished_at is null;
  return jsonb_set(home,'{homework}',rows);
end $$;

-- Add today's per-video count to the existing staff-authorized result rows.
alter function public.hw_watch_summary(uuid) rename to hw_watch_summary_before_days;
revoke all on function public.hw_watch_summary_before_days(uuid) from public,anon,authenticated;
create function public.hw_watch_summary(p_assignment_id uuid) returns jsonb
language sql security definer set search_path=pg_catalog,public as $$
  select coalesce(jsonb_agg(entry||jsonb_build_object('today_views',(
    select count(*) from homework_watch_views w join homework_attempts t on t.id=w.attempt_id
    where t.assignment_id=p_assignment_id and t.student_id=(entry->>'student_id')::uuid
      and w.item_id=(entry->>'item_id')::uuid and (w.completed_at at time zone 'Asia/Seoul')::date=(now() at time zone 'Asia/Seoul')::date
  )) order by ord),'[]') from jsonb_array_elements(hw_watch_summary_before_days(p_assignment_id)) with ordinality e(entry,ord)
$$;
revoke all on function public.hw_watch_summary(uuid) from public;
grant execute on function public.hw_watch_summary(uuid) to authenticated;

-- Completion notices remain unchanged. A submitted watch assignment no longer
-- creates an extra implicit finished_at stamp in any of the three calendars.
do $migration$
declare spec record; ddl text;
begin
  for spec in select * from (values
    ('student_completed_stamps(uuid,date,date)','at.finished_at is not null',
     ' and not exists(select from homework_watch_submissions r where r.attempt_id=at.id and r.final)'),
    ('parent_live_calendar(text,date,date)','and n.happened_at>=p_from',
     null),
    ('staff_student_live_calendar(uuid,date,date)','and n.happened_at>=p_from',
     null),
    ('hw_retain_closed_stamps()', 'where assignment_id=old.id and finished_at is not null',
     ' and not exists(select from homework_watch_submissions z where z.attempt_id=homework_attempts.id and z.final)')
  ) specs(signature,marker,suffix) loop
    ddl:=pg_get_functiondef(('public.'||spec.signature)::regprocedure);
    if strpos(ddl,spec.marker)=0 then raise exception 'Unexpected calendar function %',spec.signature; end if;
    execute replace(ddl,spec.marker,case when spec.suffix is null then
      $predicate$and not (n.source='online' and n.kind='completed' and exists(select from homework_watch_submissions z
        where z.assignment_id=n.assignment_id and z.student_id=n.student_id and z.final)) $predicate$||spec.marker
      else spec.marker||spec.suffix end);
  end loop;
end $migration$;

create function public.hw_regular_watch_calendar(p_student uuid,p_from date,p_to date,p_parent boolean)
returns jsonb language sql stable set search_path=pg_catalog,public as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind','done','day',r.day,'title',r.title) order by r.submitted_at),'[]')
  from homework_watch_submissions r join students s on s.id=r.student_id and s.academy_id=r.academy_id
  left join parent_class_channels c on c.class_id=s.class_id
  where r.student_id=p_student and r.regular_stamp and r.day between p_from and p_to
    and (not p_parent or (s.archived_at is null and (parent_channels(s.class_id)->>'completed')::boolean
      and r.submitted_at>=coalesce((c.enabled_since->>'completed')::timestamptz,'-infinity')
      and exists(select from parent_homework_rows h where h.source='online' and h.student_id=s.id and h.assignment_id=r.assignment_id)))
$$;
revoke all on function public.hw_regular_watch_calendar(uuid,date,date,boolean) from public,anon,authenticated;

create or replace function public.student_stamps(p_token uuid,p_from date,p_to date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare original jsonb:=student_stamps_before_watch(p_token,p_from,p_to); sid uuid;
begin
  if jsonb_typeof(original)<>'array' then return original; end if;
  sid:=student_session_student(p_token);
  return original || hw_watch_calendar(sid,p_from,p_to,false) || hw_regular_watch_calendar(sid,p_from,p_to,false);
end $$;

create or replace function public.parent_calendar(p_token text,p_from date,p_to date) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
  select parent_calendar_before_watch(p_token,p_from,p_to) ||
    hw_watch_calendar((parent_resolve(p_token)).student_id,p_from,p_to,true) ||
    hw_regular_watch_calendar((parent_resolve(p_token)).student_id,p_from,p_to,true)
$$;

create or replace function public.staff_student_calendar(p_student uuid,p_from date,p_to date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare live jsonb:=staff_student_live_calendar(p_student,p_from,p_to);
begin
  return live || hw_retained_calendar(p_student,p_from,p_to,'staff') ||
    hw_watch_calendar(p_student,p_from,p_to,false) || hw_regular_watch_calendar(p_student,p_from,p_to,false);
end $$;
notify pgrst,'reload schema';
commit;
