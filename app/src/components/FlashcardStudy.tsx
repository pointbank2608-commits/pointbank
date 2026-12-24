import type { ReactNode } from 'react';
import { useSyncedSubState } from '../lib/presentSync';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { speak } from '../lib/speech';

export interface StudyCard {
  id: string;
  /** 발음 재생·aria-label 등에 쓰는 순수 텍스트 단어. */
  word: string;
  /** 카드 앞면에 보여줄 내용. 생략하면 word를 그대로 보여준다 — 파닉스처럼 소리 규칙 강조
   * 표시가 필요할 때만 하이라이트된 마크업을 넘긴다. */
  front?: ReactNode;
  back: string;
  /** 뒷면에 뜻과 같이 보여줄 예문(있는 데이터만). */
  example?: string | null;
  image_url: string | null;
}

function shuffleIndices(n: number): number[] {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 전자칠판에 띄워놓고 한 장씩 넘기며 단어를 외우는 카드 뷰. 사전/파닉스/단어장 등 어디서든
 * word+meaning(+image) 목록만 StudyCard[] 로 넘기면 재사용할 수 있다. 학생 개인 진도·간격
 * 반복 저장은 하지 않는다 — 수업 중 다 같이 넘겨보는 용도(선생님 도구 원칙, CLAUDE.md).
 */
export default function FlashcardStudy({
  title,
  cards,
  onClose,
  inline = false,
  keyboard = true,
  startShuffled = false,
}: {
  title: string;
  cards: StudyCard[];
  /** 없으면 닫기 버튼을 숨긴다(커리큘럼 슬라이드처럼 화면 자체가 이 카드일 때). */
  onClose?: () => void;
  /** true 면 전체 화면 덮개 대신 부모 칸(position:relative)을 꽉 채운다 — 커리큘럼 "카드로 외우기" 슬라이드. */
  inline?: boolean;
  keyboard?: boolean;
  /** 섞은 순서로 시작 */
  startShuffled?: boolean;
}) {
  const { t } = useTranslation();
  const [order, setOrder] = useState(() => (startShuffled ? shuffleIndices(cards.length) : cards.map((_, i) => i)));
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    setOrder(startShuffled ? shuffleIndices(cards.length) : Array.from({ length: cards.length }, (_, i) => i));
    setPos(0);
    setFlipped(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);

  function go(delta: number) {
    setPos((p) => Math.max(0, Math.min(cards.length - 1, p + delta)));
    setFlipped(false);
  }

  function shuffle() {
    setOrder(shuffleIndices(cards.length));
    setPos(0);
    setFlipped(false);
  }

  const posRef = useRef(pos);
  posRef.current = pos;
  // 학생 따라보기: 섞은 순서·지금 카드·뒤집힘을 학생 화면에 그대로
  const follower = useSyncedSubState({ order, pos, flipped }, (s) => {
    if (Array.isArray(s.order) && s.order.length === cards.length) setOrder(s.order as number[]);
    setPos(Number(s.pos) || 0);
    setFlipped(!!s.flipped);
  });
  const followerRef = useRef(follower);
  followerRef.current = follower;

  // → ← · PageDown/PageUp(발표 클리커)로 카드를 넘긴다. 커리큘럼 발표 중이면 첫·마지막 카드에서는
  // 키를 흘려보내 진행바가 이전·다음 슬라이드로 넘긴다(capture 단계에서 처리한 키만 전파를 막음).
  useEffect(() => {
    if (!keyboard) return;
    function onKey(e: KeyboardEvent) {
      if (followerRef.current) return;
      const forward = e.key === 'ArrowRight' || e.key === 'PageDown';
      const back = e.key === 'ArrowLeft' || e.key === 'PageUp';
      if (e.key === 'Escape') onClose?.();
      else if (forward && posRef.current < cards.length - 1) {
        e.preventDefault();
        e.stopPropagation();
        go(1);
      } else if (back && posRef.current > 0) {
        e.preventDefault();
        e.stopPropagation();
        go(-1);
      } else if (e.key === ' ' || e.key === 'Enter') {
        // 카드 뒤집기 — 발표 진행바가 이 키로 다음 슬라이드를 넘기지 않게 전파를 막는다.
        e.preventDefault();
        e.stopPropagation();
        setFlipped((f) => !f);
      }
    }
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, cards.length, keyboard]);

  if (cards.length === 0) return null;
  const current = cards[order[pos]];
  if (!current) return null;

  return (
    <div className={`${inline ? 'absolute inset-0' : 'fixed inset-0 z-50'} flex flex-col bg-inverse-surface p-4 sm:p-6`}>
      <div className="flex items-center justify-between text-inverse-on-surface">
        <div data-build="title" className="font-label-md text-label-md tabular-nums">
          {title} · {pos + 1}/{cards.length}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={shuffle}
            title={t('flashcardStudy.shuffle')}
            aria-label={t('flashcardStudy.shuffle')}
            className="flex h-10 w-10 items-center justify-center rounded-full text-inverse-on-surface hover:bg-inverse-on-surface/10"
          >
            <span className="material-symbols-outlined text-[22px]">shuffle</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title={t('common.cancel')}
              aria-label={t('common.cancel')}
              className="flex h-10 w-10 items-center justify-center rounded-full text-inverse-on-surface hover:bg-inverse-on-surface/10"
            >
              <span className="material-symbols-outlined text-[24px]">close</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center py-4" style={{ perspective: '1800px' }}>
        {/* 카드 안에 발음 버튼(별도 <button>)이 있어 카드 자체는 <button>이 아닌
         * role="button" div 로 만든다 — <button> 안에 <button>은 유효한 HTML이 아니다.
         * 앞면·뒷면을 항상 둘 다 DOM에 두고 rotateY 로 뒤집는다(3D 카드 플립) — flipped에 따라
         * 하나만 렌더링하던 방식으로는 이 회전 애니메이션을 표현할 수 없다. */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setFlipped((f) => !f)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setFlipped((f) => !f);
            }
          }}
          className="relative h-full max-h-[720px] w-full max-w-[1100px] cursor-pointer text-center"
        >
          <div
            className="relative h-full w-full transition-transform duration-500 ease-in-out motion-reduce:transition-none [transform-style:preserve-3d]"
            style={{ transform: flipped ? 'rotateY(180deg)' : undefined }}
          >
            <div data-build="card" className="absolute inset-0 flex flex-col items-center justify-center gap-8 rounded-3xl bg-surface-container-lowest px-8 py-10 shadow-xl [backface-visibility:hidden]">
              {current.image_url && (
                <img src={current.image_url} alt="" className="max-h-[48%] max-w-full rounded-2xl object-contain" />
              )}
              <div data-build="word" className="flex items-center gap-4">
                {current.front ? (
                  current.front
                ) : (
                  <span className="font-title-md text-[clamp(48px,9vw,112px)] font-bold text-deep-navy">{current.word}</span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    speak(current.word);
                  }}
                  aria-label={t('dictionary.playWord', { word: current.word })}
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                >
                  <span className="material-symbols-outlined text-[44px]">volume_up</span>
                </button>
              </div>
              <span className="font-caption text-caption text-on-surface-variant">{t('flashcardStudy.tapToFlip')}</span>
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 rounded-3xl bg-surface-container-lowest px-8 py-10 shadow-xl [backface-visibility:hidden] [transform:rotateY(180deg)]">
              <span className="font-body-md text-[clamp(40px,8vw,88px)] font-semibold text-on-surface">{current.back}</span>
              {current.example && (
                <div className="flex items-center gap-2">
                  <span className="font-body-md text-[clamp(20px,3.5vw,32px)] text-on-surface-variant">{current.example}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speak(current.example as string);
                    }}
                    aria-label={t('dictionary.playExample')}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                  >
                    <span className="material-symbols-outlined text-[28px]">volume_up</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={pos === 0}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container-lowest text-on-surface disabled:opacity-30"
          aria-label={t('flashcardStudy.prev')}
        >
          <span className="material-symbols-outlined">chevron_left</span>
        </button>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="rounded-full bg-primary px-8 py-3 font-label-md text-label-md text-on-primary hover:bg-primary-container"
        >
          {t('flashcardStudy.flip')}
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={pos === cards.length - 1}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container-lowest text-on-surface disabled:opacity-30"
          aria-label={t('flashcardStudy.next')}
        >
          <span className="material-symbols-outlined">chevron_right</span>
        </button>
      </div>
    </div>
  );
}
