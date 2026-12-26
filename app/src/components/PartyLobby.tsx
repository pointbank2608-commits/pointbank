import {useEffect,useMemo,useState} from 'react'
import type {LiveQuestion,WordList} from '../lib/types'
import type {LivePlayer,LiveSession} from '../lib/liveQuiz'
import {liveJoinUrl} from '../lib/liveQuiz'
import {convert} from '../lib/partyMaterials'
import {listMyGrammar,type SavedGrammar} from '../lib/myGrammar'
import {gameNames,gameOf,initialPlan,materialQuestions,prepareSeries,type Plan} from '../lib/liveParty'
import './live-party.css'

export type PartyLibrary={owner:string;academy:string;lists:WordList[]}
type SetupProps={library?:PartyLibrary;questions:LiveQuestion[];title:string;busy:boolean;preview:boolean;error:string|null;start:(questions:LiveQuestion[])=>void;speedBonus:boolean}
type SavedSet={name:string;plan:Plan[]}
function readSets(key:string):SavedSet[]{
  try{return JSON.parse(localStorage.getItem(key)??'[]').filter((s:SavedSet)=>s.name&&s.plan?.length&&s.plan.every(p=>p.game==='quiz'||p.game==='race'))}
  catch{return []}
}

export function PartySetup({library,questions,title,busy,preview,error,start,speedBonus}:SetupProps){
  const [plan,setPlan]=useState(initialPlan)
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
  const series=useMemo(()=>{
    const sources=new Map([['current',questions]])
    for(const pack of packs) if(plan.some(p=>p.source===pack.id))sources.set(pack.id,materialQuestions(pack))
    return prepareSeries(plan,sources)
  },[questions,plan,packs])
  const ready=plan.every(p=>series.some(q=>gameOf(q)===p.game))
  function update(i:number,patch:Partial<Plan>){
    setPlan(plan.map((p,j)=>i===j?{...p,...patch}:p))
    setSelectedSet('')
  }
  function store(items:SavedSet[]){
    try{localStorage.setItem(key,JSON.stringify(items));setSets(items);setMessage('이 기기에 반영했어요.')}
    catch{setMessage('이 기기에서 저장할 수 없어요.')}
  }
  return <div className="party">
    <h2>온라인 참여 <strong>게임</strong></h2>
    <section className="party-panel">
      <div className="party-row"><b>오늘의 게임</b>
        {plan.length===2?<button onClick={()=>setPlan([...plan].reverse())}>⇄ 순서 바꾸기</button>:
          <button onClick={()=>setPlan([...plan,...initialPlan.filter(p=>p.game!==plan[0].game)])}>＋ {plan[0].game==='quiz'?'3D 레이싱':'보카 대회'}</button>}
      </div>
      <div className="party-grid">{plan.map(({game,source,count,seconds},i)=>{
        const total=series.filter(q=>gameOf(q)===game).length
        return <article key={game}>
          <div className={'party-art '+game}><b>{i+1} · {gameNames[game]}</b>
            {plan.length>1&&<button aria-label={gameNames[game]+' 빼기'} onClick={()=>setPlan(plan.filter(p=>p.game!==game))}>−</button>}
          </div>
          <label>출제 자료<select value={source} onChange={e=>update(i,{source:e.target.value})}>
            <option value="current">현재 자료 · {title}</option>
            {source!=='current'&&!packs.some(p=>p.id===source)&&<option value={source}>자료를 다시 선택하세요</option>}
            {(['word','sentence','grammar'] as const).map(kind=><optgroup key={kind} label={{word:'내 단어장',sentence:'문장 모음',grammar:'내 문법'}[kind]}>
              {packs.filter(p=>p.category===kind).map(p=><option key={p.id} value={p.id}>{p.label} ({p.count})</option>)}
            </optgroup>)}
          </select></label>
          <div className="party-grid">
            <label>문제 수<select value={count} onChange={e=>update(i,{count:+e.target.value})}>
              {[1,2,3,4,5,6,8,10,12,20,0].map(n=><option key={n} value={n}>{n?n+'문제':'전체'}</option>)}
            </select></label>
            <label>제한 시간<select value={seconds} onChange={e=>update(i,{seconds:+e.target.value})}>
              {[0,8,10,12,15,20,30,45,60].map(n=><option key={n} value={n}>{n?n+'초':'문제별 기본'}</option>)}
            </select></label>
          </div>
          <p>{total?total+'문제 출제 · '+(game==='race'?'정답이 빠를수록 부스터가 길어져요':'부저는 선생님이 판정해요'):game==='quiz'?'출제 가능한 자료를 선택하세요':'객관식 또는 OX 문제가 있는 자료를 선택하세요'}</p>
        </article>
      })}</div>
      {library&&<details><summary>내 게임 세트 · 이 기기</summary>
        <div className="party-row">
          <select aria-label="내 게임 세트" value={selectedSet} onChange={e=>{
            const item=sets.find(s=>s.name===e.target.value)
            setSelectedSet(e.target.value);setSetName(e.target.value)
            if(item)setPlan(item.plan)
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
      <button className="party-start" disabled={!ready||busy} onClick={()=>start(series)}>{preview?'대기실 미리보기':busy?'방을 열고 있어요…':'대회 열기 (QR 만들기)'}</button>
    </section>
  </div>
}

type LobbyProps={session:LiveSession;qr:string|null;players:LivePlayer[];preview:boolean;busy:boolean;error:string|null;next:()=>void;end:()=>void;kick:(p:LivePlayer)=>void}
export function PartyLobby({session,qr,players,preview,busy,error,next,end,kick}:LobbyProps){
  const [copied,setCopied]=useState('')
  const link=liveJoinUrl(session.code)
  const games=[...new Set(session.questions.map(gameOf))]
  return <div className="party">
    <h2>온라인 참여 <strong>게임</strong></h2>
    <div className="party-grid">
      <section className="party-panel">
        {preview?<><h3>대기실 미리보기</h3><p>실제 입장과 점수 저장 없이 진행해요.</p></>:<>
          <h3>QR로 입장하기</h3>
          {qr&&<img className="party-qr" src={qr} alt="학생 입장 QR 코드"/>}
          <div>입장 번호 <b className="party-code">{session.code}</b></div>
          <p>{liveJoinUrl('').replace(/\/$/,'')}</p>
          <div className="party-row"><a target="_blank" rel="noopener noreferrer" href={link}>학생 화면 열기 ↗</a>
          <button onClick={async()=>{try{await navigator.clipboard.writeText(link);setCopied('복사 완료')}catch{setCopied(link)}}}>{copied||'입장 주소 복사'}</button></div>
        </>}
      </section>
      <section className="party-panel">
        <div className="party-row"><b>참가 {players.length}명</b><button onClick={end}>대회 끝내기</button></div>
        <div className="party-guests">{players.map(p=><button key={p.id} aria-label={p.nickname+' 내보내기'} onClick={()=>kick(p)}>{p.nickname} ×</button>)}
        {!players.length&&<p>{preview?'선생님 화면으로 확인해 보세요.':'학생 입장을 기다리고 있어요.'}</p>}</div>
        {games.map((g,i)=><div key={i} className={'party-art '+g}><b>{i+1} · {g?gameNames[g]:session.title} · {session.questions.filter(q=>gameOf(q)===g).length}문제</b></div>)}
        <p>한 번 입장하면 다음 게임까지 자동으로 연결돼요.</p>
        {error&&<p role="alert">{error}</p>}
        <button className="party-start" disabled={busy||(!preview&&!players.length)} onClick={next}>게임 시작</button>
      </section>
    </div>
  </div>
}
