begin;
set local lock_timeout='5s';
alter function public.hw_state(uuid) rename to hw_state_before_vocabulary;
create function public.hw_state(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t public.homework_attempts; a public.homework_assignments; s jsonb; plan jsonb;
begin
  perform public.hw_vocabulary_freeze(p_token);
  s:=public.hw_state_before_vocabulary(p_token);
  select * into t from public.homework_attempts where token=p_token;
  select * into a from public.homework_assignments where id=t.assignment_id;
  if not a.settings ? 'vocabulary' then return s; end if;
  plan:=public.hw_vocabulary_plan(a,t,(now() at time zone 'Asia/Seoul')::date);
  return s||jsonb_build_object('vocabulary',plan-'keys'||jsonb_build_object('mode',a.settings->>'dailySchedule'));
end $$;

alter function public.hw_daily_roll(uuid) rename to hw_daily_roll_before_vocabulary;
create function public.hw_daily_roll(p_token uuid) returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare t public.homework_attempts; a public.homework_assignments; ids uuid[]; next_token uuid;
  today date:=(now() at time zone 'Asia/Seoul')::date; prior date;
begin
  select * into t from public.homework_attempts where token=p_token for update;
  select * into a from public.homework_assignments where id=t.assignment_id;
  if not coalesce(a.settings ? 'vocabulary',false) then return public.hw_daily_roll_before_vocabulary(p_token); end if;
  perform public.hw_attempt_for(p_token,true);
  prior:=coalesce(t.practice_day,(t.started_at at time zone 'Asia/Seoul')::date);
  if prior>=today or t.finished_at is not null then return p_token; end if;
  select array_agg(i.id) into ids from public.homework_items i where i.assignment_id=a.id and
    i.config#>>'{block,vocabularyKey}'=any((select d.word_keys from public.homework_vocabulary_days d where d.attempt_id=t.id and d.day=prior)::text[]);
  insert into public.homework_short_rounds(attempt_id,round_no,previous_key,score,total,activities,answers,
    practice_day,day_completed,watch_records,hint_records)
  select t.id,t.short_round,md5(p_token::text),count(*) filter(where h.correct),count(*),
    coalesce((select jsonb_agg(to_jsonb(x)) from public.homework_item_attempts x where x.attempt_id=t.id and x.item_id=any(ids)),'[]'),
    coalesce(jsonb_agg(to_jsonb(h)),'[]'),prior,t.completed_day is not distinct from prior,'[]','[]'
    from public.homework_answers h where h.attempt_id=t.id and h.item_id=any(ids);
  delete from public.homework_answers where attempt_id=t.id and item_id=any(ids);
  delete from public.homework_spelling_hints where attempt_id=t.id and item_id=any(ids);
  delete from public.homework_item_attempts where attempt_id=t.id and item_id=any(ids);
  update public.homework_attempts set practice_day=today,short_round=short_round+1,token=gen_random_uuid()
    where id=t.id returning token into next_token;
  perform public.hw_vocabulary_freeze(next_token);
  return next_token;
end $$;

-- Verify the frozen daily scope before any grading/idempotency lookup. Old assignments delegate unchanged.
create function public.hw_vocabulary_guard(p_token uuid,p_item uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare t public.homework_attempts; a public.homework_assignments;
begin
  t:=public.hw_attempt_for(p_token);
  select * into a from public.homework_assignments where id=t.assignment_id;
  if not a.settings ? 'vocabulary' then return; end if;
  perform public.hw_vocabulary_freeze(p_token);
  if not exists(select from public.hw_daily_work(a,t,(now() at time zone 'Asia/Seoul')::date) where item_id=p_item)
    then raise exception 'not_found'; end if;
end $$;
alter function public.hw_submit(uuid,uuid,int,text,uuid,int) rename to hw_submit_before_vocabulary;
create function public.hw_submit(p_token uuid,p_item_id uuid,p_q_index int,p_response text,p_client_id uuid,p_ms int)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform public.hw_vocabulary_guard(p_token,p_item_id);
  return public.hw_submit_before_vocabulary(p_token,p_item_id,p_q_index,p_response,p_client_id,p_ms);
end $$;
alter function public.hw_progress(uuid,uuid,text,jsonb,uuid) rename to hw_progress_before_vocabulary;
create function public.hw_progress(p_token uuid,p_item_id uuid,p_event text,p_meta jsonb,p_client_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare r jsonb; t public.homework_attempts; k text;
begin
  perform public.hw_vocabulary_guard(p_token,p_item_id);
  r:=public.hw_progress_before_vocabulary(p_token,p_item_id,p_event,p_meta,p_client_id);
  select * into t from public.homework_attempts where token=p_token;
  select i.config#>>'{block,vocabularyKey}' into k from public.homework_items i
    join public.homework_assignments a on a.id=i.assignment_id where i.id=p_item_id and a.settings ? 'vocabulary';
  if k is not null and not exists(select from public.homework_items i where i.assignment_id=t.assignment_id
    and i.config#>>'{block,vocabularyKey}'=k and i.config#>>'{block,groupKey}' is distinct from 'daily-word-check'
    and not exists(select from public.homework_item_attempts x where x.attempt_id=t.id and x.item_id=i.id and x.finished_at is not null)) then
    insert into public.homework_vocabulary_introductions(attempt_id,word_key,day) values(t.id,k,(now() at time zone 'Asia/Seoul')::date) on conflict do nothing;
  end if;
  if exists(select from public.homework_items i join public.homework_item_attempts x on x.item_id=i.id
    where i.id=p_item_id and x.attempt_id=t.id and x.finished_at is not null and i.config#>>'{block,groupKey}'='daily-word-check') then
    update public.homework_vocabulary_introductions set reviewed_day=(now() at time zone 'Asia/Seoul')::date where attempt_id=t.id and word_key=k;
  end if;
  return r;
end $$;

alter function public.hw_finish(uuid) rename to hw_finish_before_vocabulary;
create function public.hw_finish(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t public.homework_attempts; a public.homework_assignments; plan jsonb; v_score int; v_total int;
  today date:=(now() at time zone 'Asia/Seoul')::date;
begin
  select * into t from public.homework_attempts where token=p_token for update;
  select * into a from public.homework_assignments where id=t.assignment_id;
  if not coalesce(a.settings ? 'vocabulary',false) then return public.hw_finish_before_vocabulary(p_token); end if;
  perform public.hw_attempt_for(p_token,true);
  if t.finished_at is not null then return jsonb_build_object('score',t.score,'total',t.total); end if;
  if t.completed_day=today then return jsonb_build_object('today_done',true); end if;
  perform public.hw_attempt_for(p_token);
  perform public.hw_vocabulary_freeze(p_token);
  if exists(select from public.hw_daily_work(a,t,today) where not done_today) then raise exception 'incomplete'; end if;
  plan:=public.hw_vocabulary_plan(a,t,today);
  if (a.settings->>'dailySchedule'<>'deadline' and (plan->>'remaining')::int=0)
    or today=(a.due_at at time zone 'Asia/Seoul')::date then
    -- Period completion is explicitly distinct from recall confirmation. Do not fabricate unattempted rows.
    select count(*) filter(where correct),count(*) into v_score,v_total from public.homework_answers where attempt_id=t.id;
    update public.homework_attempts set finished_at=now(),last_seen_at=now(),score=v_score,total=v_total,
      submitted_item_ids=public.hw_attempt_layout(t) where id=t.id;
    insert into public.learning_events(academy_id,student_id,assignment_id,attempt_id,event_type,meta)
      values(a.academy_id,t.student_id,a.id,t.id,'assignment_complete',jsonb_build_object('score',v_score,'total',v_total,
        'vocabulary_rule','later-two-days-v1','confirmed',(plan->>'confirmed')::int,'unconfirmed',(plan->>'remaining')::int,
        'completion_reason',case when (plan->>'remaining')::int=0 then 'confirmed' else 'deadline' end));
    return jsonb_build_object('score',v_score,'total',v_total);
  end if;
  update public.homework_attempts set completed_day=today where id=t.id;
  return jsonb_build_object('today_done',true);
end $$;
revoke all on function public.hw_state_before_vocabulary(uuid),public.hw_daily_roll_before_vocabulary(uuid),
  public.hw_vocabulary_guard(uuid,uuid),public.hw_submit_before_vocabulary(uuid,uuid,int,text,uuid,int),
  public.hw_progress_before_vocabulary(uuid,uuid,text,jsonb,uuid),public.hw_finish_before_vocabulary(uuid),
  public.hw_state(uuid),public.hw_daily_roll(uuid),public.hw_submit(uuid,uuid,int,text,uuid,int),
  public.hw_progress(uuid,uuid,text,jsonb,uuid),public.hw_finish(uuid) from public,anon,authenticated;
grant execute on function public.hw_state(uuid),public.hw_daily_roll(uuid),public.hw_submit(uuid,uuid,int,text,uuid,int),
  public.hw_progress(uuid,uuid,text,jsonb,uuid),public.hw_finish(uuid) to anon,authenticated;
commit;
