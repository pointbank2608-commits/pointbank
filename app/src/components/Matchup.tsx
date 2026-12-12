import { useHomeworkGameFeedback } from './homework/HomeworkGameFeedback';
import { travelInHomework } from './homework/gameReaction';
import {useGameHistorySnapshot,useGameHistoryEffect,useGameHistoryClock,captureGameRef,restoreGameRef,useGameHistoryState,useGameHistoryRef} from '../context/GameHistoryContext';
import { usePictureWordTurn } from './PictureWordTurn';

import {useRef, forwardRef, useImperativeHandle} from 'react';
import { useTranslation } from 'react-i18next';
import './matchup-clay.css';
import type { MatchPair, UndoHandle } from '../lib/types';
import { playSfx, useGameSfx, useStepSounds } from '../lib/gameSfx';

export type MatchupStyle = 'trays' | 'tags';

interface Props {
  pairs: MatchPair[];
  boardStyle?: MatchupStyle;
  /** 개별수업: 모두 맞히면 틀린 횟수와 함께 한 번 알린다(다시 하기 버튼은 숨긴다) */
  onComplete?: (wrongCount: number) => void;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const Matchup = forwardRef<UndoHandle, Props>(function Matchup({ pairs, boardStyle = 'trays', onComplete }, ref) {
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 useGameHistorySnapshot('src/components/Matchup.tsx:Matchup',()=>({state:{leftOrder,rightOrder,matchedIds,selectedLeft,selectedRight,wrongPair,wrongCount,locked,prevSnapshot,round},refs:{flashTimer:captureGameRef(flashTimer.current),doneRef:captureGameRef(doneRef.current)}}),(snapshot,elapsed)=>{setLeftOrder(()=>snapshot.state.leftOrder);setRightOrder(()=>snapshot.state.rightOrder);setMatchedIds(()=>snapshot.state.matchedIds);setSelectedLeft(()=>snapshot.state.selectedLeft);setSelectedRight(()=>snapshot.state.selectedRight);setWrongPair(()=>snapshot.state.wrongPair);setWrongCount(()=>snapshot.state.wrongCount);setLocked(()=>snapshot.state.locked);setPrevSnapshot(()=>snapshot.state.prevSnapshot);setRound(()=>snapshot.state.round);restoreGameRef(flashTimer,snapshot.refs.flashTimer,elapsed,false);restoreGameRef(doneRef,snapshot.refs.doneRef,elapsed,false);});

  const pictureTurn = usePictureWordTurn();
  const { t } = useTranslation();
  const homeworkFeedback=useHomeworkGameFeedback();
  const [leftOrder, setLeftOrder] = useGameHistoryState<MatchPair[]>("app/src/components/Matchup.tsx:Matchup:leftOrder",() => shuffle(pairs));
  const [rightOrder, setRightOrder] = useGameHistoryState<MatchPair[]>("app/src/components/Matchup.tsx:Matchup:rightOrder",() => shuffle(pairs));
  const [matchedIds, setMatchedIds] = useGameHistoryState<Set<string>>("app/src/components/Matchup.tsx:Matchup:matchedIds",new Set());
  const [selectedLeft, setSelectedLeft] = useGameHistoryState<string | null>("app/src/components/Matchup.tsx:Matchup:selectedLeft",null);
  const [selectedRight, setSelectedRight] = useGameHistoryState<string | null>("app/src/components/Matchup.tsx:Matchup:selectedRight",null);
  const [wrongPair, setWrongPair] = useGameHistoryState<{ left: string; right: string } | null>("app/src/components/Matchup.tsx:Matchup:wrongPair",null);
  const [wrongCount, setWrongCount] = useGameHistoryState("app/src/components/Matchup.tsx:Matchup:wrongCount",0);
  const [locked, setLocked] = useGameHistoryState("app/src/components/Matchup.tsx:Matchup:locked",false);
  const [prevSnapshot, setPrevSnapshot] = useGameHistoryState<{ matchedIds: Set<string>; wrongCount: number } | null>("app/src/components/Matchup.tsx:Matchup:prevSnapshot",null);
  const [round, setRound] = useGameHistoryState("app/src/components/Matchup.tsx:Matchup:round",0);
  const pairKey = JSON.stringify(pairs);
  const flashTimer = useGameHistoryRef<number | null>("app/src/components/Matchup.tsx:Matchup:flashTimer",null);

  useGameHistoryEffect(() => {
    if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
    setRound(0);
    setLeftOrder(shuffle(pairs));
    setRightOrder(shuffle(pairs));
    setMatchedIds(new Set());
    setSelectedLeft(null);
    setSelectedRight(null);
    setWrongPair(null);
    setWrongCount(0);
    setLocked(false);
    setPrevSnapshot(null);
  }, [pairKey], false, "app/src/components/Matchup.tsx:effect1");

  useGameHistoryEffect(() => {
    return () => {
      if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
    };
  }, [], false, "app/src/components/Matchup.tsx:effect2");

  useImperativeHandle(ref, () => ({
    undo() {
      if (!prevSnapshot) return;
      if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
      setMatchedIds(prevSnapshot.matchedIds);
      setWrongCount(prevSnapshot.wrongCount);
      setSelectedLeft(null);
      setSelectedRight(null);
      setWrongPair(null);
      setLocked(false);
      setPrevSnapshot(null);
    },
  }));

  const boardRef=useRef<HTMLDivElement>(null);
  const doneRef = useGameHistoryRef("app/src/components/Matchup.tsx:Matchup:doneRef",false);
  useGameHistoryEffect(() => {
    if (!onComplete) return;
    if (pairs.length >= 2 && matchedIds.size === pairs.length && !doneRef.current) {
      doneRef.current = true;
      onComplete(wrongCount);
    }
    if (matchedIds.size === 0) doneRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchedIds, pairs.length], false, "app/src/components/Matchup.tsx:effect3");

  const sfx = useGameSfx('matchup');
  useStepSounds(0, pairs.length >= 2 && matchedIds.size === pairs.length, undefined, sfx.finish);

  if (pairs.length < 2) {
    return <div className="matchup-clay matchup-clay__finish">
      <img src="/skins/matchup-clay-guide.png" alt="" width="240" height="165" />
      <p>{t('gameMatchup.needPairs')}</p>
    </div>;
  }

  if (leftOrder.length === 0) {
    return null;
  }

  const finished = matchedIds.size === pairs.length;
  const roundCount = Math.ceil(pairs.length / 6);
  const visibleLeft = leftOrder.slice(round * 6, (round + 1) * 6);
  const visibleIds = new Set(visibleLeft.map((pair) => pair.id));
  const visibleRight = rightOrder.filter((pair) => visibleIds.has(pair.id));
  const roundComplete = visibleLeft.length > 0 && visibleLeft.every((pair) => matchedIds.has(pair.id));

  function nextRound() {
    setRound((value) => value + 1);
    setSelectedLeft(null);
    setSelectedRight(null);
    setPrevSnapshot(null);
  }

  function restart() {
    if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
    setRound(0);
    setLeftOrder(shuffle(pairs));
    setRightOrder(shuffle(pairs));
    setMatchedIds(new Set());
    setSelectedLeft(null);
    setSelectedRight(null);
    setWrongPair(null);
    setWrongCount(0);
    setLocked(false);
    setPrevSnapshot(null);
  }

  function resolve(leftId: string, rightId: string) {
    const board=boardRef.current;
    if(board?.closest('.hw-native-memory')) travelInHomework(board.querySelector('[data-left="'+CSS.escape(leftId)+'"]'),board.querySelector('[data-right="'+CSS.escape(rightId)+'"]'),'',leftId===rightId?'link':'unlink');
    setPrevSnapshot({ matchedIds: new Set(matchedIds), wrongCount });
    playSfx(leftId === rightId ? sfx.match : sfx.miss);
    if (homeworkFeedback) {
      const correct=leftId===rightId;
      setLocked(true);
      if (!correct) {setWrongCount(c=>c+1);setWrongPair({left:leftId,right:rightId});}
      homeworkFeedback(leftId,correct,()=>{
        setMatchedIds(prev=>new Set(prev).add(leftId));
        setSelectedLeft(null);setSelectedRight(null);setWrongPair(null);setLocked(false);
      });
      return;
    }
    if (leftId === rightId) {
      setMatchedIds((prev) => new Set(prev).add(leftId));
      setSelectedLeft(null);
      setSelectedRight(null);
      return;
    }
    setWrongCount((c) => c + 1);
    setWrongPair({ left: leftId, right: rightId });
    setLocked(true);
    if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
    flashTimer.current = historyClock.setTimeout(() => {
      setWrongPair(null);
      setSelectedLeft(null);
      setSelectedRight(null);
      setLocked(false);
      flashTimer.current = null;
    }, 500);
  }

  function clickLeft(id: string) {
    if (locked || matchedIds.has(id)) return;
    if (selectedRight) {
      resolve(id, selectedRight);
      return;
    }
    playSfx(sfx.pick, 0.6);
    setSelectedLeft((prev) => (prev === id ? null : id));
  }

  function clickRight(id: string) {
    if (locked || matchedIds.has(id)) return;
    if (selectedLeft) {
      resolve(selectedLeft, id);
      return;
    }
    playSfx(sfx.pick, 0.6);
    setSelectedRight((prev) => (prev === id ? null : id));
  }

  function tileState(id: string, side: 'left' | 'right') {
    if (matchedIds.has(id)) return 'is-ok';
    if (wrongPair && ((side === 'left' && wrongPair.left === id) || (side === 'right' && wrongPair.right === id))) {
      return 'is-no';
    }
    const isSelected = side === 'left' ? selectedLeft === id : selectedRight === id;
    if (isSelected) return 'is-sel';
    return '';
  }

  if (finished && homeworkFeedback) return null;
  if (finished) {
    return <div className="matchup-clay matchup-clay__finish">
      <img src="/skins/matchup-clay-guide.png" alt="" width="240" height="165" />
      <h2>{t('gameMatchup.finishedTitle')}</h2>
      <p>{t('classroomUx.matchProgress', { matched: matchedIds.size, total: pairs.length })}</p>
      <p>{t('gameMatchup.wrongCountLabel', { count: wrongCount })}</p>
      {!onComplete && <button type="button" onClick={restart} className="matchup-clay__action">{t('gameMatchup.restartButton')}</button>}
    </div>;
  }

  function renderTile(pair: MatchPair, index: number, side: 'left' | 'right') {
    const state = tileState(pair.id, side);
    const selected = side === 'left' ? selectedLeft === pair.id : selectedRight === pair.id;
    const text = side === 'left' ? pair.left : pair.right;
    const color = (index + (side === 'right' ? 2 : 0)) % 4;
    return <button data-left={side==='left'?pair.id:undefined} data-right={side==='right'?pair.id:undefined} key={pair.id} type="button" disabled={matchedIds.has(pair.id)} aria-pressed={selected}
      aria-label={matchedIds.has(pair.id) ? t('classroomUx.matchedCard', { text }) : text}
      onClick={() => side === 'left' ? clickLeft(pair.id) : clickRight(pair.id)}
      className={`matchup-clay__tile matchup-clay__tile--${color} ${state}`} data-skin-object="chip">
      <span>{text}</span>
      <span className="matchup-clay__mark" aria-hidden>{state === 'is-ok' ? '✓' : state === 'is-no' ? '×' : selected ? '●' : ''}</span>
    </button>;
  }

  const feedback = wrongPair ? t('classroomUx.tryAnotherPair')
    : roundComplete ? t('classroomUx.roundComplete')
    : selectedLeft || selectedRight ? t('classroomUx.pickPartner') : t('classroomUx.matchHint');

  return (
    <div className={`matchup-clay ${boardStyle === 'tags' ? 'matchup-clay--tags' : ''}`}>
      <div className="matchup-clay__intro">
        <div>
          <h2>{t('classroomUx.matchTitle')}</h2>
          <p>{t('classroomUx.matchHint')}</p>
        </div>
        <img className="matchup-clay__mascot" src="/skins/matchup-clay-guide.png" alt="" width="126" height="92" />
      </div>
      <div className="matchup-clay__stats">
        <strong aria-live="polite">{t('classroomUx.matchProgress', { matched: matchedIds.size, total: pairs.length })}</strong>
        <span className="matchup-clay__round">{t('classroomUx.matchRound', { current: round + 1, total: roundCount })}</span>
        <span>{t('gameMatchup.wrongCountLabel', { count: wrongCount })}</span>
      </div>
      <progress className="matchup-clay__progress" value={matchedIds.size} max={pairs.length} aria-label={t('classroomUx.matchProgress', { matched: matchedIds.size, total: pairs.length })} />
      <div ref={boardRef} className="matchup-clay__board" data-skin-stage="board">
        <div className="matchup-clay__column">
          <h3 className="matchup-clay__column-title">{t('classroomUx.leftCards')}</h3>
          {visibleLeft.map((pair, index) => renderTile(pair, index, 'left'))}
        </div>
        <div className="matchup-clay__column">
          <h3 className="matchup-clay__column-title">{t('classroomUx.rightCards')}</h3>
          {visibleRight.map((pair, index) => renderTile(pair, index, 'right'))}
        </div>
      </div>
      <div className="matchup-clay__footer">
        <span role="status">{feedback}</span>
        {roundComplete && <button type="button" className="matchup-clay__action" onClick={() => pictureTurn(nextRound)}>
          {t('classroomUx.nextRound')} <span aria-hidden>→</span>
        </button>}
      </div>
    </div>
  );
});

export default Matchup;
