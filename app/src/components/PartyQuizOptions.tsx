import {lazy,Suspense,useState} from 'react'
import {normalizeContestRounds,roundTypeOf} from '../lib/liveQuiz'
import type {ContestRoundSetting,LiveQuestion} from '../lib/types'
import type {GameEditDraft} from '../lib/unifiedGameSettings'
import QuizShowRoundSettings from './QuizShowRoundSettings'

const Editor=lazy(()=>import('./GameContentEditor'))

export function validRounds(rounds?:ContestRoundSetting[]){
  return !rounds||rounds.every(r=>!r.on||((r.count===-1||Number.isInteger(r.count)&&r.count>0)&&
    (r.seconds===undefined||Number.isInteger(r.seconds)&&r.seconds>=5&&r.seconds<=120)&&
    (r.points===undefined||Number.isSafeInteger(r.points)&&r.points>=0&&r.points<=2147483647)))
}

function inferredRounds(questions:LiveQuestion[]){
  const types=Array.from(new Set(questions.map(roundTypeOf)))
  return normalizeContestRounds(types.map(type=>{
    const items=questions.filter(q=>roundTypeOf(q)===type)
    return {type,on:true,count:items.length}
  }))
}

export default function PartyQuizOptions({questions,bank,rounds,change,edit,editing,name}:{
  questions:LiveQuestion[]; bank:LiveQuestion[]; rounds?:ContestRoundSetting[]; change:(rounds:ContestRoundSetting[])=>void
  edit:(questions:LiveQuestion[])=>void; editing:(active:boolean)=>void; name:string
}){
  const [panel,pick]=useState<'rounds'|'items'>('rounds')
  const [busy,setBusy]=useState(false)
  const byId=new Map(bank.map(q=>[q.id,q]))
  const draft:GameEditDraft={kind:'word',name,cards:false,rows:bank.map(q=>({
    id:q.id,live:q,cells:[q.prompt,q.kind==='choice'?q.choices?.[q.correctIndex??0]??'':q.kind==='ox'?q.correctIndex===1?'X':'O':q.answer??'',
      ...(q.kind==='choice'?q.choices?.filter((_,i)=>i!==q.correctIndex)??[]:[])]
  }))}
  return <>
    <div className="ps-options">
      <button disabled={busy} aria-pressed={panel==='rounds'} onClick={()=>pick('rounds')}>라운드 설정</button>
      <button aria-pressed={panel==='items'} onClick={()=>pick('items')}>문제 편집</button>
    </div>
    {panel==='rounds'?<>
      <p>라운드를 바꾸면 각 라운드의 문제 수와 제한 시간을 사용해요.</p>
      <QuizShowRoundSettings compact questions={questions} value={rounds??inferredRounds(questions)} onChange={change}/>
    </>:<Suspense fallback={<p>불러오는 중…</p>}>
      <Editor type="quizshow" config={{}} value={draft} onEditing={on=>{setBusy(on);editing(on)}}
        onChange={next=>edit(next.rows.map(({id,cells,live})=>{
          const q=live??{kind:'choice' as const}
          if(live&&live===byId.get(id))return live
          if(q.kind==='choice'){
            const choices=cells.slice(1).filter(Boolean)
            const correctIndex=Math.min(live?.correctIndex??Math.floor(Math.random()*choices.length),choices.length-1)
            if(correctIndex>0)choices.splice(correctIndex,0,...choices.splice(0,1))
            return {...q,id,custom:true,prompt:cells[0],choices,correctIndex}
          }
          return {...q,id,custom:true,prompt:cells[0],...(q.kind==='ox'?{correctIndex:cells[1].toUpperCase()==='X'?1:0}:{answer:cells[1]})}
        }))}/>
    </Suspense>}
  </>
}
