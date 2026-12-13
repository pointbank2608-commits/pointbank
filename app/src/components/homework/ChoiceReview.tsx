import {useEffect,useRef,useState} from 'react';
import {useTranslation} from 'react-i18next';
import type {Plan} from './choicePlan';
import type {HwServerItemAttempt} from '../../lib/homework/types';
import {useLearningActivity} from '../../lib/learningSensors/useLearningActivity';
import {StudioShell, StudioTopBar} from '../studio/StudioKit';
import {type AnswerResult,type RunnerApi} from './runnerTypes';
import type {StudyMeta} from './WordReview';
import {ReviewIntro} from './HomeworkMilestones';
import WordListeningCard from './WordListeningCard';
import QuestionCard from './QuestionCard';

export default function ChoiceReview({plan,api,meta,onDone}:{plan:Plan;api:RunnerApi;meta:StudyMeta;onDone:()=>void}) {
  const en=useTranslation().i18n.language.startsWith('en');
  const [step,move]=useState(()=>plan.study.some(m=>m.started)?'study':'intro');
  const [feedback,show]=useState<AnswerResult|null>(null);
  const [cycle,refresh]=useState(0);
  const [failed,setFailed]=useState(false);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const since=useRef(performance.now());
  const studyIndex=plan.study.findIndex(m=>!m.studied);
  const studying=studyIndex>=0;
  const index=studying?studyIndex:plan.retry.findIndex(m=>!m.done);
  const current=studying?plan.study[index]:plan.retry[index];
  const sensor=useLearningActivity(api.sensor && current?{...api.sensor,resource:current.item.id,runId:api.sensor.runs?.[current.item.id]}:undefined,current?0:null,index<0?null:current.index);
  const end=useRef(onDone);
  end.current=onDone;
  useEffect(()=>{
    if(!feedback)return;
    const id=setTimeout(()=>{
      current.done=true;
      since.current=performance.now();
      if(plan.retry.every(m=>m.done))end.current();
      else show(null);
    },feedback.correct?950:1800);
    return ()=>clearTimeout(id);
  },[feedback,current,plan]);
  if(!current)return null;
  const {item,index:qi,key,revision}=current;
  const block=item.config.block!;
  const q=item.content.questions[qi];
  async function store(event:'intro'|'study'|'retry',response='') {
    if(lock.current)return;
    lock.current=true;
    setBusy(true);
    setFailed(false);
    try {
      const ms=performance.now()-since.current;
      const grade=api.review?await api.review(item.id,qi,event,response,ms,revision)
        :event==='retry'?await api.submit(item.id,qi,response,ms):null;
      const data=meta.get(item.id) as HwServerItemAttempt['meta']??{};
      data.choiceReview={...data.choiceReview,[qi]:{studied:event!=='intro',...(event==='retry'?{correct:grade!.correct!}:{})}};
      meta.set(item.id,data);
      if(event==='retry')show(grade);
      else {
        current.studied=event==='study';
        since.current=performance.now();
        move('study');
        refresh(value=>value+1);
      }
    } catch(e) {
      if(event==='study') throw e;
      refresh(value=>value+1);
      setFailed(true);
    } finally {lock.current=false;setBusy(false);}
  }
  if(step==='intro')return failed?<button className="min-h-12" onClick={()=>void store('intro')}>{en?'Retry saving':'저장 다시 시도'}</button>
    :<ReviewIntro count={plan.study.length} onDone={()=>void store('intro')}/>;
  const count=plan.study.length;
  const order=plan.retry[index].order;
  return <StudioShell className="bg-white! [&_[data-studio-top-bar]]:bg-sky-50!">
    <StudioTopBar title={studying?(en?'Learn missed words':'단어 다시 익히기'):(en?"Let's try again!":'다시 도전!')}
      progressText={(index+1)+' / '+count} progress={(index+1)/count} right={busy?<span>{en?'Saving…':'저장 중…'}</span>:null}/>
    {failed&&<div role="alert">{en?'Please choose again.':'연결을 확인하고 다시 골라 주세요.'}</div>}
    {studying?<WordListeningCard key={'study'+key} block={{...block,text:q.word||q.prompt,translation:current.meaning,imageUrl:block.reviewImages?.[qi]||q.imageUrl||''}}
      onSensor={sensor} onDone={()=>store('study')}/>:
      <QuestionCard homework studio key={'retry'+key+cycle} q={{...q,choices:order.map(i=>q.choices![i])}} onSensor={sensor} disabled={busy||!!feedback}
        onAnswer={r=>{sensor('submitted');void store('retry',String(order[Number(r)]));}} result={feedback} nextBusy={busy}/>}
  </StudioShell>;
}
