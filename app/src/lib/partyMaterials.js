// Convert only playable text from teacher materials.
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
export function convert(record,grammar=false){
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
