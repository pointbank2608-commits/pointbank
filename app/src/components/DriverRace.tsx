import {useEffect, useRef, useState} from 'react'
import type {LiveStudentState} from '../lib/liveQuiz'
import BayPocket,{armEffects,type KartControls} from './BayPocket'
import {driverGrid,raceClock,clockText} from '../lib/liveParty'
import './driver-race.css'

type Props = {
  kart?:KartControls
  state: LiveStudentState
  now: number
  pending: number | null
  error: string | null
  onPick: (index: number) => void
}

export default function DriverRace({state,now,pending,error,onPick,kart}: Props) {
  const frame=useRef<HTMLIFrameElement>(null)
  const [status,setStatus]=useState<'loading'|'ready'|'painted'|'failed'>('loading')
  const [art,setArt]=useState<string[]>([])
  const v=kart?.view
  const [received,setReceived]=useState(()=>Date.now())
  useEffect(()=>{setReceived(Date.now())},[v])
  const age=Math.max(0,Date.now()-received)
  const own=v?.cars.find(r=>r.i===v.me)
  const q=state.question!
  const options=q.choices!
  const mine=state.my_answer
  const picked=mine?.choice ?? pending
  const ms=(q.seconds||20)*1000
  const started=Date.parse(state.started_at!)
  const elapsed=Number.isFinite(started)?Math.min(ms,Math.max(0,now-started)):0
  const {gate:seconds,left,expired}=raceClock(q,Number.isFinite(started)?started:now,now)
  const grid=driverGrid(state)
  const passed=!!mine || expired || state.phase!=='question'
  const boosting=kart?!!own&&own.boost>age&&!own.slow:grid.boost>0 && now-started<(state.race?.pickedMs??0)+grid.boost
  const long=options.some(c=>c.length>11)
  const connected=status==='ready'||status==='painted'
  useEffect(()=>{
    const receive=(e:MessageEvent)=>{
      if(e.origin!==location.origin || e.source!==frame.current?.contentWindow)return
      if(e.data?.art&&Array.isArray(e.data.art))setArt(e.data.art)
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
    const {me,players,q:gateIndex,size}=grid
    frame.current?.contentWindow?.postMessage({
      game:'race', id:'driver', me:v?.me??me, players:v?.cars??players, q:gateIndex, size, pick:picked,
      items:!!kart, snapshotAge:age, finishing:left!=null?left===0:!!v?.finish,finishLeft:q.raceEndsAt?q.raceEndsAt-now:v?.finish?v.finish-v.at-age:null,
      phase:'ask', passed, ms, elapsed, lanes:options.length
    },location.origin)
  },[connected,state,picked,ms,options.length,passed,elapsed,v,!!kart,left])

  return <main className="driver-race" onPointerDown={kart?armEffects:undefined}>
    <header>
      <strong>{state.nickname}</strong>
      <span>{kart?'아이템전':'3D 레이싱'}　{left!=null?'경기 '+clockText(left):grid.q+1+' / '+grid.size}</span>
      <b>{kart?(state.team?state.team.number+'팀 ':'')+Math.floor(own?.distance??0)+' m':(state.team?state.team.number+'팀 '+state.team.score:state.score.toLocaleString())+'점'}</b>
    </header>
    <div className="driver-view">
      {boosting&&<div aria-hidden="true" className="bay-stream"/>}
      {status!=='failed'&&<iframe title="내 카트에서 보는 바닷가 경주" tabIndex={-1} ref={frame}
        src="/live-party/track.html?driver" onLoad={()=>setStatus('ready')}/>}
      {status!=='painted'&&<div className="driver-road" data-boost={boosting} aria-label="간편 경주 화면">
        <div className="driver-kart" style={{left:picked==null?'50%':(picked+.5)*100/options.length+'%'}}>
          <span>{grid.me+1}</span>
        </div>
      </div>}
      <div className="driver-hud">
        <b>{kart?(own?own.rank+'위 / '+v!.cars.length:'준비 중'):grid.place==null?'내 카트':grid.place+'위 / '+(state.team?state.team.count+'팀':state.players+'명')}</b>
        {boosting?<b className="driver-boost">🚀 {kart?'부스터!':'부스터 '+grid.boost/1000+'초'}</b>:
          !passed&&<b data-urgent={seconds!=null&&seconds<=5}>{seconds==null?(left==null?'시간 제한 없음':'문제당 제한 없음'):seconds+'초'}</b>}
      </div>
      {kart&&<BayPocket kart={kart} art={art}/>}
      {!passed && seconds!=null && <div className="driver-clock"><div style={{width:100-elapsed/ms*100+'%'}}/></div>}
    </div>
    <section className="driver-panel">
      <div className="driver-status" aria-live="polite" data-result={boosting?'win':''}>
        {left===0?'경기 종료!':v?.finish&&left==null?'결승까지 '+Math.max(0,Math.ceil((v.finish-v.at-age)/1000))+'초 · 남은 아이템을 사용하세요':kart&&mine?(mine.correct?'정답! 부스터 발동':'그대로 달려요!'):mine?.correct ? (boosting?'부스터 발동! ':'관문 통과 ')+'+'+(mine.points??0)+'점'
          : passed?'그대로 달려요!':error || (pending!=null?'관문 진입 중…':'답을 눌러 관문을 골라요')}
      </div>
      <h1>{q.prompt}</h1>
      <div className="driver-options" data-long={long}>
        {options.map((value,i)=><button key={i} type="button" onClick={()=>onPick(i)}
          disabled={passed||picked!=null} aria-pressed={picked===i}>
          <b>{i+1}</b>
          <span>{value}</span>
        </button>)}
      </div>
    </section>
  </main>
}
