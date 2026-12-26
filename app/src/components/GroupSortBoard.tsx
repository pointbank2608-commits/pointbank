import { useLayoutEffect, useRef, type PointerEvent } from 'react';
import type { GroupSortGroup } from '../lib/types';
import type { FlatItem } from './GroupSort';
import './group-sort-board.css';

interface Props {
  groups: GroupSortGroup[];
  pool: FlatItem[];
  placed: Record<string, FlatItem[]>;
  selectedId: string | null;
  wrongGroupId: string | null;
  wrongCountLabel: string;
  locked: boolean;
  select: (id: string) => void;
  drop: (group: string, item: FlatItem, bucket: HTMLElement) => void;
}

type Drag = {
  tile: HTMLButtonElement;
  pointer: number;
  x: number;
  y: number;
  moved: boolean;
};

// Transform coordinates are local to the scaled classroom canvas.
function offset(tile: HTMLElement, dx: number, dy: number) {
  const scale = tile.getBoundingClientRect().width / tile.offsetWidth || 1;
  return `translate(${dx / scale}px,${dy / scale}px)`;
}

function returnCard(tile: HTMLElement, bounce: boolean) {
  const from = tile.style.transform;
  tile.style.transform = '';
  const frames = bounce
    ? [{ transform: from }, { transform: 'translateY(-6px)', offset: .77 }, { transform: 'none' }]
    : [{ transform: from }, { transform: 'none' }];
  if (from && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    tile.animate(frames, { duration: 245, easing: 'ease-out' });
  }
}

export default function GroupSortBoard({
  groups, pool, placed, selectedId, wrongGroupId, wrongCountLabel, locked, select, drop,
}: Props) {
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const ignoreClick = useRef(false);
  const landing = useRef<{ id: string; from: DOMRect } | null>(null);
  const order = useRef(pool);
  const remaining = new Set(pool.map(item => item.id));
  const full = groups.reduce((sum, g) => sum + g.items.length, 0) === pool.length;
  const slots = full ? pool : order.current;

  useLayoutEffect(() => {
    if (full) order.current = pool;
    const pending = landing.current;
    if (!pending) return;
    landing.current = null;
    const tile = board.current?.querySelector<HTMLElement>(`[data-sorted="${CSS.escape(pending.id)}"]`);
    if (!tile) return;
    const well = tile.parentElement!;
    well.scrollTop = well.scrollHeight;
    const to = tile.getBoundingClientRect();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // A travelling copy can cross the well's scroll boundary without being clipped.
    const ghost = tile.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('data-sorted');
    ghost.classList.remove('sorted');
    ghost.classList.add('sorting-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    board.current!.append(ghost);
    const origin = ghost.getBoundingClientRect();
    tile.style.visibility = 'hidden';
    const motion = ghost.animate([
      { transform: offset(ghost, pending.from.x - origin.x, pending.from.y - origin.y) },
      { transform: offset(ghost, to.x - origin.x, to.y - origin.y) },
    ], { duration: 150, easing: 'ease-out', fill: 'both' });
    const finish = () => { ghost.remove(); tile.style.visibility = ''; };
    motion.onfinish = finish;
    return () => { motion.cancel(); finish(); };
  }, [pool, full]);

  function begin(e: PointerEvent<HTMLButtonElement>) {
    if (locked || !e.isPrimary || e.button !== 0 || drag.current) return;
    ignoreClick.current = false;
    const tile = e.currentTarget;
    tile.getAnimations().forEach(animation => animation.cancel());
    tile.setPointerCapture(e.pointerId);
    drag.current = { tile, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  }

  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    d.tile.classList.add('dragging');
    d.tile.style.transform = offset(d.tile, dx, dy);
  }

  function release(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    ignoreClick.current = true;
    const from = d.tile.getBoundingClientRect();
    const bucket = e.type === 'pointerup' && !locked
      ? document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-bin]') : null;
    d.tile.classList.remove('dragging');
    const item = pool.find(it => it.id === d.tile.dataset.word);
    if (!bucket || !board.current?.contains(bucket) || !item) {
      returnCard(d.tile, false);
      return;
    }
    const group = bucket.dataset.bin!;
    if (item.groupId === group) {
      d.tile.style.transform = '';
      landing.current = { id: item.id, from };
    } else returnCard(d.tile, true);
    drop(group, item, bucket);
  }

  return (
    <div ref={board} className="sort-board" data-game-contained>
      <div className="sort-count">{wrongCountLabel}</div>
      <div className="sort-bins" data-skin-stage="board">
        {groups.map(group => (
          <div key={group.id} data-bin={group.id} data-skin-object="bucket"
            className={wrongGroupId === group.id ? 'reject' : ''}
            role="button" tabIndex={0} aria-label={group.name}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); }
            }}
            onClick={e => {
              const item = pool.find(it => it.id === selectedId);
              if (item && !locked) drop(group.id, item, e.currentTarget);
            }}>
            <strong>{group.name}</strong>
            <div className="sort-well">
              {placed[group.id]?.map(item => (
                <span key={item.id} className="sort-card sorted" data-sorted={item.id}>{item.text}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="sort-pool" data-skin-stage="tile-pool">
        {slots.map(item => remaining.has(item.id) ? (
          <button type="button" key={item.id} className="sort-card" data-word={item.id}
            data-skin-object="chip" aria-pressed={selectedId === item.id}
            onPointerDown={begin} onPointerMove={move}
            onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
            onClick={e => { if (!ignoreClick.current || e.detail === 0) select(item.id); }}>
            {item.text}
          </button>
        ) : <span key={item.id} aria-hidden />)}
      </div>
    </div>
  );
}
