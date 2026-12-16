begin;
set local lock_timeout='5s';
alter function public.hw_vocabulary_plan(public.homework_assignments,public.homework_attempts,date) rename to hw_plan_before_paced;
create function public.hw_vocabulary_plan(a public.homework_assignments,t public.homework_attempts,p_day date)
returns jsonb language plpgsql stable set search_path=pg_catalog,public as $$
declare doc jsonb; hits int;
begin
 if a.settings#>>'{vocabulary,version}' is distinct from '2' then
   return public.hw_plan_before_paced(a,t,p_day);
 end if;
 select plan into doc from public.homework_vocabulary_days where attempt_id=t.id and day=p_day;
 if doc is null and t.finished_at is null and a.due_at>=now() and a.closed_at is null then
   return public.hw_paced_plan(a,t,p_day);
 end if;
 select count(*) into hits from (select item_id from public.homework_daily_recall
   where attempt_id=t.id group by item_id having count(*)>=2) r;
 return coalesce(doc,jsonb_build_object('paced',true,'keys','[]'::jsonb,'total',a.settings#>'{vocabulary,words}',
   'new',0,'review',0,'diagnosis',0,'atRisk',false,'days',0))
   ||jsonb_build_object('confirmed',hits,'remaining',(a.settings#>>'{vocabulary,words}')::int-hits,
     'unseen',(a.settings#>>'{vocabulary,words}')::int-(select count(*) from public.homework_vocabulary_introductions where attempt_id=t.id));
end $$;
revoke all on function public.hw_vocabulary_plan(public.homework_assignments,public.homework_attempts,date) from public,anon,authenticated;
commit;
