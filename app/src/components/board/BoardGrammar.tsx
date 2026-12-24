import { useState } from 'react'
import { ChooseFocus } from '../grammar/focus/ChooseFocus'
import { FocusBoard } from '../grammar/focus/FocusBoard'
import type { FocusPlan } from '../grammar/focus/catalog'

export default function BoardGrammar(){
  const [plan,set]=useState<FocusPlan>()
  if(!plan)return <div data-board-grammar-picker className="fg-scroll mx-auto h-full max-w-5xl overflow-auto p-4">
    <ChooseFocus label="열기" onChoose={set}/>
  </div>
  return <div data-board-grammar-view className="fg flex h-full flex-col gap-2 p-3">
    <div className="fg-row"><button data-board-grammar-list type="button" onClick={()=>set(undefined)}>‹ 문법 목록</button><strong>{plan.title}</strong></div>
    <div className="min-h-0 flex-1"><FocusBoard plan={plan} teach/></div>
  </div>
}
