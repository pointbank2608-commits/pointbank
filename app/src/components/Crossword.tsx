import { useState } from 'react';
import { HomeworkAdvance, useHomeworkGameFeedback } from './homework/HomeworkGameFeedback';
import {useGameHistorySnapshot,useGameHistoryEffect,useGameHistoryClock,captureGameRef,restoreGameRef,useGameHistoryState,useGameHistoryRef} from '../context/GameHistoryContext';
import { usePictureWordTurn } from './PictureWordTurn';

import {type ReactNode} from 'react';
import { useTranslation } from 'react-i18next';
import { useGamePlay } from './GameThemeFrame';
import { colorFor } from '../lib/wheel';
import type { GameItem } from '../lib/types';
import { playSfx, useGameSfx, useStepSounds } from '../lib/gameSfx';

export type CrosswordStyle = 'board' | 'blocks';

interface Props {
  onHomeworkFinish?: (score: number) => void;
  items: GameItem[];
  boardStyle?: CrosswordStyle;
  /** true면 상단 이름 수정 + 오른쪽 항목 개수 조절/이름 수정 목록 패널을 보여준다(선생님용 실제 플레이 화면에서만). */
  editable?: boolean;
  onEditItem?: (id: string, label: string) => void;
  templateName?: string;
  onRenameTemplate?: (name: string) => void;
  onAddItem?: () => void;
  onRemoveItem?: (itemId?: string) => void;
}

interface Placement {
  id: string;
  word: string;
  clean: string;
  row: number;
  col: number;
  dir: 'across' | 'down';
  number: number;
}

interface Puzzle {
  placements: Placement[];
  grid: (string | null)[][];
  width: number;
  height: number;
}

const woodShadow = 'var(--game-wood-shadow, 0 4px 0 #c6a982)';
const pill =
  'game-clay-action px-10 py-3 rounded-full bg-secondary hover:bg-on-secondary-container text-on-secondary font-title-md text-title-md shadow-sm transition-colors';

function cleanWord(label: string): string {
  return label.replace(/\s+/g, '').toUpperCase();
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildCrossword(items: GameItem[]): Puzzle {
  const words = items
    .map((it) => ({ id: it.id, word: it.label, clean: cleanWord(it.label) }))
    .filter((w) => w.clean.length >= 2);

  const seen = new Set<string>();
  const uniqueWords: typeof words = [];
  for (const w of words) {
    if (seen.has(w.clean)) continue;
    seen.add(w.clean);
    uniqueWords.push(w);
  }
  if (uniqueWords.length === 0) return { placements: [], grid: [], width: 0, height: 0 };

  const sorted = [...uniqueWords].sort((a, b) => b.clean.length - a.clean.length);

  const cellMap = new Map<string, string>();
  const raw: { id: string; word: string; clean: string; row: number; col: number; dir: 'across' | 'down' }[] = [];

  function canPlace(clean: string, row: number, col: number, dir: 'across' | 'down'): boolean {
    for (let i = 0; i < clean.length; i++) {
      const r = dir === 'across' ? row : row + i;
      const c = dir === 'across' ? col + i : col;
      const key = `${r},${c}`;
      const existing = cellMap.get(key);
      if (existing !== undefined && existing !== clean[i]) return false;
    }
    return true;
  }

  function placeWord(w: { id: string; word: string; clean: string }, row: number, col: number, dir: 'across' | 'down') {
    for (let i = 0; i < w.clean.length; i++) {
      const r = dir === 'across' ? row : row + i;
      const c = dir === 'across' ? col + i : col;
      cellMap.set(`${r},${c}`, w.clean[i]);
    }
    raw.push({ id: w.id, word: w.word, clean: w.clean, row, col, dir });
  }

  placeWord(sorted[0], 0, 0, 'across');

  for (let k = 1; k < sorted.length; k++) {
    const w = sorted[k];
    let placed = false;
    for (const existing of raw) {
      if (placed) break;
      for (let i = 0; i < existing.clean.length && !placed; i++) {
        for (let j = 0; j < w.clean.length && !placed; j++) {
          if (existing.clean[i] !== w.clean[j]) continue;
          let row: number, col: number, dir: 'across' | 'down';
          if (existing.dir === 'across') {
            dir = 'down';
            row = existing.row - j;
            col = existing.col + i;
          } else {
            dir = 'across';
            row = existing.row + i;
            col = existing.col - j;
          }
          if (canPlace(w.clean, row, col, dir)) {
            placeWord(w, row, col, dir);
            placed = true;
          }
        }
      }
    }
  }

  let minRow = Infinity;
  let minCol = Infinity;
  let maxRow = -Infinity;
  let maxCol = -Infinity;
  for (const key of cellMap.keys()) {
    const [r, c] = key.split(',').map(Number);
    minRow = Math.min(minRow, r);
    maxRow = Math.max(maxRow, r);
    minCol = Math.min(minCol, c);
    maxCol = Math.max(maxCol, c);
  }
  const height = maxRow - minRow + 1;
  const width = maxCol - minCol + 1;

  const shifted = raw.map((p) => ({ ...p, row: p.row - minRow, col: p.col - minCol }));

  const grid: (string | null)[][] = Array.from({ length: height }, () => Array(width).fill(null));
  for (const [key, letter] of cellMap.entries()) {
    const [r, c] = key.split(',').map(Number);
    grid[r - minRow][c - minCol] = letter;
  }

  const startKeyOf = (p: { row: number; col: number }) => `${p.row},${p.col}`;
  const uniqueStarts = Array.from(new Set(shifted.map(startKeyOf)))
    .map((k) => {
      const [r, c] = k.split(',').map(Number);
      return { row: r, col: c };
    })
    .sort((a, b) => a.row - b.row || a.col - b.col);
  const numberMap = new Map<string, number>();
  uniqueStarts.forEach((s, idx) => numberMap.set(`${s.row},${s.col}`, idx + 1));

  const placements: Placement[] = shifted.map((p) => ({ ...p, number: numberMap.get(startKeyOf(p)) ?? 0 }));

  return { placements, grid, width, height };
}

export default function Crossword({ onHomeworkFinish,
  items,
  boardStyle = 'board',
  editable,
  onEditItem,
  templateName,
  onRenameTemplate,
  onAddItem,
  onRemoveItem,
}: Props) {
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 useGameHistorySnapshot('src/components/Crossword.tsx:Crossword',()=>({state:{puzzle,wordBank,filledIds,selectedWordId,wrongSlotId},refs:{wrongTimer:captureGameRef(wrongTimer.current)}}),(snapshot,elapsed)=>{setPuzzle(()=>snapshot.state.puzzle);setWordBank(()=>snapshot.state.wordBank);setFilledIds(()=>snapshot.state.filledIds);setSelectedWordId(()=>snapshot.state.selectedWordId);setWrongSlotId(()=>snapshot.state.wrongSlotId);restoreGameRef(wrongTimer,snapshot.refs.wrongTimer,elapsed,false);});

  const pictureTurn = usePictureWordTurn();
  const { t } = useTranslation();
  const homeworkFeedback=useHomeworkGameFeedback();
  const { itemsHidden } = useGamePlay();
  const blocks = boardStyle === 'blocks';
  const [homeworkHits,setHomeworkHits]=useState(0);
  const [puzzle, setPuzzle] = useGameHistoryState<Puzzle>("app/src/components/Crossword.tsx:Crossword:puzzle",() => buildCrossword(items));
  const [wordBank, setWordBank] = useGameHistoryState<Placement[]>("app/src/components/Crossword.tsx:Crossword:wordBank",() => shuffle(puzzle.placements));
  const [filledIds, setFilledIds] = useGameHistoryState<Set<string>>("app/src/components/Crossword.tsx:Crossword:filledIds",new Set());
  const [selectedWordId, setSelectedWordId] = useGameHistoryState<string | null>("app/src/components/Crossword.tsx:Crossword:selectedWordId",null);
  const [wrongSlotId, setWrongSlotId] = useGameHistoryState<string | null>("app/src/components/Crossword.tsx:Crossword:wrongSlotId",null);
  const [itemDrafts, setItemDrafts] = useGameHistoryState<Record<string, string>>("app/src/components/Crossword.tsx:Crossword:itemDrafts",{});
  const [editingTemplateName, setEditingTemplateName] = useGameHistoryState("app/src/components/Crossword.tsx:Crossword:editingTemplateName",false);
  const [templateNameDraft, setTemplateNameDraft] = useGameHistoryState("app/src/components/Crossword.tsx:Crossword:templateNameDraft",'');
  const wrongTimer = useGameHistoryRef<number | null>("app/src/components/Crossword.tsx:Crossword:wrongTimer",null);
  const itemKey = items.map((it) => it.id).join(',');

  useGameHistoryEffect(() => {
    setItemDrafts(Object.fromEntries(items.map((i) => [i.id, i.label])));
  }, [items], false, "app/src/components/Crossword.tsx:effect1");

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

  useGameHistoryEffect(() => {
    if (wrongTimer.current !== null) historyClock.clearTimeout(wrongTimer.current);
    const next = buildCrossword(items);
    setPuzzle(next);
    setWordBank(shuffle(next.placements));
    setFilledIds(new Set());
    setSelectedWordId(null);
    setWrongSlotId(null);
    return () => {
      if (wrongTimer.current !== null) historyClock.clearTimeout(wrongTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey], false, "app/src/components/Crossword.tsx:effect2");

  const sfx = useGameSfx('crossword');
  useStepSounds(0, puzzle.placements.length > 0 && filledIds.size === puzzle.placements.length, undefined, sfx.finish);

  if (puzzle.placements.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant px-5 py-12 text-center text-on-surface-variant">
        <div className="mx-auto mb-3 flex justify-center">
          <div className="cw-frame pointer-events-none w-[108px] p-2">
            <div className="cw-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              {['C', 'A', 'T', null, 'A', null, 'B', 'A', 'G'].map((ch, i) =>
                ch === null ? (
                  <span key={i} className="cw-hole" />
                ) : (
                  <span key={i} className="cw-cell text-[10px]">
                    {ch}
                  </span>
                ),
              )}
            </div>
          </div>
        </div>
        <div className="font-body-md text-body-md">{t('gameCrossword.needParticipants')}</div>
      </div>
    );
  }

  const finished = filledIds.size === puzzle.placements.length;

  function restart() {
    if (wrongTimer.current !== null) historyClock.clearTimeout(wrongTimer.current);
    const next = buildCrossword(items);
    setPuzzle(next);
    setWordBank(shuffle(next.placements));
    setFilledIds(new Set());
    setSelectedWordId(null);
    setWrongSlotId(null);
  }

  function selectWord(id: string) {
    if (filledIds.has(id)) return;
    playSfx(sfx.key, 0.6);
    setSelectedWordId((prev) => (prev === id ? null : id));
  }

  function clickSlot(placement: Placement) {
    if (!selectedWordId || filledIds.has(placement.id)) return;
    if (homeworkFeedback) {
      const correct=selectedWordId===placement.id;
      playSfx(correct?sfx.word:sfx.wrong);
      if (!correct) setWrongSlotId(placement.id);
      homeworkFeedback(placement.id,correct,()=>{
        if (correct) setHomeworkHits(n=>n+1);
        setFilledIds(prev=>new Set(prev).add(placement.id));
        setSelectedWordId(null);setWrongSlotId(null);
      });
      return;
    }
    if (selectedWordId === placement.id) {
      if (filledIds.size + 1 < puzzle.placements.length) playSfx(sfx.word);
      setFilledIds((prev) => new Set(prev).add(placement.id));
      setSelectedWordId(null);
      setWrongSlotId(null);
    } else {
      playSfx(sfx.wrong);
      setWrongSlotId(placement.id);
      if (wrongTimer.current !== null) historyClock.clearTimeout(wrongTimer.current);
      wrongTimer.current = historyClock.setTimeout(() => setWrongSlotId(null), 400);
    }
  }

  let stageContent: ReactNode;

  if (finished && onHomeworkFinish) return <HomeworkAdvance advance={()=>onHomeworkFinish(homeworkHits)}/>;
  if (finished) {
    stageContent = (
      <>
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
            <div className="font-title-md text-title-md text-deep-navy">{t('gameCrossword.finishedTitle')}</div>
          </div>
        </div>
        <button onClick={restart} className={pill}>
          {t('gameCrossword.restartButton')}
        </button>
      </>
    );
  } else {
    const cellFilled = new Map<string,number>();
    puzzle.placements.forEach((p) => {
      if (!filledIds.has(p.id)) return;
      for (let i = 0; i < p.clean.length; i++) {
        const r = p.dir === 'across' ? p.row : p.row + i;
        const c = p.dir === 'across' ? p.col + i : p.col;
        if(!cellFilled.has(`${r}-${c}`)) cellFilled.set(`${r}-${c}`,i);
      }
    });

    const cellNumber = new Map<string, number>();
    puzzle.placements.forEach((p) => {
      cellNumber.set(`${p.row}-${p.col}`, p.number);
    });

    const sortedSlots = [...puzzle.placements].sort((a, b) => a.number - b.number || (a.dir === 'across' ? -1 : 1));

    stageContent = (
      <>
        <div className="mb-4 rounded-full bg-secondary px-4 py-1 font-title-md text-[14px] font-bold tabular-nums text-on-secondary">
          {t('gameCrossword.foundLabel', { found: filledIds.size, total: puzzle.placements.length })}
        </div>

        <div data-skin-stage="board" className={`cw-frame mb-5 ${blocks ? 'cw-blocks' : ''}`}>
          <div className="cw-grid" style={{ gridTemplateColumns: `repeat(${puzzle.width}, minmax(0, 1fr))` }}>
            {puzzle.grid.map((row, r) =>
              row.map((ch, c) => {
                if (ch === null) return <div key={`${r}-${c}`} className="cw-hole" />;
                const key = `${r}-${c}`;
                const revealed = cellFilled.has(key);
                const num = cellNumber.get(key);
                const tone = (r + c) % 4;
                return (
                  <div
                    key={key}
                    data-skin-object="cell"
                    className={`cw-cell ${blocks && !revealed ? `cw-clay-${tone}` : ''} ${revealed ? 'is-ok' : ''}`}
                  >
                    {num !== undefined && <span className="cw-num">{num}</span>}
                    <span style={onHomeworkFinish && revealed?{animationDelay:Math.min(220,(cellFilled.get(key)??0)*35)+'ms'}:undefined}>{revealed ? ch : ''}</span>
                  </div>
                );
              }),
            )}
          </div>
        </div>

        <div className="mb-2 font-caption text-caption text-on-surface-variant">{t('gameCrossword.wordBankLabel')}</div>
        <div className="cw-row mb-5">
          {wordBank
            .filter((p) => !filledIds.has(p.id))
            .map((p, i) => {
              const on = selectedWordId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pictureTurn(() => selectWord(p.id))}
                  data-skin-object="word-chip"
                  className={`cw-chip ${on ? 'is-on' : blocks ? `is-clay-${i % 4}` : ''}`}
                >
                  {p.word}
                </button>
              );
            })}
        </div>

        <div className="mb-2 font-caption text-caption text-on-surface-variant">{t('gameCrossword.slotListLabel')}</div>
        <div className="cw-row">
          {sortedSlots.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={filledIds.has(p.id)}
              onClick={() => clickSlot(p)}
              className={`cw-slot ${filledIds.has(p.id) ? 'is-ok' : wrongSlotId === p.id ? 'is-no' : ''}`}
            >
              {p.number}
              {p.dir === 'across' ? t('gameCrossword.acrossLabel') : t('gameCrossword.downLabel')} · {p.clean.length}
              {t('gameCrossword.lettersUnit')}
            </button>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="flex w-full flex-col items-center pt-1.5 pb-2">
      <div
        className={`flex w-full flex-col items-center gap-6 ${editable ? 'md:flex-row md:items-start md:justify-center' : ''}`}
      >
        <div className="flex w-full max-w-[680px] flex-col items-center">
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

          {stageContent}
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
}
