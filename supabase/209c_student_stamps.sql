-- Keep 189b/201 viewing stamps and 068 session validation. Avoid duplicate manual-close marks.
begin;
create or replace function public.student_stamps_before_watch(p_token uuid,p_from date,p_to date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare done jsonb:=student_completed_stamps(p_token,p_from,p_to); sid uuid; other jsonb;
begin
  if jsonb_typeof(done)<>'array' then return done; end if;
  sid:=student_session_student(p_token);
  if sid is null then return jsonb_build_object('error','expired'); end if;
  if p_from is null or p_to is null or p_to<p_from or p_to-p_from>366 then raise exception 'invalid_dates'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('day',(x.marked_at at time zone 'Asia/Seoul')::date,
    'kind',x.kind,'title',x.title) order by x.marked_at),'[]') into other
  from (
    select m.marked_at,'missing' as kind,h.title,h.academy_id from homework_missing_stamps m
    join homework_assignments h on h.id=m.assignment_id
    where m.student_id=sid and (h.settings ? 'dailySchedule') is not true
    union all
    select r.marked_at,r.kind,r.title,r.academy_id from homework_retained_stamps r
    where r.student_id=sid and (r.kind='done' or r.revision>0 or not exists (
      select from homework_daily_stamp_history a where a.assignment_id=r.assignment_id and a.student_id=sid))
  ) x join students s on s.id=sid and s.academy_id=x.academy_id
  where x.marked_at>=p_from::timestamp at time zone 'Asia/Seoul'
    and x.marked_at<(p_to+1)::timestamp at time zone 'Asia/Seoul';
  return done || other || hw_student_daily_calendar(sid,p_from,p_to);
end $$;
revoke all on function public.student_stamps_before_watch(uuid,date,date) from public,anon,authenticated;
commit;
