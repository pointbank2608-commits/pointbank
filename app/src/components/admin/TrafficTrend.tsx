import { useState } from 'react';

export type TrafficDay = { day: string; visitors: number | null; signups: number };

export default function TrafficTrend({ rows, en }: { rows: TrafficDay[]; en: boolean }) {
  const [picked, setPicked] = useState<string | null>(null);
  const selected = rows.find(r => r.day === picked) ?? rows.at(-1);
  const title = en ? 'Daily visits and signups' : '일별 방문·가입 추이';
  const visitor = en ? 'Landing visitors' : '랜딩 방문자';
  const signup = en ? 'Signups' : '가입 완료';
  const unknown = en ? 'Before tracking' : '수집 전';
  const maxValue = Math.max(1, ...rows.map(r => Math.max(r.visitors ?? 0, r.signups)));
  const magnitude = 10 ** Math.floor(Math.log10(maxValue));
  const ceiling = Math.ceil(maxValue / magnitude) * magnitude;
  const y = (v: number) => 108 - v / ceiling * 96;
  const x = (i: number) => rows.length === 1 ? 300 : 8 + 584 * i / Math.max(1, rows.length-1);
  const series = [{ key: 'visitors', name: visitor, color: '#1763b9' }, { key: 'signups', name: signup, color: '#bf5617' }] as const;
  const selectedIndex = selected ? rows.indexOf(selected) : -1;
  return <section className="space-y-3 rounded-2xl border border-outline-variant bg-white p-5 shadow-card">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-xl font-bold">{title}</h2>
      <div className="flex gap-3 text-sm">{series.map(s=><span key={s.key} className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="h-0.5 w-5" style={{backgroundColor:s.color}}/>{s.name}</span>)}</div></div>
    {selected && <><div className="flex gap-1">
      <div aria-hidden="true" className="flex h-36 flex-col justify-between py-2 text-right text-xs tabular-nums text-on-surface-variant">
        <span>{ceiling.toLocaleString()}</span><span>0</span></div>
      <div className="min-w-0 flex-1">
        <svg aria-hidden="true" className="block h-36 w-full" viewBox="0 0 600 120" preserveAspectRatio="none"
          onPointerMove={e=>{const rect=e.currentTarget.getBoundingClientRect(); const i=Math.round(((e.clientX-rect.left)*600/rect.width-8)/584*(rows.length-1));
            setPicked(rows[Math.max(0,Math.min(i,rows.length-1))].day);}}>
          {[0,0.5,1].map(v=><line key={v} x1="8" x2="592" y1={y(v*ceiling)} y2={y(v*ceiling)} stroke="#d9e1ec" vectorEffect="non-scaling-stroke"/>)}
          <line x1={x(selectedIndex)} x2={x(selectedIndex)} y1="8" y2="111" stroke="#8999af" strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>
          {series.map(s=>{
            const path=rows.map((r,i)=>r[s.key]===null?'':((i===0 || rows[i-1][s.key]===null)?'M':'L')+x(i)+' '+y(r[s.key]!)).join(' ');
            return <g key={s.key}><path d={path} fill="none" stroke={s.color} strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
              {rows.map((r,i)=>r[s.key]!==null && <circle key={r.day} cx={x(i)} cy={y(r[s.key]!)} r={i===selectedIndex?3.8:2.1} fill={s.color}/>)}</g>;
          })}
        </svg>
        <div className="flex justify-between text-xs text-on-surface-variant">
          <span>{rows[0].day.slice(5)}</span>{rows.length>1 && <span>{rows[rows.length-1].day.slice(5)}</span>}</div>
      </div></div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-surface-container-low px-3 py-2 text-sm tabular-nums">
        <select aria-label={en?'Date on chart':'그래프 날짜'} value={selected.day} onChange={e=>setPicked(e.target.value)} className="rounded border bg-white px-2 py-1">
          {rows.map(r=><option key={r.day} value={r.day}>{r.day}</option>)}</select>
        <span>{visitor} <strong>{selected.visitors?.toLocaleString()??unknown}</strong></span>
        <span>{signup} <strong>{selected.signups.toLocaleString()}</strong></span>
      </div></>}
    <details><summary className="cursor-pointer text-sm font-bold text-primary">{en?'Daily data table':'일별 수치 표로 보기'}</summary>
      <div className="mt-2 max-h-64 overflow-y-auto"><table className="w-full text-left text-sm tabular-nums">
        <thead className="sticky top-0 bg-white"><tr><th>{en?'Date':'날짜'}</th><th>{visitor}</th><th>{signup}</th></tr></thead>
        <tbody>{[...rows].reverse().map(r=><tr key={r.day} className="border-t"><th scope="row" className="py-2 font-normal">{r.day}</th>
          <td>{r.visitors?.toLocaleString()??unknown}</td><td>{r.signups.toLocaleString()}</td></tr>)}</tbody></table></div>
    </details>
  </section>;
}
