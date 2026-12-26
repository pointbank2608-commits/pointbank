import type { GrammarSlide } from './types'
import type { SoloStep } from './soloLessons'
import { defaultQuestions, describe } from '../components/grammar/practice/bank'

export type PracticeQuestion = {
  id:number; topic:string; type:string; level:string; title:string; stem:string; why:string; answer:string
  art?:'height'|'length'|'weight'|'animals'|null
} & (
  | {mode:'pick'; choices:string[]; notes:string[]}
  | {mode:'order'; parts:string[]}
  | {mode:'word'|'write'}
)
export type PracticePlan = {
  version:1; topic:'grammar'; questions:PracticeQuestion[]
  /** Classroom presentation of this exact question snapshot. */
  island?: {version:1; teams:number}
}

// Save the selected version, including teacher edits, so that a later bank revision
// cannot silently change an existing class or the answers of a saved assignment.
export function recommendedPractice():PracticePlan {
  return {version:1,topic:'grammar',questions:defaultQuestions.slice()}
}
export function practiceSlide(id:string,practice:PracticePlan= recommendedPractice()):GrammarSlide {
  return {id, kind:'grammar', grammarId:'practice-v1',practice}
}
export function practiceLabel(plan:PracticePlan){
  if(plan.island) return '보물섬 문법 탐험 · '+describe(plan.questions)+' · '+plan.questions.length+'문제'
  return describe(plan.questions)+' 연습 · '+plan.questions.length+'문제'
}

export function practiceSteps(plan:PracticePlan):SoloStep[]{
  return plan.questions.map((q):SoloStep=>{
    const prompt=q.title+'\n'+q.stem
    const meta={practiceItem:q.topic+'-v'+plan.version+'-'+q.id,practiceExplanation:q.why}
    switch(q.mode){
      case 'pick':
        return {...meta,t:'pickCorrect',prompt,options:q.choices,answer:q.choices.indexOf(q.answer),
          imageUrl:q.art?'/grammar-scenes/'+q.art+'.svg':undefined,why:''}
      case 'word':
        return {...meta,t:'gapType',sentence:q.stem,ko:q.title,word:q.answer.trim(),
          first:q.answer.trim()[0],length:q.answer.trim().length}
      case 'order': {
        const words=q.parts.map((_,i)=>i).sort((a,b)=>Math.sin(a*42+q.id)-Math.sin(b*42+q.id))
        if(words.every((n,i)=>n===i))words.reverse()
        return {...meta,t:'orderWrite',ko:prompt,words:words.map(i=>q.parts[i]),answer:q.answer}
      }
      case 'write':
        return {...meta,t:'condWrite',ko:prompt,model:q.answer,
          conditions:[{text:'영어로 3단어 이상 써 보세요. 뜻이 맞는지는 예시와 직접 비교해요.',min:3}]}
    }
  })
}
