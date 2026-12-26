import {useEffect, useRef, useState} from 'react'
import type {LiveStudentState} from '../lib/liveQuiz'
import {driverGrid} from '../lib/liveParty'
import './driver-race.css'

type Props = {
  state: LiveStudentState
  now: number
  pending: number | null
  error: string | null
  onPick: (index: number) => void
}

export default function DriverRace({state,now,pending,error,onPick}: Props) {
  const frame=useRef<HTMLIFrameElement>(null)
  const [status,setStatus]=useState<'loading'|'ready'|'painted'|'failed'>('loading')
  const q=state.question!
  const options=q.choices!
  const mine=state.my_answer
  const reveal=state.phase==='reveal'
  const picked=mine?.choice ?? (reveal?null:pending)
  const ms=(q.seconds??20)*1000
  const started=Date.parse(state.started_at!)
  const elapsed=Number.isFinite(started)?Math.min(ms,Math.max(0,now-started)):0
  const seconds=Math.ceil((ms-elapsed)/1000)
  const grid=driverGrid(state)
  const long=options.some(c=>c.length>11)
  const connected=status==='ready'||status==='painted'
  useEffect(()=>{
    const receive=(e:MessageEvent)=>{
      if(e.origin!==location.origin || e.source!==frame.current?.contentWindow)return
      if(e.data==='track-painted')setStatus('painted')
      if(e.data==='track-error')setStatus('failed')
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[])
  useEffect(()=>{
    if(status==='painted'||status==='failed')return
    const timer=setTimeout(()=>setStatus('failed'),8000)
    return ()=>clearTimeout(timer)
  },[status])
  useEffect(()=>{
    if(!connected)return
    const {me,players,q,size,boost}=driverGrid(state)
    frame.current?.contentWindow?.postMessage({
      game:'race', id:'driver', me, players, q, size, pick:picked,
      phase:reveal?'reveal':'ask', questionMs:ms, ms:reveal?Math.max(2500,boost):ms,
      elapsed:reveal?0:elapsed, lanes:options.length
    },location.origin)
  },[connected,state,picked,ms,options.length,reveal,elapsed])

  return <main className="driver-race">
    <header>
      <strong>{state.nickname}</strong>
      <span>3D 레이싱　{grid.q+1} / {grid.size}</span>
      <b>{state.score.toLocaleString()}점</b>
    </header>
    <div className="driver-view">
      {status!=='failed'&&<iframe title="내 카트에서 보는 바닷가 경주" tabIndex={-1} ref={frame}
        src="/live-party/track.html?driver" onLoad={()=>setStatus('ready')}/>}
      {status!=='painted'&&<div className="driver-road" aria-label="간편 경주 화면">
        <div className="driver-kart" style={{left:picked==null?'50%':(picked+.5)*100/options.length+'%'}}>
          <span>{grid.me+1}</span>
        </div>
      </div>}
      <div className="driver-hud">
        <b>{grid.place==null?'내 카트':grid.place+'위 / '+state.players+'명'}</b>
        {reveal?<b>정답 공개</b>:<b data-urgent={seconds<=5}>{seconds}초</b>}
      </div>
      {!reveal && <div className="driver-clock"><div style={{width:100-elapsed/ms*100+'%'}}/></div>}
    </div>
    <section className="driver-panel">
      <div className="driver-status" aria-live="polite" data-result={reveal?(mine?.correct?'win':'miss'):''}>
        {error || (reveal
          ? !mine?'미응답 · 정답을 확인해요':mine.correct?'정답!  +'+(mine.points??0)+'점'+(grid.boost?'　부스터 '+grid.boost/1000+'초':''):'아쉬워요! 정답을 확인해요'
          : mine?'답을 냈어요 · 정답 공개 대기 중':pending!=null?'답을 보내는 중…':seconds?'정답을 눌러 차선을 골라요':'시간 종료')}
      </div>
      <h1>{q.prompt}</h1>
      <div className="driver-options" data-long={long}>
        {options.map((value,i)=><button key={i} type="button" onClick={()=>onPick(i)}
          disabled={reveal||picked!=null||!seconds} aria-pressed={picked===i}
          data-correct={reveal&&i===q.correctIndex} data-wrong={reveal&&i===picked&&!mine?.correct}>
          <b>{i+1}</b>
          <span>{reveal&&i===q.correctIndex?'정답 · ':reveal&&i===picked?'내 답 · ':''}{value}</span>
        </button>)}
      </div>
    </section>
  </main>
}
