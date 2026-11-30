-- Scheduled YouTube items require saved views even if no player has reported yet.
begin;
create or replace function public.hw_require_watch_credits() returns trigger
language plpgsql set search_path = public as $$
declare cfg jsonb;
begin
  select config into cfg from public.homework_items where id = new.item_id;
  if cfg ? 'watchDailyMax' and
      (select count(*) from public.homework_watch_views where attempt_id = new.attempt_id
       and item_id = new.item_id and completed_at is not null) < (cfg->>'targetViews')::int then
    raise exception 'incomplete';
  end if;
  return new;
end $$;
revoke all on function public.hw_require_watch_credits() from public, anon, authenticated;
drop trigger if exists hw_require_watch_credits on public.homework_item_attempts;
create trigger hw_require_watch_credits before insert or update of finished_at on public.homework_item_attempts
for each row when (new.finished_at is not null) execute function public.hw_require_watch_credits();
commit;
-- Rollback: drop trigger hw_require_watch_credits on public.homework_item_attempts;
-- drop function public.hw_require_watch_credits();
