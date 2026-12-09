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

export default function ScheduledYoutubeWatch({ items, index, doneItems, watchApi, openItem, onDone, onHome }: {
  items: HwItem[]; index: number; doneItems: Set<string>; watchApi?: RunnerApi['watch'];
  openItem: (index: number) => void; onDone: () => Promise<void>; onHome?: () => void;
}) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const item = items[index];
  const [row, setRow] = useState<WatchItemState>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const continuePlaylist = useRef(false);
  const latest = useRef({ items, doneItems, openItem, onDone, watchApi });
  latest.current = { items, doneItems, openItem, onDone, watchApi };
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
      if (capped || continuePlaylist.current) {
        continuePlaylist.current = false;
        for (let offset = 1; offset < items.length; offset++) {
          const next = (index + offset) % items.length;
          const candidate = items[next];
          if (doneItems.has(candidate.id)) continue;
          if (!capped && candidate.config.block?.groupKey !== item.config.block?.groupKey) continue;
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

  useEffect(() => {
    if (!limited) return;
    const midnight = (Math.floor((Date.now() + 9 * 3600000) / 86400000) + 1) * 86400000 - 9 * 3600000;
    const timer = window.setTimeout(refresh, midnight - Date.now() + 100);
    window.addEventListener('focus', refresh);
    return () => { window.clearTimeout(timer); window.removeEventListener('focus', refresh); };
  }, [limited]);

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
    </> : row ? <>
      <h2 className="text-2xl font-bold">{en ? 'You reached today’s viewing goal!' : '오늘 볼 분량을 다 봤어요!'}</h2>
      <p>{en ? `Watched ${row.days.length} of ${row.target} times. Come back tomorrow.` : `총 ${row.target}회 중 ${row.days.length}회 봤어요. 내일 이어서 봐요.`}</p>
      {row.stampTotal !== undefined && <p>{en ? 'Viewing stamps' : '시청 스탬프'} · {row.stampTotal}</p>}
      {onHome && <button type="button" onClick={onHome}>{en ? 'Home' : '홈으로'}</button>}
    </> : <p>{en ? 'Checking viewing progress…' : '시청 기록을 확인하고 있어요…'}</p>}
  </section></KidsFrame>;
}
