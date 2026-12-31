import {useState} from 'react'
import {allocateTeams,gameNames,type Game,type PartyMatch} from '../lib/liveParty'
import type {LivePlayer} from '../lib/liveQuiz'

type Props={
  itemRace?:boolean;game:Game; players:LivePlayer[]; previous?:PartyMatch; busy:boolean; error:string|null
  cancel:()=>void; start:(match:PartyMatch)=>void
}

export default function PartyFormation({itemRace,game,players,previous,busy,error,cancel,start}:Props){
  const total=players.length
  const limit=game==='race'?16:80
  const reuse=previous&&previous.mode!=='solo'&&players.every(p=>previous.teams[p.id])
  const roster=players.map(p=>p.id).join()
  const [known,setKnown]=useState(roster)
  const [mode,setMode]=useState<PartyMatch['mode']>(reuse?'manual':total>limit?'random':'solo')
  const [size,setSize]=useState(reuse?Math.max(...Object.values(previous.teams)):Math.min(8,Math.max(2,Math.ceil(total/4))))
  const [assigned,setAssigned]=useState(()=>reuse?previous.teams:allocateTeams(players,size))
  // Keep manual choices on a late join. Only rebalance automatic teams.
  if(roster!==known){
    setKnown(roster)
    if(total>limit&&mode==='solo')mix(size)
    else if(total<2)setMode('solo')
    else if(mode==='random')mix(Math.min(total,size))
  }
  const solo=mode==='solo'
  const count=Math.max(2,Math.min(size,total))
  const teams=Object.fromEntries(players.map((p,i)=>[p.id,solo?0:assigned[p.id]<=count?assigned[p.id]:i%count+1]))
  const numbers=Array.from({length:count},(_,i)=>i+1)
  const members=(n:number)=>players.filter(p=>teams[p.id]===n)
  const sizes=numbers.map(n=>members(n).length)
  const valid=!busy&&total>0&&(solo?total<=limit:count>=2&&!sizes.includes(0))
  function mix(n:number){
    setSize(n)
    setAssigned(allocateTeams(players,n))
    setMode('random')
  }
  return <div className="party"><section className="party-panel match-form">
    <h2>{gameNames[game]} · {total}명</h2>
    <p>학생은 각자 입장한 휴대폰에서 답해요. 시작 후에는 기존 참가자만 재접속할 수 있어요.</p>
    <fieldset disabled={busy}>
      <div className="match-options">
        <button aria-pressed={solo} disabled={total>limit} onClick={()=>setMode('solo')}>개인전{game==='race'?' · 최대 16명':''}</button>
        <button aria-pressed={mode==='random'} disabled={total<2} onClick={()=>mix(count)}>{mode==='random'?'랜덤 팀전 ↻ 다시 섞기':'랜덤 팀전'}</button>
        <button aria-pressed={mode==='manual'} disabled={total<2} onClick={()=>setMode('manual')}>수동 팀전</button>
      </div>
      {!solo&&<>
        <div className="match-options">
          <label>팀 수 <select value={count} onChange={e=>{
            const n=Number(e.target.value)
            if(mode==='random')mix(n)
            else{setSize(n);setAssigned(allocateTeams(players,n,false))}
          }}>{Array.from({length:Math.max(0,Math.min(total,8)-1)},(_,i)=><option key={i} value={i+2}>{i+2}팀</option>)}</select></label>
          {reuse&&<button onClick={()=>{setMode('manual');setAssigned(previous.teams);setSize(Math.max(...Object.values(previous.teams)))}}>이전 팀 불러오기</button>}
          <span>{sizes.map((s,i)=>i+1+'팀 '+s+'명').join(' · ')}</span>
        </div>
        <p>{game==='race'?'팀당 카트 한 대로 달려요. ':''}{itemRace?'팀 순위는 카트의 주행 거리로 정해요.':'팀 순위는 이번 게임의 팀원 평균 점수로 정해요.'} 개인 점수도 따로 기록해요.</p>
      </>}
      <div className="match-list">
        {mode==='random'?numbers.map(n=><div key={n}><b>{n}팀</b> {members(n).map(p=>p.nickname).join(', ')}</div>):
          players.map(p=><label key={p.id}>{p.nickname}{!solo&&<select aria-label={p.nickname+' 소속 팀'} value={teams[p.id]}
            onChange={e=>setAssigned({...teams,[p.id]:Number(e.target.value)})}>
            {numbers.map(n=><option key={n} value={n}>{n}팀</option>)}
          </select>}</label>)}
      </div>
      {!busy&&!valid&&<p role="alert">{solo?'참가 인원을 확인해 주세요.':'팀마다 한 명 이상 배정해 주세요.'}</p>}
      {error&&<p role="alert">{error}</p>}
      <div className="match-options">
        <button onClick={cancel}>돌아가기</button>
        <button className="party-start" disabled={!valid} onClick={()=>start({mode,teams})}>{solo?'개인전':count+'팀'} 시작 →</button>
      </div>
    </fieldset>
  </section></div>
}
