import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readPostMedia, type PostMedia } from '../lib/classPosts';

export function PostBody({ body }: { body: string }) {
  const { t } = useTranslation();
  const more = t('parentPortal.postMore');
  const [expanded, setExpanded] = useState(false);
  const [excerpt, setExcerpt] = useState<string | null>(null);
  const probe = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const suffix = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const measure = probe.current!, copy = text.current!, tail = suffix.current!;
    let active = true;
    function fit() {
      if (!active || !measure.clientWidth) return;
      const limit = parseFloat(getComputedStyle(measure).lineHeight) * 2 + 0.5;
      tail.hidden = true;
      copy.textContent = body;
      if (measure.getBoundingClientRect().height <= limit) { setExcerpt(null); return; }
      tail.hidden = false;
      const chars = Array.from(body);
      let first = 0, last = chars.length;
      while (first < last) {
        const mid = Math.ceil((first + last) / 2);
        copy.textContent = chars.slice(0,mid).join('').trimEnd();
        if (measure.getBoundingClientRect().height <= limit) first = mid;
        else last = mid - 1;
      }
      setExcerpt(chars.slice(0,first).join('').trimEnd());
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(measure.parentElement!);
    void document.fonts.ready.then(fit);
    return () => { active = false; observer.disconnect(); };
  }, [body, more]);
  const style = 'whitespace-pre-wrap break-words text-base leading-6 [overflow-wrap:anywhere]';
  const action = 'whitespace-nowrap font-bold text-primary';
  return <div className="relative min-w-0">
    <div aria-hidden="true" ref={probe} className={'invisible pointer-events-none absolute inset-x-0 top-0 ' + style}>
      <span ref={text}/><span ref={suffix} className={action}>… {more}</span>
    </div>
    <p className={style}>{expanded || excerpt === null ? body : excerpt}{excerpt !== null &&
      <button type="button" className={action} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? ' ' + t('parentPortal.postLess') : '… ' + more}
      </button>}</p>
  </div>;
}

function Photo({media, postId, token, enlarged = false}: {media:PostMedia;postId:string;token?:string;enlarged?:boolean}) {
  const {t} = useTranslation();
  const [src,setSrc] = useState('');
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    let url = '';
    const ctl = new AbortController();
    readPostMedia(postId,media.path,ctl.signal,token).then(blob => {
      if (!ctl.signal.aborted) { url = URL.createObjectURL(blob); setSrc(url); }
    }).catch(() => { if (!ctl.signal.aborted) setFailed(true); });
    return () => { ctl.abort(); if (url) URL.revokeObjectURL(url); };
  }, [media.path,postId,token]);
  if (!src) return <span role="status">{t(failed ? 'parentPortal.photoFailed' : 'common.loading')}</span>;
  return <img src={src} alt={t('parentPortal.postPhoto')} className={enlarged ? 'mx-auto max-h-[70dvh] max-w-full object-contain' : 'h-full w-full object-cover'}/>;
}

export function PhotoGallery({photos,postId,token}: {photos:PostMedia[];postId:string;token?:string}) {
  const {t} = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<{x:number;y:number} | null>(null);
  const [index,setIndex] = useState<number | null>(null);
  const move = (delta:number) => setIndex(i => i === null ? null : Math.max(0, Math.min(photos.length-1,i+delta)));
  if (!photos.length) return null;
  return <>
    <div className={'grid gap-1 overflow-hidden rounded-xl ' + (photos.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
      {photos.slice(0,4).map((photo,i) => <button key={photo.path} type="button" aria-label={t('parentPortal.openPhoto',{n:i+1})}
        className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-slate-100"
        onClick={() => { setIndex(i); dialog.current?.showModal(); }}>
        <Photo media={photo} postId={postId} token={token}/>
        {i===3 && photos.length>4 && <span className="absolute inset-0 grid place-items-center bg-black/55 text-3xl font-bold text-white">+{photos.length-4}</span>}
      </button>)}
    </div>
    <dialog ref={dialog} aria-label={t('parentPortal.postPhoto')} onClose={() => setIndex(null)}
      onKeyDown={e => { if (e.key==='ArrowRight') move(1); if (e.key==='ArrowLeft') move(-1); }}
      className="m-auto w-[min(56rem,96vw)] rounded-xl bg-white p-3 backdrop:bg-black/70">
      {index!==null && <>
        <div className="mb-2 flex items-center justify-between"><b>{index+1} / {photos.length}</b><button autoFocus className="min-h-11 px-3" onClick={() => dialog.current?.close()}>× {t('common.close')}</button></div>
        <div className="grid min-h-24 touch-pan-y place-items-center" onTouchStart={e => { const p=e.touches[0]; start.current={x:p.clientX,y:p.clientY}; }}
          onTouchCancel={() => {start.current=null;}} onTouchEnd={e => {const p=e.changedTouches[0], from=start.current; start.current=null;
            if (from && Math.abs(p.clientX-from.x)>40 && Math.abs(p.clientX-from.x)>Math.abs(p.clientY-from.y)) move(p.clientX<from.x?1:-1);}}>
          <Photo key={photos[index].path} media={photos[index]} postId={postId} token={token} enlarged/>
        </div>
        <div className="mt-2 flex justify-between"><button className="min-h-11 px-3 disabled:opacity-40" disabled={index===0} onClick={()=>move(-1)}>{t('parentPortal.prevPhoto')}</button>
          <button className="min-h-11 px-3 disabled:opacity-40" disabled={index===photos.length-1} onClick={()=>move(1)}>{t('parentPortal.nextPhoto')}</button></div>
      </>}
    </dialog>
  </>;
}
