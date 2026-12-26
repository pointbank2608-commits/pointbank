// Run from app with node scripts/english-arcade/build.mjs
import {build,createServer} from 'vite'
import fs from 'node:fs'
import http from 'node:http'
import assert from 'node:assert/strict'
import {decks,pairs,valid,quiz,move,paths,xy} from './rules.mjs'
const dir='scripts/english-arcade/'
for(const deck of Object.values(decks)){
 const d=pairs(deck)
 assert(valid(d))
 for(const q of quiz(d)){
  assert.equal(new Set(q.choices).size,4)
  assert(q.choices.includes(q.answer))
 }
}
assert.equal(new Set(Array.from({length:36},(_,i)=>xy(i+1).toString())).size,36)
for(const [start,to] of Object.entries(paths))assert.equal(move(+start-1,1).to,to)
assert.equal(move(35,6).to,36)
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
try{
 const {getBank,library}=await server.ssrLoadModule('/src/components/grammar/practice/bank.ts')
 const {arcadeWords,arcadePick,readyArcade}=await server.ssrLoadModule('/src/lib/lessonArcade.ts')
 const {effectiveSlides}=await server.ssrLoadModule('/src/lib/lessonSlides.ts')
 const picks=getBank().bank.filter(arcadePick)
 assert.equal(library.length,580)
 assert.deepEqual(library.filter(t=>!picks.some(q=>q.topic===t.id)),[])
 console.log(picks.length,'pick questions across all',library.length,'topics')
 assert(picks.every(q=>q.choices.filter(x=>x===q.answer).length===1))
 const list={id:'local',updated_at:'2026-01-01',items:pairs(Object.values(decks)[0]).slice(0,4)
   .map(([word,meaning],i)=>({word,meaning,id:String(i),imageUrl:'unused'}))}
 list.items.push({word:'  '+list.items[0].word.toUpperCase(),meaning:'다른 뜻'},
   {word:'other',meaning:list.items[1].meaning},{word:'unset',meaning:'  '})
 const words=arcadeWords(list)
 assert.equal(words.items.length,4)
 assert(!('imageUrl' in words.items[0]))
 list.items[0].meaning='changed'
 assert.notEqual(words.items[0].meaning,'changed')
 for(const q of quiz(words.items.map(({word,meaning},i)=>[word,meaning,i]))){
   assert.equal(words.items[q.sourceIndex].meaning,q.answer)
 }
 for(const game of ['memory','snakes']){
   const plan={version:1,game,name:'Check',teams:3,goal:4,speed:1400,mode:'meaning'}
   const playlist=[words,{kind:'bank',items:picks.slice(0,5)}].map((source,id)=>
     ({kind:'arcade',id:String(id),arcade:{...plan,source}}))
   const restored=effectiveSlides(JSON.parse(JSON.stringify({playlist})))
   assert(restored.every(s=>readyArcade(s.arcade)))
   assert.deepEqual(restored,JSON.parse(JSON.stringify(playlist)))
   assert(!readyArcade({...plan,source:{...words,items:words.items.slice(0,3)}}))
   assert(!readyArcade({...plan,source:{kind:'bank',items:[]}}))
 }
}finally{await server.close()}
process.env.NODE_ENV='production'
const out=await build({configFile:false,logLevel:'warn',define:{'process.env.NODE_ENV':'"production"'},
 build:{write:false,copyPublicDir:false,lib:{entry:dir+'main.jsx',formats:['iife'],name:'ReefArcade'}}})
const assets=out[0].output
const script=assets.find(f=>f.type==='chunk').code
const style=assets.find(f=>f.fileName.endsWith('.css')).source
const page='<!doctype html><html lang="ko"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>영어 놀이터 · 클래스뱅크</title><style>'+style+'</style><div id="root"></div><script>'+script.replace(/<\/script/gi,'<\\/script')+'</script></html>'
const license=fs.readFileSync('scripts/grammar-island/LICENSE-jua','utf8')
fs.writeFileSync(dir+'play.html',page+'\n<!-- Jua font license\n'+license.replaceAll('--','- -')+'\n-->')
if(!process.argv.includes('--build-only')){
 http.createServer((req,res)=>{
  if(req.url!=='/'&&req.url!=='/play.html'){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'})
  fs.createReadStream(dir+'play.html').pipe(res)
 }).listen(61758,'127.0.0.1',()=>console.log('http://127.0.0.1:61758/'))
}
