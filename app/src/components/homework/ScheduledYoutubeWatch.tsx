import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HwItem } from '../../lib/homework/types';
import type { WatchItemState } from '../../lib/homework/studentApi';
import { KidsFrame, KidsWatch } from './KidsHomework';
import type { RunnerApi } from './runnerTypes';

const koreaDay = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
function todayCount(row: WatchItemState) {
  const day = row.today ?? koreaDay();
  return row.days.filter(date => date === day).length;
}

export default function ScheduledYoutubeWatch({ items, index, doneItems, watchApi, openItem, onDone, onCapped }: {
  items: HwItem[]; index: number; doneItems: Set<string>; watchApi?: RunnerApi['watch'];
  openItem: (index: number) => void; onDone: () => Promise<void>; onCapped: () => void;
}) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const item = items[index];
  const [row, setRow] = useState<WatchItemState>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const continuePlaylist = useRef(false);
  const latest = useRef({ items, doneItems, openItem, onDone, onCapped, watchApi });
  latest.current = { items, doneItems, openItem, onDone, onCapped, watchApi };
  const refresh = () => { setRow(undefined); setError(false); setRevision(n => n + 1); };
  const limited = row && todayCount(row) >= item.config.watchDailyMax!;

  useEffect(() => {
    let active = true;
    async function load() {
      const rows = await latest.current.watchApi?.state();
      if (!active) return;
      const mine = rows?.find(r => r.item_id === item.id);
      if (!mine) throw Error('Missing watch history');
      if (mine.days.length >= mine.target) {
        // The last view may have been saved just before the player was closed.
        await latest.current.onDone();
        return;
      }
      const capped = todayCount(mine) >= item.config.watchDailyMax!;
      const { items, doneItems, openItem } = latest.current;
      // After a partial view, continue the playlist in order. If today's
      // allowance is exhausted, other unfinished activities remain available.
      if (capped) {
        // A day cap is a local navigation boundary, not lifetime item completion.
        latest.current.onCapped();
        return;
      }
      if (continuePlaylist.current) {
        continuePlaylist.current = false;
        for (let offset = 1; offset < items.length; offset++) {
          const next = (index + offset) % items.length;
          const candidate = items[next];
          if (doneItems.has(candidate.id)) continue;
          if (candidate.config.block?.groupKey !== item.config.block?.groupKey) continue;
          const history = rows?.find(r => r.item_id === candidate.id);
          if (candidate.config.watchDailyMax && history && history.days.length < history.target &&
              todayCount(history) >= candidate.config.watchDailyMax) continue;
          openItem(next);
          return;
        }
      }
      setRow(mine);
    }
    void load().catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [item, index, revision]);


  if (!error && row && !limited) return <div className="flex flex-1 flex-col">
    <p className="p-2 text-center font-bold" role="status">{en ? 'Views today' : '이 영상 오늘 시청'} · {todayCount(row)} / {item.config.watchDailyMax}{en ? '' : '회'}</p>
    <KidsWatch item={item} index={index} total={items.length} watchApi={watchApi} initialDays={row.days} initialStamps={row.stampTotal}
      onRefresh={credited=>{
        continuePlaylist.current = credited;
        if (credited) refresh();
        else setRevision(n => n + 1);
      }} onDone={onDone}/>
  </div>;
  return <KidsFrame><section className="m-auto grid gap-4 p-6 text-center" aria-live="polite">
    <strong>{item.title}</strong>
    {error ? <>
      <p>{en ? 'Could not load or save your viewing progress.' : '시청 기록을 확인하거나 저장하지 못했어요.'}</p>
      <button type="button" onClick={refresh}>{en ? 'Try again' : '다시 시도'}</button>
    </> : <p>{en ? 'Checking viewing progress…' : '시청 기록을 확인하고 있어요…'}</p>}
  </section></KidsFrame>;
}
