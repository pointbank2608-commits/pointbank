-- History is derived from successfully published work, never from draft URLs.
begin;
create function public.hw_youtube_history() returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
  with videos as (
    select distinct on (i.content->>'videoId') i.content->>'videoId' id,
      coalesce(nullif(i.config#>>'{block,materialName}',''), i.title) title,
      i.config#>>'{youtubeInfo,original}' original,i.config#>'{youtubeInfo,seconds}' seconds,
      h.created_at used
    from public.homework_assignments h join public.homework_items i on i.assignment_id=h.id
    where h.academy_id=public.hw_staff_academy() and h.created_by=auth.uid()
      and public.academy_feature(h.academy_id,'homework')
      and i.config->>'youtubePlaylist'='true' and i.config->>'watchSegment' is distinct from 'true'
      and i.content->>'videoId' ~ '^[A-Za-z0-9_-]{11}$'
      and exists(select from public.homework_assignment_targets t where t.assignment_id=h.id)
    order by i.content->>'videoId',h.created_at desc,i.position
  ) select coalesce(jsonb_agg(to_jsonb(v) order by used desc,id),'[]') from videos v
$$;
revoke all on function public.hw_youtube_history() from public,anon;
grant execute on function public.hw_youtube_history() to authenticated;
notify pgrst,'reload schema';
commit;
