import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminQuery } from '../../lib/adminOps';
import { publicPostUrl, type SocialChannel } from '../../lib/postLinks';
import { supabase } from '../../lib/supabase';
import { DataState } from './AdminUi';
import PostLinkManager from './PostTraffic';
import PostPublication from './PostPublication';
import { socialVisitRates } from '../../../../supabase/functions/_shared/socialVisitRates';

type Counts = { visitors: number; signups: number; games: number };
type Metric = keyof Counts;
type Post = Counts & { channel: SocialChannel; post_key: string | null; title: string | null; published_at: string | null; profile_visitors: number };
type ViewStats = {target?:string; verified?:boolean; last_success_at?:string|null; issue?:string|null; legacy_views?:number|null; views:number|null; days:number; first_day:string|null; last_day:string|null; zone:string;
  paired_views:number|null; paired_visitors:number; paired_days:number; status:'ok'|'error'|'not_connected'|null};
type Report = { sources: Record<string, Counts>; posts: Post[]; social_views:Record<string,ViewStats> };
type Row = Counts & { id: string; name: ReactNode };
const channels: SocialChannel[] = ['instagram', 'youtube', 'tiktok'];
const channelColors = { instagram: '#a03876', youtube: '#b84034', tiktok: '#147b80' };
const emptyCounts: Counts = { visitors: 0, signups: 0, games: 0 };
const postColumns = ['title', 'visitors', 'share', 'signups', 'games'] as const;
type PostSort = { key: typeof postColumns[number]; direction: 'ascending' | 'descending' };
const section = 'space-y-3 rounded-2xl border border-outline-variant bg-white p-5 shadow-card';

function percent(n: number, total: number) {
  return total ? (100 * n / total).toLocaleString(undefined, { maximumFractionDigits: 1 }) + '%' : '—';
}

function TrafficTable({ rows, total, headers, caption, sorting, social }: {
  rows: Row[]; total: number; headers: string[]; caption: string;
  sorting?: { value: PostSort; change: (next: PostSort) => void; en: boolean };
  social?: { stats:Report['social_views']; en:boolean };
}) {
  const labels = social ? [...headers.slice(0,2), social.en?'SNS views':'SNS 조회수',
    social.en?'Overall visit rate':'전체 방문률', social.en?'Matched visit rate':'동일 기간 방문률', ...headers.slice(2)] : headers;
  return <div className="overflow-x-auto"><table className="w-full text-right text-sm tabular-nums">
    <caption className="sr-only">{caption}</caption>
    <thead><tr>{labels.map((h, i) => {
      const key = postColumns[i];
      const active = sorting && sorting.value.key === key ? sorting.value.direction : undefined;
      return <th key={h} scope="col" aria-sort={active} className={'whitespace-nowrap p-2 ' + (i === 0 ? 'text-left' : '')}>
        {h}{sorting && <span className="ml-1 inline-flex align-middle">
          {(['ascending','descending'] as const).map(direction => {
            const label = h + ' ' + (sorting.en ? direction : direction === 'ascending' ? '오름차순' : '내림차순');
            return <button key={direction} type="button" onClick={()=>sorting.change({ key, direction })}
              aria-label={label} title={label} aria-pressed={active===direction}
              className={'h-7 w-6 rounded hover:bg-primary-fixed focus-visible:outline-primary ' +
                (active===direction ? 'bg-primary-fixed font-bold text-primary' : 'text-on-surface-variant')}>
              {direction==='ascending' ? '↑' : '↓'}
            </button>;
          })}
        </span>}
      </th>;
    })}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.id} className="border-t">
      <th scope="row" className="p-2 text-left font-medium">{r.name}</th>
      <td className="p-2">{r.visitors.toLocaleString()}</td>
      {social && <SocialViewCells stats={social.stats[r.id]} visitors={r.visitors} en={social.en}/>}
      <td className="p-2">{percent(r.visitors, total)}</td>
      {[r.signups, r.games].map((n, i) => <td className="whitespace-nowrap p-2" key={i}>
        {n.toLocaleString()} <span className="text-xs text-on-surface-variant">({percent(n, r.visitors)})</span>
      </td>)}
    </tr>)}</tbody>
  </table></div>;
}

function SocialViewCells({stats:s,visitors,en}:{stats:ViewStats;visitors:number;en:boolean}) {
  const tr=(ko:string,eng:string)=>en?eng:ko;
  const state=s.status==='error'?tr('동기화 오류','Sync failed'):s.status==='not_connected'?tr('계정 연결 필요','Account connection required'):null;
  const {overall,matched,excluded}=socialVisitRates(visitors,s);
  const count=(n:number)=>n.toLocaleString(en?'en-US':'ko-KR');
  return <>
    <td className="p-2">
      <strong>{s.views===null?'—':s.views.toLocaleString()}</strong>
      {s.days>0 && <small className="block whitespace-nowrap text-on-surface-variant">{s.first_day} ~ {s.last_day}<br/>
        {s.days}{tr('일 집계',' reported days')} · {s.zone==='UTC'?'UTC':tr('미국 태평양시간','Pacific time')}</small>}
      {(state || s.views===null) && <small className="block text-on-surface-variant">{state ?? tr('확정 자료 대기','Awaiting reported days')}</small>}
    </td>
    <td className="whitespace-nowrap p-2">
      <strong className="text-lg text-primary">{overall}</strong>
      {s.views!==null && <small className="block text-on-surface-variant">
        {s.views===0 ? tr('조회수 0회','0 views') : count(visitors)+' / '+count(s.views)}</small>}
    </td>
    <td className="whitespace-nowrap p-2">
      <span className="font-semibold">{matched}</span>
      {s.paired_days>0 && s.paired_views!==null && <small className="block text-on-surface-variant">
        {s.paired_views===0
          ? tr('방문 '+count(s.paired_visitors)+'명 · 조회수 0회',count(s.paired_visitors)+' visitors · 0 views')
          : count(s.paired_visitors)+' / '+count(s.paired_views)}</small>}
      {(s.days>0 || visitors>0) && <small className="block text-on-surface-variant">
        {s.paired_days>0 ? s.paired_days+tr('일','d') : tr('비교 가능일 없음','No matched days')}
        {' · '}{count(excluded)}{tr('명 제외',' excluded')}</small>}
    </td>
  </>;
}

function InstagramStatus({stats:s,en}:{stats:ViewStats;en:boolean}) {
  const tr=(ko:string,eng:string)=>en?eng:ko;
  if(!s.target) return null;
  const issues:Record<string,string>={
    setup:tr('새 계정의 ID와 인사이트 읽기 토큰을 서버에 등록해 주세요.','Set the new account ID and Insights token on the server.'),
    wrong_account:tr('계정이 달라 수집을 중지했습니다. ID와 사용자 이름을 확인해 주세요.','Account mismatch. Verify the ID and username.'),
    auth:tr('인증 중단 · 새 토큰과 인사이트 권한을 확인해 주세요.','Paused. Check the new token and Insights permissions.'),
    rate_limit:tr('요청 한도 초과 · 최소 24시간 중단','Rate limited. Pause for at least 24 hours.'),
    blocked:tr('Meta 제한 · 최소 48시간 중단','Meta restriction. Pause for at least 48 hours.'),
    meta_request:tr('Meta 요청 거절 · 계정 설정과 API 권한을 확인해 주세요.','Meta rejected the request. Check configuration and permissions.'),
    write_failed:tr('조회수 저장에 실패했습니다.','Unable to save views.'),
    invalid_provider_data:tr('조회수 응답 형식을 확인해 주세요.','Unexpected Insights response.'),
  };
  const held=['auth','blocked','rate_limit','wrong_account','meta_request'].includes(s.issue??'');
  return <aside className="my-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
    <p><strong>Instagram · @{s.target}</strong> · {s.verified?tr('계정 확인됨','Verified identity'):tr('연결 대기','Pending connection')}
      {s.last_success_at && <> · {tr('최근 동기화 성공','Last successful sync')} {new Date(s.last_success_at).toLocaleString(en?'en-US':'ko-KR',{timeZone:'Asia/Seoul'})} KST</>}</p>
    {s.issue && <p className="mt-1 text-amber-900">{issues[s.issue]??tr('조회수 수집 오류 · 서버 상태를 확인해 주세요.','Sync error. Check server status.')}
      {held && tr(' 자동 재개되지 않습니다.',' Manual review required.')}</p>}
    <p className="mt-1">{tr('방문·가입은 인스타그램 전체 기준이고, 조회수는 새 계정 기준입니다. 두 방문률 모두 이전 계정에서 온 방문이 포함될 수 있습니다.','Visits and signups cover all of Instagram. Views come from the new account. Both rates can include visits from the previous account.')}</p>
    {s.legacy_views!=null && <p>{tr('선택 기간의 이전 계정 @classddak 조회수','Previous @classddak views in this period')} · {s.legacy_views.toLocaleString()}</p>}
  </aside>;
}

export default function AcquisitionTraffic({ days, asOf, children }: { days: number; asOf: string; children: ReactNode }) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const tr = (ko: string, eng: string) => en ? eng : ko;
  const [selected, setSelected] = useState<SocialChannel | null>(null);
  const [metric, setMetric] = useState<Metric>('visitors');
  const [postSort, setPostSort] = useState<PostSort | null>(null);
  const sort = postSort ?? { key: metric, direction: 'descending' };
  const report = useAdminQuery(async () => {
    const { data, error } = await supabase.rpc('admin_acquisition_with_views', { p_days: days });
    if (error) throw error;
    return { ...(data as Report), period: days };
  }, [days, asOf]);
  const names = { instagram: tr('인스타그램','Instagram'), youtube: tr('유튜브','YouTube'), tiktok: tr('틱톡','TikTok') };
  const headers = (name: string, share: string) => [name, tr('랜딩 방문','Landing visitors'), share, tr('가입 완료','Signups'), tr('첫 게임 저장','First game saved')];

  return <div className="space-y-4">
    <DataState state={report} empty="">{({ sources, period }) => {
      const metrics: { key: Metric; label: string }[] = [
        { key: 'visitors', label: tr('랜딩 방문','Landing visitors') },
        { key: 'signups', label: tr('가입 완료','Signups') },
        { key: 'games', label: tr('첫 게임 저장','First game saved') },
      ];
      const totals = { ...emptyCounts };
      const other = { ...emptyCounts };
      const named = [...channels, 'google_search', 'naver_search'] as string[];
      for (const [source, row] of Object.entries(sources)) {
        for (const { key } of metrics) {
          totals[key] += row[key];
          if (!named.includes(source)) other[key] += row[key];
        }
      }
      const ranked = [
        ...channels.map(id => ({ name: names[id], data: sources[id], channel: id, target: 'social-post-detail', color:channelColors[id] })),
        { name: tr('구글 검색','Google Search'), data: sources.google_search, channel: null, target: 'portal-traffic', color:'#276cbb' },
        { name: tr('네이버 검색','Naver Search'), data: sources.naver_search, channel: null, target: 'portal-traffic', color:'#3d8043' },
        { name: tr('직접·기타','Direct and other'), data: other, channel: null, target: 'other-traffic', color:'#65738a' },
      ].map(row => ({ ...row, count: row.data?.[metric] ?? 0 })).filter(row => row.count > 0).sort((a,b) => b.count-a.count);
      let cumulative = 0;
      const slices = ranked.map(row => {
        const start = cumulative;
        cumulative += row.count;
        return row.color+' '+(start*100/totals[metric])+'% '+(cumulative*100/totals[metric])+'%';
      });
      return <section aria-labelledby="acquisition-summary" className={section}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="acquisition-summary" className="text-xl font-bold">{tr('유입·전환 요약','Acquisition overview')}</h2>
          <span className="text-sm text-on-surface-variant">{period === 1 ? tr('오늘 방문 기준','Today’s arrivals') :
            tr('최근 '+period+'일 방문 기준','Arrivals in the last '+period+' days')}</span>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div><h3 className="mb-3 font-bold">{tr('방문에서 첫 게임까지','From visit to first game')}</h3>
            <ol className="space-y-3">{metrics.map(({ key, label }, index) => {
              const previous = metrics[index-1];
              return <li key={key}><div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span>{label}</span><span className="tabular-nums"><strong>{totals[key].toLocaleString()}</strong>
                  {previous && <small className="ml-2 text-on-surface-variant">{previous.label} {tr('대비','→')} {percent(totals[key],totals[previous.key])}</small>}
                </span></div>
                <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded bg-surface-container-low">
                  <div className="h-full rounded bg-primary" style={{ width: (totals.visitors ? 100*totals[key]/totals.visitors : 0)+'%' }}/>
                </div></li>;
            })}</ol>
            <p className="mt-3 text-xs text-on-surface-variant">{tr('첫 유입 후 30일 이내 전환을 집계합니다. 최근 방문자의 결과는 더 늘어날 수 있습니다.',
              'Conversions are recorded within 30 days of arrival. Recent cohorts can still convert.')}</p>
          </div>
          <div><h3 className="mb-2 font-bold">{tr('유입 경로 순위','Traffic sources ranked')}</h3>
            <div role="group" aria-label={tr('순위 기준','Rank sources by')} className="mb-3 flex flex-wrap gap-1">
              {metrics.map(m => <button key={m.key} type="button" aria-pressed={metric===m.key} onClick={() => setMetric(m.key)}
                className={'rounded-full border px-3 py-1 text-sm '+(metric===m.key?'bg-deep-navy text-white':'bg-white')}>{m.label}</button>)}
            </div>
            {ranked.length ? <div className="flex flex-wrap items-center gap-4"><div aria-hidden="true" className="grid h-28 w-28 shrink-0 place-items-center rounded-full" style={{background:'conic-gradient('+slices.join(',')+')'}}>
              <div className="grid h-20 w-20 content-center rounded-full bg-white text-center"><strong className="text-lg tabular-nums">{totals[metric].toLocaleString()}</strong>
                <span className="text-xs text-on-surface-variant">{tr('합계','Total')}</span></div></div>
              <ol className="min-w-40 flex-1 space-y-2">{ranked.map(row =>
              <li key={row.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 text-sm">
                <a className="font-semibold text-primary underline underline-offset-4" href={'#'+row.target} onClick={() => {
                  if (row.channel) setSelected(row.channel);
                  if (row.target==='other-traffic') document.querySelector('details#other-traffic')?.setAttribute('open','');
                }}><span aria-hidden="true" className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{backgroundColor:row.color}}/>{row.name}</a>
                <span className="tabular-nums">{row.count.toLocaleString()} · {percent(row.count,totals[metric])}</span>
                <div className="col-span-2 mt-0.5 h-1 rounded bg-surface-container-low" aria-hidden="true">
                  <div className="h-full rounded" style={{width:(100*row.count/totals[metric])+'%',backgroundColor:row.color}}/>
                </div></li>)}</ol></div> : <p className="text-sm text-on-surface-variant">
                  {tr('선택한 기간의 집계 결과는 0건입니다.', 'No results for this metric in the selected period.')}</p>}
            {ranked.length > 0 && <p className="mt-2 text-xs text-on-surface-variant">
              {tr('비중은 선택한 지표의 전체 건수를 기준으로 합니다.','Shares use the total for the selected metric.')}</p>}
          </div>
        </div>
      </section>;
    }}</DataState>
    {children}
    <DataState state={report} empty="">{({ sources, posts, social_views }) => {
      const counts = (id: string) => sources[id] ?? emptyCounts;
      const total = Object.values(sources).reduce((sum, r) => sum + r.visitors, 0);
      const socialTotal = channels.reduce((sum, key) => sum + counts(key).visitors, 0);
      const searchTotal = counts('google_search').visitors + counts('naver_search').visitors;
      const sourceRows = (entries: [string, string][]) => entries.map(([id, name]) => ({ id, name, ...counts(id) }));
      const socialRows = channels.map(id => ({
        id, ...counts(id), name: <button type="button" aria-expanded={selected === id} aria-controls="social-post-detail"
          className="rounded px-1 py-1 font-bold text-primary underline underline-offset-4"
          onClick={() => setSelected(selected === id ? null : id)}>{names[id]} <span aria-hidden="true">{selected === id ? '▴' : '▾'}</span></button>,
      }));
      const collator = new Intl.Collator(en ? 'en' : 'ko', { numeric: true, sensitivity: 'base' });
      const detailRows: Row[] = selected ? posts.filter(p => p.channel === selected).sort((a,b) => {
        const byTitle = collator.compare(a.title ?? '', b.title ?? '');
        // All posts in this table share the same channel denominator.
        const key = sort.key === 'share' ? 'visitors' : sort.key;
        if (key === 'title' && Boolean(a.title) !== Boolean(b.title)) return a.title ? -1 : 1;
        const comparison = key === 'title' ? byTitle : a[key] - b[key];
        return (sort.direction === 'ascending' ? comparison : -comparison) || byTitle ||
          (a.post_key ?? '').localeCompare(b.post_key ?? '');
      }).map(p => ({
        ...p, id: p.post_key ?? 'unattributed:', name: p.post_key ? <>
          <div className="flex flex-wrap items-baseline gap-x-3"><strong>{p.title}</strong>
            <PostPublication channel={selected} postKey={p.post_key} publishedAt={p.published_at} asOf={asOf} en={en} onSaved={report.reload}/>
          </div><div className="break-all text-xs font-normal text-on-surface-variant select-all">{publicPostUrl(selected,p.post_key)}</div>
          {p.profile_visitors > 0 && <span className="text-xs">{tr('프로필에서 선택','Via profile')} · {p.profile_visitors}</span>}
        </> : tr('게시물 미확인','Post unknown'),
      })) : [];
      const summary = (n: number) => tr('전체 랜딩 방문 대비','Share of all landing visitors') + ' ' + percent(n, total) + ' · ' + n.toLocaleString() + ' / ' + total.toLocaleString();
      return <div className="space-y-4">
        <section className={section}><h2 className="text-xl font-bold">{tr('SNS별 유입','Social traffic')}</h2>
          <p className="font-semibold">{summary(socialTotal)}</p>
          <InstagramStatus stats={social_views.instagram} en={en}/>
          <TrafficTable rows={socialRows} total={socialTotal} social={{stats:social_views,en}} caption={tr('SNS별 유입과 전환','Social acquisition and conversion')}
            headers={headers(tr('SNS','Channel'), tr('SNS 내 비중','Share of social'))}/>
          <div className="space-y-1 text-sm text-on-surface-variant">
            <p><strong>{tr('전체 방문률','Overall visit rate')}</strong>{tr('은 표의 랜딩 방문 수를 SNS 조회수로 나눈 값입니다. 두 지표의 집계 기간이 다를 수 있습니다.',
              ' divides all landing visitors by the reported views shown in the table. Their date ranges may differ.')}</p>
            <p><strong>{tr('동일 기간 방문률','Matched visit rate')}</strong>{tr('은 두 기록이 하루 전체에 걸쳐 수집된 날만 비교합니다. 그 외 날짜의 방문자는 이 비율에서만 제외합니다.',
              ' uses only full days covered by both sources. Visitors on other days are excluded only from this rate.')}</p>
            <p>{tr('조회수에는 반복 시청이 포함됩니다. 조회수가 0이거나 집계되지 않으면 방문률은 —로 표시합니다.',
              'Views include repeat plays. A dash means views are zero or unavailable.')}</p>
          </div>
          <p className="text-sm text-on-surface-variant">{tr('기간 내 브라우저의 첫 유입을 기준으로 집계합니다. 가입·첫 게임 옆 비율은 각 행의 랜딩 방문 대비이며, 게임 체험 없이 가입한 경우도 포함합니다. 가입과 첫 게임은 첫 방문 후 30일 이내 기록을 연결합니다.',
            'Each browser is assigned to its first source in the period. Conversion rates use the landing visitors in that row. Signup and first game are linked within 30 days, including signups without a demo.')}</p>
          <div id="social-post-detail">{selected && <section className="mt-3 space-y-2 border-t pt-4">
            <h3 className="text-lg font-bold">{names[selected]} · {tr('게시물별 유입·전환','Post performance')}</h3>
            {detailRows.length ? <TrafficTable key={selected} rows={detailRows} total={counts(selected).visitors} sorting={{ value:sort, change:setPostSort, en }}
              caption={names[selected]} headers={headers(tr('게시물','Post'),tr('채널 내 비중','Share of channel'))}/> :
              <p>{tr('이 채널에 등록된 게시물이나 방문이 없습니다.','No registered posts or visits for this channel.')}</p>}
            <p className="text-xs text-on-surface-variant">{tr('첫 방문의 전용 링크 또는 프로필에서 바로 선택한 게시물에 연결합니다. 게시물을 특정할 수 없는 방문은 ‘게시물 미확인’에 포함합니다.',
              'Credit goes to the initial post link or the post selected on arrival via a profile. Other arrivals are grouped under Post unknown.')}</p>
          </section>}</div>
        </section>
        <section id="portal-traffic" className={section}><h2 className="text-xl font-bold">{tr('포털 검색 유입','Search traffic')}</h2>
          <p className="font-semibold">{summary(searchTotal)}</p>
          <TrafficTable caption={tr('검색 엔진별 전환','Search engine conversion')} total={searchTotal}
            headers={headers(tr('검색 엔진','Search engine'), tr('검색 내 비중','Share of search'))}
            rows={sourceRows([['google_search',tr('구글 검색','Google Search')],['naver_search',tr('네이버 검색','Naver Search')]])}/>
          <p className="text-sm text-on-surface-variant">{tr('검색 출처 또는 자연검색 태그가 확인된 방문을 집계합니다. 과거 구글·네이버 기록처럼 검색 여부를 알 수 없는 방문은 기타 유입에서 확인할 수 있습니다.',
            'Includes identified search referrals and organic campaign tags. Older Google and Naver records with unknown search status appear in other traffic.')}</p>
        </section>
        <details id="other-traffic" className={section}><summary className="cursor-pointer font-bold">{tr('직접·기타 유입','Direct and other traffic')}</summary>
          <TrafficTable caption={tr('직접·기타 유입','Direct and other traffic')} total={total}
            headers={headers(tr('유입 경로','Source'), tr('전체 내 비중','Share of all'))}
            rows={sourceRows([['direct',tr('직접·경로 없음','Direct / unavailable')],['google',tr('구글 · 검색 미확인','Google · search unconfirmed')],
              ['naver',tr('네이버 · 검색 미확인','Naver · search unconfirmed')],['other',tr('기타','Other')]])}/>
        </details>
      </div>;
    }}</DataState>
    <PostLinkManager onSaved={report.reload}/>
  </div>;
}
