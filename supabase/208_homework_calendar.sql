-- Reuse the teacher's existing assignment scope. Only expose KST submission dates.
alter function public.hw_assignment_summary(uuid) rename to hw_summary_before_calendar;
revoke all on function public.hw_summary_before_calendar(uuid) from public,anon,authenticated;
create function public.hw_assignment_summary(p_assignment_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=hw_summary_before_calendar(p_assignment_id); a homework_assignments; students jsonb;
begin
  select * into strict a from homework_assignments where id=p_assignment_id;
  select jsonb_agg(s||jsonb_build_object('submittedDays',coalesce((
    select jsonb_agg(d order by d) from (
      select r.practice_day d from homework_short_rounds r
        where r.attempt_id=t.id and r.day_completed and a.settings ? 'dailySchedule'
      union select t.completed_day where a.settings ? 'dailySchedule'
      union select (t.finished_at at time zone 'Asia/Seoul')::date
    ) calendar where d is not null
  ),'[]'::jsonb)) order by n) into students
  from jsonb_array_elements(doc->'students') with ordinality e(s,n)
  left join homework_attempts t on t.assignment_id=a.id and t.student_id=(s->>'student_id')::uuid;
  return doc||jsonb_build_object('students',coalesce(students,'[]'::jsonb),
    'dailySchedule',a.settings->>'dailySchedule','repeated',a.settings ? 'shortRepeat',
    'startDay',(a.created_at at time zone 'Asia/Seoul')::date,
    'endDay',(least(a.closed_at,a.due_at) at time zone 'Asia/Seoul')::date);
end $$;
revoke all on function public.hw_assignment_summary(uuid) from public,anon,authenticated;
grant execute on function public.hw_assignment_summary(uuid) to authenticated;
