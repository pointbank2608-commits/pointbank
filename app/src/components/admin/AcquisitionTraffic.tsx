import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminQuery } from '../../lib/adminOps';
import { publicPostUrl, type SocialChannel } from '../../lib/postLinks';
import { supabase } from '../../lib/supabase';
import { DataState } from './AdminUi';
import PostLinkManager from './PostTraffic';

type Counts = { visitors: number; signups: number; games: number };
type Post = Counts & { channel: SocialChannel; post_key: string | null; title: string | null; profile_visitors: number };
type Report = { sources: Record<string, Counts>; posts: Post[] };
type Row = Counts & { id: string; name: ReactNode };
const channels: SocialChannel[] = ['instagram', 'youtube', 'tiktok'];
const emptyCounts: Counts = { visitors: 0, signups: 0, games: 0 };
const section = 'space-y-3 rounded-2xl border border-outline-variant bg-white p-5 shadow-card';

function percent(n: number, total: number) {
  return total ? (100 * n / total).toLocaleString(undefined, { maximumFractionDigits: 1 }) + '%' : '—';
}

function TrafficTable({ rows, total, headers, caption }: { rows: Row[]; total: number; headers: string[]; caption: string }) {
  return <div className="overflow-x-auto"><table className="w-full text-right text-sm tabular-nums">
    <caption className="sr-only">{caption}</caption>
    <thead><tr>{headers.map((h, i) => <th key={h} scope="col" className={'whitespace-nowrap p-2 ' + (i === 0 ? 'text-left' : '')}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.id} className="border-t">
      <th scope="row" className="p-2 text-left font-medium">{r.name}</th>
      <td className="p-2">{r.visitors.toLocaleString()}</td><td className="p-2">{percent(r.visitors, total)}</td>
      {[r.signups, r.games].map((n, i) => <td className="whitespace-nowrap p-2" key={i}>
        {n.toLocaleString()} <span className="text-xs text-on-surface-variant">({percent(n, r.visitors)})</span>
      </td>)}
    </tr>)}</tbody>
  </table></div>;
}

export default function AcquisitionTraffic({ days, asOf }: { days: number; asOf: string }) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const tr = (ko: string, eng: string) => en ? eng : ko;
  const [selected, setSelected] = useState<SocialChannel | null>(null);
  const report = useAdminQuery(async () => {
    const { data, error } = await supabase.rpc('admin_acquisition_traffic', { p_days: days });
    if (error) throw error;
    return data as Report;
  }, [days, asOf]);
  const names = { instagram: tr('인스타그램','Instagram'), youtube: tr('유튜브','YouTube'), tiktok: tr('틱톡','TikTok') };
  const headers = (name: string, share: string) => [name, tr('랜딩 방문','Landing visitors'), share, tr('가입 완료','Signups'), tr('첫 게임 저장','First game saved')];

  return <div className="space-y-4">
    <DataState state={report} empty="">{({ sources, posts }) => {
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
      const detailRows: Row[] = selected ? posts.filter(p => p.channel === selected).map(p => ({
        ...p, id: p.post_key ?? 'unattributed:', name: p.post_key ? <>
          <strong>{p.title}</strong><div className="break-all text-xs font-normal text-on-surface-variant select-all">{publicPostUrl(selected,p.post_key)}</div>
          {p.profile_visitors > 0 && <span className="text-xs">{tr('프로필에서 선택','Via profile')} · {p.profile_visitors}</span>}
        </> : tr('게시물 미확인','Post unknown'),
      })) : [];
      const summary = (n: number) => tr('전체 랜딩 방문 대비','Share of all landing visitors') + ' ' + percent(n, total) + ' · ' + n.toLocaleString() + ' / ' + total.toLocaleString();
      return <div className="space-y-4">
        <section className={section}><h2 className="text-xl font-bold">{tr('SNS별 유입','Social traffic')}</h2>
          <p className="font-semibold">{summary(socialTotal)}</p>
          <TrafficTable rows={socialRows} total={socialTotal} caption={tr('SNS별 유입과 전환','Social acquisition and conversion')}
            headers={headers(tr('SNS','Channel'), tr('SNS 내 비중','Share of social'))}/>
          <p className="text-sm text-on-surface-variant">{tr('기간 내 브라우저의 첫 유입을 기준으로 집계합니다. 가입·첫 게임 옆 비율은 각 행의 랜딩 방문 대비이며, 게임 체험 없이 가입한 경우도 포함합니다. 가입과 첫 게임은 첫 방문 후 30일 이내 기록을 연결합니다.',
            'Each browser is assigned to its first source in the period. Conversion rates use the landing visitors in that row. Signup and first game are linked within 30 days, including signups without a demo.')}</p>
          <div id="social-post-detail">{selected && <section className="mt-3 space-y-2 border-t pt-4">
            <h3 className="text-lg font-bold">{names[selected]} · {tr('게시물별 유입·전환','Post performance')}</h3>
            {detailRows.length ? <TrafficTable rows={detailRows} total={counts(selected).visitors}
              caption={names[selected]} headers={headers(tr('게시물','Post'),tr('채널 내 비중','Share of channel'))}/> :
              <p>{tr('이 채널에 등록된 게시물이나 방문이 없습니다.','No registered posts or visits for this channel.')}</p>}
            <p className="text-xs text-on-surface-variant">{tr('첫 방문의 전용 링크 또는 프로필에서 바로 선택한 게시물에 연결합니다. 게시물을 특정할 수 없는 방문은 ‘게시물 미확인’에 포함합니다.',
              'Credit goes to the initial post link or the post selected on arrival via a profile. Other arrivals are grouped under Post unknown.')}</p>
          </section>}</div>
        </section>
        <section className={section}><h2 className="text-xl font-bold">{tr('포털 검색 유입','Search traffic')}</h2>
          <p className="font-semibold">{summary(searchTotal)}</p>
          <TrafficTable caption={tr('검색 엔진별 전환','Search engine conversion')} total={searchTotal}
            headers={headers(tr('검색 엔진','Search engine'), tr('검색 내 비중','Share of search'))}
            rows={sourceRows([['google_search',tr('구글 검색','Google Search')],['naver_search',tr('네이버 검색','Naver Search')]])}/>
          <p className="text-sm text-on-surface-variant">{tr('검색 출처 또는 자연검색 태그가 확인된 방문을 집계합니다. 과거 구글·네이버 기록처럼 검색 여부를 알 수 없는 방문은 기타 유입에서 확인할 수 있습니다.',
            'Includes identified search referrals and organic campaign tags. Older Google and Naver records with unknown search status appear in other traffic.')}</p>
        </section>
        <details className={section}><summary className="cursor-pointer font-bold">{tr('직접·기타 유입','Direct and other traffic')}</summary>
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
