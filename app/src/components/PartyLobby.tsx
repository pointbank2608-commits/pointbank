import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import type {LiveQuestion,WordList} from '../lib/types'
import type {LivePlayer,LiveSession} from '../lib/liveQuiz'
import {convert} from '../lib/partyMaterials'
import {listMyGrammar,type SavedGrammar} from '../lib/myGrammar'
import {gameNames,gameOf,initialPlan,materialQuestions,prepareSeries,type Game,type Plan} from '../lib/liveParty'
import {attachVillage,makeVillage,timeText,type HostQuestion} from '../lib/partyVillage'
import './live-party.css'
import RaceSettings from './RaceSettings'
import PartyPlaza from './PartyPlaza'
import './party-settings.css'
import {useTranslation} from 'react-i18next'
import {buildContestQuestions,configuredContestQuestions,contestRoundNames} from '../lib/liveQuiz'
import {setGameSoundOn,useGameSoundOn} from '../lib/gameSfx'
import PartyQuizOptions,{validRounds} from './PartyQuizOptions'

export type PartyLibrary={owner:string;academy:string;lists:WordList[]}
type SetupProps={quizConfig?:import('../lib/types').GameTemplateConfig;library?:PartyLibrary;questions:LiveQuestion[];title:string;busy:boolean;preview:boolean;error:string|null;start:(questions:LiveQuestion[],replace?:boolean)=>Promise<boolean>;speedBonus:boolean}
type LobbyProps=SetupProps & {session:LiveSession|null;qr:string|null;players:LivePlayer[];next:()=>void;end:()=>void;kick:(p:LivePlayer)=>void}
type SavedSet={name:string;plan:Plan[]}
type StepProps={
  label:string; value:number; choices:number[]; shortcuts:number[]; unit:string; zero:string; change:(n:number)=>void
}
function StepChoice({label,value,choices,shortcuts,unit,zero,change}:StepProps){
  const steps=choices.filter(n=>n>0)
  const index=steps.indexOf(value)
  const visible=shortcuts.filter(n=>steps.includes(n))
  if(value&&!visible.includes(value)){
    if(visible.length>=3)visible.splice(1,1)
    visible.push(value)
    visible.sort((a,b)=>a-b)
  }
  return <div className="ps-row">
    <span>{label}</span>
    <div className="ps-options" role="group" aria-label={label}>
      <button className="ps-step" aria-label={label+' 줄이기'} disabled={index===0||!steps.length}
        onClick={()=>change(steps[index<0?steps.length-1:index-1])}>−</button>
      {[...visible,0].map(n=><button key={n} aria-pressed={value===n} onClick={()=>change(n)}>{n?n+unit:zero}</button>)}
      <button className="ps-step" aria-label={label+' 늘리기'} disabled={index===steps.length-1||!steps.length}
        onClick={()=>change(steps[index+1])}>＋</button>
    </div>
  </div>
}
const counts=Array.from({length:20},(_,i)=>i+1)
const times=[8,10,12,15,20,30,45,60]
type Draft={mode:Game|'both';options:Plan[]}
function draftFor(plan:Plan[]):Draft{
  return {
    mode:plan.length===1?plan[0].game:'both',
    options:[...plan,...initialPlan.filter(p=>!plan.some(item=>item.game===p.game)).map(p=>({...p,source:plan[0].source,village:plan[0].village,villageCount:plan[0].villageCount,villageReview:plan[0].villageReview,villageDuels:plan[0].villageDuels,villageRewards:plan[0].villageRewards}))]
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
  const [focus,setFocus]=useState<Game|'village'>('quiz')
  const [editing,setEditing]=useState(false)
  const sound=useGameSoundOn()
  const [draftSound,setDraftSound]=useState(sound)
  const {t}=useTranslation()
  const quiz=plan.find(p=>p.game==='quiz')
  const invalid=!validRounds(quiz?.rounds)
  const buildSeries=useCallback((plan:Plan[])=>{
    const sources=new Map([['current',questions]])
    for(const pack of packs) if(plan.some(p=>p.source===pack.id))sources.set(pack.id,materialQuestions(pack))
    const quiz=plan.find(p=>p.game==='quiz')
    let bank=quiz?.edits?configuredContestQuestions(quiz.edits,quiz.rounds):undefined
    if(quiz?.rounds&&!bank&&validRounds(quiz.rounds)){
      const list=library?.lists.find(l=>'my:'+(l.kind??'word')+':'+l.id===quiz.source)
      const cards=list?.items.map(item=>({...item,imageUrl:item.image_url}))??
        (quiz.source==='current'?props.quizConfig?.classroomSource?.cards:undefined)
      if(cards&&cards.length>=2){
        bank=buildContestQuestions(cards,contestRoundNames(t),quiz.rounds)
      }else{
        const pool=quiz.source==='current'?props.quizConfig?.liveQuestions??questions:sources.get(quiz.source)??[]
        bank=configuredContestQuestions(pool,quiz.rounds)
      }
    }
    const first=plan[0]
    const village=first.village?makeVillage(first,packs.find(p=>p.id===first.source),questions,title):undefined
    return attachVillage(prepareSeries(plan,sources,bank),plan,village)
  },[questions,packs,title,library?.lists,props.quizConfig,t])
  const active=useMemo(()=>session?.questions??buildSeries(applied),[session?.questions,buildSeries,applied])
  const series=useMemo(()=>plan===applied?active:buildSeries(plan),[active,applied,buildSeries,plan])
  const village=(series[0] as HostQuestion|undefined)?.villagePlan
  const common=plan.every(p=>p.source===plan[0].source)?plan[0].source:''
  const ready=(!plan.some(p=>p.game==="race")||props.players.length<=32)&&!invalid&&!editing&&(!draft||!!common)&&(!plan[0].village||(!props.preview&&props.players.length<=32))&&(!plan[0].village||!!village)&&plan.every(p=>series.some(q=>gameOf(q)===p.game))
  function edit(patch:Partial<Draft>){
    setDraft(current=>current?{...current,...patch}:current)
    setSelectedSet('')
  }
  function shared(patch:Partial<Plan>){
    if(draft)edit({options:draft.options.map(p=>({...p,...patch}))})
  }
  const rules=plan[0].villageRewards??{}
  function changeRules(patch:typeof rules){
    shared({villageRewards:{...rules,...patch}})
  }
  function update(game:Game,patch:Partial<Plan>){
    if(draft)edit({options:draft.options.map(p=>p.game===game?{...p,...patch}:p)})
  }
  function store(items:SavedSet[]){
    try{localStorage.setItem(key,JSON.stringify(items));setSets(items);setMessage('이 기기에 반영했어요.')}
    catch{setMessage('이 기기에서 저장할 수 없어요.')}
  }
  function openSettings(options:Plan[]){
    setFocus(options[0].game)
    setEditing(false)
    setDraftSound(sound)
    setDraft(draftFor(options))
    setSelectedSet('')
    setSetName('')
    setMessage('')
    settings.current?.showModal()
  }
  const showSettings=(game?:Game)=>{openSettings(applied);if(game)setFocus(game)}
  const activeVillage=(active[0] as HostQuestion|undefined)?.villagePlan
  async function toggleVillage(){
    if(busy||props.preview)return
    const options=applied.map(p=>({...p,village:!activeVillage}))
    // A restored room can predate shared materials. Let the teacher resolve
    // different or unavailable sources before changing the live question set.
    const updated=buildSeries(options)
    if(!options.every(p=>p.source===options[0].source&&updated.some(q=>gameOf(q)===p.game))||
       (!activeVillage&&!updated[0]?.villagePlan)){
      openSettings(options)
      return
    }
    if(session&&!await start(updated))return
    setApplied(options)
  }
  function choose(game:Game|'village'){
    if(!draft)return
    if(game==='village'){
      if(!plan[0].village)shared({village:true})
    }else if(!plan.some(p=>p.game===game))edit({mode:'both'})
    setFocus(game)
  }
  function remove(game:Game|'village'){
    if(game==='village')shared({village:false})
    else edit({mode:plan.find(p=>p.game!==game)!.game})
    if(focus===game)setFocus(plan.find(p=>p.game!==game)!.game)
  }
  useEffect(()=>{
    function show(event:Event){
      if(!busy&&!event.defaultPrevented&&!settings.current?.open){
        event.preventDefault()
        openSettings(applied)
      }
    }
    window.addEventListener('party:settings',show)
    return ()=>window.removeEventListener('party:settings',show)
  })
  function label(source:string){
    return source==='current'?title:packs.find(p=>p.id===source)?.label??'자료를 다시 선택하세요'
  }
  async function apply(){
    if(busy||!ready||session&&!await start(series))return
    if(draftSound!==sound)setGameSoundOn(draftSound)
    setApplied(plan)
    settings.current?.close()
  }
  const [duration,breakdown]=draft?timeText(series,village,props.players.length).split(' · '):[]
  const route=session?[...new Set(active.map(gameOf))]:applied.map(p=>p.game)
  const cards=route.map(g=>{
    const rows=active.filter(q=>gameOf(q)===g)
    const seconds=new Set(rows.map(q=>q.kind==='buzzer'?0:q.seconds??20))
    const time=seconds.size===1&&rows[0].kind!=='buzzer'?rows[0].seconds??20:0
    return {game:g??'quiz' as const,label:(g==='race'?(rows[0]?.round?.includes(' · 아이템전')?'아이템전 · ':'스피드전 · '):'')+label(applied.find(p=>p.game===g)?.source??'current'),count:rows.length,time,minutes:(rows[0]?.raceSeconds??0)/60,noLimit:g==='race'&&rows[0]?.seconds===0}
  })
  return <>
    <PartyPlaza {...props} cards={cards} village={activeVillage} toggleVillage={toggleVillage} ready={ready} settings={showSettings}
      openRoom={()=>void start(active,!!session)}/>
    <dialog className="cb-party-dialog" aria-label="게임 설정" ref={settings} onCancel={e=>{if(busy)e.preventDefault()}} onClose={()=>{setDraft(null);setEditing(false)}}>
      {draft&&<fieldset disabled={busy} className="ps-sheet">
        <div className="ps-main">
          <div className="ps-heading">
            <h2>게임 설정</h2>
            {plan.length===2&&<button disabled={editing} onClick={()=>edit({options:[...plan].reverse()})}>⇄ 순서 바꾸기</button>}
          </div>
          <div className="ps-picks" role="group" aria-label="오늘의 게임">
            {([...draft.options.map(p=>p.game),'village'] as const).map(game=>{
              const last=game==='village'
              const order=last?(plan[0].village?plan.length:-1):plan.findIndex(p=>p.game===game)
              const selected=order>=0
              const disabled=(last&&props.preview)||((last||game==='race')&&!selected&&props.players.length>32)
              const name=last?'영어 마을 대작전':gameNames[game]
              return <div key={game} className={'ps-tile '+game}>
                <button className="ps-cover" aria-pressed={focus===game} disabled={editing||disabled}
                  aria-label={name+(selected?' 설정':' 추가')} onClick={()=>choose(game)}>
                  <span aria-hidden="true">{selected?order+1:'＋'}</span>{name}
                </button>
                {selected&&(last||plan.length>1)&&<button className="ps-remove" disabled={editing} aria-label={name+' 빼기'} onClick={()=>remove(game)}>−</button>}
              </div>
            })}
          </div>
          <p>{props.preview?'마을은 QR 대회에서 추가할 수 있어요.':props.players.length>32?'32명을 넘으면 보카 대회만 선택할 수 있어요.':
            plan[0].village?'QR 한 번으로 마을까지 · 최대 32명 · 마을 순위는 별도 집계':'보카 대회나 레이싱을 하나 이상 선택하세요. 마을은 최대 32명이에요.'}</p>
          <label className="ps-source">공통 출제 범위
            <select disabled={editing} value={common} onChange={e=>shared({source:e.target.value,villageCount:undefined,rounds:undefined,edits:undefined})}>
              {!common&&<option value="" disabled>기존 자료가 달라요. 공통 자료를 골라 주세요.</option>}
              <option value="current">현재 자료 · {title}</option>
              {common&&common!=='current'&&!packs.some(p=>p.id===common)&&<option value={common}>자료를 다시 선택하세요</option>}
              {(['word','sentence','grammar'] as const).map(kind=><optgroup key={kind} label={{word:'내 단어장',sentence:'문장 모음',grammar:'내 문법'}[kind]}>
                {packs.filter(p=>p.category===kind).map(p=><option key={p.id} value={p.id}>{p.label} ({p.count})</option>)}
              </optgroup>)}
            </select>
          </label>
          {library&&<details><summary>내 게임 세트 · 이 기기</summary>
            <div className="ps-sets">
              <select disabled={editing} aria-label="내 게임 세트" value={selectedSet} onChange={e=>{
                const item=sets.find(s=>s.name===e.target.value)
                setSelectedSet(e.target.value);setSetName(e.target.value)
                if(item){setDraft(draftFor(item.plan));setFocus(item.plan[0].game)}
              }}><option value="">세트 불러오기</option>{sets.map(s=><option key={s.name}>{s.name}</option>)}</select>
              <input aria-label="세트 이름" placeholder="세트 이름" maxLength={40} value={setName} onChange={e=>setSetName(e.target.value)}/>
              <button disabled={!ready||!setName.trim()} onClick={()=>{
                const name=setName.trim()
                if(sets.some(s=>s.name===name)&&!confirm('같은 이름의 세트를 바꿀까요?'))return
                store([{name,plan},...sets.filter(s=>s.name!==name)]);setSelectedSet(name)
              }}>세트 저장</button>
              {selectedSet&&<button onClick={()=>{if(confirm('이 세트를 삭제할까요?')){store(sets.filter(s=>s.name!==selectedSet));setSelectedSet('')}}}>삭제</button>}
            </div><p>게임 순서와 설정을 저장해요. ‘현재 자료’는 열고 있는 수업의 자료를 사용해요.</p>
          </details>}
          {message&&<p role="status">{message}</p>}
        </div>
        <div className="ps-games" key={focus}>
          {plan.filter(p=>p.game===focus).map(({game,count,seconds,rounds,edits,bonus,items,raceSeconds})=>{
            const rows=series.filter(q=>gameOf(q)===game).map(q=>({...q,id:q.id.replace(/^quiz-/,''),round:q.round?.replace(/^보카 대회 · \d+\/\d+( · )?/,'').replace(/ · 다음은 영어 마을$/,'')}))
            const total=rows[0]?.racePool?.length??rows.length
            const current=common==='current'?props.quizConfig?.liveContestRounds:undefined
            return <section key={game} aria-label={gameNames[game]}>
              <h3><i>{plan.findIndex(p=>p.game===game)+1}</i>{gameNames[game]}<small>{total}문제 {raceSeconds?'순환':'출제'}</small></h3>
              {game==='race'&&<RaceSettings timed={!!raceSeconds} value={items} onChange={items=>update('race',{items})}/>}
              {game==='quiz'&&(rounds||edits)?
                <button className="ps-reset" disabled={editing} onClick={()=>{if(!edits||confirm('편집한 문제를 초기화할까요?'))update(game,{rounds:undefined,edits:undefined,count:4,seconds:0})}}>빠른 설정으로 초기화</button>:
                <>
                  {game==='race'&&<div className="ps-row"><span>종료 기준</span>
                    <div className="ps-options" role="group" aria-label="경기 종료 기준">
                      <button aria-pressed={!raceSeconds} onClick={()=>update(game,{raceSeconds:undefined})}>문제 수</button>
                      <button aria-pressed={!!raceSeconds} onClick={()=>update(game,{raceSeconds:raceSeconds||180})}>시간제</button>
                    </div>
                  </div>}
                  {game==='race'&&raceSeconds?<div className="ps-row"><span>경기 시간</span>
                    <div className="ps-options" role="group" aria-label="경기 시간">
                      {[1,3,5,10].map(m=><button key={m} aria-pressed={raceSeconds===60*m} onClick={()=>update(game,{raceSeconds:60*m})}>{m}분</button>)}
                    </div>
                  </div>:<StepChoice label="문제 수" value={count} choices={counts} shortcuts={[4,8,12]} unit="" zero="전체" change={count=>update(game,{count})}/>}
                  <StepChoice label={game==='race'?'문제당 시간':'제한 시간'} value={seconds} choices={times} shortcuts={[10,12,20]} unit="초" zero={game==='race'?'없음':'기본'} change={seconds=>update(game,{seconds})}/>
                  {game==='race'&&<p>{raceSeconds?'시간이 끝나면 즉시 결승! 선택한 자료를 한 바퀴 돌면 다시 출제해요. ':''}
                    {seconds?'모두 답하면 바로 다음 관문으로 이동해요.':raceSeconds?'경기 종료 전까지 전원 응답을 기다려요.':'모두 답할 때까지 기다려요. 예상 시간은 문제당 12초로 계산해요.'}
                    {!seconds&&' 선생님이 다음 관문으로 넘길 수도 있어요.'}</p>}
                </>}
              {!total&&<p role="alert">{game==='quiz'?'문제가 있는 라운드나 다른 자료를 선택하세요.':'객관식 또는 OX 문제가 있는 자료를 선택하세요.'}</p>}
              {game==='quiz'?<>
                <div className="ps-pairs">
                  <div className="ps-row" role="group" aria-label="속도 보너스"><span>속도 보너스</span>
                    <div className="ps-options">{[true,false].map(on=><button key={String(on)} aria-pressed={(bonus??speedBonus)===on} onClick={()=>update(game,{bonus:on})}>{on?'켜기':'끄기'}</button>)}</div>
                  </div>
                  <div className="ps-row" role="group" aria-label="효과음"><span>효과음</span>
                    <div className="ps-options">{[true,false].map(on=><button key={String(on)} aria-pressed={draftSound===on} onClick={()=>setDraftSound(on)}>{on?'켜기':'끄기'}</button>)}</div>
                  </div>
                </div>
                <p>{plan.length===2?'보카와 레이싱은 각각 1,000점 만점이에요. 라운드 점수 비율을 반영해요.':'라운드별 설정 점수로 진행해요.'}</p>
                <PartyQuizOptions questions={rows} bank={edits??rows} name={label(common)} rounds={rounds??current}
                  change={next=>update('quiz',{rounds:next,seconds:0,count:0})}
                  edit={items=>update('quiz',{edits:items,seconds:0,count:0})} editing={setEditing}/>
              </>:items?null:<p>정답을 빨리 맞힐수록 부스터가 길어져요.</p>}
            </section>
          })}
          {focus==='village'&&plan[0].village&&<section aria-label="영어 마을 대작전">
            <h3><i>{plan.length+1}</i>영어 마을 대작전<small>{village&&(village.questionCount??village.rounds*5)+'문제 · '}시작 전 팀 선택</small></h3>
            {village?<><StepChoice label="1인당" value={plan[0].villageCount||0}
              choices={[5,10,15,20,30].filter(n=>!village.word.length||n<=village.word[0].rows.length)}
              shortcuts={[5,10,15]} unit="" zero={village.mode===0?'전체':'기본'} change={villageCount=>shared({villageCount})}/>
              <div className="ps-pairs">
                <div role="group" aria-label="오답 복습" className="ps-row"><span>오답 복습</span>
                  <div className="ps-options">{[true,false].map(on=><button key={String(on)} aria-pressed={(plan[0].villageReview!==false)===on}
                    onClick={()=>shared({villageReview:on})}>{on?village.mode===0?'종료 후':'자동':'끄기'}</button>)}</div>
                </div>
                <div role="group" aria-label="같은 칸 대결" className="ps-row"><span>같은 칸 대결</span>
                  <div className="ps-options">{[true,false].map(on=><button key={String(on)} aria-pressed={(plan[0].villageDuels!==false)===on}
                    onClick={()=>shared({villageDuels:on})}>{on?'켜기':'끄기'}</button>)}</div>
                </div>
              </div>
              <div className="ps-row"><span>정답 보상</span><div className="ps-options" role="group" aria-label="정답 보상">
                {[true,false].map(on=><button key={String(on)} aria-pressed={(rules.differential!==false)===on}
                  onClick={()=>changeRules({differential:on})}>{on?'차등 지급':'동일 지급'}</button>)}
              </div></div>
              <p>{rules.differential===false?'정답당 3·5·8코인':'내 차례 3·5·8코인 / 다른 차례 1·2·3코인'}</p>
              <div className="ps-pairs">
                {([['supplies','아이템 추가 지급'],['draw','럭키드로우'],['streak','연속 정답'],['comeback','역전 보너스'],['music','배경음악']] as const).map(([key,label])=>
                  <div className="ps-row" key={key} role="group" aria-label={label}><span>{label}</span>
                    <div className="ps-options">{[true,false].map(on=><button key={String(on)}
                      disabled={key==='comeback'&&rules.draw===false}
                      aria-pressed={(rules[key]!==false)===on} onClick={()=>changeRules({[key]:on})}>{on?'켜기':'끄기'}</button>)}</div>
                  </div>)}
              </div>
              {rules.supplies!==false&&<p>쓸 수 있는 아이템이 2개 미만이면 내 차례에 1개 지급 · 선물 칸을 지나면 방패 1개까지</p>}
              {rules.draw!==false&&<>
                <div className="ps-row"><span>행운 게이지</span><div className="ps-options" role="group" aria-label="행운 게이지">
                  {([3,5,7] as const).map(n=><button key={n} aria-pressed={(rules.threshold??5)===n} onClick={()=>changeRules({threshold:n})}>{n}개</button>)}
                </div></div>
                <p>다른 팀 차례에 맞히면 행운 +1 · 다음 내 차례에 자동 추첨</p>
              </>}
            </>:<p role="alert">단어 2개 이상 또는 객관식·OX 자료를 선택하세요.</p>}
          </section>}
        </div>
        <div className="ps-summary">
          <div className="ps-clock" aria-live="polite">
            <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="12" cy="14" r="8"/><path d="M10 2h4M12 2v4M12 10v4l3 1M18 7l2-2"/></svg>
            예상 게임 시간<strong>{duration}</strong>
          </div>
          <p>{breakdown}</p>
          <p>{plan.some(p=>p.raceSeconds)?'레이싱은 설정한 시간만큼 진행 · 입장·복습 제외':'입장·복습 제외'}{village?' · 마을 '+(props.players.length>8?'8팀':(props.players.length||4)+'명 개인전')+' 기준':''}{plan.length===1&&plan[0].raceSeconds&&!village?'':' · 응답 속도에 따라 달라요.'}</p>
          {invalid&&<p role="alert">라운드별 문제 수, 시간, 점수를 확인하세요.</p>}
          {error&&<p role="alert">{error}</p>}
          <div className="ps-actions">
            <button onClick={()=>settings.current?.close()}>취소</button>
            <button className="ps-apply" disabled={!ready||busy} onClick={apply}>{busy?'적용 중…':'설정 적용'}</button>
          </div>
        </div>
      </fieldset>}
    </dialog>
  </>
}
