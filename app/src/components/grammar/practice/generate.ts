import {lex} from './lex'
import {linked} from './linked'
import {patterns} from './patterns'
import type {PracticeQuestion} from '../../../lib/grammarPractice'
import type {library} from '../focus/catalog'

type Topic=(typeof library)[number]
type Case={unit:string; cue:string; text:string; right:string; wrong:string; rule:string}
const amounts={세부:30,비교:30,종합:40,총정리:60}
// Normalization ignores case, punctuation, and substitutions of a student's name.
const studentNames=new RegExp('\\b('+['name','boy','girl'].flatMap(k=>lex[k].map(row=>row[0])).join('|')+')\\b','gi')
const identity=(s:string)=>norm(s.replace(studentNames,'STUDENT'))
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/g,'')
const upper=(s:string)=>s[0].toUpperCase()+s.slice(1)
const complete=(c:Case,bad=false)=>c.text.replace('____',bad?c.wrong:c.right)
const show=(c:Case,line:string)=>c.cue?c.cue+'  '+line:line
const letters=['A','B','C']

// Stable per-unit random streams keep a new topic from reshuffling other lessons.
function stream(key:string){
  let x=271828
  for(const ch of key)x=Math.imul(x^ch.charCodeAt(0),16777619)
  return (n:number)=>{
    x^=x<<13; x^=x>>>17; x^=x<<5
    return (x>>>0)%n
  }
}
function expand(unit:string,rule:string,template:string,rand:(n:number)=>number,chosen=new Map<string,string[]>()):Case|null{
  const line=template.replace(/\{([^{}]+)\}/g,(_,s:string)=>{
    const choices=s.split(';')
    return choices[rand(choices.length)]
  }).replace(/\$([a-zA-Z]+)(_?)(\d?)/g,(_,key:string,other:string,index:string)=>{
    const k=key+other,rows=lex[key]
    if(!rows)throw Error(unit+' missing vocabulary '+k)
    let row=chosen.get(k)
    if(!row){
      let i=rand(rows.length)
      if(other&&chosen.get(key)===rows[i])i=(i+1)%rows.length
      row=rows[i]
      chosen.set(k,row)
    }
    const token=row[Number(index)]
    if(!token)throw Error(unit+' missing form '+k+index)
    return token
  })
  const sep=line.lastIndexOf('~'),cue=sep<0?'':line.slice(0,sep)
  const s=line.slice(sep+1)
  const m=/\[([^/\]]+)\/([^\]]+)\]/.exec(s)
  if(!m)throw Error(unit+' missing pair '+s)
  const [right,wrong]=m.slice(1).map(w=>m.index?w.trim():upper(w.trim()))
  if(norm(right)===norm(wrong))return null
  if(chosen.has('he')&&chosen.has('name_')&&chosen.get('he')![0]===chosen.get('name_')![0])return null
  if(chosen.has('name')&&chosen.get('name')![0]===chosen.get('he')?.[0])return null
  const text=upper(s.replace(m[0],'____'))
  return {unit,cue,text,right,wrong,rule}
}

// A diagnostic mask means "this line contains the targeted error". Solve every
// offered alternative against the visible example before shuffling the options.
function choice(id:number,t:Topic,type:string,level:string,title:string,stem:string,why:string,
                options:string[],valid:boolean[],notes:string[],rand:(n:number)=>number):PracticeQuestion{
  const key=valid.indexOf(true)
  if(key<0||valid.lastIndexOf(true)!==key||new Set(options.map(norm)).size!==options.length)throw Error(t.id+' non-unique answer '+options)
  const order=options.map((_,i)=>i)
  for(let i=order.length-1;i>0;i--){
    const j=rand(i+1)
    ;[order[i],order[j]]=[order[j],order[i]]
  }
  return {topic:t.id,id,type,level,mode:'pick',title,stem,why,answer:options[key],
    choices:order.map(i=>options[i]),notes:order.map(i=>valid[i]?'':notes[i])}
}
function single(id:number,t:Topic,c:Case,n:number,rand:(n:number)=>number):PracticeQuestion{
  const why=complete(c)+'  '+c.rule
  const fill=show(c,c.text)
  const opts=[c.right,c.wrong]
  if(n%4===2&&/^[A-Za-z]+$/.test(c.right)&&!c.text.includes('→')){
    return {id,topic:t.id,type:'직접 입력',mode:'word',level:'실전',why,answer:c.right,
      title:'두 후보 중 맞는 말을 골라 한 단어로 쓰세요.  '+(rand(2)?opts:opts.reverse()).join(' / '),stem:fill}
  }
  const correction=n%4===1&&!c.text.includes('→')
  const displayed=correction&&rand(2)?c.wrong:c.right
  const stem=correction?show(c,c.text.replace('____','«'+displayed+'»')):fill
  const title=correction?'표시한 부분을 그대로 둘지, 고칠지 고르세요.':
    c.text.includes('→')?'화살표 뒤에 들어갈 답을 고르세요.':'뜻과 어법에 맞게 빈칸을 채우세요.'
  return choice(id,t,correction?'표현 고치기':'문장 완성',correction?'실전':n%4?'기본':'기초',
    title,stem,why,opts,opts.map(w=>w===c.right),['',c.rule],rand)
}
function multiple(id:number,t:Topic,rows:Case[],n:number,rand:(n:number)=>number){
  const review=t.kind==='총정리', contrast=t.kind==='비교'
  const diagnostic=review?n%3!==0:contrast?n%2===0:n%4===3
  const masks=Array.from({length:1<<rows.length},(_,i)=>i)
  const wrongAt=(mask:number,i:number)=>Boolean(mask&(1<<i))
  const printed=diagnostic?rand(masks.length):0
  const stem=rows.map((c,i)=>letters[i]+'. '+show(c,diagnostic?
    c.text.replace('____','«'+(wrongAt(printed,i)?c.wrong:c.right)+'»'):c.text)).join('\n')
  const why=rows.map((c,i)=>letters[i]+'. '+complete(c)+'  '+c.rule).join('\n')
  const task=diagnostic?(review?'세 항목을 검토하세요. ':contrast?'A와 B의 쓰임을 비교하세요. ':'두 항목을 검토하세요. ')+
    '« » 안을 고쳐야 하는 항목을 모두 표시한 보기는?':
    (review?'세 문법을 복습해요. ':contrast?'두 표현의 차이에 주의하세요. ':'두 규칙을 함께 적용하세요. ')+
    '빈칸에 들어갈 답을 순서대로 고르세요.'
  const title=t.kind==='총정리'?task:t.title+' · '+task
  const type=review?diagnostic?'총정리 검토':'세 문법 적용':contrast?diagnostic?'쓰임 비교':'표현 구별':diagnostic?'종합 교정':'종합 완성'
  const options:string[]=[],valid:boolean[]=[],notes:string[]=[]
  // Even and odd masks balance each position twice on three-line items.
  // No one option can be recovered by choosing the majority form in each slot.
  const parity=(mask:number)=>(mask^(mask>>1)^(mask>>2))&1
  for(const mask of masks){
    if(review&&parity(mask)!==parity(printed))continue
    const changed=rows.map((_,i)=>i).filter(i=>wrongAt(mask,i))
    const forms=rows.map((c,i)=>wrongAt(mask,i)?c.wrong:c.right)
    const conflict=rows.findIndex((c,i)=>diagnostic?
      wrongAt(mask,i)!==(complete(c,wrongAt(printed,i))!==complete(c)):
      forms[i]!==c.right)
    options.push(diagnostic?(changed.length?changed.map(i=>letters[i]).join(' · '):'모두 맞음'):forms.join('  /  '))
    valid.push(conflict<0)
    notes.push(conflict<0?'':letters[conflict]+'를 다시 봐요. '+rows[conflict].rule)
  }
  return choice(id,t,type,diagnostic?'심화':'실전',title,stem,why,options,valid,notes,rand)
}

export function populate(bank:PracticeQuestion[],topics:typeof library){
  const pools=new Map<string,Case[]>()
  const rules=new Map<string,{rule:string;frames:string[]}>()
  const used=new Set(bank.map(q=>identity(q.stem)))
  for(const row of patterns){
    const [head,...frames]=row.split('|')
    const unit=head.slice(0,3),rule=head.slice(4),rand=stream(unit),pool:Case[]=[]
    rules.set(unit,{rule,frames})
    const seen=new Set<string>()
    for(let i=0;i<500&&pool.length<120;i++){
      const c=expand(unit,rule,frames[i%frames.length],rand)
      if(!c)continue
      const key=identity(show(c,complete(c)))
      if(seen.has(key))continue
      seen.add(key)
      pool.push(c)
    }
    pools.set(unit,pool)
  }
  const counts=new Map<string,number>()
  for(const q of bank)counts.set(q.topic,(counts.get(q.topic)??0)+1)
  const groups=new Set<string>()
  const detail=new Set<string>()
  for(const t of topics){
    const rand=stream('items'+t.id)
    const base=1000000+((t.id.charCodeAt(0)-65)*400+['세부','종합','비교','총정리'].indexOf(t.kind)*100+Number(t.id.replace(/\D/g,'')))*100
    const width=t.kind==='세부'?1:t.kind==='총정리'?3:2
    const needed=amounts[t.kind]-(counts.get(t.id)??0)
    for(let n=0,tries=0;n<needed;tries++){
      if(tries>1500)throw Error('Insufficient distinct cases '+t.id+' '+n+' / '+needed)
      const members=t.ids, start=(n*width)%members.length
      const round=Math.floor(n*width/members.length)
      const shift=round%Math.max(1,members.length-width+1)
      const bindings=new Map<string,string[]>()
      const rows:Case[]=[]
      for(let i=0;i<width;i++){
        const unit=members[(start+i+(i?shift:0))%members.length]
        if(width===1){
          const pool=pools.get(unit)!
          rows.push(pool[tries%pool.length])
          continue
        }
        const {rule,frames}=rules.get(unit)!
        const template=linked[t.id]?.[unit]??frames[rand(frames.length)]
        const row=expand(unit,rule,template,rand,t.kind==='비교'?bindings:undefined)
        if(row)rows.push(row)
      }
      if(rows.length!==width)continue
      if(width===2&&rand(2))rows.reverse()
      if(new Set(rows.map(c=>c.unit)).size!==width)throw Error('Repeated objective '+t.id)
      const key=rows.map(c=>identity(complete(c))).sort().join('|')
      if(groups.has(key)||width>1&&!linked[t.id]&&rows.some(c=>detail.has(identity(complete(c)))&&pools.get(c.unit)!.length>38))continue
      const q=width===1?single(base+n,t,rows[0],n,rand):multiple(base+n,t,rows,n,rand)
      const signature=identity(q.stem)
      if(used.has(signature))continue
      used.add(signature)
      groups.add(key)
      if(width===1)detail.add(key)
      bank.push(q)
      n++
    }
  }
}
