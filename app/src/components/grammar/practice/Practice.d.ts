import type { ReactElement } from 'react'
import type { PracticePlan } from '../../../lib/grammarPractice'

type Settings = { plan:PracticePlan; onSave:(plan:PracticePlan)=>void }
export function RelatedPractice(props:{topic:string;onPick:Settings['onSave']}):ReactElement
export function QuestionBank(props:{query?:string;onClear?:()=>void;initialTopic?:string;onPick:Settings['onSave'];onIsland?:Settings['onSave']}):ReactElement
export function PracticeConfig(props: Settings & {onClose:()=>void}):ReactElement
export function Practice(props: {
  plan:PracticePlan; student?:boolean; present?:boolean; onSave?:Settings['onSave']
  onCue?:(action:'shown'|'submitted'|'revealed',index:number)=>void
}):ReactElement
