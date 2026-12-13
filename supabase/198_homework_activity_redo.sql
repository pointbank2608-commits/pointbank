begin;
set local lock_timeout='5s';
-- A committed replacement is exactly one revision per original item. No changes on cancel.
create table public.hw_activity_history (
  attempt_id uuid not null references public.homework_attempts(id) on delete cascade,
  item_id uuid not null references public.homework_items(id) on delete cascade,
  revision uuid not null,
  previous_item jsonb not null,
  previous_answers jsonb not null,
  previous_speech jsonb,
  replaced_at timestamptz not null default now(),
  primary key(attempt_id,revision,item_id)
);
alter table public.hw_activity_history enable row level security;
revoke all on public.hw_activity_history from public,anon,authenticated;
create index hw_history_recording on public.hw_activity_history((previous_item#>>'{meta,recording}'));

create function public.hw_redo_activity(p_token uuid,p_revision uuid,p_parts jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts; i homework_items; x homework_item_attempts; part jsonb; ans jsonb;
  current_ids uuid[]; group_ids uuid[]; key text; n int; grade jsonb; evidence jsonb; data jsonb;
begin
  select * into t from homework_attempts where token=p_token for update;
  t:=hw_attempt_for(p_token);
  if t.finished_at is not null or jsonb_typeof(p_parts) is distinct from 'array' or jsonb_array_length(p_parts)=0
     or p_revision is null or octet_length(p_parts::text)>4000000 then raise exception 'incomplete'; end if;
  if exists(select from hw_activity_history where attempt_id=t.id and revision=p_revision) then return '{"ok":true}'; end if;
  select array_agg((v->>'id')::uuid) into current_ids from jsonb_array_elements(hw_state(p_token)->'items') v;
  if exists(select from unnest(current_ids) slot where not exists(select from homework_item_attempts
    where attempt_id=t.id and item_id=slot and finished_at is not null)) then raise exception 'incomplete'; end if;
  perform hw_require_reviews(t);
  select coalesce(config#>>'{block,groupKey}',id::text) into key from homework_items
    where id=(p_parts->0->>'id')::uuid and id=any(current_ids) and assignment_id=t.assignment_id;
  select array_agg(id order by id) into group_ids from homework_items
    where id=any(current_ids) and assignment_id=t.assignment_id and coalesce(config#>>'{block,groupKey}',id::text)=key;
  if group_ids is null or group_ids is distinct from
    (select array_agg((v->>'id')::uuid order by (v->>'id')::uuid) from jsonb_array_elements(p_parts) v)
    then raise exception 'not_found'; end if;

  for part in select value from jsonb_array_elements(p_parts) loop
    select * into i from homework_items where id=(part->>'id')::uuid;
    select * into x from homework_item_attempts where attempt_id=t.id and item_id=i.id for update;
    if x.finished_at is null or coalesce(x.meta->>'revision','') is distinct from part->>'previous'
       or jsonb_typeof(part->'answers') is distinct from 'array' or jsonb_typeof(part->'meta') is distinct from 'object'
       or jsonb_array_length(part->'answers')<>jsonb_array_length(i.content->'questions')
       or i.config->>'watch'='true' then raise exception 'incomplete'; end if;
    select to_jsonb(e) into evidence from hw_speech_evidence e where e.item_attempt=x.id for update;
    if evidence->>'manual' is not null or x.meta->>'review'='reviewed' then raise exception 'reviewed'; end if;
    insert into hw_activity_history(attempt_id,item_id,revision,previous_item,previous_answers,previous_speech)
    values(t.id,i.id,p_revision,to_jsonb(x),coalesce((select jsonb_agg(to_jsonb(h) order by q_index)
      from homework_answers h where attempt_id=t.id and item_id=i.id),'[]'),evidence);

    -- Move the previous evidence into private history. The current recording must
    -- pass the same storage and duration checks as the original one.
    if evidence is not null then delete from hw_speech_evidence where item_attempt=x.id and manual is null; end if;
    update homework_item_attempts set finished_at=null,meta=jsonb_build_object('revision',p_revision) where id=x.id;
    n:=0;
    for ans in select value from jsonb_array_elements(part->'answers') loop
      if ans->>'response' is null then raise exception 'incomplete'; end if;
      grade:=hw_submit(p_token,i.id,n,ans->>'response',gen_random_uuid(),(ans->>'ms')::int);
      update homework_answers set correct=(grade->>'correct')::boolean,response=left(ans->>'response',200),
        ms=greatest(0,least((ans->>'ms')::int,3600000)),answered_at=now()
        where attempt_id=t.id and item_id=i.id and q_index=n;
      n:=n+1;
    end loop;
    data:=part->'meta';
    if i.config#>>'{block,completion}'='recording' and (data->>'recording' is null or data ? 'missedRounds' or data ? 'listenCount')
      then raise exception 'bad_recording'; end if;
    perform hw_progress(p_token,i.id,'item_complete',data,gen_random_uuid());
    if not exists(select from homework_item_attempts where id=x.id and finished_at is not null) then raise exception 'incomplete'; end if;
    if i.config#>'{block,autoReview}'='true' and i.config#>>'{block,method}'='material:choice' then
      n:=0;
      for ans in select value from jsonb_array_elements(part->'answers') loop
        if ans ? 'retry' then
          perform hw_choice_review(p_token,i.id,n,'study','',0,p_revision::text);
          perform hw_choice_review(p_token,i.id,n,'retry',ans->>'retry',0,p_revision::text);
        end if;
        n:=n+1;
      end loop;
    end if;
  end loop;
  perform hw_require_reviews(t);
  return '{"ok":true}';
end $$;
revoke all on function public.hw_redo_activity(uuid,uuid,jsonb) from public;
grant execute on function public.hw_redo_activity(uuid,uuid,jsonb) to anon,authenticated;

-- A pre-submission redo can upload another take. The existing per-item limit,
-- private token, digest, storage and retention policies still apply.
create or replace function public.hw_recording_target_v2(p_token uuid,p_item uuid,p_digest text) returns jsonb
language plpgsql security definer set search_path = public,storage as $$
declare t public.homework_attempts; b jsonb; prefix text; path text; stored boolean;
begin
  if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then raise exception 'bad_recording'; end if;
  t := public.hw_attempt_for(p_token);
  select config->'block' into b from public.homework_items
    where id=p_item and assignment_id=t.assignment_id and config->'block'->>'completion'='recording';
  if not found or t.finished_at is not null then raise exception 'not_found'; end if;
  if exists(select 1 from public.homework_item_attempts where attempt_id=t.id and item_id=p_item and finished_at is not null and (meta->>'review'='reviewed' or not(p_item=any(hw_attempt_layout(t)))))
    then raise exception 'closed'; end if;
  prefix := t.id::text || '/' || p_item::text || '/';
  path := prefix || p_digest;
  select exists(select 1 from storage.objects where bucket_id='homework-recordings' and name=path) into stored;
  if not stored and (select count(*) from storage.objects where bucket_id='homework-recordings' and name like prefix || '%') >= 10
    then raise exception 'upload_limit'; end if;
  return jsonb_build_object('path',path,'stored',stored,'limit',public.hw_recording_seconds(b));
end $$;
revoke all on function public.hw_recording_target_v2(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.hw_recording_target_v2(uuid,uuid,text) to service_role;

create or replace function public.hw_recording_cleanup_candidates() returns jsonb
language sql stable security definer set search_path=public,storage as $$
  select coalesce(jsonb_agg(o.name),'[]') from storage.objects o where o.bucket_id='homework-recordings'
  and (o.created_at < now()-interval '180 days' or (o.created_at < now()-interval '24 hours'
    and not exists(select from public.homework_item_attempts x where x.meta->>'recording'=o.name)
    and not exists(select from public.hw_activity_history h where h.previous_item#>>'{meta,recording}'=o.name)
    and not exists(select from public.homework_short_rounds r where r.attempt_id::text=split_part(o.name,'/',1)
      and r.activities @> jsonb_build_array(jsonb_build_object('meta',jsonb_build_object('recording',o.name))))));
$$;
commit;
