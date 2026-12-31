// The board is the only race clock. Phones can request use of an earned
// charge, never submit a result, opponent, speed, distance or item type.
// Speed multipliers apply to current speed, including earned boosts.
export const areaEffects={
  pulse:{ms:800,factor:.2},
  frost:{ms:1600,factor:.5},
  ink:{ms:2500,factor:.7},
} as const
export type Area=keyof typeof areaEffects
export const areaItems=Object.keys(areaEffects) as Area[]
export const isArea=(kind?:string|null):kind is Area=>!!kind&&Object.hasOwn(areaEffects,kind)
export const gear = {
  rocket:['로켓','3초 동안 가속'], triple:['트리플 터보','짧은 터보 3회'],
  water:['물풍선','바로 앞 카트 감속'], bubble:['비눗방울','뒤에 함정 설치'],
  magnet:['자석','앞 카트 추격'], guard:['방패','공격 한 번 막기'],
  mirror:['반사 방패','공격 되돌리기'], bolt:['번개','앞선 카트 모두 감속'],
  wind:['회오리','앞 카트 두 대 감속'], ghost:['유령','4초 무적'],
  shark:['바다상어','4초 무적 질주'], wave:['거대 파도','선두 공격'],
  pulse:['충격파','모든 상대 0.8초간 80% 감속'],
  frost:['눈보라','모든 상대 1.6초간 50% 감속'],
  ink:['먹물비','모든 상대 2.5초간 30% 감속'],
}
export type Item = keyof typeof gear
export const items = Object.keys(gear) as Item[]
export type Rules={combo:number;slots:number;catchup:'off'|'normal'|'high';auto:boolean;sound:boolean}
export const defaults:Rules={combo:2,slots:2,catchup:'normal',auto:true,sound:true}
export const marker=' · 아이템전'
export const finishMs=5700
export type Charge={id:number;kind:Item;left:number;ready:number}
type Driver={car:number;combo:number;correct:number;lastGift:number;gate:number;bag:Charge[]}
type Hit={from:number;to:number;kind:Item;at:number;reflected?:boolean}
type Effect=Item|'boost'|'crash'|'deflect'|'shield'
type Car={i:number;distance:number;turbo:number;speed:number;slow:number;immune:number;shield:Item|null;
 cast?:{kind:Item;at:number};hit?:{kind:Item;at:number;result:'crash'|'deflect'|'shield'|'dodge'}
 area?:Area;trap:number;cool:number;fx:Effect|null;fxAt:number;note:string;target:number}
export type Race={rules:Rules;drivers:Driver[];cars:Car[];time:number;serial:number;hits:Hit[];finish:number;done:boolean}
export function createRace(seats:number[],rules:Rules,time:number):Race{
  return {time,rules,serial:0,hits:[],finish:0,done:false,
    drivers:seats.map(car=>({car,combo:0,correct:0,lastGift:0,gate:-1,bag:[]})),
    cars:[...new Set(seats)].map(i=>({i,distance:0,turbo:0,speed:0,slow:0,immune:0,shield:null,
      trap:0,cool:0,fx:null,fxAt:0,note:'',target:-1}))}
}
const vehicle=(r:Race,i:number)=>r.cars.find(c=>c.i===i)!
const order=(r:Race)=>[...r.cars].sort((a,b)=>b.distance-a.distance||a.i-b.i)
function effect(r:Race,c:Car,fx:Effect,note:string,target=-1){
  Object.assign(c,{fx,note,fxAt:r.time,target})
}
const pools:Item[][]=[['rocket','triple'],['water','wind','magnet'],['guard','mirror','ghost'],['bubble'],['bolt','shark','wave']]
// Equal positions have equal odds. The same team shares one position. Ease in
// over a real gap, so a photo finish and the start line get no sudden handicap.
export function balance(r:Race,c:Car){
  const meters=r.cars.map(other=>Math.round(other.distance*10)/10)
  const lead=Math.max(...meters),last=Math.min(...meters),here=Math.round(c.distance*10)/10
  const place=meters.filter(m=>m>here).length/Math.max(1,meters.length-1)
  const high=r.rules.catchup==='high'
  const span=high?24:40
  const chase=Math.min(1,(lead-here)/span)
  const spread=Math.min(1,(lead-last)/span)
  const bias=r.rules.catchup==='off'?0:chase*(.6+.4*place)-(1-chase)*(1-place)*spread
  const power=bias*(high?1.5:1)
  const ms=1000+Math.round(power*(power<0?200:400)/50)*50
  const extra=13+power*(power<0?2:4)
  const chance=.05+power*(power<0 ? .03 : .04)
  const normal=[25,30,25,10,10]
  const target=power<0?[12,7,58,23,0]:[34,11,6,1,48]
  const weights=normal.map((w,i)=>w+(target[i]-w)*Math.min(1,Math.abs(power)))
  return {ms,extra,chance,weights,place,gap:lead-here}
}
export function draw(r:Race,c:Car,random=Math.random){
  if(r.cars.length===1)return 'rocket'
  const {weights,place,gap,chance}=balance(r,c)
  const roll=random()
  if(roll<chance)return areaItems[Math.floor(random()*areaItems.length)]
  let dice=(roll-chance)/(1-chance)*100
  const pool=pools[weights.findIndex(w=>(dice-=w)<0)]??pools[0]
  const id=pool[Math.floor(random()*pool.length)]
  if(!gap&&['wave','bolt','magnet','water','wind'].includes(id))return 'guard'
  if(id==='bubble'&&place===1)return 'triple'
  return id
}
function accelerate(r:Race,c:Car,ms:number,extra:number){
  // Bank the distance of overlapping boosts instead of dropping a teammate's answer.
  const remaining=Math.max(0,c.turbo-r.time)
  const duration=Math.max(ms,remaining)
  c.speed=(remaining*c.speed+ms*extra)/duration
  c.turbo=r.time+duration
}
export function award(r:Race,seat:number,gate:number,correct:boolean,random=Math.random){
  const d=r.drivers[seat]
  if(!d||r.done||gate<=d.gate)return
  d.combo=correct?(gate===d.gate+1?d.combo+1:1):0
  d.gate=gate
  if(!correct)return
  d.correct++
  const c=vehicle(r,d.car)
  const superBoost=d.combo%5===0
  const {ms,extra}=balance(r,c)
  accelerate(r,c,superBoost?2*ms:ms,extra/r.drivers.filter(p=>p.car===c.i).length)
  if(c.fxAt+1050<r.time||c.fx==='boost')effect(r,c,'boost',superBoost?'슈퍼 부스터!':'부스터!')
  if(d.combo%r.rules.combo!==0&&d.correct-d.lastGift<4)return
  d.lastGift=d.correct
  if(d.bag.length>=r.rules.slots){
    accelerate(r,c,600,6)
    return
  }
  const kind=draw(r,c,random)
  d.bag.push({id:++r.serial,kind,left:kind==='triple'?3:1,ready:r.time+1200})
}
function spend(d:Driver,item:Charge){
  if(--item.left===0)d.bag=d.bag.filter(x=>x!==item)
}
function spring(r:Race,c:Car){
  const victim=order(r).find(v=>v.i!==c.i&&v.distance<=c.distance&&c.distance-v.distance<40)
  if(victim){c.trap=0;r.hits.push({from:c.i,to:victim.i,kind:'bubble',at:r.time+850})}
}
function impact(r:Race,h:Hit){
  const c=vehicle(r,h.to)
  if(c.immune>r.time){
    if(!c.hit||r.time-c.hit.at>1200)c.hit={kind:h.kind,at:r.time,result:'dodge'}
    return
  }
  let block=c.shield
  c.shield=null
  if(!block&&r.rules.auto){
    for(const d of r.drivers){
      if(d.car!==c.i)continue
      const shield=d.bag.find(b=>b.ready<=r.time&&(b.kind==='guard'||b.kind==='mirror'))
      if(shield){block=shield.kind;spend(d,shield);break}
    }
  }
  c.immune=r.time+3000
  if(block){
    const reflect=block==='mirror'&&!h.reflected
    c.hit={kind:h.kind,at:r.time,result:reflect?'deflect':'shield'}
    if(reflect)r.hits.push({from:c.i,to:h.from,kind:h.kind,at:r.time+800,reflected:true})
    effect(r,c,reflect?'deflect':'shield',reflect?'반사 성공!':'방어 성공!',h.from)
    return
  }
  c.hit={kind:h.kind,at:r.time,result:'crash'}
  c.area=isArea(h.kind)?h.kind:undefined
  c.slow=r.time+(c.area?areaEffects[c.area].ms:h.kind==='wave'?2000:h.kind==='bolt'?1000:1500)
  effect(r,c,'crash',gear[h.kind][0]+' 피격!',h.from)
}
export function useItem(r:Race,seat:number,id:number){
  const d=r.drivers[seat],item=d?.bag.find(x=>x.id===id)
  if(!item||item.ready>r.time||r.done)return false
  const c=vehicle(r,d.car),kind=item.kind
  if((c.cool>r.time&&kind!=='guard'&&kind!=='mirror')||((kind==='mirror'||kind==='guard')&&c.shield))return false
  const all=isArea(kind)
  let targets=order(r).filter(v=>v.i!==c.i&&(all||v.distance>=c.distance))
  let note=gear[kind][0]+'!'
  const {ms,extra}=balance(r,c)
  const defense=kind==='guard'||kind==='mirror'
  if(defense)c.shield=kind
  else if(kind==='ghost'||kind==='shark'){
    c.immune=r.time+4000;c.slow=0
    if(kind==='shark')accelerate(r,c,4000,18)
  }else if(kind==='bubble'){c.trap=r.time+6000;spring(r,c)}
  else if(kind==='rocket'||kind==='triple')accelerate(r,c,(kind==='rocket'?3000:1100)*(.5+ms/2000),11+(extra-13)*.5)
  else if(!targets.length){
    accelerate(r,c,1000,9);note='선두 보너스 가속!'
  }else if(kind==='magnet'){
    accelerate(r,c,2200,Math.min(16,5+(targets.at(-1)!.distance-c.distance)/2))
  }else{
    if(kind==='wave')targets=targets.slice(0,1)
    if(kind==='water')targets=targets.slice(-1)
    if(kind==='wind')targets=targets.slice(-2)
    if(all)note=gear[kind][0]+' · 상대 전체 공격!'
    for(const v of targets)r.hits.push({from:c.i,to:v.i,kind,at:r.time+950})
  }
  spend(d,item)
  c.cast={kind,at:r.time}
  c.cool=r.time+650
  effect(r,c,kind,note,targets.at(-1)?.i)
  return true
}
// Split integration at hit and effect boundaries. Screen refresh rate does not determine race pace.
export function advance(r:Race,until:number){
  if(r.done)return
  const end=r.finish?Math.min(until,r.finish):until
  while(r.time<end){
    const t=r.time
    const next=Math.min(end,...r.hits.map(h=>h.at),...r.cars.flatMap(c=>[c.slow,c.turbo].filter(at=>at>t)))
    for(const c of r.cars){
      const full=14+(c.turbo>t?c.speed:0)
      const speed=c.slow<=t?full:c.area?full*areaEffects[c.area].factor:4
      c.distance+=(next-t)/1000*speed
    }
    r.time=next
    const due=r.hits.filter(h=>h.at<=next)
    r.hits=r.hits.filter(h=>h.at>next)
    for(const h of due)impact(r,h)
    for(const c of r.cars)if(c.trap>next)spring(r,c)
  }
  if(r.finish&&r.time>=r.finish)r.done=true
}
export function grid(r:Race){
  const sorted=order(r)
  return sorted.map(c=>{
    const incoming=r.hits.find(h=>h.to===c.i)
    // Keep the two clocks independent of quiz boosts and of each other.
    const cast=c.cast&&r.time-c.cast.at<4000?{...c.cast,age:r.time-c.cast.at}:undefined
    const hit=c.hit&&r.time-c.hit.at<2600?{...c.hit,age:r.time-c.hit.at}:undefined
    return {i:c.i,cast,hit,speed:14+(c.turbo>r.time?c.speed:0),rank:sorted.findIndex(v=>Math.round(v.distance*10)===Math.round(c.distance*10))+1,
      distance:Math.round(c.distance*10)/10,boost:Math.max(0,c.turbo-r.time),
      slow:c.slow>r.time,area:c.slow>r.time?c.area:undefined,slowLeft:Math.max(0,c.slow-r.time),
      factor:c.slow>r.time&&c.area?areaEffects[c.area].factor:1,shield:c.shield,immune:c.immune>r.time,trap:c.trap>r.time,
      incoming:incoming?.kind,from:incoming?.from,eta:incoming?incoming.at-r.time:0,
      fx:c.fx,age:r.time-c.fxAt,note:c.note,target:c.target,cool:Math.max(0,c.cool-r.time)}
  })
}
export function driverView(r:Race,seat:number){
  const d=r.drivers[seat]
  return {boostTime:balance(r,vehicle(r,d.car)).ms,cars:grid(r),me:d.car,combo:d.combo,correct:d.correct,bag:d.bag.map(b=>({...b})),
    at:r.time,rules:r.rules,finish:r.finish,done:r.done}
}
export type View=ReturnType<typeof driverView>
export type Grid=ReturnType<typeof grid>
