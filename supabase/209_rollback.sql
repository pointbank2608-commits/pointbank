-- Roll back 209–209d without deleting archived calendar facts. Re-enable with 209c, 209d and the two archive triggers.
begin;
set local lock_timeout='5s';
drop trigger if exists skip_completed_daily_mark on public.homework_missing_stamps;
drop function if exists public.hw_skip_completed_daily_mark();
drop trigger if exists archive_daily_homework_stamps on public.homework_assignments;
drop trigger if exists retain_open_homework_stamps on public.homework_assignments;
create or replace function public.student_stamps_before_watch(p_token uuid,p_from date,p_to date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare done jsonb:=student_completed_stamps(p_token,p_from,p_to); sid uuid;
begin
  if jsonb_typeof(done)<>'array' then return done; end if;
  sid:=student_session_student(p_token);
  return done || hw_missing_calendar(sid,p_from,p_to) || hw_retained_calendar(sid,p_from,p_to,'student');
end $$;
revoke all on function public.student_stamps_before_watch(uuid,date,date) from public,anon,authenticated;
commit;
