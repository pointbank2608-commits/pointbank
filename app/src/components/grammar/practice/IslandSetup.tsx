import {useEffect, useRef, useState, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {areas, findTopics, library, types} from '../focus/catalog'
import {topicName} from './bank'
import {islandPlan} from './island'
import type {PracticePlan, PracticeQuestion} from '../../../lib/grammarPractice'
import './island-setup.css'

type Options = {
  onPick:(plan:PracticePlan)=>void
  topics?:string[]
  pinned?:PracticeQuestion[]
  current?:PracticePlan
  children?:ReactNode
  query?:string
}
export function IslandButton(props:Options){
  const [open,setOpen]=useState(false)
  return <>
    <button type="button" className="island-trigger" onClick={()=>setOpen(true)}>
      <span aria-hidden="true">🏝️</span> {props.children??'보물섬 문법 탐험'}
    </button>
    {open&&createPortal(<Setup {...props} close={()=>setOpen(false)}/>,document.body)}
  </>
}

function Setup({close,onPick,topics,pinned:items=[],current,query=''}: Options & {close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  const [search,find]=useState(query)
  const [area,select]=useState('')
  const [kind,filter]=useState('')
  const [teams,setTeams]=useState(current?.island?.teams??2)
  const [count,setCount]=useState(current?.questions.length??17)
  const [included,include]=useState(()=>items.map(q=>q.id))
  const pinned=items.filter(q=>included.includes(q.id))
  const [extra,choose]=useState(()=>[...new Set(topics??(current?.questions??[]).map(q=>q.topic))])
  const [error,setError]=useState('')
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  const matches=(search.trim()?findTopics(search):library).filter(t=>(!area||area===t.id[0])&&(!kind||kind===t.kind))
  const fixed=new Set(pinned.map(q=>q.topic))
  const chosen=[...new Set([...fixed,...extra])]
  const minimum=pinned.length+chosen.filter(id=>!fixed.has(id)).length
  function toggle(id:string){
    if(!fixed.has(id))choose(extra.includes(id)?extra.filter(v=>v!==id):[...extra,id])
  }
  function apply(){
    try{
      const plan=islandPlan(chosen,teams,count,pinned)
      close()
      onPick(plan)
    }catch(e){setError(e instanceof Error?e.message:'게임판을 만들지 못했어요.')}
  }
  return <dialog className="island-setup" ref={ref} aria-label="보물섬 문법 탐험 설정"
    onCancel={close} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    <div className="island-head">
      <div><h2>보물섬 문법 탐험</h2><p>문법을 고르면 문제은행에서 칸마다 다른 문제를 담아요.</p></div>
      <button type="button" onClick={close}>취소</button>
    </div>
    <div className="island-bar">
      <b>참가 팀</b>{[2,3,4].map(n=><button type="button" key={n} aria-pressed={teams===n} onClick={()=>setTeams(n)}>{n}팀</button>)}
      <b>게임판</b>{[11,17].map(n=><button type="button" key={n} aria-pressed={count===n} onClick={()=>setCount(n)}>{n+1}칸 · {n}문제</button>)}
    </div>
    {items.length>0&&<details className="island-manual" open={items.length>count||undefined}>
      <summary>직접 담은 문제 {pinned.length} / {items.length}개 · 사용할 문제 고르기</summary>
      <div>
        <button type="button" onClick={()=>include(items.slice(0,count).map(q=>q.id))}>앞에서 {Math.min(items.length,count)}문제</button>
        <button type="button" onClick={()=>include([])}>선택 해제</button>
        {items.map((q,i)=><label key={q.id}>
          <input type="checkbox" checked={included.includes(q.id)} onChange={e=>include(e.target.checked?[...included,q.id]:included.filter(id=>id!==q.id))}/>
          <span>{i+1}. {topicName(q.topic)} · {q.stem}</span>
        </label>)}
      </div>
    </details>}
    {pinned.length<count&&<><div className="island-search">
      <input type="search" aria-label="보물섬 문법 찾기" placeholder="문법 찾기   예) can 부탁, 비교급, 명사적 용법" value={search} onChange={e=>find(e.target.value)}/>
      <select value={area} aria-label="문법 영역" onChange={e=>select(e.target.value)}><option value="">전체 영역</option>{Object.entries(areas).map(([id,a])=><option key={id} value={id}>{a}</option>)}</select>
      <select value={kind} aria-label="문법 분류" onChange={e=>filter(e.target.value)}><option value="">전체 분류</option>{types.map(t=><option key={t}>{t}</option>)}</select>
    </div>
    <p>문법 {matches.length} / {library.length}개 · 여러 개 선택할 수 있어요.</p>
    <div className="island-list">
      {matches.map(t=><label key={t.id}>
        <input type="checkbox" checked={chosen.includes(t.id)} disabled={fixed.has(t.id)} onChange={()=>toggle(t.id)}/>
        <span><small>{t.area} · {t.kind}</small>{t.title}</span>
      </label>)}
      {!matches.length&&<p>조건에 맞는 문법이 없어요. <button type="button" onClick={()=>{find('');select('');filter('')}}>검색 초기화</button></p>}
    </div></>}
    {!!chosen.length&&<div className="island-tags">{chosen.map(id=><button type="button" key={id} disabled={fixed.has(id)} onClick={()=>toggle(id)}>{topicName(id)}{!fixed.has(id)&&' ×'}</button>)}</div>}
    {!!pinned.length&&pinned.length<=count&&<p>선택한 {pinned.length}문제는 순서대로 유지하고 남은 칸만 채워요.</p>}
    {current&&<p>다시 구성하면 지금 담긴 문제와 수정 내용이 새 문제로 교체돼요.</p>}
    {(minimum>count||error)&&<p role="alert">{minimum>count?'선택한 문법이나 문제 수를 줄이거나 더 큰 게임판을 고르세요.':error}</p>}
    <div className="island-head">
      <b>문법 {chosen.length}개 · {teams}팀 · {count}문제</b>
      <button className="island-apply" type="button" disabled={!chosen.length||minimum>count} onClick={apply}>{current?'새 문제로 다시 구성':'게임을 수업에 담기'}</button>
    </div>
  </dialog>
}
