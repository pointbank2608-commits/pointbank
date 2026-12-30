import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import type {LiveQuestion,WordList} from '../lib/types'
import type {LivePlayer,LiveSession} from '../lib/liveQuiz'
import {convert} from '../lib/partyMaterials'
import {listMyGrammar,type SavedGrammar} from '../lib/myGrammar'
import {gameNames,gameOf,initialPlan,materialQuestions,prepareSeries,type Game,type Plan} from '../lib/liveParty'
import {attachVillage,makeVillage,timeText,type HostQuestion} from '../lib/partyVillage'
import './live-party.css'
import PartyPlaza from './PartyPlaza'

export type PartyLibrary={owner:string;academy:string;lists:WordList[]}
type SetupProps={library?:PartyLibrary;questions:LiveQuestion[];title:string;busy:boolean;preview:boolean;error:string|null;start:(questions:LiveQuestion[],replace?:boolean)=>Promise<boolean>;speedBonus:boolean}
type LobbyProps=SetupProps & {session:LiveSession|null;qr:string|null;players:LivePlayer[];next:()=>void;end:()=>void;kick:(p:LivePlayer)=>void}
type SavedSet={name:string;plan:Plan[]}
const modes = {quiz:'보카 대회',race:'3D 레이싱',both:'보카 + 레이싱'} as const
type Draft={mode:keyof typeof modes;options:Plan[]}
function draftFor(plan:Plan[]):Draft{
  return {
    mode:plan.length===1?plan[0].game:'both',
    options:[...plan,...initialPlan.filter(p=>!plan.some(item=>item.game===p.game)).map(p=>({...p,source:plan[0].source,village:plan[0].village,villageCount:plan[0].villageCount}))]
  }
}
function readSets(key:string):SavedSet[]{
  try{return JSON.parse(localStorage.getItem(key)??'[]').filter((s:SavedSet)=>s.name&&s.plan?.length&&s.plan.every(p=>p.game==='quiz'||p.game==='race'))}
  catch{return []}
}

export function PartyLobby(props:LobbyProps){
  const {library,questions,title,busy,error,start,speedBonus,session}=props
  const settings=useRef<HTMLDialogElement>(null)
  const restored=(session?.questions[0] as (LiveQuestion & {partyPlan?:Plan[]})|undefined)?.partyPlan
  const [applied,setApplied]=useState(restored??initialPlan)
  useEffect(()=>{if(restored)setApplied(restored)},[restored])
  const [draft,setDraft]=useState<Draft|null>(null)
  // Keep both configurations while switching modes. Only selected games may be saved or played.
  const plan=useMemo(()=>!draft?applied:draft.mode==='both'?draft.options:
    draft.options.filter(p=>p.game===draft.mode),[draft,applied])
  const [saved,setSaved]=useState<SavedGrammar[]>([])
  const [message,setMessage]=useState('')
  const key='classbank:party:v1:'+library?.academy+':'+library?.owner
  const [sets,setSets]=useState<SavedSet[]>([])

  const [setName,setSetName]=useState('')
  const [selectedSet,setSelectedSet]=useState('')
  const owner=library?.owner, academy=library?.academy
  useEffect(()=>{
    setSets(owner&&academy?readSets(key):[])
    setSaved([])
    if(!owner||!academy) return
    let active=true
    listMyGrammar(academy,owner).then(items=>{if(active)setSaved(items)}).catch(()=>{if(active)setMessage('내 문법을 불러오지 못했어요.')})
    return ()=>{active=false}
  },[owner,academy,key])
  const packs=useMemo(()=>[...(library?.lists??[]).map(x=>convert(x)),...saved.map(x=>convert(x,true))],[library?.lists,saved])
  const buildSeries=useCallback((plan:Plan[])=>{
    const sources=new Map([['current',questions]])
    for(const pack of packs) if(plan.some(p=>p.source===pack.id))sources.set(pack.id,materialQuestions(pack))
    // The first question carries the teacher configuration for a restored lobby.
    // The student RPC returns only its allowlisted public fields.
    const first=plan[0]
    const village=first.village?makeVillage(first,packs.find(p=>p.id===first.source),questions,title):undefined
    return attachVillage(prepareSeries(plan,sources),plan,village)
  },[questions,packs,title])
  const active=useMemo(()=>session?.questions??buildSeries(applied),[session?.questions,buildSeries,applied])
  const series=useMemo(()=>plan===applied?active:buildSeries(plan),[active,applied,buildSeries,plan])
  const village=(series[0] as HostQuestion|undefined)?.villagePlan
  const common=plan.every(p=>p.source===plan[0].source)?plan[0].source:''
  const ready=(!draft||!!common)&&(!plan[0].village||!!village)&&plan.every(p=>series.some(q=>gameOf(q)===p.game))
  function edit(patch:Partial<Draft>){
    setDraft(current=>current?{...current,...patch}:current)
    setSelectedSet('')
  }
  function shared(patch:Partial<Plan>){
    if(draft)edit({options:draft.options.map(p=>({...p,...patch}))})
  }
  function update(game:Game,patch:Partial<Plan>){
    if(draft)edit({options:draft.options.map(p=>p.game===game?{...p,...patch}:p)})
  }
  function store(items:SavedSet[]){
    try{localStorage.setItem(key,JSON.stringify(items));setSets(items);setMessage('이 기기에 반영했어요.')}
    catch{setMessage('이 기기에서 저장할 수 없어요.')}
  }
  const showSettings=()=>{
    setDraft(draftFor(applied))
    setSelectedSet('')
    setSetName('')
    setMessage('')
    settings.current?.showModal()
  }
  function label(source:string){
    return source==='current'?title:packs.find(p=>p.id===source)?.label??'자료를 다시 선택하세요'
  }
  async function apply(){
    if(busy||!ready||session&&!await start(series))return
    setApplied(plan)
    settings.current?.close()
  }
  const route=session?[...new Set(active.map(gameOf))]:applied.map(p=>p.game)
  const cards=route.map(g=>{
    const rows=active.filter(q=>gameOf(q)===g)
    const seconds=new Set(rows.map(q=>q.kind==='buzzer'?0:q.seconds??20))
    const time=seconds.size===1&&rows[0].kind!=='buzzer'?rows[0].seconds??20:0
    return {game:g??'quiz' as const,label:label(applied.find(p=>p.game===g)?.source??'current'),count:rows.length,time}
  })
  return <>
    <PartyPlaza {...props} cards={cards} village={(active[0] as HostQuestion|undefined)?.villagePlan} ready={ready} settings={showSettings}
      openRoom={()=>void start(active,!!session)}/>
    <dialog className="cb-party-dialog" aria-label="게임 설정" ref={settings} onCancel={e=>{if(busy)e.preventDefault()}} onClose={()=>setDraft(null)}>
    <div className="party">
    <section className="party-panel">
      <div className="party-duration" aria-live="polite">예상 소요 시간 {timeText(series,village,props.players.length)}
        <small>입장·복습 제외 · 응답 속도에 따라 달라요. 마을은 {props.players.length||4}명 개인전 기준이에요.</small></div>
      <label>공통 출제 범위 · 선택한 게임 모두에 적용<select value={common} onChange={e=>shared({source:e.target.value,villageCount:undefined})}>
            {!common&&<option value="" disabled>기존 자료가 달라요. 공통 자료를 골라 주세요.</option>}
            <option value="current">현재 자료 · {title}</option>
            {common&&common!=='current'&&!packs.some(p=>p.id===common)&&<option value={common}>자료를 다시 선택하세요</option>}
            {(['word','sentence','grammar'] as const).map(kind=><optgroup key={kind} label={{word:'내 단어장',sentence:'문장 모음',grammar:'내 문법'}[kind]}>
              {packs.filter(p=>p.category===kind).map(p=><option key={p.id} value={p.id}>{p.label} ({p.count})</option>)}
            </optgroup>)}
          </select></label>

      <div className="party-row"><b>오늘의 게임</b>
        {plan.length===2&&<button disabled={busy} onClick={()=>edit({options:[...plan].reverse()})}>⇄ 순서 바꾸기</button>}
      </div>
      <div className="party-modes" role="group" aria-label="진행할 게임">
        {(['quiz','race','both'] as const).map(mode=>
          <button key={mode} type="button" disabled={busy} aria-pressed={draft?.mode===mode}
            onClick={()=>{if(draft?.mode!==mode)edit({mode})}}>
            {draft?.mode===mode&&<span aria-hidden="true">✓ </span>}{modes[mode]}
          </button>)}
      </div>
      {!props.preview&&<div className="party-row">
        <label><input type="checkbox" checked={!!plan[0].village} onChange={e=>shared({village:e.target.checked})}/> 영어 마을 대작전 이어서 하기 · 최대 6명</label>
        {plan[0].village&&<label>마을 문제 수<select value={plan[0].villageCount??0} onChange={e=>shared({villageCount:Number(e.target.value)})}>
          <option value={0}>{village?.mode===0?'단어 전체':'기본 10문제'}</option>
          {[5,10,15,20,30].filter(n=>!village?.word.length||n<=village.word[0].rows.length).map(n=><option key={n} value={n}>{n}문제</option>)}
        </select></label>}
      </div>}
      {plan[0].village&&(village?<p>마을 {village.questionCount??village.rounds*5}문제 · 순위는 별도 집계해요. 마을 시작 전에 팀과 진행 방식을 정해요.</p>:<p role="alert">마을에 쓸 수 있는 단어 2개 이상 또는 객관식·OX 자료를 골라 주세요.</p>)}
      <div className="party-grid">{plan.map(({game,count,seconds},i)=>{
        const total=series.filter(q=>gameOf(q)===game).length
        return <article key={game}>
          <div className={'party-art '+game}><b>{plan.length>1&&`${i+1} · `}{gameNames[game]}</b>
          </div>
          <div className="party-grid">
            <label>문제 수<select value={count} onChange={e=>update(game,{count:+e.target.value})}>
              {[1,2,3,4,5,6,8,10,12,20,0].map(n=><option key={n} value={n}>{n?n+'문제':'전체'}</option>)}
            </select></label>
            <label>제한 시간<select value={seconds} onChange={e=>update(game,{seconds:+e.target.value})}>
              {[0,8,10,12,15,20,30,45,60].map(n=><option key={n} value={n}>{n?n+'초':'문제별 기본'}</option>)}
            </select></label>
          </div>
          <p>{total?total+'문제 출제 · '+(game==='race'?'빠른 정답은 더 긴 부스터! 전원 응답 또는 시간 종료 시 다음 관문으로 자동 이동해요.':'부저는 선생님이 판정해요'):game==='quiz'?'출제 가능한 자료를 선택하세요':'객관식 또는 OX 문제가 있는 자료를 선택하세요'}</p>
        </article>
      })}</div>
      {library&&<details><summary>내 게임 세트 · 이 기기</summary>
        <div className="party-row">
          <select aria-label="내 게임 세트" value={selectedSet} onChange={e=>{
            const item=sets.find(s=>s.name===e.target.value)
            setSelectedSet(e.target.value);setSetName(e.target.value)
            if(item)setDraft(draftFor(item.plan))
          }}><option value="">세트 불러오기</option>{sets.map(s=><option key={s.name}>{s.name}</option>)}</select>
          <input placeholder="세트 이름" maxLength={40} value={setName} onChange={e=>setSetName(e.target.value)}/>
          <button disabled={!ready||!setName.trim()} onClick={()=>{
            const name=setName.trim()
            if(sets.some(s=>s.name===name)&&!confirm('같은 이름의 세트를 바꿀까요?'))return
            store([{name,plan},...sets.filter(s=>s.name!==name)]);setSelectedSet(name)
          }}>세트 저장</button>
          {selectedSet&&<button onClick={()=>{if(confirm('이 세트를 삭제할까요?')){store(sets.filter(s=>s.name!==selectedSet));setSelectedSet('')}}}>삭제</button>}
        </div><p>게임 순서와 설정을 저장해요. ‘현재 자료’는 열고 있는 수업의 자료를 사용해요.</p>
      </details>}
      {message&&<p role="status">{message}</p>}
      <p>QR 한 번으로 끝까지 · {plan.length===1&&plan[0].game==='quiz'&&plan[0].source==='current'?'문제별 설정 점수':'게임당 1,000점 만점'} · 속도 보너스 {speedBonus?'켜짐':'꺼짐'}</p>
      {error&&<p role="alert">{error}</p>}
      <div className="party-row">

        <button disabled={busy} onClick={()=>settings.current?.close()}>취소</button>
        <button className="party-start" disabled={!ready||busy} onClick={apply}>{busy?'적용 중…':'설정 적용'}</button>
      </div>
    </section>
    </div>
    </dialog>
  </>
}
