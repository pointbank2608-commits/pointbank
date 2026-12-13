-- 199. Apply after 196–198. Reuse parent login verification without issuing
-- parent sessions (or returning any contact or sibling data) to a student.
begin;
alter table public.parent_accounts add column speech_revoked_at timestamptz;

create or replace function public.parent_speech_preference(p_token text,p_choice text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare sid uuid:=(public.parent_resolve(p_token)).student_id;
begin
  if sid is null then raise exception 'expired'; end if;
  if p_choice is not null then
    if p_choice not in ('enabled','recording_only') then raise exception 'invalid_choice'; end if;
    update public.parent_accounts set
      speech_consent_key=case when p_choice='enabled' then login_key end,
      speech_consent_at=case when p_choice='enabled' then now() else speech_consent_at end,
      speech_notice_version=case when p_choice='enabled' then 1 else speech_notice_version end,
      speech_revoked_at=case when p_choice='recording_only' then now() else speech_revoked_at end
      where student_id=sid;
    if not found then raise exception 'expired'; end if;
  end if;
  return public.homework_speech_setting(sid,null);
end $$;

create function public.student_confirm_guardian_speech(p_token uuid,p_homework uuid,p_name text,p_phone text,p_version integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare sid uuid:=public.student_session_student(p_token);
  name_key text:=public.sp_name_key(p_name); digits text:=public.sp_phone_digits(p_phone);
  failure_key bytea; child_key bytea;
begin
  if sid is null or (p_homework is not null and
    (public.hw_attempt_for(p_homework,true)).student_id is distinct from sid)
    then raise exception 'expired'; end if;
  if p_version is distinct from 1 or coalesce(length(name_key),0) not between 1 and 80
    or coalesce(length(digits),0) not between 10 and 11 then
    return jsonb_build_object('error','bad_login');
  end if;
  failure_key:=public.parent_login_key(name_key,'');
  child_key:=public.parent_login_key('speech-'||sid::text,'');
  perform pg_advisory_xact_lock(hashtextextended(encode(failure_key,'hex'),0));
  perform pg_advisory_xact_lock(hashtextextended(sid::text,199));
  if exists(select from public.parent_login_failures
    where fail_key in (failure_key,child_key) and failed_at>now()-interval '10 minutes'
    group by fail_key having count(*)>=8) then
    return jsonb_build_object('error','locked');
  end if;
  update public.parent_accounts a set speech_consent_key=a.login_key,
    speech_consent_at=now(),speech_notice_version=p_version
    where a.student_id=sid and a.login_key=public.parent_login_key(name_key,digits)
      and exists(select from public.students where id=sid and archived_at is null);
  if not found then
    insert into public.parent_login_failures(fail_key) values(failure_key),(child_key);
    return jsonb_build_object('error','bad_login');
  end if;
  -- A guardian can authorize recognition but cannot override a student's opt-out.
  insert into public.homework_speech_preferences(student_id,choice) values(sid,'enabled')
    on conflict(student_id) do update set choice='enabled',updated_at=now()
    where homework_speech_preferences.choice='unset';
  return public.homework_speech_setting(sid,null);
end $$;
revoke all on function public.student_confirm_guardian_speech(uuid,uuid,text,text,integer) from public;
grant execute on function public.student_confirm_guardian_speech(uuid,uuid,text,text,integer) to anon,authenticated;

-- Preserve the 193 recording checks inside 194c's existing progress wrapper.
create or replace function public.hw_progress_before_vocabulary(p_token uuid,p_item_id uuid,p_event text,p_meta jsonb,p_client_id uuid)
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
    'captureIssues',(select coalesce(jsonb_agg(code),'[]'::jsonb)
      from unnest(array['permission','file','silent']) code
      where jsonb_typeof(e->'captureIssues')='array' and (e->'captureIssues') ? code),
    'reason',case when e->>'reason' in ('recording_only','guardian','setting','network','service','denied','unsupported','silent','uncertain') then e->>'reason' end,
    'device',case when e->>'device' in ('android','ios') then e->>'device' else 'other' end,
    'takeId',coalesce(left(p_meta->>'submission',64),p_client_id::text),'rule',3)) on conflict do nothing;
  return saved;
end $$;
revoke all on function public.hw_progress_before_vocabulary(uuid,uuid,text,jsonb,uuid) from public,anon,authenticated;
commit;
