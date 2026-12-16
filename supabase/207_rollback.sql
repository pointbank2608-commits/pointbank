-- Roll back 207a then 207. Preserve all past results.
do $$
declare
  body text:=pg_get_functiondef('public.hw_redo_activity(uuid,uuid,jsonb)'::regprocedure);
  revised text:=$src$if i.config#>>'{block,completion}'='recording'
       and not (i.config#>>'{block,method}' is not distinct from 'material:say' and data='{"speechSkipped":true,"failedCaptures":3}'::jsonb)
       and (data->>'recording' is null$src$;
begin
  if position(revised in body)=0 then raise exception 'Unexpected redo function'; end if;
  execute replace(body,revised,$src$if i.config#>>'{block,completion}'='recording' and (data->>'recording' is null$src$);
end $$;
drop function public.hw_progress_before_vocabulary(uuid,uuid,text,jsonb,uuid);
alter function public.hw_progress_before_say_skip(uuid,uuid,text,jsonb,uuid) rename to hw_progress_before_vocabulary;
