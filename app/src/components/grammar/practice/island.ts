import { draw, getBank, library } from './bank'
import { patterns } from './patterns'
import type { PracticePlan, PracticeQuestion } from '../../../lib/grammarPractice'

export type IslandPlan = PracticePlan & { island: { version: 1; teams: number } }
export type IslandCue = (action:'shown'|'hint'|'revealed'|'submitted', index:number)=>void

export function islandPlan(topics:string[], teams:number, count:number, pinned:PracticeQuestion[]=[]):IslandPlan {
  const scope = new Set(topics)
  const ids = new Set(pinned.map(q=>q.id))
  if (!scope.size || ![11,17].includes(count) || ![2,3,4].includes(teams)
      || scope.size>count || ids.size!==pinned.length || pinned.length>count || pinned.some(q=>!scope.has(q.topic)))
    throw Error('게임판과 선택한 문제 수를 확인해 주세요.')
  const {bank,byId} = getBank()
  const pool = bank.filter(q=>scope.has(q.topic)&&!ids.has(q.id))
  // Fill least represented topics first, retaining the order and edits of hand-picked items.
  const hits = new Map([...scope].map(id=>[id,pinned.filter(q=>q.topic===id).length]))
  const candidates = draw(pool,pool.length).map(id=>{
    const q = byId.get(id)!
    const rank = hits.get(q.topic)!
    hits.set(q.topic,rank+1)
    return {rank,q}
  }).sort((a,b)=>a.rank-b.rank)
  const questions = [...pinned,...candidates.slice(0,count-pinned.length).map(c=>c.q)]
  if (questions.length!==count || new Set(questions.map(q=>q.topic)).size!==scope.size)
    throw Error('모든 문법을 담을 수 있도록 문제 수를 조정해 주세요.')
  return {version:1,topic:'grammar',island:{version:1,teams},questions}
}

const labels = new Map(library.map(t=>[t.id,t.title]))
const rules = new Map(patterns.map(row=>[row.slice(0,3),row.slice(4,row.indexOf('|'))]))
export function islandTitle(questions:PracticeQuestion[]){
  const topics = [...new Set(questions.map(q=>q.topic))]
  return (labels.get(topics[0])??'문법')+(topics.length>1?' 외 '+(topics.length-1)+'개':'')
}

export function islandCard(q:PracticeQuestion,index:number){
  const parts = q.mode==='order' ? q.parts : []
  const order = parts.map((_,i)=>i).sort((a,b)=>Math.sin(a*42+q.id)-Math.sin(b*42+q.id))
  if(order.every((k,i)=>k===i)) order.reverse()
  const options = q.mode==='pick'?q.choices:order.map(i=>parts[i])
  const answer = q.answer.trim()
  const words = answer.split(/\s+/)
  const initial = answer.replace(/[a-zA-Z가-힣]+/g, s=>s[0]+'＿'.repeat(Math.min(6,s.length-1)))
  const rule = rules.get(q.topic)
  const hints = [rule && !rule.includes(answer) ? rule :
    q.stem.includes('«')?'« » 부분을 앞뒤 말과 연결해 보세요. 맞는 표현은 그대로 두세요.':
    q.stem.includes('B.')?'A부터 한 줄씩 풀고, 그 줄과 맞지 않는 보기를 지워 보세요.':
    q.mode==='order'?'대문자로 시작하는 조각과 문장 부호가 붙은 조각을 먼저 찾아보세요.':
    q.stem.includes('____')?'빈칸 양옆의 단어를 이어 읽고, 어떤 형태가 들어가는지 생각해 보세요.':
    '이번에 연습하는 문법은 “'+(labels.get(q.topic)??q.type)+'”예요.']
  if(q.mode==='order') hints.push('첫 조각은 “'+parts[0]+'”예요.')
  else if(q.mode==='pick'&&options.length>2) hints.push('“'+options.find(o=>o!==q.answer)+'”은 제외해요.')
  else if(words.length>1) hints.push('예시 답은 '+words.length+'단어로 이루어져요.')
  else if(answer.length>1) hints.push('첫 글자는 “'+answer[0]+'”예요.')
  if(initial!==answer && (words.length>1 || answer.length>2)) hints.push('가려진 부분을 채워 보세요. '+initial)
  const art = ['height','weight','length','animals'].includes(q.art??'') ? '/grammar-scenes/'+q.art+'.svg' : ''
  return {title:q.title,stem:q.stem,mode:q.mode,choices:options,answer,note:q.why,hints,illustration:art,
    level:q.level,label:q.type,art:[[0,1,4,5,6,7,8,9,10,11,12,13,14][index%13]]}
}
