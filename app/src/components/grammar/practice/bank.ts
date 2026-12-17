import { bank as comparative, recommended } from './questions.mjs'
import { populate } from './generate'
import { units } from '../focus/units'
import { areas, library, sentence } from '../focus/catalog'
import { reasons } from '../focus/feedback'
import type { PracticeQuestion } from '../../../lib/grammarPractice'

export { areas, library, recommended }
const topics=[
  1,1,1,1,1, 2,2,2,2,3, 1,1,1,3,4, 1,1,1,1,1,
  2,2,1,3,5, 1,1,3,6,4, 7,12,1,3,15, 2,5,3,1,14
]
const bank:PracticeQuestion[]=comparative.map(q=>({
  ...q,topic:'A'+String(topics[q.id-1]).padStart(2,'0')
} as PracticeQuestion))

// Reserve ten stable IDs per unit for existing lessons.
for(const [topic,u] of Object.entries(units)){
  const base=topic.charCodeAt(0)*10000+Number(topic.slice(1))*10
  const pick=(id:number,title:string,stem:string,answer:string,wrong:string,why:string,note:string,type:string,level:string)=>{
    const reverse=(topic.charCodeAt(0)+Number(topic.slice(1))+id)%2
    bank.push({topic,id:base+id,title,stem,mode:'pick',answer,why,type,level,
      choices:reverse?[wrong,answer]:[answer,wrong],notes:reverse?[note,'']:['',note]})
  }
  pick(1,'우리말과 뜻이 같은 문장을 고르세요.',u.translation,u.example,sentence(topic),
    u.example+'는 “'+u.translation+'”라는 뜻이에요. 다른 보기는 “'+u.meaning+'”라는 뜻이에요.',
    '고른 문장은 “'+u.meaning+'”라는 뜻이에요.','뜻 고르기','기초')
  pick(2,'문맥과 어법에 맞는 답을 고르세요.',(topic==='E10'?'혼자 힘으로 배웠어요. ':'')+u.prompt,u.answer,u.distractor,
    reasons[topic],reasons[topic],'문장 완성','기본')
  const parts=u.chunks.map(([en])=>en)
  bank.push({topic,id:base+3,title:'우리말 뜻에 맞게 조각을 배열하세요.',stem:(topic==='O04'?'관계대명사를 생략해요. ':topic==='O03'?'that을 넣어요. ':'')+u.meaning,
    mode:'order',answer:parts.join(' '),why:u.why,type:'문장 배열',level:'실전',parts})
}
bank.push(
  {id:41,topic:'B03',type:'문장 완성',level:'기본',mode:'word',title:'친구에게 창문을 열어 달라고 부탁해요.',
    stem:'open을 알맞은 모양으로 써 보세요.\nCan you ____ the window?',answer:'open',
    why:'Can you 뒤에는 행동을 나타내는 말의 기본 모양이 와요. opens나 to open으로 바꾸지 않아요.'},
  {id:42,topic:'B03',type:'직접 영작',level:'심화',mode:'write',title:'Can you로 친구에게 부탁해 보세요.',
    stem:'모둠 사진을 찍고 싶어요. 친구에게 우리 사진을 한 장 찍어 달라고 영어로 부탁하세요.',
    answer:'Can you take a picture of us?',why:'사진을 찍어 줄 사람은 친구니까 you예요. take a photo of us도 같은 뜻이에요.'}
)
// Labels and saved student lessons must not instantiate the teacher's full library.
let cached:{bank:PracticeQuestion[];byId:Map<number,PracticeQuestion>}|undefined
export function getBank(){
  if(!cached){
    const all=bank.slice()
    populate(all,library)
    cached={bank:all,byId:new Map(all.map(q=>[q.id,q]))}
  }
  return cached
}
export const defaultQuestions=recommended.map((id:number)=>bank.find(q=>q.id===id)!)
export const areaTopics=new Map(library.map(t=>[t.id,new Set([t.id])]))
const labels=new Map(library.map(t=>[t.id,(t.kind==='세부'?'':'['+t.kind+'] ')+t.title]))
export const topicName=(topic:string)=>labels.get(topic)??topic
export function searchQuestions(items:PracticeQuestion[],area:string,topic:string,query:string){
  const scope=items.filter(q=>(!area||q.topic[0]===area)&&(!topic||areaTopics.get(topic)?.has(q.topic)))
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if(!terms.length)return scope
  const match=(s:string)=>terms.every(t=>s.toLowerCase().includes(t))
  // Explicit grammar names take precedence over incidental words in a prompt.
  const names=(q:PracticeQuestion)=>areas[q.topic[0]]+' '+topicName(q.topic)
  const direct=scope.filter(q=>match(names(q)))
  if(direct.length)return direct
  return scope.filter(q=>match([names(q),q.title,q.stem,q.answer,q.type,...(q.mode==='pick'?q.choices:[])].join(' ')))
}

export function describe(qs:PracticeQuestion[]){
  if(!qs.length)return '문법'
  const groups=[...new Set(qs.map(q=>q.topic[0]))]
  if(groups.length!==1)return '여러 문법'
  if(qs.every(q=>q.topic===qs[0].topic))return topicName(qs[0].topic)
  return groups[0]==='A' && qs.every(q=>/^A0[1-6]$/.test(q.topic))?'비교급':areas[groups[0]]
}

// Draw without replacement. Visit different grammar points before repeating one.
export function draw(pool:PracticeQuestion[],count:number){
  if(!Number.isInteger(count)||count<1||count>pool.length)throw Error('문제 수를 확인하세요.')
  const shuffled=pool.slice()
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]
  }
  const hits=new Map<string,number>()
  return shuffled.map(q=>{
    const rank=hits.get(q.topic)??0
    hits.set(q.topic,rank+1)
    return {rank,id:q.id}
  }).sort((a,b)=>a.rank-b.rank).slice(0,count).map(x=>x.id)
}
