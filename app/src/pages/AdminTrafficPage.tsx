import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import TeacherTourReport from '../components/admin/TeacherTourReport';
import ReferralReport from '../components/admin/ReferralReport';
import HomepageConversion from '../components/admin/HomepageConversion';
import TrafficTrend, { type TrafficDay } from '../components/admin/TrafficTrend';
import AcquisitionTraffic from '../components/admin/AcquisitionTraffic';
import TrafficAdvisor from '../components/admin/TrafficAdvisor';
import { useTranslation } from 'react-i18next';
import { DataState, PageHead } from '../components/admin/AdminUi';
import { useAdminQuery } from '../lib/adminOps';
import { supabase } from '../lib/supabase';

type Report = {
  asOf:string; since:string; visitors:number; signups:number; logins:number; active:number;
  landingSeconds:number|null; memberSeconds:number|null; funnel:number[];
  trend:TrafficDay[];
};
const section='rounded-2xl border border-outline-variant bg-white p-5 shadow-card';

export default function AdminTrafficPage() {
  const { t,i18n }=useTranslation();
  const en=i18n.language.startsWith('en');
  const label=(ko:string,eng:string)=>en?eng:ko;
  const [days,setDays]=useState(7);
  const [params,setParams]=useSearchParams();
  const view=params.get('view') ?? 'traffic';
  const [revision,refresh]=useState(0);
  return <div className="space-y-5">
    <PageHead title={t('adminV2.nav.traffic')} right={<button type="button" onClick={()=>refresh(n=>n+1)}
      className="rounded-full border bg-white px-4 py-2">{label('새로고침','Refresh')}</button>}/>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-1 rounded-2xl bg-surface-container p-1">
        {[['traffic',label('유입·이용','Traffic and usage')],['homepage',label('홈 개편 전후','Homepage conversion')],['referrals',label('추천인 분석','Referrals')],['tutorial',label('튜토리얼 · 숙제 발송','Tutorials & homework')]].map(([id,title])=>
          <button type="button" key={id} aria-pressed={view===id}
            className={'rounded-xl px-3 py-2 font-bold '+(view===id?'bg-white text-primary shadow-sm':'text-on-surface-variant')}
            onClick={()=>setParams(prev=>{if(id==='traffic')prev.delete('view');else prev.set('view',id);return prev;})}>{title}</button>)}
      </div>
      {view!=='homepage' && <div className="flex flex-wrap gap-1" role="group" aria-label={label('분석 기간','Analysis period')}>
        {[1,7,30].map(n=><button key={n} type="button" aria-pressed={days===n} onClick={()=>setDays(n)}
          className={'rounded-full border px-4 py-1.5 text-sm '+(days===n?'bg-deep-navy text-white':'bg-white')}>
          {n===1?label('오늘','Today'):label('최근 '+n+'일','Last '+n+' days')}</button>)}
      </div>}
    </div>
    {view==='homepage' ? <HomepageConversion en={en} revision={revision}/>
      : view==='referrals' ? <ReferralReport key={days} days={days} en={en} revision={revision}/>
      : view==='tutorial' ? <TeacherTourReport key={days} days={days} en={en} revision={revision}/>
      : <TrafficReport days={days} revision={revision} en={en}/>}
  </div>;
}

function TrafficReport({days,revision,en}:{days:number;revision:number;en:boolean}) {
  const label=(ko:string,eng:string)=>en?eng:ko;
  const report=useAdminQuery(async()=>{
    const {data,error}=await supabase.rpc('admin_traffic_overview',{p_days:days});
    if(error)throw error;
    return {data:data as Report,days};
  },[days,revision]);
  const time=(s:number|null)=>s===null?'—':en?`${Math.floor(s/60)}m ${s%60}s`:`${Math.floor(s/60)}분 ${s%60}초`;
  const dateTime=(date:string)=>new Date(date).toLocaleString(en?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return <div className="space-y-6">
    <DataState state={report} empty="">
      {({data:r,days:period})=>{
        const cards=[
          [label('랜딩 방문자','Landing visitors'),r.visitors,label('브라우저 기준 추정 인원','Unique browsers')],
          [label('가입 완료','New signups'),r.signups,label('이메일 인증을 마친 계정','Email-confirmed accounts')],
          [label('로그인한 회원','Members who logged in'),r.logins,label('중복을 제외한 원장·선생님','Distinct owners and teachers')],
          [label('서비스를 이용한 회원','Active members'),r.active,label('로그인 상태로 돌아온 회원 포함','Includes returning signed-in members')],
          [label('랜딩 체류 시간','Time on landing page'),time(r.landingSeconds),label('방문당 중앙값','Median per visit')],
          [label('회원 서비스 체류 시간','Time in member service'),time(r.memberSeconds),label('방문당 중앙값','Median per visit')],
        ];
        const stages=[label('랜딩 방문','Visited landing page'),label('게임 체험','Played a demo'),label('가입 완료','Completed signup'),label('첫 게임 저장','Saved first game')];
        return <>
          <AcquisitionTraffic days={period} asOf={r.asOf}>
          <TrafficAdvisor key={period+'-'+en} days={period} en={en}/>
          <TrafficTrend rows={r.trend} en={en}/>
          <section aria-labelledby="today-traffic"><div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="today-traffic" className="text-xl font-bold">{label('오늘','Today')}</h2>
            <span className="text-sm text-on-surface-variant">{dateTime(r.asOf)} KST</span></div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{cards.map(([name,value,hint])=>
              <div key={name} className={section}><h3 className="text-sm font-bold">{name}</h3>
                <p className="my-2 text-2xl font-black tabular-nums text-deep-navy">{value.toLocaleString()}</p>
                <p className="text-xs text-on-surface-variant">{hint}</p></div>)}</div>
            <p className="mt-2 text-sm text-on-surface-variant">{label('체류 시간은 화면을 보고 있는 동안 집계하며, 마지막 조작 후 1분이 지나면 일시 정지합니다.','Time counts in the focused tab and pauses after a minute of inactivity.')}</p>
          </section>
          </AcquisitionTraffic>
          <section className={section}><h2 className="text-xl font-bold">{label('게임 체험을 거친 전환','Conversions through a game demo')}</h2>
            <p className="my-2 text-sm text-on-surface-variant">{label(
              `최근 ${period}일 방문자 중 같은 방문에서 체험하고 가입을 시작한 뒤, 방문 후 30일 안에 인증과 게임 저장까지 이어진 브라우저 수입니다.`,
              `Visitors from the last ${period} days who played and started signup in the same visit, then confirmed and saved a game within 30 days.`)}</p>
            <ol className="space-y-3">{stages.map((s,i)=>{
              const count=r.funnel[i],prev=r.funnel[i-1],rate=prev?Math.round(1000*count/prev)/10:null;
              return <li key={s}><div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span>{s}</span><span><strong>{count.toLocaleString()}</strong>{i>0&&<span className="ml-2 text-on-surface-variant">
                  {label('직전 단계 대비','of prior stage')} {rate===null?'—':rate+'%'}</span>}</span></div>
                <div className="h-2 rounded bg-surface-container-low" aria-hidden="true"><div className="h-full rounded bg-primary"
                  style={{width:(r.funnel[0]?100*count/r.funnel[0]:0)+'%'}}/></div></li>;
            })}</ol>
          </section>
          <p className="text-sm text-on-surface-variant">{label('방문 기록 시작','Visit tracking since')} {dateTime(r.since)} KST. {label(
            '학생·학부모 화면과 내부 테스트 학원의 회원 활동은 제외합니다. 여러 기기나 저장소 차단으로 방문자 수가 달라질 수 있습니다.',
            'Student and parent screens and test-academy member activity are excluded. Multiple devices or blocked storage can affect visitor counts.')}</p>
        </>;
      }}
    </DataState>
  </div>;
}
