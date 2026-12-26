import React,{useState} from 'react'
import {Memory,Snakes,Header,Panel,tone} from './Games'
export default function LessonGame({plan,cue,host}){
 const [sound,toggle]=useState(true)
 const [round,reset]=useState(0)
 const [confirm,ask]=useState(false)
 const memory=plan.game==='memory'
 const Game=memory?Memory:Snakes
 const source=plan.source
 const o={...plan,set:plan.name,
  bank:source.kind==='bank'?source.items.map((q,sourceIndex)=>({...q,sourceIndex})):null,
  wordsList:source.kind==='words'?source.items.map(({word,meaning},i)=>[word,meaning,i]):null}
 const restart=()=>{reset(n=>n+1);ask(false)}
 return <>
  <Header game={memory?0:1} reset={()=>ask(true)} sound={sound} toggle={()=>{
    if(sound)window.speechSynthesis?.cancel();else tone(2)
    toggle(!sound)
  }}/>
  <Game key={round} o={o} sound={sound} host={host} cue={cue} reset={restart}/>
  {confirm&&<Panel close={()=>ask(false)}><h2>처음부터 다시 할까요?</h2>
    <p>지금까지의 게임 진행이 초기화돼요.</p>
    <button className="primary" onClick={restart}>다시 시작</button>
    <button className="pill" onClick={()=>ask(false)}>계속하기</button>
  </Panel>}
 </>
}
