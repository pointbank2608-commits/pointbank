import VocabularyProgress from '../VocabularyProgress';
import {useEffect,useRef,useState} from 'react';
import AccessibleDialog from '../../AccessibleDialog';
import {useToast} from '../../../context/ToastContext';
import {kstToday} from '../../wordMemoryProject/model';
import {closeHomework,deleteHomework,fetchHomeworkSummary,type HomeworkSummary} from '../../../lib/homework';
import {shortDay,dateOf,groups,labels,progress,summary,reviewState,type Entry,type Person} from '../../../lib/homework/teacherSchedule';
import type {ScheduleProps,Selection} from './ClassHomeworkCalendar';
import PublishedHomeworkDialog from './PublishedHomeworkDialog';
import {useBlockRows} from './BlockResults';
import {SpeechResults,speechCounts,useSpeechPlayback} from './SpeechResults';
import {recordingOriginals,type RecordingOriginal} from '../../../lib/homework/blockApi';

type Props=ScheduleProps & {en:boolean;selected:Selection;select:(s?:Selection)=>void;people:Person[];long:Entry[];failed:boolean;retry:()=>void};
type Action={id:string;kind:'edit'|'delete'|'result'|'close'|'reissue';ids?:string[]};
function windowText(r:Entry,en:boolean){
  const due=r.due_at?shortDay(dateOf(r.due_at),en)+(en?' due':' 마감'):(en?'No deadline':'기한 없음');
  return (r.long||r.daily?shortDay(r.issued,en)+' – ':'')+due;
}
function Review({row:r,en}:{row:Entry;en:boolean}){
  return <span data-hs={reviewState(r)}>{en?'Automatic review':'오답 자동 복습'} {r.retried}/{r.review} · {en?(r.review-r.retried)+' left':(r.review-r.retried)+'개 남음'}</span>;
}

export default function HomeworkScheduleDrawer(props:Props){
  const {en,selected,select,people,long,onAssign,onChanged,overview,failed,retry}=props;
  const {notify}=useToast();
  const [action,setAction]=useState<Action>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [picked,pick]=useState<Record<string,string[]>>({});
  const lock=useRef(false);
  const body=useRef<HTMLDivElement>(null);
  const {day,student}=selected;
  const active=people.findIndex(p=>p.id===student);
  const person=people[active];
  const assignments=new Map<string,Entry[]>();
  for(const r of [...people.flatMap(p=>p.entries),...long]){
    const rows=assignments.get(r.id)??[];
    if(!rows.some(old=>old.student===r.student))rows.push(r);
    assignments.set(r.id,rows);
  }
  const current=action&&assignments.get(action.id)?.[0];
  const title=student?(en?'Student homework':'학생별 숙제 현황'):new Date(day+'T00:00Z').toLocaleDateString(en?'en-US':'ko-KR',{timeZone:'UTC',month:'long',day:'numeric',weekday:'short'});
  const back=()=>{setAction(undefined);setError('');};
  const close=()=>{if(!lock.current)select();};
  const jump=(n:number)=>select({...selected,student:people[(active+n+people.length)%people.length].id});
  useEffect(()=>{
    const old=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return ()=>{document.body.style.overflow=old;};
  },[]);
  useEffect(()=>{
    if(action?.kind==='delete'||action?.kind==='close'){
      body.current?.querySelector('.hs-confirm')?.scrollIntoView({block:'nearest'});
    }else body.current?.scrollTo(0,0);
  },[student,action?.id,action?.kind]);
  async function change(id:string,remove:boolean){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try{
      if(remove)await deleteHomework(id);else await closeHomework(id,true);
      back();onChanged();
    }catch{setError(en?'Unable to save. Try again.':'처리하지 못했어요. 다시 시도해 주세요.');}
    finally{lock.current=false;setBusy(false);}
  }
  if(action&&(action.kind==='edit'||action.kind==='reissue'))return <PublishedHomeworkDialog
    guardEdits id={action.id} initialMode={action.kind} selectedMissing={action.ids} onClose={back}
    onSaved={(_id,code)=>{
      back();onChanged();
      if(code)notify((en?'Reissued · ':'재발행했어요 · 숙제 번호 ')+code);
    }}/>;
  const showResult=(r:Entry)=>setAction({id:r.id,kind:'result'});
  function card(rows:Entry[]){
    const h=rows[0];
    const chosen=(picked[h.id]??[]).filter(id=>rows.some(r=>r.student===id&&r.state==='missing'&&r.eligible&&!r.submitted));
    const roster=overview?.find(row=>row.id===h.id);
    const label=h.long?(en?'Long-term video':'장기 영상'):h.reissued?(en?'Reissued':'재발행'):h.daily?(en?'Daily':'매일 반복'):h.repeated?(en?'Repeated practice':'반복 연습'):(en?'Homework':'일반 숙제');
    const recurring=h.daily||h.repeated;
    return <article className="hs-card" key={h.id}>
      <small data-kind={h.long?'video':h.reissued?'copy':''}>{label}</small>
      <h3>{h.title}</h3>
      {h.source&&<p>{en?'Original':'원본 숙제'} · {h.source} · {shortDay(h.issued,en)}</p>}
      <p>{windowText(h,en)} · {rows.filter(r=>r.state==='done').length}/{rows.length}{en?' done':'명 완료'}</p>
      <div className="hs-roster">{rows.map(r=><div key={r.student}>
        {r.state==='missing'&&r.eligible&&r.closed_at&&!r.submitted&&<input type="checkbox" aria-label={(en?'Reissue to ':'다시 내기 ')+r.name}
          checked={chosen.includes(r.student)} onChange={e=>pick({...picked,[h.id]:e.target.checked?[...chosen,r.student]:chosen.filter(id=>id!==r.student)})}/>}
        <button data-hs={r.state} onClick={()=>select({day,student:r.student,video:r.long?r.id:undefined})}>
          {r.name} {summary(r,en)} {!!r.review&&<Review row={r} en={en}/>}
        </button></div>)}</div>
      {recurring&&<p>{en?'Changes and deletion apply to the entire assignment.':'수정·삭제는 이 숙제 전체 회차에 적용돼요.'}</p>}
      {h.reissued&&<p>{en?'Only this reissue is affected.':'이 재발행 건에만 적용돼요.'}</p>}
      {action?.id===h.id?<div role="alert" className="hs-confirm">
        {action.kind==='delete'?<>
          <b>{en?'Delete this homework?':'이 숙제를 삭제하시겠습니까?'}</b>
          <p>{h.title} · {en?'Recipients ':'대상 '}{roster?.target_count??rows.length} · {en?'Started ':'학습 시작 '}{roster?roster.done+roster.doing:rows.filter(r=>r.opened).length}</p>
          <p>{en?'Work and submissions will be removed. Earned stamps remain.':'풀이 기록과 제출 결과가 삭제돼요. 이미 찍힌 도장은 남아요.'}</p>
        </>:<p>{en?'Close now? Submissions stop, missing stamps and enabled notifications will be sent.':'지금 마감하면 더 이상 제출할 수 없고 미완료 도장과 설정된 알림이 발송돼요.'}</p>}
        {error&&<p>{error}</p>}
        <button disabled={busy} onClick={back}>{en?'Cancel':'취소'}</button>
        <button disabled={busy} data-hs="missing" onClick={()=>void change(h.id,action.kind==='delete')}>{action.kind==='delete'?(en?'Delete':'삭제'):(en?'Close homework':'마감하기')}</button>
      </div>:<>
        <div className="hs-actions">
          <button onClick={()=>showResult(h)}>{en?'Results':'결과 확인'}</button>
          <button onClick={()=>setAction({id:h.id,kind:'edit'})}>{en?'Edit':'수정'}</button>
          <button onClick={()=>setAction({id:h.id,kind:'delete'})}>{en?'Delete':'삭제'}</button>
        </div>
        {!!chosen.length&&<button className="hs-link" onClick={()=>setAction({id:h.id,kind:'reissue',ids:chosen})}>{en?'Reissue to selected students':'선택한 학생에게 다시 내기'} ({chosen.length})</button>}
        {!h.closed_at&&<button className="hs-link" onClick={()=>setAction({id:h.id,kind:'close'})}>{en?'Close homework':'마감하기'}</button>}
      </>}
    </article>;
  }
  const result=action?.kind==='result'&&current;
  return <AccessibleDialog label={title} backdropDismiss onClose={close} className={'hs-drawer'+(result?' hs-wide':'')}>
    <div className="hs-sheet" ref={body} inert={busy}>
      <header><h2>{result?<button onClick={back}>‹ {en?'Back':'뒤로 가기'}</button>:title}</h2>
        <button aria-label={en?'Close':'닫기'} disabled={busy} onClick={close}>×</button></header>
      {failed?<p role="alert">{en?'Unable to refresh.':'새로고침에 실패했어요.'} <button onClick={retry}>{en?'Retry':'다시 시도'}</button></p>:
        result?<><h3>{result.title}</h3>{props.results(overview?.find(o=>o.id===result.id)??result,()=>{select();onChanged();})}</>:
        student?person?<><div className="hs-person">
          <button disabled={people.length<2} aria-label={en?'Previous student':'이전 학생'} onClick={()=>jump(-1)}>‹</button>
          <h3>{person.name}</h3>
          <button disabled={people.length<2} aria-label={en?'Next student':'다음 학생'} onClick={()=>jump(1)}>›</button>
        </div><p className="text-center">{props.className} · {shortDay(day,en)}</p>
        {person.entries.map(r=><StudentCard key={r.id+r.student} row={r} en={en} showResult={()=>showResult(r)}/>)}</>:<p>{en?'Assignment changed.':'배정 정보가 변경됐어요.'}</p>:
        <><div className="hs-count"><h3>{en?'Homework ':'숙제 '}{assignments.size}{en?'':'건'}</h3>
          <button className="hw-forward" onClick={()=>onAssign(day)}>＋ {en?'Assign':'숙제 내기'}</button></div>
          {!assignments.size&&<p>{en?'No homework on this date.':'이 날짜에 등록된 숙제가 없습니다.'}</p>}
          {Array.from(assignments.values()).sort(([a],[b])=>Number(a.long)-Number(b.long)).map(card)}</>}
    </div>
  </AccessibleDialog>;
}

function FixedWordProgress({row,en}:{row:Entry;en:boolean}){
  const [progress,setProgress]=useState<HomeworkSummary['students'][number]>();
  const [error,setError]=useState(false);
  useEffect(()=>{
    let live=true;
    fetchHomeworkSummary(row.id).then(data=>{
      if(live)setProgress(data.students.find(s=>s.student_id===row.student));
    }).catch(()=>{if(live)setError(true);});
    return ()=>{live=false;};
  },[row.id,row.student]);
  if(error)return <p role="alert">{en?'Could not load word progress.':'단어 진도를 불러오지 못했어요.'}</p>;
  return progress?.vocabulary?<VocabularyProgress progress={progress.vocabulary} ended={progress.vocabularyEnded} en={en}/>:null;
}

function StudentCard({row:r,en,showResult}:{row:Entry;en:boolean;showResult:()=>void}){
  const activities=groups(r.items);
  const focus=activities.filter(g=>!g.completed&&g.latest).sort((a,b)=>b.latest-a.latest)[0];
  const {videos}=progress(r);
  const measurable=focus&&(focus.i.goal||focus.i.questions||focus.rows.length>1);
  const submitted=r.submitted&&(!r.daily||dateOf(r.submitted)===r.day)?r.submitted:null;
  const time=submitted||r.last;
  const lab=labels(en);
  return <article className="hs-card">
    <div className="hs-count"><h3>{r.title}</h3><strong data-hs={r.state}>{lab[r.state]}</strong></div>
    {r.source&&<p>{en?'Original':'원본 숙제'} · {r.source} · {shortDay(r.issued,en)}</p>}
    <p>{windowText(r,en)}</p>
    {r.day===kstToday()&&r.issueDays?.review!==undefined&&<FixedWordProgress row={r} en={en}/>}
    {submitted&&!!r.total&&r.score!=null&&<p>{en?'Regular accuracy':'일반 학습 정답률'}　{Math.round(100*r.score/r.total)}%</p>}
    {time&&<p>{submitted?(en?'Submitted':'제출'):(en?'Last study':'마지막 학습')} {new Date(time).toLocaleString(en?'en-US':'ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'})}</p>}
    {!activities.length&&<p>{en?'No saved activity details for this day.':'이 날짜에 저장된 활동 상세가 없어요.'}</p>}
    {focus&&<div className="hs-focus"><strong>{focus.i.title}</strong>　{measurable&&<>{focus.count}/{focus.goal}{focus.i.goal?(en?' views':'회'):(en?' items':'개')}
      <progress value={focus.count} max={focus.goal}/> {Math.round(100*focus.count/focus.goal)}%</>}</div>}
    {activities.map(({i,goal,count,latest,completed,rows})=>{
      const state=completed?'done':r.expired?'missing':latest?'started':'pending';
      const graded=completed&&!rows.some(x=>(x.review??0)>(x.retried??0))&&rows.every(x=>x.questions&&x.answered===x.questions);
      return <div key={i.id} className="hs-activity"><span>{i.title}{i.material&&<small> · {i.material}</small>}</span>
        <strong data-hs={state}>{graded?Math.round(100*rows.reduce((s,x)=>s+x.correct,0)/goal)+(en?'%':'점'):
          i.goal||!completed&&!!latest&&(i.questions||rows.length>1)?count+'/'+goal+(i.goal?(en?' views':'회'):(en?' items':'개')):lab[state]}</strong></div>;
    })}
    {!!r.review&&<Review row={r} en={en}/>}
    {videos.map((i,index)=>{
      const dates=i.views??[];
      return <section key={i.id} className="hs-video">
        <strong>{index+1}. {i.material||i.title}</strong>
        <p>{en?'Total views':'총 시청 횟수'} {dates.length}/{i.goal} · {en?'Today':'오늘'} {dates.filter(d=>d===kstToday()).length}
        {!!i.cap&&<> · {en?'Daily limit':'하루 최대'} {i.cap}{en?'':'회'}</>}</p>
        {Array.from(new Set(dates)).reverse().map(d=><div key={d}>{shortDay(d,en)}　{dates.filter(v=>v===d).length}{en?' views':'회'}</div>)}
      </section>;
    })}
    {!!r.last&&r.current&&r.items.some(i=>!i.goal)&&<SavedDetails row={r} en={en}/>}
    {r.followups.map((f,i)=><p key={i}>{en?'Reissued':'재발행'} · {f.issued} {f.title} {f.done&&f.done+' '+lab.done}</p>)}
    <button className="hs-link" onClick={showResult}>{en?'Assignment results':'결과 확인'}</button>
  </article>;
}

function SavedDetails({row,en}:{row:Entry;en:boolean}){
  const {rows,error,load}=useBlockRows(row.id);
  const playback=useSpeechPlayback();
  const records=rows.filter(x=>x.student_id===row.student&&row.items.some(i=>i.id===x.item_id));
  const clips=records.filter(x=>x.requires_recording||x.meta.recording||x.meta.speechSkipped);
  const [originals,setOriginals]=useState<Record<string,RecordingOriginal>>({});
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!clips.length)return;
    let active=true;
    void recordingOriginals(row.id).then(data=>{if(active)setOriginals(data);},()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[row.id,clips.length]);
  return <>{error&&<p role="alert">{error}</p>}
    {records.flatMap(x=>(x.mistakes??[]).map((m,i)=><p key={x.item_id+i}>
      {m.prompt} · {m.response} → {m.answer} {m.review?.correct!=null&&(m.review.correct?(en?'Correct':'복습 정답'):(en?'Incorrect':'복습 오답'))}</p>))}
    {clips.some(x=>x.finished&&x.meta.recording)&&<p>{en?'Speaking accuracy':'말하기 정답률'}　{speechCounts(clips).rate}</p>}
    {playback.player}
    {playback.error&&<p role="alert">{playback.error}</p>}
    {!!clips.length&&<SpeechResults name={row.name} originals={originals} originalsFailed={failed} playback={playback} rows={clips} reload={load}/>}
  </>;
}
