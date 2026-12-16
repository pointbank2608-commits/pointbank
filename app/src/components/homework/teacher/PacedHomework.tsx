import { dueInDays, pacedSchedule, validGoal } from '../../../lib/homework/pacedHomework';
import { vocabularyDays } from '../../../lib/homework/vocabularySchedule';
import HomeworkDeadlinePicker from './HomeworkDeadlinePicker';

export default function PacedHomework({enabled,due,minutes,total,seconds,en,issue,edit,summary=false}:{
  enabled:boolean;due:string;minutes:number;total:number;seconds:number;en:boolean;issue?:string;summary?:boolean;
  edit:(patch:{paced?:boolean;pacedDue?:string;minutes?:number})=>void;
}) {
  const l=(ko:string,english:string)=>en?english:ko;
  const days=vocabularyDays(due);
  const rows=pacedSchedule(total,days,minutes,seconds);
  const button='min-h-11 rounded-xl border border-blue-200 px-4 py-2 font-bold aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-800';
  return <section className="grid gap-3 rounded-xl border border-blue-100 bg-white p-4 text-deep-navy" aria-label={l('학습 방식','Study mode')}>
    {!summary && <>
      <h2 className="text-lg font-bold">{l('어떻게 공부할까요?','How should students study?')}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" className={button+' text-left'} aria-pressed={!enabled} onClick={()=>edit({paced:false})}>
          {l('일반 학습','Standard')}<span className="block text-sm font-normal">{l('선택한 활동을 한 번에 진행해요. 매일 반복도 가능해요.','Do all activities together, once or daily.')}</span>
        </button>
        <button type="button" className={button+' text-left'} aria-pressed={enabled} onClick={()=>edit({paced:true,pacedDue:due||dueInDays(5)})}>
          {l('맞춤 학습','Personalized')}<span className="block text-sm font-normal">{l('먼저 뜻을 확인하고 마감일까지 학생별로 나눠요.','Start with a meaning check and spread practice across days.')}</span>
        </button>
      </div>
    </>}
    {enabled && <>
      <div className="flex flex-wrap items-start gap-5">
        <div className="grid min-w-0 gap-2 [&_button]:min-h-11 [&_button]:rounded-xl [&_button]:border [&_button]:border-blue-200 [&_button]:px-3">
          <HomeworkDeadlinePicker en={en} required value={due} onChange={value=>edit({pacedDue:value})}/>
          <div className="flex flex-wrap gap-2">{[2,3,5,7].map(n=><button type="button" key={n} className={button} aria-pressed={days===n} onClick={()=>edit({pacedDue:dueInDays(n)})}>{n}{l('일',' days')}</button>)}</div>
        </div>
        <div className="grid gap-2">
          <label className="font-bold">{l('하루 목표 시간','Daily target')} <input className="w-20 rounded-lg border px-2 py-2" type="number" inputMode="numeric" min={1} max={180}
            value={minutes||''} onChange={e=>edit({minutes:Number(e.target.value)})}/> {l('분','min')}</label>
          <div className="flex flex-wrap gap-2">{[10,15,20,30].map(n=><button type="button" className={button} key={n} aria-pressed={minutes===n} onClick={()=>edit({minutes:n})}>{n}{l('분',' min')}</button>)}</div>
        </div>
      </div>
      {issue ? <p role="alert" className="text-red-700">{issue}</p> : rows.length>0 && <>
        <div className="rounded-xl bg-blue-50 p-3" aria-live="polite">
          <strong>{l(`맞춤 학습 · 총 ${total}개 · 오늘부터 ${days}일`,`Personalized · ${total} words over ${days} days`)}</strong>
          <p className="mt-1 text-sm">{l('첫날에는 전체 단어의 뜻을 확인해요. 다음 날부터 틀린 단어를 우선하고, 복습할 때는 힌트 없이 써 봐요.','The first day starts with a meaning check. From day two, missed words come first and students recall earlier words without hints.')}</p>
          <p className="mt-1 text-sm">{days===2 ? l('이틀에 걸쳐 새 단어를 익히고, 둘째 날에는 첫날 배운 단어도 복습해요.','Learn new words on both days and review earlier words on day two.') : l('마지막 날은 복습에 집중해요. 밀린 새 단어가 있으면 함께 연습해요.','The last day is for review and any outstanding new words.')}</p>
          <div className={'mt-3 grid gap-2 sm:grid-cols-2'+(days>2?' lg:grid-cols-3':'')}>{rows.map(r=><div key={r.day} className="rounded-lg bg-white p-3 text-sm">
            <b>{l(`${r.day}일차`,`Day ${r.day}`)} · {l(`약 ${r.expected}분`,`~${r.expected} min`)}</b>
            <p>{[r.diagnosis&&l(`진단 ${r.diagnosis}개`,`Check ${r.diagnosis}`),r.fresh&&l(`새 단어 ${r.fresh}개`,`${r.fresh} new`),r.review&&l(`복습 ${r.review}개`,`Review ${r.review}`)].filter(Boolean).join(' · ')}</p>
          </div>)}</div>
          {days>7 && <p className="text-sm">{l('첫 7일과 마지막 날만 표시해요.','Showing the first week and last day.')}</p>}
          <p className="mt-2 text-sm">{l('예상 일정이에요. 실제 분량은 학생의 첫 답과 남은 날짜에 따라 달라져요. 추가 오답 연습과 게임 시간은 제외했어요.','Estimates adjust to first answers and time remaining. Extra retries and games are excluded.')}</p>
          {rows.some(r=>r.expected>minutes) && <p className="mt-2 font-bold text-amber-800" role="status">{l(`하루 목표 ${minutes}분을 넘는 날이 있어요. 기간을 늘리거나 활동 수를 줄여 보세요.`,`Some days exceed the ${minutes}-minute goal. Allow more days or reduce activities.`)}</p>}
        </div>
      </>}
      {!validGoal(minutes) && !issue && <span role="alert">{l('1~180분으로 입력해 주세요.','Enter 1–180 minutes.')}</span>}
    </>}
  </section>;
}
