import {lazy,Suspense} from 'react'
import type {ArcadePlan} from '../../lib/lessonArcade'
import type {IslandCue} from '../grammar/practice/island'
const Frame=lazy(()=>import('./ArcadeFrame'))
const Village=lazy(()=>import('./Village'))
export function ArcadePlayer({plan,cue,present=false}:{plan:ArcadePlan;cue?:IslandCue;present?:boolean}){
 if('rounds' in plan)return <Suspense fallback={<p>마을을 준비하고 있어요.</p>}><Village plan={plan} game={plan.game} present={present} cue={cue}/></Suspense>
 return <Suspense fallback={<p>게임을 불러오고 있어요.</p>}>
  <Frame key={JSON.stringify(plan)} plan={plan} cue={cue}/>
 </Suspense>
}
