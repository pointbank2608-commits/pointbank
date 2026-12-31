// Smoke test both hooks with mocked Realtime and timers. No production connections.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
let now=10000
const ticks=new Set(),store=new Map(),channels=new Map()
const players=Array.from({length:32},(_,i)=>({id:'p'+i,token:'token'+i}))
const supabase={
  from(){return {select(){return this},eq(){return this},in:async()=>({data:players})}},
  channel(key){
    if(!channels.has(key))channels.set(key,new Set())
    const room=channels.get(key)
    return {
      on(_,filter,receive){this.receive=receive;return this},
      subscribe(status){room.add(this);queueMicrotask(()=>status('SUBSCRIBED'))},
      async send(msg){
        assert(!JSON.stringify(msg).match(/token|session_id|nickname|correctIndex|player_id|choice/))
        for(const other of room)if(this!==other)other.receive(structuredClone(msg))
      },
      close(){room.delete(this)}
    }
  },
  removeChannel(c){c.close()}
}
let ctx
function mount(){
  const values=[]
  return {values,render(fn){ctx=this;this.i=0;return fn()},close(){values.forEach(v=>v.cleanup?.())}}
}
const hooks={
 useState(init){const values=ctx.values,n=ctx.i++;return [values[n]??init,v=>{values[n]=v}]},
 useRef(init){return ctx.values[ctx.i++]??={current:init}},
 useEffect(fn,deps){
   const n=ctx.i++,prior=ctx.values[n]
   if(prior&&deps.every((d,i)=>d===prior.deps[i]))return
   prior?.cleanup?.()
   ctx.values[n]={deps,cleanup:fn()}
 }
}
const noop={addEventListener(){},removeEventListener(){}}
const modules={'react':hooks,'./supabase':{supabase},'./villageRemote':{linkedSeat:async t=>'ticket-'+t}}
for(const file of ['itemRace','itemRaceLive']){
 const {outputText}=ts.transpileModule(readFileSync('src/lib/'+file+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}})
 const exports={}
 new Function('exports','require','Date','sessionStorage','window','document','setInterval','clearInterval',outputText)(
   exports,n=>modules[n],{now:()=>now},{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},noop,noop,
   (fn,ms)=>{if(ms===125)ticks.add(fn);return fn},fn=>ticks.delete(fn))
 modules['./'+file]=exports
}
const {useDriverItems,useItemBoard}=modules['./itemRaceLive']
const {defaults,finishMs}=modules['./itemRace']
const questions=Array.from({length:4},(_,i)=>({round:'3D 레이싱 · '+(i+1)+'/4 · 아이템전'}))
questions[0].partyPlan=[{game:'race',items:defaults}]
const teams=Object.fromEntries(players.map(({id},i)=>[id,1+i%8]))
const session={id:'practice',questions,phase:'question',party_matches:{race:{mode:'manual',teams}}}
let frozen=false
let board=mount(),answers=[],index=0
const phones=players.map(()=>mount())
const host=()=>board.render(()=>useItemBoard({...session,q_index:index},players,answers,index===3,false,undefined,frozen))
const phone=i=>phones[i].render(()=>useDriverItems(players[i].token,true))
const flush=()=>new Promise(resolve=>setImmediate(resolve))
const step=ms=>{now+=ms;for(const fn of ticks)fn()}
host()
phones.forEach((_,i)=>phone(i))
await flush()
assert.equal(phone(0).view.cars.length,8)
for(index=0;index<2;index++){
  answers=[...answers,{session_id:session.id,player_id:'p0',q_index:index,correct:true}]
  host();host();step(1400)
}
const gift=phone(0).view.bag[0]
assert(gift)
frozen=true
const pausedCars=JSON.stringify(host().cars)
phone(0).fire(gift.id,gift.left)
step(120000)
assert.equal(JSON.stringify(host().cars),pausedCars)
session.held_ms=120000
session.seat_version=1
host()
await flush()
frozen=false
host();step(125)
assert.deepEqual(phone(0).view.bag[0],gift)
assert(!host().done)
assert.equal(phone(0).view.combo,2)
assert.equal(phone(8).view.me,phone(0).view.me)
assert.equal(phone(8).view.bag.length,0)
phone(8).fire(gift.id,gift.left)
assert.equal(phone(0).view.bag.length,1)
phones[0].close()
phones[0]=mount()
phone(0)
await flush()
assert.deepEqual(phone(0).view.bag[0],gift)
phone(0).fire(gift.id,gift.left)
step(1200)
phone(0).fire(gift.id,gift.left)
assert.equal(phone(0).view.bag[0]?.left??0,gift.left-1)
board.close();board=mount();host();await flush()
assert.equal(phone(0).view.correct,2)
index=3;host();step(finishMs+100)
for(let i=0;i<32;i++){
  assert.deepEqual(phone(i).view.cars,host().cars)
  assert(phone(i).view.done)
}
phones.forEach(p=>p.close());board.close()
assert.equal(ticks.size,0)
assert([...channels.values()].every(s=>!s.size))
console.log('PASS: mocked 32 phones / 8 teams, seat and bag isolation, duplicate gate and charge, reconnect, board reload, finish')
