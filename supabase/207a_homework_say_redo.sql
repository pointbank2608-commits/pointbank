-- Redo still requires an actual recording except for the exact skip payload validated by 207.
do $$
declare
  body text:=pg_get_functiondef('public.hw_redo_activity(uuid,uuid,jsonb)'::regprocedure);
  original text:=$src$if i.config#>>'{block,completion}'='recording' and (data->>'recording' is null$src$;
  revised text:=$src$if i.config#>>'{block,completion}'='recording'
       and not (i.config#>>'{block,method}' is not distinct from 'material:say' and data='{"speechSkipped":true,"failedCaptures":3}'::jsonb)
       and (data->>'recording' is null$src$;
begin
  if position(original in body)=0 or position('perform hw_progress(' in body)=0 then raise exception 'Unexpected redo function'; end if;
  execute replace(body,original,revised);
end $$;
