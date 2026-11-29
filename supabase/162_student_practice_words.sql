-- The shared dictionary is managed by the platform. Publish only reviewed study sets.
create table if not exists public.student_practice_word_sets (
  id uuid primary key default gen_random_uuid(),
  stage text not null check (btrim(stage) <> ''),
  level text not null check (btrim(level) <> ''),
  title text not null check (btrim(title) <> ''),
  word_ids text[] not null default '{}',
  published boolean not null default false,
  sort_order integer not null default 0
);
alter table public.student_practice_word_sets enable row level security;
revoke all on public.student_practice_word_sets from public, anon, authenticated;

-- A stage can be announced before its first reviewed set is ready.
create table if not exists public.student_practice_word_stages (
  stage text primary key check (btrim(stage) <> ''),
  sort_order integer not null default 0
);
alter table public.student_practice_word_stages enable row level security;
revoke all on public.student_practice_word_stages from public, anon, authenticated;

create or replace function public.student_practice_words(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sid uuid := public.student_session_student(p_token);
begin
  if not public.academy_feature((select academy_id from public.students where id = sid), 'solo') then
    raise exception 'feature_closed';
  end if;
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
