import { useState } from 'react';
import { DataState } from './AdminUi';
import { useAdminQuery } from '../../lib/adminOps';
import { supabase } from '../../lib/supabase';
import { hints } from '../teacherTour/analytics';
import { lessons, topics, type Topic } from '../teacherTour/steps';

type Person = {
  display_name:string; academy:string; joined:string;
  opened:string|null; welcome:string|null; later:string|null; started:string|null;
  attempted:Topic[]|null; completed:Topic[]|null;
  topic:Topic|null; action:keyof typeof hints|'start'|'complete'|null; last_at:string|null;
  first_send:string|null; after_start:string|null; after_preview:string|null;
};
type Report = {
  since:string; asOf:string; total:number; partial:number; welcome:number; opened:number; later:number;
  started:number; completed:number; allDone:number; sent:number; converted:number; firstAfter:number;
  afterPreview:number; withoutStart:number; topics:{topic:Topic;started:number;completed:number}[];
  lastHints:{topic:Topic;action:keyof typeof hints;people:number}[];
  rows:Person[]; matching:number;
};
const section = 'rounded-2xl border border-outline-variant bg-white p-4 sm:p-5 shadow-card';
const muted = 'text-sm leading-relaxed text-on-surface-variant';
const button = 'rounded-xl border bg-white px-3 py-2 text-sm font-bold disabled:opacity-40';
const rate = (n:number,d:number) => d ? (Math.round(1000*n/d)/10)+'%' : '—';

export default function TeacherTourReport({ days,en,revision }:{days:number;en:boolean;revision:number}) {
  const [filter,setFilter] = useState('all');
  const [page,setPage] = useState(0);
  const state = useAdminQuery(async()=>{
    const {data,error} = await supabase.rpc('admin_teacher_tour',{p_days:days,p_filter:filter,p_page:page});
    if (error) throw error;
    return data as Report;
  },[days,filter,page,revision]);
  const tr = (ko:string,eng:string) => en ? eng : ko;
  const title = (topic:Topic) => lessons[topic][en?1:0];
  const date = (s:string|null) => s ? new Date(s).toLocaleString(en?'en-GB':'ko-KR',
    {timeZone:'Asia/Seoul',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}) : '—';
  function last(p:Person) {
    if (!p.topic || !p.action) return p.later ? tr('나중에 하기','Maybe later') : p.welcome ? tr('팝업 열람','Viewed popup') : p.opened ? tr('목록 열람','Opened list') : tr('기록 없음','No record');
    const label = p.action==='start' ? tr('시작','Started') : p.action==='complete' ? tr('완료','Completed')
      : (hints[p.action]?.[en?1:0] ?? '') + tr(' 안내',' prompt');
    return title(p.topic)+' · '+label;
  }
  return <DataState state={state} empty="">{r=>{
    const preview = r.topics.find(t=>t.topic==='preview')?.completed ?? 0;
    const filters = [
      ['all',tr('전체','All')],['started',tr('시작함','Started')],['waiting',tr('시작 후 미발송','Started, no later send')],
      ['converted',tr('시작 후 발송','Sent after start')],['no_start',tr('시작 기록 없음','No recorded start')],
    ];
    const cards = [
      [tr('신규 원장·선생님','New staff'),r.total,tr('이메일 인증 및 학원 등록','Confirmed and linked to an academy')],
      [tr('튜토리얼 시작','Started a tutorial'),r.started,tr('가입자 중 ','Of signups ')+rate(r.started,r.total)],
      [tr('한 항목 이상 완료','Completed at least one'),r.completed,tr('시작자 중 ','Of starters ')+rate(r.completed,r.started)],
      [tr('시작 후 실제 발송','Sent after starting'),r.converted,tr('시작자 중 ','Of starters ')+rate(r.converted,r.started)],
    ] as const;
    return <div className="space-y-5 text-deep-navy">
      <section className={section}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold">{tr('신규 가입자의 튜토리얼 이용','New teachers and tutorials')}</h2>
          <span className={muted}>{date(r.asOf)} KST</span>
        </div>
        <p className={muted}>{tr('선택 기간에 이메일을 인증한 원장·선생님의 가입 후 활동입니다. 테스트 학원은 제외하고 계정별로 한 번씩 셉니다.',
          'Activity since email confirmation for owners and teachers confirmed in the selected period. Each account counts once. Test academies are excluded.')}</p>
        <div className="my-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {cards.map(([name,count,detail],i)=><div key={name} className={'rounded-2xl p-4 '+(i===3?'bg-deep-navy text-white':'bg-surface-container-low')}>
            <h3 className="text-sm font-bold">{name}</h3>
            <div className="my-1 text-3xl font-black tabular-nums">{count.toLocaleString()}<span className="ml-1 text-sm">{tr('명','')}</span></div>
            <p className="text-sm">{detail}</p>
          </div>)}
        </div>
        <p className="text-sm font-semibold">{tr(
          `안내 팝업 ${r.welcome}명 · 나중에 하기 ${r.later}명 · 팝업 또는 목록 열람 ${r.opened}명 · 8개 모두 완료 ${r.allDone}명`,
          `Welcome popup ${r.welcome} · Maybe later ${r.later} · Popup or menu ${r.opened} · All eight completed ${r.allDone}`)}</p>
        <p className={'mt-2 '+muted}>{tr('수집 시작 ','Tracking since ')}{date(r.since)} KST
          {r.partial>0 && tr(` · 수집 전 가입 ${r.partial}명의 이전 진행 내역은 확인할 수 없습니다.`,
            ` · Earlier progress is unavailable for ${r.partial} accounts confirmed before tracking.`)}
          {tr(' 기록 누락이나 최근 가입으로 진행률이 낮게 보일 수 있습니다.',' Missing events and recent signups may lower observed rates.')}</p>
      </section>
      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <section className={section}>
          <h2 className="text-lg font-extrabold">{tr('항목별 시작과 완료','Starts and completions by topic')}</h2>
          <p className={muted}>{tr('각 항목은 순서와 관계없이 시작할 수 있습니다. 완료율은 해당 항목 시작자 기준입니다.','Topics can be opened in any order. Rates use each topic’s starters.')}</p>
          <ol className="mt-3 space-y-3">{topics.map((topic,i)=>{
            const t = r.topics.find(x=>x.topic===topic);
            const n = t?.started ?? 0, done = t?.completed ?? 0;
            return <li key={topic}>
              <div className="flex flex-wrap justify-between gap-x-2 text-sm">
                <span className="font-bold">{i+1}. {title(topic)}</span>
                <span className="tabular-nums">{tr(`시작 ${n} · 완료 ${done}`,`${n} started · ${done} done`)}　<b>{rate(done,n)}</b></span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-surface-container" aria-hidden="true">
                <div className="h-full rounded-full bg-primary" style={{width:(n?100*done/n:0)+'%'}}/>
              </div>
            </li>;
          })}</ol>
        </section>
        <section className={section}>
          <h2 className="text-lg font-extrabold">{tr('실제 숙제 발송','Homework sent to students')}</h2>
          <dl className="divide-y divide-outline-variant">
            {[
              [tr('전체 가입자 중 발송','Sent since signup'),r.sent,r.total],
              [tr('튜토리얼 시작 후 첫 발송','First-ever send after starting'),r.firstAfter,r.started],
              [tr('게임 숙제 미리보기 완료 후 발송','Sent after completing preview'),r.afterPreview,preview],
              [tr('시작 기록 없는 가입자 중 발송','Sent without a recorded start'),r.withoutStart,r.total-r.started],
            ].map(([name,n,d])=><div key={name} className="flex flex-wrap items-center justify-between gap-1 py-3">
              <dt className="text-sm font-semibold">{name}</dt><dd className="font-bold tabular-nums">{n} / {d} · {rate(+n,+d)}</dd>
            </div>)}
          </dl>
          <p className={'mt-2 '+muted}>{tr('같은 교사가 학생에게 배정한 일반 숙제, 단어암기 프로젝트, 개별 숙제, 문법 숙제의 남아 있는 기록을 집계합니다. 미리보기·임시 저장·자리 요청은 제외합니다.',
            'Counts retained student assignments by the same teacher, including word projects, individual homework and grammar homework. Previews, drafts and seat requests are excluded.')}</p>
          <p className={'mt-2 '+muted}>{tr('시작 후 발송에는 재발송도 포함합니다. 시간 순서만으로 튜토리얼의 효과를 판단할 수는 없습니다.',
            'Sends after starting include repeat sends. Timing alone does not establish an effect.')}</p>
        </section>
      </div>
      {r.lastHints.length>0 && <section className={section}>
        <h2 className="text-lg font-extrabold">{tr('완료 전 마지막으로 본 안내','Latest prompts in unfinished topics')}</h2>
        <p className={muted}>{tr('회원별 마지막 안내를 집계해 가장 많은 세 가지를 보여 줍니다. 지금 따라 하는 회원도 포함됩니다.',
          'Up to three most common final prompts for teachers whose latest topic is unfinished. Includes ongoing sessions.')}</p>
        <ul className="mt-3 grid gap-3 lg:grid-cols-3">{r.lastHints.map(h=><li key={h.topic+h.action}
          className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-low p-3 text-sm">
          <span>{title(h.topic)}<br/><b>{hints[h.action]?.[en?1:0]}</b></span>
          <b className="shrink-0 text-lg text-primary">{h.people}{tr('명','')}</b>
        </li>)}</ul>
      </section>}
      <section className={section}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">{tr('가입자별 진행 상황','Teacher progress')} · {r.matching}</h2>
          <select aria-label={tr('진행 상황 필터','Progress filter')} className={button} value={filter}
            onChange={e=>{setPage(0);setFilter(e.target.value);}}>
            {filters.map(([value,name])=><option key={value} value={value}>{name}</option>)}
          </select>
        </div>
        <p className={'my-2 '+muted}>{tr('이름을 눌러 항목별 진행과 발송 시각을 보세요. 마지막 안내는 화면에 표시된 단계입니다.',
          'Expand a teacher to see topics and sending times. The latest prompt is the step shown on screen.')}</p>
        {!r.rows.length && <p className="py-6 text-center">{tr('조건에 맞는 가입자가 없습니다.','No matching signups.')}</p>}
        {r.rows.map((p,i)=><details key={page+'-'+filter+'-'+p.joined+'-'+i} className="border-t border-outline-variant py-3">
          <summary className="cursor-pointer text-sm">
            <span className="inline-grid w-[92%] gap-2 align-middle lg:grid-cols-[1fr_1.5fr_1fr]">
              <span className="break-words"><b>{p.display_name}</b> · {p.academy}<br/>{tr('가입 ','Joined ')}{date(p.joined)}</span>
              <span><b>{(p.completed??[]).length} / 8 {tr('완료','done')}</b><br/>{last(p)}</span>
              <span className={p.after_start?'font-bold text-emerald-700':''}>{p.after_start?tr('시작 후 발송','Sent after start'):p.first_send?
                (p.started?tr('시작 전 발송만','Only sent before start'):tr('발송 기록 있음','Sent homework')):tr('발송 기록 없음','No send recorded')}
                <br/>{date(p.after_start ?? p.first_send)}</span>
            </span>
          </summary>
          <div className="mt-3 space-y-2 rounded-xl bg-surface-container-low p-4 text-sm">
            <p>{tr('튜토리얼 시작 ','Started ')}{date(p.started)} · {tr('마지막 진행 ','Last activity ')}{date(p.last_at)}</p>
            <p>{tr('첫 발송 ','First send ')}{date(p.first_send)} · {tr('미리보기 완료 후 발송 ','Sent after preview ')}{date(p.after_preview)}</p>
            <ol className="grid gap-x-5 gap-y-1 md:grid-cols-2">{topics.map(t=><li key={t} className="flex justify-between gap-2">
              {title(t)}<b className="shrink-0">{p.completed?.includes(t)?tr('완료','Done'):p.attempted?.includes(t)?tr('시작함','Started'):'—'}</b>
            </li>)}</ol>
          </div>
        </details>)}
        {(r.matching>15 || page>0) && <div className="flex items-center justify-center gap-3 border-t pt-3">
          <button className={button} disabled={!page || state.status==='loading'} onClick={()=>setPage(page-1)}>{tr('이전','Previous')}</button>
          <span>{page+1} / {Math.max(1,Math.ceil(r.matching/15))}</span>
          <button className={button} disabled={(page+1)*15>=r.matching || state.status==='loading'} onClick={()=>setPage(page+1)}>{tr('다음','Next')}</button>
        </div>}
      </section>
    </div>;
  }}</DataState>;
}
