-- Include the server's calendar day so phones in different zones share a limit.
create or replace function public.hw_watch_state(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.homework_attempts;
begin
  t := public.hw_attempt_for(p_token, true);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'item_id', i.id,
      'target', greatest(1, least(coalesce((i.config->>'targetViews')::int, 1), 10)),
      'today', to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD'),
      'days', coalesce((select jsonb_agg(to_char(w.completed_at at time zone 'Asia/Seoul', 'YYYY-MM-DD') order by w.completed_at)
                        from public.homework_watch_views w where w.attempt_id = t.id
                        and w.item_id = i.id and w.completed_at is not null), '[]'::jsonb)
    ) order by i.position) from public.homework_items i
    where i.assignment_id = t.assignment_id and i.config->>'watch' = 'true'
  ), '[]'::jsonb);
end $$;
-- Rollback: rerun 093c_watch_state.sql.
