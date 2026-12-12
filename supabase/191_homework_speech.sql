begin;
set local lock_timeout='5s';

-- Transcripts, teacher corrections and private drafts stay outside student progress/event payloads.
create table public.hw_speech_evidence (
  item_attempt uuid primary key references public.homework_item_attempts(id) on delete cascade,
  observation jsonb not null,
  manual text check (manual in ('correct','wrong','review','ungraded'))
);
create table public.hw_speech_notes (
  attempt_id uuid primary key references public.homework_attempts(id) on delete cascade,
  draft text not null, shared text
);
alter table public.hw_speech_evidence enable row level security;
alter table public.hw_speech_notes enable row level security;
revoke all on public.hw_speech_evidence,public.hw_speech_notes from public,anon,authenticated;

alter function public.hw_progress(uuid,uuid,text,jsonb,uuid) rename to hw_progress_before_speech;
revoke all on function public.hw_progress_before_speech(uuid,uuid,text,jsonb,uuid) from public,anon,authenticated;
create function public.hw_progress(p_token uuid,p_item_id uuid,p_event text,p_meta jsonb,p_client_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts; item homework_item_attempts; b jsonb; e jsonb:=p_meta->'speech'; saved jsonb;
  st text; heard text; confidence numeric; tries int; misses int;
begin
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
    'takeId',coalesce(left(p_meta->>'submission',64),p_client_id::text),'rule',1)) on conflict do nothing;
  return saved;
end $$;

alter function public.hw_block_results(uuid) rename to hw_block_results_before_speech;
revoke all on function public.hw_block_results_before_speech(uuid) from public,anon,authenticated;
create function public.hw_block_results(p_assignment uuid) returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce(jsonb_agg(case when e.item_attempt is null then r else
    jsonb_set(r,'{meta,speech}',e.observation || jsonb_strip_nulls(jsonb_build_object('manual',e.manual))) ||
    jsonb_strip_nulls(jsonb_build_object('speech_note',n.draft)) end order by ord),'[]')
  from jsonb_array_elements(hw_block_results_before_speech(p_assignment)) with ordinality rows(r,ord)
  left join homework_item_attempts ia on ia.attempt_id=(r->>'attempt_id')::uuid and ia.item_id=(r->>'item_id')::uuid
  left join hw_speech_evidence e on e.item_attempt=ia.id
  left join hw_speech_notes n on n.attempt_id=ia.attempt_id;
$$;

create function public.hw_speech_staff(p_attempt uuid) returns void language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare cid uuid;
begin
  select h.class_id into strict cid from homework_assignments h join homework_attempts t on t.assignment_id=h.id where t.id=p_attempt;
  perform hw_block_academy(cid);
end $$;
create function public.hw_review_speech(p_attempt uuid,p_item uuid,p_verdict text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform hw_speech_staff(p_attempt);
  if p_verdict is null or p_verdict not in ('correct','wrong','review','ungraded') then raise exception 'bad_verdict'; end if;
  update hw_speech_evidence e set manual=p_verdict from homework_item_attempts ia
    where ia.id=e.item_attempt and ia.attempt_id=p_attempt and ia.item_id=p_item and ia.finished_at is not null;
  if not found then raise exception 'not_found'; end if;
end $$;
create function public.hw_save_speech_note(p_attempt uuid,p_text text,p_share boolean default false) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform hw_speech_staff(p_attempt);
  if coalesce(length(btrim(p_text)),0) not between 1 and 600 then raise exception 'bad_note'; end if;
  if not exists(select 1 from homework_item_attempts ia join hw_speech_evidence e on e.item_attempt=ia.id where ia.attempt_id=p_attempt) then raise exception 'not_found'; end if;
  insert into hw_speech_notes(attempt_id,draft,shared) values(p_attempt,btrim(p_text),case when p_share then btrim(p_text) end)
    on conflict(attempt_id) do update set draft=excluded.draft,shared=case when p_share then excluded.shared else hw_speech_notes.shared end;
end $$;

alter function public.parent_home(text,text) rename to parent_home_before_speech;
revoke all on function public.parent_home_before_speech(text,text) from public,anon,authenticated;
create function public.parent_home(p_token text,p_endpoint text default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb:=parent_home_before_speech(p_token,p_endpoint); sid uuid:=(parent_resolve(p_token)).student_id;
begin
  if jsonb_typeof(result->'homework')='array' and result#>>'{settings,feedback}' is distinct from 'false' then
    result:=jsonb_set(result,'{homework}',coalesce((select jsonb_agg(h||jsonb_strip_nulls(jsonb_build_object('speech_summary',n.shared)) order by ord)
      from jsonb_array_elements(result->'homework') with ordinality rows(h,ord)
      left join homework_attempts t on h->>'source'='online' and t.assignment_id=(h->>'assignment_id')::uuid and t.student_id=sid
      left join hw_speech_notes n on n.attempt_id=t.id),'[]'));
  end if;
  return result;
end $$;
revoke all on function public.hw_speech_staff(uuid),public.hw_progress(uuid,uuid,text,jsonb,uuid),public.hw_block_results(uuid),
 public.hw_review_speech(uuid,uuid,text),public.hw_save_speech_note(uuid,text,boolean),public.parent_home(text,text) from public,anon,authenticated;
grant execute on function public.hw_progress(uuid,uuid,text,jsonb,uuid),public.parent_home(text,text) to anon,authenticated;
grant execute on function public.hw_block_results(uuid),public.hw_review_speech(uuid,uuid,text),public.hw_save_speech_note(uuid,text,boolean) to authenticated;
commit;
