-- Published self-study sets are available to signed-in students independently of assigned solo lessons.
create or replace function public.student_practice_words(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.student_session_student(p_token);
begin
  return jsonb_build_object('reader', md5('self-study-v1/' || sid::text),
    'stages', (select coalesce(jsonb_agg(stage order by sort_order,stage),'[]'::jsonb) from public.student_practice_word_stages),
    'sets', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'stage', s.stage, 'level', s.level, 'title', s.title, 'words', w.items
    ) order by s.sort_order, s.stage, s.level, s.title, s.id), '[]'::jsonb)
    from public.student_practice_word_sets s
    cross join lateral (
      select count(*) as n, count(distinct b.id) as unique_words,
        jsonb_agg(jsonb_build_object('id', b.id, 'word', b.word, 'meaning', b.meaning) order by entry.pos) as items
      from unnest(s.word_ids) with ordinality entry(id,pos)
      join public.word_bank b on b.id = entry.id
      where btrim(b.word) <> '' and btrim(b.meaning) <> ''
    ) w
    where s.published and w.n > 0 and w.unique_words = cardinality(s.word_ids)
  ));
end $$;
revoke all on function public.student_practice_words(uuid) from public, anon, authenticated;
grant execute on function public.student_practice_words(uuid) to anon, authenticated;
