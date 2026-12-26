import type {WordList} from './types'
import type {PracticeQuestion} from './grammarPractice'

export const arcadeNames={memory:'바닷속 메모리',snakes:'뱀과 사다리'}
export type ArcadeKind=keyof typeof arcadeNames
export type ArcadePick=Extract<PracticeQuestion,{mode:'pick'}>
export type ArcadeWords={kind:'words';listId:string;updatedAt:string;items:Pick<WordList['items'][number],'id'|'word'|'meaning'>[]}
export type ArcadeBank={kind:'bank';items:ArcadePick[]}
export type ArcadePlan={
 version:1; game:ArcadeKind; name:string; source:ArcadeWords|ArcadeBank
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
 const src=plan?.source
 return plan?.version===1&&['memory','snakes'].includes(plan.game)&&[2,3,4].includes(plan.teams)&&
  [4,6,10].includes(plan.goal)&&[970,1400,1950].includes(plan.speed)&&Array.isArray(src?.items)&&
  (src.kind==='words'?src.items.length>=4&&src.items.every(r=>r?.word&&r.meaning):
   src.kind==='bank'&&src.items.length>0&&src.items.every(arcadePick))
}
