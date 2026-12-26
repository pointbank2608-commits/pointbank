import {lazy,Suspense} from 'react'
import type {ArcadePlan} from '../../lib/lessonArcade'
import type {IslandCue} from '../grammar/practice/island'
const Frame=lazy(()=>import('./ArcadeFrame'))
export function ArcadePlayer({plan,cue}:{plan:ArcadePlan;cue?:IslandCue}){
 return <Suspense fallback={<p>게임을 불러오고 있어요.</p>}>
  <Frame key={JSON.stringify(plan)} plan={plan} cue={cue}/>
 </Suspense>
}
