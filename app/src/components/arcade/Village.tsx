import {useEffect,useRef,useState} from 'react'
import {fetchAllWordLists} from '../../lib/api'
import {isGameSoundOn} from '../../lib/gameSfx'
import QRCode from 'qrcode'
import {useAuth} from '../../context/AuthContext'
import {arcadeNames,readyArcade,type VillageGame,type VillagePlan} from '../../lib/lessonArcade'
import type {WordList} from '../../lib/types'
import {listMyGrammar} from '../../lib/myGrammar'
import {randomTicket,seatChannel,type RemoteView} from '../../lib/villageRemote'
import type {IslandCue} from '../grammar/practice/island'
import './village.css'

export type Guest={id:string;ticket:string;nickname:string;team?:number}
type Props={frozen?:boolean;standalone?:boolean;guests?:Guest[];game:VillageGame; plan?:VillagePlan; present?:boolean; cue?:IslandCue; lists?:WordList[]; save?:(plan:VillagePlan)=>void}
type Board={
 freeze?:(value:boolean)=>void
 bind(options:Props&{sound:boolean;linked:boolean;qr:boolean;fullscreen:()=>void;connect:(n:number)=>void;disconnect:()=>void;materials?:(k:string)=>Promise<unknown[]>}):void
 state(i:number):RemoteView|undefined
 press(i:number,step:number,index:number):void
 cast(seats:number[],asTeams:boolean):boolean
 duration(n:number):string
}
type Seat={ticket:string;online:boolean;joined:boolean}

function Invite({seat,i,guest,children}:{seat:Seat;i:number;guest?:Guest;children:React.ReactNode}){
 const url=location.origin+'/join/village#'+seat.ticket
 const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
 const [qr,setQr]=useState('')
 useEffect(()=>{if(!guest&&!local)void QRCode.toDataURL(url,{width:420,margin:4}).then(setQr)},[url,local,guest])
 return <section>
  <b>{i+1}P</b>
  {guest?<span>{guest.nickname}</span>:seat.online?<a href={url} target="_blank" rel="noreferrer">
   {qr&&<img src={qr} alt={i+1+'P QR 코드'}/>}
   {local?'이 기기에서 학생 화면 열기':'학생 화면 열기'}
  </a>:<p>실시간 연결 중…</p>}
  <strong>{seat.joined?'✓ 입장 완료':'입장 대기'}</strong>{children}
 </section>
}

function Lobby({size,board,onCancel,guests}:{guests?:Guest[];size:number;board:Board;onCancel:()=>void}){
 const [seats,setSeats]=useState<Seat[]>([])
 const [playing,play]=useState(false)
 const previous=guests?.every(g=>g.team)?guests.map(g=>g.team!-1):null
 const [mode,setMode]=useState<'solo'|'manual'|'random'>(previous?'manual':size>8?'random':'solo')
 const [count,setCount]=useState(previous?new Set(previous).size:Math.max(2,Math.ceil(size/4)))
 const [teams,setTeams]=useState(()=>previous??assignment(count,size>8))
 function assignment(n:number,random:boolean){
   const result=Array.from({length:size},(_,i)=>i%n)
   if(random)for(let i=size-1;i>0;i--){
     const j=Math.floor(Math.random()*(i+1))
     ;[result[i],result[j]]=[result[j],result[i]]
   }
   return result
 }
 function distribute(n:number,random:boolean){
   setTeams(assignment(n,random))
   setCount(n)
 }
 const solo=mode==='solo'
 const valid=solo?size<=8:new Set(teams).size===count
 const [slow,setSlow]=useState(false)
 useEffect(()=>{
  const timer=setTimeout(()=>setSlow(true),8000)
  const tickets=Array.from({length:size},(_,i)=>({ticket:guests?.[i].ticket??randomTicket(),online:false,joined:false}))
  setSeats(tickets)
  const update=(i:number,patch:Partial<Seat>)=>setSeats(old=>old.map((s,j)=>i===j?{...s,...patch}:s))
  const release=tickets.map(({ticket},i)=>{
   let device='',last='',lastSeen=0,joined=false
   const publish=(force=false)=>{
    if(!device)return
    const view=board.state(i)
    const json=JSON.stringify(view)||''
    if(force||last!==json){
     last=json
     link.send({type:'view',device,view})
    }
   }
   const link=seatChannel(ticket,msg=>{
    if(msg.type!=='hello'&&msg.type!=='press')return
    if(device&&device!==msg.device&&(!guests||msg.type!=='hello')){
     if(msg.type==='hello')link.send({type:'view',device:msg.device,busy:true})
     return
    }
    if(msg.type==='hello'){
     device=msg.device
     lastSeen=Date.now()
     if(!joined){joined=true;update(i,{joined:true})}
    }else if(device)board.press(i,msg.step,msg.index)
    publish(true)
   },online=>{update(i,{online});if(online)publish(true)})
   const loop=setInterval(()=>{
    if(joined&&Date.now()-lastSeen>15000){joined=false;update(i,{joined:false})}
    if(joined)publish()
   },180)
   return ()=>{
    clearInterval(loop)
    if(device&&!guests)link.send({type:'view',device,closed:true})
    link.close()
   }
  })
  return ()=>{clearTimeout(timer);release.forEach(close=>close())}
 },[size,board,guests])
 if(playing)return null
 const ready=valid&&seats.length===size&&seats.every(s=>s.online&&s.joined)
 return <div className="village-lobby">
  <h2>영어 마을 대작전</h2>
  <p>{guests?'입장한 휴대폰에서 자동으로 연결돼요.':'한 사람당 한 대씩, 자기 번호의 QR로 입장해 주세요.'} · 예상 {board.duration(solo?size:count)}</p>
  {size>=2&&<nav aria-label="경기 방식">
   <button disabled={size>8} aria-pressed={solo} onClick={()=>setMode('solo')}>개인전{size>8&&" (최대 8명)"}</button>
   <button aria-pressed={mode==='manual'} onClick={()=>setMode('manual')}>수동 팀전</button>
   <button aria-pressed={mode==='random'} onClick={()=>{setMode('random');distribute(count,true)}}>{mode==='random'?'랜덤 팀전 ↻ 다시 섞기':'랜덤 팀전'}</button>
   {previous&&<button onClick={()=>{setMode('manual');setCount(new Set(previous).size);setTeams(previous)}}>이전 팀 불러오기</button>}
   {!solo&&size>=3&&Array.from({length:Math.min(8,size)-1},(_,i)=>i+2).map(n=><button key={n} aria-pressed={count===n} onClick={()=>distribute(n,mode==='random')}>{n}팀</button>)}
  </nav>}
  {!solo&&<p>번호순으로 매 라운드 조작을 교대해요. 각자 답하고 최다 득표로 결정해요. 동점이면 조작자 우선!</p>}
  <div className={size>4?'many':''}>{seats.map((s,i)=><Invite key={i} seat={s} i={i} guest={guests?.[i]}>
    {!solo&&(mode==='manual'?<select aria-label={i+1+'P 소속 팀'} value={teams[i]} onChange={e=>setTeams(teams.map((t,j)=>j===i?Number(e.target.value):t))}>
      {Array.from({length:count},(_,t)=><option key={t} value={t}>{t+1}팀</option>)}
    </select>:<b>{teams[i]+1}팀</b>)}
  </Invite>)}</div>
  {!valid&&<p role="alert">빈 팀에 한 명 이상 배정해 주세요.</p>}
  {slow&&seats.some(s=>!s.online)&&<p role="alert">실시간 연결을 확인해 주세요. 설정으로 돌아가 다시 열 수 있어요.</p>}
  <footer><button onClick={onCancel}>설정으로</button><button disabled={!ready} onClick={()=>{if(board.cast(solo?seats.map((_,i)=>i):teams,!solo))play(true)}}>캐릭터 고르기 · {seats.filter(s=>s.joined).length}/{size}</button></footer>
 </div>
}

export default function Village(props:Props){
 const {profile}=useAuth()
 const board=useRef<Board|null>(null)
 const [size,setSize]=useState(0)
 const [error,fail]=useState('')
 const {plan,game,present,save,lists,guests}=props
 useEffect(()=>{board.current?.freeze?.(!!props.frozen)},[props.frozen])
 if(plan&&!readyArcade(plan))return <p role="alert">게임 설정에서 자료와 문제 수를 다시 선택해 주세요.</p>
 return <div className="village-frame">
  <iframe title={arcadeNames[game]} src="/village-party.html" allowFullScreen onLoad={e=>{
   const api=(e.currentTarget.contentWindow as (Window&{villageBoard?:Board})|null)?.villageBoard
   if(!api){fail('3D 게임판을 열지 못했어요. 브라우저의 그래픽 가속을 확인해 주세요.');return}
   board.current=api
   api.freeze?.(!!props.frozen)
   const wrapper=e.currentTarget.parentElement!
   api.bind({
    plan,game,present,save,sound:isGameSoundOn(),cue:props.cue,linked:!!guests,qr:game==='villageQr'&&Boolean(save||present),
    fullscreen:()=>{void (document.fullscreenElement?document.exitFullscreen():(guests?document.documentElement:wrapper).requestFullscreen()).catch(()=>{})},
    connect:setSize,disconnect:()=>setSize(0),
    materials:(save||props.standalone)?async kind=>{
     if(props.standalone&&kind==='word'&&profile?.academy_id)return fetchAllWordLists(profile.academy_id,'word')
     if(kind==='word')return (lists??[]).filter(l=>l.kind!=='sentence')
     if(!profile?.academy_id)throw Error('선생님 계정으로 로그인해 주세요.')
     return listMyGrammar(profile.academy_id,profile.id)
    }:undefined
   })
  }}/>
  {error&&<div className="village-lobby" role="alert">{error}</div>}
  {size>0&&board.current&&<Lobby size={size} guests={guests} board={board.current} onCancel={()=>setSize(0)}/>}
 </div>
}
