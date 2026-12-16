-- 209 → 209a → 209b → 209c → 209d. One period per daily assignment and recipient.
begin;
create function public.hw_daily_stamp_periods(p_student uuid,p_assignment uuid)
returns table(assignment_id uuid,student_id uuid,academy_id uuid,title text,
  first_day date,last_day date,completed date[],final_day date)
language sql stable set search_path=pg_catalog,public as $$
  select h.id,t.student_id,h.academy_id,h.title,
    (greatest(h.created_at,t.created_at) at time zone 'Asia/Seoul')::date,
    least((least(h.due_at,h.closed_at) at time zone 'Asia/Seoul')::date,d.final_day,
      case when h.closed_at is not null or h.due_at<=now() or a.completed_day=d.today or d.final_day=d.today
        then d.today else d.today-1 end),
    array(select r.practice_day from homework_short_rounds r
          where r.attempt_id=a.id and r.day_completed and r.practice_day is not null
          union select a.completed_day where a.completed_day is not null
          union select d.final_day where d.final_day is not null),
    d.final_day
  from homework_assignment_targets t
  join homework_assignments h on h.id=t.assignment_id
  join students s on s.id=t.student_id and s.academy_id=h.academy_id
  left join homework_attempts a on a.assignment_id=h.id and a.student_id=t.student_id
  cross join lateral (select (now() at time zone 'Asia/Seoul')::date today,
    (a.finished_at at time zone 'Asia/Seoul')::date final_day) d
  where h.settings ? 'dailySchedule'
    and (p_student is null or t.student_id=p_student)
    and (p_assignment is null or h.id=p_assignment)
$$;
revoke all on function public.hw_daily_stamp_periods(uuid,uuid) from public,anon,authenticated;
commit;
