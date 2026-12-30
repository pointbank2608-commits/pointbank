import {WorldStage,Reaction} from './WorldStage';
import {worldFor,WORLD_SIZE,WORLD_VERSION} from '../../lib/wordWorlds';
import {labRooms,labImage,type LabRoom} from '../../lib/scienceLab';
import {useEffect,useMemo,useRef,useState,type CSSProperties,type PointerEvent} from 'react';
import {useTranslation} from 'react-i18next';
import AccessibleDialog from '../AccessibleDialog';
import {speakVerified} from '../../lib/speech';
import {useLearningActivity} from '../../lib/learningSensors/useLearningActivity';
import type {SensorContext} from '../../lib/learningSensors/core';
import {sceneAnswerMatches,sceneChoices,shuffledScene,type DictionaryScene,type SceneTarget} from '../../lib/dictionaryScenes';
import './dictionary-scenes.css';

type Mode='learn'|'quiz';
type Response={entryId:string;senseNumber:number;sceneVersion:string;spotId:string;response:string;firstResponse:{value:string;elapsedMs:number;method:string}|null;firstCorrect:boolean;attempts:number;helped:boolean;elapsedMs:number};
/** Dictionary exploration is group practice without a learner/run identity. Observations remain
 * in memory. A future authorised player can supply the shared sensor context; no client score
 * is submitted as server-verified recall. */
export default function DictionarySceneGame({scene,targets,initialMode,onClose,sensorContext,onGroupAction}: {
 scene:DictionaryScene;targets:SceneTarget[];initialMode:Mode;onClose?:()=>void;sensorContext?:SensorContext;
 onGroupAction?:(action:'audio'|'revealed'|'hint'|'submitted'|'shown', id:string)=>void;
}){
 const {t,i18n}=useTranslation();const tr=(key:string,args?:Record<string,unknown>)=>t('dictionaryScene.'+key,args);
 const [mode,setMode]=useState<Mode>(initialMode);
 const [deck,setDeck]=useState(()=>initialMode==='quiz'?shuffledScene(targets):[]);
 const [round,setRound]=useState(0);const [responses,setResponses]=useState<Response[]>([]);
 const [activeId,setActiveId]=useState<string|null>(null);const [visited,setVisited]=useState(()=>new Set<string>());
 const [point,setPoint]=useState({x:scene.id==='science'?32:50,y:30});const [answer,setAnswer]=useState('');
 const [attempts,setAttempts]=useState(0);const [hint,setHint]=useState(false);const [solved,setSolved]=useState(false);
 const [feedback,setFeedback]=useState<'correct'|'retry'|'revealed'|null>(null);
 const [inputMode,setInputMode]=useState<'choice'|'typing'>('choice');
 const [loaded,setLoaded]=useState<{url:string;state:'ready'|'error'}|null>(null);const [imageRevision,setImageRevision]=useState(0);
 const [stageWidth,setStageWidth]=useState(800);const stage=useRef<HTMLDivElement>(null);const input=useRef<HTMLInputElement>(null);
 const started=useRef(performance.now());const lock=useRef(false);const firstResponse=useRef<Response['firstResponse']>(null);
 const finished=mode==='quiz' && deck.length>0 && round>=deck.length;
 const [cardsOnly,setCardsOnly]=useState(false);
 const pictures=useMemo(()=>cardsOnly?[]:targets.filter(s=>s.kind==='picture'),[targets,cardsOnly]);
 const cards=useMemo(()=>cardsOnly?targets:targets.filter(s=>s.kind==='card'),[targets,cardsOnly]);
 const [page,setPage]=useState(pictures.length?-1:0);
 const pageCount=Math.ceil(cards.length/WORLD_SIZE);
 const world=worldFor(scene.category);
 const [effect,setEffect]=useState(0);
 const [autoSpeak,setAutoSpeak]=useState(true);
 const narration=useRef<AbortController|null>(null);
 useEffect(()=>()=>{narration.current?.abort();},[]);
 const current=deck[round];
 const choices=useMemo(()=>current?sceneChoices(current,targets):[],[current,targets]);
 const target=mode==='quiz'?current:targets.find(s=>s.id===activeId);
 const pictureTarget=target?.kind==='picture'?target:null;
 const inPicture=!cardsOnly&&(mode==='learn'?page<0:!!pictureTarget);
 const rooms=useMemo(()=>labRooms.filter(r=>pictures.some(s=>s.lab?.room===r)),[pictures]);
 const [studyRoom,setStudyRoom]=useState<LabRoom|undefined>(rooms[0]);
 const lab=inPicture?pictureTarget?.lab:undefined;
 const room=lab?.room??studyRoom;
 const roomPictures=room?pictures.filter(s=>s.lab?.room===room):pictures;
 const art=room?labImage(room):scene.image;
 const imageState=loaded?.url===art?loaded.state:'loading';
 const korean=i18n.language.startsWith('ko');
 const ready=!inPicture||imageState==='ready';
 const method=choices.length<2?'typing':inputMode;
 const title=scene.id==='cards'?scene.category+' · '+(korean?world.ko:world.en):tr(scene.id+'Title');
 const question=tr(lab?'labQuiz':inPicture?'quizHint':'meaningHint');
 const unseen=useMemo(()=>targets.find(s=>!visited.has(s.id)),[targets,visited]);
 const position=target?targets.findIndex(s=>s.id===target.id):null;
 const localObserve=useLearningActivity(sensorContext,position,mode==='quiz'?round:null);
 function observe(action:'audio'|'revealed'|'hint'|'submitted',index?:number){
  const item=index===undefined?target:targets[index];
  if(item&&onGroupAction)onGroupAction(action,item.entry.id);
  else localObserve(action,index);
 }
 const groupAction=useRef(onGroupAction);
 useEffect(()=>{groupAction.current=onGroupAction;},[onGroupAction]);
 useEffect(()=>{
  if(mode==='quiz'&&current&&ready)groupAction.current?.('shown',current.entry.id);
 },[mode,current,ready,round,deck]);
 const missed=useMemo(()=>{
  if(!finished)return [];
  const ids=new Set(responses.filter(r=>!r.firstCorrect).map(r=>r.spotId));
  return targets.filter(s=>ids.has(s.id));
 },[finished,targets,responses]);
 useEffect(()=>{const el=stage.current;if(!el)return;const resize=()=>setStageWidth(el.clientWidth);resize();const ro=new ResizeObserver(resize);ro.observe(el);return()=>ro.disconnect();},[finished,inPicture]);
 useEffect(()=>{started.current=performance.now();lock.current=false;},[round,mode,deck]);
 function learnSpot(s:SceneTarget,play=true){
  if(play){
   setEffect(n=>n+1);
   if(autoSpeak)audio(s.entry.word,s);
  }else setEffect(0);
  setActiveId(s.id);if(s.kind==='picture'&&!cardsOnly){setPage(-1);setStudyRoom(s.lab?.room);setPoint({x:s.x,y:s.y});}else setPage(Math.floor(cards.indexOf(s)/WORLD_SIZE));setVisited(old=>old.has(s.id)?old:new Set(old).add(s.id));observe('revealed',targets.indexOf(s));}
 function moveLens(event:PointerEvent<HTMLDivElement>){
  if(mode!=='learn'||imageState!=='ready'||(event.pointerType!=='mouse'&&!event.currentTarget.hasPointerCapture(event.pointerId)))return;
  const rect=event.currentTarget.getBoundingClientRect();const p={x:Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)),y:Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100))};
  const closest=roomPictures.map(s=>({s,d:Math.hypot((p.x-s.x)/s.rx,(p.y-s.y)/s.ry)})).sort((a,b)=>a.d-b.d)[0];
  setPoint(p);if(closest?.d<=1.4){const tapped=event.type==='pointerdown';if(tapped||activeId!==closest.s.id)learnSpot(closest.s,tapped);}
 }
 function resetQuestion(){setAnswer('');setAttempts(0);setHint(false);setSolved(false);setFeedback(null);lock.current=false;firstResponse.current=null;}
 function startQuiz(pool=targets){narration.current?.abort();setEffect(0);setDeck(shuffledScene(pool));setRound(0);setResponses([]);resetQuestion();setMode('quiz');}
 function changeMode(next:Mode){if(next===mode)return;narration.current?.abort();if(next==='quiz')startQuiz();else{setMode('learn');setActiveId(null);setPoint({x:scene.id==='science'?32:50,y:30});setFeedback(null);}}
 function respond(value:string,reveal=false){
  if(!current||solved||lock.current||!ready||(!reveal&&!value.trim()))return;
  if(!reveal&&!firstResponse.current)firstResponse.current={value,elapsedMs:Math.round(performance.now()-started.current),method};
  const correct=!reveal&&sceneAnswerMatches(current,value);observe(reveal?'revealed':'submitted');
  if(!correct&&!reveal){setAttempts(n=>n+1);setFeedback('retry');setAnswer('');input.current?.focus();return;}
  lock.current=true;setSolved(true);setFeedback(reveal?'revealed':'correct');
  setResponses(old=>[...old,{entryId:current.entry.id,senseNumber:current.entry.sense_number,sceneVersion:inPicture?scene.version:WORLD_VERSION,firstResponse:firstResponse.current,spotId:current.id,response:reveal?'':value,firstCorrect:correct&&attempts===0&&!hint,attempts:attempts+(reveal?0:1),helped:hint||reveal,elapsedMs:Math.round(performance.now()-started.current)}]);
 }
 function audio(text:string,item=target){
  narration.current?.abort();
  narration.current=new AbortController();
  void speakVerified(text,narration.current.signal,()=>observe('audio',item?targets.indexOf(item):undefined));
 }
 function turnPage(n:number){narration.current?.abort();setPage(n);setActiveId(null);setPoint({x:scene.id==='science'?32:50,y:30});}
 const focus=mode==='quiz'&&pictureTarget?pictureTarget:point;
 const lensSize=Math.min(142,Math.max(82,stageWidth*.22));const zoom=room?1.55:2.15;
 const lensStyle={width:lensSize,height:lensSize,left:Math.max(lensSize/2,Math.min(stageWidth-lensSize/2,focus.x/100*stageWidth)),top:Math.max(lensSize/2,Math.min(stageWidth*.75-lensSize/2,focus.y/100*stageWidth*.75)),backgroundImage:'url('+art+')',backgroundSize:stageWidth*zoom+'px '+stageWidth*.75*zoom+'px',backgroundPosition:(lensSize/2-focus.x/100*stageWidth*zoom)+'px '+(lensSize/2-focus.y/100*stageWidth*.75*zoom)+'px'} as CSSProperties;
 const content=
  <div className="dsg" data-scene={scene.id} data-lab={inPicture?room:undefined} data-scene-version={inPicture?scene.version:WORLD_VERSION} data-mode={mode}>
   <header className="dsg-header"><div><p className="dsg-eyebrow">{tr('title')}</p><h2>{title}</h2></div>{onClose&&<button className="dsg-close" type="button" onClick={onClose}><span aria-hidden="true">×</span><span>{tr('close')}</span></button>}</header>
   <div className="dsg-toolbar"><div className="dsg-modes" role="group" aria-label={tr('title')}>
    <button type="button" aria-pressed={mode==='learn'} onClick={()=>changeMode('learn')}>{tr('learn')}</button>
    <button type="button" aria-pressed={mode==='quiz'} onClick={()=>changeMode('quiz')}>{tr('quiz')}</button>
   </div><p className="dsg-count">{mode==='learn'?tr('discovered',{done:visited.size,total:targets.length}):finished?tr('finish'):tr('round',{current:round+1,total:deck.length})}</p></div>
   {finished?<section className="dsg-summary" aria-label={tr('summary')}>
    <span className="dsg-summary-icon" aria-hidden="true">✓</span><h3>{tr('summary')}</h3>
    <div className="dsg-results"><div><strong>{responses.filter(r=>r.firstCorrect).length} / {responses.length}</strong><span>{tr('first')}</span></div><div><strong>{missed.length}</strong><span>{tr('helped')}</span></div></div>
    {missed.length>0&&<ul>{missed.map(s=><li key={s.id}><strong>{s.entry.word}</strong> · {s.entry.meaning}</li>)}</ul>}
    <p>{tr('practiceOnly')}</p><div className="dsg-actions">{missed.length>0&&<button className="dsg-primary" onClick={()=>startQuiz(missed)}>{tr('retryMissed')}</button>}<button onClick={()=>startQuiz()}>{tr('restart')}</button><button onClick={()=>changeMode('learn')}>{tr('backLearn')}</button></div>
   </section>:<>
    {mode==='learn'&&<div className="dsg-navigation">
     {rooms.length>0&&<div className="dsg-rooms" role="group" aria-label={tr('labs')}>
      {rooms.map(r=>{
       const items=pictures.filter(s=>s.lab?.room===r);
       return <button type="button" data-room={r} key={r} aria-pressed={inPicture&&room===r}
        onClick={()=>{setStudyRoom(r);turnPage(-1);}}>{tr(r)} <small>{items.filter(s=>visited.has(s.id)).length}/{items.length}</small></button>;
      })}
     </div>}
     {!!pictures.length&&!!cards.length&&<>
     {!rooms.length&&
      <button type="button" aria-pressed={inPicture} onClick={()=>turnPage(-1)}>{tr('showPicture',{count:pictures.length})}</button>}
      <button type="button" aria-pressed={!inPicture} onClick={()=>turnPage(0)}>{tr('showCards',{count:cards.length})}</button>
     </>}
     <button type="button" aria-pressed={autoSpeak} onClick={()=>{narration.current?.abort();setAutoSpeak(!autoSpeak);}}>{tr(autoSpeak?'voiceOn':'voiceOff')}</button>
     {unseen&&<button className="dsg-unseen" type="button" disabled={!ready&&unseen.kind==='picture'&&unseen.lab?.room===room} onClick={()=>learnSpot(unseen)}>{tr('nextUnseen')} →</button>}
    </div>}
    <p className="dsg-instruction">{mode==='learn'?tr(inPicture?(room?'labHint':'learnHint'):'cardHint'):<>{lab&&<b className="dsg-room-tag">{tr(lab.room)}</b>}{question}</>}</p>
    <div className="dsg-play">
     {inPicture?<div>
      <div ref={stage} className={'dsg-stage '+(mode==='quiz'?'is-quiz':'')} role="group" aria-label={tr(mode==='learn'?'learn':'question')}
       onPointerDown={event=>{if(mode==='learn'&&!(event.target instanceof Element&&event.target.closest('button'))){event.currentTarget.setPointerCapture(event.pointerId);moveLens(event);}}}
       onPointerMove={moveLens} onPointerUp={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}}>
       <img key={(room||scene.id)+imageRevision} src={art} alt={tr(scene.id+'Alt')} draggable={false} onLoad={()=>setLoaded({url:art,state:'ready'})} onError={()=>setLoaded({url:art,state:'error'})}/>
       {imageState==='ready'&&<>
        {mode==='learn'&&roomPictures.map((s,index)=><button type="button" key={s.id} className={'dsg-spot '+(activeId===s.id?'is-active':'')} style={{left:s.x+'%',top:s.y+'%'}}
         data-spot={s.id} aria-label={tr('spot',{number:index+1})} onClick={()=>learnSpot(s)} onFocus={()=>{if(s.id!==activeId)learnSpot(s,false);}}><span>{index+1}</span></button>)}
        {pictureTarget&&<svg className="dsg-focus" viewBox="0 0 100 75" aria-hidden="true"><ellipse cx={pictureTarget.x} cy={pictureTarget.y*.75} rx={pictureTarget.rx} ry={pictureTarget.ry*.75}/></svg>}
        <div className="dsg-lens" style={lensStyle} aria-hidden="true"><span className="dsg-crosshair"/>{mode==='learn'&&!!effect&&pictureTarget&&<Reaction key={effect} motion={world.motion} word={pictureTarget.entry.word} item={pictureTarget}/>}</div>
       </>}
       {imageState!=='ready'&&<div className="dsg-image-status" role="status"><p>{tr(imageState==='error'?'imageError':'loading')}</p>{imageState==='error'&&<><button type="button" onClick={()=>{setCardsOnly(true);turnPage(0);}}>{tr('useCards')}</button><button type="button" onClick={()=>{setLoaded(null);setImageRevision(n=>n+1);}}>{tr('reloadImage')}</button></>}</div>}
      </div>
      {mode==='learn'&&<div className="dsg-spot-list" aria-label={tr('learn')}>{roomPictures.map((s,index)=><button type="button" key={s.id} aria-label={tr('spot',{number:index+1})} aria-pressed={s.id===activeId} onClick={()=>learnSpot(s)}>{index+1}{visited.has(s.id)&&<small aria-hidden="true">✓</small>}</button>)}</div>}
     </div>:<div className="dsg-world-wrap">
      {mode==='learn'&&pageCount>1&&<div className="dsg-page">
       <button type="button" disabled={page===0} onClick={()=>turnPage(page-1)}>‹ {tr('previousPage')}</button>
       <select aria-label={tr('goPage')} value={page} onChange={e=>turnPage(Number(e.target.value))}>{Array.from({length:pageCount},(_,i)=><option key={i} value={i}>{tr('page',{page:i+1,total:pageCount})}</option>)}</select>
       <button type="button" disabled={page+1>=pageCount} onClick={()=>turnPage(page+1)}>{tr('nextPage')} ›</button>
      </div>}
      <WorldStage world={world} items={cards} page={page} selected={target} visited={visited}
       quiz={mode==='quiz'} effect={effect} choose={learnSpot}/>
     </div>}
     <aside className="dsg-panel">
      {mode==='learn'?target?<div className="dsg-word" data-entry-id={target.entry.id}><p className="dsg-eyebrow">{tr('word')}</p><h3>{target.entry.word}</h3><p className="dsg-pos">{target.entry.part_of_speech}</p><p className="dsg-meaning">{target.entry.meaning}</p><button className="dsg-audio" type="button" onClick={()=>audio(target.entry.word)}><span aria-hidden="true">♪</span>{tr('listen')}</button>{lab&&korean&&<p className="dsg-observation">{lab.cue}</p>}{target.entry.example_sentence&&<div className="dsg-example"><p>{target.entry.example_sentence}</p><button type="button" onClick={()=>audio(target.entry.example_sentence!)}>{tr('listenExample')}</button></div>}</div>:<div className="dsg-idle"><span aria-hidden="true">⌕</span><p>{tr(inPicture?'tap':'objectTip')}</p></div>:current&&<div className="dsg-question" data-question-entry={current.entry.id}>
       <p className="dsg-eyebrow">{tr(lab?'labPrompt':inPicture?'question':'questionCard')}</p>
       {lab?<>{korean&&<p className="dsg-observation">{lab.cue}</p>}
        <h3 lang="en">{solved?current.entry.example_sentence:lab.example.replace('___',lab.word.replace(/[a-z]/gi,'_\u2009'))}</h3>
        <p className="dsg-say">{current.entry.part_of_speech}</p>
       </>:!inPicture?<div className="dsg-clue"><h3>{current.entry.meaning}</h3><p className="dsg-say">{current.entry.part_of_speech}</p>{solved&&current.entry.example_sentence&&<p lang="en">{current.entry.example_sentence}</p>}</div>:<><h3>{question}</h3><p className="dsg-say">{tr('say')}</p></>}
       {!solved&&<><div className="dsg-answer-mode" role="group" aria-label={tr('answer')}><button type="button" disabled={choices.length<2} aria-pressed={method==='choice'} onClick={()=>{setInputMode('choice');setAnswer('');}}>{tr('choice')}</button><button type="button" aria-pressed={method==='typing'} onClick={()=>{setInputMode('typing');setAnswer('');}}>{tr('typing')}</button></div>
        {method==='choice'?<div className="dsg-choices" role="group" aria-label={tr('choose')}>{choices.map(s=><button key={s.id} type="button" disabled={!ready} onClick={()=>respond(s.entry.word)}>{s.entry.word}</button>)}</div>:<form onSubmit={e=>{e.preventDefault();respond(answer);}}><label htmlFor="scene-answer">{tr('answer')}</label><input ref={input} id="scene-answer" value={answer} onChange={e=>setAnswer(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={!ready}/><button className="dsg-primary" disabled={!answer.trim()||!ready}>{tr('check')}</button></form>}
        <div className="dsg-help"><button type="button" disabled={hint||!ready} onClick={()=>{observe('hint');setHint(true);}}>{tr(inPicture?'hint':'letterHint')}</button><button type="button" disabled={!ready} onClick={()=>respond('',true)}>{tr('reveal')}</button></div></>}
       {hint&&!solved&&<p className="dsg-hint">{inPicture?current.entry.meaning:tr('wordHint',{letter:current.entry.word.slice(0,1)})}</p>}
       <div aria-live="polite" className={'dsg-feedback '+(feedback??'')}>
        {feedback&&<p>{tr(feedback)}</p>}{solved&&<><strong>{current.entry.word}</strong><span>{current.entry.meaning}</span><button type="button" className="dsg-audio" onClick={()=>audio(current.entry.word)}>{tr('listen')}</button></>}
       </div>
       {solved&&<button type="button" className="dsg-primary dsg-next" onClick={()=>{narration.current?.abort();setRound(n=>n+1);resetQuestion();}}>{tr(round+1===deck.length?'results':'next')} →</button>}
      </div>}
     </aside>
    </div>
   </>}
  </div>;
 return onClose?<AccessibleDialog label={title} onClose={onClose} className="dictionary-scene-dialog">{content}</AccessibleDialog>:content;
}
