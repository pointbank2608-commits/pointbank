import {createRoot} from 'react-dom/client'
import {useState,useEffect} from 'react'
import {FocusEditor,FocusPicker} from '../src/components/grammar/focus/FocusPicker'
import {FocusBoard} from '../src/components/grammar/focus/FocusBoard'
import {makeSlide,type FocusPlan} from '../src/components/grammar/focus/catalog'
import type {GrammarSlide} from '../src/lib/types'

const storage='classbank.demo.focus.v1'
function load():GrammarSlide[]{
  try{return JSON.parse(localStorage.getItem(storage)??'[]')}catch{return []}
}
function Studio(){
 const [list,update]=useState(load)
 const [id,pick]=useState('')
 const [search,find]=useState('')
 const [playing,play]=useState(false)
 const [saved,remember]=useState(true)
 const pos=list.findIndex(s=>s.id===id), current=list[pos]
 useEffect(()=>{try{localStorage.setItem(storage,JSON.stringify(list))}catch{remember(false)}},[list])
 function add(plans:FocusPlan[]){
   const newItems=plans.map(p=>makeSlide(p,crypto.randomUUID()))
   update([...list,...newItems]);pick(newItems[0].id);find('');window.scrollTo(0,0)
 }
 function move(i:number,d:number){
   const copy=list.slice();copy.splice(i+d,0,...copy.splice(i,1));update(copy)
 }
 function start(){if(current)play(true)}
 useEffect(()=>{
   function key(e:KeyboardEvent){
     if(!playing)return
     if(e.key==='Escape')play(false)
   }
   document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)
 },[playing])
 if(playing&&current)return <div id="show"><div className="demo-row"><b>{current.focus!.title}</b><div className="demo-row">
 <button className="demo-btn start" onClick={()=>play(false)}>미리보기 닫기</button></div></div>
 <FocusBoard key={current.id} plan={current.focus!} teach/></div>
 return <div id="studio">
 <header><strong>클래스뱅크　/　수업 만들기</strong><small>문법 체험판　·　{saved?'이 브라우저에만 저장':'현재 화면에서만 유지'}</small></header>
 <div className="demo-grid"><section>
 {current?<><div className="demo-row" style={{marginBottom:18}}><button className="demo-btn" onClick={()=>pick('')}>‹ 문법 더 담기</button><button className="demo-btn start" onClick={start}>이 블록 크게 보기</button></div>
 <FocusEditor plan={current.focus!} key={current.id} onSave={focus=>update(list.map(s=>s===current?{...s,focus}:s))}/></>:
 <><h1>골라 담는 문법</h1><input type="search" aria-label="문법 찾기" placeholder="문법 찾기　예) can 부탁, 비교급 종합, 명사적 용법" value={search} onChange={e=>find(e.target.value)}/>
 <FocusPicker query={search} onClear={()=>find('')} onAdd={add}/></>}
 </section>
 <div className="demo-list"><h2>오늘의 수업　{list.length}</h2>
 {!list.length&&<p>문법을 체크하고 ‘수업에 담기’를 누르세요. 담은 뒤에는 발표할 내용과 순서를 고를 수 있어요.</p>}
 {list.map((s,i)=><div key={s.id} className={'demo-block'+(current===s?' selected':'')}>
 <button className="demo-name" onClick={()=>pick(s.id)}>{i+1}. {s.focus!.title}</button>
 <div className="demo-row"><small>항목 {s.focus!.pages.length}개</small><div>
 <button disabled={!i} aria-label="위로" onClick={()=>move(i,-1)}>↑</button>
 <button disabled={i===list.length-1} aria-label="아래로" onClick={()=>move(i,1)}>↓</button>
 <button onClick={()=>{if(current===s)pick('');update(list.filter(t=>t!==s))}}>빼기</button></div></div>
 </div>)}
 </div>
 </div></div>
}
createRoot(document.getElementById('root')!).render(<Studio/>)
