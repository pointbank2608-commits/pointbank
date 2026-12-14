import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import BrandMark from '../BrandMark';
import VocabularyProgress from './VocabularyProgress';
import { formatHomeworkDeadline } from '../../lib/homework/deadline';
import type { PortalHomework, PortalHome } from '../../lib/studentPortal';
import { prepareListening } from './listeningAudio';

export function Brand() {
  return (
    <div className="flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-base text-[#5b6580]">
      <BrandMark className="h-7 w-7" />
      수업뚝딱
    </div>
  );
}


export function StudentHeader({home,onLogout}:{home:Pick<PortalHome,'name'|'class_name'|'academy'>;onLogout:()=>void}){
  const {t}=useTranslation();
  return (<header className="mx-auto flex w-full max-w-xl items-center gap-3">
        <Brand />
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-bold">{t('studentPortal.hello', { name: home.name })}</div>
          <div className="truncate text-sm text-[#5b6580]">{[home.academy, home.class_name].filter(Boolean).join(' · ')}</div>
        </div>
        <button type="button" onClick={onLogout} className="min-h-11 shrink-0 whitespace-nowrap rounded-full border border-[#d9d3c3] px-4 py-2 text-sm font-bold text-[#5b6580] hover:bg-[#efe8d4]">
          {t('studentPortal.logout')}
        </button>
      </header>);
}

type Tab='homework'|'study'|'calendar'|'history';
export function StudentNav({section,setSection,en,preview=false}:{section:Tab;setSection:(tab:Tab)=>void;en:boolean;preview?:boolean}){
  const history=section==='history';
  return (<nav aria-label={en ? 'Student menu' : '학생 메뉴'} className={(preview?"absolute":"fixed")+" inset-x-0 bottom-0 z-20 border-t border-sky-100 bg-white pb-[env(safe-area-inset-bottom)]"}>
        <div className="mx-auto grid max-w-xl grid-cols-3">
          {([['homework', 'assignment', en ? 'Homework' : '숙제'], ['study', 'menu_book', en ? 'Study' : '학습'], ['calendar', 'bar_chart', en ? 'My record' : '내 기록']] as const).map(([key, icon, label]) => {
            const active = section === key || (history && key === 'homework');
            return <button key={key} type="button" disabled={preview && key!=='homework'} aria-pressed={active} onClick={() => setSection(key)} className={`flex min-h-14 flex-col items-center justify-center font-bold ${active ? 'bg-sky-50 text-blue-700' : 'text-slate-600'}`}>
              <span aria-hidden className="material-symbols-outlined">{icon}</span>{label}
            </button>;
          })}
        </div>
      </nav>);
}

export function HomeworkHeading({history,en}:{history:boolean;en:boolean}){
  return (<h2 className="mb-3 flex flex-wrap items-center gap-2 text-xl font-bold">
          <span className="material-symbols-outlined text-[24px] text-[#3b5bdb]">edit_note</span>
          {history ? (en ? 'Completed homework' : '완료한 숙제') : (en ? 'Today’s homework' : '오늘의 숙제')}
          {!history && <time className="text-sm font-normal text-slate-600">{new Date().toLocaleDateString(en ? 'en-US' : 'ko-KR', {month:'long',day:'numeric',weekday:'long',timeZone:'Asia/Seoul'})}</time>}
        </h2>);
}

export function StudentAssignment({h,en,history,onStart}:{h:PortalHomework;en:boolean;history:boolean;onStart?:()=>void}){
  const {t}=useTranslation();
  const body=<><span className="min-w-0 flex-[1_1_12rem]">
                  <span className="block whitespace-pre-wrap text-lg font-bold [overflow-wrap:anywhere]">{h.title || t('studentHw.defaultTitle')}</span>
                  {h.vocabulary && <VocabularyProgress progress={h.vocabulary} ended={h.done || h.daily?.expired} en={en}/>}
                  {h.daily && !h.vocabulary && !h.done && <span className="block text-sm text-slate-700">
                    {h.daily.done ? (en?'Come back here tomorrow.':'내일 이 숙제에서 이어서 연습해요.') :
                      !h.daily.activities && !h.daily.words ? (en?'Ready to submit today’s practice':'오늘 분량 제출하기') : (en?'Today · ':'오늘 할 분량 · ')+[
                        h.daily.activities>0 && (en?`${h.daily.activities} activities`:`활동 ${h.daily.activities}개`),
                        h.daily.mode==='mastery' && (en?`Recall ${h.daily.words} words`:`단어 확인 ${h.daily.words}개`),
                        h.daily.mode==='deadline' && h.daily.words>0 && (en?`${h.daily.words} words`:`단어 ${h.daily.words}개`),
                      ].filter(Boolean).join(' · ')}
                  </span>}
                  {h.done && !h.vocabulary && h.daily?.mode==='mastery' && <span className="block text-sm text-slate-700">
                    {h.daily.unconfirmed ? (en?`Deadline reached · ${h.daily.unconfirmed} words still need a check`:`마감일까지 연습 완료 · 추가 확인이 필요한 단어 ${h.daily.unconfirmed}개`) : (en?'All words recalled on two days':'모든 단어를 서로 다른 두 날에 확인했어요.')}
                  </span>}
                  {history && h.finished_at && <time className="block text-sm text-slate-600" dateTime={h.finished_at}>{formatHomeworkDeadline(h.finished_at, en ? 'en-US' : 'ko-KR')} {en ? 'completed' : '완료'}</time>}
                  {!history && h.due_at && <time className="block text-sm text-slate-600" dateTime={h.due_at}>{en ? 'Due' : '마감'} {formatHomeworkDeadline(h.due_at, en ? 'en-US' : 'ko-KR')}</time>}
                </span>
                <span className="rounded-full bg-sky-100 px-4 py-2 font-bold">{h.vocabulary && h.daily?.expired && !h.done ? (en?'Study period ended':'학습 기간 종료') : h.done ? (en?'Completed':'완료') : h.daily?.done || h.watchSubmitted ? (en?'Done today':'오늘 완료') : h.readyToSubmit ? (en?'Submit':'제출하기') : h.started ? (en?'Continue':'이어서 하기') : (en?'Start':'시작하기')}</span></>;
  const style='flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-sky-200 bg-white px-4 py-3 text-deep-navy';
  return <li>{onStart ? <button type="button" className={style+' w-full text-left'} onClick={()=>{prepareListening();onStart();}}>{body}</button>:
    <Link to={'/hw/p/'+h.access} state={{fromCompleted: history}} className={style} onClick={prepareListening}>{body}</Link>}</li>;
}

export function PreviewHome({title,className,completed,onStart,onReset,settings}:{title:string;className?:string;completed?:string;onStart:()=>void;onReset:()=>void;settings:React.ReactNode}){
  const [history,setHistory]=useState(false);
  const en=useTranslation().i18n.language.startsWith('en');
  return <div className="flex flex-col gap-4 p-4 pb-20 text-[#1c2742]">
    <StudentHeader home={{name:en?'Sample student':'예시 학생',academy:en?'Sample academy':'예시 학원',class_name:className||(en?'Sample class':'예시 반')}} onLogout={onReset}/>
    {settings}
    <section className="mx-auto w-full max-w-xl rounded-3xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-5">
      <HomeworkHeading history={history} en={en}/>
      {history===!!completed
        ? <ul className="flex flex-col gap-3"><StudentAssignment h={{title,done:!!completed,finished_at:completed,due_at:null,access:'preview'}} history={history} en={en} onStart={onStart}/></ul>
        : <p>{history?(en?'Completed homework will appear here.':'숙제를 끝내면 여기에 모여요.'):(en?'No homework today.':'오늘 할 숙제가 없어요.')}</p>}
    </section>
    <button type="button" onClick={()=>setHistory(!history)} className="mx-auto min-h-12 w-full max-w-xl rounded-2xl border border-sky-200 bg-white font-bold text-blue-800">
      {history?(en?'Today’s homework':'오늘 할 숙제'):(en?'Completed homework':'완료한 숙제')}
    </button>
    <StudentNav preview section={history?'history':'homework'} en={en} setSection={()=>setHistory(false)}/>
  </div>;
}
