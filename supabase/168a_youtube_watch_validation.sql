-- Apply before 168b and the teacher UI. 156 renamed the original block validator.
do $migration$
declare
  ddl text := pg_get_functiondef(coalesce(
    to_regprocedure('public.hw_validate_items_before_material_cards(jsonb,boolean)'),
    'public.hw_validate_items(jsonb,boolean)'::regprocedure));
  old_rule text := $old$if b->>'type' = 'watch' and coalesce(b->>'views','') !~ '^[1-5]$' then raise exception 'bad_views'; end if;$old$;
  new_rule text := $new$if b->>'type' = 'watch' then
        if i#>>'{config,youtubePlaylist}' = 'true' then
          if coalesce(b->>'views','') !~ '^([1-9]|1[0-9]|20)$'
             or i#>>'{config,targetViews}' is distinct from b->>'views' then
            raise exception 'bad_views';
          end if;
          if (i->'config') ? 'watchDailyMax' then
            if coalesce(i#>>'{config,watchDailyMax}','') !~ '^([1-9]|1[0-9]|20)$' then raise exception 'bad_views'; end if;
            if (i#>>'{config,watchDailyMax}')::int > (b->>'views')::int then raise exception 'bad_views'; end if;
          end if;
        elsif coalesce(b->>'views','') !~ '^[1-5]$' then raise exception 'bad_views';
        end if;
      end if;$new$;
begin
  if strpos(ddl,new_rule) > 0 then return; end if;
  if strpos(ddl,old_rule) = 0 then raise exception 'Unexpected homework block validator'; end if;
  execute replace(ddl,old_rule,new_rule);
end $migration$;
-- Rollback after reverting the UI: swap old_rule and new_rule in the three statements above.
