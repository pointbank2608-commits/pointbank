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
    'takeId',coalesce(left(p_meta->>'submission',64),p_client_id::text),'rule',2)) on conflict do nothing;
  return saved;
end $$;


-- No historical recognition result can be inferred from an audio file.
create or replace function public.hw_prepare_legacy_speech(p_attempt uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform hw_speech_staff(p_attempt);
  insert into hw_speech_evidence(item_attempt,observation)
    select ia.id,jsonb_build_object('state','off','expected',i.config#>>'{block,text}','accepted','[]'::jsonb,
      'tries',null,'misses',null,'heard','','rule',2)
    from homework_item_attempts ia join homework_items i on i.id=ia.item_id
    where ia.attempt_id=p_attempt and ia.finished_at is not null and nullif(ia.meta->>'recording','') is not null
      and i.config#>>'{block,type}'='speak'
    on conflict do nothing;
end $$;
revoke all on function public.hw_prepare_legacy_speech(uuid) from public,anon,authenticated;
create or replace function public.hw_review_speech(p_attempt uuid,p_item uuid,p_verdict text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform hw_prepare_legacy_speech(p_attempt);
  if p_verdict is null or p_verdict not in ('correct','wrong','review','ungraded') then raise exception 'bad_verdict'; end if;
  update hw_speech_evidence e set manual=p_verdict from homework_item_attempts ia
    where ia.id=e.item_attempt and ia.attempt_id=p_attempt and ia.item_id=p_item and ia.finished_at is not null;
  if not found then raise exception 'not_found'; end if;
end $$;
create or replace function public.hw_save_speech_note(p_attempt uuid,p_text text,p_share boolean default false) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform hw_prepare_legacy_speech(p_attempt);
  if coalesce(length(btrim(p_text)),0) not between 1 and 600 then raise exception 'bad_note'; end if;
  if not exists(select 1 from homework_item_attempts ia join hw_speech_evidence e on e.item_attempt=ia.id where ia.attempt_id=p_attempt) then raise exception 'not_found'; end if;
  insert into hw_speech_notes(attempt_id,draft,shared) values(p_attempt,btrim(p_text),case when p_share then btrim(p_text) end)
    on conflict(attempt_id) do update set draft=excluded.draft,shared=case when p_share then excluded.shared else hw_speech_notes.shared end;
end $$;


-- All recipients share one published quiz. Only use previously encountered words
-- common to every recipient, in a class the signed-in teacher may manage.
create or replace function public.hw_practiced_words(p_class uuid,p_students uuid[]) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  perform hw_block_academy(p_class);
  if coalesce(cardinality(p_students),0)=0 then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id','practice:'||md5(w||m),'word',w,'meaning',m,'imageUrl',null)),'[]')
    from (
      select c->>'word' w, c->>'meaning' m
      from homework_assignments h join homework_attempts t on h.id=t.assignment_id
      join homework_answers a on a.attempt_id=t.id join homework_items i on i.id=a.item_id and i.assignment_id=h.id
      cross join lateral (select i.content->'questions'->a.q_index->'card' c) q
      where h.class_id=p_class and t.student_id=any(p_students)
        and i.config#>>'{block,method}' in ('material:choice','material:spell')
        and nullif(c->>'word','') is not null and nullif(c->>'meaning','') is not null
      group by 1,2 having count(distinct t.student_id)=cardinality(p_students)
      order by max(t.started_at) desc limit 300
    ) words);
end $$;
revoke all on function public.hw_practiced_words(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.hw_practiced_words(uuid,uuid[]) to authenticated;
commit;
