import './game-reactions.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import WordTargetRange from './WordTargetRange';
import Matchup from '../Matchup';
import Airplane from '../Airplane';
import MazeChase from '../MazeChase';
import GroupSort from '../GroupSort';
import Crossword from '../Crossword';
import SentenceSplash from '../SentenceSplash';
import AdventureGame from '../adventure/AdventureGame';
import StoryGame from '../storybook/StoryGame';
import HomeworkRunner from './HomeworkRunner';
import { newBlock } from '../../lib/homework/blocks';
import { answerTextLocal, gradeLocal } from '../../lib/homework/grade';
import { pointsForTry } from '../../lib/wordHoops';
import { adventureBoard, storyBoard } from '../../lib/homework/reviewBoards';
import { HomeworkGameFeedback } from './HomeworkGameFeedback';
import { speakVerified } from '../../lib/speech';
import type { HwItem, HwQuestion } from '../../lib/homework/types';
import type { RunnerApi } from './runnerTypes';

const adventures={balloon:'balloonpop',claw:'wordclaw',train:'wordtrain',rocket:'sentencerocket',detective:'grammardetective'} as const;
const stories={monster:'feedmonster',bridge:'sentencebridge',tower:'sentencetower'} as const;

type GameWord = {word:string;meaning:string};
type ResponseCue = GameWord & {correct:boolean;advance:()=>void};

function gameWord(question:HwQuestion):GameWord {
  return {word:question.word,meaning:question.card?.meaning || (/[가-힣]/.test(question.prompt) ? question.prompt : '')};
}

export default function HomeworkReviewBoard({item,onDone}:{item:HwItem;onDone:(score:number,mistakes:GameWord[])=>Promise<void>}) {
  const {game,rounds}=item.config.reviewPlay!;
  const {i18n}=useTranslation(), en=i18n.language.startsWith('en');
  const [stage,setStage]=useState(0), [prior,setPrior]=useState(0), [score,setScore]=useState<number|null>(null);
  const [error,setError]=useState(false);
  const [cue,setCue]=useState<ResponseCue|null>(null);
  const mistakes=useRef(new Map<string,GameWord>());
  const busy=useRef(false),saving=useRef(false);
  const remember=useCallback((q:HwQuestion)=>{
    if (['train','rocket','tower','bridge','splash','detective'].includes(game)) return;
    const entry=gameWord(q);
    mistakes.current.set(JSON.stringify([entry.word.trim().toLowerCase(),entry.meaning]),entry);
  },[game]);
  const feedback=useCallback((id:string,correct:boolean,advance:()=>void)=>{
    if (busy.current) return;
    const q=game==='tower' ? rounds[stage] : rounds.find(row=>row.id===id);
    if (!q) {advance();return;}
    busy.current=true;
    if (!correct) remember(q);
    setCue({...gameWord(q),correct,advance});
  },[game,rounds,stage,remember]);
  useEffect(()=>{
    if (!cue) return;
    const audio=new AbortController();
    let timer:number;
    const delay=new Promise<void>(resolve=>{timer=window.setTimeout(resolve,cue.correct?950:1800);});
    void Promise.all([speakVerified(cue.word,audio.signal).catch(()=>false),delay]).then(()=>{
      if (audio.signal.aborted) return;
      setCue(null);
      busy.current=false;
      cue.advance();
    });
    return ()=>{audio.abort();window.clearTimeout(timer);};
  },[cue]);
  const board=useMemo(()=>{
    const items=rounds.map(q=>({id:q.id,label:q.word}));
    const batches=[...new Set(rounds.map(q=>q.round))];
    const pairs=rounds.filter(q=>game==='memory' && q.round===batches[stage]).map(q=>({id:q.id,left:q.word,right:q.card?.meaning ?? q.choices![Number(q.correct)]}));
    const groups=new Map<string,{id:string;text:string}[]>();
    if(game==='group') for(const q of rounds) {
      const name=q.choices![Number(q.correct)];
      groups.set(name,[...(groups.get(name)??[]),{id:q.id,text:q.word}]);
      for (const option of q.choices!) if (!groups.has(option)) groups.set(option,[]);
    }
    return {items,pairs,batches,groups:[...groups].map(([name,items])=>({id:name,name,items})),
      adventure:game in adventures ? adventureBoard(adventures[game as keyof typeof adventures],rounds):null,
      story:game==='monster'||game==='bridge'||game==='tower' ? storyBoard(game,rounds,stage):null};
  },[game,rounds,stage]);
  function finish(points:number) {
    const sum=prior+points;
    if ((game==='tower' && stage+1<rounds.length) || (game==='memory' && stage+1<board.batches.length)) {
      setPrior(sum); setStage(stage+1);
    } else setScore(sum);
  }
  const save=useCallback(async ()=>{
    if (saving.current || score===null) return;
    saving.current=true;
    setError(false);
    try { await onDone(score,[...mistakes.current.values()]); }
    catch {setError(true);saving.current=false;}
  },[score,onDone]);
  useEffect(()=>{if (score!==null && !error) void save();},[score,error,save]);
  if(score!==null) return error ? <section className="mx-auto my-auto text-center">
    <p role="alert">{en?'Could not save. Please retry.':'저장하지 못했어요. 다시 눌러 주세요.'}</p>
    <button className="min-h-12 rounded-full bg-primary px-6 font-bold text-white" onClick={save}>{en?'Retry':'다시 시도'}</button>
  </section> : <p role="status">{en?'Saving…':'저장 중…'}</p>;
  let activity;
  if(board.adventure) activity=<AdventureGame autoStart type={adventures[game as keyof typeof adventures]} config={board.adventure.config} preparedRounds={board.adventure.rounds} onHomeworkFinish={finish}/>;
  else if(board.story) activity=<StoryGame key={stage} type={stories[game as keyof typeof stories]} config={board.story} onHomeworkFinish={finish}/>;
  else switch(game) {
    case 'shoot': activity=<WordTargetRange rounds={rounds} onFinish={finish}/>; break;
    case 'memory': activity=<Matchup key={stage} pairs={board.pairs} onComplete={wrong=>finish(Math.max(0,board.pairs.length-wrong))}/>; break;
    case 'maze': activity=<MazeChase items={board.items} onHomeworkFinish={finish}/>; break;
    case 'plane': activity=<Airplane items={board.items} onHomeworkFinish={finish}/>; break;
    case 'group': activity=<GroupSort groups={board.groups} onHomeworkFinish={finish}/>; break;
    case 'cross': activity=<Crossword items={board.items} onHomeworkFinish={finish}/>; break;
    case 'splash': activity=<SentenceSplash items={board.items} onHomeworkFinish={finish}/>; break;
    default: activity=<LocalRounds item={item} remember={remember} finish={setScore}/>;
  }
  return <HomeworkGameFeedback.Provider value={feedback}>
    <div className={'hw-native-board hw-native-'+game+' min-w-0 w-full'} inert={!!cue}>{activity}</div>
    {cue && <aside role="status" className="hw-game-answer" data-correct={cue.correct}>
      <span>{cue.correct ? (en?'Correct!':'정답!') : (en?'Answer':'정답은')}</span>
      <strong>{cue.word}</strong>
      <span>{cue.meaning}</span>
    </aside>}
  </HomeworkGameFeedback.Provider>;
}

// Nested games use the same grading and timing as homework questions without writing practice attempts as quiz answers.
function LocalRounds({item,finish,remember}:{item:HwItem;remember:(q:HwQuestion)=>void;finish:(points:number)=>void}) {
  const {rounds,game}=item.config.reviewPlay!;
  const local=useMemo(()=>{
    const block=game==='flip'?item.config.block:{...newBlock('recall').config.block!,groupKey:item.config.block!.groupKey};
    const copy:HwItem={...item,config:{game:item.config.game,block},content:{questions:rounds}};
    const first=new Map<number,boolean>();
    const api:RunnerApi={
      async submit(_,index,response) {
        const correct=gradeLocal(rounds[index],response);
        if(correct===false) remember(rounds[index]);
        if(!first.has(index)) first.set(index,correct);
        return {correct,answer:answerTextLocal(rounds[index])};
      },
      async progress(){},
      async finish(){
        const hits=[...first.values()].filter(Boolean).length;
        finish(game==='flip' ? block?.count ?? 0 : game==='hoops'?hits*pointsForTry(1):hits);
        return {nextRound:true};
      },
    };
    return {items:[copy],api};
  },[game,item,rounds,finish,remember]);
  return <HomeworkRunner title={item.title} items={local.items} api={local.api} initialAnswers={new Map()} finishedItems={new Set()}
    shadowLinesDone={new Map()} alreadyFinished={false} saveState="saved" startImmediately embeddedGame/>;
}
