/**
 * 무료 수업자료(2026-12-15, 인스타 릴스 연계) — 랜딩 상단 "무료 수업자료" 팝업, /free/<slug> 바로 열기,
 * 회원 자료실(/materials/free/<slug>)이 같은 목록을 쓴다. 목록은 DB `free_materials`(supabase/204)에서 읽고
 * 관리자가 /admin/free-materials 에서 고친다. 표가 아직 없거나 못 읽으면 아래 `FALLBACK`을 보인다.
 * - 무료 기간(`freeUntil`, 한국 시간 그날 끝까지)에는 로그인 없이 팝업에서 바로 받는다. 지나면 가입 안내로 바뀐다.
 * - 회원은 기간과 관계없이 받는다. 파일은 공개 주소라 주소를 아는 사람은 계속 열 수 있다.
 */
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface FreeMaterial {
  slug: string;
  title: string;
  description: string;
  tag: string;
  file: string;
  fileName: string;
  pages: number | null;
  previews: string[];
  cover: string | null;
  /** YYYY-MM-DD, 비어 있으면 기간 제한 없음 */
  freeUntil: string | null;
  published: boolean;
  sort: number;
}

export const FALLBACK: FreeMaterial[] = [
  {
    slug: 'a-an-some', title: 'a / an / some 필수 100단어',
    description: '그림 단어 100개를 a, an, some 규칙별로 정리하고 빈칸 연습 24문제를 담았어요.', tag: '영어 문법',
    file: '/free-files/a-an-some-100.pdf', fileName: '수업뚝딱 a an some 필수 100단어.pdf', pages: 6,
    previews: [1, 2, 4, 6].map(n => `/free-files/a-an-some/p${n}.webp`), cover: '/covers/material-a-an-some.jpg',
    freeUntil: '2026-12-31', published: true, sort: 0,
  },
];

type Row = { slug: string; title: string; description: string; tag: string; file_url: string; file_name: string; pages: number | null;
  cover_url: string | null; preview_urls: string[] | null; free_until: string | null; published: boolean; sort: number };
const COLS = 'slug,title,description,tag,file_url,file_name,pages,cover_url,preview_urls,free_until,published,sort';
const fromRow = (r: Row): FreeMaterial => ({ slug: r.slug, title: r.title, description: r.description, tag: r.tag, file: r.file_url,
  fileName: r.file_name || `${r.slug}.pdf`, pages: r.pages, previews: r.preview_urls ?? [], cover: r.cover_url, freeUntil: r.free_until,
  published: r.published, sort: r.sort });
export const toRow = (m: FreeMaterial): Row => ({ slug: m.slug, title: m.title, description: m.description, tag: m.tag, file_url: m.file,
  file_name: m.fileName, pages: m.pages, cover_url: m.cover, preview_urls: m.previews, free_until: m.freeUntil, published: m.published, sort: m.sort });

/** 공개 목록(관리자는 숨긴 것도 RLS 로 같이 온다 — 공개 화면에서는 published 만 남긴다). */
export async function fetchFreeMaterials(includeHidden = false): Promise<FreeMaterial[]> {
  const { data, error } = await supabase.from('free_materials').select(COLS).order('sort').order('slug');
  if (error) throw error;
  return (data as Row[]).map(fromRow).filter(m => includeHidden || m.published);
}

let cache: FreeMaterial[] | undefined;
/** 공개 화면용 — 처음엔 예비 목록을 바로 보여 주고, DB 목록이 오면 바꾼다. */
export function useFreeMaterials() {
  const [list, setList] = useState<FreeMaterial[]>(cache ?? FALLBACK);
  const [ready, setReady] = useState(!!cache);
  useEffect(() => {
    let alive = true;
    fetchFreeMaterials().then(rows => { cache = rows; if (alive) { setList(rows); setReady(true); } })
      .catch(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  return { list, ready };
}

export async function saveFreeMaterial(m: FreeMaterial, originalSlug?: string) {
  const row = { ...toRow(m), updated_at: new Date().toISOString() };
  if (originalSlug && originalSlug !== m.slug) {
    const { error } = await supabase.from('free_materials').update(row).eq('slug', originalSlug);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('free_materials').upsert(row);
    if (error) throw error;
  }
  cache = undefined;
}
export async function deleteFreeMaterial(slug: string) {
  const { error } = await supabase.from('free_materials').delete().eq('slug', slug);
  if (error) throw error;
  cache = undefined;
}
/** 관리자 파일 올리기 → 공개 주소 */
export async function uploadFreeFile(slug: string, file: File) {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('free-materials').upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw error;
  return supabase.storage.from('free-materials').getPublicUrl(path).data.publicUrl;
}

export const findFreeMaterial = (list: FreeMaterial[], slug?: string) => list.find(m => m.slug === slug);
export function freeEndsAt(m: FreeMaterial) {
  return m.freeUntil ? Date.parse(`${m.freeUntil}T23:59:59.999+09:00`) : Infinity;
}
export function isFreeOpen(m: FreeMaterial, now = Date.now()) {
  return now <= freeEndsAt(m);
}
/** "12월 31일" / "Dec 31" — 기간이 없으면 빈 문자열 */
export function freeUntilLabel(m: FreeMaterial, lang: string) {
  if (!m.freeUntil) return '';
  const [, mo, d] = m.freeUntil.split('-').map(Number);
  if (lang.startsWith('en')) return `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][mo - 1]} ${d}`;
  return `${mo}월 ${d}일`;
}
/** 인스타그램·페이스북·카카오 등 앱 안 브라우저 — 파일 받기가 막히는 경우가 있어 안내를 보인다. */
export function isInAppBrowser(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent) {
  return /Instagram|FBAN|FBAV|KAKAOTALK|NAVER\(inapp|Line\//i.test(ua);
}
