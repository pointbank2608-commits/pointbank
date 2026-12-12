-- Keep the existing student attempt, evidence and teacher access checks.
-- Only newly submitted recordings use the whole-utterance repeat rule.
begin;
set local lock_timeout='5s';

create or replace function public.hw_progress(p_token uuid,p_item_id uuid,p_event text,p_meta jsonb,p_client_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts; item homework_item_attempts; b jsonb; e jsonb:=p_meta->'speech'; saved jsonb;
  st text; heard text; confidence numeric; tries int; misses int;
begin
  -- Older published learn blocks asked for audio. Keep the original recording path
  -- available to old clients, but accept confirmed listening only on these two methods.
  if p_event='item_complete' and (p_meta ? 'listenCount' or p_meta ? 'missedRounds') then
    t:=hw_attempt_for(p_token);
    perform 1 from homework_attempts where id=t.id for update;
    select config->'block' into b from homework_items where id=p_item_id and assignment_id=t.assignment_id;
    if not found or b->>'schemaVersion' is distinct from '1' then raise exception 'not_found'; end if;
    if exists(select 1 from homework_item_attempts where attempt_id=t.id and item_id=p_item_id and finished_at is not null) then
      return jsonb_build_object('ok',true);
    end if;
    if p_meta ? 'listenCount' and b->>'method' in ('material:learn','material:sceneWords')
       and b->>'type' in ('speak','study') and not (p_meta ? 'recording') then
      if p_meta->'confirmed' is distinct from 'true'::jsonb or p_meta->'meaningSeen' is distinct from 'true'::jsonb
        or coalesce(p_meta->>'listenCount','') !~ '^[0-3]$' then raise exception 'incomplete'; end if;
      if exists(select 1 from learning_events where client_id=p_client_id and
        (attempt_id is distinct from t.id or item_id is distinct from p_item_id)) then raise exception 'not_found'; end if;
      saved:=hw_progress_before_blocks(p_token,p_item_id,p_event,'{}',p_client_id);
      update homework_item_attempts set meta=meta||jsonb_build_object('confirmed',true,'meaningSeen',true,'listens',(p_meta->>'listenCount')::int)
        where attempt_id=t.id and item_id=p_item_id;
      return saved;
    elsif b->>'method'='review:play' and jsonb_typeof(p_meta->'missedRounds')='array' then
      saved:=hw_progress_before_speech(p_token,p_item_id,p_event,p_meta-'missedRounds',p_client_id);
      update homework_item_attempts ia set meta=ia.meta||jsonb_build_object('missedRounds',
        (select coalesce(jsonb_agg(ord-1),'[]') from jsonb_array_elements(i.config#>'{reviewPlay,rounds}') with ordinality q(value,ord)
          where p_meta->'missedRounds' @> jsonb_build_array(ord-1)))
        from homework_items i where ia.attempt_id=t.id and ia.item_id=p_item_id and i.id=ia.item_id;
      return saved;
    end if;
  end if;
  if p_event<>'item_complete' or jsonb_typeof(e) is distinct from 'object' then
    return hw_progress_before_speech(p_token,p_item_id,p_event,p_meta,p_client_id);
  end if;
  t:=hw_attempt_for(p_token,true);
  perform 1 from homework_attempts where id=t.id for update;
  select * into item from homework_item_attempts where attempt_id=t.id and item_id=p_item_id;
  if item.finished_at is not null then return jsonb_build_object('ok',true); end if;
  -- The existing RPC validates membership, the stored audio path, duration and completion.
  saved:=hw_progress_before_speech(p_token,p_item_id,p_event,p_meta-'speech',p_client_id);
  select * into item from homework_item_attempts where attempt_id=t.id and item_id=p_item_id;
  select config->'block' into b from homework_items where id=p_item_id and assignment_id=t.assignment_id;
  if item.finished_at is null or b->>'type' is distinct from 'speak' or b->>'completion' is distinct from 'recording' or item.meta->>'recording' is null then return saved; end if;
  st:=case when b->>'autoSpeech'='false' or b->>'method' in ('material:shadow','material:dub') then 'off'
    when e->>'state' in ('result','silent','error','off') then e->>'state' else 'error' end;
  heard:=case when st='result' then left(coalesce(e->>'heard',''),1000) else '' end;
  confidence:=case when st='result' and jsonb_typeof(e->'confidence')='number' and (e->>'confidence')::numeric between 0 and 1 then (e->>'confidence')::numeric end;
  tries:=case when e->>'tries' ~ '^[1-9][0-9]{0,5}$' then (e->>'tries')::int else 1 end;
  misses:=case when e->>'misses' ~ '^[0-9]{1,6}$' then least(tries,(e->>'misses')::int) else 0 end;
  insert into hw_speech_evidence(item_attempt,observation) values(item.id,jsonb_build_object(
    'expected',b->>'text','accepted',case when jsonb_typeof(b->'acceptedSpeech')='array' then b->'acceptedSpeech' else '[]'::jsonb end,
    'state',st,'heard',heard,'confidence',confidence,'tries',tries,'misses',misses,'display',b->'showSpeech' is distinct from 'false'::jsonb,
    'device',case when e->>'device' in ('android','ios') then e->>'device' else 'other' end,
    'takeId',coalesce(left(p_meta->>'submission',64),p_client_id::text),'rule',3)) on conflict do nothing;
  return saved;
end $$;
-- Include non-block quizzes in older assignments and use each attempt's published layout.
-- Wrong answers come from the same first response used for scoring, never a later retry.
create or replace function public.hw_block_results(p_assignment uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog,public as $$
declare a uuid := public.hw_staff_academy(); c uuid;
begin
 select class_id into c from public.homework_assignments where id=p_assignment and academy_id=a;
 if c is null then raise exception 'not_found'; end if;
 perform public.hw_block_academy(c);
 return coalesce((select jsonb_agg(row_to_json(x) order by (x.meta->>'review'='pending') desc nulls last,x.name,x.position) from (
   select t.id attempt_id,i.id item_id,t.student_id,s.name,i.title,layout.n-1 as position,i.config#>>'{block,groupKey}' group_key,i.config#>>'{block,method}' method,
     i.config#>>'{block,materialName}' material_name,
     (i.config#>>'{block,type}'='speak' and i.config#>>'{block,completion}'='recording') requires_recording,
     nullif(note.draft,'') speech_note,
     case when ev.item_attempt is null then coalesce(ia.meta,'{}') else
       jsonb_set(coalesce(ia.meta,'{}'),'{speech}',ev.observation || jsonb_strip_nulls(jsonb_build_object('manual',ev.manual))) end meta,
     (select jsonb_agg(jsonb_build_object(
         'prompt',coalesce(nullif(q->>'prompt',''),nullif(ha.word,''),q->>'speak'),
         'answer',hw_answer_text(q),
         'response',case when coalesce(q->>'qtype','choice')='choice' then
           case when ha.response ~ '^[0-9]{1,6}$' then q->'choices'->>(ha.response::int) end
           else nullif(ha.response,'') end,
         'joiner',case when q->>'qtype'='order' then coalesce(q->>'joiner',' ') end
       ) order by ha.q_index)
       from homework_answers ha cross join lateral (select i.content->'questions'->ha.q_index q) question
       where ha.attempt_id=t.id and ha.item_id=i.id and ha.correct is false) mistakes,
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

-- Sharing an automatic suggestion creates a snapshot, not a teacher-authored draft.
create or replace function public.hw_share_speech_summary(p_attempt uuid,p_text text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform hw_prepare_legacy_speech(p_attempt);
  if coalesce(length(btrim(p_text)),0) not between 1 and 600 then raise exception 'bad_note'; end if;
  if not exists(select 1 from homework_item_attempts ia join hw_speech_evidence e on e.item_attempt=ia.id where ia.attempt_id=p_attempt) then raise exception 'not_found'; end if;
  insert into hw_speech_notes(attempt_id,draft,shared) values(p_attempt,'',btrim(p_text))
    on conflict(attempt_id) do update set shared=excluded.shared;
end $$;
revoke all on function public.hw_share_speech_summary(uuid,text) from public,anon,authenticated;
grant execute on function public.hw_share_speech_summary(uuid,text) to authenticated;
commit;
