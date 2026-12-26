import {useGameHistory,useGameHistorySnapshot,useGameHistoryEffect,useGameHistoryClock,captureGameRef,restoreGameRef,useGameHistoryState,useGameHistoryRef} from '../context/GameHistoryContext';
import { usePictureWordTurn } from './PictureWordTurn';
import { gameKeyboardAllowed } from '../lib/gameKeyboard';

import {useLayoutEffect} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import GameFitText from './GameFitText';
import './FindMissing.css';
import { useGamePlay } from './GameThemeFrame';
import { colorFor } from '../lib/wheel';
import { playBuiltin, playShuffleSwish, preloadCardSwish } from '../lib/gameMusic';
import type { GameItem } from '../lib/types';

interface Props {
  /** Optional picture cards, used by STEM without changing existing text games. */
  cardImages?: Record<string,string>;
  items: GameItem[];
  revealCount: number;
  shuffleCards: boolean;
  countdownTransition?: boolean;
  /** 카드를 외우는 시간(초). null이면 시간제한 없이 선생님이 "섞기" 버튼을 눌러야 다음으로
   * 넘어간다(수동 진행). */
  memorizeSeconds: number | null;
  /** true면 오른쪽에 항목 개수 조절 + 이름 수정 목록 패널을 보여준다(선생님용 실제 플레이 화면에서만). */
  editable?: boolean;
  onEditItem?: (id: string, label: string) => void;
  templateName?: string;
  onRenameTemplate?: (name: string) => void;
  onAddItem?: () => void;
  onRemoveItem?: (itemId?: string) => void;
}

type Phase = 'idle' | 'showing' | 'countdown' | 'shuffling' | 'hidden' | 'done';

interface CardOffset {
  dx: number;
  dy: number;
  rot: number;
}

const CARD_SRC = '/skins/miss-card.png';
const Q_SRC = '/skins/miss-q.png';
const HIDE_PAUSE_MS = 700;
const SHUFFLE_MS = 480;
const SHUFFLE_ROUNDS = 6;
const SETTLE_MS = 380;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 직전 배치와 최소 한 칸은 달라지게 섞는다. */
function shuffleDistinct(arr: GameItem[]): GameItem[] {
  if (arr.length < 2) return [...arr];
  for (let attempt = 0; attempt < 8; attempt++) {
    const next = shuffle(arr);
    if (next.some((item, i) => item.id !== arr[i].id)) return next;
  }
  const next = [...arr];
  [next[0], next[next.length - 1]] = [next[next.length - 1], next[0]];
  return next;
}

/** 카드가 너무 많으면(8개 초과) 무작위 8개만 골라 판을 구성한다. */
function pickBoard(items: GameItem[]): GameItem[] {
  return shuffle(items).slice(0, Math.min(items.length, 8));
}

function hideCountFor(boardLen: number, revealCount: number): number {
  return Math.min(Math.max(revealCount, 1), Math.max(boardLen - 1, 1));
}

/**
 * 사라진 항목 찾기. 카드를 잠깐 보여 준 뒤 몇 칸을 물음표로 숨기고, 무엇이 빠졌는지 맞힌다.
 */
export default function FindMissing({
  cardImages,
  items,
  revealCount,
  shuffleCards,
  countdownTransition = false,
  memorizeSeconds,
  editable,
  onEditItem,
  templateName,
  onRenameTemplate,
  onAddItem,
  onRemoveItem,
}: Props) {
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 useGameHistorySnapshot('src/components/FindMissing.tsx:FindMissing',()=>({state:{phase,board,missingIds,foundIds,offsets,instant,countdown,bigCard},refs:{timerRef:captureGameRef(timerRef.current),memorizeTimerRef:captureGameRef(memorizeTimerRef.current),stopTickRef:captureGameRef(stopTickRef.current),runIdRef:captureGameRef(runIdRef.current),cardEls:captureGameRef(cardEls.current),firstRectsRef:captureGameRef(firstRectsRef.current),shuffleRef:captureGameRef(shuffleRef.current)}}),(snapshot,elapsed)=>{setPhase(()=>snapshot.state.phase);setBoard(()=>snapshot.state.board);setMissingIds(()=>snapshot.state.missingIds);setFoundIds(()=>snapshot.state.foundIds);setOffsets(()=>snapshot.state.offsets);setInstant(()=>snapshot.state.instant);setCountdown(()=>snapshot.state.countdown);setBigCard(()=>snapshot.state.bigCard);restoreGameRef(timerRef,snapshot.refs.timerRef,elapsed,false);restoreGameRef(memorizeTimerRef,snapshot.refs.memorizeTimerRef,elapsed,false);stopTickRef.current?.();restoreGameRef(stopTickRef,snapshot.refs.stopTickRef,elapsed,false);restoreGameRef(runIdRef,snapshot.refs.runIdRef,elapsed,false);restoreGameRef(cardEls,snapshot.refs.cardEls,elapsed,false);restoreGameRef(firstRectsRef,snapshot.refs.firstRectsRef,elapsed,false);restoreGameRef(shuffleRef,snapshot.refs.shuffleRef,elapsed,false);});

  const pictureTurn = usePictureWordTurn();
  const { t } = useTranslation();
  const { itemsHidden } = useGamePlay();
  const [phase, setPhase] = useGameHistoryState<Phase>("app/src/components/FindMissing.tsx:FindMissing:phase",'idle');
  const [board, setBoard] = useGameHistoryState<GameItem[]>("app/src/components/FindMissing.tsx:FindMissing:board",[]);
  const [missingIds, setMissingIds] = useGameHistoryState<Set<string>>("app/src/components/FindMissing.tsx:FindMissing:missingIds",new Set());
  const [foundIds, setFoundIds] = useGameHistoryState<Set<string>>("app/src/components/FindMissing.tsx:FindMissing:foundIds",new Set());
  const [offsets, setOffsets] = useGameHistoryState<Record<string, CardOffset>>("app/src/components/FindMissing.tsx:FindMissing:offsets",{});
  const [instant, setInstant] = useGameHistoryState("app/src/components/FindMissing.tsx:FindMissing:instant",false);
  const [countdown, setCountdown] = useGameHistoryState("app/src/components/FindMissing.tsx:FindMissing:countdown",memorizeSeconds ?? 0);
  const [itemDrafts, setItemDrafts] = useGameHistoryState<Record<string, string>>("app/src/components/FindMissing.tsx:FindMissing:itemDrafts",{});
  const [editingTemplateName, setEditingTemplateName] = useGameHistoryState("app/src/components/FindMissing.tsx:FindMissing:editingTemplateName",false);
  const [templateNameDraft, setTemplateNameDraft] = useGameHistoryState("app/src/components/FindMissing.tsx:FindMissing:templateNameDraft",'');
  const timerRef = useGameHistoryRef<ReturnType<typeof historyClock.setTimeout> | null>("app/src/components/FindMissing.tsx:FindMissing:timerRef",null);
  const memorizeTimerRef = useGameHistoryRef<ReturnType<typeof historyClock.setTimeout> | null>("app/src/components/FindMissing.tsx:FindMissing:memorizeTimerRef",null);
  const stopTickRef = useGameHistoryRef<(() => void) | null>("app/src/components/FindMissing.tsx:FindMissing:stopTickRef",null);
  const runIdRef = useGameHistoryRef("app/src/components/FindMissing.tsx:FindMissing:runIdRef",0);
  const cardEls = useGameHistoryRef("app/src/components/FindMissing.tsx:FindMissing:cardEls",new Map<string, HTMLElement>());
  const firstRectsRef = useGameHistoryRef<Map<string, DOMRect> | null>("app/src/components/FindMissing.tsx:FindMissing:firstRectsRef",null);
  const shuffleRef = useGameHistoryRef("app/src/components/FindMissing.tsx:FindMissing:shuffleRef",shuffleCards);
  shuffleRef.current = shuffleCards;

  function stopTicking() {
    if (memorizeTimerRef.current) {
      historyClock.clearTimeout(memorizeTimerRef.current);
      memorizeTimerRef.current = null;
    }
    if (stopTickRef.current) {
      stopTickRef.current();
      stopTickRef.current = null;
    }
  }

  const count = items.length;

  // 오른쪽 목록 입력창의 초안 텍스트를 실제 항목과 맞춰둔다 — 타이핑 중엔 이 draft를
  // 보여주다가(반응성), blur/Enter 시점에 onEditItem으로 실제 반영한다.
  useGameHistoryEffect(() => {
    setItemDrafts(Object.fromEntries(items.map((i) => [i.id, i.label])));
  }, [items], false, "app/src/components/FindMissing.tsx:effect1");

  // 카드 섞기 소리를 처음 섞는 순간 새로 받아오면 살짝 늦게 시작될 수 있어, 화면이 뜨는
  // 시점에 미리 캐시해둔다.
  useGameHistoryEffect(() => {
    preloadCardSwish();
  }, [], false, "app/src/components/FindMissing.tsx:effect2");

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

  function clearTimer() {
    if (timerRef.current) {
      historyClock.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  useGameHistoryEffect(() => {
    return () => {
      clearTimer();
      stopTicking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [], false, "app/src/components/FindMissing.tsx:effect3");

  useLayoutEffect(() => {
    const first = firstRectsRef.current;
    if (!first || (phase !== 'shuffling' && phase !== 'countdown')) return;

    const next: Record<string, CardOffset> = {};
    for (const [id, rect] of first) {
      const el = cardEls.current.get(id);
      if (!el) continue;
      const last = el.getBoundingClientRect();
      const dx = rect.left - last.left;
      const dy = rect.top - last.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      next[id] = { dx, dy, rot: Math.random() * 14 - 7 };
    }
    setInstant(true);
    setOffsets(next);
    let cancelled = false;
    const play = historyClock.requestAnimationFrame(() => {
      historyClock.requestAnimationFrame(() => {
        if (cancelled) return;
        firstRectsRef.current = null;
        setInstant(false);
        setOffsets({});
      });
    });
    return () => {
      cancelled = true;
      historyClock.cancelAnimationFrame(play);
    };
  }, [board, phase]);

  function captureRects() {
    const m = new Map<string, DOMRect>();
    for (const [id, el] of cardEls.current) {
      m.set(id, el.getBoundingClientRect());
    }
    firstRectsRef.current = m;
  }

  function hideSome(boardNow: GameItem[]) {
    const n = hideCountFor(boardNow.length, revealCount);
    setMissingIds(new Set(shuffle(boardNow.map((item) => item.id)).slice(0, n)));
  }

  function shuffleRound(current: GameItem[], remaining: number, runId: number) {
    if (runId !== runIdRef.current) return;
    captureRects();
    const next = shuffleDistinct(current);
    setBoard(next);
    setPhase('shuffling');
    playShuffleSwish();
    clearTimer();
    timerRef.current = historyClock.setTimeout(() => {
      if (runId !== runIdRef.current) return;
      if (remaining > 1) {
        shuffleRound(next, remaining - 1, runId);
      } else {
        timerRef.current = historyClock.setTimeout(() => {
          if (runId !== runIdRef.current) return;
          setOffsets({});
          setPhase('hidden');
        }, SETTLE_MS);
      }
    }, SHUFFLE_MS);
  }

  function afterShow(nextBoard: GameItem[], runId: number) {
    if (runId !== runIdRef.current) return;
    hideSome(nextBoard);
    if (countdownTransition) {
      setPhase('countdown');
      const shuffledBoard = shuffleRef.current && nextBoard.length > 1 ? shuffleDistinct(nextBoard) : null;
      function countDown(remaining: number) {
        if (runId !== runIdRef.current) return;
        if (remaining === 0) {
          timerRef.current = null;
          setPhase('hidden');
          return;
        }
        setCountdown(remaining);
        // Move face-down cards after the flip, with two seconds left to settle.
        if (shuffledBoard && remaining === 2) {
          captureRects();
          setBoard(shuffledBoard);
          playShuffleSwish();
        }
        timerRef.current = historyClock.setTimeout(() => countDown(remaining - 1), 1000);
      }
      countDown(3);
      return;
    }
    if (shuffleRef.current && nextBoard.length >= 2) {
      setPhase('shuffling');
      timerRef.current = historyClock.setTimeout(() => {
        if (runId !== runIdRef.current) return;
        shuffleRound(nextBoard, SHUFFLE_ROUNDS, runId);
      }, HIDE_PAUSE_MS);
    } else {
      setPhase('hidden');
    }
  }

  function start() {
    runIdRef.current += 1;
    const runId = runIdRef.current;
    const nextBoard = pickBoard(items);
    setBoard(nextBoard);
    setFoundIds(new Set());
    setMissingIds(new Set());
    setOffsets({});
    setPhase('showing');
    clearTimer();
    stopTicking();

    // memorizeSeconds가 null이면 시간제한 없이 선생님이 "섞기" 버튼을 직접 눌러야 다음으로
    // 넘어간다(카운트다운·초시계 소리 없음) — proceedManually()가 그 버튼에 연결된다.
    if (memorizeSeconds == null) {
      setCountdown(0);
      return;
    }

    setCountdown(memorizeSeconds);
    stopTickRef.current = playBuiltin('clock', { loop: true });

    // History restores a pending callback, so each tick captures its own remaining time.
    function scheduleTick(remaining: number) {
      memorizeTimerRef.current = historyClock.setTimeout(() => {
        if (runId !== runIdRef.current) return;
        if (remaining === 0) {
          stopTicking();
          afterShow(nextBoard, runId);
          return;
        }
        setCountdown(remaining);
        scheduleTick(remaining - 1);
      }, 1000);
    }
    scheduleTick(memorizeSeconds - 1);
  }

  /** 시간제한 없음(수동) 모드에서 "섞기" 버튼을 누르면 바로 다음 단계로 넘어간다. */
  function proceedManually() {
    if (phase !== 'showing' || timerRef.current !== null) return;
    stopTicking();
    afterShow(board, runIdRef.current);
  }

  // [?] 카드를 누르면 화면 가득 크게 띄워 뒤집으며 정답을 보여 준다(2026-09-26, 선생님 요청).
  // 닫을 때 판에서도 찾은 것으로 표시한다.
  const [bigCard, setBigCard] = useGameHistoryState<GameItem | null>("app/src/components/FindMissing.tsx:FindMissing:bigCard",null);

  function openBig(itemId: string) {
    if (!missingIds.has(itemId) || foundIds.has(itemId)) return;
    const item = board.find((b) => b.id === itemId);
    if (item) setBigCard(item);
    else reveal(itemId);
  }

  function closeBig() {
    if (bigCard) reveal(bigCard.id);
    setBigCard(null);
  }

  function reveal(itemId: string) {
    if (!missingIds.has(itemId) || foundIds.has(itemId)) return;
    const nextFound = new Set(foundIds).add(itemId);
    setFoundIds(nextFound);
    if (nextFound.size === missingIds.size) {
      setPhase('done');
    }
  }

  const pill =
    'px-10 py-3 rounded-full bg-secondary hover:bg-on-secondary-container text-on-secondary font-title-md text-title-md shadow-sm transition-colors';

  if (items.length < 2) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant px-5 py-12 text-center text-on-surface-variant">
        <img src={CARD_SRC} alt="" className="mx-auto mb-3 h-14 w-auto" />
        <div className="font-body-md text-body-md">{t('gameFindMissing.needParticipants')}</div>
      </div>
    );
  }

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
              disabled={items.length <= 2}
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

  const boardBody = phase === 'idle' ? (
    <div className="flex flex-col items-center py-8">
      <img
        src={CARD_SRC}
        alt=""
        className="mb-5 w-[min(180px,55vw)]"
        style={{ filter: 'drop-shadow(0 8px 12px rgba(90, 50, 18, 0.22))' }}
      />
      <button data-initial-game-start onClick={start} className={`${pill} min-h-20 !bg-primary !text-2xl`}>
        {t('flow.start')}
      </button>
    </div>
  ) : (
    <div className="find-missing-round flex w-full max-w-[520px] flex-col items-center pt-1.5 pb-2" data-game-contained={countdownTransition || undefined} data-buttercream={countdownTransition || undefined} data-shuffle={shuffleCards ? 'on' : 'off'}>
      {(phase === 'showing' || (countdownTransition && (phase === 'countdown' || phase === 'hidden' || phase === 'done'))) && (
        <div className="relative mb-4 grid justify-items-center">
          <div className={`flex flex-col items-center gap-3 ${phase !== 'showing' ? 'invisible' : ''}`} inert={phase !== 'showing'}>
            <div className="find-missing-prompt flex items-center gap-3 rounded-full bg-secondary px-6 py-2 font-label-md text-on-secondary shadow-sm">
              <span>{t('gameFindMissing.memorizeHint')}</span>
              {memorizeSeconds != null && <span className="find-missing-countdown tabular-nums">{countdown}</span>}
            </div>
            {memorizeSeconds == null && (
              <button onClick={proceedManually} className={pill}>
                {t('gameFindMissing.shuffleNowButton')}
              </button>
            )}
          </div>
          {(phase === 'hidden' || phase === 'done') && <div className="find-missing-prompt absolute top-0 whitespace-nowrap rounded-full bg-secondary px-6 py-2 font-label-md text-on-secondary shadow-sm">
            {t(phase === 'done' ? 'gameFindMissing.allFoundMessage' : 'gameFindMissing.missingPrompt')}
          </div>}
        </div>
      )}
      {phase === 'shuffling' && (
        <div className="find-missing-prompt mb-4 rounded-full bg-secondary px-6 py-2 font-label-md text-on-secondary shadow-sm">
          {t('gameFindMissing.shuffleHint')}
        </div>
      )}
      {phase === 'hidden' && !countdownTransition && (
        <div className="find-missing-prompt mb-4 rounded-full bg-secondary px-6 py-2 font-label-md text-on-secondary shadow-sm">
          {t('gameFindMissing.missingPrompt')}
        </div>
      )}
      {phase === 'done' && !countdownTransition && (
        <div
          className="result-pop mb-4 rounded-2xl px-9 py-4 text-center"
          style={{
            backgroundColor: '#f28b73',
            border: '3px solid #f0d7a8',
            boxShadow: '0 3px 0 #c4925c, 0 8px 14px rgba(110,62,18,0.16)',
          }}
        >
          <div className="font-title-md text-[22px] font-bold text-white">{t('gameFindMissing.allFoundMessage')}</div>
        </div>
      )}

      <div
        data-skin-stage="board"
        className="relative grid w-full max-w-[520px] grid-cols-2 gap-3 overflow-visible sm:grid-cols-4"
      >
        {board.map((item) => {
          const isMissing = missingIds.has(item.id);
          const isFound = foundIds.has(item.id);
          const covered = phase === 'countdown';
          const showQuestion = phase !== 'showing' && !covered && isMissing && !isFound;
          const clickable = phase === 'hidden' && isMissing && !isFound;
          const off = offsets[item.id];
          const transform = off
            ? `translate(${off.dx}px, ${off.dy}px) rotate(${off.rot}deg) scale(1.08)`
            : 'translate(0px, 0px) rotate(0deg) scale(1)';
          return (
            <button
              key={item.id}
              type="button"
              disabled={!clickable}
              onClick={() => pictureTurn(() => countdownTransition ? reveal(item.id) : openBig(item.id), item.label)}
              data-missing={countdownTransition && (showQuestion || isFound) || undefined}
              data-skin-object="card"
              ref={(el) => {
                if (el) cardEls.current.set(item.id, el);
                else cardEls.current.delete(item.id);
              }}
              className={`miss-card-fly relative bg-transparent p-0 ${instant ? 'is-instant' : ''} ${
                clickable ? (countdownTransition ? 'cursor-pointer' : 'cursor-pointer hover:scale-[1.03]') : 'cursor-default'
              }`}
              aria-hidden={covered || undefined}
              aria-label={covered ? undefined : showQuestion ? '?' : item.label}
              style={{
                ...(off ? { transform, zIndex: 5 } : {}),
                filter: 'drop-shadow(0 6px 8px rgba(90, 50, 18, 0.18))',
              }}
            >
              <img src={CARD_SRC} alt="" draggable={false} className={`pointer-events-none w-full select-none ${covered ? 'find-missing-back' : ''}`} />
              <div
                className="absolute flex items-center justify-center px-1"
                style={{ left: '10%', top: '13%', width: '81%', height: '75%' }}
              >
                {covered ? null : showQuestion ? (
                  countdownTransition ? <span className="missing-question">?</span> : <img src={Q_SRC} alt="" draggable={false} className="pointer-events-none h-[78%] w-auto select-none object-contain" />
                ) : (
                  <span className="block h-full w-full min-h-0">
                    {cardImages?.[item.id] ? <span className="flex h-full flex-col items-center justify-center"><img src={cardImages[item.id]} alt="" className="min-h-0 flex-1 object-contain"/><span className="text-center text-sm font-bold">{item.label}</span></span> :
                    <GameFitText text={item.label} className="find-missing-word" singleLine="when-readable" />
                    }
                  </span>
                )}
              </div>
            </button>
          );
        })}
        {phase === 'countdown' && <div className="find-missing-cover" role="status" aria-live="polite" aria-atomic="true">
          <div className="find-missing-panel">
            <span>What is missing?</span>
            <strong>{countdown}</strong>
          </div>
        </div>}
      </div>

      {countdownTransition ? (
        <div className="missing-footer">
          {phase === 'done' ? <button onClick={start} className={pill}>{t('gameFindMissing.playAgainButton')}</button>
            : phase === 'hidden' && t('gameFindMissing.tapToRevealHint')}
        </div>
      ) : phase === 'hidden' && (
        <div className={`mt-4 font-caption text-caption text-on-surface-variant ${phase !== 'hidden' ? 'invisible' : ''}`}>{t('gameFindMissing.tapToRevealHint')}</div>
      )}

      {bigCard && <BigFlipCard label={bigCard.label} onClose={closeBig} />}

      {phase === 'done' && !countdownTransition && (
        <button onClick={start} className={`${pill} mt-6`}>
          {t('gameFindMissing.playAgainButton')}
        </button>
      )}
    </div>
  );

  return (
    <div className="flex w-full flex-col items-center py-4 pb-2">
      <div
        className={`flex w-full flex-col items-center gap-6 ${editable ? 'md:flex-row md:items-start md:justify-center' : ''}`}
      >
        <div className="flex w-full max-w-[560px] flex-col items-center">
          {nameBlock}
          {hintBlock}
          {boardBody}
        </div>
        {sidePanel}
      </div>
    </div>
  );
}

/** 화면 가득 뜨는 카드 — 물음표 면으로 커지며 들어온 뒤 뒤집혀 정답 면이 보인다. 아무 데나 누르거나
 * Esc·Space·Enter 로 닫는다. 전체화면(게임 전체화면·발표)에서도 보이게 전체화면 요소 안으로 띄운다. */
function BigFlipCard({ label, onClose }: { label: string; onClose: () => void }) {
 const history=useGameHistory();
 /* game-history-adapter */
 const historyClock=useGameHistoryClock();
 useGameHistorySnapshot('src/components/FindMissing.tsx:BigFlipCard',()=>({state:{flipped,shown},refs:{}}),(snapshot,elapsed)=>{setFlipped(()=>snapshot.state.flipped);setShown(()=>snapshot.state.shown);void elapsed;});

  const [flipped, setFlipped] = useGameHistoryState("app/src/components/FindMissing.tsx:BigFlipCard:flipped",false);
  const [shown, setShown] = useGameHistoryState("app/src/components/FindMissing.tsx:BigFlipCard:shown",false);
  useGameHistoryEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const a = historyClock.setTimeout(() => setShown(true), 20);
    const b = historyClock.setTimeout(() => setFlipped(true), reduce ? 60 : 650);
    return () => {
      historyClock.clearTimeout(a);
      historyClock.clearTimeout(b);
    };
  }, [], false, "app/src/components/FindMissing.tsx:effect4");
  useGameHistoryEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!gameKeyboardAllowed(e)) return;
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    }
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose], true, "app/src/components/FindMissing.tsx:effect5");

  const face: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
  };
  const inner = { left: '10%', top: '13%', width: '81%', height: '75%' };
  const target = document.fullscreenElement ?? document.body;
  return createPortal(
    <div
      role="dialog"
      data-game-history-owned={history?.owner}
      aria-label={label}
      onClick={onClose}
      className="fixed inset-0 z-[80] flex cursor-pointer items-center justify-center"
      style={{ background: shown ? 'rgba(40, 24, 10, 0.55)' : 'rgba(40, 24, 10, 0)', transition: 'background 300ms ease' }}
    >
      <div
        style={{
          width: 'min(82vw, 118vh)',
          perspective: '1600px',
          // 그림자는 여기(뒤집히는 요소에 filter 를 주면 3D 가 납작해져 뒷면이 안 보인다)
          filter: 'drop-shadow(0 18px 30px rgba(0,0,0,0.35))',
          transform: shown ? 'scale(1)' : 'scale(0.35)',
          opacity: shown ? 1 : 0,
          transition: 'transform 450ms cubic-bezier(.2,1.3,.4,1), opacity 250ms ease',
        }}
      >
        <div
          className="relative"
          style={{
            transformStyle: 'preserve-3d',
            transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            transition: 'transform 800ms cubic-bezier(.3,.9,.3,1)',
          }}
        >
          {/* 크기 잡기용(보이지 않음) */}
          <img src={CARD_SRC} alt="" draggable={false} className="invisible w-full select-none" />
          <div style={face}>
            <img src={CARD_SRC} alt="" draggable={false} className="w-full select-none" />
            <div className="absolute flex items-center justify-center" style={inner}>
              <img src={Q_SRC} alt="" draggable={false} className="h-[78%] w-auto select-none object-contain" />
            </div>
          </div>
          <div style={{ ...face, transform: 'rotateY(180deg)' }}>
            <img src={CARD_SRC} alt="" draggable={false} className="w-full select-none" />
            <div className="absolute flex items-center justify-center px-[3%]" style={inner}>
              <span className="block h-full w-full min-h-0">
                <GameFitText text={label} maxSize={360} />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    target,
  );
}
