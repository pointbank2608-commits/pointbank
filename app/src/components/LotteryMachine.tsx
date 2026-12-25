import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { GameItem } from '../lib/types';
import GameFitText from './GameFitText';
import LotteryBall from './LotteryBall';
import './lottery-draw.css';

function DrawBall({color,label}: {color:string; label:string}) {
  return <>
    <LotteryBall color={color}/>
    <span className="draw-label"><GameFitText text={label} singleLine/></span>
  </>;
}

interface Props {
  pool: GameItem[];
  drawnList: GameItem[];
  active: boolean;
  flying: boolean;
}

const colors = ['#3875ff','#16bce8','#ffbd13','#fe629c','#ff545a','#ff8b16','#ab69ff','#84d636'];
export const LOTTERY_FLY_MS = 1360;

// Coordinates in hundredths of the artwork width, relative to the globe centre.
function position(index: number, count: number) {
  if (count <= 9) {
    const ring = count > 6 ? count - 1 : count;
    const angle = Math.PI * 2 * index / ring - Math.PI / 2;
    const radius = index === ring ? 0 : 10;
    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle), size: Math.min(9.8, 19.5 * Math.sin(Math.PI / ring)) };
  }
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const size = 23 / columns;
  const row = Math.floor(index / columns);
  return { x: (index % columns - (Math.min(columns, count - row * columns) - 1) / 2) * size,
    y: (row - (rows - 1) / 2) * size, size };
}

export default function LotteryMachine({ pool, drawnList, active, flying }: Props) {
  const scene = useRef<HTMLDivElement>(null);
  const slots = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLSpanElement>(null);
  const count = drawnList.length;
  const columns = Math.min(pool.length, Math.max(8, Math.min(12, Math.ceil(pool.length / 2))));
  const slotSize = 95 / Math.max(8, columns) - .95;
  const moving = flying && count > 0;
  const settled = count - Number(moving);
  const drawn = new Map(drawnList.map((item, i) => [item.id, i]));
  const palette = new Map(pool.map((item,i) => [item.id, colors[i % colors.length]]));
  const color = (item: GameItem) => palette.get(item.id) ?? colors[0];

  useLayoutEffect(() => {
    const root = scene.current, tray = slots.current;
    if (!root || !tray) return;
    const slot = tray.children[Math.max(count - 1, 0)] as HTMLElement;
    if (!slot) return;
    if (slot.offsetTop < tray.scrollTop) tray.scrollTop = slot.offsetTop;
    if (slot.offsetTop + slot.offsetHeight > tray.scrollTop + tray.clientHeight)
      tray.scrollTop = slot.offsetTop + slot.offsetHeight - tray.clientHeight;
    const start = origin.current?.getBoundingClientRect();
    if (!moving || !start) return;
    const frame = root.getBoundingClientRect();
    const unit = (px: number) => (px * 100 / frame.width) + 'cqw';
    // Capture the actual moving ball before it enters the chute, including viewport scaling.
    root.style.setProperty('--start-x',unit(start.left + start.width / 2 - frame.left));
    root.style.setProperty('--start-y',unit(start.top + start.height / 2 - frame.top));
    root.style.setProperty('--start-size',unit(start.width));
    const target = slot.querySelector('span')!.getBoundingClientRect();
    root.style.setProperty('--end-x',unit(target.left + target.width / 2 - frame.left));
    root.style.setProperty('--end-y',unit(target.top + target.height / 2 - frame.top));
  }, [count, moving]);

  return <div ref={scene} data-lottery-machine data-game-contained className="draw-machine"
    style={{'--roll-time': LOTTERY_FLY_MS + 'ms', '--slot-size': slotSize + 'cqw'} as CSSProperties}>
    <img data-lottery-cabinet className="draw-drum" alt="" src="/skins/lottery-drum.webp" draggable={false} />
    <div data-lottery-pool className={active || moving ? 'draw-pool mixing' : 'draw-pool'}>
      {pool.map((item,i) => {
        // Keep the counter-rotating holder in sync if a draw is undone.
        const empty = (drawn.get(item.id) ?? Infinity) < settled;
        const leaving = moving && drawn.get(item.id) === settled;
        const {x,y,size} = position(i,pool.length);
        return <span key={item.id} className={empty ? 'draw-empty' : 'draw-candidate'} style={{
          left:x+'cqw', top:y+'cqw', width:size+'cqw', visibility:leaving || empty?'hidden':undefined,
        }}>
          <span ref={leaving ? origin : undefined} className="draw-core">
            {!empty && <DrawBall color={color(item)} label={item.label}/>}
          </span>
        </span>;
      })}
    </div>
    {moving && <span key={count} className="draw-rolling">
      <DrawBall color={color(drawnList[settled])} label={drawnList[settled].label}/>
    </span>}
    <div ref={slots} className="draw-slots" style={{gridTemplateColumns:'repeat('+columns+', var(--slot-size))'}}>
      {pool.map((_,i) => {
        const item = i < settled ? drawnList[i] : undefined;
        return <div key={i} className="draw-slot" data-lottery-result={item?.label}>
          <b>{i+1}</b>
          <span>{item && <DrawBall color={color(item)} label={item.label}/>}</span>
        </div>;
      })}
    </div>
  </div>;
}
