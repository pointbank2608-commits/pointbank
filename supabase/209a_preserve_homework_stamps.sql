-- Keep only the calendar facts, never answers, tokens or recordings.
begin;
set local lock_timeout='5s';
create table public.homework_daily_stamp_history (
  assignment_id uuid not null,
  student_id uuid not null references public.students on delete cascade,
  academy_id uuid not null references public.academies on delete cascade,
  title text not null, first_day date not null,last_day date not null,completed date[] not null,
  primary key(student_id,assignment_id)
);
alter table public.homework_daily_stamp_history enable row level security;
revoke all on public.homework_daily_stamp_history from public,anon,authenticated;

create function public.hw_archive_daily_stamps() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  insert into homework_daily_stamp_history
    select assignment_id,student_id,academy_id,title,first_day,last_day,completed
    from hw_daily_stamp_periods(null,old.id) p
    where first_day<=last_day and exists(select from academies a where a.id=p.academy_id);
  return old;
end $$;
revoke all on function public.hw_archive_daily_stamps() from public,anon,authenticated;
create trigger archive_daily_homework_stamps before delete on public.homework_assignments
for each row when (old.settings ? 'dailySchedule') execute function public.hw_archive_daily_stamps();

-- 167 already handles closed assignments. Reuse its watch-aware (201) logic for open ones.
create trigger retain_open_homework_stamps before delete on public.homework_assignments
for each row when (old.closed_at is null) execute function public.hw_retain_closed_stamps();
commit;
