import {useEffect,useRef,useState} from 'react'
import {items,gear,isArea,type View,type Grid,type Item} from '../lib/itemRace'
import './item-race.css'

let audio:AudioContext|undefined
export function armEffects(){
  if(!window.AudioContext)return
  audio??=new AudioContext()
  if(audio.state==='suspended')void audio.resume()
}
// Brief synthesized game cues. No audio assets or network calls.
function chirp(start:number,end:number,ms:number,offset=0){
  if(!audio||audio.state!=='running'||document.hidden)return
  const t=audio.currentTime+offset/1000,gain=audio.createGain(),osc=audio.createOscillator()
  osc.type='triangle'
  osc.frequency.setValueAtTime(start,t)
  osc.frequency.exponentialRampToValueAtTime(end,t+ms/1000)
  gain.gain.setValueAtTime(.0001,t)
  gain.gain.linearRampToValueAtTime(.14,t+.008)
  gain.gain.exponentialRampToValueAtTime(.0001,t+ms/1000)
  osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+ms/1000)
}
// Filtered air and impact transients keep the warning pitch audible over the engine.
let noise:AudioBuffer|undefined
function rush(start:number,end:number,seconds:number){
  if(!audio||audio.state!=='running'||document.hidden)return
  if(!noise){
    noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate)
    const samples=noise.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  }
  const t=audio.currentTime,src=audio.createBufferSource(),filter=audio.createBiquadFilter(),vol=audio.createGain()
  src.buffer=noise
  filter.type='bandpass'
  filter.frequency.setValueAtTime(start,t)
  filter.frequency.exponentialRampToValueAtTime(end,t+seconds)
  vol.gain.setValueAtTime(.001,t)
  vol.gain.linearRampToValueAtTime(.18,t+.022)
  vol.gain.exponentialRampToValueAtTime(.001,t+seconds)
  src.connect(filter);filter.connect(vol);vol.connect(audio.destination)
  src.start(t);src.stop(t+seconds)
}
function launch(kind:Item){
  rush(440,2650,.42)
  switch(kind){
    case 'rocket':case 'shark':chirp(72,kind==='shark'?1420:930,520);chirp(140,490,370,52);break
    case 'triple':for(let i=0;i<3;i++)chirp(156,790,180,98*i);break
    case 'mirror':case 'guard':chirp(540,1620,340);chirp(1070,2100,250,80);break
    case 'ghost':chirp(320,1050,240);chirp(1050,340,370,201);break
    case 'magnet':for(let i=0;i<4;i++)chirp(430+80*i,1050,120,i*83);break
    case 'bolt':case 'pulse':chirp(990,60,330);chirp(185,47,480,60);break
    case 'wind':case 'wave':chirp(112,1180,390);chirp(1180,210,210,300);break
    case 'frost':for(let i=0;i<4;i++)chirp(1020+360*i,2410,165,64*i);break
    case 'ink':case 'bubble':case 'water':chirp(295,1030,135);chirp(545,151,260,94);break
  }
}
function reactTo(hit:NonNullable<Grid[number]['hit']>){
  if(hit.result!=='crash'){
    chirp(1100,2300,240);chirp(1560,hit.result==='deflect'?3150:900,320,75)
    return
  }
  rush(3100,110,.39)
  chirp(325,43,370)
  switch(hit.kind){
    case 'pulse':chirp(148,47,470,100);break
    case 'bolt':for(let i=0;i<5;i++)chirp(1570,105,79,i*63);break
    case 'frost':for(let i=0;i<5;i++)chirp(2800-i*210,1650-i*160,200,i*82);break
    case 'bubble':case 'ink':case 'water':for(let i=0;i<5;i++)chirp(180+i*27,590-i*47,155,i*73);break
    default:chirp(780,80,410,68);chirp(140,75,370,150)
  }
}
export function useKartSound(cars:Grid|undefined,on:boolean){
  const last=useRef({cast:0,hit:0,boost:0})
  const danger=cars?.find(c=>c.incoming)
  const incoming=danger?.incoming
  useEffect(()=>{
    // One cue per simultaneous group on the board, only my own cues on the phone.
    const cast=cars?.reduce<Grid[number]['cast']>((a,c)=>(c.cast?.at??0)>(a?.at??0)?c.cast:a,undefined)
    const hit=cars?.reduce<Grid[number]['hit']>((a,c)=>(c.hit?.at??0)>(a?.at??0)?c.hit:a,undefined)
    if(cast&&cast.at>last.current.cast){
      last.current.cast=cast.at
      if(on&&cast.age<900)launch(cast.kind)
    }
    if(hit&&hit.at>last.current.hit){
      last.current.hit=hit.at
      if(on&&hit.age<900)reactTo(hit)
    }
    if(on&&cars?.some(c=>c.fx==='boost'&&c.age<200)&&Date.now()-last.current.boost>420){
      last.current.boost=Date.now();chirp(95,680,340);rush(320,1800,.48)
    }
  },[cars,on])
  const eta=danger?.eta
  const alert=useRef<string|undefined>(undefined)
  useEffect(()=>{
    if(on&&incoming&&eta&&alert.current!==incoming){
      chirp(710,1080,100)
      if(eta>230)chirp(810,1180,95,Math.min(185,eta*.38))
      if(eta>475)chirp(980,1450,90,Math.min(334,eta*.68))
    }
    alert.current=incoming
  },[incoming,eta,on])
}
export type KartControls={view?:View;fire:(id:number,left:number)=>void}

function Slot({item,fire,on,disabled,art,delay}:{item:View['bag'][number];fire:KartControls['fire'];on:boolean;disabled:boolean;art:string[];delay:number}){
  const [spin,setSpin]=useState(delay>0?0:-1)
  const [waiting,setWaiting]=useState(false)
  useEffect(()=>{
    if(delay<=0)return
    const timer=setInterval(()=>{setSpin(n=>(n+1)%items.length);if(on)chirp(570,815,60)},95)
    const end=setTimeout(()=>{clearInterval(timer);setSpin(-1);if(on)chirp(700,1830,235)},delay)
    return ()=>{clearInterval(timer);clearTimeout(end)}
  },[item.id])
  useEffect(()=>{if(waiting){const id=setTimeout(()=>setWaiting(false),750);return ()=>clearTimeout(id)}},[waiting])
  const kind=spin>=0?items[spin]:item.kind
  const icon=art[items.indexOf(kind)]
  return <button type="button" disabled={disabled||waiting||spin>=0} data-spin={spin>=0}
    aria-label={spin>=0?'아이템 추첨 중':gear[kind].join(' · ')} title={gear[kind][1]}
    onClick={()=>{armEffects();setWaiting(true);fire(item.id,item.left)}}>
    {icon?<img alt="" src={icon}/>:<strong>{spin>=0?'?':gear[kind][0][0]}</strong>}
    <span>{spin>=0?'추첨 중':gear[kind][0]}</span>
    {item.kind==='triple'&&spin<0&&<i>×{item.left}</i>}
  </button>
}
export default function BayPocket({kart,art}:{kart:KartControls;art:string[]}){
  const v=kart.view,me=v?.cars.find(c=>c.i===v.me)
  useKartSound(me?[me]:undefined,!!v?.rules.sound)
  if(!v||!me)return <div className="bay-connect">아이템 연결 중…</div>
  const n=v.rules.combo
  return <>
    {me.cast&&me.cast.age<800&&<div key={'c'+me.cast.at} className="bay-flare" data-fx="cast"/>}
    {me.hit&&me.hit.age<900&&<div key={'h'+me.hit.at} className="bay-flare" data-fx={me.hit.result==='crash'?me.hit.kind:'safe'}/>}
    <aside className="bay-pocket">
      {v.boostTime>1000&&<div className="bay-combo">추격 가속 {(v.boostTime/1000).toFixed(2).replace(/0$/,'')}초</div>}
      <div className="bay-slots">
        {Array.from({length:v.rules.slots},(_,i)=>{
          const item=v.bag[i]
          return item?<Slot key={item.id} item={item} fire={kart.fire} on={v.rules.sound} art={art}
            delay={Math.max(0,item.ready-v.at)} disabled={v.done||!!me.cool||!!me.shield&&['guard','mirror'].includes(item.kind)}/>:
            <div key={'slot'+i}>?</div>
        })}
      </div>
      <div className="bay-combo">{v.combo} COMBO
        {Array.from({length:n},(_,i)=><i key={i} data-lit={i<v.combo%n}/>)}
      </div>
    </aside>
    {me.incoming?<div className="bay-alert">{isArea(me.incoming)?'전체 공격 · ':''}{gear[me.incoming][0]} 접근!</div>:
      me.hit?.result==='dodge'&&me.hit.age<1000?<div className="bay-alert" data-ok>무적! 공격 회피</div>:
      me.area?<div className="bay-alert" data-area={me.area}>{gear[me.area][0]} · {Math.round((1-me.factor)*100)}% 감속</div>:
      me.age<1100&&me.fx?<div className="bay-alert" data-ok={!me.slow}>{me.note}</div>:
      me.shield?<div className="bay-alert" data-ok>{gear[me.shield][0]} 장착</div>:null}
  </>
}