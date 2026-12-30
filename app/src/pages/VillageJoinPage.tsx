import {useEffect,useRef,useState} from 'react'
import {randomTicket,seatChannel,type RemoteView} from '../lib/villageRemote'
import '../components/arcade/village.css'

const heroes=['🐰 토끼','🐻 곰돌이','🐱 냥이','🐼 판다','🐶 멍이','🐲 아기용','🐥 삐약이','🦄 유니콘']
export default function VillageJoinPage({ticket=location.hash.slice(1),waiting}:{ticket?:string;waiting?:React.ReactNode}){
 const linked=!!waiting
 const [view,show]=useState<RemoteView>()
 const [notice,note]=useState('입장하고 있어요…')
 const [send,bind]=useState<(i:number,step:number)=>void>()
 useEffect(()=>{
  if(!/^[0-9a-f]{32}$/.test(ticket)){note('선생님 화면의 QR을 다시 찍어 주세요.');return}
  const key='village-seat-'+ticket
  const device=sessionStorage.getItem(key)||randomTicket()
  sessionStorage.setItem(key,device)
  let last=Date.now(),stopped=false
  const ping=()=>{if(!stopped)channel.send({type:'hello',device})}
  const channel=seatChannel(ticket,p=>{
   if(stopped||p.type!=='view'||p.device!==device)return
   last=Date.now()
   if(p.closed&&linked){show(undefined);return}
   if(p.closed||p.busy){
    stopped=true;show(undefined)
    note(p.closed?'이 게임방이 닫혔어요.':'이미 다른 학생이 입장했어요. 다른 번호를 골라 주세요.')
    return
   }
   show(p.view)
   note(p.view?'':'입장 완료! 선생님이 캐릭터 선택을 열면 시작해요.')
  },online=>{if(online)ping()})
  bind(()=>(index:number,step:number)=>channel.send({type:'press',device,index,step}))
  const timer=setInterval(()=>{
   if(stopped)return
   if(Date.now()-last>10000){show(undefined);note('게임판과 다시 연결 중이에요. 방이 바뀌었다면 새 QR을 찍어 주세요.')}
   ping()
  },3500)
  document.addEventListener('visibilitychange',ping)
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',ping);channel.close()}
 },[ticket,linked])
 const effect=view?.effect
 const lastBuzz=useRef<string>('')
 useEffect(()=>{
   if(!effect||document.hidden||!navigator.vibrate||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
   const id=ticket+'-'+view?.step
   if(lastBuzz.current===id)return
   lastBuzz.current=id
   navigator.vibrate(effect.kind==='hit'?[70,45,105]:effect.kind==='danger'?[32,55,32]:25)
 },[effect,view?.step,ticket])
 if(!view&&waiting)return <>{waiting}</>
 return <main className="village-phone">
  <header>수업뚝딱 · 영어 마을 대작전</header>
  {view?<section>
   <div><b>{view.seat}P {view.team&&'· '+view.team+'팀 '} {view.hero!=null&&heroes[view.hero]}</b><b>{['ready','lobby'].includes(view.phase)?'준비 중':view.coinGoal?view.points+' / '+view.coinGoal+'코인':view.turn+' / '+view.total+'문제 · '+view.points+'코인'}</b></div>
   {view.controller&&<p>이번 조작 · {view.controller}P</p>}
   {effect&&<aside key={view.step} role="status" className={'village-signal '+effect.kind}>
    {effect.icon} {effect.label}
    {!!effect.coins&&<strong>{effect.coins>0?'+':''}{effect.coins} 코인</strong>}
   </aside>}
   <h1>{view.prompt}</h1>
   <article>{view.buttons.map((label,i)=><button key={view.step+'-'+i} disabled={!label} onClick={()=>send?.(i,view.step)}>
    {view.phase==='ready'?heroes[i]+(!label?' ✓':''):label}
   </button>)}</article>
   {view.phase==='ready'&&view.hero!=null&&view.buttons.length>0&&<p>선택 완료! 시작 전까지 바꿀 수 있어요.</p>}
  </section>:<h1 role="status">{notice}</h1>}
 </main>
}
