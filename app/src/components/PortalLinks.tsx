import { useTranslation } from 'react-i18next';

export default function PortalLinks({ header = false }: { header?: boolean }) {
  const { t } = useTranslation();
  // Load each portal's own HTML entry, including its install icon and manifest.
  return (
    <nav aria-label={t('landing.portals')} className={`flex gap-2 ${header ? 'order-last w-full lg:order-none lg:w-auto' : 'mt-5'}`}>
      <a href="/s" className="flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl bg-[#e6f1ff] px-2 font-bold text-[#124da3] transition hover:bg-[#d5e7ff] sm:px-5">
        {t('landing.studentEntry')}
      </a>
      <a href="/p" className="flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl bg-[#e3f6f0] px-2 font-bold text-[#106451] transition hover:bg-[#d1efe5] sm:px-5">
        {t('landing.parentEntry')}
      </a>
    </nav>
  );
}
