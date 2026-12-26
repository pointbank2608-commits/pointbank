// Run from app/ with node scripts/grammar-island/check.mjs
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'})
try {
 const load=path=>server.ssrLoadModule('/src/'+path)
 const {getBank,library}=await load('components/grammar/practice/bank.ts')
 const {islandPlan,islandCard}=await load('components/grammar/practice/island.ts')
 const {practiceSlide,practiceLabel}=await load('lib/grammarPractice.ts')
 const {effectiveSlides}=await load('lib/lessonSlides.ts')
 const {bank,byId}=getBank()
 assert.equal(library.length,580)
 assert.equal(bank.length,18810)
 const modes=new Set()
 for(const q of bank){
   const card=islandCard(q,1)
   assert.ok(card.title&&card.stem&&card.answer&&card.note&&card.hints.length)
   if(q.mode==='pick')assert.ok(card.choices.includes(q.answer))
   if(q.mode==='order')assert.deepEqual([...card.choices].sort(),[...q.parts].sort())
   modes.add(q.mode)
 }
 for(const t of library) for(const n of [11,17]){
   const plan=islandPlan([t.id],n===11?4:2,n)
   assert.equal(new Set(plan.questions.map(q=>q.id)).size,n)
   assert.ok(plan.questions.every(q=>q.topic===t.id && q===byId.get(q.id)))
 }
 const edited={...bank[0],stem:'<그림> + 새 문제'}
 const mixed=islandPlan(['A01','B03','C01'],3,17,[edited])
 assert.equal(mixed.questions[0],edited)
 for(const id of ['A01','B03','C01'])assert.ok(mixed.questions.filter(q=>q.topic===id).length>=5)
 const game=practiceSlide('test',mixed)
 const lesson=JSON.parse(JSON.stringify({playlist:[game],video_url:null}))
 assert.deepEqual(effectiveSlides(lesson)[0],JSON.parse(JSON.stringify(game)))
 assert.equal(effectiveSlides(lesson)[0].practice.questions[0].stem,edited.stem)
 assert.match(practiceLabel(mixed),/보물섬/)
 assert.throws(()=>islandPlan(['A01'],2,11,[edited,edited]))
 assert.throws(()=>islandPlan(['BAD'],2,11))
 console.log('580 topics × 2 board sizes, 18810 cards, modes', [...modes], 'mixed topics, edits and lesson round trip verified')
} finally { await server.close() }
