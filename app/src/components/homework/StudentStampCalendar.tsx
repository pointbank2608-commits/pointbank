import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { studentStamps, type PortalStamp } from '../../lib/studentPortal';
import { HomeworkStamp } from './HomeworkStamp';
import { supabase } from '../../lib/supabase';

const pad = (n: number) => String(n).padStart(2, '0');
const kinds = ['attendance', 'done', 'missing', 'watch'] as const;
const colors = { attendance: 'border-sky-200 bg-sky-50 text-sky-900', done: 'border-green-200 bg-green-50 text-green-900',
  missing: 'border-red-300 bg-red-50 text-red-900', watch: 'border-amber-200 bg-amber-50 text-amber-900' };

type CalendarProps = { token: string; parent?: boolean; studentId?: never; initialMonth?: never }
  | { studentId: string; initialMonth: string; token?: never; parent?: never };

function RetainedStampEditor({ studentId, row, en, reload }: {
  studentId: string; row: PortalStamp; en: boolean; reload: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const target = row.kind === 'done' ? 'missing' : 'done';
  const label = target === 'done' ? (en ? 'Done' : '완료') : (en ? 'Missing' : '미완료');
  async function save() {
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('staff_edit_retained_stamp', {
        p_student: studentId, p_assignment: row.retainedId, p_revision: row.revision, p_kind: target,
      });
      if (error) throw error;
      setEditing(false);
      reload();
    } catch (error) {
      if ((error as { message?: string })?.message?.includes('stamp_changed')) {
        setEditing(false);
        reload();
      } else setMessage(en ? 'Could not save. Please retry.' : '저장하지 못했어요. 다시 시도해 주세요.');
    } finally { setBusy(false); }
  }
  return <div className="flex flex-wrap items-center gap-3 text-sm">
    {editing ? <>
      <button type="button" disabled={busy} className="font-bold text-primary underline" onClick={() => void save()}>
        {en ? 'Save as '+label : label+'로 저장'}</button>
      <button type="button" disabled={busy} onClick={() => { setEditing(false); setMessage(''); }}>{en ? 'Cancel' : '취소'}</button>
    </> : <button type="button" className="text-primary underline" onClick={() => setEditing(true)}>{en ? 'Edit stamp' : '도장 수정'}</button>}
    {message && <span role="alert">{message}</span>}
  </div>;
}

export default function StudentStampCalendar({ token, parent = false, studentId, initialMonth }: CalendarProps) {
  const { t, i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const start = initialMonth ?? today.slice(0,7);
  const [date, setDate] = useState(() => new Date(Number(start.slice(0,4)), Number(start.slice(5,7)) - 1, 1));
  const [selection, setSelection] = useState(today.startsWith(start) ? today : '');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (parent || studentId) return;
    const midnight = Date.parse(today+'T00:00:00+09:00') + 86400000;
    const timer = window.setTimeout(() => setRefresh(n => n + 1), Math.max(0, midnight-Date.now()) + 1000);
    return () => window.clearTimeout(timer);
  }, [parent, studentId, today]);
  const [result, setResult] = useState<{ key: string; rows?: PortalStamp[] }>();
  const year = date.getFullYear(), month = date.getMonth() + 1;
  const days = new Date(year, month, 0).getDate();
  const prefix = `${year}-${pad(month)}-`;
  const from = prefix + '01', to = prefix + pad(days);
  const key = (studentId ?? token) + from;
  useEffect(() => {
    let active = true;
    async function load() {
      if (token !== undefined && !parent) return studentStamps(token, from, to);
      const { data, error } = studentId !== undefined
        ? await supabase.rpc('staff_student_calendar', { p_student: studentId, p_from: from, p_to: to })
        : await supabase.rpc('parent_calendar', { p_token: token, p_from: from, p_to: to });
      if (error) throw error;
      return data as PortalStamp[];
    }
    const update = () => { void load().then(rows => { if (active) setResult({ key, rows }); })
      .catch(() => { if (active) setResult({ key }); }); };
    update();
    window.addEventListener('focus', update);
    return () => { active = false; window.removeEventListener('focus', update); };
  }, [parent, token, studentId, from, to, key, refresh]);
  const rows = result?.key === key ? result.rows : undefined;
  const labels = en ? { attendance: 'Present', done: 'Done', missing: 'Missing', watch: 'View' } : { attendance: '출석', done: '완료', missing: '미완료', watch: '시청' };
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
    <h2 className="text-xl font-bold">{parent || studentId ? (en ? 'Attendance and homework calendar' : '출석·숙제 캘린더') : t('studentHw.stampCalendarTitle')}</h2>
    <div className="my-3 flex items-center justify-between">
      <button aria-label={t('homework.prevMonth')} className="h-11 w-11 rounded-full bg-deep-navy/5" onClick={() => shift(-1)}>‹</button>
      <strong>{t('homework.monthLabel', { year, month })}</strong>
      <button aria-label={t('homework.nextMonth')} className="h-11 w-11 rounded-full bg-deep-navy/5" onClick={() => shift(1)}>›</button>
    </div>
    {!rows ? <p role="status">{result?.key !== key ? t('common.loading') : <button className="underline" onClick={() => setRefresh(n => n + 1)}>
      {en ? 'Could not load calendar. Retry' : '캘린더를 불러오지 못했어요. 다시 시도'}</button>}</p> : <>
      {studentId && <div className="mb-3 flex flex-wrap gap-2">{kinds.filter(kind=>kind!=='watch' || rows.some(r=>r.kind===kind)).map(kind =>
        <span key={kind} className={`rounded-md border px-2 py-1 text-xs font-bold ${colors[kind]}`}>
          {labels[kind]} {rows.filter(r=>r.kind===kind).length}</span>)}</div>}
      {!parent && !studentId && <>
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-bold">
          <span>{en?'This month':'이번 달'}</span>
          {(['done','missing'] as const).map(kind =>
            <span key={kind} className={`rounded-md border px-2 py-1 ${colors[kind]}`}>
              {labels[kind]} {rows.filter(row => (row.kind ?? 'done') === kind).length}</span>)}
        </div>
        <p className="mb-3 text-xs leading-relaxed text-slate-600">{en
          ? 'Daily homework is marked missing if it is not submitted by midnight (Korea time) or the deadline, whichever comes first.'
          : '매일 숙제는 밤 12시(한국 시간)나 마감 시각까지 제출하지 않으면 그날은 미완료로 표시돼요.'}</p>
      </>}
      {rows.some(row=>row.kind==='watch') && <p className="mb-2 text-sm">{en?'Viewing stamps this month':'이번 달 시청 스탬프'} · {rows.filter(row=>row.kind==='watch').length}</p>}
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
                {!parent && !studentId && kind === 'done' && <HomeworkStamp size={20} label="OK" className="mx-auto" />}{labels[kind]}{count > 1 && ' ×'+count}</span>;
            })}
          </button>;
        })}
      </div>
      <div aria-live="polite" className="mt-3 border-t pt-3 text-sm">
        {selection.startsWith(prefix) && <strong>{selection}</strong>}
        {selected.map((row, i) => <div key={row.retainedId ?? i} className="mt-1 break-words"><p>{labels[row.kind ?? 'done']}{row.title && ' · '+row.title}</p>
          {row.kind==='watch' && <p>{row.video} · {row.views}/{row.target} · {en?'1 viewing stamp':'시청 스탬프 1개'}</p>}
          {studentId && row.retainedId && <RetainedStampEditor key={row.revision} studentId={studentId} row={row} en={en} reload={() => setRefresh(n => n+1)}/>}
          {row.followups?.map((copy, j) => <p key={j} className="pl-3 text-sm">↳ {copy.issued} {en ? 'Reissued' : '재발행'} · {copy.title}
            {copy.done && ' → '+copy.done+' '+labels.done}</p>)}</div>)}
        {!selected.length && <p>{!rows.length ? (en ? 'No stamps this month.' : '이번 달은 기록된 도장이 없어요.')
          : selection ? (en ? 'No stamps on this day.' : '이날은 기록된 도장이 없어요.') : (en ? 'Select a day to see its stamps.' : '날짜를 누르면 도장 내역을 볼 수 있어요.')}</p>}
      </div>
    </>}
  </section>;
}
