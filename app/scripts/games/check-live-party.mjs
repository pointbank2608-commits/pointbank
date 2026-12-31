// No account, database, or network. Run with node scripts/games/check-live-party.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import ts from 'typescript'
import {convert} from '../../src/lib/partyMaterials.js'
const source=readFileSync('src/lib/liveParty.ts','utf8')
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}})
const {initialPlan,prepareSeries,gameOf,nextPartyStep,gateComplete,boostMs,raceRows,materialQuestions}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputText).toString('base64'))
// All classic scripts share one scope. Catch duplicate global declarations.
new Script(['world','kart','bay-items','view','track'].map(name=>readFileSync('public/live-party/'+name+'.js','utf8')).join('\n;\n'))
// A late update and a new gate must not restart or cut short an earned boost.
const view=readFileSync('public/live-party/view.js','utf8')
const kartBoost=new Script('let lastRace=1; ('+view.slice(view.indexOf('function kartBoost('),view.indexOf('function exhaust('))+')').runInNewContext()
const kart={},gate={id:1,q:1,elapsed:1000,receivedAt:1000}
const hit={boost:4000,streak:1,pickedAt:1000}
assert.equal(kartBoost(kart,hit,gate,1000),1)
assert.equal(kartBoost(kart,hit,gate,1700),1)
assert.equal(kartBoost(kart,{boost:0},{...gate,q:2},3500),1)
assert.equal(kartBoost(kart,{boost:0},{...gate,q:2},5000),0)
assert.equal(kartBoost(kart,hit,gate,5500),0)
const items=Array.from({length:12},(_,i)=>({word:'word'+i,meaning:'뜻'+i}))
for(const kind of ['word','sentence']){
  const qs=materialQuestions(convert({id:'m',items,kind}))
  assert.equal(qs.length,12)
  qs.forEach((q,i)=>assert.equal(q.choices[q.correctIndex],items[i].meaning))
}
const grammar=materialQuestions(convert({id:'g',block:{practice:{questions:[
  {mode:'pick',stem:'I ____ happy.',choices:['am','is','are'],answer:'am'}
]}}},true))
assert.equal(grammar[0].choices[grammar[0].correctIndex],'am')
const pool=materialQuestions(convert({id:'m',items}))
const original=JSON.stringify(pool)
const sources=new Map([['current',pool]])
const rounds=[{...pool[0],points:1500,seconds:35},{...pool[1],points:500,seconds:10}]
const mixed=prepareSeries([...initialPlan].reverse(),sources,rounds)
assert.deepEqual(mixed.filter(q=>gameOf(q)==='quiz').map(q=>[q.prompt,q.points,q.seconds]),[[pool[0].prompt,750,35],[pool[1].prompt,250,10]])
assert.deepEqual(prepareSeries([initialPlan[0]],sources,rounds).map(q=>q.points),[1500,500])
assert.equal(mixed.filter(q=>gameOf(q)==='race').length,4)
for(const plan of [initialPlan,initialPlan.slice().reverse(),initialPlan.slice(0,1),initialPlan.slice(1)]){
  const series=prepareSeries(plan.map((p,i)=>({...p,count:i?6:3})),sources)
  assert.equal(new Set(series.map(q=>q.prompt)).size,series.length)
  for(const p of plan){
    const played=series.filter(q=>gameOf(q)===p.game)
    if(plan.length===2)assert.equal(played.reduce((sum,q)=>sum+q.points,0),1000)
    for(const q of played)assert.equal(q.choices[q.correctIndex],q.prompt.replace('word','뜻'))
  }
  let step={phase:'lobby',index:-1},progress=[]
  for(let i=0;i<40&&step.phase!=='final';i++){
    step=nextPartyStep(series,step.index,step.phase)
    progress.push(step.phase)
  }
  assert.equal(step.phase,'final')
  assert.equal(progress.filter(x=>x==='leaderboard').length,plan.length-1)
  assert.equal(progress.filter(x=>x==='question').length,series.length)
  assert.equal(progress.filter(x=>x==='reveal').length,series.filter(q=>gameOf(q)==='quiz').length)
  series.forEach((q,i)=>assert.equal(nextPartyStep(series,i,'question').phase==='reveal',gameOf(q)==='quiz'))
}
assert.equal(JSON.stringify(pool),original)
assert.deepEqual([1,2001,4001,6001].map(n=>boostMs(n,1)),[4000,3000,2000,1000])
const players=Array.from({length:10},(_,i)=>({id:'p'+i,nickname:'학생'+i}))
const picks=players.map(p=>({player_id:p.id}))
assert.equal(gateComplete([],[],10),false)
assert.equal(gateComplete(players,picks.slice(1),2),false)
assert.equal(gateComplete(players,picks.slice(1),0),true)
assert.equal(gateComplete(players,picks,7),true)
const answers=players.flatMap(({id},i)=>[0,1,2,3,4].map(j=>({player_id:id,q_index:j,points:i<2?200:0,correct:i<2,answered_at:new Date(1000).toISOString()})))
const rows=raceRows(players,answers,0,4,0)
assert.equal(rows.length,10)
assert.deepEqual(rows.slice(0,3).map(r=>r.rank),[1,1,3])
assert.equal(rows[0].boost,6000)
assert.equal(rows[2].boost,0)
assert.equal(raceRows(players,answers,2,4,0)[0].boost,5000)
console.log('PASS: classic 3D scripts, materials, single/reverse/combined games, 10 players, ties, boosts, points')
