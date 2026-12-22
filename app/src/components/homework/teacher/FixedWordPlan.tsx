import {useState} from 'react';
import {guidedDeadline} from '../../../lib/homework/deadline';
import {week} from '../../../lib/homework/issueSchedule';
import type {WordOptions,wordSchedule} from '../../../lib/homework/wordSchedule';
import HomeworkDeadlinePicker from './HomeworkDeadlinePicker';

export default function FixedWordPlan({plan,today,custom,edit,en,words}:{
  plan:ReturnType<typeof wordSchedule>; today:string; custom?:boolean;
  edit:(next:WordOptions)=>void; en:boolean; words:string[];
}){
  const [open,setOpen]=useState(false);
  const {count,total,dates,spec:{start,end,weekdays,review}}=plan;
  const l=(k:string,e:string)=>en?e:k;
  const n=dates.length;
  const names=en?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:[...'월화수목금토일'];
  return <>
    <div className="hw-form-row"><b>{l('하루 새 단어','New words daily')}</b><div className="flex items-center gap-3 flex-wrap">
      <div className="inline-flex border rounded-lg items-center">
        <button type="button" className="size-10" disabled={count<=1} onClick={()=>edit({fixedCount:count-1})}>−</button>
        <input aria-label={l('하루 새 단어','New words daily')} className="text-center w-20 border-x" type="number" min={1} max={Math.min(100,total)} step={1} value={count||''} onChange={e=>edit({fixedCount:Number(e.target.value)})}/>
        <button type="button" className="size-10" disabled={count>=Math.min(total,100)} onClick={()=>edit({fixedCount:count+1})}>+</button>
      </div>
      <b>{l('총 '+total+'개',total+' words')}{!!n&&l(' · '+n+'일 학습',' · '+n+' study days')}</b>
    </div></div>
    <div className="hw-form-row"><b>{l('시작일','Start date')}</b><div>
      <div className="flex flex-wrap gap-3">
        <HomeworkDeadlinePicker en={en} compactLabel={l('시작일','Start date')} minDay={today} value={guidedDeadline(start)} onChange={v=>edit({fixedStart:v.slice(0,10)})}/>
        <select aria-label={l('학습 일정','Study schedule')} value={custom?'custom':weekdays.length===7?'daily':'weekday'}
          onChange={e=>edit({customWeek:e.target.value==='custom',fixedWeek:e.target.value==='daily'?week:e.target.value==='weekday'?week.slice(0,5):weekdays})}>
          <option value="daily">{l('매일 학습 · 주말 포함','Every day')}</option><option value="weekday">{l('평일만 학습 · 월~금','Weekdays')}</option><option value="custom">{l('요일 직접 선택','Choose days')}</option>
        </select>
      </div>
      {custom&&<div className="hw-issue-week mt-2">{week.map(d=><button key={d} type="button" aria-pressed={weekdays.includes(d)}
        onClick={()=>edit({fixedWeek:weekdays.includes(d)?weekdays.filter(v=>v!==d):[...weekdays,d].sort()})}>{names[d-1]}</button>)}</div>}
      {!!n&&<p className="text-primary mt-2">{l((weekdays.length===7?'매일':weekdays.map(d=>names[d-1]).join('·'))+' 새로운 단어 '+count+'개씩, 총 '+n+'일 동안 학습해요.',count+' new words per study day.')} {l('새 단어 진도 종료 예정 ','Last new words ')}{end}</p>}
    </div></div>
    <div className="hw-form-row"><b>{l('학생별 오답 자동 복습','Individual review')}</b><div>
      <button className="rounded-full px-3 py-1 text-white font-bold mr-2" style={{background:review?'#148639':'#64748b'}} type="button" role="switch" aria-label={l('학생별 오답 자동 복습','Individual review')} aria-checked={review} onClick={()=>edit({fixedReview:!review})}>{review?'ON ●':'● OFF'}</button>
      {review?l('다음 학습일에 학생별 오답을 새 단어 '+count+'개와 함께 복습해요.','Review mistakes on the next study day.'):l('새 단어만 배정해요.','New words only.')}
      {review&&!!n&&<p className="hw-muted">{l('복습은 하루 최대 '+count*2+'개예요. 익힌 뒤 서로 다른 두 날에 힌트 없이 첫 답을 맞히면 확인 완료예요.','Up to '+count*2+' reviews. Confirm by independent recall on two later days.')}</p>}
    </div></div>
    {!!n&&<div className="hw-form-row"><b>{l('학습 일정 미리보기','Schedule')}</b><div>
      <div className="grid grid-cols-2 sm:grid-cols-4 border rounded-lg text-center">{dates.slice(0,Math.min(n,4)).map((_,j)=>{
        const i=j===3?n-1:j;
        return <div key={i} className="p-2 border-r"><b>{en?'Day '+(i+1):(i+1)+'일차'}</b><br/>{i*count+1}~{Math.min(total,(i+1)*count)}{!en&&'번'}</div>;
      })}</div>
      <details onToggle={e=>setOpen(e.currentTarget.open)}><summary className="cursor-pointer text-primary my-1">{l('전체 일정 보기','Full schedule')}</summary>
        {open&&<div className="max-h-60 overflow-auto">{dates.map((d,i)=><p key={d}><b>{d}</b> · {words.slice(i*count,(i+1)*count).join(', ')}</p>)}</div>}
      </details>
    </div></div>}
  </>;
}
