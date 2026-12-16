begin;
create function public.hw_student_daily_calendar(p_student uuid,p_from date,p_to date)
returns jsonb language sql stable set search_path=pg_catalog,public as $$
  -- Live final submissions already come from student_completed_stamps (including solo lessons).
  -- Keep final stamps and staff corrections on their original dates after deletion.
  with periods as (
    select first_day,last_day,completed,title,final_day as skip_day
    from hw_daily_stamp_periods(p_student,null) where p_student is not null
    union all
    select a.first_day,a.last_day,a.completed,a.title,(r.marked_at at time zone 'Asia/Seoul')::date
    from homework_daily_stamp_history a
    join students s on s.id=a.student_id and s.academy_id=a.academy_id
    left join homework_retained_stamps r on r.assignment_id=a.assignment_id
      and r.student_id=a.student_id and (r.kind='done' or r.revision>0)
    where a.student_id=p_student and a.first_day<=p_to and a.last_day>=p_from
  )
  select coalesce(jsonb_agg(jsonb_build_object('day',day,'title',title,
    'kind',case when day=any(completed) then 'done' else 'missing' end) order by day,title),'[]')
  from periods
  cross join lateral generate_series(0,least(last_day,p_to)-greatest(first_day,p_from)) n
  cross join lateral (select greatest(first_day,p_from)+n as day) d
  where day is distinct from skip_day
$$;
revoke all on function public.hw_student_daily_calendar(uuid,date,date) from public,anon,authenticated;
commit;
