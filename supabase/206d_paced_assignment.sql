begin;
set local lock_timeout='5s';
alter function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) rename to hw_assign_before_paced;
create function public.hw_assign_draft(p_class uuid,p_draft jsonb,p_students uuid[],p_due timestamptz,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare mins int; seconds int; r jsonb; normalized jsonb;
begin
 if p_draft#>>'{vocabulary,version}' is distinct from '2' then
   if p_draft#>'{vocabulary,paced}' is not null then raise exception 'invalid_paced_plan'; end if;
   return public.hw_assign_before_paced(p_class,p_draft,p_students,p_due,p_request);
 end if;
 perform public.hw_block_academy(p_class);
 mins:=coalesce((p_draft#>>'{vocabulary,minutes}')::int,0);
 seconds:=coalesce((p_draft#>>'{vocabulary,secondsPerWord}')::int,0);
 if p_draft->>'dailySchedule' is distinct from 'deadline' or mins not between 1 and 180
   or seconds not between 1 and 3600 or p_due is null or not isfinite(p_due)
   or (p_due at time zone 'Asia/Seoul')::date<=(now() at time zone 'Asia/Seoul')::date
   then raise exception 'invalid_paced_plan'; end if;
 if exists(select from jsonb_array_elements(p_draft->'items') i
   where i#>'{config,block,vocabularyKeys}' is null group by i#>>'{config,block,vocabularyKey}' having
     count(*) filter(where i#>>'{config,block,groupKey}'='paced-diagnosis')<>1
     or count(*) filter(where i#>>'{config,block,groupKey}'='paced-diagnosis'
       and i#>>'{config,block,method}'='material:choice' and i#>>'{content,questions,0,qtype}'='choice')<>1
     or count(*) filter(where i#>>'{config,block,groupKey}' not in ('paced-diagnosis','daily-word-check'))<1)
   then raise exception 'invalid_paced_checks'; end if;
 -- Preserve goal parameters in the request digest. Reuse scope, seats, games and validation.
 normalized:=jsonb_set(p_draft,'{vocabulary}',(p_draft->'vocabulary')||'{"version":1,"dailyLimit":100,"paced":true}'::jsonb);
 r:=public.hw_assign_before_paced(p_class,normalized,p_students,p_due,p_request);
 update public.homework_assignments set settings=jsonb_set(settings,'{vocabulary}',
   ((settings->'vocabulary')-'dailyLimit')||jsonb_build_object('version',2,'minutes',mins,'secondsPerWord',seconds))
   where id=(r->>'id')::uuid;
 return r;
end $$;
revoke all on function public.hw_assign_before_paced(uuid,jsonb,uuid[],timestamptz,uuid),
  public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
