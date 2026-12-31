import {useEffect,useState,type CSSProperties} from 'react'
import {createPortal} from 'react-dom'
import {useGameWorkspace} from '../context/GameWorkspaceContext'
import {usePresenting} from '../context/LessonRunnerContext'
import {setGameSoundOn,useGameSoundOn} from '../lib/gameSfx'
import {liveJoinUrl,type LivePlayer,type LiveSession} from '../lib/liveQuiz'
import type {VillagePlan} from '../lib/lessonArcade'
import {gameNames,type Game} from '../lib/liveParty'
import './party-plaza.css'

const palette=['#ff3039','#1880fe','#ffb400','#7651f4','#00b97a','#ff52ad','#ff7417','#9cd923','#17cfe7','#cbd6e5']
type Props={
  controls?:React.ReactNode;
  session:LiveSession|null;qr:string|null;players:LivePlayer[];busy:boolean;preview:boolean
  villageAt?:number;village?:VillagePlan;toggleVillage:()=>void;ready:boolean;error:string|null;cards:{game:Game;count:number;time:number;label:string;minutes?:number;noLimit?:boolean}[]
  next:()=>void;end:()=>void;kick:(player:LivePlayer)=>void;settings:(game?:Game)=>void;openRoom:()=>void
}

export default function PartyPlaza({controls,session,qr,players,busy,preview,village,villageAt,toggleVillage,ready,error,cards,next,end,kick,settings,openRoom}:Props){
  const workspace=useGameWorkspace()
  const presenting=usePresenting()
  const sound=useGameSoundOn()
  const [full,setFull]=useState(document.fullscreenElement)
  const [notice,setNotice]=useState('')
  const standalone=!!session&&!!workspace?.playing&&!presenting&&!preview
  const live=!!session&&!preview
  const link=live?liveJoinUrl(session.code):''
  useEffect(()=>{
    const sync=()=>setFull(document.fullscreenElement)
    document.addEventListener('fullscreenchange',sync)
    return ()=>document.removeEventListener('fullscreenchange',sync)
  },[])
  useEffect(()=>setNotice(''),[link])
  async function fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{setNotice('브라우저의 전체 화면 기능을 사용해 주세요.')}
  }
  async function copy(){
    try{await navigator.clipboard.writeText(link);setNotice('입장 주소를 복사했어요.')}
    catch{setNotice(link)}
  }
  const seats=Math.max(10,players.length)
  const capacity=village||cards.some(c=>c.game==='race')?32:80
  const route:(Props['cards'][number]|null)[]=[...cards]
  route.splice(village?villageAt??cards.length:cards.length,0,null)
  const board=<div className={'cb-plaza'+(standalone?' live':'')}>
    <div className="pl-surface">
      <header>
        <div className="brand"><svg viewBox="0 0 40 28" aria-hidden="true"><path fill="#fff" stroke="#fff" d="M11 3Q5 3 3 12L1 21Q2 29 9 24L14 19H26L31 24Q38 29 39 21L37 12Q35 3 29 3Z"/><path stroke="#3945ae" strokeWidth="3.5" d="M8 12h8m-4-4v8"/><circle cx="26" cy="13" r="2.4" fill="#fd436f" stroke="none"/><circle cx="31" cy="9" r="2.4" fill="#04c7ae" stroke="none"/></svg> 수업뚝딱 <em>LIVE</em></div>
        <div className="tools">
          <button className="icon" aria-label={sound?'소리 끄기':'소리 켜기'} onClick={()=>setGameSoundOn(!sound)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path d={sound?'M16 9q3 3 0 6M19 6q6 6 0 12':'M16 9l6 6m0-6-6 6'}/></svg>
          </button>
          <button className="icon" aria-label={full?'전체 화면 닫기':'전체 화면'} onClick={fullscreen}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={full?'M8 3v5H3m13-5v5h5M8 21v-5H3m13 5v-5h5':'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5'}/></svg>
          </button>
        </div>
      </header>
      <div className="pl-lobby">
        <div className="plaza">
          <h1 className="partyTitle"><i aria-hidden="true"/>온라인 참여 <strong>게임</strong><i aria-hidden="true"/></h1>
          <div className="partyGrid">
            <section className="ticket">
              <h2><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V3H8M16 3H21V8M21 16V21H16M8 21H3V16M8 8h1v1H8zM15 8h1v1h-1zM8 15h1v1H8zM14 14h2v2"/></svg>{preview?'대기실 미리보기':'QR로 입장하기'}</h2>
              <div className="ticketBody">
                <div className="scan">
                  {!session?<button className="pl-qr-open" disabled={busy} onClick={ready?openRoom:()=>settings()}>
                    {!ready?'출제 자료 선택':preview?'대기실 미리보기':busy?'방을 열고 있어요…':'대회 열기 (QR 만들기)'}
                  </button>:preview?<p className="pl-preview">실제 입장과 점수 저장 없이 진행해요.</p>:qr?<img className="pl-qr" src={qr} alt="학생 입장 QR 코드"/>:<p role="status">QR 준비 중…</p>}
                </div>
                {live&&<div className="code"><span>입장 번호</span><b>{session.code}</b></div>}
                <p className="pl-instructions" role="status">{notice||(live?liveJoinUrl('').replace(/\/$/,''):preview?'선생님 화면으로 확인해 보세요.':'대회를 열면 입장 번호와 QR 코드가 나와요.')}</p>
                {live&&<div className="ticketLinks">
                  <button className="pl-network" onClick={copy}>입장 주소 복사</button>
                  <a target="_blank" rel="noopener noreferrer" href={link}>학생 화면 열기 <span aria-hidden="true">↗</span></a>
                </div>}
              </div>
            </section>
            <section className="partyDesk">
              <div className="pl-route" aria-label="오늘의 게임 순서">
                {route.map((card,i)=>{
                  if(!card)return <button key="village" type="button" className="routeItem village" aria-pressed={!!village}
                  aria-label={village?'영어 마을 대작전 빼기':'영어 마을 대작전 추가'}
                  disabled={busy||preview||(!village&&players.length>32)} onClick={toggleVillage}>
                  <span className="gameArt" aria-hidden="true"/>
                  <i aria-hidden="true">{village?i+1:'＋'}</i>
                  <span className="gameInfo">
                    <b>영어 마을 대작전</b>
                    <span title={village?.name}>{village?village.name:preview?'QR 대회에서 추가':'개인전 · 팀전'}</span>
                    <small>{village?(village.questionCount??village.rounds*5)+'문제 · 빼기':
                      preview||players.length>32?'최대 32명':'＋ 게임 추가 · 최대 32명'}</small>
                  </span>
                </button>
                  const {game,label,count,time,minutes,noLimit}=card
                  return <button type="button" key={game} className={'routeItem '+game}
                  disabled={busy} aria-label={gameNames[game]+' 설정 열기'} onClick={()=>settings(game)}>
                  <span className="gameArt" aria-hidden="true"/>
                  <i>{i+1}</i>
                  <span className="gameInfo"><b>{gameNames[game]}</b><span title={label}>{label}</span><small>{minutes?minutes+'분 경기':count+'문제'} · {noLimit?'문제당 무제한':time?time+'초':'문제별'}</small></span>
                </button>
                })}
              </div>
              <section className="guestPanel">
                <div className="line"><h2><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 6 0 0 1 14 0v2M16 3a4 4 0 0 1 0 8M18 14q4 1 4 7"/></svg>참가자 <span className="pl-joined" aria-live="polite">{players.length} / {capacity}</span></h2>
                {controls}{session&&<button className="pl-new" disabled={busy} onClick={()=>{if(!live||confirm('현재 방을 종료하고 새 입장 번호를 발급할까요? 참가자는 다시 입장해야 해요.'))openRoom()}}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10a9 9 0 1 1 2 8M3 3v7h7"/></svg>새 방 만들기</button>}</div>
                <div className="pl-roster">
                  {Array.from({length:seats},(_,i)=>{
                    const player=players[i]
                    return player?<div className="slot present" key={player.id}>
                      <i className="buddy" style={{'--color':palette[i%10]} as CSSProperties} aria-hidden="true"><b/></i>
                      <span title={player.nickname}>{player.nickname}</span>
                      <button aria-label={player.nickname+' 내보내기'} onClick={()=>kick(player)}>×</button>
                    </div>:<div className="slot empty" key={i} aria-label={i+1+'번 빈자리'}><i aria-hidden="true"/></div>
                  })}
                </div>
              </section>
              <div className="partyActions">
                <button className="pl-setup" disabled={busy} onClick={()=>settings()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h5m4 0h9M3 17h9m4 0h5"/><circle cx="10" cy="6" r="2.5"/><circle cx="14" cy="17" r="2.5"/></svg>게임 설정</button>
                <button className="pl-go" disabled={busy||!session||(!preview&&!players.length)||players.length>capacity} onClick={next}>{players.length>capacity?capacity+'명까지 참여 가능':session&&(preview||players.length)?(preview?'게임 시작':village&&villageAt===0?'영어 마을 시작':'개인전 · 팀전 선택'):'입장 대기 중'}</button>
              </div>
            </section>
          </div>
        </div>
        {error&&<p className="pl-hint" role="alert">{error}</p>}
        {session&&<button className="pl-end" disabled={busy} onClick={end}>대회 끝내기</button>}
      </div>
    </div>
  </div>
  return standalone?createPortal(board,full??document.body):board
}
