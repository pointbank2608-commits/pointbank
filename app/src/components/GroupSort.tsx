import { HomeworkAdvance, useHomeworkGameFeedback } from './homework/HomeworkGameFeedback';
import { travelInHomework } from './homework/gameReaction';
import {useGameHistorySnapshot,useGameHistoryEffect,useGameHistoryClock,captureGameRef,restoreGameRef,useGameHistoryState,useGameHistoryRef} from '../context/GameHistoryContext';
import { usePictureWordTurn } from './PictureWordTurn';

import GroupSortBoard from './GroupSortBoard';
import { useTranslation } from 'react-i18next';
import GameFitText from './GameFitText';
import type { GroupSortGroup } from '../lib/types';
import { isGameSoundOn, playSfx, useGameSfx, useStepSounds } from '../lib/gameSfx';

export type GroupSortStyle = 'crates' | 'baskets';

interface Props {
  onHomeworkFinish?: (score: number) => void;
  groups: GroupSortGroup[];
  boardStyle?: GroupSortStyle;
}

export interface FlatItem {
  id: string;
  text: string;
  groupId: string;
  tone: number;
}

const woodShadow = 'var(--game-wood-shadow, 0 4px 0 #c6a982)';
const pill =
  'game-clay-action px-10 py-3 rounded-full bg-secondary hover:bg-on-secondary-container text-on-secondary font-title-md text-title-md shadow-sm transition-colors';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function flatten(groups: GroupSortGroup[]): FlatItem[] {
  return groups.flatMap((g, gi) =>
    g.items.map((it, ii) => ({
      id: it.id,
      text: it.text,
      groupId: g.id,
      tone: (gi + ii) % 4,
    })),
  );
}

function emptyBuckets(groups: GroupSortGroup[]): Record<string, FlatItem[]> {
  return Object.fromEntries(groups.map((g) => [g.id, [] as FlatItem[]]));
}

export default function GroupSort({ onHomeworkFinish, groups, boardStyle = 'crates' }: Props) {
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 useGameHistorySnapshot('src/components/GroupSort.tsx:GroupSort',()=>({state:{pool,placed,selectedId,wrongGroupId,wrongCount,locked},refs:{flashTimer:captureGameRef(flashTimer.current)}}),(snapshot,elapsed)=>{setPool(()=>snapshot.state.pool);setPlaced(()=>snapshot.state.placed);setSelectedId(()=>snapshot.state.selectedId);setWrongGroupId(()=>snapshot.state.wrongGroupId);setWrongCount(()=>snapshot.state.wrongCount);setLocked(()=>snapshot.state.locked);restoreGameRef(flashTimer,snapshot.refs.flashTimer,elapsed,false);});

  const pictureTurn = usePictureWordTurn();
  const { t } = useTranslation();
  const homeworkFeedback=useHomeworkGameFeedback();
  const baskets = boardStyle === 'baskets';
  const classroomBoard = !baskets && !onHomeworkFinish && !homeworkFeedback;
  const [pool, setPool] = useGameHistoryState<FlatItem[]>("app/src/components/GroupSort.tsx:GroupSort:pool",() => shuffle(flatten(groups)));
  const [placed, setPlaced] = useGameHistoryState<Record<string, FlatItem[]>>("app/src/components/GroupSort.tsx:GroupSort:placed",() => emptyBuckets(groups));
  const [selectedId, setSelectedId] = useGameHistoryState<string | null>("app/src/components/GroupSort.tsx:GroupSort:selectedId",null);
  const [wrongGroupId, setWrongGroupId] = useGameHistoryState<string | null>("app/src/components/GroupSort.tsx:GroupSort:wrongGroupId",null);
  const [wrongCount, setWrongCount] = useGameHistoryState("app/src/components/GroupSort.tsx:GroupSort:wrongCount",0);
  const [locked, setLocked] = useGameHistoryState("app/src/components/GroupSort.tsx:GroupSort:locked",false);
  const flashTimer = useGameHistoryRef<number | null>("app/src/components/GroupSort.tsx:GroupSort:flashTimer",null);
  const groupKey = groups.map((g) => `${g.id}:${g.items.map((it) => it.id).join(',')}`).join('|');

  useGameHistoryEffect(() => {
    if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
    setPool(shuffle(flatten(groups)));
    setPlaced(emptyBuckets(groups));
    setSelectedId(null);
    setWrongGroupId(null);
    setWrongCount(0);
    setLocked(false);
  }, [groupKey], false, "app/src/components/GroupSort.tsx:effect1");

  useGameHistoryEffect(() => {
    return () => {
      if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
    };
  }, [], false, "app/src/components/GroupSort.tsx:effect2");

  const allItems = flatten(groups);
  const sfx = useGameSfx('groupsort');
  // Keep the final landing visible before switching to the existing finish screen.
  const finished = pool.length === 0 && !(classroomBoard && locked);
  useStepSounds(0, groups.length >= 2 && allItems.length >= 2 && finished, undefined, sfx.finish);

  if (groups.length < 2 || allItems.length < 2) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant px-5 py-12 text-center text-on-surface-variant">
        <div className="mx-auto mb-3 flex justify-center gap-2">
          <span className="gs-clay gs-clay-0 pointer-events-none min-w-[64px]">A</span>
          <span className="gs-clay gs-clay-2 pointer-events-none min-w-[64px]">가</span>
        </div>
        <div className="font-body-md text-body-md">{t('gameGroupSort.needGroups')}</div>
      </div>
    );
  }

  function restart() {
    if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
    setPool(shuffle(flatten(groups)));
    setPlaced(emptyBuckets(groups));
    setSelectedId(null);
    setWrongGroupId(null);
    setWrongCount(0);
    setLocked(false);
  }

  function selectItem(itemId: string) {
    if (locked) return;
    playSfx(sfx.pick, 0.7);
    setSelectedId((prev) => (prev === itemId ? null : itemId));
  }

  function dropOnGroup(groupId: string, bucket: HTMLElement) {
    if (!selectedId || locked) return;
    const item = pool.find((it) => it.id === selectedId);
    if (!item) return;
    pictureTurn(() => placeItem(groupId, item, bucket), item.text);
  }

  function placeItem(groupId: string, item: FlatItem, bucket: HTMLElement) {
    travelInHomework(bucket.closest('.hw-native-group')?.querySelector('.is-sel') ?? null,bucket,item.text,item.groupId===groupId?'place':'return');
    if (homeworkFeedback) {
      const correct=item.groupId===groupId;
      setLocked(true);
      playSfx(correct?sfx.correct:sfx.wrong);
      if (!correct) {setWrongCount(c=>c+1);setWrongGroupId(groupId);}
      homeworkFeedback(item.id,correct,()=>{
        setPool(prev=>prev.filter(it=>it.id!==item.id));
        setPlaced(prev=>({...prev,[item.groupId]:[...prev[item.groupId],item]}));
        setSelectedId(null);setWrongGroupId(null);setLocked(false);
      });
      return;
    }
    const correct = item.groupId === groupId;
    if (classroomBoard && isGameSoundOn()) {
      // The supplied ding already includes the 150 ms flight.
      const cue = new Audio('/sounds/sfx/groupsort-' + (correct ? 'correct-ding' : 'wrong-tap') + '.wav');
      void cue.play().catch(() => {});
    }
    if (correct) {
      if (!classroomBoard) {
        playSfx(sfx.drop, 0.7);
        historyClock.setTimeout(() => playSfx(sfx.correct), 120);
      } else if (pool.length === 1) {
        setLocked(true);
        flashTimer.current = historyClock.setTimeout(() => setLocked(false), 160);
      }
      setPool((prev) => prev.filter((it) => it.id !== item.id));
      setPlaced((prev) => ({ ...prev, [groupId]: [...prev[groupId], item] }));
      setSelectedId(null);
      return;
    }
    if (!classroomBoard) playSfx(sfx.wrong);
    setWrongCount((c) => c + 1);
    setWrongGroupId(groupId);
    setLocked(true);
    if (flashTimer.current !== null) historyClock.clearTimeout(flashTimer.current);
    flashTimer.current = historyClock.setTimeout(() => {
      setWrongGroupId(null);
      setSelectedId(null);
      setLocked(false);
      flashTimer.current = null;
    }, classroomBoard ? 370 : 500);
  }

  if (finished && onHomeworkFinish) return <HomeworkAdvance advance={()=>onHomeworkFinish(Math.max(0,allItems.length-wrongCount))}/>;
  if (finished) {
    return (
      <div className="flex flex-col items-center pt-3 pb-2">
        <div
          className="mb-6 w-[min(360px,92%)] px-2 py-2 text-center"
          style={{
            borderRadius: 22,
            background: 'var(--game-wood, linear-gradient(115deg, #f3e3c8, #e9d0ac))',
            boxShadow: woodShadow,
          }}
        >
          <div
            className="px-4 py-5"
            style={{
              borderRadius: 16,
              background: 'var(--game-paper, #fffdf6)',
              boxShadow: 'var(--game-paper-shadow, inset 0 1px 0 #fff)',
            }}
          >
            <div className="mb-2 font-title-md text-title-md text-deep-navy">{t('gameGroupSort.finishedTitle')}</div>
            <div className="font-display-lg text-[32px] tabular-nums text-deep-navy">
              {t('gameGroupSort.wrongCountLabel', { count: wrongCount })}
            </div>
          </div>
        </div>
        <button onClick={restart} className={pill}>
          {t('gameGroupSort.restartButton')}
        </button>
      </div>
    );
  }

  if (classroomBoard) {
    return <GroupSortBoard groups={groups} pool={pool} placed={placed}
      selectedId={selectedId} wrongGroupId={wrongGroupId} locked={locked}
      wrongCountLabel={t('gameGroupSort.wrongCountLabel', { count: wrongCount })}
      select={selectItem} drop={(group, item, bucket) =>
        pictureTurn(() => placeItem(group, item, bucket), item.text)} />;
  }

  function placedChips(groupId: string) {
    return (placed[groupId] ?? []).map((it) =>
      baskets ? (
        <span key={it.id} className="gs-placed-tag">
          <GameFitText text={it.text} fit="block" />
        </span>
      ) : (
        <span key={it.id} className={`gs-chip gs-clay-${it.tone}`}>
          <GameFitText text={it.text} fit="block" />
        </span>
      ),
    );
  }

  return (
    <div className="flex flex-col items-center pt-1.5 pb-2 w-full">
      <div className="mb-4 rounded-full bg-secondary px-4 py-1 font-title-md text-[14px] font-bold tabular-nums text-on-secondary">
        {t('gameGroupSort.wrongCountLabel', { count: wrongCount })}
      </div>

      <div data-skin-stage="board" className="flex flex-wrap justify-center gap-3 mb-6 w-full max-w-[640px]">
        {groups.map((g, i) => {
          const mark =
            wrongGroupId === g.id ? 'is-no' : selectedId ? 'is-ready' : '';
          if (baskets) {
            return (
              <button
                key={g.id}
                type="button"
                onClick={e => dropOnGroup(g.id,e.currentTarget)}
                disabled={!selectedId}
                data-skin-object="bucket"
                className={`gs-basket-wrap ${mark}`}
              >
                <span className="gs-basket-tag">{g.name}</span>
                <span className={`gs-basket gs-basket-${i % 4}`}>{placedChips(g.id)}</span>
              </button>
            );
          }
          return (
            <button
              key={g.id}
              type="button"
              onClick={e => dropOnGroup(g.id,e.currentTarget)}
              disabled={!selectedId}
              data-skin-object="bucket"
              className={`gs-crate ${mark}`}
            >
              <div className="gs-crate-name">{g.name}</div>
              <div className="gs-crate-well">{placedChips(g.id)}</div>
            </button>
          );
        })}
      </div>

      {baskets ? (
        pool.length > 0 && (
          <div data-skin-stage="tile-pool" className="gs-hang">
            <div className="gs-hang-bar" aria-hidden />
            <div className="gs-hang-row">
              {pool.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => selectItem(it.id)}
                  data-skin-object="chip"
                  className={`gs-tag ${selectedId === it.id ? 'is-sel' : ''}`}
                >
                  <GameFitText text={it.text} fit="block" />
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        <div data-skin-stage="tile-pool" className="flex flex-wrap justify-center gap-2 max-w-[560px]">
          {pool.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => selectItem(it.id)}
              data-skin-object="chip"
              className={`gs-clay gs-clay-${it.tone} ${selectedId === it.id ? 'is-sel' : ''}`}
            >
              <GameFitText text={it.text} fit="block" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
