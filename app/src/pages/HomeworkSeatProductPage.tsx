import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BrandLogo from '../components/BrandLogo';
import { useSeatPlan } from '../components/HomeworkSeatBilling';
import { useAuth } from '../context/AuthContext';

export default function HomeworkSeatProductPage() {
  const { t } = useTranslation();
  const { loading, session, profile } = useAuth();
  const { plan } = useSeatPlan(profile?.role === 'owner' ? profile.academy_id ?? undefined : undefined);
  const linkStyle = 'font-semibold text-primary underline underline-offset-4';
  return (
    <div className="min-h-screen bg-background text-on-surface">
      <header className="border-b border-outline-variant/40 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link to="/"><BrandLogo className="h-9 w-auto" /></Link>
          <Link className={linkStyle} to="/refund-policy">{t('landing.refundLink')}</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-8 px-5 py-10 leading-7">
        <section className="space-y-4 rounded-3xl bg-white p-6 shadow-card md:p-9">
          <h1 className="text-3xl font-bold">{t('seatProduct.name')}</h1>
          <p>{t('seatProduct.description')}</p>
          <p className="text-xl font-bold text-primary">{t('seatProduct.rate')}</p>
          <p>{t('seatProduct.period')}</p>
          <p>{t('seatProduct.renewal')}</p>
          <div className="rounded-xl bg-surface-container-low p-4">{t('seatProduct.example')}</div>
        </section>
        <section className="space-y-3">
          <h2 className="text-xl font-bold">{t('seatProduct.refundHeading')}</h2>
          <p>{t('seatProduct.decrease')}</p>
          <p>{t('seatProduct.refund')}</p>
          <p>{t('seatProduct.contact')} <a className={linkStyle} href="mailto:fluxmedia20@naver.com">fluxmedia20@naver.com</a> · <a className={linkStyle} href="tel:01079793621">010-7979-3621</a></p>
          <p>{t('seatProduct.processing')}</p>
          <Link className={linkStyle} to="/refund-policy">{t('landing.refundLink')}</Link>
        </section>
        <section className="space-y-2 border-t border-outline-variant pt-6">
          <p>{t('seatProduct.review')}</p>
          {!loading && !session && <Link className={linkStyle} to="/login?product=homework-seat">{t('seatProduct.login')}</Link>}
          {plan?.reviewer && <Link className={linkStyle} to="/settings/billing">{t('seatProduct.checkout')}</Link>}
        </section>
      </main>
      <footer className="border-t border-outline-variant/40">
        <div className="mx-auto max-w-3xl px-5 py-6 text-sm leading-6 text-on-surface-variant">
          <strong>{t('landing.bizName')}</strong> · {t('landing.bizOwner')}
          <p>{t('landing.bizNumber')} · {t('landing.bizMailOrder')}</p>
          <p>{t('landing.bizAddress')}</p><p>{t('landing.bizContact')}</p>
          <Link className={linkStyle} to="/terms">{t('landing.termsLink')}</Link>
        </div>
      </footer>
    </div>
  );
}
