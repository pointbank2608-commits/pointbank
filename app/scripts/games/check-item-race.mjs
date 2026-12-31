// Local only. Exercise the board clock, server-graded answer delivery and item controls.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
async function moduleOf(name) {
  const js=ts.transpileModule(readFileSync('src/lib/'+name+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}})
  return import('data:text/javascript;base64,'+Buffer.from(js.outputText).toString('base64'))
}
const {defaults,items,areaItems,areaEffects,balance,award,advance,grid,createRace,driverView,useItem,draw,finishMs,marker}=await moduleOf('itemRace')
const {initialPlan,prepareSeries,nextPartyStep,gameOf,raceClock,gateComplete}=await moduleOf('liveParty')
const pack=new Map([['current',[0,1,2,3].map(i=>({kind:'choice',id:String(i),choices:['sun','moon'],correctIndex:0,prompt:'해'}))]])
for(const enabled of [true,false]){
  const noLimit={...initialPlan[1],items:enabled?defaults:undefined,seconds:0}
  const plain=prepareSeries([noLimit],pack)
  assert.equal(plain[0].seconds,0)
  assert.deepEqual(raceClock(plain[0],0,7200000),{left:null,gate:null,expired:false})
  assert.equal(gateComplete([{id:1},{id:2}],[{player_id:1}],null),false)
  assert.equal(gateComplete([{id:1},{id:2}],[{player_id:1},{player_id:2}],null),true)
  const timed=prepareSeries([{...noLimit,count:1,raceSeconds:60},initialPlan[0]],pack)
  assert.equal(timed[0].racePool.length,4)
  assert.equal(timed[0].round.includes(marker),enabled)
  assert.equal(nextPartyStep(timed,0,'question').phase,'question')
  assert.equal(nextPartyStep(timed,0,'question',true).phase,'leaderboard')
  assert.equal(nextPartyStep(timed.slice(0,1),0,'question',true).phase,'final')
  const clock={seconds:0,raceEndsAt:60000}
  assert.deepEqual(raceClock(clock,0,59999),{left:1,gate:null,expired:false})
  assert.equal(raceClock(clock,0,60000).expired,true)
  assert.equal(raceClock({...clock,seconds:12},0,12000).expired,true)
  const series=prepareSeries([{...initialPlan[1],items:enabled?defaults:undefined},initialPlan[0]],pack)
  assert.equal(series[0].round.includes(marker),enabled)
  assert.equal(gameOf(series[0]),'race')
  assert.equal(nextPartyStep(series,0,'question').phase,'question')
  assert.equal(nextPartyStep(series,3,'question').phase,'leaderboard')
  assert.equal(series.slice(0,4).reduce((n,q)=>n+q.points,0),1000)
}
const race=(seats=[0,1,2],rules={})=>createRace(seats,{...defaults,...rules},10000)
function take(r,seat,kind){
  const id=++r.serial
  r.drivers[seat].bag.push({id,kind,left:kind==='triple'?3:1,ready:r.time})
  return id
}
const step=(r,ms)=>advance(r,r.time+ms)
const r=race()
award(r,0,0,true)
award(r,0,0,true)
assert.equal(r.drivers[0].correct,1)
assert.equal(r.drivers[0].bag.length,0)
step(r,1000)
assert.equal(r.cars[0].distance-r.cars[1].distance,13)
award(r,0,1,true,()=>.1)
const reward=driverView(r,0).bag[0]
assert.equal(reward.kind,'rocket')
assert.equal(useItem(r,0,reward.id),false)
step(r,1200)
assert.equal(useItem(r,1,reward.id),false)
assert.equal(useItem(r,0,reward.id),true)
assert.equal(useItem(r,0,reward.id),false)
assert.equal(driverView(r,0).bag.length,0)
for(const n of [2,4,6,8])award(r,0,n,true)
assert.equal(r.drivers[0].combo,1)
assert.equal(r.drivers[0].bag.length,1)
award(r,0,9,false)
assert.equal(r.drivers[0].combo,0)
for(const combo of [1,2,3,4]){
  const b=race([0],{combo,slots:1})
  for(let n=0;n<8;n++){
    award(b,0,n,true)
    assert.equal(b.drivers[0].bag.length,Number(n+1>=combo))
  }
}
assert.equal(items.length,15)
for(const kind of areaItems){
  for(const seat of [0,2,4]){
    const b=race([0,0,1,1,2,2])
    b.cars.forEach(c=>c.distance=50+c.i*8)
    const source=seat/2
    assert(useItem(b,seat,take(b,seat,kind)))
    assert.equal(b.hits.length,2)
    assert(b.hits.every(h=>h.to!==source))
    step(b,950)
    const start=b.cars.map(c=>c.distance)
    const {ms,factor}=areaEffects[kind]
    step(b,ms)
    for(const c of b.cars)assert(Math.abs(c.distance-start[c.i]-14*(c.i===source?1:factor)*ms/1000)<.00001)
    assert(grid(b).every(c=>!c.slow))
  }
  const b=race([0,1,2,3])
  take(b,1,'guard')
  take(b,2,'mirror')
  assert(useItem(b,0,take(b,0,kind)))
  step(b,950)
  assert.deepEqual(grid(b).filter(c=>c.slow).map(c=>c.i),[3])
  assert.equal(b.hits.length,1)
  step(b,800)
  assert.equal(b.cars[0].area,kind)
  assert(!b.hits.length)
}
for(const catchup of ['off','normal','high']){
  const b=race([0,1,2,3,4],{catchup})
  assert(b.cars.every(c=>balance(b,c).ms===1000))
  b.cars.forEach((c,i)=>c.distance=40-i*10)
  const odds=b.cars.map(c=>balance(b,c))
  for(const key of ['ms','extra','chance']){
    for(let i=1;i<5;i++)assert(catchup==='off'?odds[i][key]===odds[0][key]:odds[i][key]>odds[i-1][key])
  }
  assert(odds.every(o=>Math.abs(o.weights.reduce((a,b)=>a+b,0)-100)<.001))
  for(let i=0;i<5;i++)award(b,i,0,true)
  step(b,1800)
  assert.equal(b.cars[0].distance-b.cars[4].distance<39,catchup!=='off')
}
for(const kind of items){
  const b=race()
  b.cars.forEach(c=>{c.distance=50+c.i*8})
  const i=kind==='bubble'?2:0
  const id=take(b,i,kind)
  assert(useItem(b,i,id))
  assert.equal(grid(b).find(c=>c.i===i).cast.kind,kind)
  assert.equal(useItem(b,i,id),false)
  step(b,200);step(b,800)
  if(['rocket','triple','shark','magnet'].includes(kind))assert(b.cars[i].speed>0)
  if(['ghost','shark'].includes(kind))assert(b.cars[i].immune>b.time)
  if(['guard','mirror'].includes(kind))assert.equal(b.cars[i].shield,kind)
  if(['water','bubble','wave','bolt','wind'].includes(kind))assert(grid(b).some(c=>c.slow),kind)
  if(kind==='triple'){assert(useItem(b,i,id));step(b,1100);assert(useItem(b,i,id));step(b,1100);assert(!useItem(b,i,id))}
}
for(const auto of [true,false]){
  for(const kind of ['guard','mirror']){
    const b=race([0,1,1],{auto})
    const shield=take(b,2,kind)
    if(!auto)assert(useItem(b,2,shield))
    assert(useItem(b,0,take(b,0,'water')))
    step(b,1000)
    assert.equal(grid(b).find(c=>c.i===1).hit.result,kind==='guard'?'shield':'deflect')
    assert(!grid(b).find(c=>c.i===1).slow)
    assert(!b.drivers[2].bag.length)
    step(b,1000)
    assert.equal(grid(b).find(c=>c.i===0).slow,kind==='mirror')
  }
}
const overlap=race()
useItem(overlap,0,take(overlap,0,'pulse'))
step(overlap,900)
useItem(overlap,1,take(overlap,1,'rocket'))
step(overlap,100)
award(overlap,1,0,true)
const struck=grid(overlap).find(c=>c.i===1)
assert.equal(struck.cast.kind,'rocket')
assert.deepEqual(struck.hit,{kind:'pulse',at:10950,result:'crash',age:50})
assert(struck.boost>0&&struck.slow)
const teams=race([0,1,1])
award(teams,0,0,true);award(teams,1,0,true);award(teams,2,0,true)
step(teams,1250)
assert.equal(grid(teams)[1].rank,1)
assert(useItem(teams,1,take(teams,1,'bolt')))
assert.deepEqual(teams.hits.map(h=>h.to),[0])
step(teams,1000)
assert.equal(grid(teams)[0].i,1)
useItem(teams,2,take(teams,2,'wave'))
step(teams,1000)
assert.equal(teams.cars[0].slow,13200)
teams.cars[1].distance=120
assert.equal(draw(teams,teams.cars[0],()=>.96),'wave')
const replay=JSON.parse(JSON.stringify(teams))
step(teams,3200)
for(let i=0;i<32;i++)step(replay,100)
assert.deepEqual(grid(teams),grid(replay))
for(const size of [1,4,16,32]){
  const b=race(Array.from({length:size},(_,i)=>size===32?i%8:i))
  for(let gate=0;gate<48;gate++){
    b.drivers.forEach((p,i)=>award(b,i,gate,(gate+i)%5!==0))
    step(b,1250)
    b.drivers.forEach((p,i)=>{if(p.bag.length)useItem(b,i,p.bag[0].id)})
    step(b,1500)
    assert(b.drivers.every(d=>d.bag.length<=2))
    assert(grid(b).every(c=>Number.isFinite(c.distance)&&c.rank>0))
  }
  b.finish=b.time+finishMs
  step(b,finishMs+1000)
  const final=grid(b)
  assert(b.done)
  assert(!useItem(b,0,take(b,0,'rocket')))
  step(b,2000)
  assert.deepEqual(grid(b),final)
}
console.log('PASS: speed/item plans, all 15 items, area attacks, dynamic balance, roulette, retries, teams, shields, comeback, reload, final freeze, 1–32 players')
