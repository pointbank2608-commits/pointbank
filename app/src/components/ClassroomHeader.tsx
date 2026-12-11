import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { to: '/student-management', key: 'management' },
  { to: '/teacher-students', key: 'teacherRoster' },
  { to: '/attendance', key: 'attendance' },
  { to: '/class-journal', key: 'journal' },
  { to: '/board', key: 'board' },
  { to: '/results', key: 'results' },
] as const;

export default function ClassroomHeader() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const owner = profile?.role === 'owner';
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display-lg text-[clamp(1.9rem,3.4vw,2.6rem)] font-black leading-tight tracking-[-0.02em] text-deep-navy">{t('classroomHeader.title')}</h1>
        <p className="mt-1 font-body-lg text-[clamp(1rem,1.4vw,1.2rem)] text-on-surface-variant">{t('classroomHeader.subtitle')}</p>
      </div>
      <nav aria-label={t('classroomHeader.title')} className={'grid grid-cols-2 gap-2 ' + (owner ? 'sm:grid-cols-3 lg:grid-cols-6' : 'sm:grid-cols-5')}>
        {TABS.filter(tab => owner || tab.key !== 'teacherRoster').map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `flex min-h-[52px] items-center justify-center rounded-[12px] px-3 font-title-md text-[17px] font-bold transition-colors ${
                isActive ? 'bg-primary text-white shadow-[0_6px_16px_rgb(8_102_255/28%)]' : 'bg-primary-fixed/70 text-deep-navy hover:bg-primary-fixed'
              }`
            }
          >
            {t(`classroomHeader.tab_${tab.key}`)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
