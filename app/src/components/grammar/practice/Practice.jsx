import React, {useState, useEffect, useRef} from 'react'
import {getBank,library,areas,areaTopics,topicName,describe,draw,searchQuestions,recommended} from './bank'
import {levels} from './questions.mjs'
import {IrregularReference} from './IrregularReference'
import {IslandButton} from './IslandSetup'
import './style.css'
export const art={animals:'/grammar-scenes/animals.svg',height:'/grammar-scenes/height.svg',length:'/grammar-scenes/length.svg',weight:'/grammar-scenes/weight.svg'}
const descriptions={animals:'기린 5m, 코끼리 3m',height:'지우 150cm, 민서 160cm',length:'빨간 연필 15cm, 파란 연필 10cm',weight:'파란 가방 4kg, 노란 가방 2kg'}
const paths={
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  board:'M4 3h16q2 0 2 2v10H2V5q0-2 2-2zM12 15v4m-5 2 5-2 5 2M6 8h7m-7 3h4',
  user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21v-2a8 6 0 0 1 16 0v2z',
  options:'M2 7h4m6 0h10M2 17h10m6 0h4M12 7a3 3 0 1 0-6 0 3 3 0 1 0 6 0m6 10a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  left:'m14 5-7 7 7 7',right:'m10 5 7 7-7 7',check:'m4 12 5 5L20 6',close:'M5 5l14 14M5 19 19 5',plus:'M4 12h16M12 4v16',
  eye:'M2 12Q12 -3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  undo:'M4 5v6h6m-6 0a8 8 0 1 1 2 7',
  edit:'m3 21 5-1L21 7l-4-4L4 16zM14 6l4 4',
  up:'m5 14 7-7 7 7',down:'m5 10 7 7 7-7',
  swap:'M3 7h18l-4-4m4 14H3l4 4',
  bulb:'M8 17c0-3-4-4-4-8a8 8 0 0 1 16 0c0 4-4 5-4 8zm2 4h4'
}
function Icon({name}){return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>}
const norm=s=>s.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
export function result(q,a){
  if(!a?.open)return null
  if(q.mode==='write')return a.review??null
  if(!a.value)return null
  return norm(q.answer)===norm(a.value)
}
function Editor({item,save,close}){
  const [q,change]=useState(item)
  const field=(label,key)=><label className="field">{label}<textarea rows={key==='why'?3:2} required value={q[key]} onChange={e=>change({...q,[key]:e.target.value})}/></label>
  const options=q.choices??q.parts
  const valid=(q.mode!=='write'||q.answer.trim().split(/\s+/).length>=3)&&[q.title,q.stem,q.answer,q.why,...(options||[]),...(q.notes?.filter((_,i)=>q.answer!==q.choices[i])||[])].every(s=>s.trim())&&(!q.choices||new Set(options.map(norm)).size===options.length)
  return <form onSubmit={e=>{e.preventDefault();e.stopPropagation();if(valid)save(q)}}>
    <div className="toolbar"><button type="button" onClick={close}><Icon name="left"/>목록</button><strong>{q.type} 수정</strong><button type="submit" disabled={!valid} className="primary">반영</button></div>
    {field('질문','title')}{field('문제 내용','stem')}
    {q.art&&<button type="button" onClick={()=>change({...q,art:null})}>그림 빼기</button>}
    {q.choices&&<p>정답인 보기에 표시하고, 오답마다 설명을 적어 주세요.</p>}
    {q.parts&&<p>정답 순서대로 조각을 수정하세요. 학생에게는 섞어서 보여요.</p>}
    {options?options.map((o,i)=><div key={i} className="editOpt">
      {q.choices?<input type="radio" name="correct" aria-label={(i+1)+'번을 정답으로'} checked={o===q.answer} onChange={()=>change({...q,answer:o,notes:q.notes.map((n,j)=>j===i?'':n)})}/>:i+1}
      <div><input aria-label={(i+1)+'번 내용'} value={o} onChange={e=>{
        const next=options.map((v,j)=>i===j?e.target.value:v)
        change(q.parts?{...q,parts:next,answer:next.join(' ')}:{...q,choices:next,answer:o===q.answer?e.target.value:q.answer})
      }}/>
      {q.choices&&o!==q.answer&&<textarea aria-label={(i+1)+'번 오답 설명'} value={q.notes[i]} placeholder="이 보기가 틀린 이유" onChange={e=>change({...q,notes:q.notes.map((v,j)=>i===j?e.target.value:v)})}/>}</div>
    </div>):field(q.mode==='write'?'예시 답안':'정답','answer')}
    {field('풀이','why')}
    {!valid&&<p role="alert">{q.mode==='write'?'빈칸과 예시 답안 길이(3단어 이상)를 확인하세요.':'빈칸과 중복된 보기를 확인하세요.'}</p>}
    <button type="button" onClick={()=>change(getBank().byId.get(q.id))}><Icon name="undo"/>원래 문제로 되돌리기</button>
  </form>
}
export function QuestionBank({files,onPick,query='',initialTopic='',onClear,onIsland}) {
  return <>
    <IrregularReference kind="cmp" files={files}/>
    <IrregularReference kind="verbs" files={files}/>
    <div className="cb-practice bank-host"><Setup inline query={query} onClear={onClear} initialTopic={initialTopic} items={getBank().bank} selection={[]} onIsland={onIsland}
    apply={(items,ids)=>onPick(snapshot(items,ids))}/></div></>
}
export function RelatedPractice({topic,onPick}){
  const [opened,open]=useState(false)
  return <>
    <button type="button" className="mb-3 rounded-xl border bg-white px-4 py-3 font-bold text-emerald-800" onClick={()=>open(true)}>＋ 관련 연습문제 넣기</button>
    {opened&&<div className="cb-practice"><Setup items={getBank().bank} initialTopic={topic} selection={[]} close={()=>open(false)}
      apply={(items,ids)=>{open(false);onPick(snapshot(items,ids))}}/></div>}
  </>
}
function Setup({items,selection,apply,close,inline=false,query='',initialTopic='',onClear,requiredCount,onIsland}){
  const limit=requiredCount??60
  const [draft,setDraft]=useState(items)
  const [ids,setIds]=useState(selection)
  const [editing,edit]=useState(null)
  const [replace,swap]=useState(null)
  const [all,show]=useState(inline||!selection.length)
  const [area,setArea]=useState(initialTopic[0]||'')
  const [topic,setTopic]=useState(initialTopic)
  const [automatic,setAuto]=useState(false)
  const [page,setPage]=useState(0)
  const [level,setLevel]=useState('')
  const [type,setType]=useState('')
  const [search,find]=useState('')
  const [size,count]=useState(()=>initialTopic?Math.min(5,items.filter(q=>areaTopics.get(initialTopic)?.has(q.topic)).length):5)
  const dialog=useRef(null)
  useEffect(()=>{
    if(inline)return
    const el=dialog.current
    el.showModal()
    return()=>el.close()
  },[inline])
  useEffect(()=>{if(inline&&query)show(true)},[query,inline])
  const matches=React.useMemo(()=>searchQuestions(draft,area,topic,query+' '+search),[draft,area,topic,query,search])
  const types=[...new Set(matches.map(q=>q.type))]
  const pool=matches.filter(q=>(!level||q.level===level)&&(!type||q.type===type)&&(!replace||!ids.includes(q.id)))
  const available=pool.filter(q=>!ids.includes(q.id))
  const max=Math.min(limit-ids.length,available.length)
  const selected=React.useMemo(()=>new Map(draft.map(q=>[q.id,q])),[draft])
  const pages=Math.max(1,Math.ceil(pool.length/15))
  const current=Math.min(page,pages-1)
  const rows=all?pool.slice(current*15,current*15+15):ids.map(id=>selected.get(id))
  useEffect(()=>setPage(0),[area,topic,level,type,query,search,all])
  const move=(i,d)=>{const copy=ids.slice();copy.splice(i+d,0,...copy.splice(i,1));setIds(copy)}
  function back(){show(false);swap(null)}
  const Frame=inline?'div':'dialog'
  const frameProps=inline?{}:{onCancel:e=>{e.preventDefault();editing?edit(null):close()}}
  return <Frame aria-label="문제 구성" className="bank-frame" ref={dialog} {...frameProps}>
    {editing?<Editor item={editing} close={()=>edit(null)} save={q=>{setDraft(draft.map(v=>v.id===q.id?q:v));edit(null)}}/>:<>
    <div className="toolbar"><h2>문제은행</h2>{inline?<small>문법 {library.length}개 · 문제 {items.length.toLocaleString()}개</small>:<button type="button" onClick={close} aria-label="취소"><Icon name="close"/></button>}</div>
    <div className="tabs">
      <button type="button" aria-pressed={all&&!automatic} onClick={()=>{show(true);setAuto(false);swap(null)}}>직접 선택</button>
      <button type="button" aria-pressed={all&&automatic} onClick={()=>{show(true);setAuto(true);swap(null)}}>자동 구성</button>
      <button type="button" aria-pressed={!all} onClick={back}>담은 문제 {ids.length}</button>
    </div>
    {all?<><div className="filters">
      <select aria-label="문법 영역" value={area} onChange={e=>{setArea(e.target.value);setTopic('');setType('');setLevel('')}}>
        <option value="">모든 영역</option>{Object.entries(areas).map(([id,name])=><option value={id} key={id}>{name}</option>)}
      </select>
      <select aria-label="관련 문법" className="topic-select" value={topic} onChange={e=>{setTopic(e.target.value);setType('');setLevel('')}}>
        <option value="">관련 문법 전체</option>
        {Object.entries(areas).filter(([id])=>!area||area===id).map(([id,name])=><optgroup label={name} key={id}>{library.filter(t=>t.id[0]===id).map(t=><option key={t.id} value={t.id}>{t.kind==='세부'?'':'['+t.kind+'] '}{t.title}</option>)}</optgroup>)}
      </select>
    </div>
    <div className="filters">
      <select aria-label="난이도" value={level} onChange={e=>setLevel(e.target.value)}><option value="">모든 난이도</option>{levels.map(l=><option key={l} disabled={!matches.some(q=>q.level===l&&(!type||q.type===type))}>{l}</option>)}</select>
      <select aria-label="문제 유형" value={type} onChange={e=>setType(e.target.value)}><option value="">모든 유형</option>{[...new Set([...types,...(type?[type]:[])])].map(t=><option key={t} disabled={!matches.some(q=>q.type===t&&(!level||q.level===level))}>{t}</option>)}</select>
      {!inline&&<input type="search" aria-label="문제 검색" value={search} onChange={e=>find(e.target.value)} placeholder="문법·낱말 검색"/>}
      <button type="button" onClick={()=>{setArea('');setTopic('');find('');onClear?.();setType('');setLevel('')}}>필터 초기화</button>
    </div>
    {replace?<p className="notice">{ids.indexOf(replace)+1}번과 교체할 문제를 하나 고르세요.</p>:automatic?<div className="bulk notice">
      <span>추가할 문제 수</span><input aria-label="자동 구성 문제 수" type="number" min="1" max={max} value={size} onChange={e=>count(e.target.value)}/>
      <span>개 · 최대 {max}개</span>
      <button type="button" className="primary" disabled={!(+size>0&&+size<=max&&Number.isInteger(+size))} onClick={()=>{setIds([...ids,...draw(available,+size)]);back()}}>자동으로 담기</button>
      {!max&&<strong>{ids.length===limit?'블록이 가득 찼어요. 담은 문제에서 일부를 빼 주세요.':'추가할 문제가 없어요. 다른 조건을 골라 보세요.'}</strong>}
      {max>0&&+size>max&&<button type="button" onClick={()=>count(max)}>{max}개로 맞추기</button>}
      <small>담은 문제는 유지하고 중복 없이 추가해요.</small></div>:null}
    <div className="bulk"><b>{automatic?'출제 후보':'검색 결과'} {pool.length}개</b>
      {!replace&&available.length>0&&available.length<=max&&<button type="button" onClick={()=>setIds([...ids,...available.map(q=>q.id)])}>모두 담기</button>}
      {pages>1&&<><button type="button" disabled={!current} onClick={()=>setPage(current-1)}>이전</button>{current+1} / {pages}<button type="button" disabled={current+1===pages} onClick={()=>setPage(current+1)}>다음</button></>}</div>
    </>:<div className="bulk"><button type="button" onClick={()=>{show(true);setAuto(false)}}><Icon name="plus"/>문제 더 담기</button><button type="button" onClick={()=>setIds([])}>비우기</button></div>}
    <section className="rows" key={[all,current,type,level,search,query,area,topic].join('-')}>
      {!rows.length&&<p>{all?'조건에 맞는 문제가 없어요. 다른 검색 조건을 골라 보세요.':'문제은행에서 수업에 쓸 문제를 골라 주세요.'}</p>}
      {rows.map((q,i)=><article key={q.id}>
        <div className="rowLead"><small>{!all&&(i+1)+'. '}{topicName(q.topic)} · {q.type} · {q.level}{JSON.stringify(q)!==JSON.stringify(getBank().byId.get(q.id))&&' · 수정됨'}</small>
        <div className="tools"><button type="button" aria-label={(i+1)+'번 수정'} title="수정" onClick={()=>edit(q)}><Icon name="edit"/></button>
        {!all&&<><button type="button" aria-label={(i+1)+'번 위로'} disabled={i===0} onClick={()=>move(i,-1)}><Icon name="up"/></button><button type="button" aria-label={(i+1)+'번 아래로'} disabled={i===ids.length-1} onClick={()=>move(i,1)}><Icon name="down"/></button><button type="button" onClick={()=>{swap(q.id);show(true);setAuto(false);setArea(q.topic[0]);setTopic(q.topic);setType('');setLevel('');find('');onClear?.()}}><Icon name="swap"/>교체</button></>}
        {replace?<button type="button" className="primary" onClick={()=>{setIds(ids.map(id=>id===replace?q.id:id));back()}}>교체</button>:<button type="button" disabled={ids.length>=limit&&!ids.includes(q.id)} className={ids.includes(q.id)?'':'primary'} onClick={()=>setIds(ids.includes(q.id)?ids.filter(id=>id!==q.id):[...ids,q.id])}>{ids.includes(q.id)?'− 빼기':'+ 담기'}</button>}
        </div></div>
        <details><summary>{q.title}<span>{q.stem}</span></summary>
        {q.art&&<img width="140" src={art[q.art]} alt={descriptions[q.art]}/>}
        {q.choices&&<p>{q.choices.join(' / ')}</p>}<strong>{q.answer}</strong><p style={{whiteSpace:'pre-line'}}>{q.why}</p></details>
      </article>)}
    </section>
    <div className="toolbar foot"><small>{ids.length} / {limit}문제 · {requiredCount?'칸 수에 맞게 담아 주세요.':'담은 순서대로 나와요.'}</small>
      {onIsland&&<IslandButton pinned={ids.map(id=>selected.get(id))} topics={!ids.length&&topic?[topic]:undefined} onPick={onIsland}>보물섬으로 담기</IslandButton>}
      <button type="button" className="primary" disabled={!ids.length||!!requiredCount&&ids.length!==requiredCount} onClick={()=>apply(draft,ids)}>{ids.length}문제 {inline||initialTopic?'수업에 넣기':'적용'}</button></div>
    </>}
  </Frame>
}

function AnswerArea({q,a,update,solo}){
  if(q.choices)return <div className="options">{q.choices.map((text,i)=>{
    const chosen=a.value===text
    const state=a.open?(text===q.answer?'correct':chosen?'incorrect':''):chosen?'chosen':''
    return <button type="button" key={i} disabled={a.open} aria-pressed={chosen} className={state} onClick={()=>update({value:text})}>
      <b>{state==='correct'?<Icon name="check"/>:state==='incorrect'?<Icon name="close"/>:i+1}</b><span>{text}</span>
    </button>
  })}</div>
  if(q.parts){
    const placed=a.placed||[]
    const put=arr=>update({placed:arr,value:arr.map(i=>q.parts[i]).join(' ')})
    const mixed=q.parts.map((_,i)=>i).sort((x,y)=>Math.sin(x*42+q.id)-Math.sin(y*42+q.id))
    if(mixed.every((n,i)=>n===i))mixed.reverse()
    return <div className="sort"><div className="slots">
      {placed.length===0&&<small>아래 조각을 순서대로 눌러 보세요.</small>}
      {placed.map((i,j)=><button type="button" key={i} disabled={a.open} onClick={()=>put(placed.filter(k=>k!==i))}>{q.parts[i]}</button>)}</div>
      <div className="pieces">{mixed.map(i=><button type="button" key={i} disabled={a.open||placed.includes(i)} onClick={()=>put([...placed,i])}>{q.parts[i]}</button>)}
      <button type="button" disabled={!placed.length||a.open} onClick={()=>put([])} aria-label="조각 비우기"><Icon name="undo"/></button></div>
    </div>
  }
  if(!solo)return <div className="oral"><Icon name="board"/>먼저 말로 답해 보세요.</div>
  const props={'aria-label':'내 답',autoComplete:'off',spellCheck:false,disabled:a.open,value:a.value||'',onChange:e=>update({value:e.target.value})}
  return q.mode==='write'?<textarea {...props} rows={3} placeholder="영어로 3단어 이상 써 보세요."/>:<input {...props} placeholder="영어로 답을 쓰세요."/>
}

function Feedback({q,a,solo,update}){
 const correct=result(q,a)
 const note=q.notes?.[q.choices?.indexOf(a.value)]
 const panel=useRef(null)
 useEffect(()=>{
   panel.current?.closest('.card')?.querySelector('footer')?.scrollIntoView({block:'nearest'})
 },[])
 const index=q.parts?.findIndex((p,i)=>p!==q.parts[a.placed?.[i]])
 return <section role="status" ref={panel} className="feedback"><div>
    {correct===false&&<div className="warning"><strong>✕ 틀렸어요.</strong>{note===q.why?'선택한 보기와 아래 풀이를 비교해 보세요.':note||(q.parts?(index+1)+'번째 조각부터 다시 살펴보세요.':'내 답 ‘'+a.value+'’과 정답의 철자를 비교해 보세요.')}</div>}
    <strong>{q.mode==='write'?'예시 답안':correct?'✓ 맞았어요!':'✓ 정답'}</strong> <b>{q.answer}</b>
    <p style={{whiteSpace:'pre-line'}}>{q.why}</p>
    {q.mode==='write'&&solo&&<div className="review"><span>표현이 달라도 같은 뜻을 전달했나요?</span>
      <button type="button" aria-pressed={a.review===true} onClick={()=>update({review:true})}>뜻이 통해요</button>
      <button type="button" aria-pressed={a.review===false} onClick={()=>update({review:false})}>더 연습할래요</button></div>}
 </div></section>
}

function mergeBank(plan){
 const {bank,byId}=getBank()
 const saved=new Map(plan?.questions.map(q=>[q.id,q]))
 return [...bank.map(q=>saved.get(q.id)??q),...[...saved.values()].filter(q=>!byId.has(q.id))]
}
function snapshot(items,ids){
 const lookup=new Map(items.map(q=>[q.id,q]))
 return {version:1,topic:'grammar',questions:ids.map(id=>lookup.get(id))}
}
export function PracticeConfig({plan,onSave,onClose}){
 return <div className="cb-practice"><Setup items={mergeBank(plan)} selection={plan.questions.map(q=>q.id)} requiredCount={plan.island?plan.questions.length:undefined} apply={(items,ids)=>onSave(snapshot(items,ids))} close={onClose}/></div>
}
export function Practice({plan,student=false,present=false,onSave,onCue}){
 const root=useRef(null)
 const resetScroll=()=>{if(plan)root.current.scrollTop=0;else window.scrollTo(0,0)}
 const [items,setItems]=useState(()=>plan?.questions??mergeBank())
 const [selection,setSelection]=useState(()=>plan?.questions.map(q=>q.id)??recommended)
 const [solo,setSolo]=useState(student)
 const [setup,configure]=useState(false)
 const [sessions,change]=useState([{},{}])
 const state=sessions[Number(solo)]
 const {index=0,records={},done=false,queue=selection}=state
 const lookup=React.useMemo(()=>new Map(items.map(q=>[q.id,q])),[items])
 const id=queue[index],q=lookup.get(id),a=records[id]||{}
 const active=useRef(null)
 useEffect(()=>{
   const button=active.current
   if(!button)return
   const row=button.parentElement
   row.scrollLeft=button.offsetLeft-row.offsetLeft-row.clientWidth/2+button.clientWidth/2
 },[index,queue,done,solo])
 const cue=useRef(onCue)
 cue.current=onCue
 useEffect(()=>{if(!done)cue.current?.('shown',selection.indexOf(id))},[id,done,selection])
 const ready=q.parts?a.placed?.length===q.parts.length:q.mode==='write'?(a.value||'').trim().split(/\s+/).filter(w=>/[a-z]/i.test(w)).length>=3:!!a.value?.trim()
 const set=patch=>change(s=>s.map((v,i)=>i===Number(solo)?{...v,...patch}:v))
 const update=patch=>set({records:{...records,[id]:{...a,...patch}}})
 const go=i=>{set({index:i,done:false});resetScroll()}
 const retry=()=>{set({records:{...records,[id]:{first:a.first}}});resetScroll()}
 const restart=ids=>{set({queue:ids,index:0,done:false,records:{}});resetScroll()}
 const opened=queue.filter(k=>records[k]?.open)
 const pending=queue.filter(k=>!records[k]?.open||(solo&&lookup.get(k).mode==='write'&&records[k]?.review==null))
 const wrong=queue.filter(k=>records[k]?.first===false||records[k]?.review===false)
 const finish=()=>{set({done:true});resetScroll()}
 const last=index===queue.length-1
 const stop=solo&&(!a.open||(q.mode==='write'&&a.review==null))
 const reveal=()=>{
   const first=a.first??result(q,{...a,open:true})
   if(ready)onCue?.('submitted',selection.indexOf(id))
   onCue?.('revealed',selection.indexOf(id))
   update({open:true,first})
 }
 const firstCorrect=queue.filter(k=>records[k]?.first===true)
 const tally=queue.filter(k=>typeof records[k]?.first==='boolean')
 return <div ref={root} className={'cb-practice'+(present?' cb-practice-live':'')} onClick={e=>e.stopPropagation()}>
 {!present&&<header><div className="bar">
  <div className="brand"><i><Icon name="book"/></i>{plan?'연습문제':'수업뚝딱'}<span>{plan?'미리보기':'문법 연습'}</span></div>
  <div className="switch">{['교실 수업','개별수업'].map((s,i)=><button type="button" key={s} aria-pressed={Number(solo)===i} onClick={()=>setSolo(!!i)}><Icon name={i?'user':'board'}/>{s}</button>)}</div>
  <button type="button" className="settings" onClick={()=>configure(true)}><Icon name="options"/>문제 구성</button>
 </div></header>}
 <div className="practice-main">
 <div className="top"><div><h1>{describe(queue.map(k=>lookup.get(k)))}</h1><span className="sub">{queue.length}문제</span></div>
 <div className="numbers">{queue.map((k,i)=><button type="button" key={k} ref={i===index?active:null} aria-current={!done&&index===i?'step':undefined} className={records[k]?.first===false||records[k]?.review===false?'miss':records[k]?.open?'seen':''} aria-label={(i+1)+'번 문제'} onClick={()=>go(i)}>{i+1}</button>)}</div></div>
 {done?<div className="card summary">
 <h2>{pending.length?'연습 진행 상황':'연습을 마쳤어요!'}</h2>
 <p>{queue.length}문제 중 {opened.length}문제의 풀이를 확인했어요.</p>
 {tally.length>0&&<p>첫 시도에 맞힌 문제 {firstCorrect.length} / {tally.length}개 · 자동 채점한 답만 포함</p>}
 {!!wrong.length&&<button type="button" className="primary" onClick={()=>restart(wrong)}>다시 연습하기 · {wrong.length}문제</button>}
 {!!pending.length&&<button type="button" onClick={()=>go(queue.indexOf(pending[0]))}>미완료 문제로 이동</button>}
 <button type="button" onClick={()=>restart(selection)}><Icon name="undo"/>전체 다시 시작</button>
 {queue.map((k,i)=><button type="button" className="recap" key={k} onClick={()=>go(i)}><small>{i+1} · {lookup.get(k).type}</small><span>{lookup.get(k).title}</span><b>{pending.includes(k)?'미완료':wrong.includes(k)?'복습 추천':records[k]?.first?'정답':'확인 완료'}</b><Icon name="right"/></button>)}
 </div>:<div className="card">
 <div className="question" key={id+String(solo)}>
 <div className="meta"><b>문제 {String(index+1).padStart(2,'0')}</b><span>{q.type}</span><span>{q.level}</span></div>
 <h2>{q.title}</h2>
 <div className={q.art?'layout illustrated':'layout'}>
 {q.art&&<img src={art[q.art]} alt={descriptions[q.art]}/>}
 <div className="task">
 <div className="stem">{q.stem.split('\n').map((s,i)=><div key={i} className={!/[가-힣]/.test(s)?'english':''}>{s}</div>)}</div>
 <AnswerArea {...{q,a,update,solo}}/>
 </div>
 </div>
 {a.open&&<Feedback {...{q,a,solo,update}}/>}
 </div>
 <footer>
 <button type="button" disabled={!index} onClick={()=>go(index-1)}><Icon name="left"/>이전</button>
 {!a.open?<button type="button" className="primary" disabled={solo&&!ready} onClick={reveal}><Icon name={solo?'check':'eye'}/>{solo?(q.mode==='write'?'예시와 비교':'정답 확인'):(q.mode==='write'?'예시·해설 보기':'정답·해설 보기')}</button>:
 <button type="button" onClick={retry}><Icon name="undo"/>{solo?'다시 풀기':'답 가리기'}</button>}
 <button type="button" disabled={stop} className={a.open?'primary':''} onClick={()=>last?finish():go(index+1)}>{last?'결과 보기':'다음'}<Icon name="right"/></button>
 </footer></div>}
 {!done&&<p className="helper"><Icon name="bulb"/>{solo?'먼저 답을 고르거나 써 보세요. 답을 확인한 뒤 다음 문제로 갈 수 있어요.':'학생이 말로 답하면 보기를 고르지 않고도 바로 해설을 열 수 있어요.'}</p>}
 </div>
 {setup&&<Setup items={mergeBank({questions:items})} selection={selection} close={()=>configure(false)} apply={(draft,ids)=>{onSave?.(snapshot(draft,ids));setItems(snapshot(draft,ids).questions);setSelection(ids);change([{},{}]);configure(false);resetScroll()}}/>}
 </div>
}
