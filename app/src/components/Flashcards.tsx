import './flashcard-front.css';
import {useGameHistorySnapshot, useGameHistoryEffect, captureGameRef, restoreGameRef,useGameHistoryState,useGameHistoryRef} from '../context/GameHistoryContext';
import { usePictureWordDeck } from './PictureWordTurn';
import {useMemo} from 'react';
import { useTranslation } from 'react-i18next';
import GameFitText from './GameFitText';
import type { MatchPair } from '../lib/types';
import { GAME_SFX, playSfx } from '../lib/gameSfx';
import { speak } from '../lib/speech';
import { loadWordBank } from '../lib/wordBankCache';
import type { WordBankEntry } from '../lib/types';

const AUTO_READ_KEY = 'classbank.flashcards.autoRead';
function loadAutoRead(): boolean {
  try { return localStorage.getItem(AUTO_READ_KEY) === '1'; } catch { return false; }
}

export type FlashcardsStyle = 'wood' | 'clay';

interface Props {
  cards: MatchPair[];
  boardStyle?: FlashcardsStyle;
  /** 뒷면에 사전의 품사·예문도 같이 보여 준다(사전에 있는 낱말만) */
  showPos?: boolean;
  showExample?: boolean;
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

export default function Flashcards({ cards: sourceCards, boardStyle = 'wood', showPos = false, showExample = false }: Props) {
 /* game-history-adapter */
 useGameHistorySnapshot('src/components/Flashcards.tsx:Flashcards',()=>({state:{wrongChoice,order,pos,autoRead,flipped,bank},refs:{firstRead:captureGameRef(firstRead.current)}}),(snapshot,elapsed)=>{setWrongChoice(()=>snapshot.state.wrongChoice);setOrder(()=>snapshot.state.order);setPos(()=>snapshot.state.pos);setAutoRead(()=>snapshot.state.autoRead);setFlipped(()=>snapshot.state.flipped);setBank(()=>snapshot.state.bank);restoreGameRef(firstRead,snapshot.refs.firstRead,elapsed,false);});

  const { t } = useTranslation();
  const deck = usePictureWordDeck();
  const cards = useMemo(() => deck.length ? deck.map(row => {
    const word = row.choices[row.correctIndex];
    const match = sourceCards.find(card => card.left.trim().toLowerCase() === word.toLowerCase());
    return { id: row.id, left: word, right: match?.right ?? word };
  }) : sourceCards, [deck, sourceCards]);
  const [wrongChoice, setWrongChoice] = useGameHistoryState("app/src/components/Flashcards.tsx:Flashcards:wrongChoice",'');
  const [order, setOrder] = useGameHistoryState<number[]>("app/src/components/Flashcards.tsx:Flashcards:order",() => shuffle(cards.map((_, i) => i)));
  const [pos, setPos] = useGameHistoryState("app/src/components/Flashcards.tsx:Flashcards:pos",0);
  const [autoRead, setAutoRead] = useGameHistoryState("app/src/components/Flashcards.tsx:Flashcards:autoRead",loadAutoRead);
  const firstRead = useGameHistoryRef("app/src/components/Flashcards.tsx:Flashcards:firstRead",true);
  const [flipped, setFlipped] = useGameHistoryState("app/src/components/Flashcards.tsx:Flashcards:flipped",false);
  const cardKey = cards.map((c) => c.id).join(',');
  const clay = boardStyle === 'clay';

  useGameHistoryEffect(() => {
    setOrder(shuffle(cards.map((_, i) => i)));
    setPos(0);
    setFlipped(false);
  }, [cardKey], false, "app/src/components/Flashcards.tsx:effect1");

  const needsBank = showPos || showExample;
  const [bank, setBank] = useGameHistoryState<WordBankEntry[] | null>("app/src/components/Flashcards.tsx:Flashcards:bank",null);
  useGameHistoryEffect(() => {
    if (!needsBank) return;
    let alive = true;
    void loadWordBank().then((b) => alive && setBank(b));
    return () => { alive = false; };
  }, [needsBank], false, "app/src/components/Flashcards.tsx:effect2");

  // 자동 읽기: 카드가 바뀔 때(처음 화면 제외) 앞면 단어·문장을 읽어 준다.
  useGameHistoryEffect(() => {
    if (firstRead.current) { firstRead.current = false; return; }
    if (!autoRead || deck.length) return;
    const text = cards[order[pos]]?.left;
    if (text) speak(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos], false, "app/src/components/Flashcards.tsx:effect3");

  if (cards.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant px-5 py-12 text-center text-on-surface-variant">
        <div className={`fc-stack mx-auto mb-3 pointer-events-none h-[120px] w-[160px] ${clay ? 'fc-clay fc-clay-1' : 'fc-wood'}`}>
          <div className="fc-behind fc-behind-1" aria-hidden />
          <div className="fc-face h-full">
            <div className="fc-inset text-[22px]">Aa</div>
          </div>
        </div>
        <div className="font-body-md text-body-md">{t('gameFlashcards.needCards')}</div>
      </div>
    );
  }

  if (order.length === 0) {
    return null;
  }

  const finished = pos >= order.length;

  function toggleAutoRead() {
    setAutoRead((on) => {
      try { localStorage.setItem(AUTO_READ_KEY, on ? '0' : '1'); } catch { /* 저장 못 해도 동작은 한다 */ }
      return !on;
    });
  }

  function restart() {
    playSfx(GAME_SFX.flashcards.shuffle);
    setOrder(shuffle(cards.map((_, i) => i)));
    setPos(0);
    setFlipped(false);
  }

  function next() {
    playSfx(GAME_SFX.flashcards.next, 0.7);
    setPos((p) => p + 1);
    setFlipped(false);
  }

  function prev() {
    playSfx(GAME_SFX.flashcards.next, 0.7);
    setPos((p) => Math.max(0, p - 1));
    setFlipped(false);
  }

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
            <div className="font-title-md text-title-md text-deep-navy">{t('gameFlashcards.finishedTitle')}</div>
          </div>
        </div>
        <button onClick={restart} className={pill}>
          {t('gameFlashcards.restartButton')}
        </button>
      </div>
    );
  }

  const current = cards[order[pos]];
  const picture = deck[order[pos]];
  if (!current) return null;
  const clayTone = pos % 4;
  let extra: { pos: string | null; example: string | null } | null = null;
  if (needsBank && bank) {
    const key = current.left.trim().toLowerCase();
    const hits = bank.filter((e) => e.word.trim().toLowerCase() === key);
    const hit = hits.find((e) => e.meaning.trim() === current.right.trim()) ?? hits[0];
    if (hit) extra = { pos: showPos ? hit.part_of_speech || null : null, example: showExample ? hit.example_sentence || null : null };
  }

  return (
    <div className="fc-study flex flex-col items-center pt-1.5 pb-2">
      <div className="mb-4 rounded-full bg-secondary px-4 py-1 font-title-md text-[14px] font-bold tabular-nums text-on-secondary">
        {pos + 1} / {order.length}
      </div>
      <div
        className={`fc-stack ${clay ? `fc-clay fc-clay-${clayTone}` : 'fc-wood'}`}
        data-skin-stage="board"
      >
        <div className="fc-behind fc-behind-2" aria-hidden />
        <div className="fc-behind fc-behind-1" aria-hidden />
        <button
          type="button"
          onClick={() => {
            if (picture && !flipped) return;
            playSfx(GAME_SFX.flashcards.flip, 0.22);
            setFlipped((f) => !f);
          }}
          aria-disabled={Boolean(picture && !flipped)}
          data-skin-object="card"
          className={`fc-card ${flipped ? 'is-flipped' : ''}`}
        >
          <span className="fc-face">
            <span className="fc-inset">
              {picture ? <img data-picture-word src={picture.imageUrl} alt={t('gameWordHoops.askWord')} className="h-full w-full object-contain" /> : <GameFitText text={current.left} />}
            </span>
          </span>
          <span className="fc-face is-back">
            <span className="fc-inset">
              {extra && (extra.pos || extra.example) ? (
                <span className="flex h-full w-full flex-col items-center gap-2">
                  <span className="block min-h-0 w-full flex-1">
                    <GameFitText text={current.right} />
                  </span>
                  {extra.pos && (
                    <span className="rounded-full bg-secondary px-3 py-0.5 text-[15px] font-bold text-on-secondary">{extra.pos}</span>
                  )}
                  {extra.example && (
                    <span className="flex max-w-full items-center justify-center gap-2">
                      <span className="text-[17px] font-semibold leading-snug text-on-surface-variant">{extra.example}</span>
                      {/* 카드 전체가 버튼이라 안쪽은 span 으로 만들고, 눌러도 카드가 뒤집히지 않게 막는다 */}
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={t('gameFlashcards.readExample')}
                        title={t('gameFlashcards.readExample')}
                        onClick={(e) => { e.stopPropagation(); speak(extra!.example!); }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); speak(extra!.example!); }
                        }}
                        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/80 text-[18px] shadow-sm hover:bg-white"
                      >
                        🔊
                      </span>
                    </span>
                  )}
                </span>
              ) : (
                <GameFitText text={current.right} />
              )}
            </span>
          </span>
        </button>
      </div>

      <div className="mb-6 font-caption text-caption text-on-surface-variant">
        {t(flipped ? 'gameFlashcards.backHint' : picture ? 'gameWordHoops.askWord' : 'gameFlashcards.frontHint')}
      </div>
      {picture && !flipped && <div className="mb-3 flex flex-wrap justify-center gap-2">{picture.choices.map((choice, i) => <button key={choice} type="button" className={pill} onClick={() => {
        if (i !== picture.correctIndex) { setWrongChoice(picture.id + choice); return; }
        setWrongChoice(''); playSfx(GAME_SFX.flashcards.flip, 0.22); setFlipped(true);
      }} aria-invalid={wrongChoice === picture.id + choice}>{choice}</button>)}</div>}
      {picture && !flipped && wrongChoice.startsWith(picture.id) && <p role="status">{t('picturePractice.retry')}</p>}

      <div className="flex gap-3">
        <button
          type="button"
          disabled={pos === 0}
          onClick={prev}
          className="px-6 py-2.5 rounded-full font-label-md text-label-md bg-[#fff4e0] text-deep-navy hover:bg-[#ffe8c4] disabled:opacity-40 transition-colors shadow-sm"
        >
          {t('gameFlashcards.prevButton')}
        </button>
        <button type="button" onClick={next} className={pill}>
          {t('gameFlashcards.nextButton')}
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          disabled={Boolean(picture && !flipped)}
          onClick={() => speak(current.left)}
          className="px-5 py-2 rounded-full font-label-md text-label-md bg-[#fff4e0] text-deep-navy hover:bg-[#ffe8c4] transition-colors shadow-sm"
        >
          🔊 {t('gameFlashcards.readButton')}
        </button>
        {!picture && <button
          type="button"
          onClick={toggleAutoRead}
          aria-pressed={autoRead}
          className={`px-5 py-2 rounded-full font-label-md text-label-md transition-colors shadow-sm ${autoRead ? 'bg-secondary text-on-secondary' : 'bg-[#fff4e0] text-deep-navy hover:bg-[#ffe8c4]'}`}
        >
          {autoRead ? t('gameFlashcards.autoReadOn') : t('gameFlashcards.autoReadOff')}
        </button>}
      </div>
    </div>
  );
}
