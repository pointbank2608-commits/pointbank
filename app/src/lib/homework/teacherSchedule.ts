import { matchesIssueDay, type IssueDays } from './issueSchedule';
import {addDays,kstToday} from '../../components/wordMemoryProject/model';
import type {HomeworkFollowup} from '../studentPortal';

export type State='pending'|'started'|'done'|'missing';
export const labels=(en:boolean)=>en
  ? {pending:'Not started',started:'In progress',done:'Done',missing:'Missing'}
  : {pending:'아직 시작하지 않음',started:'하는 중',done:'완료',missing:'안 함'};
export type Item={
  id:string;title:string;group?:string;method?:string;material?:string;
  questions?:number;answered?:number;correct:number;finished?:string;last?:string;
  goal?:number;cap?:number;views?:string[];review?:number;retried?:number;
};
export type Target={
  id:string;title:string;code:string;due_at:string|null;closed_at:string|null;
  issueDays?:IssueDays;issued:string;start:string;end:string|null;daily:boolean;fixedDaily?:boolean;long:boolean;reissued:boolean;repeated:boolean;source:string|null;
  student:string;name:string;eligible:boolean;opened:boolean;score?:number;total?:number;submitted:string|null;practice:string|null;
  completedDay:string|null;followups:HomeworkFollowup[];items:Item[];
  history:Record<string,{done:boolean;activities:Item[]|null}>|null;
};
export type Entry=Target & {day:string;state:State;current:boolean;expired:boolean;last?:string;review:number;retried:number};
export type Person={id:string;name:string;entries:Entry[];state:State};
export function shortDay(day:string,en:boolean){
  return new Date(day+'T00:00Z').toLocaleDateString(en?'en-US':'ko-KR',{timeZone:'UTC',month:'short',day:'numeric'});
}
export const dateOf=(time:string)=>kstToday(new Date(time));
export const weekIndex=(day:string)=>new Date(day+'T00:00Z').getUTCDay();
export function range(day:string,weekly:boolean){
  const base=weekly?day:day.slice(0,7)+'-01';
  const first=addDays(base,-((weekIndex(base)+(weekly?6:0))%7));
  const count=weekly?7:7*Math.ceil((weekIndex(base)+new Date(Date.UTC(+base.slice(0,4),+base.slice(5,7),0)).getUTCDate())/7);
  return Array.from({length:count},(_,i)=>addDays(first,i));
}
export function shiftMonth(day:string,delta:number){
  return new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7)-1+delta,1)).toISOString().slice(0,10);
}
export const dueDay=(r:Target)=>r.due_at?dateOf(r.due_at):r.start;
export function combine(states:State[]):State{
  if(states.includes('missing'))return 'missing';
  if(states.length && states.every(s=>s==='done'))return 'done';
  return states.some(s=>s!=='pending')?'started':'pending';
}
export const videoState=(count:number,goal:number,expired:boolean):State=>
  count>=goal?'done':expired?'missing':count?'started':'pending';
export const reviewState=(r:Entry):State=>r.retried>=r.review?'done':r.expired?'missing':'started';
export const sum=(items:Item[],fn:(i:Item)=>number|undefined)=>items.reduce((v,i)=>v+(fn(i)??0),0);
export function progress(r:Target){
  const videos=r.items.filter(i=>i.goal);
  const credited=sum(videos,i=>Math.min(i.views?.length??0,i.goal!));
  return {videos,credited,count:sum(videos,i=>i.views?.length),goal:sum(videos,i=>i.goal)};
}
export function entry(r:Target,day:string,now:number):Entry{
  const current=!r.daily||r.practice===day;
  const prior=r.history?.[day];
  // Only a fixed daily set can be reconstructed for an unopened date.
  // Never borrow another day's answers, progress or watch timestamps.
  const items=current?r.items:prior?.activities??(r.fixedDaily?r.items.map(({id,title,group,method,material,questions,goal,cap}):Item=>
    ({id,title,group,method,material,questions,goal,cap,correct:0})):[]);
  const last=items.map(i=>i.last).filter((s):s is string=>!!s).sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
  const review=sum(items,i=>i.review),retried=sum(items,i=>i.retried);
  const expired=!!r.closed_at || (!!r.due_at && Date.parse(r.due_at)<now) || (r.daily && day<kstToday(new Date(now)));
  const finished=r.daily?prior?.done||r.completedDay===day||!!r.submitted&&dateOf(r.submitted)===day:!!r.submitted;
  const started=!!last||items.some(i=>i.finished||i.answered||i.views?.length);
  return {...r,items,day,current,expired,last,review,retried,state:finished?'done':expired?'missing':started?'started':'pending'};
}
export function schedule(rows:Target[],days:string[],now:number){
  const byDay=new Map<string,Map<string,Person>>();
  const ongoing=new Map<string,Entry[]>();
  const today=kstToday(new Date(now));
  for(const day of days)byDay.set(day,new Map());
  for(const r of rows){
    const final=r.submitted?dateOf(r.submitted):null;
    const due=dueDay(r);
    if(r.long&&r.start<=days[days.length-1]&&(!r.end||r.end>=days[0])){
      if(!ongoing.has(r.id))ongoing.set(r.id,[]);
      ongoing.get(r.id)!.push(entry(r,due,now));
    }
    const dates=r.daily?days.filter(d=>matchesIssueDay(r.issueDays,d) && d>=r.start && d<=today && (!r.end||d<=r.end)&&(!final||d<=final)):[r.reissued&&!r.long?r.start:due];
    for(const day of dates){
      const map=byDay.get(day);
      if(!map)continue;
      const entries=[...(map.get(r.student)?.entries??[]),entry(r,day,now)];
      map.set(r.student,{id:r.student,name:r.name,entries,state:combine(entries.map(e=>e.state))});
    }
  }
  return {byDay,ongoing};
}

export function groups(items:Item[]){
  const map=new Map<string,Item[]>();
  for(const i of items){
    const key=i.goal?i.id:i.group||i.id;
    if(!map.has(key))map.set(key,[]);
    map.get(key)!.push(i);
  }
  return Array.from(map.values(),rows=>{
    const i=rows[0];
    const goal=i.goal??sum(rows,x=>x.questions||1);
    const count=i.goal?i.views?.length??0:sum(rows,x=>x.finished?x.questions||1:x.answered);
    const completed=i.goal?count>=goal:rows.every(x=>x.finished);
    const latest=Math.max(...rows.map(x=>x.last?Date.parse(x.last):0));
    return {i,rows,goal,count,completed,latest};
  });
}
export function summary(r:Entry,en:boolean){
  const label=labels(en);
  const rows=groups(r.items);
  let text=label[r.state];
  if(r.long){
    const {count,goal}=progress(r);
    text=(en?'Video ':'영상 ')+count+'/'+goal+(en?' views':'회');
  }else if(r.review&&rows.length&&rows.every(g=>g.completed))text=en?'Regular done':'일반 완료';
  else if(r.state==='started'||r.state==='pending'){
    if(rows.length>1)text=(en?'Activities ':'활동 ')+rows.filter(a=>a.completed).length+'/'+rows.length;
    else if(rows.length){
      const {i,goal,count}=rows[0];
      const kind=i.goal?(en?'Video':'영상'):i.group?.startsWith('["sentence",')?(en?'Sentences':'문장'):
        i.group?.match(/^\["(word|frequent)",/)?(en?'Words':'단어'):i.title;
      text=i.questions||i.goal||rows[0].rows.length>1?kind+' '+count+'/'+goal:kind+' · '+(r.state==='pending'?(en?'Assigned':'배정'):text);
    }else if(r.state==='pending')text=en?'Assigned':'배정';
  }
  return text;
}
