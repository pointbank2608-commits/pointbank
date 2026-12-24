import {createPlan,library,planLabels,type FocusPlan} from './catalog'
import type {PhotoSource} from '../../../../../supabase/functions/extract-textbook/focus'
import {getBank} from '../practice/bank'
import {units} from './units'

export function withExercises(plan:FocusPlan,count:number,grade:number):FocusPlan{
  if(!count||plan.members.some(id=>!units[id]))return plan
  const all=library.find(t=>t.id===plan.topic)
  if(!all&&!plan.collection)throw Error('incompleteGrammar')
  const topics=all&&plan.members.length===all.ids.length&&plan.members.every(id=>all.ids.includes(id))?[plan.topic]:plan.members
  const bank=getBank().bank
  const preferred=grade<=6?'기초':grade<=9?'기본':'심화'
  const lists=topics.map(topic=>bank.filter(q=>q.topic===topic).sort((a,b)=>Number(b.level===preferred)-Number(a.level===preferred)))
  const questions=Array.from({length:count},(_,i)=>lists[i%lists.length][Math.floor(i/lists.length)]).filter(Boolean)
  if(questions.length!==count)throw Error('incompleteGrammar')
  return {...plan,grade,pages:[...plan.pages.filter(k=>k!=='exercises'&&k!=='quiz'),'exercises'],exercises:{version:1,topic:'grammar',questions}}
}

export function photoPlan(source:PhotoSource,grade:number,count:number):FocusPlan{
  const topic=library.find(t=>t.id===source?.topic)
  if(!topic||!source.members?.length||!source.members.every(id=>topic.ids.includes(id)))throw Error('incompleteGrammar')
  const base=createPlan(topic.id)
  const members=topic.id==='BT'&&source.members.length===topic.ids.length?base.members:source.members
  const plan:FocusPlan={...base,grade,members,cards:{},examples:[]}
  if(plan.members.length<topic.ids.length){
    plan.title=plan.members.map(id=>units[id].title).join(' · ')
    plan.collection=plan.members
    plan.pages=Object.keys(planLabels(plan)).filter(k=>!['quiz','exam'].includes(k))
  }
  for(const row of source.examples){
    if(!plan.members.includes(row.member))throw Error('incompleteGrammar')
    plan.examples!.push([row.english,row.korean,row.member])
    plan.cards![row.member]??={title:units[row.member].title,scene:row.scene,why:row.why,meaning:row.korean,
      chunks:row.chunks.map(c=>[c.en,c.ko]),focus:row.focus}
  }
  if(plan.examples?.length&&!plan.pages.includes('examples'))plan.pages.push('examples')
  return withExercises(plan,count,grade)
}
