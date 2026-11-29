-- Include the completion time in the same authorized portal rows as migration 160.
create or replace function public.student_home(p_token uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb:=public.student_home_before_activity_counts(p_token); rows jsonb; points jsonb;
begin
  if result ? 'error' or jsonb_typeof(result->'homework') is distinct from 'array' then return result; end if;
  select coalesce(jsonb_agg(entry || jsonb_build_object('activity_count',counts.n,'started',t.id is not null,'finished_at',t.finished_at)
    order by ord),'[]'::jsonb) into rows
  from jsonb_array_elements(result->'homework') with ordinality entries(entry,ord)
  join public.homework_assignment_targets g on g.access_token=entry->>'access'
  left join public.homework_attempts t on t.assignment_id=g.assignment_id and t.student_id=g.student_id
  cross join lateral (select count(distinct coalesce(i.config->'block'->>'groupKey',i.id::text)) n
    from public.homework_items i where case when t.finished_at is not null
      then i.id=any(public.hw_attempt_layout(t)) else i.assignment_id=g.assignment_id end) counts;
  select jsonb_build_object('balance',b.balance,'unit',a.point_unit) into points
    from public.student_balances b join public.academies a on a.id=b.academy_id
    where b.student_id=public.student_session_student(p_token);
  return jsonb_set(result,'{homework}',rows) || jsonb_build_object('points',points);
end $$;
