import { dueInDays, pacedSchedule, validGoal } from '../../../lib/homework/pacedHomework';
import { vocabularyDays } from '../../../lib/homework/vocabularySchedule';
import HomeworkDeadlinePicker from './HomeworkDeadlinePicker';

export default function PacedHomework({due,minutes,total,seconds,en,issue,edit}:{
  due:string;minutes:number;total:number;seconds:number;en:boolean;issue?:string;
  edit:(patch:{paced?:boolean;pacedDue?:string;minutes?:number})=>void;
}) {
  const l=(ko:string,english:string)=>en?english:ko;
  const days=vocabularyDays(due);
  const rows=pacedSchedule(total,days,minutes,seconds);
  const button='min-h-11 rounded-xl border border-blue-200 px-4 py-2 font-bold aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-800';
  return <>
      <div className="hw-issue-paced">
          <HomeworkDeadlinePicker en={en} required value={due} onChange={value=>edit({pacedDue:value})}/>
          <div className="flex flex-wrap gap-2">{[2,3,5,7].map(n=><button type="button" key={n} className={button} aria-pressed={days===n} onClick={()=>edit({pacedDue:dueInDays(n)})}>{n}{l('일',' days')}</button>)}</div>
      </div>
      <div className="hw-form-row">
          <b>{l('하루 목표 시간','Daily target')}</b><div className="flex flex-wrap items-center gap-2"><label><input aria-label={l('하루 목표 시간','Daily target')} className="w-20 rounded-lg border px-2 py-2" type="number" inputMode="numeric" min={1} max={180}
            value={minutes||''} onChange={e=>edit({minutes:Number(e.target.value)})}/> {l('분','min')}</label>
          <div className="flex flex-wrap gap-2">{[10,15,20,30].map(n=><button type="button" className={button} key={n} aria-pressed={minutes===n} onClick={()=>edit({minutes:n})}>{n}{l('분',' min')}</button>)}</div>
        </div>
      </div>
      <p className="hw-issue-guide">{l('첫날 단어 뜻을 확인한 뒤, 학생별 답변과 남은 기간에 따라 학습량을 자동으로 나눠요.','After a meaning check, work adapts to each student and the remaining days.')}</p>
      {issue ? <p role="alert" className="text-red-700">{issue}</p> : rows.length>0 && <>
        <div aria-live="polite">
          <div className="hw-issue-plan"><strong>{l('예상 학습 일정','Estimated plan')}</strong>{rows.map(r=><div key={r.day}>
            <b>{l(`${r.day}일차`,`Day ${r.day}`)} · {l(`약 ${r.expected}분`,`~${r.expected} min`)}</b>
            <p>{[r.diagnosis&&l(`진단 ${r.diagnosis}개`,`Check ${r.diagnosis}`),r.fresh&&l(`새 단어 ${r.fresh}개`,`${r.fresh} new`),r.review&&l(`복습 ${r.review}개`,`Review ${r.review}`)].filter(Boolean).join(' · ')}</p>
          </div>)}</div>
          {days>7 && <p className="text-sm">{l('첫 7일과 마지막 날만 표시해요.','Showing the first week and last day.')}</p>}
          <p className="mt-2 text-sm">{l('예상 일정이에요. 실제 분량은 학생의 첫 답과 남은 날짜에 따라 달라져요. 추가 오답 연습과 게임 시간은 제외했어요.','Estimates adjust to first answers and time remaining. Extra retries and games are excluded.')}</p>
          {rows.some(r=>r.expected>minutes) && <p className="mt-2 font-bold text-amber-800" role="status">{l(`하루 목표 ${minutes}분을 넘는 날이 있어요. 기간을 늘리거나 활동 수를 줄여 보세요.`,`Some days exceed the ${minutes}-minute goal. Allow more days or reduce activities.`)}</p>}
        </div>
      </>}
      {!validGoal(minutes) && !issue && <span role="alert">{l('1~180분으로 입력해 주세요.','Enter 1–180 minutes.')}</span>}
  </>;
}
