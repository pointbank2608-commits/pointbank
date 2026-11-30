-- Apply 164a, 164b and 164c in order before releasing the YouTube homework settings.
begin;
create or replace function public.hw_limit_watch_credit() returns trigger
language plpgsql set search_path = public as $$
declare cfg jsonb; total int; today int;
begin
  select config into cfg from public.homework_items where id = new.item_id;
  if not (cfg ? 'watchDailyMax') then return new; end if;
  -- Serialize first credits from separate players for this student attempt/video.
  perform pg_advisory_xact_lock(hashtextextended(new.attempt_id::text || new.item_id::text, 0));
  select count(*), count(*) filter (where (completed_at at time zone 'Asia/Seoul')::date =
                                          (new.completed_at at time zone 'Asia/Seoul')::date)
    into total, today from public.homework_watch_views
   where attempt_id = new.attempt_id and item_id = new.item_id and completed_at is not null;
  if today >= (cfg->>'watchDailyMax')::int or total >= (cfg->>'targetViews')::int then
    new.completed_at := null;
  end if;
  return new;
end $$;
revoke all on function public.hw_limit_watch_credit() from public, anon, authenticated;
drop trigger if exists hw_limit_watch_credit on public.homework_watch_views;
create trigger hw_limit_watch_credit before update of completed_at on public.homework_watch_views
for each row when (old.completed_at is null and new.completed_at is not null)
execute function public.hw_limit_watch_credit();
commit;
-- Rollback: drop trigger hw_limit_watch_credit on public.homework_watch_views;
-- drop function public.hw_limit_watch_credit();
