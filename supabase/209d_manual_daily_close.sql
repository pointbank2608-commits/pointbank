-- 164 checks final submission only. Do not issue a missing stamp or queue its
-- notification when a student already submitted the closing day's work.
begin;
set local lock_timeout='5s';
create function public.hw_skip_completed_daily_mark() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
begin
  if exists (
    select from homework_attempts a join homework_assignments h on h.id=a.assignment_id
    where a.assignment_id=new.assignment_id and a.student_id=new.student_id
      and h.settings ? 'dailySchedule'
      and a.completed_day=(new.marked_at at time zone 'Asia/Seoul')::date
  ) then return null; end if;
  return new;
end $$;
revoke all on function public.hw_skip_completed_daily_mark() from public,anon,authenticated;
create trigger skip_completed_daily_mark before insert on public.homework_missing_stamps
for each row execute function public.hw_skip_completed_daily_mark();
commit;
