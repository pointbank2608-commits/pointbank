import {useGameHistorySnapshot,useGameHistoryEffect,useGameHistoryClock,captureGameRef,restoreGameRef,useGameHistoryState,useGameHistoryRef} from '../context/GameHistoryContext';
import { usePictureWordTurn } from './PictureWordTurn';
import {useNativeGameTurn} from '../context/GameTurnContext';
import './sundae-shop.css';
import {type CSSProperties, forwardRef, useImperativeHandle} from 'react';
import { useTranslation } from 'react-i18next';
import GameFitText from './GameFitText';
import { useGamePlay } from './GameThemeFrame';
import { colorFor } from '../lib/wheel';
import type { GameItem, UndoHandle } from '../lib/types';
import { COMMON_SFX, GAME_SFX, playSfx } from '../lib/gameSfx';

interface Props {
  items: GameItem[];
  targetCount: number;
  /** true면 상단 이름 수정 + 오른쪽에 항목 개수 조절/이름 수정 목록 패널을 보여준다(선생님용 실제 플레이 화면). */
  editable?: boolean;
  templateName?: string;
  onRenameTemplate?: (name: string) => void;
  onEditItem?: (id: string, label: string) => void;
  onAddItem?: () => void;
  onRemoveItem?: (itemId?: string) => void;
}

type Team = 'blue' | 'red';

type Cup = {
  id: string;
  word: string;
  tone: 0 | 1 | 2;
  slot: number;
};

interface Snapshot {
  count: number;
  turn: Team;
  head: number;
  loser: Team | null;
}

const PICK_OPTIONS = [1, 2, 3];
const CUP_SRCS = [
  '/skins/baskin-cup-mint.png?v=1',
  '/skins/baskin-cup-yellow.png?v=1',
  '/skins/baskin-cup-coral.png?v=1',
];
function makeCup(absIndex: number, slot: number, items: GameItem[]): Cup {
  const item = items[absIndex % items.length];
  return {
    id: `cup-${absIndex}`,
    word: item.label,
    tone: (absIndex % 3) as 0 | 1 | 2,
    slot,
  };
}

const Baskin31 = forwardRef<UndoHandle, Props>(function Baskin31(
  { items, targetCount, editable, templateName, onRenameTemplate, onEditItem, onAddItem, onRemoveItem },
  ref,
) {
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 useGameHistorySnapshot('src/components/Baskin31.tsx:Baskin31',()=>({state:{count,turn,head,loser,prevSnapshot,moving},refs:{moveGen:captureGameRef(moveGen.current)}}),(snapshot,elapsed)=>{
   const saved = snapshot.state;
   setCount(saved.count);
   setTurn(saved.turn);
   setHead(saved.head);
   setLoser(saved.loser);
   setPrevSnapshot(saved.prevSnapshot);
   setMoving(saved.moving);
   restoreGameRef(moveGen,snapshot.refs.moveGen,elapsed,false);
 });

  const pictureTurn = usePictureWordTurn();
  const { t, i18n } = useTranslation();
  const ko = i18n.language.startsWith('ko');
  const { itemsHidden } = useGamePlay();
  const [count, setCount] = useGameHistoryState("app/src/components/Baskin31.tsx:Baskin31:count",0);
  const [turn, setTurn] = useGameHistoryState<Team>("app/src/components/Baskin31.tsx:Baskin31:turn",'blue');
  const [head, setHead] = useGameHistoryState("app/src/components/Baskin31.tsx:Baskin31:head",0);
  const [loser, setLoser] = useGameHistoryState<Team | null>("app/src/components/Baskin31.tsx:Baskin31:loser",null);
  useNativeGameTurn({current:loser ? (ko ? '게임 종료' : 'Game over') : t('gameBaskin31.'+(turn==='blue'?'teamBlue':'teamRed')),next:t('gameBaskin31.'+(turn==='blue'?'teamRed':'teamBlue')),index:turn==='blue'?0:1,total:2,enabled:items.length>0});
  const [prevSnapshot, setPrevSnapshot] = useGameHistoryState<Snapshot | null>("app/src/components/Baskin31.tsx:Baskin31:prevSnapshot",null);
  const [itemDrafts, setItemDrafts] = useGameHistoryState<Record<string, string>>("app/src/components/Baskin31.tsx:Baskin31:itemDrafts",{});
  const [editingTemplateName, setEditingTemplateName] = useGameHistoryState("app/src/components/Baskin31.tsx:Baskin31:editingTemplateName",false);
  const [templateNameDraft, setTemplateNameDraft] = useGameHistoryState("app/src/components/Baskin31.tsx:Baskin31:templateNameDraft",'');
  const [moving, setMoving] = useGameHistoryState("Baskin31:moving", 0);
  const cups = items.length ? Array.from({ length: Math.min(3 + moving, targetCount - head) },
    (_, slot) => makeCup(head + slot, slot, items)) : [];
  const moveGen = useGameHistoryRef("app/src/components/Baskin31.tsx:Baskin31:moveGen",0);
  useGameHistoryEffect(() => {
    CUP_SRCS.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, [], false, "app/src/components/Baskin31.tsx:effect1");

  useGameHistoryEffect(() => {
    setItemDrafts(Object.fromEntries(items.map((i) => [i.id, i.label])));
  }, [items], false, "app/src/components/Baskin31.tsx:effect2");

  function handleItemDraftChange(id: string, value: string) {
    setItemDrafts((prev) => ({ ...prev, [id]: value }));
  }

  function commitItemDraft(id: string) {
    const value = (itemDrafts[id] ?? '').trim();
    if (value) onEditItem?.(id, value);
  }

  function startEditTemplateName() {
    setTemplateNameDraft(templateName ?? '');
    setEditingTemplateName(true);
  }

  function commitTemplateNameEdit() {
    const trimmed = templateNameDraft.trim();
    setEditingTemplateName(false);
    if (trimmed && trimmed !== templateName) onRenameTemplate?.(trimmed);
  }

  function requestPick(requested: number) {
    if (loser || moving || items.length === 0 || count >= targetCount) return;
    const n = Math.min(requested, targetCount - count);
    const end = count + n;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const leave = reduced ? 0 : n === 3 ? 350 : 300;
    const slide = reduced ? 0 : n === 3 ? 840 : leave + 560;
    setPrevSnapshot({ count, turn, head, loser });
    setMoving(n);
    // Keep the same keyed cups mounted until the entire strip arrives.
    const gen = ++moveGen.current;
    historyClock.setTimeout(() => {
      if (gen !== moveGen.current) return;
      setCount(end);
      for (let i = 0; i < n; i++) {
        historyClock.setTimeout(() => playSfx(GAME_SFX.baskin31.count, 0.8), i * 110);
      }
      if (end === targetCount) historyClock.setTimeout(() => playSfx(GAME_SFX.baskin31.penalty), n * 110);
      else historyClock.setTimeout(() => playSfx(COMMON_SFX.yourTurn, 0.7), n * 110 + 250);
    }, leave);
    historyClock.setTimeout(() => {
      if (gen !== moveGen.current) return;
      setHead(end);
      setMoving(0);
      if (end === targetCount) setLoser(turn);
      else setTurn(turn === 'blue' ? 'red' : 'blue');
    }, slide + (end === targetCount ? 480 : 0));
  }

  function resetAll() {
    playSfx(GAME_SFX.baskin31.roundEnd);
    moveGen.current += 1;
    setMoving(0);
    setCount(0);
    setTurn('blue');
    setHead(0);
    setLoser(null);
    setPrevSnapshot(null);
  }

  useImperativeHandle(ref, () => ({
    undo() {
      moveGen.current += 1;
      setMoving(0);
      if (!prevSnapshot) return;
      setCount(prevSnapshot.count);
      setTurn(prevSnapshot.turn);
      setHead(prevSnapshot.head);
      setLoser(prevSnapshot.loser);
      setPrevSnapshot(null);
    },
  }));

  const pill =
    'px-6 py-3 rounded-full bg-secondary hover:bg-on-secondary-container text-on-secondary font-title-md text-title-md shadow-sm transition-colors';

  if (items.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant px-5 py-12 text-center text-on-surface-variant">
        <img src={CUP_SRCS[0]} alt="" className="mx-auto mb-3 h-20 w-auto" />
        <div className="font-body-md text-body-md">{t('gameBaskin31.needParticipants')}</div>
      </div>
    );
  }

  const teamLabel = (team: Team) => (team === 'blue' ? t('gameBaskin31.teamBlue') : t('gameBaskin31.teamRed'));

  return (
    <div className="flex w-full flex-col items-center pt-1.5 pb-2">
      <div
        className={`flex w-full flex-col items-center gap-6 ${editable ? 'md:flex-row md:items-start md:justify-center' : ''}`}
      >
        <div className={`flex flex-col items-center ${editable && !itemsHidden ? '' : 'w-full'}`}>
          {editable && !itemsHidden && (editingTemplateName ? (
              <input
                autoFocus
                value={templateNameDraft}
                onChange={(e) => setTemplateNameDraft(e.target.value)}
                onBlur={commitTemplateNameEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTemplateNameEdit();
                  if (e.key === 'Escape') setEditingTemplateName(false);
                }}
                className="mb-2 w-full max-w-[420px] font-headline-lg-mobile text-headline-lg-mobile text-deep-navy bg-surface-container-lowest border border-primary rounded-lg px-2 outline-none text-center"
              />
            ) : (
              <button
                type="button"
                onClick={startEditTemplateName}
                title={t('gameAdmin.renameInlineHint')}
                className="mb-2 max-w-[420px] truncate font-headline-lg-mobile text-headline-lg-mobile text-deep-navy hover:bg-surface-container-lowest rounded-lg px-2 transition-colors"
              >
                {templateName}
              </button>
            ))}
          {editable && !itemsHidden && (
            <div className="mb-3 max-w-[420px] text-center font-caption text-caption text-on-surface-variant">
              {t('gameAdmin.editHintItems')}
            </div>
          )}

          <div className="sundae-shop" data-game-contained>
            <div className="sundae-track" data-skin-stage="baskin" data-read={moving}>
              {cups.map((cup) => (
                <div key={cup.id} className="sundae-pair" data-skin-object="scoop"
                  data-out={cup.slot < moving} data-tone={cup.tone}
                  style={{ left: `${cup.slot * 100 / 3}%`, '--shift': `${-100 * moving}%` } as CSSProperties}>
                  <div className="sundae-label">
                    <GameFitText text={cup.word} maxSize={40} wrapLongWord />
                  </div>
                  <div className="sundae-cup">
                    <img src={CUP_SRCS[cup.tone]} alt="" draggable={false} />
                  </div>
                </div>
              ))}
              {loser && (
                <div className="sundae-result result-pop" role="status">
                  <strong>{ko ? `${teamLabel(loser)}이 졌어요!` : `${teamLabel(loser)} lost!`}</strong>
                  <div>{ko ? `${targetCount}번째 아이스크림을 먹었어요.` : `They ate ice cream #${targetCount}.`}</div>
                </div>
              )}
            </div>
            <div className="sundae-count">{count} / {targetCount}</div>
            <div className="sundae-dots" aria-hidden="true"
              style={{ gridTemplateColumns: `repeat(${Math.ceil(targetCount / 2)}, 1fr)` }}>
              {Array.from({ length: targetCount }, (_, i) => <i key={i} data-done={i < count} />)}
            </div>
            <div className="sundae-actions">
              {loser ? (
                <button onClick={resetAll} className={pill}>{t('gameBaskin31.playAgainButton')}</button>
              ) : PICK_OPTIONS.map(n => (
                <button key={n} onClick={() => pictureTurn(() => requestPick(n))}
                  disabled={!!moving} className={pill}>
                  {t('gameBaskin31.pickButton', { n })}
                </button>
              ))}
            </div>
          </div>
        </div>

        {editable && !itemsHidden && (
          <div className="w-full md:w-[260px] md:shrink-0 space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-full bg-surface-container-lowest px-2 py-1.5 shadow-sm">
              <span className="font-label-md text-label-md text-on-surface-variant tabular-nums whitespace-nowrap">
                {t('gameAdmin.itemCountLabel', { count: items.length })}
              </span>
              <button
                type="button"
                onClick={onAddItem}
                aria-label={t('gameAdmin.addItemQuick')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">add</span>
              </button>
            </div>
            <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
              {items.map((item, i) => (
                <div key={item.id} className="flex items-center gap-1">
                  <input
                  value={itemDrafts[item.id] ?? item.label}
                  onChange={(e) => handleItemDraftChange(item.id, e.target.value)}
                  onBlur={() => commitItemDraft(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  style={{ color: colorFor(i) }}
                  className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body-md text-sm font-bold outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
                  <button
                    type="button"
                    onClick={() => onRemoveItem?.(item.id)}
                    disabled={items.length <= 1}
                    title={t('gameAdmin.removeThisItem')}
                    aria-label={t('gameAdmin.removeThisItem')}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <span className="material-symbols-outlined text-[18px]">remove_circle</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

export default Baskin31;
