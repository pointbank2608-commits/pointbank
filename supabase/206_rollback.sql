-- Manual rollback only, after 206 through 206d. Never reinterpret a live v2 plan.
begin;
set local lock_timeout='5s';
lock table public.homework_assignments in share row exclusive mode;
do $$ begin
 if exists(select from public.homework_assignments where settings#>>'{vocabulary,version}'='2')
   then raise exception 'paced_assignments_exist'; end if;
end $$;
drop function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid);
alter function public.hw_assign_before_paced(uuid,jsonb,uuid[],timestamptz,uuid) rename to hw_assign_draft;
grant execute on function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) to authenticated;
drop function public.hw_daily_work(public.homework_assignments,public.homework_attempts,date);
alter function public.hw_daily_before_paced(public.homework_assignments,public.homework_attempts,date) rename to hw_daily_work;
drop function public.hw_vocabulary_plan(public.homework_assignments,public.homework_attempts,date);
alter function public.hw_plan_before_paced(public.homework_assignments,public.homework_attempts,date) rename to hw_vocabulary_plan;
drop function public.hw_paced_plan(public.homework_assignments,public.homework_attempts,date);
drop trigger hw_paced_complete on public.homework_attempts;
drop trigger hw_paced_record on public.homework_answers;
drop function public.hw_paced_complete(),public.hw_paced_record();
drop table public.homework_paced_diagnosis;
notify pgrst,'reload schema';
commit;
