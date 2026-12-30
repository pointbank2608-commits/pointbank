import {useState} from 'react'
import {createPortal} from 'react-dom'
import LessonGame from '../../../scripts/english-arcade/LessonGame'
import styles from '../../../scripts/english-arcade/style.css?inline'
import {arcadeNames,readyArcade,type ClassicPlan as ArcadePlan} from '../../lib/lessonArcade'
import type {IslandCue} from '../grammar/practice/island'

// The game shares React and the common sensor sink, but owns its viewport and styles.
// No lesson data is interpolated into the iframe source.
const shell='<!doctype html><html lang="ko"><head><meta charset="UTF-8"><style>'+styles+
 '.prompt small,.turn small{max-width:80vw;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}.turn{min-width:0}.turn small{max-width:100%}.reef strong.long{font-size:clamp(13px,min(1.7vw,2.6vh),24px)}.stem,.answers{overflow-wrap:anywhere}</style></head><body></body></html>'
export default function ArcadeFrame({plan,cue}:{plan:ArcadePlan;cue?:IslandCue}){
 const [doc,set]=useState<Document|null>(null)
 if(!readyArcade(plan))return <p role="alert">게임 설정에서 단어장이나 문제은행을 다시 선택해 주세요.</p>
 return <>
  <iframe title={arcadeNames[plan.game]} srcDoc={shell} className="block h-full w-full border-0"
    onLoad={e=>set(e.currentTarget.contentDocument)}/>
  {doc?.body&&doc.defaultView&&createPortal(<LessonGame plan={plan} cue={cue} host={doc.defaultView}/>,doc.body)}
 </>
}
