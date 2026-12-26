import React,{useState,useRef,useEffect} from 'react'
import {Buddy,World,Serpent,colors,names} from './art'
import {mix,quiz,paths,xy,move} from './rules.mjs'
import {drawRoundedDie} from '../../src/lib/roundedDie'
import {DICE_FACES,nextDiceRotation} from '../../src/lib/diceMotion'

const icons={
 home:'M3 11L12 3L21 11M5 10V21H10V15H14V21H19V10',
 full:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
 sound:'M3 9H7L12 4V20L7 15H3ZM16 9Q19 12 16 15M19 5Q26 12 19 19',
 mute:'M3 9H7L12 4V20L7 15H3ZM16 9L22 15M16 15L22 9',
 replay:'M4 10A8.5 8.5 0 1 1 6 18M3 4V11H10',
 gear:'M3 7H9M15 7H21M3 17H13M19 17H21M9 7A3 3 0 1 0 15 7A3 3 0 1 0 9 7M13 17A3 3 0 1 0 19 17A3 3 0 1 0 13 17',
 arrow:'M3 12H21M14 5L21 12L14 19',close:'M5 5L19 19M5 19L19 5'
}
const Icon=({name})=><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>
let ctx
export function tone(i=0){
 try{
 ctx??=new AudioContext()
 if(ctx.state==='suspended')ctx.resume()
 const osc=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime
 osc.frequency.value=[340,460,580,720,895,170][i]
 osc.frequency.exponentialRampToValueAtTime(osc.frequency.value*1.18,t+.1)
 v.gain.setValueAtTime(.035,t);v.gain.exponentialRampToValueAtTime(.0001,t+.22)
 osc.connect(v).connect(ctx.destination);osc.start();osc.stop(t+.23)
 }catch{}
}
function say(value){
 if(!window.speechSynthesis)return
 const u=new SpeechSynthesisUtterance(value)
 u.lang='en-US';u.rate=.86
 speechSynthesis.cancel();speechSynthesis.speak(u)
}
export const titles=['바닷속 메모리','뱀과 사다리']
export function Header({game,home,settings,sound,toggle,reset}){
 return <header>
 {game==null?<b className="brand"><span>✦</span> CLASSBANK</b>:home&&<button aria-label="게임 목록" onClick={home}><Icon name="home"/></button>}
 {game!=null&&<b>{titles[game]}</b>}
 <div className="tools">
 {reset&&<button aria-label="처음부터 다시 하기" onClick={reset}><Icon name="replay"/></button>}
 {settings&&game!=null&&<button onClick={settings}><Icon name="gear"/>게임 설정</button>}
 <button aria-label={sound?'소리 끄기':'소리 켜기'} onClick={toggle}><Icon name={sound?'sound':'mute'}/></button>
 {home&&document.fullscreenEnabled&&<button aria-label="전체 화면 전환" onClick={()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}><Icon name="full"/></button>}
 </div></header>
}
export function Panel({children,close}){
 const ref=useRef(null)
 useEffect(()=>{const d=ref.current;d.showModal();return()=>d.close()},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();close?.()}}>{close&&<button aria-label="닫기" className="close" onClick={close}><Icon name="close"/></button>}{children}</dialog>
}
function Question({heading,q,pick,choose,progress,sound,cue,nextText}){
 useEffect(()=>{cue?.('shown',q.sourceIndex)},[q])
 return <Panel><small>{heading}</small><h3>{q.title}</h3><h2 className="stem">{q.stem}</h2>
 <div className="answers">{q.choices.map(v=><button key={v} disabled={pick!==null} className={pick!==null?(v===q.answer?'good':v===pick?'no':''):''} onClick={()=>{choose(v);cue?.("submitted",q.sourceIndex);cue?.("revealed",q.sourceIndex);if(sound)tone(v===q.answer?4:5)}}>{v}</button>)}</div>
 {pick!==null&&<><p className={pick===q.answer?'correct':'incorrect'}>{pick===q.answer?'✓ 맞았어요!':'× 아쉬워요. 정답은 '+q.answer}<br/>{q.why}</p>
 <button className="primary" onClick={progress}>{nextText??(pick===q.answer?'앞으로 이동':'다음 팀으로')} <Icon name="arrow"/></button></>}
 </Panel>
}
export function Memory({o,sound,reset,cue,host=window}){
 const [words]=useState(()=>o.bank?['Crab','Whale','Turtle','Seahorse'].map((name,i)=>[name,names[i],i]):o.wordsList?mix(o.wordsList).slice(0,4):o.set==='바다 동물'?o.sampleWords.slice(0,4):mix(o.sampleWords).slice(0,4))
 const [questions]=useState(()=>o.bank?mix(o.bank):[])
 const [pick,choose]=useState(null)

 function advance(){
  score(seq.length);phaseSet(seq.length===o.goal?'win':'yes')
  if(seq.length<o.goal)after(1160,()=>play([...seq,Math.floor(Math.random()*4)]))
 }
 const [seq,seqSet]=useState([]), [phase,phaseSet]=useState('ready'),[lit,light]=useState(-1),[at,index]=useState(0)
 const [bad,miss]=useState(-1),[best,score]=useState(0)
 const q=questions.length?questions[best%questions.length]:null
 const timers=useRef([]),on=useRef(sound),lock=useRef(false)
 on.current=sound
 const after=(ms,fn)=>timers.current.push(setTimeout(fn,ms))
 function clear(){timers.current.forEach(clearTimeout);timers.current=[];window.speechSynthesis?.cancel()}
 useEffect(()=>clear,[])
 function play(list){
  clear();lock.current=true;miss(-1);light(-1);index(0);seqSet(list);phaseSet('watch')
  list.forEach((n,k)=>{
   after(380+k*o.speed,()=>{light(n);index(k);if(!o.bank)cue?.('shown',words[n][2]);if(on.current){tone(n);say(words[n][0])}})
   after(380+(k+.76)*o.speed,()=>light(-1))
  })
  after(380+list.length*o.speed,()=>{lock.current=false;index(0);phaseSet('answer')})
 }
 function press(n){
  if(phase!=='answer'||lock.current)return
  if(!o.bank)cue?.('submitted',words[seq[at]][2])
  if(n!==seq[at]){
   if(!o.bank)cue?.('revealed',words[seq[at]][2])
   lock.current=true;miss(n);phaseSet('oops');if(sound)tone(5);return
  }
  light(n);index(at+1);if(sound)tone(n)
  const done=at+1===seq.length
  lock.current=true
  after(200,()=>{light(-1);if(!done)lock.current=false})
  if(done){
   if(o.bank)phaseSet('quiz');else advance()
  }
 }
 useEffect(()=>{
  const key=e=>{if(!e.repeat&&!host.document.querySelector('dialog[open]')&&/^[1-4]$/.test(e.key))press(+e.key-1)}
  host.addEventListener('keydown',key);return()=>host.removeEventListener('keydown',key)
 })
 const answer=phase==='answer',oops=phase==='oops'
 const text={quiz:'문법 퀴즈',ready:'누가 먼저 빛날까요?',watch:'순서를 기억하세요',answer:'같은 순서로 눌러요',oops:'아쉬워요! 한 번 더 해 볼까요?',yes:'정확해요!',win:'모두 기억했어요!'}
 return <main className="sea memory"><World/>
 <div className="prompt" aria-live="polite"><small>{o.set} · {best} / {o.goal} 성공</small>
 <h1>{text[phase]}</h1>
 {phase==='ready'?o.bank?<p>빛난 순서를 따라 누르고 문법 퀴즈를 풀어요.</p>:<p>친구들이 빛난 순서대로 {o.mode==='meaning'?'영어와 짝이 되는 말을':'영어 단어를'} 눌러요.</p>:
 <div className="steps">{seq.map((n,k)=><i key={k} style={{background:k<at||phase==='win'?colors[n]:oops&&k===at?'#ef3950':undefined}}>{k<at?'✓':oops&&k===at?'×':k+1}</i>)}</div>}</div>
 <section className="reef">{words.map(([word,meaning],i)=>{
  const label=answer&&o.mode==='meaning'?meaning:word
  return <button key={word} aria-label={label} aria-disabled={!answer} onClick={()=>press(i)} style={{'--c':colors[i]}} className={lit===i?'bright':bad===i?'wrong':oops&&seq[at]===i?'target':''}>
  <div className="orb"><Buddy i={i}/></div><strong className={label.length>11?'long':''}><i>{i+1}</i>{label}</strong>
  </button>})}</section>
 <div className="command">
 {phase==='ready'&&<button className="primary" onClick={()=>{if(sound)tone(0);play([Math.floor(Math.random()*4)])}}>게임 시작 <Icon name="arrow"/></button>}
 {oops&&<b>× {at+1}번째 순서를 확인해요 · {words[seq[at]].slice(0,2).join(' → ')}</b>}
 {(answer||oops)&&<button className="pill" onClick={()=>{if(!o.bank)cue?.('hint',words[seq[at]][2]);play(seq)}}><Icon name="replay"/>{oops?'다시 도전':'다시 듣기'}</button>}
 {phase==='win'&&<button className="primary" onClick={reset}>한 판 더</button>}
 </div>
 {phase==='quiz'&&<Question heading={'순서 성공 · '+(best+1)+'번째 문법 퀴즈'} {...{q,pick,choose,sound,cue}}
   nextText={pick===q.answer?(seq.length===o.goal?'결과 보기':'다음 순서'):'같은 순서로 다시 도전'}
   progress={()=>{choose(null);if(pick===q.answer)advance();else play(seq)}}/>}
 </main>
}
export function Ladder({length}){
 return <g strokeLinecap="round">{['#a65a24','#ffcb63'].map((stroke,k)=><g key={k} stroke={stroke} strokeWidth={k?9:15} transform={k?'translate(0 -2)':''}>
 {Array.from({length:Math.floor(length/30)},(_,j)=><path key={j} d={`M-19 ${18+30*j}h38`}/>)}
 <path d={`M-20 0v${length}M20 0v${length}`}/></g>)}</g>
}
function BoardArt(){
 return <svg className="paths" viewBox="0 0 600 600" aria-hidden="true">
 {Object.entries(paths).map(([a,b],i)=>{
  const [x,y]=xy(Number(a)),[u,v]=xy(b),dx=u-x,dy=v-y
  if(b>Number(a))return <g key={a} transform={`translate(${x} ${y}) rotate(${Math.atan2(-dx,dy)*180/Math.PI})`}><Ladder length={Math.hypot(dx,dy)}/></g>
  const swing=dx===0?59:dx>0?130:-130
  return <Serpent key={a} color={({17:'#ae53db',24:'#ee5671',34:'#3577ed'})[a]} x={x} y={y} angle={-12}
    path={`M${x} ${y} C${x+swing} ${y+20} ${u-swing} ${v-50} ${u} ${v}`}/>
 })}
 </svg>
}
function Die({face,rolling}){
 const canvas=useRef(null),old=useRef(1)
 useEffect(()=>{
  const c=canvas.current.getContext('2d'),from=DICE_FACES[old.current],to=nextDiceRotation(from,face,1)
  const start=performance.now()
  let raf
  function frame(t){
   const p=rolling?Math.min(1,(t-start)/1020):1,k=1-(1-p)**1.6
   const rx=from.rx+(to.rx-from.rx)*k,ry=from.ry+(to.ry-from.ry)*k
   const matrix=new DOMMatrix().rotate(0,0,-7+Math.sin(p*9)*23*(1-p)).rotate(-13,-15,0).rotateAxisAngle(1,0,0,rx).rotateAxisAngle(0,1,0,ry)
   c.clearRect(0,0,320,320);drawRoundedDie(c,matrix,'white')
   if(p<1)raf=requestAnimationFrame(frame)
   else old.current=face
  }
  frame(start);return()=>cancelAnimationFrame(raf)
 },[face,rolling])
 return <canvas className={rolling?'spin':''} width="320" height="320" ref={canvas} aria-label={rolling?'주사위 회전 중':'주사위 '+face}/>
}
function pool(o){
 if(o.wordsList)return quiz(o.wordsList)
 if(!o.bank)return o.standalonePool()
 return mix(o.bank).map(q=>({...q,choices:mix(q.choices)}))
}
export function Snakes({o,sound,reset,cue}){
 const [pos,set]=useState(()=>Array(o.teams).fill(1)),[turn,next]=useState(0),[phase,step]=useState('ready'),[face,roll]=useState(1)
 const [questions,deck]=useState(()=>pool(o)),[qnum,draw]=useState(0),[pick,choose]=useState(null)
 const [msg,tell]=useState('정답을 맞히면 이동해요')
 const q=questions[qnum],won=phase==='won',on=useRef(sound),timer=useRef()
 on.current=sound
 const wait=ms=>new Promise(resolve=>timer.current=setTimeout(resolve,ms))
 useEffect(()=>()=>clearTimeout(timer.current),[])
 async function toss(){
  if(phase!=='ready')return
  step('roll');tell('주사위가 돌아가요');roll(1+Math.floor(Math.random()*6))
  if(sound)tone(1);await wait(490);if(on.current)tone(3);await wait(640)
  step('ask')
 }
 async function progress(){
  step('walk')
  const {tile,to}=move(pos[turn],face)
  function place(n){set(p=>p.map((x,i)=>i===turn?n:x))}
  if(pick===q.answer){
   tell(face+'칸 앞으로!')
   for(let n=pos[turn]+1;n<=tile;n++){place(n);if(on.current)tone(n%4);await wait(220)}
   if(tile!==to){
    tell(tile<to?'사다리 타고 위로!':'앗, 뱀을 타고 아래로!')
    await wait(540);place(to);if(on.current)tone(to>tile?4:5);await wait(780)
   }
   if(to===36){step('won');tell('정상에 도착했어요!');return}
  }
  if(qnum+1===questions.length){deck(pool(o));draw(0)}else draw(qnum+1)
  next((turn+1)%o.teams);choose(null);tell('정답을 맞히면 이동해요');step('ready')
 }
 return <main className="land snakes"><World land/>
 <div className="table">
 <section className="board">
 {Array.from({length:36},(_,i)=>{
  const n=i+1,[x,y]=xy(n)
  return <div key={n} className={'square '+(n===36?'goal':n===1?'start':'')} style={{gridRow:(y+50)/100,gridColumn:(x+50)/100}}><b className={[4,9,11,14,21,28].includes(n)?'right':''}>{n}</b>{n===36?'도착':''}</div>})}
 <BoardArt/>
 {pos.map((p,i)=>{
  const [x,y]=xy(p),here=pos.flatMap((v,j)=>v===p?[j]:[]),k=here.indexOf(i),many=here.length>1
  const dx=many?(k%2?22:-18):6,dy=here.length>2?Math.floor(k/2)*40-15:7
  return <div className="pawn" key={i} style={{background:colors[i],left:(x+dx)/6+'%',top:(y+dy)/6+'%',width:many?'7.5%':'11%',zIndex:i===turn?3:2}}><Buddy i={i}/></div>
 })}
 </section>
 <aside><div className="roster">{pos.map((p,i)=><div key={i} className={i===turn?'active':''} style={{'--c':colors[i]}}><Buddy i={i}/><b>{names[i]} 팀</b><span>{p}칸</span></div>)}</div>
 <div className="turn"><small>{o.title??o.set}</small>
 <h2>{names[turn]} 팀 {won?'우승!':'차례'}</h2>
 <Die face={face} rolling={phase==='roll'}/><b aria-live="polite">{msg}</b>
 {won?<button className="primary" onClick={reset}>한 판 더</button>:<button className="primary" onClick={toss} disabled={phase!=='ready'}>{phase==='ready'?'주사위 굴리기':phase==='walk'?'이동 중':'문제 준비 중'}</button>}</div>
 <p>사다리는 위로 · 뱀은 아래로<br/>36칸에 먼저 도착하면 승리!</p>
 </aside></div>
 {phase==='ask'&&<Question heading={names[turn]+' 팀 · 맞히면 '+face+'칸 이동'} {...{q,pick,choose,progress,sound,cue}}/>} </main>
}
