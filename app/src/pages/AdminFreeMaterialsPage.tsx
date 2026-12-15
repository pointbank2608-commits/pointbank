import { useEffect, useState } from 'react';
import { PageHead, Badge } from '../components/admin/AdminUi';
import { deleteFreeMaterial, fetchFreeMaterials, freeUntilLabel, isFreeOpen, saveFreeMaterial, uploadFreeFile, type FreeMaterial } from '../lib/freeMaterials';

/**
 * 관리자 — 무료 수업자료(2026-12-15). 랜딩 "무료 수업자료" 팝업·/free/<slug>·회원 자료실에 나오는 자료를 고친다.
 * 표는 supabase/204_free_materials.sql. 파일은 공개 버킷 free-materials 에 올라간다(주소를 아는 사람은 누구나 열 수 있음).
 */
const EMPTY: FreeMaterial = { slug: '', title: '', description: '', tag: '', file: '', fileName: '', pages: null, previews: [], cover: null, freeUntil: null, published: false, sort: 0 };
const input = 'w-full rounded-xl border border-outline-variant bg-white px-3 py-2.5 font-body-md text-[16px] focus-visible:outline-4 focus-visible:outline-offset-1 focus-visible:outline-primary';
const btn = 'inline-flex min-h-11 items-center rounded-xl px-4 font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50';
const msg = (e: unknown) => {
  const m = String((e as { message?: string })?.message ?? e);
  return /free_materials|relation|bucket/i.test(m) ? `${m} — supabase/204_free_materials.sql 을 먼저 실행해 주세요.` : m;
};

export default function AdminFreeMaterialsPage() {
  const [list, setList] = useState<FreeMaterial[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FreeMaterial | null>(null);
  const [original, setOriginal] = useState<string | undefined>();
  const [busy, setBusy] = useState('');
  const load = () => fetchFreeMaterials(true).then(setList).catch(e => setError(msg(e)));
  useEffect(() => { void load(); }, []);

  const set = (patch: Partial<FreeMaterial>) => setForm(f => f && { ...f, ...patch });
  async function upload(kind: 'file' | 'cover' | 'previews', files: FileList | null) {
    if (!form || !files?.length) return;
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(form.slug)) { setError('먼저 주소 이름(영문 소문자·숫자·-)을 정해 주세요.'); return; }
    setBusy(kind); setError(null);
    try {
      const urls = await Promise.all([...files].map(f => uploadFreeFile(form.slug, f)));
      if (kind === 'file') set({ file: urls[0], fileName: form.fileName || files[0].name });
      else if (kind === 'cover') set({ cover: urls[0] });
      else set({ previews: [...form.previews, ...urls].slice(0, 12) });
    } catch (e) { setError(msg(e)); } finally { setBusy(''); }
  }
  async function save() {
    if (!form) return;
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(form.slug)) return setError('주소 이름은 영문 소문자·숫자·-만 쓸 수 있어요.');
    if (!form.title.trim() || !form.file) return setError('제목과 PDF 파일은 꼭 필요해요.');
    setBusy('save'); setError(null);
    try { await saveFreeMaterial({ ...form, title: form.title.trim() }, original); setForm(null); await load(); }
    catch (e) { setError(msg(e)); } finally { setBusy(''); }
  }
  async function remove(m: FreeMaterial) {
    if (!confirm(`"${m.title}" 자료를 목록에서 지울까요? 올린 파일은 저장소에 남아요.`)) return;
    setBusy('delete'); setError(null);
    try { await deleteFreeMaterial(m.slug); await load(); } catch (e) { setError(msg(e)); } finally { setBusy(''); }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
      <PageHead title="무료 수업자료" desc="랜딩 '무료 수업자료' 팝업, classddak.com/free/주소이름, 회원 자료실에 나오는 자료예요. 무료 기간이 지나면 랜딩에서는 가입 안내로 바뀌고 회원은 계속 받아요."
        right={!form && <button type="button" className={`${btn} bg-primary text-white`} onClick={() => { setForm({ ...EMPTY }); setOriginal(undefined); }}>+ 새 자료</button>} />
      {error && <p role="alert" className="rounded-xl bg-error-container/50 p-3 text-on-error-container">{error}</p>}

      {form ? (
        <form className="space-y-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-outline-variant" onSubmit={e => { e.preventDefault(); void save(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="font-bold">주소 이름</span>
              <input className={input} value={form.slug} onChange={e => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} placeholder="a-an-some" required />
              <span className="mt-1 block text-sm text-on-surface-variant">classddak.com/free/{form.slug || '주소이름'} — 인스타 DM에 보내는 주소라 게시 뒤에는 바꾸지 마세요.</span></label>
            <label className="block"><span className="font-bold">제목</span><input className={input} value={form.title} maxLength={120} onChange={e => set({ title: e.target.value })} required /></label>
          </div>
          <label className="block"><span className="font-bold">설명</span><textarea className={input} rows={3} maxLength={600} value={form.description} onChange={e => set({ description: e.target.value })} /></label>
          <div className="grid gap-4 sm:grid-cols-4">
            <label className="block"><span className="font-bold">분류 표시</span><input className={input} value={form.tag} maxLength={40} onChange={e => set({ tag: e.target.value })} placeholder="영어 문법" /></label>
            <label className="block"><span className="font-bold">쪽수</span><input className={input} type="number" min={1} max={500} value={form.pages ?? ''} onChange={e => set({ pages: e.target.value ? Number(e.target.value) : null })} /></label>
            <label className="block"><span className="font-bold">무료 기간 (마지막 날)</span><input className={input} type="date" value={form.freeUntil ?? ''} onChange={e => set({ freeUntil: e.target.value || null })} />
              <span className="mt-1 block text-sm text-on-surface-variant">비우면 기간 없이 계속 무료</span></label>
            <label className="block"><span className="font-bold">순서</span><input className={input} type="number" value={form.sort} onChange={e => set({ sort: Number(e.target.value) || 0 })} /></label>
          </div>
          <fieldset className="space-y-3 rounded-xl bg-surface-container-low p-4">
            <legend className="px-1 font-bold">파일</legend>
            <div><span className="font-bold">PDF</span> {form.file ? <a className="ml-2 text-primary underline" href={form.file} target="_blank" rel="noopener">{form.fileName || '열기'}</a> : <span className="ml-2 text-on-surface-variant">없음</span>}
              <input className="mt-1 block" type="file" accept="application/pdf" disabled={!!busy} onChange={e => void upload('file', e.target.files)} /></div>
            <label className="block"><span className="font-bold">받을 때 파일 이름</span><input className={input} value={form.fileName} onChange={e => set({ fileName: e.target.value })} /></label>
            <div><span className="font-bold">대표 그림 (16:9)</span>
              {form.cover && <img src={form.cover} alt="" className="mt-1 h-24 rounded-lg ring-1 ring-outline-variant" />}
              <input className="mt-1 block" type="file" accept="image/*" disabled={!!busy} onChange={e => void upload('cover', e.target.files)} /></div>
            <div><span className="font-bold">미리보기 쪽 그림 (최대 12장)</span>
              <div className="mt-1 flex flex-wrap gap-2">{form.previews.map((src, i) => <span key={src} className="relative">
                <img src={src} alt={`미리보기 ${i + 1}`} className="h-28 rounded-lg ring-1 ring-outline-variant" />
                <button type="button" aria-label={`미리보기 ${i + 1} 빼기`} className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-error text-white" onClick={() => set({ previews: form.previews.filter(p => p !== src) })}>×</button>
              </span>)}</div>
              <input className="mt-1 block" type="file" accept="image/*" multiple disabled={!!busy} onChange={e => void upload('previews', e.target.files)} /></div>
            {busy && busy !== 'save' && <p role="status" className="text-on-surface-variant">올리는 중…</p>}
          </fieldset>
          <label className="flex items-center gap-2 font-bold"><input type="checkbox" className="h-5 w-5" checked={form.published} onChange={e => set({ published: e.target.checked })} /> 공개 (끄면 랜딩·자료실에서 숨겨요)</label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={`${btn} bg-primary text-white`} disabled={!!busy}>{busy === 'save' ? '저장 중…' : '저장'}</button>
            <button type="button" className={`${btn} border border-outline`} onClick={() => { setForm(null); setError(null); }}>취소</button>
          </div>
        </form>
      ) : list === null ? (
        !error && <div role="status" className="h-24 animate-pulse rounded-xl bg-surface-container" />
      ) : list.length === 0 ? (
        <p className="rounded-xl bg-surface-container-low p-4">아직 자료가 없어요.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {list.map(m => (
            <li key={m.slug} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-outline-variant">
              {m.cover && <img src={m.cover} alt="" className="aspect-video w-full object-cover" />}
              <div className="space-y-2 p-4">
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={m.published ? 'ok' : 'mute'}>{m.published ? '공개' : '숨김'}</Badge>
                  <Badge tone={isFreeOpen(m) ? 'info' : 'warn'}>{!m.freeUntil ? '기간 없이 무료' : isFreeOpen(m) ? `${freeUntilLabel(m, 'ko')}까지 무료` : '무료 기간 끝 · 회원만'}</Badge>
                </div>
                <h2 className="text-lg font-extrabold">{m.title}</h2>
                <p className="text-sm text-on-surface-variant">classddak.com/free/{m.slug}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`${btn} bg-primary text-white`} onClick={() => { setForm({ ...m }); setOriginal(m.slug); setError(null); }}>고치기</button>
                  <a className={`${btn} border border-outline`} href={m.file} target="_blank" rel="noopener">PDF 열기</a>
                  <button type="button" className={`${btn} text-error`} disabled={!!busy} onClick={() => void remove(m)}>지우기</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
