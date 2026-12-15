-- 무료 수업자료(2026-12-15) — 랜딩 "무료 수업자료" 팝업·/free/<slug>·회원 자료실이 읽고, 관리자가 /admin/free-materials 에서 고친다.
-- 공개(published) 자료만 누구나 읽는다. 무료 기간(free_until, 한국 시간 그날 끝까지)이 지나면 랜딩에서는 가입 안내로 바뀌고
-- 회원 화면에서는 계속 받는다. 파일은 공개 버킷 free-materials(또는 사이트의 /free-files 정적 경로)에 둔다.
begin;
set local lock_timeout='4s';

create table if not exists public.free_materials (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  title text not null check (length(title) between 1 and 120),
  description text not null default '' check (length(description) <= 600),
  tag text not null default '' check (length(tag) <= 40),
  file_url text not null check (file_url ~ '^(/|https://)'),
  file_name text not null default '',
  pages integer check (pages is null or pages between 1 and 500),
  cover_url text check (cover_url is null or cover_url ~ '^(/|https://)'),
  preview_urls text[] not null default '{}' check (cardinality(preview_urls) <= 12),
  free_until date,
  published boolean not null default false,
  sort integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.free_materials enable row level security;
drop policy if exists free_materials_read on public.free_materials;
create policy free_materials_read on public.free_materials for select to anon, authenticated
  using (published or public.is_platform_admin());
drop policy if exists free_materials_admin_write on public.free_materials;
create policy free_materials_admin_write on public.free_materials for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
grant select on public.free_materials to anon, authenticated;
grant insert, update, delete on public.free_materials to authenticated;

insert into public.free_materials(slug,title,description,tag,file_url,file_name,pages,cover_url,preview_urls,free_until,published,sort)
values ('a-an-some','a / an / some 필수 100단어',
  '그림 단어 100개를 a, an, some 규칙별로 정리하고 빈칸 연습 24문제를 담았어요.','영어 문법',
  '/free-files/a-an-some-100.pdf','수업뚝딱 a an some 필수 100단어.pdf',6,'/covers/material-a-an-some.jpg',
  array['/free-files/a-an-some/p1.webp','/free-files/a-an-some/p2.webp','/free-files/a-an-some/p4.webp','/free-files/a-an-some/p6.webp'],
  '2026-12-31',true,0)
on conflict (slug) do nothing;

-- 관리자가 올리는 PDF·미리보기 그림(누구나 공개 주소로 읽음, 관리자만 올리고 지움)
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('free-materials','free-materials',true,26214400,array['application/pdf','image/webp','image/jpeg','image/png'])
on conflict (id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists free_materials_upload on storage.objects;
create policy free_materials_upload on storage.objects for insert to authenticated
  with check (bucket_id='free-materials' and public.is_platform_admin());
drop policy if exists free_materials_update on storage.objects;
create policy free_materials_update on storage.objects for update to authenticated
  using (bucket_id='free-materials' and public.is_platform_admin()) with check (bucket_id='free-materials' and public.is_platform_admin());
drop policy if exists free_materials_remove on storage.objects;
create policy free_materials_remove on storage.objects for delete to authenticated
  using (bucket_id='free-materials' and public.is_platform_admin());
commit;
