import { matchesIssueDay } from '../../../lib/homework/issueSchedule';
import {useState} from 'react';
import type {HomeworkSummary} from '../../../lib/homework';
import {kstToday} from '../../wordMemoryProject/model';

export function ScheduleLabel({mode,repeated,en}:{
  mode?:HomeworkSummary['dailySchedule']; repeated?:boolean; en:boolean;
}) {
  const label=mode==='deadline' ? (en?'Daily until the deadline':'매일 · 마감일까지')
    : mode==='target' ? (en?'Daily · memorize by the deadline':'매일 · 마감일까지 암기 목표')
    : mode==='mastery' ? (en?'Daily until memorized':'매일 · 다 외울 때까지')
    : repeated ? (en?'Repeat practice · no daily submission':'반복 연습 · 매일 제출 아님')
    : (en?'Submit once':'한 번만 제출');
  return <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-900">
    <span className="material-symbols-outlined text-[18px]" aria-hidden>{mode?'event_repeat':'event_available'}</span>{label}
  </span>;
}

export default function SubmissionCalendar({summary,en}:{summary:HomeworkSummary;en:boolean}) {
  const today=kstToday();
  const last=summary.endDay && summary.endDay<today ? summary.endDay : today;
  const start=summary.startDay ?? last;
  const [selected,setSelected]=useState(last);
  const day=selected>last ? last : selected<start ? start : selected;
  const [year,month]=day.split('-').map(Number);
  const first=new Date(Date.UTC(year,month-1,1));
  const length=new Date(Date.UTC(year,month,0)).getUTCDate();
  const monthKey=day.slice(0,7);
  const count=new Map<string,number>();
  for (const student of summary.students) for (const date of student.submittedDays??[]) count.set(date,(count.get(date)??0)+1);
  const move=(by:number)=>setSelected(new Date(Date.UTC(year,month-1+by,1)).toISOString().slice(0,10));
  const button='grid size-11 place-items-center rounded-full bg-slate-100 disabled:opacity-30';
  return <details className="rounded-2xl border border-blue-100 bg-white p-3 text-deep-navy">
    <summary className="cursor-pointer font-bold text-primary">{en?'Submission calendar':'숙제 확인 캘린더'}</summary>
    <p className="my-2 text-sm">{en?'Select a date to see who submitted that day (Korea time).':'날짜 아래 숫자는 그날 제출한 학생 수예요. 날짜를 누르면 이름을 볼 수 있어요. (한국 시간)'}</p>
    <div className="flex flex-wrap gap-4">
      <div className="min-w-0 flex-[1_1_320px]">
        <div className="mb-2 flex items-center justify-between">
          <button type="button" className={button} aria-label={en?'Previous month':'이전 달'} disabled={monthKey<=start.slice(0,7)} onClick={()=>move(-1)}>‹</button>
          <strong>{en?monthKey:year+'년 '+month+'월'}</strong>
          <button type="button" className={button} aria-label={en?'Next month':'다음 달'} disabled={monthKey>=last.slice(0,7)} onClick={()=>move(1)}>›</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm">
          {(en?'Su Mo Tu We Th Fr Sa':'일 월 화 수 목 금 토').split(' ').map(d=><span key={d}>{d}</span>)}
          {Array.from({length},(_,i)=>{
            const date=monthKey+'-'+String(i+1).padStart(2,'0');
            const inactive=date<start || date>last || !matchesIssueDay(summary.issueDays,date);
            const n=count.get(date)??0;
            return <button key={date} type="button" disabled={inactive} aria-pressed={date===day}
              aria-label={date+(inactive?'':en?' · '+n+' submitted':' · '+n+'명 제출')}
              style={i===0?{gridColumnStart:first.getUTCDay()+1}:undefined} onClick={()=>setSelected(date)}
              className={'min-h-12 rounded-lg font-bold '+(date===day?'bg-primary text-white':inactive?'text-slate-300':n?'bg-emerald-50 text-emerald-800':'bg-slate-50 text-slate-600')}>
              {i+1}<span className="block text-xs">{inactive?'':n}</span>
            </button>;
          })}
        </div>
      </div>
      <div className="min-w-0 flex-[1_1_200px] space-y-2" aria-live="polite">
        <strong>{day} · {en?'Submitted':'제출'} {count.get(day)??0}/{summary.students.length}</strong>
        {!matchesIssueDay(summary.issueDays,day) ? <p>{en?'No assignment today':'발행일이 아니에요.'}</p> : summary.students.map(student=>{
          const done=student.submittedDays?.includes(day);
          const earlier=student.status==='done' && student.submittedDays?.some(date=>date<day) && !student.submittedDays.some(date=>date>=day);
          return <div key={student.student_id} className="flex flex-wrap justify-between gap-1 border-b border-slate-100 py-1 text-sm">
            <span>{student.name}</span><b className={done?'text-emerald-700':'text-slate-600'}>
              {done?(en?'Submitted':'제출 완료'):earlier?(en?'Already finished':'이전에 완료'):(en?'No submission':'제출 기록 없음')}
            </b>
          </div>;
        })}
      </div>
    </div>
  </details>;
}
