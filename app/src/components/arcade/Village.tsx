import {useEffect,useRef,useState} from 'react'
import QRCode from 'qrcode'
import {useAuth} from '../../context/AuthContext'
import {arcadeNames,readyArcade,type VillageGame,type VillagePlan} from '../../lib/lessonArcade'
import type {WordList} from '../../lib/types'
import {listMyGrammar} from '../../lib/myGrammar'
import {randomTicket,seatChannel,type RemoteView} from '../../lib/villageRemote'
import type {IslandCue} from '../grammar/practice/island'
import './village.css'

type Props={game:VillageGame; plan?:VillagePlan; present?:boolean; cue?:IslandCue; lists?:WordList[]; save?:(plan:VillagePlan)=>void}
type Board={
 bind(options:Props&{qr:boolean;fullscreen:()=>void;connect:(n:number)=>void;disconnect:()=>void;materials?:(k:string)=>Promise<unknown[]>}):void
 state(i:number):RemoteView|undefined
 press(i:number,step:number,index:number):void
 cast():void
}
type Seat={ticket:string;online:boolean;joined:boolean}

function Invite({seat,i}:{seat:Seat;i:number}){
 const url=location.origin+'/join/village#'+seat.ticket
 const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
 const [qr,setQr]=useState('')
 useEffect(()=>{if(!local)void QRCode.toDataURL(url,{width:420,margin:4}).then(setQr)},[url,local])
 return <section>
  <b>{i+1}P</b>
  {seat.online?<a href={url} target="_blank" rel="noreferrer">
   {qr&&<img src={qr} alt={i+1+'P QR 코드'}/>}
   {local?'이 기기에서 학생 화면 열기':'학생 화면 열기'}
  </a>:<p>실시간 연결 중…</p>}
  <strong>{seat.joined?'✓ 입장 완료':'입장 대기'}</strong>
 </section>
}

function Lobby({size,board,onCancel}:{size:number;board:Board;onCancel:()=>void}){
 const [seats,setSeats]=useState<Seat[]>([])
 const [playing,play]=useState(false)
 const [slow,setSlow]=useState(false)
 useEffect(()=>{
  const timer=setTimeout(()=>setSlow(true),8000)
  const tickets=Array.from({length:size},()=>({ticket:randomTicket(),online:false,joined:false}))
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
    if(device&&device!==msg.device){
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
    if(device)link.send({type:'view',device,closed:true})
    link.close()
   }
  })
  return ()=>{clearTimeout(timer);release.forEach(close=>close())}
 },[size,board])
 if(playing)return null
 const ready=seats.length===size&&seats.every(s=>s.online&&s.joined)
 return <div className="village-lobby">
  <h2>영어 마을 대작전</h2>
  <p>{['localhost','127.0.0.1','[::1]'].includes(location.hostname)?'로컬 테스트 주소예요. 휴대폰용 QR은 휴대폰에서 접속 가능한 주소로 열면 표시돼요.':'한 팀에 한 대씩, 각자 자기 번호의 QR을 찍어 주세요.'}</p>
  <div>{seats.map((s,i)=><Invite key={s.ticket} seat={s} i={i}/>)}</div>
  {slow&&seats.some(s=>!s.online)&&<p role="alert">실시간 연결을 확인해 주세요. 설정으로 돌아가 다시 열 수 있어요.</p>}
  <footer><button onClick={onCancel}>설정으로</button><button disabled={!ready} onClick={()=>{board.cast();play(true)}}>캐릭터 고르기 · {seats.filter(s=>s.joined).length}/{size}</button></footer>
 </div>
}

export default function Village(props:Props){
 const {profile}=useAuth()
 const board=useRef<Board|null>(null)
 const [size,setSize]=useState(0)
 const [error,fail]=useState('')
 const {plan,game,present,save,lists}=props
 if(plan&&!readyArcade(plan))return <p role="alert">게임 설정에서 자료와 문제 수를 다시 선택해 주세요.</p>
 return <div className="village-frame">
  <iframe title={arcadeNames[game]} src="/village-party.html" allowFullScreen onLoad={e=>{
   const api=(e.currentTarget.contentWindow as (Window&{villageBoard?:Board})|null)?.villageBoard
   if(!api){fail('3D 게임판을 열지 못했어요. 브라우저의 그래픽 가속을 확인해 주세요.');return}
   board.current=api
   const wrapper=e.currentTarget.parentElement!
   api.bind({
    ...props,qr:game==='villageQr'&&Boolean(save||present),
    fullscreen:()=>{void (document.fullscreenElement?document.exitFullscreen():wrapper.requestFullscreen()).catch(()=>{})},
    connect:setSize,disconnect:()=>setSize(0),
    materials:save?async kind=>{
     if(kind==='word')return (lists??[]).filter(l=>l.kind!=='sentence')
     if(!profile?.academy_id)throw Error('선생님 계정으로 로그인해 주세요.')
     return listMyGrammar(profile.academy_id,profile.id)
    }:undefined
   })
  }}/>
  {error&&<div className="village-lobby" role="alert">{error}</div>}
  {size>0&&board.current&&<Lobby size={size} board={board.current} onCancel={()=>setSize(0)}/>}
 </div>
}
