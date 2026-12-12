begin;
set local lock_timeout='5s';
alter function public.student_home(uuid) rename to student_home_before_vocabulary;
create function public.student_home(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare home jsonb:=public.student_home_before_vocabulary(p_token); rows jsonb; today date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if jsonb_typeof(home->'homework') is distinct from 'array' or home->'features'->>'homework' is distinct from 'true' then return home; end if;
  select coalesce(jsonb_agg(case when a.settings ? 'vocabulary' then entry||jsonb_build_object(
    'vocabulary',plan.doc-'keys'||jsonb_build_object('mode',a.settings->>'dailySchedule'),
    'daily',coalesce(entry->'daily','{}')||jsonb_build_object('mode',a.settings->>'dailySchedule',
      'words',(plan.doc->>'new')::int+(plan.doc->>'review')::int,'unconfirmed',(plan.doc->>'remaining')::int))
    else entry end order by ord),'[]') into rows
  from jsonb_array_elements(home->'homework') with ordinality e(entry,ord)
  left join public.homework_assignment_targets g on g.access_token=entry->>'access'
  left join public.homework_assignments a on a.id=g.assignment_id
  left join public.homework_attempts t on t.assignment_id=a.id and t.student_id=g.student_id
  left join lateral (select public.hw_vocabulary_plan(a,t,today) doc where a.settings ? 'vocabulary') plan on true;
  return jsonb_set(home,'{homework}',rows);
end $$;
revoke all on function public.student_home_before_vocabulary(uuid),public.student_home(uuid) from public,anon,authenticated;
grant execute on function public.student_home(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
