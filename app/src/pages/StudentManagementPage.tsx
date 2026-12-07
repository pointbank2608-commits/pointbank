import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ClassroomHeader from '../components/ClassroomHeader';
import { useAuth } from '../context/AuthContext';
import { useFeature } from '../lib/features';
import { loadStudentOverview } from '../lib/studentOverview';
import { todayKst } from '../lib/trial';

type Overview = Awaited<ReturnType<typeof loadStudentOverview>>;
const card = 'rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5';

export default function StudentManagementPage() {
  const { t, i18n } = useTranslation();
  const { academy, pointUnit } = useAuth();
  const homework = useFeature('homework');
  const solo = useFeature('solo');
  const showHomework = homework || solo;
  const [day, setDay] = useState(todayKst);
  const [version, setVersion] = useState(0);
  const [classId, setClassId] = useState('');
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ key: string; data: Overview | null } | null>(null);
  const key = JSON.stringify([academy?.id, day, homework, solo, version]);

  useEffect(() => {
    const refresh = () => { setDay(todayKst()); setVersion(v => v + 1); };
    const timer = window.setInterval(() => setDay(todayKst()), 60000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  useEffect(() => {
    if (!academy?.id) return;
    let current = true;
    loadStudentOverview(academy.id, day, homework, solo).then(
      data => { if (current) setResult({ key, data }); },
      () => { if (current) setResult({ key, data: null }); },
    );
    return () => { current = false; };
  }, [academy?.id, day, homework, solo, key]);

  const data = result?.key === key ? result.data : undefined;
  const roster = data?.students ?? [];
  const search = query.trim().toLocaleLowerCase();
  const visible = roster.filter(s => (!classId || s.classId === classId) && s.name.toLocaleLowerCase().includes(search));
  const format = (n: number) => n.toLocaleString(i18n.language);
  const metrics = [
    { label: 'roster', value: t('studentOverview.people', { n: format(roster.length) }), to: '/attendance' },
    { label: 'presentToday', value: t('studentOverview.people', { n: format(roster.filter(s => s.attendance !== 'unrecorded').length) }), to: '/attendance' },
    { label: 'earned', value: format(roster.reduce((sum, s) => sum + s.points, 0)) + ' ' + pointUnit, to: '/board' },
    ...(showHomework ? [{ label: 'completed', value: t('studentOverview.items', { n: format(roster.reduce((sum, s) => sum + s.homework, 0)) }), to: homework ? '/homework' : '/results' }] : []),
  ];
  return <div className="space-y-6">
    <ClassroomHeader />
    {data === undefined ? <p role="status">{t('common.loading')}</p> : data === null ? <div role="alert" className={card}>
      {t('studentOverview.loadError')} <button className="font-bold text-primary underline" onClick={() => setVersion(v => v + 1)}>{t('billing.retryQuote')}</button>
    </div> : <>
      <section aria-labelledby="student-overview-title">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="student-overview-title" className="text-xl font-bold text-deep-navy">{t('studentOverview.today')}</h2>
          <time dateTime={day} className="text-sm text-on-surface-variant">{new Intl.DateTimeFormat(i18n.language, {dateStyle:'long', timeZone:'Asia/Seoul'}).format(new Date(day))}</time>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{metrics.map(m => <Link key={m.label} to={m.to} className={card + ' hover:border-primary'}>
          <span className="block text-sm text-on-surface-variant">{t('studentOverview.' + m.label)}</span>
          <strong className="mt-2 block text-2xl text-deep-navy">{m.value}</strong>
        </Link>)}</div>
      </section>
      <section className={card} aria-labelledby="student-records-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="student-records-title" className="text-xl font-bold">{t('studentOverview.byStudent')}</h2>
          <div className="flex max-w-full flex-wrap gap-2">
            <select aria-label={t('studentOverview.classFilter')} className="max-w-full rounded-lg border border-outline-variant px-3 py-2" value={classId} onChange={e => setClassId(e.target.value)}>
              <option value="">{t('studentOverview.allClasses')}</option>
              {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="search" aria-label={t('studentOverview.search')} placeholder={t('studentOverview.search')} value={query} onChange={e => setQuery(e.target.value)} className="w-44 max-w-full rounded-lg border border-outline-variant px-3 py-2" />
          </div>
        </div>
        {!visible.length ? <p className="py-5 text-on-surface-variant">{t(roster.length ? 'studentOverview.noMatches' : 'studentOverview.empty')}</p> :
          <ul className="divide-y divide-outline-variant/40">{visible.map(s => <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3">
            <div className="min-w-32"><strong>{s.name}</strong> <span className="text-sm text-on-surface-variant">{s.className}</span></div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <span className={s.attendance === 'unrecorded' ? 'text-on-surface-variant' : 'font-semibold text-primary'}>{t('studentOverview.' + s.attendance)}</span>
              <Link className="text-primary underline" to={'/results/history/' + s.id}>{t('studentOverview.bank', { n: format(s.points), unit: pointUnit })}</Link>
              {showHomework && <Link className="text-primary underline" to={'/results/homework/' + s.id}>{t('studentOverview.studentHomework', { n: format(s.homework) })}</Link>}
            </div>
          </li>)}</ul>}
        <Link className="mt-4 inline-block font-semibold text-primary" to="/results">{t('studentOverview.records')} →</Link>
      </section>
    </>}
  </div>;
}
