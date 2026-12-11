import './game-reactions.css';
import { useMemo, useState } from 'react';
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
import type { HwItem } from '../../lib/homework/types';
import type { RunnerApi } from './runnerTypes';

const adventures={balloon:'balloonpop',claw:'wordclaw',train:'wordtrain',rocket:'sentencerocket',detective:'grammardetective'} as const;
const stories={monster:'feedmonster',bridge:'sentencebridge',tower:'sentencetower'} as const;

export default function HomeworkReviewBoard({item,onDone}:{item:HwItem;onDone:(score:number)=>Promise<void>}) {
  const {game,rounds}=item.config.reviewPlay!;
  const {i18n}=useTranslation(), en=i18n.language.startsWith('en');
  const [stage,setStage]=useState(0), [prior,setPrior]=useState(0), [score,setScore]=useState<number|null>(null);
  const [saving,setSaving]=useState(false), [error,setError]=useState(false);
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
  async function save() {
    if (saving || score===null) return;
    setSaving(true); setError(false);
    try { await onDone(score); } catch {setError(true);setSaving(false);}
  }
  if(score!==null) return <section className="mx-auto my-auto w-full max-w-sm rounded-3xl bg-sky-50 p-6 text-center text-deep-navy">
    <h2 className="text-xl font-bold">{item.title}</h2><p className="my-5 text-3xl font-extrabold">{en?'Game score':'게임 점수'} · {score}{en?' pts':'점'}</p>
    {error && <p role="alert">{en?'Could not save. Please retry.':'저장하지 못했어요. 다시 눌러 주세요.'}</p>}
    <button className="min-h-12 rounded-full bg-primary px-6 font-bold text-white" disabled={saving} onClick={save}>{en?'Save and continue':'완료하고 계속하기'}</button>
  </section>;
  let activity;
  if(board.adventure) activity=<AdventureGame type={adventures[game as keyof typeof adventures]} config={board.adventure.config} preparedRounds={board.adventure.rounds} onHomeworkFinish={finish}/>;
  else if(board.story) activity=<StoryGame key={stage} type={stories[game as keyof typeof stories]} config={board.story} onHomeworkFinish={finish}/>;
  else switch(game) {
    case 'shoot': activity=<WordTargetRange rounds={rounds} onFinish={finish}/>; break;
    case 'memory': activity=<Matchup key={stage} pairs={board.pairs} onComplete={wrong=>finish(Math.max(0,board.pairs.length-wrong))}/>; break;
    case 'maze': activity=<MazeChase items={board.items} onHomeworkFinish={finish}/>; break;
    case 'plane': activity=<Airplane items={board.items} onHomeworkFinish={finish}/>; break;
    case 'group': activity=<GroupSort groups={board.groups} onHomeworkFinish={finish}/>; break;
    case 'cross': activity=<Crossword items={board.items} onHomeworkFinish={finish}/>; break;
    case 'splash': activity=<SentenceSplash items={board.items} onHomeworkFinish={finish}/>; break;
    default: activity=<LocalRounds item={item} finish={setScore}/>;
  }
  return <div className={'hw-native-board hw-native-'+game+' min-w-0 w-full'}>{activity}</div>;
}

// The seven established homework controls keep their existing runner. Only the game result leaves this component.
function LocalRounds({item,finish}:{item:HwItem;finish:(points:number)=>void}) {
  const {rounds,game}=item.config.reviewPlay!;
  const local=useMemo(()=>{
    const block=game==='flip'?item.config.block:{...newBlock('recall').config.block!,groupKey:item.config.block!.groupKey};
    const copy:HwItem={...item,config:{game:item.config.game,block},content:{questions:rounds}};
    const first=new Map<number,boolean>();
    const api:RunnerApi={
      async submit(_,index,response) {
        const correct=gradeLocal(rounds[index],response);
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
  },[game,item,rounds,finish]);
  return <HomeworkRunner title={item.title} items={local.items} api={local.api} initialAnswers={new Map()} finishedItems={new Set()}
    shadowLinesDone={new Map()} alreadyFinished={false} saveState="saved" startImmediately/>;
}
