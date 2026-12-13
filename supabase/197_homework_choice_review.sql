-- Published choice items opt in explicitly. Older activities keep their original scores.
begin;
set local lock_timeout='5s';

-- Store per-question progress with the item so day/round snapshots and hw_state carry it.
-- First answers remain discoverable even after the effective grade is promoted.
create function public.hw_choice_review(p_token uuid,p_item uuid,p_idx int,p_step text,p_response text,p_ms int,p_version text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts; i homework_items; ia homework_item_attempts; a homework_answers;
  q jsonb; r jsonb; data jsonb; graded jsonb; k text:=p_idx::text;
begin
  select * into t from homework_attempts where token=p_token for update;
  t:=hw_attempt_for(p_token);
  if t.finished_at is not null or not (p_item=any(hw_attempt_layout(t))) then raise exception 'closed'; end if;
  select * into i from homework_items where id=p_item and assignment_id=t.assignment_id
    and config#>>'{block,method}'='material:choice' and config#>'{block,autoReview}'='true';
  if not found or p_idx<0 then raise exception 'not_found'; end if;
  q:=i.content->'questions'->p_idx;
  select * into ia from homework_item_attempts where item_id=p_item and attempt_id=t.id for update;
  if ia.finished_at is null or coalesce(ia.meta->>'revision','') is distinct from p_version then raise exception 'incomplete'; end if;
  select * into a from homework_answers where attempt_id=t.id and item_id=p_item and q_index=p_idx;
  if not found then raise exception 'incomplete'; end if;
  data:=coalesce(ia.meta->'choiceReview','{}');
  r:=data->k;
  if r ? 'correct' then return r || jsonb_build_object('answer',hw_answer_text(q)); end if;
  if a.correct then raise exception 'bad_response'; end if;
  r:=coalesce(r,jsonb_build_object('firstResponse',a.response,'firstCorrect',false,'word',q->>'word',
    'contentId',q->>'contentId','meaning',hw_answer_text(q),'startedAt',now()));
  if p_step='study' then
    r:=r||'{"studied":true}'::jsonb;
  elsif p_step='retry' then
    if r->'studied' is distinct from 'true'::jsonb or coalesce(p_response,'') !~ '^[0-9]$'
       or p_response::int>=jsonb_array_length(q->'choices') then raise exception 'bad_response'; end if;
    graded:=hw_submit(p_token,p_item,p_idx,p_response,gen_random_uuid(),p_ms);
    r:=r||jsonb_build_object('response',p_response,'correct',graded->'correct','finishedAt',now());
    update homework_answers set correct=(graded->>'correct')::boolean,response=p_response
      where attempt_id=t.id and item_id=p_item and q_index=p_idx;
  elsif p_step is distinct from 'intro' then raise exception 'bad_event'; end if;
  update homework_item_attempts set meta=meta||jsonb_build_object('choiceReview',data||jsonb_build_object(k,r)),
    score=(select count(*) from homework_answers where attempt_id=t.id and item_id=p_item and correct)
    where id=ia.id;
  return r||jsonb_build_object('answer',hw_answer_text(q));
end $$;
revoke all on function public.hw_choice_review(uuid,uuid,int,text,text,int,text) from public;
grant execute on function public.hw_choice_review(uuid,uuid,int,text,text,int,text) to anon,authenticated;

-- Require an attempt, never a passing score. Limit checks to the current active layout.
create function public.hw_require_reviews(t homework_attempts) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if t.finished_at is null and exists(
    select from homework_answers a join homework_items i on i.id=a.item_id
    join homework_item_attempts x on x.attempt_id=a.attempt_id and x.item_id=a.item_id
    where a.attempt_id=t.id and not a.correct and a.item_id=any(hw_attempt_layout(t))
      and i.config#>>'{block,method}'='material:choice' and i.config#>'{block,autoReview}'='true'
      and x.meta->'choiceReview'->(a.q_index::text)->'correct' is null
  ) then raise exception 'incomplete'; end if;
end $$;
revoke all on function public.hw_require_reviews(homework_attempts) from public,anon,authenticated;

alter function public.hw_finish(uuid) rename to hw_finish_before_choice_review;
revoke all on function public.hw_finish_before_choice_review(uuid) from public,anon,authenticated;
create function public.hw_finish(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts;
begin
  select * into t from homework_attempts where token=p_token for update;
  if found then perform hw_require_reviews(t); end if;
  return hw_finish_before_choice_review(p_token);
end $$;
revoke all on function public.hw_finish(uuid) from public;
grant execute on function public.hw_finish(uuid) to anon,authenticated;

alter function public.hw_short_finish(uuid) rename to hw_short_finish_before_choice_review;
revoke all on function public.hw_short_finish_before_choice_review(uuid) from public,anon,authenticated;
create function public.hw_short_finish(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts;
begin
  select * into t from homework_attempts where token=p_token for update;
  if found then perform hw_require_reviews(t); end if;
  return hw_short_finish_before_choice_review(p_token);
end $$;
revoke all on function public.hw_short_finish(uuid) from public;
grant execute on function public.hw_short_finish(uuid) to anon,authenticated;

-- Preserve teacher access checks and add the original misses for opted-in items only.
create or replace function public.hw_block_results(p_assignment uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog,public as $$
declare a uuid := public.hw_staff_academy(); c uuid;
begin
 select class_id into c from public.homework_assignments where id=p_assignment and academy_id=a;
 if c is null then raise exception 'not_found'; end if;
 perform public.hw_block_academy(c);
 return coalesce((select jsonb_agg(row_to_json(x) order by (x.meta->>'review'='pending') desc nulls last,x.name,x.position) from (
   select t.id attempt_id,i.id item_id,t.student_id,s.name,i.title,i.config#>'{block,autoReview}' as auto_review,layout.n-1 as position,i.config#>>'{block,groupKey}' group_key,i.config#>>'{block,method}' method,
     i.config#>>'{block,materialName}' material_name,
     (i.config#>>'{block,type}'='speak' and i.config#>>'{block,completion}'='recording') requires_recording,
     nullif(note.draft,'') speech_note,
     case when ev.item_attempt is null then coalesce(ia.meta,'{}') else
       jsonb_set(coalesce(ia.meta,'{}'),'{speech}',ev.observation || jsonb_strip_nulls(jsonb_build_object('manual',ev.manual))) end meta,
     (select jsonb_agg(jsonb_build_object(
         'review',ia.meta->'choiceReview'->(ha.q_index::text),
         'prompt',coalesce(nullif(q->>'prompt',''),nullif(ha.word,''),q->>'speak'),
         'answer',hw_answer_text(q),
         'response',case when coalesce(q->>'qtype','choice')='choice' then
           case when ha.response ~ '^[0-9]{1,6}$' then q->'choices'->>(coalesce(ia.meta->'choiceReview'->(ha.q_index::text)->>'firstResponse',ha.response)::int) end
           else nullif(ha.response,'') end,
         'joiner',case when q->>'qtype'='order' then coalesce(q->>'joiner',' ') end
       ) order by ha.q_index)
       from homework_answers ha cross join lateral (select i.content->'questions'->ha.q_index q) question
       where ha.attempt_id=t.id and ha.item_id=i.id and (ha.correct is false or ia.meta->'choiceReview' ? ha.q_index::text)) mistakes,
     ia.finished_at is not null finished,ia.id is not null started,
     (select count(*) from public.homework_answers ha where ha.attempt_id=t.id and ha.item_id=i.id) answered,
     case when starts_with(i.config->'block'->>'method','guided-final:') then (
       select count(*) from public.homework_answers ha
       where ha.attempt_id=t.id and ha.item_id=i.id and ha.correct
     ) else coalesce(ia.score,0) end first_correct,jsonb_array_length(i.content->'questions') total,coalesce(ia.retry_count,0) retries,
     public.hw_spelling_summary(i,t.student_id,t.id) spelling_hints,
     i.config->'block'->'guidedPractice' = 'true'::jsonb guided_practice,
     case when starts_with(i.config->'block'->>'method','guided-final:') then split_part(i.config->'block'->>'method',':',2) end check_type,
     case when starts_with(i.config->'block'->>'method','guided-final:') then (
       select coalesce(jsonb_agg(jsonb_build_object('word',w.card->>'word','meaning',coalesce(w.card->>'meaning',''),'imageUrl',w.card->>'imageUrl','example',w.card->>'example') order by w.q_index),'[]'::jsonb) from (
         select ha.q_index,i.content->'questions'->ha.q_index->'card' as card
         from public.homework_answers ha
         where ha.attempt_id=t.id and ha.item_id=i.id and ha.correct is false
           and jsonb_typeof(i.content->'questions'->ha.q_index->'card')='object'
         order by ha.q_index limit 5
       ) w
     ) end check_misses,
     (select count(*) from (select distinct on(e.q_index) e.correct from public.learning_events e where e.attempt_id=t.id and e.item_id=i.id and e.event_type in ('answer','retry_answer') order by e.q_index,e.created_at desc,e.id desc) latest where latest.correct) final_correct
   from public.homework_attempts t join public.students s on s.id=t.student_id cross join lateral unnest(public.hw_attempt_layout(t)) with ordinality layout(id,n) join public.homework_items i on i.id=layout.id
   left join public.homework_item_attempts ia on ia.attempt_id=t.id and ia.item_id=i.id
   left join hw_speech_evidence ev on ev.item_attempt=ia.id
   left join hw_speech_notes note on note.attempt_id=t.id and ev.item_attempt is not null
   where t.assignment_id=p_assignment and i.assignment_id=p_assignment
 ) x),'[]');
end $$;

commit;
