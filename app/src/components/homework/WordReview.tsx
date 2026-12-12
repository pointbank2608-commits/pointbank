import { useEffect, useRef, useState } from 'react';
import { speakVerified } from '../../lib/speech';
import { hwNorm } from '../../lib/homework/grade';
import { shuffleWith } from '../../lib/homework/build';
import type { HwItem, HwQuestion } from '../../lib/homework/types';
import { answerKey, type AnswerResult } from './runnerTypes';
import { useLearningActivity } from '../../lib/learningSensors/useLearningActivity';
import type { RunnerApi } from './runnerTypes';
import MaterialStudyCard from './MaterialStudyCard';
import { StarFriend } from './KidsHomework';

export type StudyMeta=Map<string,Record<string,unknown>>;
export type ReviewWord={word:string;meaning:string;sources:string[];choices?:string[];origin?:{id:string;question:number|null};speech?:HwItem};
const sentenceGames=['train','rocket','tower','bridge','splash','detective'];
export function wordActivity(item:HwItem) {
  const board=item.config.reviewPlay;
  if(board) return !sentenceGames.includes(board.game);
  const method=item.config.block?.method;
  if(method?.startsWith('material:')) return ['learn','sceneWords','say','spell','choice'].includes(method.slice(9));
  return item.content.questions.some(q=>['meaning','match','spell','letters','hint'].includes(q.style??'') || (item.kind==='game' && q.qtype!=='order'));
}

export function reviewedVocabulary(items:HwItem[],answers:Map<string,AnswerResult>,meta:StudyMeta, skipMeaning=false) {
  const words=new Map<string,ReviewWord>();
  function add(item:HwItem,question:number|null,word:string,meaning:string,source?:string,choices?:string[]) {
    const id=hwNorm(word);
    if(!id) return;
    const entry:ReviewWord=words.get(id)??{word,meaning,sources:[] as string[]};
    if(source && !entry.sources.includes(source)) entry.sources.push(source);
    if(source && !entry.origin) entry.origin={id:item.id,question};
    if(source==='say') entry.speech=item;
    if(source || !entry.meaning) entry.meaning=meaning||entry.meaning;
    if(choices?.includes(entry.meaning)) entry.choices=choices;
    else if(!entry.choices?.includes(entry.meaning)) entry.choices=undefined;
    words.set(id,entry);
  }
  for(const item of items.filter(wordActivity)) {
    const block=item.config.block, data=meta.get(item.id);
    if(block && ['material:learn','material:say','material:sceneWords'].includes(block.method??'')) {
      add(item,null,block.text,block.translation??'',block.method==='material:say' && block.autoSpeech!==false && data?.recordingCheck==='different'?'say':undefined);
    }
    const board=item.config.reviewPlay;
    const missed=Array.isArray(data?.missedRounds)?data.missedRounds:[];
    (board?.rounds??item.content.questions).forEach((q,i)=>{
      const r=answers.get(answerKey(item.id,i));
      const spelling=block?.method==='material:spell'||q.style==='spell'||q.style==='hint';
      const answer=r?.answer??'';
      const word=q.word||q.card?.word||(spelling && answer ? (q.missingLetter?q.prompt.replace('□',answer):answer):'');
      const meaning=q.card?.meaning||(q.style==='meaning'||q.style==='match'?answer:q.sub||(/[가-힣]/.test(q.prompt)?q.prompt:''));
      const wrong=board?missed.includes(i):r?.correct===false && !(skipMeaning && block?.method==='material:choice');
      add(item,board?null:i,word,meaning,wrong?(board?.game??item.config.game??(spelling?'spell':'choice')):undefined,q.choices);
    });
  }
  return [...words.values()];
}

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
    void speakVerified(word,ac.signal).then(played=>{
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

export function SubmissionCard({answers,count,words,reviewed,onRetry,onSubmit}:{answers:Map<string,AnswerResult>;count:number;words:number;reviewed:number;onRetry:()=>void;onSubmit:()=>void}) {
  const graded=[...answers.values()].filter(x=>x.correct!==null);
  const correct=graded.filter(x=>x.correct).length;
  return <section className="m-auto w-full max-w-md px-5 py-6 text-center text-deep-navy" style={{paddingBottom:'max(24px,env(safe-area-inset-bottom))'}}>
    <div className="rounded-3xl bg-[#102c55] px-4 py-6 text-white shadow-md">
      <div className="flex justify-center motion-safe:animate-pulse"><StarFriend size={86} cheer/></div>
      <h2 className="mt-2 text-3xl font-black text-amber-300">Great job!</h2>
      <p className="mt-2 text-lg font-bold">오늘도 열심히 공부했어요!</p>
      <strong className="my-5 block text-4xl">{graded.length && graded.length===answers.size?Math.round(100*correct/graded.length)+'점':'학습 활동 '+count+'개 완료'}</strong>
      <div className="space-y-1 rounded-2xl bg-white px-4 py-3 text-deep-navy">
        {words>0 && <p>오늘 학습한 단어 {words}개</p>}
        {graded.length>0 && <p>정답 {correct}개 / 채점 {graded.length}개</p>}
        {words>0 && <p>복습 완료 {reviewed}개</p>}
      </div>
    </div>
    <div className="mt-4 grid grid-cols-[1fr_2fr] gap-3 font-bold">
      <button className="min-h-14 rounded-2xl border border-sky-300 bg-white" onClick={onRetry}>다시하기</button>
      <button className="min-h-14 rounded-2xl bg-[#155cef] text-xl text-white" onClick={onSubmit}>제출하기</button>
    </div>
  </section>;
}
