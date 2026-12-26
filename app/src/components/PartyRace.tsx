import {useEffect,useMemo,useRef,useState} from 'react'
import type {LiveSession,LivePlayer,LiveAnswer} from '../lib/liveQuiz'
import {gameOf,raceRows} from '../lib/liveParty'

type Props={session:LiveSession;players:LivePlayer[];answers:LiveAnswer[];remaining:number;preview:boolean}
export default function PartyRace({session,players,answers,remaining,preview}:Props){
  const frame=useRef<HTMLIFrameElement>(null)
  const [ready,setReady]=useState(false)
  const [failed,setFailed]=useState(false)
  const [painted,setPainted]=useState(false)
  const {questions,q_index:index,phase}=session
  const question=questions[index]
  const first=questions.findIndex(q=>gameOf(q)==='race')
  const size=questions.filter(q=>gameOf(q)==='race').length
  const started=Date.parse(session.q_started_at!)
  const ms=(question.seconds??20)*1000
  const revealed=phase==='reveal'
  const racers=useMemo(()=>raceRows(preview?[{id:'sample',nickname:'연습',joined_at:'',session_id:'preview'}]:players,answers,first,index,started),[players,answers,first,index,started,preview])
  const leaders=racers.slice(0,10)
  const lapStart=useRef(0)
  useEffect(()=>{
    lapStart.current=performance.now() - (phase==='question'?(ms-remaining*1000):0)
    // Reset only on a question boundary so server refreshes never restart the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[index,phase])
  useEffect(()=>{
    const receive=(e:MessageEvent)=>{
      if(e.origin!==location.origin||e.source!==frame.current?.contentWindow)return
      if(e.data==='track-error')setFailed(true)
      if(e.data==='track-painted')setPainted(true)
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[])
  useEffect(()=>{
    if(painted||!racers.length)return
    const timer=window.setTimeout(()=>setFailed(true),8000)
    return ()=>clearTimeout(timer)
  },[painted,racers.length])
  useEffect(()=>{
    if(!ready||!racers.length)return
    const cars=racers.slice(0,10).map((r,i)=>({...r,i:players.length>10?i:r.i,
      lane:revealed?answers.find(a=>a.player_id===players[r.i]?.id&&a.q_index===index)?.choice:null}))
    frame.current?.contentWindow?.postMessage({game:'race',id:session.id,me:-1,phase:revealed?'reveal':'ask',
      q:index-first,size,questionMs:ms,ms:revealed?2500:ms,elapsed:revealed?performance.now()-lapStart.current:Math.min(ms,performance.now()-lapStart.current),
      lanes:question.choices?.length,players:cars},location.origin)
  },[ready,racers,players,session.id,first,index,size,ms,started,preview,remaining,revealed,answers,question.choices])
  return <div className="party-race">
    <div className="party-row">
      <b>{question.prompt}</b><span>{revealed?'정답 공개':remaining+'초'} · {racers.filter(p=>p.ready).length}명 응답</span>
    </div>
    <div className="party-track">
      {!failed&&!!racers.length&&<iframe ref={frame} onLoad={()=>setReady(true)} title="실시간 바닷가 경주" src="/live-party/track.html"/>}
      {failed&&<div className="party-fallback">{leaders.map(r=><div key={r.i} style={{paddingLeft:(r.score/15)+'%'}}>🏎️ {r.name} {r.score}점</div>)}</div>}
      <aside>{players.length>10&&<small>선두 10명</small>}{leaders.map(r=><div key={r.i}>{r.rank}위 {r.name} {r.boost>0?'🚀 '+r.boost/1000+'초':''}</div>)}</aside>
    </div>
    <div className="party-options">{question.choices?.map((label,i)=><div key={i} data-right={revealed&&question.correctIndex===i}>{i+1}. {label}</div>)}</div>
  </div>
}
