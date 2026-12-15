import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router-dom';
import { findFreeMaterial, isInAppBrowser, useFreeMaterials } from '../lib/freeMaterials';

/** 회원용 무료 수업자료 화면(/materials/free/:slug) — 무료 배포 기간과 관계없이 언제든 받는다. */
export default function FreeMaterialPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { list, ready } = useFreeMaterials();
  const item = findFreeMaterial(list, slug);
  if (!item) return ready ? <Navigate to="/materials#materials-free" replace /> : <div role="status" className="m-8 h-24 animate-pulse rounded-xl bg-surface-container" />;
  const focus = 'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-primary';
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
      <Link to="/materials#materials-free" className={`inline-flex min-h-11 items-center rounded-lg font-bold text-primary ${focus}`}>← {t('materials.pageTitle')}</Link>
      <header>
        <span className="inline-flex rounded-full bg-[#e7f6ee] px-3 py-1 text-sm font-bold text-[#15803d]">{t('freeMaterials.memberTitle')}{item.tag ? ` · ${item.tag}` : ''}</span>
        <h1 className="mt-2 text-3xl font-extrabold text-on-surface">{item.title}</h1>
        <p className="mt-2 text-lg text-on-surface-variant">{item.description}{item.pages ? ` (${t('freeMaterials.pages', { count: item.pages })})` : ''}</p>
        <p className="mt-1 text-on-surface-variant">{t('freeMaterials.print')}</p>
        <a href={item.file} download={item.fileName} target="_blank" rel="noopener" className={`mt-4 inline-flex min-h-12 items-center rounded-xl bg-primary px-6 text-lg font-bold text-white ${focus}`}>⬇ {t('freeMaterials.download')}</a>
        {isInAppBrowser() && <p className="mt-2 text-sm text-on-surface-variant">{t('freeMaterials.inAppHint')}</p>}
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {item.previews.map((src, i) => <img key={src} src={src} alt={`${t('freeMaterials.preview')} ${i + 1}`} loading="lazy" className="w-full rounded-xl bg-white shadow ring-1 ring-black/5" />)}
      </div>
    </div>
  );
}
