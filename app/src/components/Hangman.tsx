import './sky-hangman.css';
import {useGameHistorySnapshot,useGameHistoryEffect,useGameHistoryClock,captureGameRef,restoreGameRef,useGameHistoryState,useGameHistoryRef} from '../context/GameHistoryContext';
import { usePictureWordTurn } from './PictureWordTurn';
import { gameKeyboardAllowed } from '../lib/gameKeyboard';

import {forwardRef, useImperativeHandle, type CSSProperties} from 'react';
import { useTranslation } from 'react-i18next';
import { colorFor } from '../lib/wheel';
import { useGamePlay } from './GameThemeFrame';
import type { GameItem, UndoHandle } from '../lib/types';
import { COMMON_SFX, GAME_SFX, playSfx } from '../lib/gameSfx';

interface Props {
  items: GameItem[];
  maxAttempts: number;
  /** true면 오른쪽에 항목 개수 조절 + 이름 수정 목록 패널을 보여준다(선생님용 실제 플레이 화면에서만). */
  editable?: boolean;
  onEditItem?: (id: string, label: string) => void;
  templateName?: string;
  onRenameTemplate?: (name: string) => void;
  onAddItem?: () => void;
  onRemoveItem?: (itemId?: string) => void;
  /** 개별수업: 마지막 낱말까지 끝나면 맞힌 개수와 함께 한 번 알린다(다시 하기 버튼은 숨긴다) */
  onComplete?: (score: number, total: number) => void;
}

type Status = 'playing' | 'won' | 'lost';

const woodShadow = 'var(--game-wood-shadow, 0 4px 0 #c6a982)';
const pill =
  'game-clay-action px-10 py-3 rounded-full bg-secondary hover:bg-on-secondary-container text-on-secondary font-title-md text-title-md shadow-sm transition-colors';

const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isLatinLetter(ch: string): boolean {
  return /^[a-zA-Z]$/.test(ch);
}

interface Snapshot {
  guessed: Set<string>;
  wrongCount: number;
  status: Status;
  score: number;
}

const Hangman = forwardRef<UndoHandle, Props>(function Hangman(
  { items, maxAttempts, editable, onEditItem, templateName, onRenameTemplate, onAddItem, onRemoveItem, onComplete },
  ref,
) {
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 useGameHistorySnapshot('src/components/Hangman.tsx:Hangman',()=>({state:{order,pos,guessed,wrongCount,status,score,inputValue,prevSnapshot,keyCase},refs:{playRef:captureGameRef(playRef.current),doneRef:captureGameRef(doneRef.current)}}),(snapshot,elapsed)=>{setOrder(()=>snapshot.state.order);setPos(()=>snapshot.state.pos);setGuessed(()=>snapshot.state.guessed);setWrongCount(()=>snapshot.state.wrongCount);setStatus(()=>snapshot.state.status);setScore(()=>snapshot.state.score);setInputValue(()=>snapshot.state.inputValue);setPrevSnapshot(()=>snapshot.state.prevSnapshot);setKeyCase(()=>snapshot.state.keyCase);restoreGameRef(playRef,snapshot.refs.playRef,elapsed,false);restoreGameRef(doneRef,snapshot.refs.doneRef,elapsed,false);});

  const pictureTurn = usePictureWordTurn();
  const { t } = useTranslation();
  const { itemsHidden } = useGamePlay();
  const [order, setOrder] = useGameHistoryState<number[]>("app/src/components/Hangman.tsx:Hangman:order",() => shuffle(items.map((_, i) => i)));
  const [pos, setPos] = useGameHistoryState("app/src/components/Hangman.tsx:Hangman:pos",0);
  const [guessed, setGuessed] = useGameHistoryState<Set<string>>("app/src/components/Hangman.tsx:Hangman:guessed",new Set());
  const [wrongCount, setWrongCount] = useGameHistoryState("app/src/components/Hangman.tsx:Hangman:wrongCount",0);
  const [status, setStatus] = useGameHistoryState<Status>("app/src/components/Hangman.tsx:Hangman:status",'playing');
  const [score, setScore] = useGameHistoryState("app/src/components/Hangman.tsx:Hangman:score",0);
  const [inputValue, setInputValue] = useGameHistoryState("app/src/components/Hangman.tsx:Hangman:inputValue",'');
  const [prevSnapshot, setPrevSnapshot] = useGameHistoryState<Snapshot | null>("app/src/components/Hangman.tsx:Hangman:prevSnapshot",null);
  const [keyCase, setKeyCase] = useGameHistoryState<'upper' | 'lower'>("app/src/components/Hangman.tsx:Hangman:keyCase",'upper');
  const [itemDrafts, setItemDrafts] = useGameHistoryState<Record<string, string>>("app/src/components/Hangman.tsx:Hangman:itemDrafts",{});
  const [editingTemplateName, setEditingTemplateName] = useGameHistoryState("app/src/components/Hangman.tsx:Hangman:editingTemplateName",false);
  const [templateNameDraft, setTemplateNameDraft] = useGameHistoryState("app/src/components/Hangman.tsx:Hangman:templateNameDraft",'');
  const itemKey = items.map((item) => item.id).join(',');
  const count = items.length;

  // 오른쪽 목록 입력창의 초안 텍스트를 실제 항목과 맞춰둔다 — 타이핑 중엔 이 draft를
  // 보여주다가(반응성), blur/Enter 시점에 onEditItem으로 실제 반영한다.
  useGameHistoryEffect(() => {
    setItemDrafts(Object.fromEntries(items.map((i) => [i.id, i.label])));
  }, [items], false, "app/src/components/Hangman.tsx:effect1");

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

  // 단어를 지운 직후 한 프레임은 order/pos 가 아직 지우기 전 길이 기준이라(itemKey 가 바뀌어야
  // 아래 useEffect 가 다시 섞는데, 그건 렌더 다음에 돈다) order[pos] 가 줄어든 items 범위를
  // 벗어날 수 있다 — items[order[pos]] 가 undefined 라 .label 에서 그대로 터지던 걸 막는다.
  const word =
    items.length > 0 && order.length > 0 && pos < order.length ? (items[order[pos]]?.label ?? '') : '';

  const playRef = useGameHistoryRef("app/src/components/Hangman.tsx:Hangman:playRef",{ status, guessed, word, wrongCount, maxAttempts, score });
  playRef.current = { status, guessed, word, wrongCount, maxAttempts, score };

  useGameHistoryEffect(() => {
    setOrder(shuffle(items.map((_, i) => i)));
    setPos(0);
    setGuessed(new Set());
    setWrongCount(0);
    setStatus('playing');
    setScore(0);
    setInputValue('');
    setPrevSnapshot(null);
  }, [itemKey], false, "app/src/components/Hangman.tsx:effect2");

  function applyGuess(raw: string) {
    const ch = raw.trim().slice(0, 1);
    if (!ch) return;
    const key = ch.toLowerCase();
    const play = playRef.current;
    if (play.status !== 'playing' || !play.word || play.guessed.has(key)) return;

    setPrevSnapshot({ guessed: new Set(play.guessed), wrongCount: play.wrongCount, status: play.status, score: play.score });

    playSfx(GAME_SFX.hangman.key, 0.6);
    const nextGuessed = new Set(play.guessed).add(key);
    play.guessed = nextGuessed;
    setGuessed(nextGuessed);

    if (!play.word.toLowerCase().includes(key)) {
      const nextWrong = play.wrongCount + 1;
      play.wrongCount = nextWrong;
      setWrongCount(nextWrong);
      if (nextWrong >= play.maxAttempts) {
        play.status = 'lost';
        setStatus('lost');
        playSfx(GAME_SFX.hangman.lose);
        historyClock.setTimeout(() => playSfx(COMMON_SFX.tryAgain), 1400);
      } else playSfx(GAME_SFX.hangman.miss);
      return;
    }
    const allRevealed = [...play.word].every((c) => c === ' ' || nextGuessed.has(c.toLowerCase()));
    if (allRevealed) {
      play.status = 'won';
      setStatus('won');
      setScore((s) => s + 1);
      playSfx(GAME_SFX.hangman.win);
      historyClock.setTimeout(() => playSfx(COMMON_SFX.praise), 1100);
    } else playSfx(GAME_SFX.hangman.hit);
  }

  useImperativeHandle(ref, () => ({
    undo() {
      if (!prevSnapshot) return;
      setGuessed(prevSnapshot.guessed);
      setWrongCount(prevSnapshot.wrongCount);
      setStatus(prevSnapshot.status);
      setScore(prevSnapshot.score);
      setPrevSnapshot(null);
    },
  }));

  useGameHistoryEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!gameKeyboardAllowed(e)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.length === 1 && isLatinLetter(e.key)) {
        e.preventDefault();
        applyGuess(e.key);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [], true, "app/src/components/Hangman.tsx:effect3");

  const doneRef = useGameHistoryRef("app/src/components/Hangman.tsx:Hangman:doneRef",false);
  useGameHistoryEffect(() => {
    if (!onComplete) return;
    if (order.length > 0 && pos >= order.length) {
      if (!doneRef.current) {
        doneRef.current = true;
        onComplete(score, order.length);
      }
    } else {
      doneRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, order.length], false, "app/src/components/Hangman.tsx:effect4");

  if (items.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant px-5 py-12 text-center text-on-surface-variant">
        <div className="hm-tile hm-tile-0 mx-auto mb-3 flex h-14 w-12 items-center justify-center text-[22px]">A</div>
        <div className="font-body-md text-body-md">{t('gameHangman.needParticipants')}</div>
      </div>
    );
  }

  if (order.length === 0) {
    return null;
  }

  const finished = pos >= order.length;

  const nameBlock = editable && (
    editingTemplateName ? (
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
    )
  );

  const hintBlock = editable && !itemsHidden && (
    <div className="mb-3 max-w-[420px] text-center font-caption text-caption text-on-surface-variant">
      {t('gameAdmin.editHintItems')}
    </div>
  );

  const sidePanel = editable && !itemsHidden && (
    <div className="w-full md:w-[260px] md:shrink-0 space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-full bg-surface-container-lowest px-2 py-1.5 shadow-sm">
        <span className="font-label-md text-label-md text-on-surface-variant tabular-nums whitespace-nowrap">
          {t('gameAdmin.itemCountLabel', { count })}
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
  );

  function restart() {
    setOrder(shuffle(items.map((_, i) => i)));
    setPos(0);
    setGuessed(new Set());
    setWrongCount(0);
    setStatus('playing');
    setScore(0);
    setInputValue('');
    setPrevSnapshot(null);
  }

  function next() {
    setPos((p) => p + 1);
    setGuessed(new Set());
    setWrongCount(0);
    setStatus('playing');
    setInputValue('');
    setPrevSnapshot(null);
  }

  if (finished) {
    return (
      <div className="flex w-full flex-col items-center py-4 pb-2">
        <div
          className={`flex w-full flex-col items-center gap-6 ${editable ? 'md:flex-row md:items-start md:justify-center' : ''}`}
        >
          <div className={`flex flex-col items-center ${editable && !itemsHidden ? '' : 'w-full'}`}>
            {nameBlock}
            {hintBlock}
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
                  <div className="mb-2 font-title-md text-title-md text-deep-navy">{t('gameHangman.finishedTitle')}</div>
                  <div className="font-display-lg text-[40px] tabular-nums text-deep-navy">
                    {t('gameHangman.scoreLabel', { score, total: order.length })}
                  </div>
                </div>
              </div>
              {!onComplete && (
                <button onClick={restart} className={pill}>
                  {t('gameHangman.restartButton')}
                </button>
              )}
            </div>
          </div>
          {sidePanel}
        </div>
      </div>
    );
  }

  const revealAll = status !== 'playing';
  const livesLeft = Math.max(0, maxAttempts - wrongCount);
  const letters = [...word];
  const needsOtherInput = letters.some((c) => c !== ' ' && !isLatinLetter(c));
  const wordLower = word.toLowerCase();

  function submitTyped() {
    applyGuess(inputValue);
    setInputValue('');
  }

  const boardBody = (
    <div className={`flex flex-col items-center pt-1.5 pb-2 ${onComplete ? '' : 'sky-hangman'}`}>
      <div className="mb-4 rounded-full bg-secondary px-4 py-1 font-title-md text-[14px] font-bold tabular-nums text-on-secondary">
        {pos + 1} / {order.length}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-center gap-1" aria-label={t('gameHangman.livesLabel')}>
        {Array.from({ length: maxAttempts }, (_, i) => (
          <span
            key={i}
            data-skin-object="life-icon"
            className={`hm-heart ${i < livesLeft ? '' : 'is-gone'}`}
          />
        ))}
      </div>

      <div
        data-skin-stage="board"
        style={onComplete ? undefined : {
          '--hm-count': letters.length,
          '--hm-spaces': letters.filter(ch => ch === ' ').length,
        } as CSSProperties}
        className={`hm-rack mb-5 ${status === 'won' ? 'is-won' : ''} ${status === 'lost' ? 'is-lost' : ''}`}
      >
        {letters.map((ch, i) => {
          if (ch === ' ') return <div key={i} className="hm-space" />;
          const isGuessedChar = guessed.has(ch.toLowerCase());
          const shown = revealAll || isGuessedChar;
          const miss = status === 'lost' && !isGuessedChar;
          return (
            <div key={i} data-skin-object="letter-box" className="hm-slot">
              {shown ? (
                <div className={`hm-tile hm-tile-${i % 4} ${miss ? 'is-miss' : ''} ${isGuessedChar || status === 'won' ? 'is-in' : ''}`}>
                  {ch}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Keep the same fitted rack position when feedback replaces the controls. */}
      <div className={onComplete ? 'contents' : 'hm-controls'} data-game-contained={!onComplete || undefined}>
        {(!revealAll || !onComplete) && <div className={onComplete ? 'contents' : 'hm-inputs'} inert={revealAll}>
          <div className="mb-2 flex bg-surface-container-lowest rounded-lg p-1 w-fit">
            <button
              type="button"
              onClick={() => setKeyCase('upper')}
              className={`px-3 py-1 rounded-md font-label-md text-label-md transition-all ${
                keyCase === 'upper' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'
              }`}
            >
              {t('gameHangman.keyCaseUpper')}
            </button>
            <button
              type="button"
              onClick={() => setKeyCase('lower')}
              className={`px-3 py-1 rounded-md font-label-md text-label-md transition-all ${
                keyCase === 'lower' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'
              }`}
            >
              {t('gameHangman.keyCaseLower')}
            </button>
          </div>
          <div className="hm-kb" role="group" aria-label={t('gameHangman.keyboardLabel')}>
            {KEY_ROWS.map((row) => (
              <div key={row} className="hm-kb-row">
                {[...row].map((letter) => {
                  const key = letter.toLowerCase();
                  const used = guessed.has(key);
                  const hit = used && wordLower.includes(key);
                  const miss = used && !hit;
                  const shown = keyCase === 'upper' ? letter : key;
                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={used}
                      aria-pressed={used}
                      aria-label={letter}
                      className={`hm-key ${hit ? 'is-ok' : ''} ${miss ? 'is-no' : ''}`}
                      onClick={() => applyGuess(letter)}
                    >
                      {shown}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {needsOtherInput && (
            <div className="mt-4 flex items-center gap-3">
              <div className="hm-guess-wrap">
                <input
                  type="text"
                  value={inputValue}
                  maxLength={1}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitTyped();
                  }}
                  placeholder={t('gameHangman.guessPlaceholder')}
                  className="hm-guess"
                />
              </div>
              <button type="button" onClick={submitTyped} className={pill}>
                {t('gameHangman.guessButton')}
              </button>
            </div>
          )}
        </div>}
        {revealAll && <div className="result-pop flex flex-col items-center gap-4">
          <div
            className="rounded-full px-6 py-2.5 font-title-md text-title-md font-bold text-white shadow-sm"
            style={{ backgroundColor: status === 'won' ? '#3dbea8' : '#f28b73', boxShadow: woodShadow }}
          >
            {status === 'won' ? t('gameHangman.wonFeedback') : t('gameHangman.lostFeedback', { word })}
          </div>
          <button onClick={() => pictureTurn(next)} className={pill}>
            {t('gameHangman.nextButton')}
          </button>
        </div>}
      </div>
    </div>
  );

  return (
    <div className="flex w-full flex-col items-center py-4 pb-2">
      <div
        className={`flex w-full flex-col items-center gap-6 ${editable ? 'md:flex-row md:items-start md:justify-center' : ''}`}
      >
        <div className="flex w-full max-w-[760px] flex-col items-center">
          {nameBlock}
          {hintBlock}
          {boardBody}
        </div>
        {sidePanel}
      </div>
    </div>
  );
});

export default Hangman;
