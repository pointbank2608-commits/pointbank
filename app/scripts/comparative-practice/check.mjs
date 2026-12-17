// Run from app with node scripts/comparative-practice/check.mjs
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import assert from 'node:assert/strict'

process.env.VITE_SUPABASE_URL='http://127.0.0.1:54321'
process.env.VITE_SUPABASE_ANON_KEY='local-check-only'
globalThis.WebSocket??=class OfflineSocket { constructor(){throw Error('Unexpected real-time request')} }
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom',oxc:{jsx:{runtime:'automatic'}}})
try{
  const load=path=>server.ssrLoadModule('/src/'+path)
  const {getBank,areaTopics,draw,library,searchQuestions}=await load('components/grammar/practice/bank.ts')
  const {bank,byId}=getBank()
  const {practiceSlide}=await load('lib/grammarPractice.ts')
  const {defaultQuestions}=await load('components/grammar/practice/bank.ts')
  assert.ok(defaultQuestions.length>=5&&defaultQuestions.every(q=>q&&byId.has(q.id)))
  const {Practice,QuestionBank,result}=await load('components/grammar/practice/Practice.jsx')
  const quotas={세부:30,종합:40,비교:30,총정리:60}
  const blocks={세부:365,종합:84,비교:112,총정리:19}
  const clean=s=>s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/g,'')
  const seen=new Map()
  for(const [kind,count] of Object.entries(blocks)){
    assert.equal(library.filter(t=>t.kind===kind).length,count)
  }
  assert.equal(bank.length,18810)
  assert.equal(byId.size,bank.length)
  assert.equal(areaTopics.size,library.length)
  assert.equal(new Set(bank.map(q=>q.stem+'|'+q.answer)).size,bank.length)
  for(const [topic,members] of areaTopics){
    const pool=bank.filter(q=>members.has(q.topic))
    const kind=library.find(t=>t.id===topic).kind
    assert.equal(pool.length,quotas[kind],topic)
    assert.ok(pool.every(q=>q.topic===topic),topic)
    if(kind!=='세부'){
      const width=kind==='총정리'?3:2
      assert.ok(pool.every(q=>q.stem.split('\n').length===width&&q.choices.length===4),topic)
    }
    const ids=draw(pool,pool.length)
    assert.equal(new Set(ids).size,ids.length)
    assert.equal(new Set(ids.map(id=>byId.get(id).topic)).size,Math.min(ids.length,members.size),topic)
    assert.ok(ids.every(id=>members.has(byId.get(id).topic)))
  }
  assert.throws(()=>draw([],1))
  const plan={version:1,topic:'grammar',questions:bank}
  for(const q of bank){
    assert.ok(q.title&&q.why&&q.answer&&q.stem&&q.type&&q.level&&q.topic)
    assert.ok(Number.isSafeInteger(q.id))
    const signature=clean(q.stem)
    assert.ok(!seen.has(signature),'Duplicate '+q.id+' + '+seen.get(signature))
    seen.set(signature,q.id)
    if(q.id>=1000000){
      // Independent of generator masks, rebuild the sentences the student would
      // see for each possible answer, and compare with the worked examples.
      const lines=q.stem.split('\n').map(s=>s.replace(/^[ABC]\. /,''))
      const models=q.why.split('\n').map(s=>s.replace(/^[ABC]\. /,'').split('  ')[0])
      assert.equal(lines.length,models.length)
      assert.doesNotMatch(q.stem,/\$[a-z]|undefined|\[|\]/i)
      for(const model of models){
        assert.doesNotMatch(model,/\b(a (?!uniform\b)[aeiou]|an [bcdfgjklmnpqrstvwxz]|([a-z]{2,}) \2\b)/i,q.id+' '+model)
      }
      const choices=q.choices??q.title.split('  ').at(-1).split(' / ')
      const valid=choices.filter(option=>{
        const parts=option.split('  /  ')
        if(lines.length>1&&lines[0].includes('«')){
          const errors=lines.map((s,j)=>s.replace(/[«»]/g,'').endsWith(models[j])?'':'ABC'[j]).filter(Boolean)
          return option===(errors.join(' · ')||'모두 맞음')
        }
        return parts.length===lines.length&&lines.every((s,j)=>s.replace(/____|«[^»]+»/,parts[j]).endsWith(models[j]))
      })
      assert.deepEqual(valid,[q.answer],q.id+' '+q.stem+' '+q.why)
    }
    if(q.choices){
      assert.equal(q.choices.length,new Set(q.choices.map(clean)).size,q.id+' '+q.stem)
      assert.equal(q.notes.filter(n=>!n).length,1)
      assert.equal(q.choices[q.notes.indexOf('')],q.answer)
    }
    assert.equal(result(q,{open:false,value:q.answer}),null)
    if(q.mode==='write'){
      assert.equal(result(q,{open:true,value:q.answer}),null)
      assert.equal(result(q,{open:true,review:false}),false)
      assert.equal(result(q,{open:true,review:true}),true)
    }else{
      assert.equal(result(q,{open:true,value:q.answer}),true,q.topic)
      for(const value of q.choices??['xx'])assert.equal(result(q,{open:true,value}),value===q.answer,q.topic)
      if(q.parts)assert.equal(q.parts.join(' '),q.answer)
    }
  }
  const sample=bank.filter(q=>q.topic==='B03')
  assert.equal(sample.length,30)
  assert.deepEqual(searchQuestions(bank,'','B03','can 부탁'),sample)
  assert.deepEqual(new Set(searchQuestions(bank,'','','can 부탁').map(q=>q.topic)),new Set(['B03','BV3']))
  assert.ok(searchQuestions(bank,'C','','명사적 용법').length>=9)
  const slide=JSON.parse(JSON.stringify(practiceSlide('test',{...plan,questions:[byId.get(42),...sample.filter(q=>q.id!==42)]})))
  slide.practice.questions[0].title='선생님이 바꾼 질문'
  const html=props=>renderToStaticMarkup(createElement(Practice,{plan:slide.practice,present:true,...props}))
  assert.match(html({}),/선생님이 바꾼 질문/)
  assert.match(html({}),/예시·해설 보기/)
  assert.match(html({student:true}),/예시와 비교/)
  assert.doesNotMatch(html({student:true}),/문제 구성|take a picture of us/)
  const picker=renderToStaticMarkup(createElement(QuestionBank,{query:'can 부탁'}))
  assert.match(picker,/Can you로 부탁하기/)
  assert.match(picker,/불규칙 동사 216개/)
  assert.match(picker,/불규칙 비교급·최상급/)
  if(process.argv[2]){
    const {writeFileSync}=await import('node:fs')
    writeFileSync(process.argv[2],JSON.stringify({version:1,library,bank}))
  }
  console.log(library.length+' filters, '+bank.length+' items, local scoring and teacher edits verified')
}finally{await server.close()}
