import type {LiveQuestion} from './types'
import type {VillagePlan} from './lessonArcade'
import type {convert} from './partyMaterials'
import {marker,finishMs} from './itemRace'
import {gameOf,gameNames,type Game,type Plan} from './liveParty'

export const villageMarker=' · 다음은 영어 마을'
export type HostQuestion=LiveQuestion & {partyPlan?:Plan[];villagePlan?:VillagePlan}

export type PartyGame=Game|'village'

// Only the scored games own question rows. Old sets always played village last.
export function partyOrder(plan:Plan[]):PartyGame[]{
 const order:PartyGame[]=plan.map(p=>p.game)
 if(plan[0]?.village)order.splice(plan[0].villageAt??order.length,0,'village')
 return order
}

export function arrangeParty(options:Plan[],order:PartyGame[]):Plan[]{
 const at=order.indexOf('village')
 return order.filter(game=>game!=='village').map(game=>({
   ...options.find(p=>p.game===game)!,village:at>=0,villageAt:at>=0?at:undefined
 }))
}

export function villageTurn(phase:string|null,index:number,question?:Pick<LiveQuestion,'round'>|null){
 return (phase==='leaderboard'&&index===-1)||
   ((phase==='leaderboard'||phase==='final')&&!!question?.round?.endsWith(villageMarker))
}

// Keep the selected material in the teacher's session snapshot. live_state
// exposes only the round label, never this pack or the host's configuration.
export function makeVillage(plan:Plan,pack:ReturnType<typeof convert>|undefined,current:LiveQuestion[],title:string):VillagePlan|undefined{
 const name=pack?.label??title,id=plan.source
 const base={rewards:plan.villageRewards,version:1,game:'villageQr',name,humans:1,rounds:2,repeatMode:plan.villageReview===false?1:0,duels:plan.villageDuels!==false} as const
 if(pack&&pack.category!=='grammar'){
   if(pack.rows.length<2)return
   return {...base,mode:0,word:[{id,label:name,rows:pack.rows}],grammar:[],
     questionCount:Math.min(plan.villageCount||pack.rows.length,pack.rows.length)}
 }
 if(!pack&&id!=='current')return
 const rows=pack?.category==='grammar'
   ?pack.rows.map(r=>({title:'내 문법',text:r.q,answer:r.a,options:[r.a,r.b,r.c].filter((s):s is string=>!!s),hint:r.why||r.a}))
   :current.flatMap(q=>{
     if(!q.prompt||q.correctIndex==null||q.style&&q.style!=='blank'||q.imageUrl)return []
     const options=q.kind==='ox'?['O','X']:q.kind==='choice'?q.choices:undefined
     const answer=options?.[q.correctIndex]
     return options&&answer&&options.length>=2&&options.length<=4&&new Set(options).size===options.length?
       [{title:'알맞은 답을 고르세요',text:q.prompt,answer,options,hint:answer}]:[]
   })
 if(!rows.length)return
 return {...base,mode:1,rounds:(plan.villageCount||10)/5,word:[],grammar:[{id,label:name,rows}]}
}

export function attachVillage(series:LiveQuestion[],plan:Plan[],village?:VillagePlan):HostQuestion[]{
 const at=plan[0]?.villageAt??plan.length
 const previous=plan[at-1]?.game
 const boundary=previous?series.findLastIndex(q=>gameOf(q)===previous):-1
 return series.map((q,i)=>({...q,...(i===0?{partyPlan:plan,villagePlan:village}:{}),
   ...(village&&i===boundary?{round:q.round+villageMarker}:{})}))
}

export function timeText(series:LiveQuestion[],village?:VillagePlan,size=4){
 const parts:string[]=[]
 let sum=0
 function add(label:string,seconds:number){
   sum+=seconds
   parts.push(label+' '+format(seconds))
 }
 function format(seconds:number){
   return (seconds>=60?Math.floor(seconds/60)+'분 ':'')+(seconds%60?seconds%60+'초':'')
 }
 for(const game of new Set(series.map(gameOf))){
   if(!game)continue
   const rows=series.filter(q=>gameOf(q)===game)
   if(!rows.length)continue
   if(game==='race'&&rows[0].raceSeconds)add(gameNames[game],rows[0].raceSeconds)
   else add(gameNames[game],Math.ceil(rows.reduce((n,q)=>n+(q.kind==='buzzer'?30:q.seconds||(game==='race'?12:20))+(game==='race'?0.65:10),rows[0]?.round?.includes(marker)?finishMs/1000:0)))
 }
 if(village){
   size=size||4
   const actors=size>1?Math.min(size,8):4
   const count=village.questionCount??village.rounds*5
   const missions=Math.floor(count/(actors+1))
   const lengths=village.mode===0?village.word[0].rows.map(([w,m])=>(w.length+m.length)/2):
     village.grammar[0].rows.map(r=>r.text.length+r.options.join('').length*.4)
   const load=lengths.reduce((a,b)=>a+b,0)/lengths.length
   const per=(village.mode===0?4:6)+Math.min(4,load/30)+(size-1)*1.15
   const moves=count-missions
   const auto=size===1?moves-Math.ceil(count/5):0
   const itemRate=village.rewards?.supplies===false ? .62 : .8
   const movement=8.6+2.36+4.1*.285+1.72+itemRate*(1.57+1.18+size*.46+.6)
   const events=6/75*6+(village.duels ? .16*(.68+.5*2.1):0)
   const seconds=moves*(movement+events+Math.min(14,per)+3.34)-auto*(7.5+6/75*4.5)+
     missions*(1.85+Math.min(18,per)+3.94)-(village.mode===0||village.repeatMode?0:Math.floor(count/4)*1.6)
   const rules=village.rewards
   const perPlayer=Math.max(0,moves*(actors-1)/actors-1)
   const draws=rules?.draw===false?0:actors*Math.floor(perPlayer*(rules?.streak===false ? .7 : .8)/(rules?.threshold??5))
   const at=(series[0] as HostQuestion|undefined)?.partyPlan?.[0].villageAt??parts.length
   add('영어 마을',Math.round((seconds+draws*2.95)/5)*5)
   parts.splice(at,0,parts.pop()!)
 }
 return sum?'약 '+format(sum)+' · '+parts.join(' / '):'출제 자료를 선택하세요'
}
