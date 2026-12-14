import { useEffect, useRef, useState } from 'react';
import { playLessonAudio } from './listeningAudio';
import { hwNorm } from '../../lib/homework/grade';
import { shuffleWith } from '../../lib/homework/build';
import type { HwItem, HwQuestion } from '../../lib/homework/types';
import { answerKey, type AnswerResult } from './runnerTypes';
import { useLearningActivity } from '../../lib/learningSensors/useLearningActivity';
import type { RunnerApi } from './runnerTypes';
import MaterialStudyCard from './MaterialStudyCard';

import type { ReviewWord } from './submissionReview';
export { reviewedVocabulary, wordActivity, type StudyMeta, type ReviewWord } from './submissionReview';

// Re-use only answers already disclosed to this student, without touching the first attempt.
export function practiceItems(items:HwItem[],answers:Map<string,AnswerResult>) {
  return items.map(item=>({...item,content:{...item.content,questions:item.content.questions.map((q,i):HwQuestion=>{
    const answer=answers.get(answerKey(item.id,i))?.answer;
    if(!answer) return q;
    if(q.style==='match' && q.choices) return {...q,correct:q.choices.indexOf(answer)};
    if(q.qtype==='choice' && q.choices) {
      const choices=shuffleWith(q.choices,Math.random);
      if(choices.length>1 && choices.every((c,i)=>c===q.choices![i])) choices.push(choices.shift()!);
      return {...q,choices,correct:choices.indexOf(answer)};
    }
    return {...q,correct:q.qtype==='order'?answer.split(q.joiner??' '):answer};
  })}}));
}

export function WordReview({words,onDone,onResult,api}:{api:RunnerApi;words:ReviewWord[];onDone:()=>void;onResult:(index:number,right:boolean|null)=>void}) {
  const [index,move]=useState(-1);
  const end=useRef(onDone);
  end.current=onDone;
  useEffect(()=>{
    if(index<0) {
      const timer=window.setTimeout(()=>words.length?move(0):end.current(),words.length?1100:0);
      return ()=>clearTimeout(timer);
    }
    if(index===words.length) end.current();
  },[index,words.length]);
  return <section className="m-auto w-full max-w-lg space-y-5 px-5 py-8 text-center text-deep-navy">
    {index<0 && words.length>0 && <div role="status"><h2 className="text-2xl font-bold">조금만 더 연습해 볼까요?</h2>
      <p className="mt-3 text-lg">복습할 단어가 {words.length}개 있어요.</p></div>}
    {words[index] && <><p className="font-bold">단어 복습 · {index+1} / {words.length}</p>
      <RetryWord api={api} key={index} entry={words[index]} next={right=>{onResult(index,right);move(index+1);}}/></>}
  </section>;
}

function RetryWord({entry,next,api}:{entry:ReviewWord;next:(right:boolean|null)=>void;api:RunnerApi}) {
  const origin=entry.origin;
  const sensor=useLearningActivity(api.sensor && origin ? {...api.sensor,resource:origin.id,runId:api.sensor.runs?.[origin.id]}:undefined,0,origin?.question??null);
  const [useWriting,setWriting]=useState(false);
  const {word,meaning,sources}=entry;
  const [stage,setStage]=useState<'listen'|'ask'|'right'|'wrong'>('listen');
  const [choices]=useState(()=>{
    if(sources.includes('spell')||!entry.choices?.includes(meaning)) return [];
    const options=shuffleWith(entry.choices,Math.random);
    if(options.every((v,i)=>v===entry.choices![i])) options.push(options.shift()!);
    return options;
  });
  const [input,setInput]=useState('');
  const callback=useRef(next);
  callback.current=next;
  useEffect(()=>{
    if(stage==='ask') return;
    if(stage!=='listen') sensor('submitted');
    sensor('revealed');
    sensor('audio');
    const ac=new AbortController();
    let timer=0;
    void playLessonAudio(word,undefined,ac.signal).catch(()=>false).then(played=>{
      if(ac.signal.aborted) return;
      timer=window.setTimeout(()=>stage==='listen'?setStage('ask'):callback.current(stage==='right'),played?700:1800);
    });
    return ()=>{clearTimeout(timer);ac.abort();};
  },[stage,word]);
  if(stage!=='ask') return <div role="status" className="rounded-3xl bg-sky-50 p-6">
    {stage!=='listen' && <p className="font-bold">{stage==='right'?'Good!':'다시 기억해 봐요'}</p>}
    <strong className="block break-words text-4xl">{word}</strong><p className="mt-4 text-xl">{meaning}</p></div>;
  if(choices.length) return <><strong className="text-3xl">{word}</strong>
    <div className="grid gap-2">{choices.map(c=><button key={c} className="min-h-14 rounded-xl border border-blue-300 text-lg font-bold" onClick={()=>setStage(c===meaning?'right':'wrong')}>{c}</button>)}</div></>;
  if(entry.speech && !useWriting && !sources.includes('spell')) return <>
    <MaterialStudyCard item={entry.speech} api={api} preview onSensor={sensor} onDone={async meta=>{
      next(meta.recordingCheck==='matched'?true:meta.recordingCheck==='different'?false:null);
    }}/>
    <button className="min-h-11 text-blue-700" onClick={()=>setWriting(true)}>글자로 연습하기</button>
  </>;
  return <form className="grid gap-4" onSubmit={e=>{e.preventDefault();if(input.trim())setStage(hwNorm(input)===hwNorm(word)?'right':'wrong');}}>
    <label className="text-xl font-bold">{meaning||'방금 들은 단어'}<input autoCapitalize="none" autoComplete="off" spellCheck={false}
      className="mt-4 w-full rounded-xl border border-sky-300 p-3 text-center" placeholder="영어로 써 보세요" value={input} onChange={e=>setInput(e.target.value)}/></label>
    <button className="min-h-12 rounded-xl bg-blue-600 font-bold text-white" disabled={!input.trim()}>확인</button>
  </form>;
}
