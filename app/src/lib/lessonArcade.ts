import type {WordList} from './types'
import type {PracticeQuestion} from './grammarPractice'

export const arcadeNames={memory:'바닷속 메모리',snakes:'뱀과 사다리',village:'영어 마을 대작전 · 기본',villageQr:'영어 마을 대작전 · QR'}
export type ArcadeKind=keyof typeof arcadeNames
export type ArcadePick=Extract<PracticeQuestion,{mode:'pick'}>
export type ArcadeWords={kind:'words';listId:string;updatedAt:string;items:Pick<WordList['items'][number],'id'|'word'|'meaning'>[]}
export type ArcadeBank={kind:'bank';items:ArcadePick[]}
export type VillageGame='village'|'villageQr'
export type VillageQuestion={level?:string;title:string;text:string;answer:string;options:string[];hint:string}
type Pack<T>={id:string;label:string;rows:T[]}
export type VillageRewards={
 supplies?:boolean;differential?:boolean;draw?:boolean;threshold?:3|5|7;streak?:boolean;comeback?:boolean;music?:boolean
}
export type VillagePlan={
 rewards?:VillageRewards
 version:1; game:VillageGame; name:string; rounds:number; questionCount?:number; estimatedTime?:string; coinGoal?:number; humans:number; mode:number; repeatMode:number
 word:Pack<[string,string]>[]; grammar:Pack<VillageQuestion>[]; duels?:boolean
}
export type ArcadePlan=ClassicPlan|VillagePlan
export type ClassicPlan={
 version:1; game:Exclude<ArcadeKind,VillageGame>; name:string; source:ArcadeWords|ArcadeBank
 teams:number; goal:number; speed:number; mode:'meaning'|'easy'
}
export interface ArcadeSlide {id:string;kind:'arcade';arcade:ArcadePlan}
export function arcadeLabel(plan:ArcadePlan){return arcadeNames[plan.game]+' · '+plan.name}
export function arcadeWords(list:WordList):ArcadeWords{
 const items:ArcadeWords['items']=[]
 const seen=new Set<string>(), meanings=new Set<string>()
 for(const item of list.items){
  const word=item.word.trim(),meaning=item.meaning.trim()
  const a=word.toLowerCase(),b=meaning.toLowerCase()
  if(!a||!b||seen.has(a)||meanings.has(b)) continue
  seen.add(a);meanings.add(b)
  items.push({id:item.id,word,meaning})
 }
 return {kind:'words',listId:list.id,updatedAt:list.updated_at,items}
}
export function arcadePick(q:PracticeQuestion):q is ArcadePick{
 return q?.mode==='pick'&&!q.art&&Array.isArray(q.choices)&&q.choices.length>=2&&new Set(q.choices).size===q.choices.length&&q.choices.includes(q.answer)
}
export function readyArcade(plan:ArcadePlan){
 if(plan && 'rounds' in plan){
  const filled=(v:unknown)=>typeof v==='string'&&!!v.trim()
  return plan.version===1&&['village','villageQr'].includes(plan.game)&&Number.isInteger(plan.rounds)&&plan.rounds>=1&&plan.rounds<=10&&
   (plan.questionCount===undefined||Number.isSafeInteger(plan.questionCount)&&plan.questionCount>0)&&
   (plan.coinGoal===undefined||Number.isInteger(plan.coinGoal)&&plan.coinGoal>=10&&plan.coinGoal<=200&&plan.coinGoal%10===0)&&
   Number.isInteger(plan.humans)&&plan.humans>=1&&plan.humans<=(plan.game==='villageQr'?32:4)&&[0,1,2].includes(plan.mode)&&[0,1].includes(plan.repeatMode)&&
   Array.isArray(plan.word)&&plan.word.every(p=>Array.isArray(p?.rows)&&p.rows.length>=2&&p.rows.every(r=>Array.isArray(r)&&r.length===2&&r.every(filled)))&&
   Array.isArray(plan.grammar)&&plan.grammar.every(p=>Array.isArray(p?.rows)&&p.rows.length&&p.rows.every(q=>filled(q?.text)&&filled(q.hint)&&
    Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=4&&q.options.every(filled)&&q.options.includes(q.answer)))
 }
 const src=plan?.source
 return plan?.version===1&&['memory','snakes'].includes(plan.game)&&[2,3,4].includes(plan.teams)&&
  [4,6,10].includes(plan.goal)&&[970,1400,1950].includes(plan.speed)&&Array.isArray(src?.items)&&
  (src.kind==='words'?src.items.length>=4&&src.items.every(r=>r?.word&&r.meaning):
   src.kind==='bank'&&src.items.length>0&&src.items.every(arcadePick))
}
