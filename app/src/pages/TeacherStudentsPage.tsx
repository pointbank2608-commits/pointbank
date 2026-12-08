import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ClassroomHeader from '../components/ClassroomHeader';
import { supabase } from '../lib/supabase';

type Teacher = { id: string; name: string; role: 'owner' | 'teacher' };
type Student = { id: string; name: string; className: string | null; teacherId: string | null };
type Roster = { teachers: Teacher[]; students: Student[] };
const inputStyle = 'max-w-full rounded-lg border border-outline-variant bg-white px-3 py-2';
const panel = 'rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-5';

export default function TeacherStudentsPage() {
  const { t } = useTranslation();
  const [roster,setRoster] = useState<Roster | null>(null);
  const [failed,setFailed] = useState(false);
  const [revision,setRevision] = useState(0);
  const [group,setGroup] = useState('all');
  const [search,setSearch] = useState('');
  const [edit,setEdit] = useState<{student: Student; teacherId: string} | null>(null);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setRoster(null);
    setFailed(false);
    async function load() {
      try {
        const {data,error} = await supabase.rpc('owner_teacher_roster');
        if (error) throw error;
        if (active) setRoster(data);
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => { active = false; };
  }, [revision]);

  async function save() {
    if (!edit || saving) return;
    const {student,teacherId} = edit;
    setSaving(true);
    setMessage('');
    try {
      const {error} = await supabase.rpc('set_student_teacher', {
        p_student:student.id, p_teacher:teacherId || null, p_expected:student.teacherId,
      });
      if (error?.message === 'roster_changed') {
        setMessage(t('teacherRoster.changed'));
        setEdit(null);
        setRevision(n=>n+1);
        return;
      }
      if (error) throw error;
      setRoster(previous => previous && ({...previous, students:previous.students.map(s =>
        s.id===student.id ? {...s,teacherId:teacherId || null} : s)}));
      setEdit(null);
      setMessage(t('teacherRoster.saved',{name:student.name}));
    } catch {
      setMessage(t('teacherRoster.saveError'));
    } finally {
      setSaving(false);
    }
  }

  const teachers = roster?.teachers ?? [];
  const students = roster?.students ?? [];
  const teacherName = (teacher:Teacher) => teacher.role==='owner'
    ? t('teacherRoster.owner',{name:teacher.name}) : teacher.name;
  const names = new Map(teachers.map(teacher=>[teacher.id,teacherName(teacher)]));
  const counts = new Map<string,number>();
  for (const s of students) {
    const key = s.teacherId ?? 'none';
    counts.set(key,(counts.get(key) ?? 0)+1);
  }
  const groups = [
    {id:'all',label:t('teacherRoster.all'),count:students.length},
    ...teachers.map(teacher=>({id:teacher.id,label:teacherName(teacher),count:counts.get(teacher.id) ?? 0})),
    {id:'none',label:t('teacherRoster.unassigned'),count:counts.get('none') ?? 0},
  ];
  const term = search.trim().toLocaleLowerCase();
  const visible = students.filter(s => (group==='all' || (s.teacherId ?? 'none')===group) &&
    (!term || [s.name,s.className ?? ''].some(value=>value.toLocaleLowerCase().includes(term))));

  return <div className="space-y-5">
    <ClassroomHeader />
    <h2 className="text-2xl font-bold text-deep-navy">{t('classroomHeader.tab_teacherRoster')}</h2>
    {failed ? <div role="alert" className={panel}>{t('teacherRoster.loadError')} <button className="text-primary underline" onClick={()=>setRevision(n=>n+1)}>{t('billing.retryQuote')}</button></div>
      : !roster ? <p role="status">{t('common.loading')}</p> :
      <div className="grid items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <section className={panel}>
          <h3 className="mb-3 font-bold">{t('teacherRoster.teachers')}</h3>
          <div className="flex flex-wrap gap-2 lg:flex-col">{groups.map(g=>
            <button key={g.id} type="button" disabled={saving} aria-pressed={group===g.id}
              onClick={()=>{setGroup(g.id);setEdit(null);setMessage('');}}
              className={'flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left '+(group===g.id?'bg-primary text-white':'bg-surface-container-low text-deep-navy')}>
              <span>{g.label}</span><span className="tabular-nums">{t('studentOverview.people',{n:g.count})}</span>
            </button>)}</div>
        </section>
        <section className={panel}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">{groups.find(g=>g.id===group)?.label}</h3>
            <input type="search" className={inputStyle} aria-label={t('teacherRoster.search')} placeholder={t('teacherRoster.search')}
              disabled={saving} value={search} onChange={e=>{setSearch(e.target.value);setEdit(null);}} />
          </div>
          {visible.length===0 ? <p className="py-4 text-on-surface-variant">{t(term?'studentOverview.noMatches':'teacherRoster.empty')}</p> :
            <ul className="divide-y divide-outline-variant/40">{visible.map(s=>
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><strong>{s.name}</strong> <span className="text-sm text-on-surface-variant">{s.className}</span></div>
                {edit?.student.id===s.id ? <form className="flex max-w-full flex-wrap items-center gap-2" onSubmit={event=>{event.preventDefault();void save();}}>
                  <select autoFocus aria-label={t('teacherRoster.assignee',{name:s.name})} className={inputStyle} disabled={saving}
                    value={edit.teacherId} onChange={e=>setEdit({student:s,teacherId:e.target.value})}>
                    <option value="">{t('teacherRoster.unassigned')}</option>
                    {teachers.map(teacher=><option key={teacher.id} value={teacher.id}>{teacherName(teacher)}</option>)}
                  </select>
                  <button className="rounded-lg bg-primary px-3 py-2 text-white disabled:opacity-50" disabled={saving || edit.teacherId===(s.teacherId ?? '')}>{t('common.save')}</button>
                  <button type="button" disabled={saving} onClick={()=>setEdit(null)}>{t('common.cancel')}</button>
                </form> : <div className="flex items-center gap-3"><span>{names.get(s.teacherId ?? '') ?? t('teacherRoster.unassigned')}</span>
                  <button type="button" disabled={saving} className="text-primary underline" aria-label={t('teacherRoster.assignee',{name:s.name})}
                    onClick={()=>{setEdit({student:s,teacherId:s.teacherId ?? ''});setMessage('');}}>{t('teacherRoster.assign')}</button></div>}
              </li>)}</ul>}
        </section>
      </div>}
    <p role="status">{message}</p>
  </div>;
}
