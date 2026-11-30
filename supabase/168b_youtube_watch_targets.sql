-- Keep credit reports, student state, teacher results and completion on the same target.
-- Patch just the target expression in each existing function to preserve its other checks and grants.
do $migration$
declare
  row_spec record; ddl text; old_expr text; new_expr text;
begin
  for row_spec in select * from (values
    ('hw_watch_report(uuid,uuid,uuid,integer,integer)', 'v_i', false),
    ('hw_watch_state(uuid)', 'i', false),
    ('hw_watch_summary(uuid)', 'i', false),
    ('hw_progress(uuid,uuid,text,jsonb,uuid)', 'i', true)
  ) as targets(signature, item_alias, compact) loop
    ddl := pg_get_functiondef(('public.' || row_spec.signature)::regprocedure);
    old_expr := format(case when row_spec.compact
      then $e$greatest(1,least(coalesce((%s.config->>'targetViews')::int,1),10))$e$
      else $e$greatest(1, least(coalesce((%s.config->>'targetViews')::int, 1), 10))$e$ end, row_spec.item_alias);
    new_expr := replace(old_expr, '10))', format($e$case when %s.config->>'youtubePlaylist' = 'true' then 20 else 10 end))$e$, row_spec.item_alias));
    if strpos(ddl,new_expr) > 0 then continue; end if;
    if strpos(ddl,old_expr) = 0 then raise exception 'Unexpected watch target in %',row_spec.signature; end if;
    execute replace(ddl,old_expr,new_expr);
  end loop;
end $migration$;
-- Rollback: swap old_expr and new_expr in the last three statements inside the loop.
-- Only roll back once assignments with targets above ten are finished or revised.
