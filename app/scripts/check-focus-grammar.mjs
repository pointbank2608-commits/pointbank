// From app/ run node scripts/check-focus-grammar.mjs
import {createServer} from 'vite'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom',oxc:{jsx:{runtime:'automatic'}}})
try{
  const get=file=>server.ssrLoadModule('/src/components/grammar/focus/'+file)
  const {createPlan,library,pageLabels,artwork,makeSlide,sentence}=await get('catalog.ts')
  const {units,sets}=await get('units.ts')
  const {reasons}=await get('feedback.ts')
  const {mistakes}=await get('mistakes.ts')
  const {contrasts}=await get('pairs.ts')
  const {practice}=await get('practice.ts')
  const {FocusBoard}=await get('FocusBoard.tsx')
  const render=(plan,previewPage)=>renderToStaticMarkup(createElement(FocusBoard,{plan,previewPage,teach:true}))
  let count=0
  const {originalTopics}=await get('sourceMap.ts')
  const {areas,findTopics,transfer}=await get('catalog.ts')
  const originals=JSON.parse((await import('node:fs')).readFileSync('src/data/grammarPoints.json','utf8'))
  const {doYouCanYou}=await server.ssrLoadModule('/src/data/doYouCanYou.ts')
  originals.push(doYouCanYou)
  assert.deepEqual(originalTopics.map(([id,grade,name])=>[id,grade,name]).sort(),originals.map(({id,grade,name})=>[id,grade,name]).sort())
  assert.equal(originalTopics.length,170)
  for (const [,grade,name,ids] of originalTopics) {
    const matches=findTopics(name).map(x=>x.id)
    assert.ok(grade&&ids.length&&ids.every(id=>units[id]&&matches.includes(id)),name)
  }
  const {resolveFocus,focusPreset}=await get('resolve.ts')
  const {photoPlan}=await get('photo.ts')
  const {readFocus}=await server.ssrLoadModule('/@fs/'+process.cwd().replaceAll('\\','/')+'/../supabase/functions/extract-textbook/focus.ts')
  const {planLabels}=await get('catalog.ts')
  for(const {id:grammarId} of originals){
    const plan=resolveFocus({grammarId})
    assert.ok(plan,grammarId)
    assert.ok(plan.pages.every(key=>planLabels(plan)[key]),grammarId)
    for(const key of plan.pages) assert.doesNotMatch(render(plan,key),/undefined|구성을 확인|장면 지도 열기/,grammarId+' '+key)
  }
  const modal=resolveFocus({grammarId:'m-modals'})
  for(const word of ['can','may','must','should']) assert.match(render(modal,'overview'),new RegExp(word,'i'))
  const modalIds=['B03','B09','B12','B16']
  const subset=photoPlan(readFocus({topic:'BT',members:modalIds,examples:[]}),7,5)
  assert.equal(subset.exercises.questions.length,5)
  assert.deepEqual([...new Set(subset.exercises.questions.map(q=>q.topic))],modalIds)
  const fullModals=photoPlan(readFocus({topic:'BT',members:sets.BT.ids,examples:[]}),7,0)
  assert.deepEqual(fullModals.members.slice(0,4),modalIds)
  assert.equal(fullModals.exercises,undefined)
  const savedModal=resolveFocus({grammarId:'m-modals',content:originals.find(x=>x.id==='m-modals')})
  for(const plan of [subset,savedModal])assert.deepEqual(plan.members.slice(0,4),modalIds)
  const printed={topic:'CS1',members:['C01','C02','C03'],examples:[{member:'C02',english:'I want to play soccer.',korean:'나는 축구를 하고 싶어.',scene:'축구를 하고 싶어요.',why:'원하는 일은 to play soccer예요.',focus:2,chunks:[{en:'I',ko:'나는'},{en:'want',ko:'원해'},{en:'to play soccer.',ko:'축구하는 것을'}]}]}
  const photo=photoPlan(readFocus(printed),7,5)
  assert.match(render(photo,'overview'),/to play soccer/)
  assert.match(render(photo,'examples'),/I want to play soccer/)
  assert.equal(photo.exercises.questions.length,5)
  assert.ok(photo.exercises.questions.every(q=>q.topic==='CS1'))
  assert.doesNotMatch(render(photo,'exercises'),/undefined/)
  assert.equal(readFocus({...printed,topic:'B03'}),null)
  assert.equal(readFocus({...printed,examples:[{...printed.examples[0],focus:9}]}),null)
  const saved=JSON.parse(JSON.stringify(focusPreset(photo)))
  assert.deepEqual(resolveFocus(saved),photo)
  const edited=resolveFocus({grammarId:'custom-1',content:{name:'우리 반 수업',examples:['I like cats.'],steps:[{practice:{panels:[{label:'좋아하는 것',chunks:['I','like cats.'],meaning:'나는 고양이가 좋아.',image:'/word-bank-images/cat.webp'}]}}]}})
  assert.match(render(edited,'scene'),/cat.webp/)
  assert.match(render(edited,'parts'),/like cats/)
  for(const item of library){
    const example=photoPlan(readFocus({topic:item.id,members:item.ids,examples:[]}),7,5)
    assert.equal(example.exercises.questions.length,5,item.id)
    assert.ok(example.exercises.questions.every(q=>q.topic===item.id),item.id)
  }
  console.log('170 saved IDs, four modals, teacher copy and photo mapping for all 580 topics verified')
  assert.equal(library.length,580)
  assert.equal(Object.keys(areas).length,19)
  const {FocusPicker}=await get('FocusPicker.tsx')
  const picker=renderToStaticMarkup(createElement(FocusPicker,{query:'',onAdd:()=>{},onClear:()=>{}}))
  assert.match(picker,/aria-expanded="true">영역 접기/)
  for(const label of Object.values(areas))assert.equal(picker.split('>'+label+'</button>').length-1,1,label)
  for(const [kind,n] of Object.entries({세부:365,종합:84,비교:112,총정리:19})){
    assert.equal(library.filter(x=>x.kind===kind).length,n)
  }
  for (const area of Object.keys(areas)){
    assert.ok(transfer[area+'T']?.length,area)
    assert.deepEqual(sets[area+'T'].ids.slice().sort(), Object.keys(units).filter(k=>k.startsWith(area)).sort())
  }
  assert.equal(findTopics('can 부탁')[0].id,'B03')
  assert.ok(!findTopics('can 부탁').some(t=>t.id==='B09'||t.id==='B04'))
  assert.deepEqual(createPlan('BT').members.slice(0,4),modalIds)
  assert.deepEqual(findTopics('hers').map(t=>t.id),['E07'])
  const timeline=render(createPlan('MV4'),'overview')
  assert.ok(timeline.includes('fg-arrival')&&timeline.includes('fg-duration'))
  for(const [id,query] of [['NS5','접속부사'],['MV7','필자의 태도'],['K21','object to'],['BV11','be able to']]){
    assert.ok(findTopics(query).some(t=>t.id===id),query)
  }
  assert.ok(findTopics('현재완료 경험').some(t=>t.id==='I05'))
  for(const [query,id] of Object.entries({hers:'E07',ours:'E07',sometimes:'M09','by until':'MV4','가목적어':'J18','부정의문문':'G27','spend 시간':'K19','접속부사 종합':'NS5'})){
    assert.equal(findTopics(query)[0]?.id,id,query)
  }
  for(const [id,word] of Object.entries({E07:'hers',E10:'yourselves',F05:'isn’t',F12:'studies',G11:'a quarter to',I07:'yet',J04:'sounds',K07:'object to',M09:'sometimes',I15:'lying'})){
    const plan=createPlan(id)
    assert.ok(plan.pages.includes(id)&&render(plan,id).includes(word),id)
  }
  const examples=new Map()
  for (const [id,u] of Object.entries(units)){
    assert.ok(existsSync('public'+artwork(u.art)),id)
    assert.ok(u.chunks[u.focus]&&u.why&&u.scene&&u.translation&&reasons[id],id)
    assert.notEqual(u.example,sentence(id),id)
    assert.equal(new Set([sentence(id),u.example,practice[id][0]]).size,3,id)
    for(const s of [sentence(id),u.example,practice[id][0]]){
      const key=s.toLowerCase().replace(/[^a-z0-9]/g,'')
      assert.ok(key&&!examples.has(key),id+' and '+examples.get(key)+' duplicate '+s)
      examples.set(key,id)
    }
    assert.notEqual(u.answer,u.distractor,id)
    const [bad,good,explanation]=mistakes[id]
    assert.ok(explanation&&bad!==good&&!u.prompt.includes(good),id)
    assert.ok(!/[가-힣]/.test(u.example)&&u.translation!==u.meaning,id)
    assert.ok(u.chunks.every(c=>c.length===2&&c.every(Boolean)),id)
  }
  for(const [id,lines] of Object.entries(contrasts)){
    assert.equal(lines.length,sets[id].ids.length,id)
    for(const line of lines) assert.equal(line[1].split('*').length,3,id)
  }
  for (const {id,title} of library){
    assert.ok(findTopics(title).some(t=>t.id===id),title)
    if(sets[id]?.kind==='비교')assert.ok(contrasts[id],id)
    const plan=createPlan(id)
    if(sets[id]?.kind==='비교')assert.deepEqual(plan.pages,['overview'],id)
    assert.deepEqual(JSON.parse(JSON.stringify(makeSlide(plan,'test'))).focus,plan)
    const labels=pageLabels(id,plan.members)
    assert.ok(plan.members.every(k=>units[k]) && plan.pages.length && plan.pages.every(p=>labels[p]),id)
    assert.equal(new Set(plan.members).size,plan.members.length,id)
    for(const page of Object.keys(labels)){
      const html=render(plan,page)
      assert.ok(html.includes('<h2')&&!/undefined|구성을 확인/.test(html),id+' '+page)
      if(id==='B03')assert.doesNotMatch(html,/\b(may|should|must|will|could)\b/i)
      if(id==='CS1'&&page==='overview')assert.equal(html.match(/to read books/gi).length,4)
      count++
    }
    if(sets[id]?.kind==='종합')for(const key of plan.members){
      const subset={...plan,members:[key],pages:['overview']}
      assert.ok(render(subset,'overview').includes(renderToStaticMarkup(createElement('strong',null,units[key].title))),id+' '+key)
    }
  }
  console.log(library.length+' blocks, '+count+' available pages, '+Object.keys(units).length+' expressions verified')
} finally {await server.close()}
