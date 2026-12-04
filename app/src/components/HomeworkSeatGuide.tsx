import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function SeatPriceTerms() {
  const { t } = useTranslation();
  return <>
    <p>{t('seatProduct.period')}</p>
    <p>{t('seatProduct.renewal')}</p>
    <p className="rounded-xl bg-surface-container-low p-4">{t('seatProduct.example')}</p>
  </>;
}

export function SeatRefundTerms() {
  const { t } = useTranslation();
  return <>
    <p>{t('seatProduct.decrease')}</p>
    <p>{t('seatProduct.refund')}</p>
    <p>{t('seatProduct.contact')} <a className="text-primary underline" href="mailto:fluxmedia20@naver.com">fluxmedia20@naver.com</a> · <a className="text-primary underline" href="tel:01079793621">010-7979-3621</a></p>
    <p>{t('seatProduct.processing')}</p>
    <Link className="text-primary underline" to="/refund-policy">{t('landing.refundLink')}</Link>
  </>;
}

export default function HomeworkSeatGuide() {
  const { t } = useTranslation();
  return <section className="space-y-3 rounded-xl bg-surface-container-lowest p-5 shadow-card">
    <h2 className="text-lg font-bold"><Link className="hover:underline" to="/products/homework-seat">{t('seatProduct.name')}</Link></h2>
    <p className="font-semibold text-primary">{t('seatProduct.rate')}</p>
    <p>{t('seatProduct.description')}</p>
    <details>
      <summary className="cursor-pointer font-semibold text-primary">{t('seatProduct.details')}</summary>
      <div className="mt-4 space-y-3 leading-7">
        <SeatPriceTerms />
        <h3 className="pt-2 font-bold">{t('seatProduct.refundHeading')}</h3>
        <SeatRefundTerms />
      </div>
    </details>
  </section>;
}
