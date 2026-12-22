import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {useTranslation} from 'react-i18next';
import {supabase} from '../../../lib/supabase';
import type {HomeworkOverviewRow} from '../../../lib/homework';
import type {Student} from '../../../lib/types';
import {addDays,kstToday} from '../../wordMemoryProject/model';
import {groups,shortDay,labels,progress,reviewState,range,schedule,shiftMonth,summary,videoState,type Entry,type Person,type Target} from '../../../lib/homework/teacherSchedule';
import HomeworkScheduleDrawer from './HomeworkScheduleDrawer';

export type ScheduleProps={
  classId:string; className:string; students:Student[]; weekly:boolean; initialDay?:string;
  onDay:(d:string)=>void; onAssign:(day:string)=>void; onChanged:()=>void;
  overview:HomeworkOverviewRow[]|null;
  results:(hw:Pick<HomeworkOverviewRow,'id'|'title'|'code'|'closed_at'|'due_at'|'material_workload'>,dismiss:()=>void)=>ReactNode;
};
export type Selection={day:string;student?:string;video?:string};
const reviewText=(r:Entry,en:boolean)=>(en?'Review ':'오답 ')+r.retried+'/'+r.review;
const weekdays=(en:boolean)=>en?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['일','월','화','수','목','금','토'];

export default function ClassHomeworkCalendar(props:ScheduleProps) {
  const {classId,initialDay,weekly,onDay,students}=props;
  const {i18n}=useTranslation();
  const en=i18n.language.startsWith('en');
  const [result,setResult]=useState<{key:string;rows:Target[];now:number;failed:boolean}>();
  const [selected,select]=useState<Selection>();
  const [version,retry]=useState(0);
  const today=kstToday();
  const anchor=initialDay??today;
  const days=useMemo(()=>range(anchor,weekly),[anchor,weekly]);
  const from=days[0], to=days[days.length-1], key=classId+from+to;
  const refresh=()=>retry(n=>n+1);
  const loading=useRef(false);
  useEffect(()=>{
    let active=true;
    loading.current=false;
    async function fetchPeriod(){
      if(loading.current)return;
      loading.current=true;
      try{
        const {data,error}=await supabase.rpc('hw_teacher_schedule',{p_class:classId,p_from:from,p_to:to});
        if(error||!Array.isArray(data))throw error;
        if(active)setResult({key,rows:data,now:Date.now(),failed:false});
      }catch{
        if(active)setResult(prev=>({key,rows:prev?.key===key?prev.rows:[],now:prev?.now??Date.now(),failed:true}));
      }finally{if(active)loading.current=false;}
    }
    const check=()=>{if(document.visibilityState==='visible')void fetchPeriod();};
    void fetchPeriod();
    const timer=window.setInterval(check,30000);
    window.addEventListener('focus',check);
    document.addEventListener('visibilitychange',check);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};
  },[classId,key,from,to,version]);
  const {byDay,ongoing}=useMemo(()=>schedule(result?.key===key?result.rows:[],days,result?.now??Date.now()),[key,result,days]);
  const roster=new Map(students.filter(s=>s.class_id===classId).map(s=>[s.id,s.name]));
  for(const map of byDay.values())for(const p of map.values())roster.set(p.id,p.name);
  const order=(a:{name:string;id:string},b:{name:string;id:string})=>a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id);
  const names=Array.from(roster,([id,name])=>({id,name})).sort(order);
  const people=(day:string)=>Array.from(byDay.get(day)?.values()??[]).sort(order);
  const lab=labels(en);
  const announce=(p:Person)=>[p.name,lab[p.state],...p.entries.map(e=>e.title+' '+summary(e,en)+(e.review?' '+reviewText(e,en):''))].join(' · ');
  const shift=(n:number)=>onDay(weekly?addDays(anchor,n*7):shiftMonth(anchor,n));
  const period=weekly?shortDay(from,en)+' – '+shortDay(to,en):new Date(anchor+'T00:00Z').toLocaleDateString(en?'en-US':'ko-KR',{month:'long',year:'numeric',timeZone:'UTC'});
  const reviewToday=(weekly||anchor.slice(0,7)===today.slice(0,7)?people(today):[]).flatMap(p=>p.entries.filter(e=>e.review));
  const videos=Array.from(ongoing.values()).filter(([h])=>weekly||h.start.slice(0,7)<=anchor.slice(0,7)&&(!h.end||h.end.slice(0,7)>=anchor.slice(0,7)));
  const currentVideos=selected? Array.from(ongoing.values()).flatMap(group=>group.filter(r=>r.start<=selected.day&&(!r.end||r.end>=selected.day))):[];
  const selectedPeople=selected?.video?(ongoing.get(selected.video)??[]).map(r=>({name:r.name,id:r.student,state:r.state,entries:[r]})).sort(order)
    :selected?people(selected.day):[];
  function openVideo(r:Entry){select({day:today,student:r.student,video:r.id});}
  function openDay(day:string){select({day});}
  return <section className="hs">
    <header className="hs-period">
      <button type="button" onClick={()=>onDay(today)}>{en?'Today':'오늘'}{weekly?' '+today.replaceAll('-','.'):''}</button>
      <div><button aria-label={weekly?(en?'Previous week':'이전 주'):(en?'Previous month':'이전 달')} onClick={()=>shift(-1)}>‹</button>
        <h2 aria-live="polite">{period}</h2>
        <button aria-label={weekly?(en?'Next week':'다음 주'):(en?'Next month':'다음 달')} onClick={()=>shift(1)}>›</button></div>
      <div className="hs-legend">{(['done','started','missing'] as const).map(s=><span key={s} data-hs={s}>{lab[s]}</span>)}</div>
    </header>
    {result?.key!==key?<p role="status">{en?'Loading…':'불러오는 중…'}</p>:result.failed?
      <p role="alert">{en?'Could not load homework.':'숙제를 불러오지 못했어요.'} <button onClick={refresh}>{en?'Retry':'다시 시도'}</button></p>:<>
      {weekly?<div className="hs-scroll" tabIndex={0}><table className="hs-week">
        <thead><tr><th>{en?'Student':'학생'}</th>{days.map((d,i)=><th key={d} data-today={d===today}>
          {+d.slice(8)} {weekdays(en)[(i+1)%7]} {d===today&&<b>{en?'Today':'오늘'}</b>}</th>)}</tr></thead>
        <tbody>{names.map(n=><tr key={n.id}><th scope="row">{n.name}</th>{days.map(day=>{
          const p=byDay.get(day)?.get(n.id);
          return <td key={day} data-today={day===today}>{p?<button aria-label={day+' '+announce(p)} onClick={()=>select({day,student:n.id})}>
            {p.entries.length>3?<WeeklySummary person={p} en={en}/>:p.entries.map(r=><span key={r.id}>
              <span data-hs={r.review&&r.items.length&&groups(r.items).every(g=>g.completed)?'done':r.state}>{p.entries.length>1&&(r.daily?(en?'Daily ':'매일 '):r.reissued?(en?'Reissue ':'재발행 '):'')}{summary(r,en)}</span>
              {!!r.review&&<span data-hs={reviewState(r)}>{reviewText(r,en)}</span>}</span>)}
          </button>:<span className="hs-dash">—</span>}</td>;
        })}</tr>)}</tbody>
      </table></div>:<div className="hs-month">
        {weekdays(en).map(w=><b key={w}>{w}</b>)}
        {days.map(day=>{
          const list=people(day);
          return <div className="hs-day" key={day} data-today={day===today} data-selected={selected?.day===day}
            data-muted={day.slice(0,7)!==anchor.slice(0,7)}>
            <button className="hs-date" aria-label={day+(day===today?(en?' Today':' 오늘'):'')} onClick={()=>openDay(day)}>
              <span className="hs-full-date">{+day.slice(8)===1||day.slice(0,7)!==anchor.slice(0,7)?shortDay(day,en):+day.slice(8)+(en?'':'일')}</span><span className="hs-numeric">{day.slice(0,7)!==anchor.slice(0,7)?+day.slice(5,7)+'/':''}{+day.slice(8)}</span>
              {day===today&&<b>{en?'Today':'오늘'}</b>}
            </button>
            <div className="hs-names">{list.slice(0,9).map(p=><button key={p.id} data-hs={p.state}
              aria-label={announce(p)} data-hint={announce(p)} onClick={()=>select({day,student:p.id})}><span>{p.name}</span></button>)}
              {list.length>9&&<button onClick={()=>openDay(day)}>+{list.length-9}{en?' more':'명 더보기'}</button>}
            </div>
            {!!list.length&&<button className="hs-compact" onClick={()=>openDay(day)}>{list.length}{en?'':'명'}</button>}
            {list.some(p=>p.entries.some(r=>r.long&&r.due_at))&&<button className="hs-limit" onClick={()=>openDay(day)}>{en?'Video due':'영상 마감'}</button>}
          </div>;
        })}
      </div>}
      {!videos.length&&!Array.from(byDay.values()).some(m=>m.size)&&<p className="hs-empty">{en?'No homework for this period.':'이 기간에 등록된 숙제가 없어요.'}</p>}
      {!!reviewToday.length&&<div className="hs-line"><strong>{en?'Today’s automatic reviews':'오늘의 오답 자동 복습'}</strong>
        {reviewToday.map(r=><button key={r.id+r.student} data-hs={reviewState(r)} onClick={()=>select({day:today,student:r.student})}>
          {r.name} {r.retried}/{r.review}</button>)}</div>}
      {videos.map(rows=>{
        const h=rows[0];
        const {videos:items,goal}=progress(h);
        return <section className={weekly?'hs-long':'hs-line'} key={h.id}>
          <strong>{en?'Long-term video':'장기 영상'} · {h.title}</strong>
          <span>{shortDay(h.issued,en)} – {h.due_at?shortDay(h.day,en):(en?'No deadline':'기한 없음')}</span>
          {weekly&&<p>{en?goal+' total views':'총 '+goal+'회 시청'}{items.map((i,n)=>i.cap?<span key={i.id}> · {items.length>1?(n+1)+(en?'. ':'편 '):''}{en?'Daily limit '+i.cap:'하루 최대 '+i.cap+'회'}</span>:null)}</p>}
          {rows.map(r=>{
            const v=progress(r);
            return <button key={r.student} onClick={()=>openVideo(r)} data-hs={videoState(v.credited,v.goal,r.expired)}>
              <span>{r.name}</span>{weekly&&<span className="hs-track"><i style={{width:Math.min(100,100*v.credited/Math.max(1,v.goal))+'%'}}/></span>}
              <span>{v.count}/{v.goal}{en?' views':'회'}</span></button>;
          })}
        </section>;
      })}
    </>}
    {selected&&<HomeworkScheduleDrawer {...props} selected={selected} select={select} people={selectedPeople}
      long={currentVideos} en={en} failed={!!result?.failed} retry={refresh}
      onChanged={()=>{props.onChanged();refresh();}}/>}
  </section>;
}

function WeeklySummary({person,en}:{person:Person;en:boolean}){
  const entries=person.entries;
  const done=entries.filter(e=>e.state==='done').length;
  const review=entries.reduce((n,r)=>n+r.review,0);
  const retried=entries.reduce((n,r)=>n+r.retried,0);
  return <span data-hs={person.state}>
    {en?'Homework ':'숙제 '}{done}/{entries.length} {en?'done':'완료'}
    {!!review&&<span data-hs={retried===review?'done':entries.some(e=>e.expired&&e.retried<e.review)?'missing':'started'}>{en?'Review ':'오답 '}{retried}/{review}</span>}
  </span>;
}
