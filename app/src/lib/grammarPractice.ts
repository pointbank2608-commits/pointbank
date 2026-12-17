import type { GrammarSlide } from './types'
import { defaultQuestions, describe } from '../components/grammar/practice/bank'

export type PracticeQuestion = {
  id:number; topic:string; type:string; level:string; title:string; stem:string; why:string; answer:string
  art?:'height'|'length'|'weight'|'animals'|null
} & (
  | {mode:'pick'; choices:string[]; notes:string[]}
  | {mode:'order'; parts:string[]}
  | {mode:'word'|'write'}
)
export type PracticePlan = { version:1; topic:'grammar'; questions:PracticeQuestion[] }

// Save the selected version, including teacher edits, so that a later bank revision
// cannot silently change an existing class or the answers of a saved assignment.
export function recommendedPractice():PracticePlan {
  return {version:1,topic:'grammar',questions:defaultQuestions.slice()}
}
export function practiceSlide(id:string,practice:PracticePlan= recommendedPractice()):GrammarSlide {
  return {id, kind:'grammar', grammarId:'practice-v1',practice}
}
export function practiceLabel(plan:PracticePlan){
  return describe(plan.questions)+' 연습 · '+plan.questions.length+'문제'
}
