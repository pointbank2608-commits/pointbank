import {useEffect,useMemo,useRef,useState,type CSSProperties,type PointerEvent} from 'react';
import {useTranslation} from 'react-i18next';
import AccessibleDialog from '../AccessibleDialog';
import {speak} from '../../lib/speech';
import {useLearningActivity} from '../../lib/learningSensors/useLearningActivity';
import type {SensorContext} from '../../lib/learningSensors/core';
import {sceneAnswerMatches,sceneChoices,shuffledScene,type DictionaryScene,type SceneTarget} from '../../lib/dictionaryScenes';
import './dictionary-scenes.css';

type Mode='learn'|'quiz';
type Response={entryId:string;senseNumber:number;sceneVersion:string;spotId:string;response:string;firstResponse:{value:string;elapsedMs:number;method:string}|null;firstCorrect:boolean;attempts:number;helped:boolean;elapsedMs:number};
type Round={target:SceneTarget;choices:SceneTarget[]};
const makeDeck=(targets:SceneTarget[],choices=targets):Round[]=>shuffledScene(targets).map(target=>({target,choices:sceneChoices(target,choices)}));

/** Dictionary exploration is group practice without a learner/run identity. Observations remain
 * in memory. A future authorised player can supply the shared sensor context; no client score
 * is submitted as server-verified recall. */
export default function DictionarySceneGame({scene,targets,initialMode,onClose,sensorContext}: {
 scene:DictionaryScene;targets:SceneTarget[];initialMode:Mode;onClose:()=>void;sensorContext?:SensorContext;
}){
 const {t}=useTranslation();const tr=(key:string,args?:Record<string,unknown>)=>t('dictionaryScene.'+key,args);
 const [mode,setMode]=useState<Mode>(initialMode);
 const [deck,setDeck]=useState(()=>initialMode==='quiz'?makeDeck(targets):[] as Round[]);
 const [round,setRound]=useState(0);const [responses,setResponses]=useState<Response[]>([]);
 const [activeId,setActiveId]=useState<string|null>(null);const [visited,setVisited]=useState<string[]>([]);
 const [point,setPoint]=useState({x:50,y:30});const [answer,setAnswer]=useState('');
 const [attempts,setAttempts]=useState(0);const [hint,setHint]=useState(false);const [solved,setSolved]=useState(false);
 const [feedback,setFeedback]=useState<'correct'|'retry'|'revealed'|null>(null);
 const [inputMode,setInputMode]=useState<'choice'|'typing'>('choice');
 const [imageState,setImageState]=useState<'loading'|'ready'|'error'>('loading');const [imageRevision,setImageRevision]=useState(0);
 const [stageWidth,setStageWidth]=useState(800);const stage=useRef<HTMLDivElement>(null);const input=useRef<HTMLInputElement>(null);
 const started=useRef(performance.now());const lock=useRef(false);const firstResponse=useRef<Response['firstResponse']>(null);
 const finished=mode==='quiz' && deck.length>0 && round>=deck.length;
 const current=deck[round];const target=mode==='quiz'?current?.target:targets.find(s=>s.id===activeId);
 const position=target?targets.findIndex(s=>s.id===target.id):null;
 const observe=useLearningActivity(sensorContext,position,mode==='quiz'?round:null);
 const missed=useMemo(()=>targets.filter(s=>responses.some(r=>r.spotId===s.id&&!r.firstCorrect)),[targets,responses]);
 useEffect(()=>{const el=stage.current;if(!el)return;const resize=()=>setStageWidth(el.clientWidth);resize();const ro=new ResizeObserver(resize);ro.observe(el);return()=>ro.disconnect();},[finished]);
 useEffect(()=>{started.current=performance.now();lock.current=false;},[round,mode,deck]);
 function learnSpot(s:SceneTarget){setActiveId(s.id);setPoint({x:s.x,y:s.y});setVisited(old=>old.includes(s.id)?old:[...old,s.id]);observe('revealed',targets.indexOf(s));}
 function moveLens(event:PointerEvent<HTMLDivElement>){
  if(mode!=='learn'||imageState!=='ready'||(event.pointerType!=='mouse'&&!event.currentTarget.hasPointerCapture(event.pointerId)))return;
  const rect=event.currentTarget.getBoundingClientRect();const p={x:Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)),y:Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100))};
  const closest=targets.map(s=>({s,d:Math.hypot((p.x-s.x)/s.rx,(p.y-s.y)/s.ry)})).sort((a,b)=>a.d-b.d)[0];
  setPoint(p);if(closest?.d<=1.4){if(activeId!==closest.s.id)learnSpot(closest.s);}
 }
 function resetQuestion(){setAnswer('');setAttempts(0);setHint(false);setSolved(false);setFeedback(null);lock.current=false;firstResponse.current=null;}
 function startQuiz(pool=targets){setDeck(makeDeck(pool,targets));setRound(0);setResponses([]);resetQuestion();setMode('quiz');}
 function changeMode(next:Mode){if(next===mode)return;if(next==='quiz')startQuiz();else{setMode('learn');setActiveId(null);setFeedback(null);}}
 function respond(value:string,reveal=false){
  if(!current||solved||lock.current||imageState!=='ready'||(!reveal&&!value.trim()))return;
  if(!reveal&&!firstResponse.current)firstResponse.current={value,elapsedMs:Math.round(performance.now()-started.current),method:inputMode};
  const correct=!reveal&&sceneAnswerMatches(current.target,value);observe(reveal?'revealed':'submitted');
  if(!correct&&!reveal){setAttempts(n=>n+1);setFeedback('retry');setAnswer('');input.current?.focus();return;}
  lock.current=true;setSolved(true);setFeedback(reveal?'revealed':'correct');
  setResponses(old=>[...old,{entryId:current.target.entry.id,senseNumber:current.target.entry.sense_number,sceneVersion:scene.version,firstResponse:firstResponse.current,spotId:current.target.id,response:reveal?'':value,firstCorrect:correct&&attempts===0&&!hint,attempts:attempts+(reveal?0:1),helped:hint||reveal,elapsedMs:Math.round(performance.now()-started.current)}]);
 }
 function audio(text:string){observe('audio');speak(text);}
 const focus=mode==='quiz'&&target?{x:target.x,y:target.y}:point;
 const lensSize=Math.min(142,Math.max(82,stageWidth*.22));const zoom=2.15;
 const lensStyle={width:lensSize,height:lensSize,left:Math.max(lensSize/2,Math.min(stageWidth-lensSize/2,focus.x/100*stageWidth)),top:Math.max(lensSize/2,Math.min(stageWidth*.75-lensSize/2,focus.y/100*stageWidth*.75)),backgroundImage:'url('+scene.image+')',backgroundSize:stageWidth*zoom+'px '+stageWidth*.75*zoom+'px',backgroundPosition:(lensSize/2-focus.x/100*stageWidth*zoom)+'px '+(lensSize/2-focus.y/100*stageWidth*.75*zoom)+'px'} as CSSProperties;
 return <AccessibleDialog label={tr(scene.id+'Title')} onClose={onClose} className="dictionary-scene-dialog">
  <div className="dsg" data-scene={scene.id} data-scene-version={scene.version} data-mode={mode}>
   <header className="dsg-header"><div><p className="dsg-eyebrow">{tr('title')}</p><h2>{tr(scene.id+'Title')}</h2></div><button className="dsg-close" type="button" onClick={onClose}><span aria-hidden="true">×</span><span>{tr('close')}</span></button></header>
   <div className="dsg-toolbar"><div className="dsg-modes" role="group" aria-label={tr('title')}>
    <button type="button" aria-pressed={mode==='learn'} onClick={()=>changeMode('learn')}>{tr('learn')}</button>
    <button type="button" aria-pressed={mode==='quiz'} disabled={targets.length<2} onClick={()=>changeMode('quiz')}>{tr('quiz')}</button>
   </div><p className="dsg-count">{mode==='learn'?tr('discovered',{done:visited.length,total:targets.length}):finished?tr('finish'):tr('round',{current:round+1,total:deck.length})}</p></div>
   {finished?<section className="dsg-summary" aria-label={tr('summary')}>
    <span className="dsg-summary-icon" aria-hidden="true">✓</span><h3>{tr('summary')}</h3>
    <div className="dsg-results"><div><strong>{responses.filter(r=>r.firstCorrect).length} / {responses.length}</strong><span>{tr('first')}</span></div><div><strong>{missed.length}</strong><span>{tr('helped')}</span></div></div>
    {missed.length>0&&<ul>{missed.map(s=><li key={s.id}><strong>{s.entry.word}</strong> · {s.entry.meaning}</li>)}</ul>}
    <p>{tr('practiceOnly')}</p><div className="dsg-actions">{missed.length>0&&<button className="dsg-primary" onClick={()=>startQuiz(missed)}>{tr('retryMissed')}</button>}<button onClick={()=>startQuiz()}>{tr('restart')}</button><button onClick={()=>changeMode('learn')}>{tr('backLearn')}</button></div>
   </section>:<>
    <p className="dsg-instruction">{tr(mode==='learn'?'learnHint':'quizHint')}</p>
    <div className="dsg-play">
     <div>
      <div ref={stage} className={'dsg-stage '+(mode==='quiz'?'is-quiz':'')} role="group" aria-label={tr(mode==='learn'?'learn':'question')}
       onPointerDown={event=>{if(mode==='learn'&&!(event.target instanceof Element&&event.target.closest('button'))){event.currentTarget.setPointerCapture(event.pointerId);moveLens(event);}}}
       onPointerMove={moveLens} onPointerUp={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}}>
       <img key={imageRevision} src={scene.image} alt={tr(scene.id+'Alt')} draggable={false} onLoad={()=>setImageState('ready')} onError={()=>setImageState('error')}/>
       {imageState==='ready'&&<>
        {mode==='learn'&&targets.map((s,index)=><button type="button" key={s.id} className={'dsg-spot '+(activeId===s.id?'is-active':'')} style={{left:s.x+'%',top:s.y+'%'}}
         data-spot={s.id} aria-label={tr('spot',{number:index+1})} onClick={()=>learnSpot(s)} onFocus={()=>learnSpot(s)}><span>{index+1}</span></button>)}
        {target&&<svg className="dsg-focus" viewBox="0 0 100 75" aria-hidden="true"><ellipse cx={target.x} cy={target.y*.75} rx={target.rx} ry={target.ry*.75}/></svg>}
        <div className="dsg-lens" style={lensStyle} aria-hidden="true"><span className="dsg-crosshair"/></div>
       </>}
       {imageState!=='ready'&&<div className="dsg-image-status" role="status"><p>{tr(imageState==='error'?'imageError':'loading')}</p>{imageState==='error'&&<button type="button" onClick={()=>{setImageState('loading');setImageRevision(n=>n+1);}}>{tr('reloadImage')}</button>}</div>}
      </div>
      {mode==='learn'&&<div className="dsg-spot-list" aria-label={tr('learn')}>{targets.map((s,index)=><button type="button" key={s.id} aria-label={tr('spot',{number:index+1})} aria-pressed={s.id===activeId} onClick={()=>learnSpot(s)}>{index+1}{visited.includes(s.id)&&<small aria-hidden="true">✓</small>}</button>)}</div>}
     </div>
     <aside className="dsg-panel">
      {mode==='learn'?target?<div className="dsg-word" data-entry-id={target.entry.id}><p className="dsg-eyebrow">{tr('word')}</p><h3>{target.entry.word}</h3><p className="dsg-pos">{target.entry.part_of_speech}</p><p className="dsg-meaning">{target.entry.meaning}</p><button className="dsg-audio" type="button" onClick={()=>audio(target.entry.word)}><span aria-hidden="true">♪</span>{tr('listen')}</button>{target.entry.example_sentence&&<div className="dsg-example"><p>{target.entry.example_sentence}</p><button type="button" onClick={()=>audio(target.entry.example_sentence!)}>{tr('listenExample')}</button></div>}</div>:<div className="dsg-idle"><span aria-hidden="true">⌕</span><p>{tr('tap')}</p></div>:current&&<div className="dsg-question" data-question-entry={current.target.entry.id}>
       <p className="dsg-eyebrow">{tr('question')}</p><h3>{tr('quizHint')}</h3><p className="dsg-say">{tr('say')}</p>
       {!solved&&<><div className="dsg-answer-mode" role="group" aria-label={tr('answer')}><button type="button" aria-pressed={inputMode==='choice'} onClick={()=>{setInputMode('choice');setAnswer('');}}>{tr('choice')}</button><button type="button" aria-pressed={inputMode==='typing'} onClick={()=>{setInputMode('typing');setAnswer('');}}>{tr('typing')}</button></div>
        {inputMode==='choice'?<div className="dsg-choices" role="group" aria-label={tr('choose')}>{current.choices.map(s=><button key={s.id} type="button" disabled={imageState!=='ready'} onClick={()=>respond(s.entry.word)}>{s.entry.word}</button>)}</div>:<form onSubmit={e=>{e.preventDefault();respond(answer);}}><label htmlFor="scene-answer">{tr('answer')}</label><input ref={input} id="scene-answer" value={answer} onChange={e=>setAnswer(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={imageState!=='ready'}/><button className="dsg-primary" disabled={!answer.trim()||imageState!=='ready'}>{tr('check')}</button></form>}
        <div className="dsg-help"><button type="button" disabled={hint||imageState!=='ready'} onClick={()=>{observe('hint');setHint(true);}}>{tr('hint')}</button><button type="button" disabled={imageState!=='ready'} onClick={()=>respond('',true)}>{tr('reveal')}</button></div></>}
       {hint&&!solved&&<p className="dsg-hint">{current.target.entry.meaning}</p>}
       <div aria-live="polite" className={'dsg-feedback '+(feedback??'')}>
        {feedback&&<p>{tr(feedback)}</p>}{solved&&<><strong>{current.target.entry.word}</strong><span>{current.target.entry.meaning}</span><button type="button" className="dsg-audio" onClick={()=>audio(current.target.entry.word)}>{tr('listen')}</button></>}
       </div>
       {solved&&<button type="button" className="dsg-primary dsg-next" onClick={()=>{setRound(n=>n+1);resetQuestion();}}>{tr(round+1===deck.length?'results':'next')} →</button>}
      </div>}
     </aside>
    </div>
   </>}
  </div>
 </AccessibleDialog>;
}
