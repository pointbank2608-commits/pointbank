import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../context/ToastContext';
import { supabase } from '../../../lib/supabase';
import { closeHomework } from '../../../lib/homework';
import type { HomeworkFollowup } from '../../../lib/studentPortal';
import { kstToday } from '../../wordMemoryProject/model';
import PublishedHomeworkDialog from './PublishedHomeworkDialog';

const statuses = ['pending','started','done','missing'] as const;
type Status = typeof statuses[number];
type Student = { id: string; name: string; status: Status; started: boolean; eligible: boolean; followups: HomeworkFollowup[] };
type Assignment = { id: string; day: string; title: string; closed: boolean; sourceTitle: string | null; students: Student[] };
const ink = { pending:'text-slate-600 bg-slate-100', started:'text-blue-800 bg-blue-50', done:'text-green-800 bg-green-50', missing:'text-red-800 bg-red-50' };
const button = 'min-h-11 rounded-xl border border-outline-variant px-3 font-bold';
function labels(en: boolean) {
  return en ? {pending:'Not started',started:'Started',done:'Done',missing:'Missing'}
    : {pending:'미시작',started:'진행 중',done:'완료',missing:'미완료'};
}

export default function ClassHomeworkCalendar({ classId, onChanged, initialDay }: { classId: string; initialDay?:string; onChanged: () => void }) {
  const {i18n} = useTranslation();
  const en = i18n.language.startsWith('en');
  const label = labels(en);
  const {notify} = useToast();
  const [month,setMonth] = useState(()=>(initialDay ?? kstToday()).slice(0,7));
  const [day,setDay] = useState(() => initialDay ?? kstToday());
  const [rows,setRows] = useState<Assignment[]>([]);
  const [ready,setReady] = useState('');
  const [failed,setFailed] = useState(false);
  const [version,setVersion] = useState(0);
  const [copy,setCopy] = useState<{id:string; students:string[]} | null>(null);
  const [year, m] = month.split('-').map(Number);
  const refresh = useCallback(() => setVersion(n=>n+1),[]);
  useEffect(() => {
    let active = true;
    setFailed(false);
    async function load() {
      const {data,error} = await supabase.rpc('hw_class_calendar',{p_class:classId,p_month:month+'-01'});
      if (!active) return;
      setReady(month);
      if (error) { setFailed(true); setRows([]); return; }
      const list = (data ?? []) as Assignment[];
      setRows(list);
      setDay(current => current.startsWith(month) ? current : list.map(h=>h.day).sort()[0] ?? month+'-01');
    }
    void load().catch(() => { if (active) { setReady(month); setFailed(true); } });
    return () => { active=false; };
  },[classId,month,version]);
  useEffect(() => {
    const focus = () => { if (!copy && document.visibilityState === 'visible') refresh(); };
    const timer = window.setInterval(focus,30000);
    window.addEventListener('focus',focus);
    return () => { window.clearInterval(timer); window.removeEventListener('focus',focus); };
  },[copy,refresh]);
  function shift(delta:number) {
    const d = new Date(year,m-1+delta,1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
    setReady('');
  }
  const byDay = new Map<string,Assignment[]>();
  for (const row of rows) byDay.set(row.day,[...(byDay.get(row.day) ?? []),row]);
  const days = new Date(year,m,0).getDate();
  const selected = byDay.get(day) ?? [];
  return <section className="rounded-2xl border border-outline-variant bg-white p-3 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">{en?'Class homework calendar':'반 숙제 캘린더'}</h2>
      <div className="flex items-center gap-2"><button className={button} aria-label={en?'Previous month':'이전 달'} onClick={()=>shift(-1)}>‹</button>
        <strong>{en?month:`${year}년 ${m}월`}</strong><button className={button} aria-label={en?'Next month':'다음 달'} onClick={()=>shift(1)}>›</button></div></div>
    <p className="my-2 text-sm text-on-surface-variant">{en?'Online homework appears on its closing date, due date, or assignment date if no deadline was set.':'온라인 숙제는 마감한 날에 표시해요. 마감 전에는 마감 예정일, 기한이 없으면 배정일에 보여요.'}</p>
    {ready!==month ? <p role="status">{en?'Loading…':'불러오는 중…'}</p> : failed ?
      <p role="alert">{en?'Could not load calendar.':'캘린더를 불러오지 못했어요.'} <button className="underline" onClick={refresh}>{en?'Retry':'다시 시도'}</button></p> : <>
      <div className="grid grid-cols-7 gap-1">
        {(en?['Su','Mo','Tu','We','Th','Fr','Sa']:['일','월','화','수','목','금','토']).map(w=><span key={w} className="text-center text-xs font-bold">{w}</span>)}
        {Array.from({length:new Date(year,m-1,1).getDay()},(_,i)=><div key={'blank'+i}/>)}
        {Array.from({length:days},(_,i)=>{
          const key=month+'-'+String(i+1).padStart(2,'0');
          const roster=(byDay.get(key)??[]).flatMap(h=>h.students);
          return <button key={key} aria-pressed={key===day} onClick={()=>setDay(key)}
            className={`flex min-h-16 min-w-0 flex-col items-center gap-0.5 rounded-lg border p-1 sm:items-start sm:p-2 ${day===key?'border-primary bg-blue-50':'border-slate-200'}`}>
            <strong className="text-sm">{i+1}</strong>
            {statuses.map(status=>{
              const n=new Set(roster.filter(s=>s.status===status).map(s=>s.id)).size;
              return n>0 && <span key={status} className={`rounded px-0.5 text-[10px] font-bold sm:text-xs ${ink[status]}`}>{label[status]} {n}</span>;
            })}
          </button>;
        })}
      </div>
      <h3 className="mb-2 mt-5 font-bold">{day} · {en?'Homework':'숙제'} {selected.length}{en?'':'건'}</h3>
      {!selected.length && <p className="text-sm text-on-surface-variant">{en?'No homework on this date.':'이 날짜에 표시할 숙제가 없어요.'}</p>}
      {selected.map(h=><AssignmentDetail key={h.id} h={h} en={en} onCopy={students=>setCopy({id:h.id,students})}
        onClose={async()=>{await closeHomework(h.id,true); refresh(); onChanged();}}/>)}
    </>}
    {copy && <PublishedHomeworkDialog id={copy.id} initialMode="reissue" selectedMissing={copy.students} onClose={()=>setCopy(null)}
      onSaved={(_id,code)=>{ setCopy(null); refresh(); onChanged(); notify(en?'Homework reissued · '+code:'재발행했어요 · 숙제 번호 '+code); }}/>}
  </section>;
}

function AssignmentDetail({h,en,onCopy,onClose}:{h:Assignment;en:boolean;onCopy:(ids:string[])=>void;onClose:()=>Promise<void>}) {
  const [picked,setPicked]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const label=labels(en);
  const selected=h.students.filter(s=>s.status==='missing' && s.eligible && picked.includes(s.id)).map(s=>s.id);
  return <article className="my-2 space-y-2 rounded-xl border border-outline-variant p-3">
    <h4 className="font-bold">{h.title}</h4>
    {h.sourceTitle && <p className="text-sm">{en?'Reissued from':'재발행 원본'} · {h.sourceTitle}</p>}
    {h.students.map(s=><div key={s.id} className="border-t border-slate-100 py-1.5">
      <label className="flex min-h-9 flex-wrap items-center gap-2">
        {s.eligible && s.status==='missing' && <input type="checkbox" checked={selected.includes(s.id)}
          onChange={e=>setPicked(e.target.checked?[...selected,s.id]:selected.filter(id=>id!==s.id))}/>}
        <strong>{s.name}</strong><span className={`rounded px-2 py-0.5 text-xs font-bold ${ink[s.status]}`}>{label[s.status]}</span>
        {s.status==='missing' && <span className="text-xs">{en?'At close':'마감 당시'} · {s.started?label.started:label.pending}</span>}
      </label>
      {s.followups.map((f,i)=><p key={i} className="pl-3 text-sm">↳ {f.issued} {en?'Reissued':'재발행'} · {f.title}{f.done && ' → '+f.done+' '+label.done}</p>)}
    </div>)}
    {h.closed && h.students.some(s=>s.status==='missing' && s.eligible) && <button className={button+' bg-primary text-white disabled:opacity-50'}
      disabled={!selected.length} onClick={()=>onCopy(selected)}>{en?'Reissue to selected students':'선택한 학생에게 다시 내기'} ({selected.length})</button>}
    {!h.closed && <div className="flex flex-wrap items-center gap-2"><button className={button} disabled={busy} onClick={async()=>{
      setBusy(true); setError(false); try {await onClose();} catch {setError(true);} finally {setBusy(false);}
    }}>{en?'Close homework':'마감하기'}</button><span className="text-sm">{en?'Unfinished students receive a missing stamp and enabled alerts.':'미제출 학생에게 미완료 도장을 찍고, 푸시를 켠 학생·학부모에게 알려요.'}</span></div>}
    {error && <p role="alert">{en?'Could not close homework. Please retry.':'마감하지 못했어요. 다시 시도해 주세요.'}</p>}
  </article>;
}
