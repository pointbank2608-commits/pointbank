import {useEffect,useRef} from 'react';
import {useTranslation} from 'react-i18next';
import type {HomeworkActivityGroup} from '../../lib/homework/activityGroups';
import './homework-milestones.css';

function Book({review=false}:{review?:boolean}) {
  return <div className="hw-book" aria-hidden="true">
    <img fetchPriority="high" src={review?'/homework-art/book-review.png':'/homework-art/book-done.png'} alt=""/>
    <span>✦</span><span>✦</span>
  </div>;
}

export function ReviewIntro({count,onDone}:{count:number;onDone:()=>void}) {
  const en=useTranslation().i18n.language.startsWith('en');
  const done=useRef(onDone);
  done.current=onDone;
  useEffect(()=>{
    const timer=setTimeout(()=>done.current(),2500);
    return ()=>clearTimeout(timer);
  },[]);
  return <section className="hw-milestone" role="status">
    <Book review/>
    <strong>Let's review!</strong>
    <h2>{en?'Let’s learn the missed words again!':'틀린 단어를 다시 배워 봐요!'}</h2>
    <p>{en?'Today we’ll review ':'오늘 복습할 단어는 '}<b>{count}{en?count===1?' word':' words':'개'}</b>{en?'.':'예요.'}</p>
    <div className="hw-intro-progress"/>
  </section>;
}

type Actions={onSubmit:()=>void;onRetry:()=>void};
function Buttons({onSubmit,onRetry,back=false}:Actions & {back?:boolean}) {
  const en=useTranslation().i18n.language.startsWith('en');
  return <div className="hw-final-actions">
    <button type="button" onClick={onRetry}><span className="material-symbols-outlined" aria-hidden="true">{back?'arrow_back':'refresh'}</span>{back?(en?'Back':'돌아가기'):(en?'Try again':'다시하기')}</button>
    <button type="button" onClick={onSubmit}><span className="material-symbols-outlined" aria-hidden="true">send</span>{en?'Submit':'제출하기'}</button>
  </div>;
}

export function SubmissionCard(props:Actions) {
  const en=useTranslation().i18n.language.startsWith('en');
  return <section className="hw-milestone">
    <Book/>
    <strong>Great job!</strong>
    <h2>{en?'You finished today’s homework!':'오늘 숙제를 다 했어요!'}</h2>
    <Buttons {...props}/>
  </section>;
}

export function PracticePicker({groups,onPick,...actions}:Actions & {groups:HomeworkActivityGroup[];onPick:(index:number)=>void}) {
  const en=useTranslation().i18n.language.startsWith('en');
  return <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-2 p-3 text-deep-navy">
    <h2 className="my-3 text-center text-xl font-bold">{en?'Choose an activity to practice!':'다시 연습할 활동을 골라요!'}</h2>
    {groups.map((g,i)=><button type="button" className="flex min-h-14 items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-white p-3 text-left font-bold" key={g.key} onClick={()=>onPick(i)}>
      <span className="[overflow-wrap:anywhere]">{g.title}<small className="block text-slate-500">{g.materialName}</small></span>
      <span className="shrink-0 text-emerald-700">✓ {en?'Complete':'완료'}</span>
    </button>)}
    <div className="sticky bottom-0 bg-white py-2"><Buttons back {...actions}/></div>
  </section>;
}
