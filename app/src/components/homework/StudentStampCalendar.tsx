import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { studentStamps, type PortalStamp } from '../../lib/studentPortal';
import { HomeworkStamp } from './HomeworkStamp';
import { supabase } from '../../lib/supabase';

const pad = (n: number) => String(n).padStart(2, '0');
const kinds = ['attendance', 'done', 'missing'] as const;
const colors = { attendance: 'border-sky-200 bg-sky-50 text-sky-900', done: 'border-green-200 bg-green-50 text-green-900',
  missing: 'border-red-300 bg-red-50 text-red-900' };

export default function StudentStampCalendar({ token, parent = false }: { token: string; parent?: boolean }) {
  const { t, i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const [date, setDate] = useState(() => new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, 1));
  const [selection, setSelection] = useState(today);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ key: string; rows?: PortalStamp[] }>();
  const year = date.getFullYear(), month = date.getMonth() + 1;
  const days = new Date(year, month, 0).getDate();
  const prefix = `${year}-${pad(month)}-`;
  const from = prefix + '01', to = prefix + pad(days);
  const key = token + from;
  useEffect(() => {
    let active = true;
    async function load() {
      if (!parent) return studentStamps(token, from, to);
      const { data, error } = await supabase.rpc('parent_calendar', { p_token: token, p_from: from, p_to: to });
      if (error) throw error;
      return data as PortalStamp[];
    }
    const update = () => { void load().then(rows => { if (active) setResult({ key, rows }); })
      .catch(() => { if (active) setResult({ key }); }); };
    update();
    window.addEventListener('focus', update);
    return () => { active = false; window.removeEventListener('focus', update); };
  }, [parent, token, from, to, key, refresh]);
  const rows = result?.key === key ? result.rows : undefined;
  const labels = en ? { attendance: 'Present', done: 'Done', missing: 'Missing' } : { attendance: '출석', done: '완료', missing: '미완료' };
  const byDay = new Map<string, PortalStamp[]>();
  for (const row of rows ?? []) {
    const entries = byDay.get(row.day) ?? [];
    entries.push(row);
    byDay.set(row.day, entries);
  }
  function shift(delta: number) {
    const next = new Date(year, month - 1 + delta, 1);
    setDate(next);
    setSelection('');
  }
  const selected = byDay.get(selection) ?? [];
  const weekdays = en ? ['Su','Mo','Tu','We','Th','Fr','Sa'] : ['일','월','화','수','목','금','토'];
  return <section className="mx-auto w-full max-w-xl rounded-3xl bg-white p-4 text-deep-navy shadow-sm sm:p-5">
    <h2 className="text-xl font-bold">{parent ? (en ? 'Attendance and homework calendar' : '출석·숙제 캘린더') : t('studentHw.stampCalendarTitle')}</h2>
    <div className="my-3 flex items-center justify-between">
      <button aria-label={t('homework.prevMonth')} className="h-11 w-11 rounded-full bg-deep-navy/5" onClick={() => shift(-1)}>‹</button>
      <strong>{t('homework.monthLabel', { year, month })}</strong>
      <button aria-label={t('homework.nextMonth')} className="h-11 w-11 rounded-full bg-deep-navy/5" onClick={() => shift(1)}>›</button>
    </div>
    {!rows ? <p role="status">{result?.key !== key ? t('common.loading') : <button className="underline" onClick={() => setRefresh(n => n + 1)}>
      {en ? 'Could not load calendar. Retry' : '캘린더를 불러오지 못했어요. 다시 시도'}</button>}</p> : <>
      {!parent && <p className="mb-2 text-sm">{t('studentHw.stampCount', { count: rows.filter(row => (row.kind ?? 'done') === 'done').length })}</p>}
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map(day => <div key={day} className="text-center text-xs font-bold">{day}</div>)}
        {Array.from({ length: date.getDay() }, (_, i) => <div key={'blank'+i} />)}
        {Array.from({ length: days }, (_, i) => {
          const day = prefix + pad(i+1);
          const marks = byDay.get(day) ?? [];
          return <button key={day} type="button" aria-pressed={selection === day} onClick={() => setSelection(day)}
            className={`flex min-h-14 flex-col items-center gap-0.5 rounded-lg border py-1 ${selection === day ? 'border-primary bg-blue-50' : 'border-slate-100'}`}>
            <span className={today === day ? 'font-bold text-primary' : 'text-sm'}>{i+1}</span>
            {kinds.map(kind => {
              const count = marks.filter(mark => (mark.kind ?? 'done') === kind).length;
              return count > 0 && <span key={kind} className={`rounded-md border px-0.5 text-[10px] font-bold ${colors[kind]}`}>
                {!parent && kind === 'done' && <HomeworkStamp size={20} label="OK" className="mx-auto" />}{labels[kind]}{count > 1 && ' ×'+count}</span>;
            })}
          </button>;
        })}
      </div>
      <div aria-live="polite" className="mt-3 border-t pt-3 text-sm">
        {selection.startsWith(prefix) && <strong>{selection}</strong>}
        {selected.map((row, i) => <div key={i} className="mt-1 break-words"><p>{labels[row.kind ?? 'done']}{row.title && ' · '+row.title}</p>
          {row.followups?.map((copy, j) => <p key={j} className="pl-3 text-sm">↳ {copy.issued} {en ? 'Reissued' : '재발행'} · {copy.title}
            {copy.done && ' → '+copy.done+' '+labels.done}</p>)}</div>)}
        {!selected.length && <p>{!rows.length ? (en ? 'No stamps this month.' : '이번 달은 기록된 도장이 없어요.')
          : selection ? (en ? 'No stamps on this day.' : '이날은 기록된 도장이 없어요.') : (en ? 'Select a day to see its stamps.' : '날짜를 누르면 도장 내역을 볼 수 있어요.')}</p>}
      </div>
    </>}
  </section>;
}
