-- After 199. Client-reported capture failures allow progress, never a speech grade.
-- The public entry point still enforces vocabulary/day membership.
alter function public.hw_progress_before_vocabulary(uuid,uuid,text,jsonb,uuid) rename to hw_progress_before_say_skip;

create function public.hw_progress_before_vocabulary(p_token uuid,p_item_id uuid,p_event text,p_meta jsonb,p_client_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts; saved jsonb;
begin
  if p_event='item_complete' and p_meta ? 'speechSkipped' then
    if p_meta <> '{"speechSkipped":true,"failedCaptures":3}'::jsonb or p_client_id is null
      then raise exception 'incomplete'; end if;
    t:=hw_attempt_for(p_token);
    perform 1 from homework_attempts where id=t.id for update;
    if not exists(select from homework_items where id=p_item_id and assignment_id=t.assignment_id
      and config->'block' @> '{"schemaVersion":1,"type":"speak","completion":"recording","method":"material:say"}'::jsonb)
      then raise exception 'not_found'; end if;
    if exists(select from homework_item_attempts where attempt_id=t.id and item_id=p_item_id and finished_at is not null)
      then return '{"ok":true}'; end if;
    if exists(select from learning_events where client_id=p_client_id) then raise exception 'bad_event'; end if;
    saved:=hw_progress_before_blocks(p_token,p_item_id,p_event,'{}',p_client_id);
    update homework_item_attempts set meta=coalesce(meta,'{}')||p_meta
      where attempt_id=t.id and item_id=p_item_id and finished_at is not null;
    if not found then raise exception 'incomplete'; end if;
    return saved;
  end if;
  return hw_progress_before_say_skip(p_token,p_item_id,p_event,p_meta,p_client_id);
end $$;
revoke all on function public.hw_progress_before_vocabulary(uuid,uuid,text,jsonb,uuid) from public,anon,authenticated;
