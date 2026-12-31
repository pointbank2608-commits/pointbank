import {lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react'
import type {ClassicPlan,VillageGame,VillagePlan} from '../../lib/lessonArcade'
import {createPortal} from 'react-dom'
import type {WordList} from '../../lib/types'
import {arcadeNames,arcadeWords,arcadePick,type ArcadeKind,type ArcadePlan} from '../../lib/lessonArcade'
import {getBank,topicName,areas,library} from '../grammar/practice/bank'
import {findTopics} from '../grammar/focus/catalog'
import {ArcadePlayer} from './ArcadePlayer'
import Thumb from '../../../scripts/english-arcade/Thumb'
import '../grammar/practice/island-setup.css'
import './arcade.css'

type Props={
 game:ArcadeKind; lists:WordList[]; initialList?:string
 plan?:ArcadePlan; apply:(plan:ArcadePlan)=>void
}
const Village=lazy(()=>import('./Village'))
export function ArcadeThumbnail({game}:{game:ArcadeKind}){
 if(game==='village'||game==='villageQr')return <span className="arcade-scene" style={{background:'url(/live-party/village-adventure.webp) center / cover',position:'relative'}}><b style={{position:'absolute',bottom:5,right:6,color:'white',background:'#15347e',borderRadius:14,padding:'3px 10px'}}>{game==='villageQr'?'QR 참여':'한 화면'}</b></span>
 return <span className={'arcade-scene arcade-'+game} aria-hidden="true"><Thumb memory={game==='memory'}/></span>
}
export function ArcadeButton(props:Props){
 const [open,set]=useState(false)
 const memory=props.game==='memory'
 const village=props.game==='village'||props.game==='villageQr'
 return <>
 {props.plan?<button type="button" className="island-trigger" onClick={()=>set(true)}>자료·게임 설정 변경</button>:
 <button type="button" className={'activity-card-main arcade-card '+props.game} onClick={()=>set(true)} data-activity-id={'arcade.'+props.game}>
  <span className="activity-card-label"><strong>{arcadeNames[props.game]}</strong></span>
  <ArcadeThumbnail game={props.game}/>
  <span className="activity-description">{village?(props.game==='villageQr'?'휴대폰 개인전 1~8명 · 팀전 최대 32명':'한 화면에서 함께 모험 · 1~4팀'):memory?'빛나는 순서 기억하기':'영어 퀴즈로 정상까지 · 2~4팀'}</span>
  <strong>내 단어장 · 문법 문제은행</strong>
 </button>}
 {open&&createPortal(village?<VillageDialog {...props} game={props.game as VillageGame} plan={props.plan as VillagePlan|undefined} close={()=>set(false)}/>:<Setup {...props} game={props.game as ClassicPlan['game']} plan={props.plan as ClassicPlan|undefined} close={()=>set(false)}/>,document.body)}
 </>
}
function VillageDialog({game,lists,plan,apply,close}:Props&{game:VillageGame;plan?:VillagePlan;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const d=dialog.current!;d.showModal();return()=>d.close()},[])
 return <dialog ref={dialog} className="village-dialog" aria-label={arcadeNames[game]} onCancel={close} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
  <header><b>{arcadeNames[game]}</b><span>{game==='villageQr'?'각자 QR로 입장한 뒤 개인전이나 팀전을 정해요.':'한 화면에서 차례로 조작해요. 남는 자리는 컴퓨터가 맡아요.'}</span><button type="button" onClick={close}>취소</button></header>
  <Suspense fallback={<p>게임판을 준비하고 있어요.</p>}><Village game={game} lists={lists} plan={plan} save={p=>{apply(p);close()}}/></Suspense>
 </dialog>
}
export function ArcadeEditor(props:Props&{plan:ArcadePlan}){
 const {plan}=props
 if('rounds' in plan)return <>
  <div className="island-editor"><ArcadeButton {...props}/><b>{plan.name} · {plan.coinGoal?'목표 '+plan.coinGoal+'코인':'1인당 '+(plan.questionCount??plan.rounds*5)+'문제'}{plan.estimatedTime&&' · 예상 시간 약 '+plan.estimatedTime}</b>
   <span>{plan.game==='villageQr'?'발표 시 QR 입장 · 미리보기는 한 화면으로 진행':'한 화면'} · {plan.humans}{plan.game==='villageQr'?'명':'팀'}</span></div>
  <div style={{height:'clamp(530px,65vh,880px)',borderRadius:18,overflow:'hidden'}}><ArcadePlayer key={JSON.stringify(plan)} plan={plan}/></div>
 </>
 return <>
 <div className="island-editor"><ArcadeButton {...props}/><b>{plan.name} · {plan.source.items.length}{plan.source.kind==='bank'?'문제':'단어'}</b>
  <span>{plan.game==='memory'?plan.goal+'단계':plan.teams+'팀'}</span></div>
 <div style={{height:'clamp(530px,65vh,880px)',borderRadius:18,overflow:'hidden'}}><ArcadePlayer plan={plan}/></div>
 </>
}
function Setup({game,lists,initialList,plan,close,apply}:Props&{plan?:ClassicPlan;game:ClassicPlan['game'];close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const d=dialog.current!;d.showModal();return()=>d.close()},[])
 const memory=game==='memory'
 const books=lists.filter(l=>l.kind!=='sentence')
 const [tab,change]=useState<'words'|'bank'|'saved'>(plan?'saved':books.length?'words':'bank')
 const [listId,setBook]=useState(plan?.source.kind==='words'?plan.source.listId:initialList??'')
 const [text,search]=useState('')
 const [area,filter]=useState('')
 const [topic,select]=useState(plan?.source.kind==='bank'?plan.source.items[0]?.topic??'':'')
 const [exclude,omit]=useState<Set<number>>(new Set())
 const [teams,setTeams]=useState(plan?.teams??2)
 const [goal,setGoal]=useState(plan?.goal??6)
 const [speed,setSpeed]=useState(plan?.speed??1400)
 const [mode,setMode]=useState(plan?.mode??'meaning')
 const matches=useMemo(()=>tab!=='bank'?[]:(text?findTopics(text):library).filter(t=>!area||t.id[0]===area),[text,area,tab])
 const found=books.filter(l=>(l.name+' '+(l.group_name??'')).toLowerCase().includes(text.trim().toLowerCase()))
 const list=found.find(l=>l.id===listId)??found[0]
 const topicId=matches.find(t=>t.id===topic)?.id??matches[0]?.id
 const source=useMemo(()=>{
  if(tab==='saved')return plan?.source
  if(tab==='words')return list?arcadeWords(list):undefined
  if(!topicId)return
  return {kind:'bank' as const,items:getBank().bank.filter(q=>q.topic===topicId).filter(arcadePick)}
 },[tab,plan,list,topicId])
 const name=tab==='saved'?plan?.name:tab==='words'?list?.name:topicId?topicName(topicId):''
 const words=source?.kind==='words'
 const count=source?.items.filter((_,i)=>!exclude.has(i)).length??0
 function clear(){omit(new Set())}
 function switchTab(t:typeof tab){change(t);search('');clear()}
 function save(){
  if(!source||!name||count<(words?4:1))return
  const selected=source.kind==='words'?{...source,items:source.items.filter((_,i)=>!exclude.has(i))}:
    {...source,items:source.items.filter((_,i)=>!exclude.has(i))}
  close()
  apply({version:1,game,source:selected,name,goal,speed,mode,teams})
 }
 return <dialog ref={dialog} className="island-setup arcade-setup" aria-label={arcadeNames[game]+' 설정'} onCancel={close}
  onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
  <div className="island-head"><h2>{arcadeNames[game]}</h2><button type="button" onClick={close}>취소</button></div>
  <div className="island-tags">
   {plan&&<button type="button" aria-pressed={tab==='saved'} onClick={()=>switchTab('saved')}>현재 수업 자료</button>}
   <button type="button" aria-pressed={tab==='words'} onClick={()=>switchTab('words')}>내 단어장</button>
   <button type="button" aria-pressed={tab==='bank'} onClick={()=>switchTab('bank')}>문법 문제은행</button>
  </div>
  {tab!=='saved'&&<div className="island-search">
   <input aria-label="자료 검색" value={text} placeholder={tab==='bank'?'문법 검색 · 예) can 부탁, 비교급':'단어장 이름 또는 그룹 검색'} onChange={e=>{search(e.target.value);clear()}}/>
   {tab==='bank'&&<select aria-label="문법 영역" value={area} onChange={e=>{filter(e.target.value);clear()}}>
    <option value="">모든 영역</option>{Object.entries(areas).map(([k,v])=><option key={k} value={k}>{v}</option>)}
   </select>}
   {tab==='words'?<select aria-label="단어장 선택" value={list?.id??''} onChange={e=>{setBook(e.target.value);clear()}}>
    {found.map(l=><option key={l.id} value={l.id}>{l.group_name?l.group_name+' / ':''}{l.name} ({l.items.length})</option>)}
   </select>:<select aria-label="문법 선택" value={topicId??''} onChange={e=>{select(e.target.value);clear()}}>
    {matches.map(t=><option key={t.id} value={t.id}>{topicName(t.id)}</option>)}
   </select>}
  </div>}
  <div className="island-bar">
   {memory?<><b>목표</b>{[4,6,10].map(n=><button key={n} type="button" aria-pressed={n===goal} onClick={()=>setGoal(n)}>{n}단계</button>)}
    <b>속도</b>{[1950,1400,970].map((n,i)=><button key={n} type="button" aria-pressed={n===speed} onClick={()=>setSpeed(n)}>{['천천히','보통','빠르게'][i]}</button>)}
    {words&&<><b>내 차례</b><button type="button" aria-pressed={mode==='meaning'} onClick={()=>setMode('meaning')}>뜻 보기</button><button type="button" aria-pressed={mode==='easy'} onClick={()=>setMode('easy')}>영어 보기</button></>}
   </>:<><b>참가 팀</b>{[2,3,4].map(n=><button key={n} type="button" aria-pressed={n===teams} onClick={()=>setTeams(n)}>{n}팀</button>)}</>}
  </div>
  {!source?<p role="alert">{tab==='words'&&!books.length?'현재 반에서 사용할 수 있는 단어장이 없어요. 내 자료에 단어장을 저장하거나 문법 문제은행을 선택하세요.':'검색 결과가 없어요. 검색어나 영역을 바꿔 주세요.'}</p>:<>
   <p>{words?(memory?'한 판마다 네 단어를 뽑아 순서대로 들려줘요.':'영어 단어에 맞는 뜻을 고르면 이동해요.'):
    (memory?'순서를 맞힐 때마다 문법 퀴즈가 한 문제씩 나와요.':'문법 퀴즈를 맞히면 주사위 눈만큼 이동해요.')}</p>
   {tab==='words'&&list&&list.items.length>source.items.length&&<p>영어나 뜻이 비었거나 중복된 항목 {list.items.length-source.items.length}개를 제외했어요.</p>}
   <div className="island-head"><b>{name} · {count} / {source.items.length}{words?'단어':'문제'}</b>
   <button type="button" onClick={()=>exclude.size?clear():omit(new Set(source.items.map((_,i)=>i)))}>{exclude.size?'모두 선택':'전체 해제'}</button></div>
   <div className="island-list">{source.items.map((item,i)=><label key={i}>
    <input type="checkbox" checked={!exclude.has(i)} onChange={()=>{const next=new Set(exclude);if(!next.delete(i))next.add(i);omit(next)}}/>
    {'word' in item?<span>{item.word}<small>{item.meaning}</small></span>:<span>{item.title}<small>{item.stem}</small><small>정답 · {item.answer}</small></span>}
   </label>)}</div>
   {count<(words?4:1)&&<p role="alert">{words?'서로 다른 영어와 뜻이 있는 단어가 4개 이상 필요해요.':'문제를 1개 이상 선택해 주세요.'}</p>}
  </>}
  <div className="island-head"><small>{words?'선택한 단어와 뜻':'그림 없이 풀 수 있는 선택형 문항과 해설'}을 수업에 저장해요.</small>
   <button className="island-apply" type="button" disabled={!name||count<(words?4:1)} onClick={save}>{plan?'변경 적용':'수업에 추가'}</button></div>
 </dialog>
}
