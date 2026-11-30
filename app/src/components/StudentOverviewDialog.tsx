import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Student } from '../lib/types';
import { supabase } from '../lib/supabase';
import { fetchLearningCard } from '../lib/homework';
import { buildStatSheet } from '../lib/homework/stats';
import { loadStudentContacts, revealParentPhone } from '../lib/studentInfo';
import AccessibleDialog from './AccessibleDialog';
import SavedPhone from './SavedPhone';
import StudentStampCalendar from './homework/StudentStampCalendar';
import { GradeBadge } from './homework/teacher/StatCard';

type Feedback = { id: string; published_at: string; body: string };

async function recentFeedback(id: string): Promise<Feedback[]> {
  const { data, error } = await supabase.rpc('staff_student_recent_feedback', { p_student: id });
  if (error) throw error;
  return data;
}

async function recentStats(id: string) {
  return buildStatSheet(await fetchLearningCard(id, 30));
}

function useStudentSection<T>(id: string, load: (id: string) => Promise<T>) {
  const [result, setResult] = useState<{data: T} | {failed: true}>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    load(id).then(data => { if (active) setResult({data}); }, () => { if (active) setResult({failed:true}); });
    return () => { active = false; };
  }, [id, load, attempt]);
  return {data: result && 'data' in result ? result.data : undefined, failed: !!result && 'failed' in result, retry: () => setAttempt(n => n+1)};
}

function SectionStatus({failed, retry}: {failed:boolean; retry:()=>void}) {
  const {t,i18n}=useTranslation();
  return <p role="status" className="text-sm text-on-surface-variant">{failed ? <>
    {i18n.language.startsWith('en') ? 'Could not load this section.' : '이 정보를 불러오지 못했어요.'}
    <button className="ml-2 min-h-10 text-primary underline" onClick={retry}>{t('studentPortal.retry')}</button>
  </> : t('common.loading')}</p>;
}

const card = 'min-w-0 space-y-3 rounded-2xl border border-outline-variant bg-white p-4';
const heading = 'font-bold text-lg text-deep-navy';

export default function StudentOverviewDialog({student,className,month,onClose,onStats}: {
  student: Student; className: string; month: string; onClose:()=>void; onStats:()=>void;
}) {
  const {t,i18n} = useTranslation();
  const en = i18n.language.startsWith('en');
  const stats = useStudentSection(student.id,recentStats);
  const contacts = useStudentSection(student.id,loadStudentContacts);
  const feedback = useStudentSection(student.id,recentFeedback);
  const title = en ? 'Student overview' : '학생 한눈에 보기';
  return <AccessibleDialog className="student-overview-dialog" label={student.name+' · '+title} onClose={onClose}>
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-outline-variant bg-white px-5 py-3">
      <div className="min-w-0"><p className="text-sm text-on-surface-variant">{className} · {title}</p>
        <h2 className="break-words text-2xl font-bold">{student.name}</h2></div>
      <button type="button" className="min-h-11 shrink-0 rounded-xl border border-outline-variant px-4 font-bold" onClick={onClose}>{t('common.close')}</button>
    </header>
    <div className="grid items-start gap-3 bg-slate-50 p-3 sm:p-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="min-w-0"><StudentStampCalendar studentId={student.id} initialMonth={month}/></div>
      <div className="min-w-0 space-y-3">
        <section className={card}>
          <div className="flex items-center justify-between gap-2"><h3 className={heading}>{en?'Learning stats':'학습 스탯'}</h3>
            <button className="min-h-10 rounded-lg px-2 text-sm font-bold text-primary underline" onClick={onStats}>{en?'View details':'상세 보기'}</button></div>
          {stats.data ? <><p className="text-sm text-on-surface-variant">{t('studentHw.lastDays',{n:30})} · {en?'Graded responses':'채점한 응답'} {stats.data.record.graded}</p>
            <dl className="grid grid-cols-3 gap-2">{stats.data.abilities.map(a=><div key={a.key} className="flex flex-col items-center gap-1 rounded-lg bg-slate-50 p-2">
              <dt className="text-xs">{t('studentHw.ability_'+a.key)}</dt><dd><GradeBadge grade={a.grade} size="sm" tone="light"/></dd></div>)}</dl>
            {stats.data.abilities.some(a=>!a.grade) && <p className="text-xs text-on-surface-variant">{en?'? means there are too few records to assign a grade.':'?는 등급을 판단할 기록이 아직 부족하다는 뜻이에요.'}</p>}
          </> : <SectionStatus {...stats}/>}
        </section>
        <section className={card}><h3 className={heading}>{en?'Parent information':'학부모 정보'}</h3>
          {contacts.data ? contacts.data.parent ? <>
            <p className="font-bold">{contacts.data.parent.name}</p>
            <SavedPhone label={en?'Parent phone':'학부모 전화번호'} last4={contacts.data.parent.last4}
              canReveal={contacts.data.can_reveal} reveal={()=>revealParentPhone(student.id)}/>
          </> : <p className="text-sm">{en?'No parent account registered.':'등록된 학부모 계정이 없어요.'}</p> : <SectionStatus {...contacts}/>}
        </section>
        <section className={card}><h3 className={heading}>{en?'Feedback sent to parent':'학부모에게 보낸 피드백'}</h3>
          {feedback.data ? feedback.data.length ? <><p className="text-xs text-on-surface-variant">{en?'Latest five messages':'최근 5건'}</p>
            <ul className="divide-y divide-outline-variant">{feedback.data.map(f=><li key={f.id} className="py-2">
              <time className="text-xs text-on-surface-variant" dateTime={f.published_at}>{new Date(f.published_at).toLocaleDateString(en?'en-US':'ko-KR',{timeZone:'Asia/Seoul'})}</time>
              <p className="whitespace-pre-wrap break-words text-sm">{f.body}</p></li>)}</ul></>
            : <p className="text-sm">{en?'No feedback sent yet.':'아직 보낸 피드백이 없어요.'}</p> : <SectionStatus {...feedback}/>}
        </section>
      </div>
    </div>
  </AccessibleDialog>;
}
