import {useRef} from 'react'
import { drawRoundedDie } from '../../../lib/roundedDie'
import * as motion from '../../../lib/diceMotion'
import type { PracticePlan } from '../../../lib/grammarPractice'
import { islandCard, islandTitle, type IslandCue } from './island'
import shell from '../../../../scripts/grammar-island/template.html?raw'
import game from '../../../../scripts/grammar-island/game.js?raw'
import styles from '../../../../scripts/grammar-island/style.css?inline'
import clay from '../../clay-dice.css?inline'

// Isolate the board's viewport units, keyboard events, and fullscreen dialog.
// Only static application code goes into the document. Lesson data is passed as values.
const page = shell.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+clay+styles+'</style>')
  .replace(/<script src="[^"]+"><\/script>/g,'')

export default function IslandBoard({plan,onCue}:{plan:PracticePlan;onCue?:IslandCue}){
  const cue = useRef(onCue)
  cue.current = onCue
  const {questions,island}=plan
  if (!island || ![11,17].includes(questions.length) || ![2,3,4].includes(island.teams))
    return <p role="alert">수업 만들기에서 보물섬 문제와 팀 수를 다시 선택해 주세요.</p>
  return <iframe className="h-full w-full border-0" allowFullScreen title="보물섬 문법 탐험" srcDoc={page}
    onLoad={e=>{
      const node=e.currentTarget
      const frame=node.contentWindow
      if(!frame || !frame.document.getElementById('stage') || frame.document.getElementById('board-engine'))return
      Object.assign(frame,{
        islandDie:{...motion,drawRoundedDie},
        bankGame:{title:islandTitle(questions),teams:island.teams,cards:questions.map(islandCard),
          observe:(action:Parameters<IslandCue>[0],index:number)=>{
            if(!node.isConnected)return
            cue.current?.(action,index)
          }}
      })
      const script=frame.document.createElement('script')
      script.id='board-engine'
      script.textContent=game
      frame.document.body.appendChild(script)
    }}/>
}
