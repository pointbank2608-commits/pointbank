import {createPortal} from 'react-dom'
import {useEffect,useRef,useState} from 'react'
import {supabase} from '../lib/supabase'
import type {LivePause,LivePlayer,LiveSession} from '../lib/liveQuiz'
import type {HostQuestion} from '../lib/partyVillage'
import './party-pause.css'

type Request={id:string;name:string;pin:string}
type Report=LivePause & {server_now:string;seat_version:number;offline:string[];pending:Request[];session?:LiveSession}
type Action='pause'|'resume'|'approve'|'reject'
type Props={room:LiveSession|null;players:LivePlayer[];busy:boolean;qr:string|null;playing:boolean
  apply:(row:LiveSession,at:number)=>void}

// Both devices use the server's resume instant, including a reconnect mid-countdown.
export function usePauseClock(room:LivePause|null,offset:number){
  const [,tick]=useState(0)
  const count=room?.resume_at?Math.max(0,Math.ceil((Date.parse(room.resume_at)-Date.now()-offset)/1000)):0
  const counting=count>0
  useEffect(()=>{
    if(!counting)return
    const timer=setInterval(()=>tick(x=>x+1),100)
    return ()=>clearInterval(timer)
  },[counting])
  return {count,frozen:!!room?.paused_at||counting}
}

export function usePartyPause({room,players,busy,qr,playing,apply}:Props){
  const id=room?.id
  const mode=(room?.questions[0] as HostQuestion)?.partyPlan?.[0]?.pauseMode??'notify'
  const [report,setReport]=useState<Report>()
  const [offset,setOffset]=useState(0)
  const [working,setWorking]=useState(false)
  const [notice,warn]=useState('')
  const [manage,setManage]=useState(false)
  const {count,frozen}=usePauseClock(room,offset)
  const lock=useRef(false)
  const serial=useRef(0)
  const seen=useRef(new Set<string>())
  const current=useRef(room)
  current.current=room
  useEffect(()=>{
    setReport(undefined);setManage(false);warn('');seen.current.clear()
    if(!id)return
    let disposed=false,reading=false
    async function read(){
      if(disposed||reading||lock.current)return
      reading=true
      const n=serial.current
      try{
        const {data,error}=await supabase.rpc('live_party_control',{p_session:id})
        if(disposed||lock.current||n!==serial.current)return
        if(error)throw error
        const status=data as Report
        setReport(status)
        const row=current.current
        if(row&&(status.paused_at!==row.paused_at||status.resume_at!==row.resume_at||status.seat_version!==row.seat_version)){
          // Recover a lost response or an action in a second teacher window.
          const query=await supabase.from('live_sessions').select('*').eq('id',id).single()
          if(disposed||lock.current||n!==serial.current||!query.data)return
          setOffset(Date.parse(status.server_now)-Date.now())
          apply(query.data as LiveSession,Date.parse(status.server_now))
        }
        warn(old=>old==='연결 상태 확인 중…'?'':old)
      }catch{if(!disposed)warn('연결 상태 확인 중…')}
      finally{reading=false}
    }
    void read()
    const timer=setInterval(read,2500)
    return ()=>{disposed=true;clearInterval(timer)}
  },[id])

  async function act(action:Action,request?:string){
    if(!room||lock.current||busy)return
    lock.current=true;serial.current++;setWorking(true);warn('')
    try{
      const {data,error}=await supabase.rpc('live_party_control',{p_session:room.id,p_action:action,
        p_request:request??null,p_index:room.q_index,p_phase:room.phase})
      if(current.current?.id!==id)return
      if(error)throw error
      const info=data as Report
      setReport(info)
      if(action==='resume'||action==='pause')setManage(false)
      const at=Date.parse(info.server_now)
      setOffset(at-Date.now())
      if(info.session)apply(info.session,at)
      if(action==='resume')seen.current=new Set(info.offline)
    }catch{warn('변경을 확인하지 못했어요. 연결 상태를 확인하고 다시 눌러 주세요.')}
    finally{setWorking(false);lock.current=false}
  }

  const lost=players.filter(p=>report?.offline.includes(p.id))
  const pending=report?.pending??[]
  useEffect(()=>{
    if(!playing||mode!=='auto'||!report||busy||working||frozen||notice)return
    const known=seen.current
    for(const key of known)if(!report.offline.includes(key))known.delete(key)
    if(lost.some(p=>!known.has(p.id)))void act('pause')
  },[playing,mode,report,working,busy,frozen,notice,players])
  useEffect(()=>{
    if(!id)return
    const pause=(e:Event)=>{
      e.preventDefault()
      if(playing&&!frozen)void act('pause')
      else if(!playing)setManage(true)
    }
    window.addEventListener('party:pause',pause)
    return ()=>window.removeEventListener('party:pause',pause)
  })
  const dialog=useRef<HTMLDialogElement>(null)
  const open=frozen||manage
  useEffect(()=>{
    const d=dialog.current
    if(!d)return
    if(open&&!d.open)d.showModal()
    if(!open&&d.open)d.close()
  })
  const disabled=busy||working
  const alerts=mode!=='manual'&&lost.length>0
  const controls=room?<div className="party-pause-tools">
    {playing&&<button type="button" className="pp-stop" disabled={disabled||frozen} onClick={()=>act('pause')}>Ⅱ 일시정지</button>}
    <button type="button" className="pp-status" data-alert={!!pending.length||alerts} onClick={()=>setManage(true)}>
      {pending.length?'재입장 요청 '+pending.length:alerts?(lost.length===1?lost[0].nickname:lost.length+'명')+' 연결 끊김':'참가자 · 재입장'}
    </button>
    {notice&&!open&&<span role="alert">{notice}</span>}
    {createPortal(<dialog ref={dialog} aria-label="참가자 연결과 재입장" className="party-pause-panel"
      onCancel={e=>{e.preventDefault();if(!frozen)setManage(false)}}>
      {count>0?<div className="pp-count" role="status">곧 다시 시작해요<strong>{count}</strong></div>:<>
        <header><h2>{frozen?'게임 일시정지':'참가자 · 재입장'}</h2>
          <b>{report?(players.length-lost.length)+' / '+players.length+'명 연결':'연결 확인 중'}</b></header>
        {pending.length>0&&<section className="pp-requests">
          <b>학생 휴대폰의 확인 번호를 대조해 주세요.</b>
          <p>승인하면 이전 기기의 연결이 해제돼요.</p>
          {pending.map(p=><div key={p.id}><strong>{p.name} · {p.pin}</strong>
            <button disabled={disabled} onClick={()=>act('reject',p.id)}>거절</button>
            <button disabled={disabled} onClick={()=>act('approve',p.id)}>승인</button></div>)}
        </section>}
        <div className="pp-layout">
          <section>{qr&&<img src={qr} alt="재입장 QR 코드"/>}<strong>{room.code}</strong>
            <p>같은 기기는 QR로 바로 복귀해요. 다른 기기는 재입장 후 기존 닉네임을 입력하세요.</p></section>
          <div className="pp-players">{players.map(p=><div key={p.id} data-lost={report?.offline.includes(p.id)}>
            <b>{p.nickname}</b><small>{!report?'확인 중':report.offline.includes(p.id)?'연결 끊김':'연결됨'}</small></div>)}</div>
        </div>
        {notice&&<p role="alert">{notice}</p>}
        <footer>
          {!frozen&&<button onClick={()=>setManage(false)}>닫기</button>}
          {playing&&!frozen&&<button disabled={disabled} onClick={()=>act('pause')}>일시정지</button>}
          {frozen&&<button disabled={disabled} onClick={()=>act('resume')}>▶ {lost.length?'현재 인원으로 ':''}계속하기 · 3초 후 시작</button>}
        </footer>
      </>}
    </dialog>,document.body)}
  </div>:null
  return {controls,frozen,working}
}
