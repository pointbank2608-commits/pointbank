-- One assignment/target. Separate each Korean calendar day's responses and retain the original records.
begin;
alter table public.homework_attempts add column practice_day date, add column completed_day date;
alter table public.homework_short_rounds add column practice_day date, add column day_completed boolean,
  add column watch_records jsonb, add column hint_records jsonb;
create table public.homework_daily_recall (
  attempt_id uuid references public.homework_attempts on delete cascade,
  item_id uuid references public.homework_items on delete cascade,
  day date not null, primary key(attempt_id,item_id,day)
);
alter table public.homework_daily_recall enable row level security;
revoke all on public.homework_daily_recall from public,anon,authenticated;

alter function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) rename to hw_assign_before_daily;
create function public.hw_assign_draft(p_class uuid,p_draft jsonb,p_students uuid[],p_due timestamptz,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare mode text := p_draft->>'dailySchedule'; r jsonb;
begin
  -- The original function verifies the request digest, recipient list and teacher access.
  r:=public.hw_assign_before_daily(p_class,p_draft,p_students,p_due,p_request);
  if mode is null then return r; end if;
  if mode not in ('deadline','mastery') or p_draft ? 'shortRepeat' or (mode='deadline' and p_due is null)
    then raise exception 'invalid_daily_schedule'; end if;
  if mode='mastery' and not exists(select from jsonb_array_elements(p_draft->'items') i
      where i#>>'{config,block,groupKey}'='daily-word-check' and i#>>'{content,questions,0,qtype}'='text')
    then raise exception 'missing_word_checks'; end if;
  if exists(select from jsonb_array_elements(p_draft->'items') i
     where (i#>>'{config,targetViews}')::int > (i#>>'{config,watchDailyMax}')::int)
    then raise exception 'daily_watch_limit'; end if;
  update public.homework_assignments set settings=settings||jsonb_build_object('dailySchedule',mode)
    where id=(r->>'id')::uuid and settings->>'dailySchedule' is distinct from mode;
  if p_due is null then
    -- Material personal links still require the matching student portal session.
    update public.homework_assignment_targets set token_expires_at=null where assignment_id=(r->>'id')::uuid;
  end if;
  return r;
end $$;
revoke all on function public.hw_assign_before_daily(uuid,jsonb,uuid[],timestamptz,uuid),
  public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) to authenticated;

-- A homework_answers row is the server-graded first submission, independent of retries.
create function public.hw_daily_record_recall() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  insert into public.homework_daily_recall
    select new.attempt_id,i.id,(h.answered_at at time zone 'Asia/Seoul')::date
    from public.homework_items i join public.homework_assignments a on a.id=i.assignment_id
    join public.homework_answers h on h.item_id=i.id and h.attempt_id=new.attempt_id and h.q_index=0 and h.correct
    where i.id=new.item_id and a.settings->>'dailySchedule'='mastery'
      and i.config#>>'{block,groupKey}'='daily-word-check'
      and (h.answered_at at time zone 'Asia/Seoul')::date=(new.finished_at at time zone 'Asia/Seoul')::date
      and i.content#>>'{questions,0,gen}'='daily-word-check-v1'
    on conflict do nothing;
  return new;
end $$;
revoke all on function public.hw_daily_record_recall() from public,anon,authenticated;
create trigger hw_daily_recall after insert or update of finished_at on public.homework_item_attempts for each row when(new.finished_at is not null)
  execute function public.hw_daily_record_recall();

-- Used for both the portal and the runner. Count only previous days when determining today's items.
create function public.hw_daily_work(a public.homework_assignments,t public.homework_attempts,p_day date)
returns table(item_id uuid,group_key text,word_check boolean,done_today boolean)
language sql stable set search_path=pg_catalog,public as $$
  select i.id,coalesce(i.config#>>'{block,groupKey}',i.id::text),
    coalesce(i.config#>>'{block,groupKey}'='daily-word-check',false),
    x.finished_at is not null and (x.finished_at at time zone 'Asia/Seoul')::date=p_day
  from public.homework_items i left join public.homework_item_attempts x on x.item_id=i.id and x.attempt_id=t.id
  cross join lateral (select count(*) prior from public.homework_daily_recall h
    where h.item_id=i.id and h.attempt_id=t.id and h.day<p_day) hits
  where i.assignment_id=a.id and (a.settings->>'dailySchedule'='deadline' or
    case when i.config#>>'{block,groupKey}'='daily-word-check' then hits.prior<2
         else x.finished_at is null or (x.finished_at at time zone 'Asia/Seoul')::date=p_day end)
$$;
revoke all on function public.hw_daily_work(public.homework_assignments,public.homework_attempts,date) from public,anon,authenticated;

-- Keep old tabs/offline queues from applying yesterday's work to a new day.
alter function public.hw_attempt_for(uuid,boolean) rename to hw_attempt_before_daily;
create function public.hw_attempt_for(p_token uuid,p_read boolean default false) returns public.homework_attempts
language plpgsql security definer set search_path=pg_catalog,public as $$
declare t public.homework_attempts:=public.hw_attempt_before_daily(p_token,p_read); day date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if not p_read and exists(select from public.homework_assignments where id=t.assignment_id and settings ? 'dailySchedule') then
    select * into t from public.homework_attempts where token=p_token for update;
    if not found then raise exception 'not_found'; end if;
    if t.finished_at is not null or t.completed_day=day or coalesce(t.practice_day,(t.started_at at time zone 'Asia/Seoul')::date)<>day
      then raise exception 'closed'; end if;
  end if;
  return t;
end $$;
revoke all on function public.hw_attempt_before_daily(uuid,boolean),public.hw_attempt_for(uuid,boolean) from public,anon,authenticated;

-- A next-day first response is fresh recall. Keep the original event type and add its day.
create or replace function public.hw_tag_repeat_event() returns trigger language plpgsql set search_path=public as $$
declare t public.homework_attempts; mode text;
begin
  select * into t from public.homework_attempts where id=new.attempt_id;
  select settings->>'dailySchedule' into mode from public.homework_assignments where id=t.assignment_id;
  if mode is not null then
    new.meta:=coalesce(new.meta,'{}')||jsonb_build_object('practice_day',
      coalesce(t.practice_day,(t.started_at at time zone 'Asia/Seoul')::date),'schedule',mode);
  elsif t.short_round>1 then
    new.meta:=coalesce(new.meta,'{}')||jsonb_build_object('short_round',t.short_round);
    if new.event_type='answer' then new.event_type:='retry_answer'; end if;
  end if;
  return new;
end $$;
commit;
