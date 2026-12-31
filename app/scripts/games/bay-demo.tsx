// Standalone practice with three simulated opponents. No join, database, or analytics.
import QRCode from 'qrcode'
import {createRoot} from 'react-dom/client'
import {useState,useRef,useEffect} from 'react'
import {defaults,createRace,award,advance,useItem,driverView,grid,finishMs,items,gear} from '../../src/lib/itemRace'
import DriverRace from '../../src/components/DriverRace'
import PartyRace from '../../src/components/PartyRace'
import {armEffects} from '../../src/components/BayPocket'
import RaceSettings from '../../src/components/RaceSettings'
import '../../src/components/live-party.css'
import '../../src/components/party-settings.css'
const words=[['beach','해변','산','기차'],['whale','고래','나무','지붕'],['I ___ a bike.','have','has','am'],['island','섬','고양이','창문'],['wave','파도','지도','달'],['She ___ fast.','runs','run','running'],['boat','배','꽃','해변'],['We ___ ready.','are','is','am']]
const players=['나','토리','바다','모모'].map((nickname,i)=>({nickname,id:String(i)}))
function race(rules){
  const now=Date.now(),r=createRace([0,1,2,3],rules??defaults,now)
  const questions=words.map(([prompt,...choices],i)=>{
    const correctIndex=(i*2+1)%3
    choices.splice(correctIndex,0,choices.shift()!)
    return {kind:'choice',round:'3D 레이싱 · '+(i+1)+'/8',choices,correctIndex,prompt,seconds:12}
  })
  return {r,questions,index:0,start:now,answers:[],next:0,rules}
}
function App(){
  const [wide,setWide]=useState(window.innerWidth>800)
  useEffect(()=>{
    const resize=()=>setWide(window.innerWidth>800)
    window.addEventListener('resize',resize)
    return ()=>window.removeEventListener('resize',resize)
  },[])
  const [qr,setQr]=useState('')
  useEffect(()=>{
    if(location.protocol==='https:'&&window.innerWidth>800)
      void QRCode.toDataURL(location.origin+'/item-race-demo.html',{width:180,margin:4}).then(setQr)
  },[])
  const [config,setConfig]=useState(defaults)
  const [starter,setStarter]=useState('')
  const [phase,phaseTo]=useState('ready')
  const [now,refresh]=useState(Date.now())
  const ref=useRef(race(config))
  const g=ref.current, {r,index,questions,answers,rules}=g
  const q=questions[index]
  const me=answers.find(a=>a.player_id==='0'&&a.q_index===index)
  const pass=!!g.next||!!r.finish
  function pick(i,choice){
    if(phase!=='play'||pass||answers.some(a=>a.player_id===String(i)&&a.q_index===index))return
    advance(r,Date.now())
    const correct=choice===q.correctIndex
    g.answers=[...g.answers,{player_id:String(i),q_index:index,choice,correct,points:correct?100+Math.max(0,Math.ceil((12000-Date.now()+g.start)/500)):0,answered_at:new Date().toISOString()}]
    if(rules)award(r,i,index,correct)
    refresh(Date.now())
  }
  useEffect(()=>{
    if(phase!=='play')return
    const timer=setInterval(()=>{
      const t=Date.now()
      advance(r,t)
      if(!g.next){
        for(let i=1;i<4;i++)if(!g.answers.some(a=>a.q_index===index&&a.player_id===String(i))&&t-g.start>1400+i*675+(index%3)*300){
          pick(i,(index+i)%4===0?(q.correctIndex+1)%3:q.correctIndex)
          if(rules){
            const item=r.drivers[i].bag.find(b=>b.ready<t-600)
            if(item)useItem(r,i,item.id)
          }
        }
        if(t-g.start>=12000||g.answers.filter(a=>a.q_index===index).length===4){
          g.next=t+(index===7&&rules?finishMs:800)
          if(index===7)r.finish=g.next
        }
      }else if(t>=g.next){
        if(index===7)phaseTo('done')
        else {g.next=0;g.index++;g.start=t}
      }
      refresh(t)
    },100)
    return ()=>clearInterval(timer)
  })
  const score=answers.filter(a=>a.player_id==='0').reduce((n,a)=>n+a.points,0)
  let streak=0
  for(let i=index;i>=0&&answers.some(a=>a.player_id==='0'&&a.q_index===i&&a.correct);i--)streak++
  const state={nickname:'나',question:q,race:{grid:players.map((p,slot)=>({slot,score:answers.filter(a=>a.player_id===p.id).reduce((n,a)=>n+a.points,0),me:!slot,rank:1})),streak,pickedMs:me?Date.parse(me.answered_at)-g.start:0},started_at:new Date(g.start).toISOString(),phase:'question',players:4,my_answer:me,score}
  state.race.grid.forEach(x=>x.rank=1+state.race.grid.filter(y=>y.score>x.score).length)
  const results=rules?grid(r):state.race.grid.map(x=>({...x,i:x.slot})).sort((a,b)=>a.rank-b.rank)
  const board=rules?{cars:results,finish:r.finish,sound:false}:undefined
  const session={id:'demo',questions,q_index:index,q_started_at:state.started_at,phase:'question'}
  return <>
    <section className={'bay-demo '+(phase==='play'?'playing':'')}>
      <small>수업뚝딱　 /　 바닷가 레이싱　·　연습</small>
      <h1>{phase==='done'?'결승선 통과!':phase==='ready'?'오늘은 바닷가에서 한 판!':'전자칠판 · '+(rules?'아이템전':'스피드전')}</h1>
      {phase!=='done'?wide&&<PartyRace session={session} players={players} answers={answers} remaining={Math.max(0,Math.ceil((g.start+12000-now)/1000))} preview={false} passed={pass} board={phase==='ready'&&!config?undefined:board}/>:results.map(c=><div key={c.i}>{c.rank}위　{players[c.i].nickname}　{rules?c.distance+' m':c.score+'점'}</div>)}
      {phase==='ready'&&qr&&<div className="practice-qr"><img width="156" height="156" alt="휴대폰 레이싱 연습 QR" src={qr}/>휴대폰으로 혼자 연습하기<br/>가상 상대 3명 · 로그인 없이 시작</div>}
      {phase==='ready'?<p>가상 상대 3명과 단어·문법 8문제를 풀어요. {config?'답을 고르고 아이템을 눌러 보세요.':'빨리 맞힐수록 부스터가 길어져요.'}</p>:<button onClick={()=>{ref.current=race(config);phaseTo('ready')}}>다시 설정</button>}
    </section>
    {phase==='play'?<DriverRace state={state} now={now} pending={null} error={null} onPick={i=>pick(0,i)} kart={rules?{view:driverView(r,0),fire:id=>useItem(r,0,id)}:undefined}/>:
    <aside className="demo-side"><div className="cb-party-dialog">
      <h2>{phase==='done'?'정답 '+answers.filter(a=>a.player_id==='0'&&a.correct).length+' / 8':'경기 준비'}</h2>
      <RaceSettings value={config} onChange={setConfig}/>
      {config&&<label>연습용 시작 아이템
        <select value={starter} onChange={e=>setStarter(e.target.value)}>
          <option value="">없음 · 실제 경기와 동일</option>
          {items.map(id=><option key={id} value={id}>{gear[id][0]} · {gear[id][1]}</option>)}
        </select></label>}
      <button className="demo-start" onClick={()=>{armEffects();ref.current=race(config)
        const raceState=ref.current.r
        if(config&&starter)raceState.drivers[0].bag.push({kind:starter,id:++raceState.serial,ready:0,left:starter==='triple'?3:1})
        refresh(Date.now());phaseTo('play')}}>▶ {config?'아이템전':'스피드전'} 시작</button>
    </div></aside>}
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
