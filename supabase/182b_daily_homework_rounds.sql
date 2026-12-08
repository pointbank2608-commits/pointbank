begin;
create function public.hw_daily_roll(p_token uuid) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare day date:=(now() at time zone 'Asia/Seoul')::date; t public.homework_attempts; a public.homework_assignments;
  prior date; reset_ids uuid[]; next_token uuid;
begin
  select * into t from public.homework_attempts where token=p_token for update;
  if not found then
    next_token:=public.hw_short_resume(p_token);
    if next_token is null then raise exception 'not_found'; end if;
    return next_token;
  end if;
  perform public.hw_attempt_for(p_token,true);
  select * into strict a from public.homework_assignments where id=t.assignment_id;
  prior:=coalesce(t.practice_day,(t.started_at at time zone 'Asia/Seoul')::date);
  if not a.settings ? 'dailySchedule' or prior>=day or t.finished_at is not null then return p_token; end if;
  select array_agg(item_id) into reset_ids from public.hw_daily_work(a,t,day);
  if reset_ids is null and a.settings->>'dailySchedule'='mastery' and
    exists(select from public.homework_daily_recall where attempt_id=t.id) then
    -- The last answer was saved before midnight but its final submit response was lost.
    perform public.hw_finish_before_daily(p_token);
    return p_token;
  end if;
  insert into public.homework_short_rounds(attempt_id,round_no,previous_key,score,total,activities,answers,
    practice_day,day_completed,watch_records,hint_records)
  select t.id,t.short_round,md5(p_token::text),count(*) filter(where h.correct),count(*),
    coalesce((select jsonb_agg(to_jsonb(x)) from public.homework_item_attempts x where x.attempt_id=t.id and x.item_id=any(reset_ids)),'[]'),
    coalesce(jsonb_agg(to_jsonb(h)),'[]'), prior, t.completed_day is not distinct from prior,
    (select jsonb_agg(to_jsonb(w)) from public.homework_watch_views w where w.attempt_id=t.id and w.item_id=any(reset_ids)),
    (select jsonb_agg(to_jsonb(s)) from public.homework_spelling_hints s where s.attempt_id=t.id and s.item_id=any(reset_ids))
    from public.homework_answers h where h.attempt_id=t.id and h.item_id=any(reset_ids);
  delete from public.homework_answers where attempt_id=t.id and item_id=any(reset_ids);
  delete from public.homework_watch_views where attempt_id=t.id and item_id=any(reset_ids);
  delete from public.homework_spelling_hints where attempt_id=t.id and item_id=any(reset_ids);
  delete from public.homework_item_attempts where attempt_id=t.id and item_id=any(reset_ids);
  update public.homework_attempts set practice_day=day, short_round=short_round+1,token=gen_random_uuid()
    where id=t.id returning token into next_token;
  return next_token;
end $$;

alter function public.hw_state(uuid) rename to hw_state_before_daily;
create function public.hw_state(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare s jsonb:=public.hw_state_before_daily(p_token); t public.homework_attempts; a public.homework_assignments;
  day date:=(now() at time zone 'Asia/Seoul')::date; active_ids uuid[];
begin
  select * into t from public.homework_attempts where token=p_token;
  select * into a from public.homework_assignments where id=t.assignment_id;
  if not a.settings ? 'dailySchedule' or t.finished_at is not null then return s; end if;
  select array_agg(item_id) into active_ids from public.hw_daily_work(a,t,day);
  return s || jsonb_build_object('daily',jsonb_build_object('day',day,'done',coalesce(t.completed_day=day,false),
    'renew',coalesce(t.practice_day,(t.started_at at time zone 'Asia/Seoul')::date)<day),
    'items',coalesce((select jsonb_agg(item order by ord) from jsonb_array_elements(s->'items') with ordinality e(item,ord)
      where (item->>'id')::uuid=any(active_ids)), '[]'::jsonb),
    'answers',coalesce((select jsonb_agg(entry order by ord) from jsonb_array_elements(s->'answers') with ordinality e(entry,ord)
      where (entry->>'item_id')::uuid=any(active_ids)), '[]'::jsonb),
    'item_attempts',coalesce((select jsonb_agg(entry order by ord) from jsonb_array_elements(s->'item_attempts') with ordinality e(entry,ord)
      where (entry->>'item_id')::uuid=any(active_ids)), '[]'::jsonb));
end $$;

alter function public.hw_finish(uuid) rename to hw_finish_before_daily;
create function public.hw_finish(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t public.homework_attempts; a public.homework_assignments; day date:=(now() at time zone 'Asia/Seoul')::date;
begin
  select * into t from public.homework_attempts where token=p_token for update;
  select * into a from public.homework_assignments where id=t.assignment_id;
  if a.id is null or not a.settings ? 'dailySchedule' or t.finished_at is not null then return public.hw_finish_before_daily(p_token); end if;
  perform public.hw_attempt_for(p_token,true);
  if t.completed_day=day then return jsonb_build_object('today_done',true); end if;
  perform public.hw_attempt_for(p_token);
  if exists(select from public.hw_daily_work(a,t,day) where not done_today) then raise exception 'incomplete'; end if;
  if day=(a.due_at at time zone 'Asia/Seoul')::date or (a.settings->>'dailySchedule'='mastery' and
    exists(select from public.homework_items i where i.assignment_id=a.id and i.config#>>'{block,groupKey}'='daily-word-check')
    and not exists(select from public.homework_items i where i.assignment_id=a.id and i.config#>>'{block,groupKey}'='daily-word-check'
      and (select count(*) from public.homework_daily_recall h where h.attempt_id=t.id and h.item_id=i.id)<2)) then
    return public.hw_finish_before_daily(p_token);
  end if;
  update public.homework_attempts set completed_day=day where id=t.id;
  return jsonb_build_object('today_done',true);
end $$;
revoke all on function public.hw_state_before_daily(uuid),public.hw_finish_before_daily(uuid),
  public.hw_daily_roll(uuid),public.hw_state(uuid),public.hw_finish(uuid) from public,anon,authenticated;
grant execute on function public.hw_daily_roll(uuid),public.hw_state(uuid),public.hw_finish(uuid) to anon,authenticated;
commit;
