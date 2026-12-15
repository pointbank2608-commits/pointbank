import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { findFreeMaterial, freeUntilLabel, isFreeOpen, isInAppBrowser, useFreeMaterials, type FreeMaterial } from '../../lib/freeMaterials';

/** 랜딩 상단 "무료 수업자료" 팝업. `initialSlug`가 있으면 그 자료 화면으로 바로 연다(/free/:slug). */
export default function FreeMaterialsDialog({ initialSlug, onClose }: { initialSlug?: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { list, ready } = useFreeMaterials();
  const [picked, setPicked] = useState<string | undefined>(initialSlug);
  const slug = picked ?? (list.length === 1 ? list[0].slug : undefined);
  const item = findFreeMaterial(list, slug);
  const missing = ready && !!slug && !item;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, [onClose]);
  const focus = 'focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--lp-navy)]';
  const status = (m: FreeMaterial) => !isFreeOpen(m) ? t('freeMaterials.ended') : m.freeUntil ? t('freeMaterials.freeUntil', { date: freeUntilLabel(m, i18n.language) }) : t('freeMaterials.freeAlways');
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#0b1a3a]/55 p-0 sm:items-center sm:p-6" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="free-materials-title"
        className="max-h-[92dvh] w-full max-w-[640px] overflow-y-auto rounded-t-3xl bg-[#fff8ea] p-5 shadow-2xl outline-none sm:rounded-3xl sm:p-8">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-full bg-[var(--lp-navy)] px-3 py-1 text-sm font-bold text-[#ffd23f]">🎁 {t('freeMaterials.title')}</span>
            <h2 id="free-materials-title" className="mt-2 text-[clamp(22px,4.6vw,30px)] font-extrabold leading-tight text-[var(--lp-navy)]">{item ? item.title : t('freeMaterials.title')}</h2>
            {!item && <p className="mt-1 text-[15px] text-[#5d4d45]">{missing ? t('freeMaterials.notFound') : t('freeMaterials.desc')}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={t('freeMaterials.close')} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-2xl text-[var(--lp-navy)] shadow ${focus}`}>×</button>
        </div>

        {!item ? (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {list.map(m => (
              <li key={m.slug}>
                <button type="button" onClick={() => setPicked(m.slug)} className={`w-full overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-[#eadbbf] transition hover:ring-[var(--lp-blue)] ${focus}`}>
                  {m.cover && <img src={m.cover} alt="" width={640} height={360} className="aspect-video w-full object-cover" />}
                  <span className="block p-3">
                    <span className="block font-extrabold text-[var(--lp-navy)]">{m.title}</span>
                    <span className="mt-1 block text-sm text-[#6b5a50]">{status(m)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <p className="text-[15px] leading-relaxed text-[#4b322c]">{item.description} {item.pages && <span className="whitespace-nowrap text-[#8a7a6c]">({t('freeMaterials.pages', { count: item.pages })})</span>}</p>
            {item.previews.length > 0 && <div className="-mx-1 mt-4 flex snap-x gap-3 overflow-x-auto px-1 pb-2" aria-label={t('freeMaterials.preview')}>
              {item.previews.map((src, i) => <img key={src} src={src} alt={`${t('freeMaterials.preview')} ${i + 1}`} loading="lazy" className="h-[260px] w-auto shrink-0 snap-start rounded-xl bg-white shadow ring-1 ring-[#eadbbf] sm:h-[300px]" />)}
            </div>}
            {isFreeOpen(item) ? (
              <div className="mt-4">
                <p className="font-bold text-[#15803d]">{status(item)}</p>
                <a href={item.file} download={item.fileName} target="_blank" rel="noopener" className={`mt-2 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#f06060] px-6 text-[19px] font-extrabold text-white shadow-[0_14px_28px_-14px_rgba(240,96,96,.9)] hover:bg-[#e04848] sm:w-auto ${focus}`}>⬇ {t('freeMaterials.download')}</a>
                {isInAppBrowser() && <p className="mt-2 rounded-xl bg-white p-3 text-sm text-[#5d4d45]">{t('freeMaterials.inAppHint')}</p>}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-[#eadbbf]">
                <p className="font-extrabold text-[var(--lp-navy)]">{t('freeMaterials.ended')}</p>
                <p className="mt-1 text-[15px] text-[#5d4d45]">{t('freeMaterials.endedDesc')}</p>
              </div>
            )}
            {list.length > 1 && <button type="button" onClick={() => setPicked('')} className={`mt-3 rounded-lg px-1 text-sm font-bold text-[var(--lp-blue)] underline ${focus}`}>← {t('freeMaterials.back')}</button>}
          </div>
        )}

        <div className="mt-5 rounded-2xl border-2 border-[#f0c85a] bg-[#fff1c4] p-4">
          <p className="font-extrabold text-[#b4580c]">{t('freeMaterials.trialTitle')}</p>
          <p className="mt-1 text-[15px] leading-relaxed text-[#4b322c]">{t('freeMaterials.trialDesc')}</p>
          <Link to="/login" className={`mt-3 inline-flex min-h-12 items-center rounded-xl bg-[var(--lp-blue)] px-5 font-bold text-white hover:bg-[var(--lp-blue-dark)] ${focus}`}>{t('freeMaterials.trialCta')} →</Link>
        </div>
      </div>
    </div>
  );
}
