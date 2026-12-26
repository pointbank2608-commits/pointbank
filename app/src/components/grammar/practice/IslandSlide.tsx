import {lazy, Suspense, useState} from 'react'
import {IslandButton} from './IslandSetup'
import {islandTitle, type IslandCue} from './island'
import type {PracticePlan} from '../../../lib/grammarPractice'
import {PracticeConfig} from './Practice'

const Board=lazy(()=>import('./IslandBoard'))

export function IslandSlide({plan,onSave,onCue}:{plan:PracticePlan;onSave?:(plan:PracticePlan)=>void;onCue?:IslandCue}){
  const [editing,edit]=useState(false)
  if(!plan.island)return null
  return <>
    {onSave&&<>
      <div className="island-editor">
        <IslandButton current={plan} onPick={onSave}>문법·게임판 바꾸기</IslandButton>
        <label>참가 팀<select value={plan.island.teams} onChange={e=>onSave({...plan,island:{version:1,teams:Number(e.target.value)}})}>
          {[2,3,4].map(n=><option key={n} value={n}>{n}팀</option>)}
        </select></label>
        <button type="button" onClick={()=>edit(true)}>문제 확인·교체 ({plan.questions.length})</button>
      </div>
      <p className="mb-3"><strong>{islandTitle(plan.questions)}</strong> · 게임판의 칸을 눌러 문제를 미리 보세요.</p>
      {editing&&<PracticeConfig plan={plan} onClose={()=>edit(false)} onSave={next=>{edit(false);onSave({...next,island:plan.island})}}/>}
    </>}
    <div style={onSave?{aspectRatio:'16/9',overflow:'hidden',borderRadius:16}:{height:'100%'}}>
      <Suspense fallback={<p>게임판을 준비하고 있어요.</p>}>
        <Board key={JSON.stringify(plan)} plan={plan} onCue={onSave?undefined:onCue}/>
      </Suspense>
    </div>
  </>
}
