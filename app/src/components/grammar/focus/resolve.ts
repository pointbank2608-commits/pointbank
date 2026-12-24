import type {GrammarSlide} from '../../../lib/types'
import type {GrammarPreset} from '../../../lib/myGrammar'
import {artwork,createPlan,planLabels,sentence,type FocusPlan,type SceneCard} from './catalog'
import {practice} from './practice'
import {units,sets} from './units'
import {originalTopics} from './sourceMap'

const legacy=new Map(originalTopics.map(row=>[row[0],row]))
export function imageFor(plan:FocusPlan,id:string){
  return plan.cards?.[id]?.image ?? artwork(units[id]?.art??'book')
}
export function planForId(id:string):FocusPlan|undefined {
  if(!id)return
  const key=id.replace(/^focus-v1-/,'')
  if(Object.hasOwn(units,key)||Object.hasOwn(sets,key))return createPlan(key)
  const row=legacy.get(id)
  if(!row)return
  const [,,title,ids]=row
  if(ids.length===1)return createPlan(ids[0])
  const exact=Object.keys(sets).find(k=>sets[k].ids.length===ids.length&&ids.every(v=>sets[k].ids.includes(v)))
  if(exact)return createPlan(exact)
  // Put one example of each named modal first, before the finer distinctions.
  const first=id==='m-modals'?['B03','B09','B12','B16']:[]
  const members=[...new Set([...first,...ids])]
  const parent=Object.keys(sets).filter(k=>sets[k].kind!=='비교'&&members.every(v=>sets[k].ids.includes(v))).sort((a,b)=>sets[a].ids.length-sets[b].ids.length)[0]
  return {version:1,topic:parent??id,title,collection:members,members,pages:['overview','scene','parts','examples','errors']}
}
type Input=Pick<GrammarSlide,'grammarId'|'focus'|'content'>
const clean=(s:string)=>s.replaceAll('**','').trim()
export function resolveFocus({grammarId,focus,content}:Input):FocusPlan|undefined {
  if(focus)return focus
  const base=planForId(grammarId)
  if(!content)return base
  // Convert authored scenes to independent cards. Never infer a catalog topic from a teacher title.
  const cards:Record<string,SceneCard>={}
  const notes=new Map<string,string>()
  for(const step of content.steps??[]){
    const practice=step.practice
    if(!practice)continue
    for(const [q,a] of practice.why??[])if(q&&a)notes.set(q,a)
    if(!('panels' in practice))continue
    for(const p of practice.panels??[]){
      if(!p.chunks?.length)continue
      const text=p.chunks.join(' ')
      if(Object.values(cards).some(v=>v.chunks.map(c=>c[0]).join(' ')===text&&v.scene===(p.setting??'')))continue
      cards['saved'+Object.keys(cards).length]={
        title:p.label||content.name,scene:p.setting??'',meaning:p.meaning,why:p.rationale??content.explain,
        image:p.image,response:p.response,chunks:p.chunks.map((c,i)=>[c,p.glosses?.[i]??'']),focus:0,
      }
    }
  }
  const examples=content.examples.map((en,i):[string,string]=>[clean(en),content.translations?.[i]??''])
  if(!Object.keys(cards).length&&base)return {...base,title:content.name,examples}
  if(!Object.keys(cards).length&&examples.length){
    const [en,meaning]=examples[0]
    cards.saved0={title:content.name,scene:content.goal??content.pattern,meaning,why:content.explain,chunks:[[en,meaning]],focus:0}
  }
  const members=grammarId==='m-modals'&&base?[...base.members.slice(0,4),...Object.keys(cards)]:Object.keys(cards)
  if(!members.length)return
  const plan:FocusPlan={version:1,topic:base?.topic??grammarId,title:content.name,collection:members,members,cards,examples,notes:[...notes],pages:[]}
  plan.pages=Object.keys(planLabels(plan))
  return plan
}

export function focusPreset(plan:FocusPlan,previous?:GrammarPreset):GrammarPreset {
  const examples=plan.members.map((id):[string,string]=>[
    plan.cards?.[id]?.chunks.map(c=>c[0]).join(' ')??sentence(id),
    plan.cards?.[id]?.meaning??units[id].meaning])
  for(const [en,ko,key] of plan.examples??[]){
    if(!key||plan.members.includes(key))examples.push([en,ko])
  }
  for(const id of plan.members){
    if(units[id])examples.push([units[id].example,units[id].translation],[practice[id][0],practice[id][1]])
  }
  const unique=examples.filter(([en],i)=>examples.findIndex(row=>row[0]===en)===i)
  return {grammarId:previous?.grammarId??'focus-v1-'+plan.topic,focus:plan,content:{
    ...previous?.content,steps:undefined,workshop:undefined,name:plan.title,pattern:examples[0][0],explain:plan.cards?.[plan.members[0]]?.why??units[plan.members[0]]?.why??plan.title,
    examples:unique.map(r=>r[0]),translations:unique.map(r=>r[1])
  }}
}
