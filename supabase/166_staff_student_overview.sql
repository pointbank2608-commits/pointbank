begin;
set local lock_timeout='5s';

create function public.staff_student_calendar(p_student uuid,p_from date,p_to date)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform parent_staff_student(p_student);
  if p_from is null or p_to is null or p_to-p_from not between 0 and 30 then raise exception 'invalid_month'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('day',r.day,'kind',r.kind,'title',r.title,'followups',r.followups)
    order by r.day,r.kind,r.title),'[]') from (
    -- Staff can see recorded outcomes independently of which parent notification channels are enabled.
    select (n.happened_at at time zone 'Asia/Seoul')::date as day,
      case when n.kind='homework_missing' then 'missing' else 'done' end as kind,n.title,'[]'::jsonb as followups
    from parent_notice_rows_v135 n where n.student_id=p_student
      and n.kind in ('completed','homework_checked','homework_missing','daily_completed')
      and n.happened_at>=p_from::timestamp at time zone 'Asia/Seoul' and n.happened_at<(p_to+1)::timestamp at time zone 'Asia/Seoul'
    union all
    select (m.marked_at at time zone 'Asia/Seoul')::date,'missing',h.title,hw_followups(h.id,p_student,false)
    from homework_missing_stamps m join homework_assignments h on h.id=m.assignment_id
    where m.student_id=p_student and h.academy_id=my_academy_id()
      and m.marked_at>=p_from::timestamp at time zone 'Asia/Seoul' and m.marked_at<(p_to+1)::timestamp at time zone 'Asia/Seoul'
    union all
    select a.attended_on,'attendance','','[]'::jsonb from attendance a
    where a.student_id=p_student and a.academy_id=my_academy_id() and a.attended_on between p_from and p_to
      and a.checked_in_at is not null
  ) r);
end $$;

create function public.staff_student_recent_feedback(p_student uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform parent_staff_student(p_student);
  return (select coalesce(jsonb_agg(to_jsonb(f) order by f.published_at desc,f.id),'[]') from
    (select id,body,published_at from parent_feedback where student_id=p_student order by published_at desc,id limit 5) f);
end $$;
revoke all on function public.staff_student_calendar(uuid,date,date),public.staff_student_recent_feedback(uuid) from public,anon,authenticated;
grant execute on function public.staff_student_calendar(uuid,date,date),public.staff_student_recent_feedback(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
