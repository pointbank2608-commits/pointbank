import type { CSSProperties } from 'react';

export const U = (n: number) => `calc(var(--u) * ${n})`;

const STYLE = `
@keyframes wh-hit {
  0% { transform:translate(0,0) scale(1); animation-timing-function:cubic-bezier(.25,.75,.45,1); }
  38% { transform:translate(calc(var(--dx) * .62),-44u) scale(.6); animation-timing-function:cubic-bezier(.45,0,.75,.55); }
  56% { transform:translate(var(--dx),-29.5u) scale(.4); animation-timing-function:linear; }
  70% { transform:translate(var(--dx),-20u) scale(.38); animation-timing-function:cubic-bezier(.5,0,.9,.6); }
  84% { transform:translate(var(--dx),-3u) scale(.62); animation-timing-function:ease-out; }
  91% { transform:translate(var(--dx),-9u) scale(.56); opacity:1; animation-timing-function:ease-in; }
  100% { transform:translate(var(--dx),-3u) scale(.6); opacity:0; }
}
@keyframes wh-miss {
  0% { transform:translate(0,0) scale(1); animation-timing-function:cubic-bezier(.25,.75,.45,1); opacity:1; }
  34% { transform:translate(calc(var(--dx) * .9),-30u) scale(.5); animation-timing-function:cubic-bezier(.2,.6,.4,1); }
  46% { transform:translate(calc(var(--dx) * .9 + var(--side) * 9u),-40u) scale(.5); animation-timing-function:cubic-bezier(.5,0,.9,.6); }
  70% { transform:translate(calc(var(--dx) * .9 + var(--side) * 20u),-8u) scale(.8); animation-timing-function:ease-out; }
  78% { transform:translate(calc(var(--dx) * .9 + var(--side) * 24u),-14u) scale(.78); animation-timing-function:ease-in; }
  86% { transform:translate(calc(var(--dx) * .9 + var(--side) * 26u),-6u) scale(.8); opacity:1; }
  100% { transform:translate(0,0) scale(1); opacity:.28; }
}
@keyframes wh-spin { from{transform:rotate(0)} to{transform:rotate(calc(var(--side) * 700deg))} }
@keyframes wh-swish { 0%,100%{transform:scaleY(1)} 30%{transform:scaleY(1.3)} 60%{transform:scaleY(.9)} 80%{transform:scaleY(1.05)} }
@keyframes wh-rim { 0%,100%{transform:rotate(0)} 22%{transform:rotate(-3deg)} 50%{transform:rotate(2.4deg)} 75%{transform:rotate(-1deg)} }
@keyframes wh-pop { 0%{transform:translateX(-50%) scale(.4);opacity:0} 55%{transform:translateX(-50%) scale(1.1);opacity:1} 100%{transform:translateX(-50%) scale(1);opacity:1} }
@keyframes wh-confetti { 0%{transform:translateY(-10%) rotate(0);opacity:1} 100%{transform:translateY(120%) rotate(540deg);opacity:.9} }
@media (prefers-reduced-motion: reduce) { .wh-anim { animation-duration:.01s !important; animation-iteration-count:1 !important; } }
`;

/** u 단위(코트 폭 1/100)를 키프레임 문자열 안에서도 쓰기 위해 치환한다 */
export const css = STYLE.replace(/(-?\d+(?:\.\d+)?)u\b/g, (_m, n) => `calc(var(--u) * ${n})`);

function ballFont(text: string): number {
  const len = [...text].length;
  if (len <= 4) return 6.4;
  if (len <= 7) return 5;
  if (len <= 11) return 3.9;
  return 3.1;
}

export function Ball({
  label,
  accessibleLabel = label,
  index,
  count,
  removed,
  anim,
  disabled,
  onPick,
  gradId,
}: {
  label: string;
  accessibleLabel?: string;
  index: number;
  count: number;
  removed: boolean;
  anim: 'hit' | 'miss' | null;
  disabled: boolean;
  onPick: () => void;
  gradId: string;
}) {
  const centers = count === 2 ? [33, 67] : [20, 50, 80];
  const size = 27;
  // 림 한가운데(코트 폭 50)까지 가로로 가야 하는 거리, 빗나갈 때 튕겨 나가는 쪽
  const dx = 50 - centers[index];
  const side = count === 2 ? (index === 0 ? -1 : 1) : index === 0 ? -1 : 1;
  const style: CSSProperties = {
    ['--dx' as string]: U(dx),
    ['--side' as string]: side,
    position: 'absolute',
    left: U(centers[index] - size / 2),
    top: U(78),
    width: U(size),
    height: U(size),
    opacity: removed && !anim ? 0.28 : 1,
    filter: removed && !anim ? 'grayscale(.7)' : undefined,
    transition: 'opacity .3s',
    animation: anim === 'hit' ? 'wh-hit 1.5s linear forwards' : anim === 'miss' ? 'wh-miss 1.5s linear forwards' : undefined,
    zIndex: 4,
  };
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled || removed}
      aria-label={accessibleLabel}
      className={`wh-anim group ${anim ? '' : 'transition-transform hover:scale-105 active:scale-95'} disabled:cursor-default`}
      style={style}
    >
      <svg
        viewBox="0 0 100 100"
        className="wh-anim absolute inset-0 h-full w-full drop-shadow-[0_6px_6px_rgba(0,0,0,0.3)]"
        style={{ animation: anim ? 'wh-spin 1.2s ease-out forwards' : undefined }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={gradId} cx="38%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#ffb24d" />
            <stop offset="60%" stopColor="#ee7f1f" />
            <stop offset="100%" stopColor="#bb4f0e" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="48" fill={`url(#${gradId})`} stroke="#7a3510" strokeWidth="2.5" />
        <path d="M50 2 V98 M2 50 H98 M17 14 C40 34 40 66 17 86 M83 14 C60 34 60 66 83 86" fill="none" stroke="#7a3510" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
      <span
        className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[10px] bg-white/95 px-[6%] text-center font-extrabold leading-tight text-deep-navy shadow"
        style={{ width: '78%', minHeight: '40%', fontSize: U(ballFont(label)), wordBreak: 'keep-all' }}
      >
        {label}
      </span>
    </button>
  );
}

const HOOP_BOX = (): CSSProperties => ({ left: U(20), top: U(36), width: U(60), height: U(37) });

/** 골대 뒤쪽(백보드·기둥·림 뒤쪽 반) — 공보다 아래에 그린다 */
export function HoopBack() {
  return (
    <svg viewBox="0 0 100 62" className="absolute z-[3]" style={HOOP_BOX()} aria-hidden="true">
      <rect x="22" y="2" width="56" height="34" rx="3" fill="#fff" stroke="#8a97a8" strokeWidth="2" />
      <rect x="39" y="14" width="22" height="16" fill="none" stroke="#e0533d" strokeWidth="2.4" />
      <rect x="47" y="36" width="6" height="8" fill="#9aa5b4" />
      <path d="M33 43 A17 4.2 0 0 1 67 43" fill="none" stroke="#b83a1c" strokeWidth="3.2" />
    </svg>
  );
}

/** 골대 앞쪽(림 앞쪽 반·그물) — 공보다 위에 그려서 공이 림을 "통과"해 그물로 떨어지는 것처럼 보이게 한다 */
export function HoopFront({ hit, k }: { hit: 'good' | 'miss' | null; k: number }) {
  return (
    <svg viewBox="0 0 100 62" className="pointer-events-none absolute z-[5]" style={HOOP_BOX()} aria-hidden="true">
      <g
        key={k}
        className="wh-anim"
        style={{
          transformOrigin: '50px 43px',
          animation: hit === 'good' ? 'wh-swish .8s ease-out .62s both' : hit === 'miss' ? 'wh-rim .55s ease-out .4s both' : undefined,
        }}
      >
        <path d="M33 44 L39 62 M41 44 L44 62 M50 44 L50 62 M59 44 L56 62 M67 44 L61 62 M33 49 H67 M36 55 H64" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity=".95" />
        <path d="M33 43 A17 4.2 0 0 0 67 43" fill="none" stroke="#e8542c" strokeWidth="3.6" />
      </g>
    </svg>
  );
}
