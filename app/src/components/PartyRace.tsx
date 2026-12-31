import {useEffect,useMemo,useRef,useState} from 'react'
import type {LiveSession,LivePlayer,LiveAnswer} from '../lib/liveQuiz'
import {isArea,gear} from '../lib/itemRace'
import type {ItemBoard} from '../lib/itemRaceLive'
import {useKartSound} from './BayPocket'
import {gameOf,raceRows} from '../lib/liveParty'

type Props={frozen?:boolean;board?:ItemBoard;session:LiveSession;players:LivePlayer[];answers:LiveAnswer[];deadline?:number;remaining:number|null;preview:boolean;passed:boolean}
export default function PartyRace({session,players,answers,remaining,preview,passed,board,deadline,frozen}:Props){
  const frame=useRef<HTMLIFrameElement>(null)
  const [ready,setReady]=useState(false)
  const [failed,setFailed]=useState(false)
  const [painted,setPainted]=useState(false)
  const {questions,q_index:index,phase}=session
  const question=questions[index]
  const first=questions.findIndex(q=>gameOf(q)==='race')
  const size=questions.filter(q=>gameOf(q)==='race').length
  const started=Date.parse(session.q_started_at!)
  const ms=(question.seconds||20)*1000
  const racers=useMemo(()=>raceRows(preview?[{id:'sample',nickname:'연습',joined_at:'',session_id:'preview'}]:players,answers,first,index,started,session.party_matches?.race),[players,answers,first,index,started,preview,session.party_matches])
  const leaders=board?board.cars.map(c=>({...c,score:Math.floor(c.distance),pickedAt:0,name:racers.find(r=>r.i===c.i)?.name??''})):racers.slice(0,16)
  useKartSound(board?.cars,!!board?.sound)
  const area=board?.cars.find(c=>isArea(c.incoming))?.incoming
  const lapStart=useRef(0)
  useEffect(()=>{
    lapStart.current=performance.now() - (phase==='question'?(remaining==null?Math.max(0,Date.now()-started):ms-remaining*1000):0)
    // Reset only on a question boundary so server refreshes never restart the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[index,phase,frozen])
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
    const cars=board?leaders:racers.slice(0,16).map((r,i)=>({...r,i:racers.length>16?i:r.i}))
    frame.current?.contentWindow?.postMessage({game:'race',frozen,id:session.id,me:-1,phase:'ask',passed,items:!!board,finishing:!!board?.finish,finishLeft:deadline!=null?deadline-Date.now():board?.finish?board.finish-Date.now():null,
      q:index-first,size:question.raceSeconds?0:size,ms,elapsed:performance.now()-lapStart.current,
      lanes:question.choices?.length,players:cars},location.origin)
  },[ready,racers,players,session.id,first,index,size,ms,remaining,passed,question.choices,board,deadline,frozen])
  return <div className="party-race">
    <div className="party-row">
      <b>{board?.finish?'결승 직선! 남은 아이템을 사용하세요':question.prompt}</b><span>{board?.finish?Math.max(0,Math.ceil((board.finish-Date.now())/1000))+'초':passed?'관문 통과':remaining==null?'전원 응답 대기':remaining+'초'} · {answers.filter(a=>a.q_index===index).length}명 응답</span>
    </div>
    <div className="party-track">
      {!failed&&!!racers.length&&<iframe ref={frame} onLoad={()=>setReady(true)} title="실시간 바닷가 경주" src="/live-party/track.html"/>}
      {failed&&<div className="party-fallback">{leaders.map(r=><div key={r.i} style={{paddingLeft:(board?Math.min(60,r.score/10):r.score/15)+'%'}}>🏎️ {r.name} {r.score}{board?' m':'점'}</div>)}</div>}
      {area&&<div className="bay-alert">전체 공격 · {gear[area][0]}!</div>}
      <aside>{racers.length>16&&<small>선두 16명</small>}{leaders.map(r=><div key={r.i}>{r.rank}위 {r.name} {board?Math.floor(r.score)+' m'+(board.cars.find(c=>c.i===r.i)?.slow?' ↓':r.boost?' 🚀':''):r.boost>0&&Date.now()-started<r.pickedAt+r.boost?'🚀 '+r.boost/1000+'초':''}</div>)}</aside>
    </div>
    <div className="party-options">{question.choices?.map((label,i)=><div key={i}>{i+1}. {label}</div>)}</div>
  </div>
}
