// The teacher browser reduces Classbank records to playable text. The server
// validates the reduced data a second time and never receives a login session.
const gameLibrary=(()=>{
 const names={word:'내 단어장',sentence:'문장 모음',grammar:'내 문법'}
 const clean=x=>typeof x==='string'?x.replaceAll('**','').trim().replace(/[ \t]+/g,' '):''
 const norm=x=>clean(x).normalize('NFKC').toLowerCase()
 const arr=x=>Array.isArray(x)?x:[]
 function pairs(input){
  const en=new Set(),ko=new Set(),result=[]
  for(const pair of input){
   const [w,m]=arr(pair).map(clean)
   if(!w||!m||w.length>96||m.length>80||en.has(norm(w))||ko.has(norm(m)))continue
   en.add(norm(w));ko.add(norm(m));result.push([w,m])
  }
  return result
 }
 function question(prompt,choices,answer,why){
  const q=clean(prompt),a=clean(answer),options=arr(choices).map(clean)
  if(!q||q.length>150||!a||!options.includes(a)||options.some(x=>!x||x.length>80))return
  if(new Set(options.map(norm)).size!==options.length||options.length<2)return
  const [b,c]=options.filter(x=>x!==a)
  return {q,a,b,c,why:clean(why).slice(0,300)||a}
 }
 // Anchor feedback to the original alternatives before the game shuffles lanes.
 function explainOptions(item){
  const choices=arr(item.options)
  if(!choices.length||!choices.every(x=>/^[A-Za-z].+[.?!]$/.test(clean(x))))return item.reason
  const index={'첫':0,'첫째':0,'첫 번째':0,'둘째':1,'두 번째':1,'셋째':2,'세 번째':2}
  return clean(item.reason).replace(/(첫 번째|두 번째|세 번째|첫째|둘째|셋째|첫) 문장/g,(match,n)=>{
   const text=clean(choices[index[n]])
   return text?'“'+text+'” 문장':match
  })
 }
 function grammarRows(block){
  const rows=[],seen=new Set()
  function add(item){
   if(!item||seen.has(norm(item.q)))return
   seen.add(norm(item.q));rows.push(item)
  }
  const {content={},focus={},practice={}}=block
  const workshop=content.workshop||{}
  for(const p of [...arr(practice.questions),...arr(focus.exercises?.questions)]){
   if(p?.mode==='pick'&&!p.art)add(question([p.title,p.stem].filter(Boolean).join('\n'),p.choices,p.answer,p.why))
  }
  const edited=Object.values(workshop.overrides||{})
  for(const p of edited)if(p?.kind==='choice')add(question(p.prompt,p.options,p.answer,explainOptions(p)))
  for(const p of [...arr(workshop.choices),...arr(workshop.meaningChoices),workshop.interpretation,workshop.reading]){
   if(p&&!edited.some(x=>x?.previousPrompt===p.prompt))add(question(p.prompt,p.options,p.options?.[p.correct],explainOptions(p)))
  }
  const examples=pairs([
   ...arr(content.examples).map((e,i)=>[e,content.translations?.[i]]),
   ...arr(workshop.models).map(m=>[m?.en,m?.ko]),
   ...arr(focus.members).map(id=>focus.cards?.[id]).filter(Boolean).map(card=>[arr(card.chunks).map(c=>c[0]).join(' '),card.meaning]),
   ...arr(focus.examples).filter(r=>r&&(!r[2]||arr(focus.members).includes(r[2])))
  ])
  if(examples.length>=2)examples.forEach(([en,ko],i)=>{
   const opts=[ko,examples[(i+1)%examples.length][1]]
   if(examples.length>2)opts.push(examples[(i+2)%examples.length][1])
   const item=question('문장의 뜻을 고르세요.\n'+en,opts,ko,en+' → '+ko)
   if(item&&!seen.has(norm(en)))add({...item,example:true})
  })
  return rows
 }
 // For English-only sets, the original sentence is the answer. Do not
 // offer two sentences built from the same words as competing answers.
 function orderPairs(input){
  const seen=new Set(),rows=[]
  for(const [text] of input){
   const original=clean(text)
   const words=original.replace(/[.,!?;:…“”"]/g,' ').trim().split(/\s+/).map(norm)
   if(words.length<2||words.length>14||new Set(words).size<2)continue
   const signature=words.slice().sort().join(' ')
   if(seen.has(signature))continue
   const mixed=[...words.slice(1),words[0]]
   const prompt='어순 찾기 · '+mixed.join(' / ')
   if(prompt.length>96||original.length>80)continue
   rows.push([prompt,original])
   seen.add(signature)
  }
  return rows
 }
 function convert(record,grammar=false){
  const block=record.block||{}
  const category=grammar?'grammar':record.kind==='sentence'?'sentence':'word'
  const label=clean(grammar?block.focus?.title||block.content?.name:record.name)||names[category]
  const input=arr(record.items).map(x=>[x?.word,x?.meaning])
  const rows=grammar?grammarRows(block):pairs(input)
  if(category==='sentence'&&rows.length<2){
   const ordered=orderPairs(input)
   if(ordered.length>=2)return {id:'my:sentence:'+record.id,category,label,count:ordered.length,rows:ordered,order:true}
  }
  return {id:'my:'+category+':'+record.id,category,label,count:rows.length,rows}
 }
 function validatePack(spec){
  const {category,label,rows}=spec.pack||{}
  const fail=()=>{throw Error('내 자료를 다시 불러와 주세요.')}
  if(!Object.hasOwn(names,category)||!new RegExp('^my:'+category+':[a-zA-Z0-9_-]{1,80}$').test(spec.source)||
   !clean(label)||label.length>240||!Array.isArray(rows)||rows.length<2||rows.length>48)fail()
  let checked
  if(category==='grammar'){
   checked=rows.map(r=>{
    const v=question(r?.q,[r?.a,r?.b,...(r?.c?[r.c]:[])],r?.a,r?.why)
    if(!v)fail()
    return {...v,example:r.example===true}
   })
   if(new Set(checked.map(r=>norm(r.q))).size!==rows.length)fail()
  }else checked=pairs(rows)
  if(checked.length!==rows.length)fail()
  return {category,label:clean(label),rows:checked}
 }
 function reference({game,source,size,style,seconds,lines}){
  return {game,source,size,style,seconds,...(source==='custom'?{lines}:{})}
 }
 function presetStore(storage,scope){
  const key='classbank.online.sets.v1.'+scope
  function list(){
   const sets=JSON.parse(storage.getItem(key)||'[]')
   if(!Array.isArray(sets))throw Error('저장한 세트를 읽을 수 없어요.')
   return sets
  }
  function save(title,plan,id){
   const name=title.trim(),sets=list()
   if(!name||name.length>40)throw Error('세트 이름을 40자 이내로 입력해 주세요.')
   if(sets.some(x=>x.id!==id&&norm(x.name)===norm(name)))throw Error('이미 같은 이름의 세트가 있어요.')
   if(id&&!sets.some(x=>x.id===id))throw Error('세트를 다시 선택해 주세요.')
   const item={id:id||crypto.randomUUID(),name,plan:plan.map(reference)}
   storage.setItem(key,JSON.stringify([item,...sets.filter(x=>x.id!==id)]))
   return item
  }
  function remove(id){storage.setItem(key,JSON.stringify(list().filter(x=>x.id!==id)))}
  return {list,save,remove}
 }
 return {convert,validatePack,reference,presetStore,names}
})()
if(typeof module!=='undefined')module.exports=gameLibrary
