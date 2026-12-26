import { useState } from 'react'
import { areas, createPlan, findTopics, library, planLabels, types, type FocusPlan } from './catalog'
import { units, sets } from './units'
import { withExercises } from './photo'
import { FocusBoard } from './FocusBoard'
import { IslandButton } from '../practice/IslandSetup'
import type { PracticePlan } from '../../../lib/grammarPractice'

const sections=[
  ['기초와 문장', 'SDEFGJ'],
  ['동사와 시제', 'BHIL'],
  ['비교와 수식', 'ACKM'],
  ['문장 연결과 심화', 'NOPQR'],
]

export function FocusPicker({query,onAdd,onClear,single,onIsland}:{single?:string;query:string;onAdd:(plans:FocusPlan[])=>void;onClear:()=>void;onIsland?:(plan:PracticePlan)=>void}){
  const [area,select]=useState('A')
  const [kind,filter]=useState('세부')
  const [browse,expand]=useState(true)
  const [basket,put]=useState<string[]>([])
  const [preview,open]=useState('')
  const inArea=library.filter(t=>t.id[0]===area)
  const rows=query.trim()?findTopics(query):inArea.filter(t=>t.kind===kind)
  const toggle=(id:string)=>single?onAdd([createPlan(id)]):put(basket.includes(id)?basket.filter(x=>x!==id):[...basket,id])
  if(preview)return <div className="fg"><div className="fg-row">
    <button type="button" onClick={()=>open('')}>‹ 목록</button><b>{createPlan(preview).title}</b>
    <button type="button" className="primary" onClick={()=>{toggle(preview);open('')}}>{single??(basket.includes(preview)?'선택 해제':'선택하기')}</button></div>
    <FocusBoard plan={createPlan(preview)}/></div>
  return <div className="fg">
    {query.trim()?<div className="fg-row"><strong>전체 영역에서 찾은 문법 {rows.length}개</strong><button type="button" onClick={onClear}>검색 지우기</button></div>:<>
      <div className="fg-buttons">
        <button type="button" aria-expanded={browse} onClick={()=>expand(!browse)}>{browse?'영역 접기 ▴':'전체 '+Object.keys(areas).length+'개 영역 ▾'}</button>
        {!browse&&<strong>선택한 영역 · {areas[area]}</strong>}
      </div>
      {browse&&<div className="fg-areas">{sections.map(([label,keys])=><div key={label}>
        <b>{label}</b><div className="fg-buttons">{Array.from(keys,key=><button type="button" key={key} aria-pressed={key===area} onClick={()=>select(key)}>{areas[key]}</button>)}</div>
      </div>)}</div>}
      <div className="fg-buttons fg-sub">{types.map(t=><button type="button" key={t} aria-pressed={t===kind} onClick={()=>filter(t)}>{t} <small>{inArea.filter(x=>x.kind===t).length}</small></button>)}</div>
      <p className="fg-note">{({세부:'한 가지씩 가르칠 때 골라요.',종합:'같은 주제를 한 블록에 묶었어요. 담은 뒤 범위를 줄일 수 있어요.',비교:'헷갈리는 표현을 나란히 살펴봐요.',총정리:'단원 전체와 새로운 상황을 함께 다뤄요.'})[kind]}{!single&&' 선택한 순서대로 담겨요.'}</p>
    </>}
    <div className="fg-list">{rows.map(t=><div key={t.id} className={'fg-choice'+(basket.includes(t.id)?' checked':'')}>
      <label>{single?<button type="button" aria-label={t.title+' '+single} onClick={()=>toggle(t.id)}>{single}</button>:<input type="checkbox" checked={basket.includes(t.id)} onChange={()=>toggle(t.id)}/>}<span>
        {query.trim()&&<small>{t.area} · {t.kind}</small>}<b>{t.title}</b><small>{t.goal}</small></span></label>
      <button type="button" aria-label={t.title+' 미리보기'} onClick={e=>{open(t.id);e.currentTarget.closest('.activity-list,.fg-scroll')?.scrollTo(0,0)}}>보기</button>
    </div>)}</div>
    {!rows.length&&<p>짧은 문법명이나 영어 표현으로 검색해 보세요.</p>}
    {!single&&<div className="fg-basket"><div className="fg-buttons">{basket.map((id,i)=><button type="button" key={id} onClick={()=>toggle(id)}>{i+1}. {(sets[id]??units[id]).title} ×</button>)}</div>
      {onIsland&&<IslandButton topics={basket} query={basket.length?'':query} onPick={onIsland}>{basket.length?'선택한 문법으로 보물섬':'보물섬 문법 탐험'}</IslandButton>}
      <button type="button" className="primary" disabled={!basket.length} onClick={()=>onAdd(basket.map(createPlan))}>{basket.length?basket.length+'개 ':''}수업에 담기</button></div>}
  </div>
}

function reorder(ids:string[],i:number,dir:number){
  const order=ids.slice()
  order.splice(i+dir,0,...order.splice(i,1))
  return order
}
export function FocusEditor({plan,onSave,saveLabel='구성 적용',start=false,onCancel,academyId}:{academyId?:string;plan:FocusPlan;onSave:(plan:FocusPlan)=>void;saveLabel?:string;start?:boolean;onCancel?:()=>void}){
  const [draft,edit]=useState<FocusPlan|null>(start?plan:null)
  const [page,look]=useState(plan.pages[0])
  const [uploading,busy]=useState(false)
  const [error,fail]=useState('')
  async function upload(file:File,apply:(url:string)=>void){
    if(!academyId||uploading)return
    busy(true);fail('')
    try{
      const {uploadLessonSlideImage}=await import('../../../lib/api')
      apply((await uploadLessonSlideImage(academyId,file)).url)
    }catch{fail('그림을 저장하지 못했어요. 다시 선택해 주세요.')}
    finally{busy(false)}
  }
  const current=draft??plan
  const labels=planLabels(current)
  const [order,arrange]=useState<string[]>(()=>[...new Set([...plan.pages,...Object.keys(labels)])])
  const group=plan.collection?{kind:'종합',ids:plan.collection}:sets[plan.topic]
  function reset(p:FocusPlan){
    const all=Object.keys(planLabels(p))
    edit(p);arrange([...p.pages,...all.filter(k=>!p.pages.includes(k))]);look(p.pages[0])
  }
  function change(k:string){
    if(!draft)return
    const pages=order.filter(v=>draft.pages.includes(v)!==(v===k))
    edit({...draft,pages});look(pages.includes(k)?k:pages[0])
  }
  const invalid=Object.values(current.cards??{}).some(c=>c.chunks.some(([en])=>!en.trim()))
  return <fieldset className="fg min-w-0" disabled={uploading}>
    {uploading&&<p role="status">그림을 저장하고 있어요.</p>}
    {error&&<p role="alert">{error}</p>}
    {invalid&&<p role="alert">빈 영어 조각을 채워 주세요.</p>}
    <div className="fg-row">{draft?<input className="fg-title" aria-label="문법 제목" value={draft.title} onChange={e=>edit({...draft,title:e.target.value})}/>:<h3>{plan.title}</h3>}
    <div className="fg-buttons">{draft?<><button type="button" onClick={()=>{edit(null);onCancel?.()}}>취소</button>
      <button type="button" className="primary" disabled={!draft.title.trim()||invalid} onClick={()=>{onSave({...draft,title:draft.title.trim()});edit(null)}}>{saveLabel}</button></>:<button type="button" onClick={()=>reset(plan)}>수업 구성</button>}</div></div>
    <div className={draft?'fg-edit':''}>
      {draft&&<aside><b>수업에 넣을 내용 · {draft.pages.length}개</b>
      <div className="fg-buttons"><button type="button" onClick={()=>reset(plan.collection||plan.cards||plan.exercises?plan:{...createPlan(plan.topic),title:draft.title})}>기본 구성</button>
      <button type="button" onClick={()=>edit({...draft,pages:order})}>전체 선택</button></div>
      {order.map((k,i)=><div className="fg-line" key={k}>
        <input type="checkbox" aria-label={labels[k]+' 포함'} checked={draft.pages.includes(k)} disabled={draft.pages.length===1&&draft.pages[0]===k} onChange={()=>change(k)}/>
        <button type="button" aria-pressed={page===k} onClick={()=>look(k)}>{labels[k]}</button>
        {[-1,1].map(d=><button type="button" aria-label={labels[k]+(d===1?' 아래로':' 위로')} key={d} disabled={!order[i+d]} onClick={()=>{
          const next=reorder(order,i,d);arrange(next);edit({...draft,pages:next.filter(p=>draft.pages.includes(p))})
        }}>{d===1?'↓':'↑'}</button>)}
      </div>)}
      {group?.kind==='종합'&&<details><summary>포함할 표현 ({draft.members.length})</summary>{group.ids.map(id=>
        <label key={id}><input type="checkbox" checked={draft.members.includes(id)} disabled={draft.members.length===1&&draft.members[0]===id} onChange={()=>{
          const members=group.ids.filter(k=>draft.members.includes(k)!==(k===id))
          const available=planLabels({...draft,members})
          const kept=draft.pages.filter(k=>available[k])
          const updated=withExercises({...draft,members},draft.exercises?.questions.length??0,draft.grade??7)
          reset({...updated,pages:kept.length?kept:['scene']})
        }}/>{draft.cards?.[id]?.title??units[id].title}</label>)}</details>}
      </aside>}
      <div style={{minWidth:0}}>{draft&&<p className="fg-note">미리보기 · {draft.pages.includes(page)?'수업에 포함':'선택하지 않은 내용'}</p>}
        <FocusBoard key={current.members.join()+String(!!draft)} plan={current} onEdit={draft?edit:undefined} upload={academyId?upload:undefined} previewPage={draft?page:undefined}/></div>
    </div>
  </fieldset>
}
