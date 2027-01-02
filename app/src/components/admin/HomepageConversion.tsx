import { useState } from 'react';
import { useAdminQuery } from '../../lib/adminOps';
import { supabase } from '../../lib/supabase';
import { DataState } from './AdminUi';

const empty={visits:0, signups:0, paid:0, visits24:0, signups24:0, visits30:0, signups30:0, paid30:0};
type Counts=typeof empty;
type Report={launch:string;asOf:string;days:number;archived?:boolean;before:Record<string,Counts>;after:Record<string,Counts>};
const day=86400000;
const box='rounded-2xl border border-outline-variant bg-white p-4 shadow-card sm:p-5';
const muted='text-sm leading-6 text-on-surface-variant';
const pct=(n:number,d:number)=>d?(100*n/d).toFixed(2)+'%':'—';
const fmt=(n:number)=>n.toLocaleString();
const part=(n:number,d:number)=>fmt(n)+' / '+fmt(d);

export default function HomepageConversion({en,revision}:{en:boolean;revision:number}) {
  const [days,setDays]=useState(7);
  const [source,setSource]=useState('all');
  const tr=(ko:string,eng:string)=>en?eng:ko;
  const sources=[
    ['all',tr('전체 유입','All sources')],['instagram',tr('인스타그램','Instagram')],['youtube',tr('유튜브','YouTube')],
    ['direct',tr('직접 유입','Direct')],['naver_search',tr('네이버 검색','Naver search')],['google_search',tr('구글 검색','Google search')],
    ['naver',tr('네이버 기타','Other Naver')],['google',tr('구글 기타','Other Google')],['tiktok',tr('틱톡','TikTok')],['other',tr('기타','Other')],
  ];
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">{tr('비회원 게임·워크시트 개편 전후','Guest games and worksheets · before and after')}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={tr('유입 경로','Source')} value={source} onChange={e=>setSource(e.target.value)}
          className="rounded-xl border bg-white px-3 py-2 text-sm font-bold">
          {sources.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>
        <div className="flex gap-1" role="group" aria-label={tr('개편 전후 각각 비교할 기간','Days on each side')}>
          {[7,14,21].map(n=><button type="button" key={n} aria-pressed={days===n} onClick={()=>setDays(n)}
            className={'rounded-full border px-3 py-2 text-sm font-bold '+(days===n?'bg-deep-navy text-white':'bg-white')}>
            {tr(n+'일',n+'d')}</button>)}
        </div>
      </div>
    </div>
    <Results key={days} days={days} revision={revision} en={en} source={source}/>
  </div>;
}

function Results({days,revision,en,source}:{days:number;revision:number;en:boolean;source:string}) {
  const report=useAdminQuery(async()=>{
    const {data,error}=await supabase.rpc('admin_homepage_conversion',{p_days:days});
    if(error) throw error;
    if(data?.days!==days || !data.before || !data.after) throw Error('Invalid conversion report');
    return data as Report;
  },[days,revision]);
  const tr=(ko:string,eng:string)=>en?eng:ko;
  const date=(time:number)=>new Date(time).toLocaleString(en?'en-GB':'ko-KR',{
    timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  const before=tr('개편 전','Before'), after=tr('개편 후','After');
  return <DataState state={report} empty="">{r=>{
    const start=Date.parse(r.launch),now=Date.parse(r.asOf),end=start+days*day;
    const a=r.before[source]??empty,b=r.after[source]??empty;
    const metrics=[
      {name:tr('회원가입률','Signup rate'),base:tr('방문 → 가입','Visit → signup'),delay:1,n:'signups24',d:'visits24'},
      {name:tr('가입자 유료 전환율','Signup to paid'),base:tr('가입 → 첫 결제','Signup → first payment'),delay:30,n:'paid30',d:'signups30'},
      {name:tr('방문자 유료 전환율','Visitor to paid'),base:tr('방문 → 첫 결제','Visit → first payment'),delay:30,n:'paid30',d:'visits30'},
    ] as const;
    return <div className="space-y-5">
      <section className={box}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-lg font-bold">{tr('현재까지의 실적','Observed so far')}</h3>
          <span className={muted}>{r.archived?tr('최종 집계','Final'):tr('조회 기준','As of')} · {date(now)} KST</span>
        </div>
        <p className={muted}>{tr('개편 기준','Release reference')} · 2027. 1. 2. 16:13:35 KST
          {now<end && ' · '+tr('개편 후 방문 집계 중','Post-launch visits still accumulating')}</p>
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {[a,b].map((c,i)=><div key={i} className={'rounded-xl p-4 '+(i?'bg-blue-50':'bg-slate-50')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className={i?'text-primary':''}>{i?after:before}</strong>
              <span className="text-sm">{date(i?start:start-days*day)} – {date(i?Math.min(now,end):start)}</span>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 tabular-nums">
              {[tr('방문','Visits'),tr('가입','Signups'),tr('첫 결제','First paid')].map((label,j)=>
                <div key={j}><dt className={muted}>{label}</dt><dd className="text-2xl font-black">{fmt([c.visits,c.signups,c.paid][j])}</dd></div>)}
            </dl>
            <div className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-sm">
              {[pct(c.signups,c.visits),pct(c.paid,c.signups),pct(c.paid,c.visits)].map((v,j)=>
                <p key={j} className="flex justify-between gap-2"><span>{metrics[j].name}</span><b>{v}</b></p>)}
            </div>
          </div>)}
        </div>
        {now<end+30*day && <p className={'mt-3 '+muted}>{tr('아직 가입·결제할 시간이 남은 방문자도 포함한 잠정치입니다. 변화 폭은 아래에서 같은 관찰 기간으로 비교합니다.',
          'These figures include visitors still within their signup or payment window. The comparison below matches follow-up time.')}</p>}
      </section>
      <section aria-label={tr('동일 기간 비교','Matched comparison')}>
        <h3 className="mb-1 text-lg font-bold">{tr('같은 기간을 관찰한 전환율 변화','Change with equal follow-up')}</h3>
        <p className={'mb-3 '+muted}>{tr('각 기간 시작부터 같은 시간만큼 방문을 집계하고, 첫 방문 후 24시간 또는 30일이 지난 경우만 비교합니다.',
          'Both periods use the same elapsed portion of the week. Only visits with a full 24 hours or 30 days of follow-up qualify.')}</p>
        <div className="grid gap-3 lg:grid-cols-3">
          {metrics.map(({name,base,n,d,delay})=>{
            const wait=now<start+delay*day;
            const change=a[d] && b[d]?Math.round(10000*(b[n]/b[d]-a[n]/a[d]))/100:null;
            return <article key={name} className={box}>
              <h4 className="font-bold">{name}</h4>
              <p className={muted}>{base} · {delay===1?tr('24시간','24h'):tr('30일','30d')}</p>
              <p className={'my-3 text-xl font-black tabular-nums '+(wait || change===null?'text-slate-600':change>0?'text-emerald-700':change<0?'text-rose-700':'text-deep-navy')}>
                {wait?tr('관찰 중','Pending'):change===null?tr('비교 표본 부족','Insufficient data'):(change>0?'+':'')+change.toFixed(2)+(en?' pp':'%p')}
              </p>
              {wait?<p className={muted}>{date(start+delay*day)} KST{tr('부터 순차 집계',' · first eligible visits')}</p>:
                <div className="space-y-2 text-sm">
                  {[a,b].map((c,i)=><div key={i} className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <span>{i?after:before}</span><span>{part(c[n],c[d])} · <b>{pct(c[n],c[d])}</b></span>
                  </div>)}
                  <p className={muted}>{now<end+delay*day?tr('일부 기간 집계 중','Partial period'):tr('전체 기간 집계','Full period')}</p>
                </div>}
            </article>;
          })}
        </div>
      </section>
      <div className={box+' '+muted}>
        <p>{tr('방문은 기간별 고유 브라우저 수이며 첫 유입 경로로 분류합니다. 가입은 해당 기간 방문 기록과 연결된 24시간 이내의 인증 완료 계정만 셉니다. 같은 브라우저는 각 단계에서 한 번만 셉니다.',
          'Visits count distinct browsers by first source per period. Only linked signups confirmed within 24 hours of the first visit qualify. Each browser counts once per stage.')}</p>
        <p className="mt-2">{tr('첫 결제는 위 가입자 중 첫 방문 30일 이내에 원장 계정이 속한 학원에서 처음으로 결제에 성공한 경우입니다. 테스트 학원, 0원, 갱신, 전액 취소가 확인된 첫 결제는 제외합니다.',
          'Paid counts a qualifying owner signup whose academy made its first successful charge within 30 days of the visit. Excludes test academies, free charges, renewals and known full cancellations.')}</p>
        <p className="mt-2">{tr('— 는 분모가 없는 경우입니다. 브라우저 변경이나 방문 기록 누락으로 가입 연결이 빠질 수 있습니다. 유입 구성과 방학 등도 달라져 개편만의 효과로 단정할 수 없습니다.',
          'A dash means no denominator. Switching browsers or missing visits can break attribution. Channel mix and seasonality also affect these figures. This comparison cannot establish causality.')}</p>
      </div>
    </div>;
  }}</DataState>;
}
