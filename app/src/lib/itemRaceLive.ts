import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {linkedSeat} from './villageRemote'
import type {LiveSession,LivePlayer,LiveAnswer} from './liveQuiz'
import type {HostQuestion} from './partyVillage'
import {advance,award,createRace,defaults,driverView,finishMs,grid,marker,useItem,type Race,type View,type Grid} from './itemRace'

// Each seat uses its existing QR ticket. No answer, name or join credential is broadcast.
type Message={hello:true}|{id:number;left:number}|{view:View}
function connect(ticket:string,receive:(packet:Message)=>void,onReady:()=>void){
  const ch=supabase.channel('bay-items-'+ticket)
  let ready=false
  ch.on('broadcast',{event:'kart'},({payload})=>{if(ready&&payload&&typeof payload==='object')receive(payload)})
    .subscribe(status=>{ready=status==='SUBSCRIBED';if(ready)onReady()})
  return {send(payload:Message){if(ready)void ch.send({type:'broadcast',event:'kart',payload}).catch(()=>{})},
    close(){ready=false;void supabase.removeChannel(ch)}}
}
type Link=ReturnType<typeof connect>
export function useDriverItems(token:string|null,enabled:boolean){
  const [view,setView]=useState<View>()
  const channel=useRef<Link|null>(null)
  useEffect(()=>{
    setView(undefined)
    if(!token||!enabled)return
    let gone=false,latest=0,heard=0
    const hello=()=>channel.current?.send({hello:true})
    void linkedSeat(token).then(ticket=>{
      if(gone)return
      channel.current=connect(ticket,p=>{
        if('view' in p&&p.view?.at>=latest){
          latest=p.view.at;heard=Date.now()
          setView(p.view)
        }
      },hello)
    })
    const poll=setInterval(()=>{if(Date.now()-heard>3500)hello()},2500)
    window.addEventListener('online',hello)
    document.addEventListener('visibilitychange',hello)
    return ()=>{gone=true;clearInterval(poll);window.removeEventListener('online',hello)
      document.removeEventListener('visibilitychange',hello);channel.current?.close();channel.current=null}
  },[token,enabled])
  return {view,fire:(id:number,left:number)=>channel.current?.send({id,left})}
}

type Board={sound:boolean;id:string;cars:Grid;finish:number;done:boolean}
export function useItemBoard(session:LiveSession|null,players:LivePlayer[],answers:LiveAnswer[],finishing:boolean,preview:boolean,deadline?:number,frozen=false){
  const first=session?.questions.findIndex(q=>q.round?.startsWith('3D 레이싱 · ')&&q.round.includes(marker))??-1
  const plan=(session?.questions[0] as HostQuestion)?.partyPlan?.find(p=>p.game==='race')
  const id=session&&first>=0&&session.q_index>=first&&!preview?session.id:''
  // Simulation time excludes all pauses and countdowns. Deadlines inside
  // the race, including in-flight attacks and inventory, use this same clock.
  const timerState=useRef({frozen,held:0})
  timerState.current={frozen,held:session?.held_ms??0}
  const gameTime=()=>Date.now()-timerState.current.held
  const [board,setBoard]=useState<Board>()
  const backup=useRef<{id:string;roster:string;race:Race}|null>(null)
  const ref=useRef<Race|null>(null)
  const notify=useRef(()=>{})
  const notifySeat=useRef((_i:number)=>{})
  const roster=players.map(p=>p.id).join(',')
  const match=session?.party_matches?.race
  useEffect(()=>{
    if(!id||!roster)return
    const ids=roster.split(',')
    const seats=ids.map((key,i)=>match?.mode!=='solo'&&match?.teams[key]?match.teams[key]-1:i)
    const key='bay:v1:'+id
    let r=createRace(seats,{...defaults,...plan?.items},gameTime())
    try{
      const saved=JSON.parse(sessionStorage.getItem(key)||'null')
      if(saved?.roster===roster)r=saved.race
    }catch{/* Storage can be disabled on a shared display. */}
    if(backup.current?.id===id&&backup.current.roster===roster)r=backup.current.race
    backup.current={id,roster,race:r}
    if(deadline&&!r.finish)r.finish=deadline-timerState.current.held
    ref.current=r
    let closed=false,last=0,lastSave=0,dirty=true,finished=false
    const links:Link[]=[]
    const send=(i:number)=>links[i]?.send({view:driverView(r,i)})
    const save=()=>{try{sessionStorage.setItem(key,JSON.stringify({race:r,roster}))}catch{/* optional */}}
    notifySeat.current=send
    notify.current=()=>{dirty=true;save()}
    let lastImpact=0
    const tick=()=>{
      const now=gameTime()
      if(finished||timerState.current.frozen)return
      advance(r,now)
      const impact=Math.max(...r.cars.map(c=>c.hit?.at??0))
      if(impact>lastImpact){lastImpact=impact;dirty=true}
      setBoard({sound:r.rules.sound,id,cars:grid(r),finish:deadline||!r.finish?0:r.finish+timerState.current.held,done:r.done})
      if(r.done||now-last>950||(dirty&&now-last>=400)){
        links.forEach((_,i)=>send(i));dirty=false;last=now
      }
      if(r.done||now-lastSave>=1500){save();lastSave=now}
      finished=r.done
    }
    tick()
    const timer=setInterval(tick,125)
    async function open(){
      const {data,error}=await supabase.from('live_players').select('id,token').eq('session_id',id).in('id',ids)
      if(error||data?.length!==ids.length)throw Error('seat list unavailable')
      const tickets=await Promise.all(ids.map(key=>linkedSeat(data.find(row=>row.id===key)!.token)))
      if(closed)return
      tickets.forEach((ticket,i)=>{
        links[i]=connect(ticket,p=>{
          if(closed)return
          if('hello' in p)return send(i)
          if(timerState.current.frozen||!('id' in p)||!Number.isInteger(p.id))return
          advance(r,gameTime())
          const item=r.drivers[i].bag.find(b=>b.id===p.id)
          if(item&&item.left===p.left&&useItem(r,i,p.id))notify.current()
          send(i)
        },()=>send(i))
      })
    }
    let retry:ReturnType<typeof setTimeout>
    const attempt=()=>void open().catch(()=>{if(!closed)retry=setTimeout(attempt,2500)})
    attempt()
    return ()=>{closed=true;clearTimeout(retry);clearInterval(timer);save();links.forEach(l=>l.close());ref.current=null}
  },[id,roster,session?.seat_version])
  useEffect(()=>{
    const r=ref.current
    if(!r||r.done||!session||frozen)return
    const last=session.questions.findLastIndex(q=>q.round?.startsWith('3D 레이싱 · '))
    const gate=Math.min(session.q_index,last)
    const ids=roster.split(',')
    let changed=false
    advance(r,gameTime())
    for(const a of answers){
      if(a.session_id!==id||a.q_index<first||a.q_index>gate)continue
      const i=ids.indexOf(a.player_id)
      if(i<0||r.drivers[i].gate>=a.q_index)continue
      award(r,i,a.q_index,!!a.correct)
      if(a.correct)notifySeat.current(i)
      changed=true
    }
    if(!r.finish&&(finishing||session.q_index>last||session.phase==='final'||session.phase==='leaderboard')){
      r.finish=r.time+(finishing?finishMs:1);changed=true
    }
    if(changed)notify.current()
  },[id,roster,answers,first,session,finishing,frozen])
  return board?.id===id?board:undefined
}
export type ItemBoard=ReturnType<typeof useItemBoard>
