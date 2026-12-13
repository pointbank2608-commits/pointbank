import { SpeechPreference } from '../components/homework/SpeechPreference';
import { StudentHeader, Brand, StudentNav, HomeworkHeading, StudentAssignment } from "../components/homework/StudentHomeParts";
import { useCallback, useRef, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import WordMemoryPortalLinks from '../components/wordMemory/WordMemoryPortalLinks';
import StudentStudyCards, { isStudyDetail } from '../components/solo/StudentStudyCards';
import ReviewSection from '../components/solo/ReviewSection';
import StudentHomeworkPush from '../components/homework/StudentHomeworkPush';
import StudentStampCalendar from '../components/homework/StudentStampCalendar';
import ClassNoticeBanner from '../components/solo/ClassNoticeBanner';
import GrammarPortalLinks from '../components/grammar/GrammarPortalLinks';
import { CaillouHomeworkCard } from '../components/solo/CaillouFollowup';
import { actOnTransferHomework, listTransferHomework } from '../lib/caillouFollowupApi';
import type { TransferState } from '../lib/caillouFollowup';
import { useGrammarPortalAssignments } from '../lib/useGrammarPortalAssignments';
import { studentNotice } from '../lib/soloChat';
import {
  codeFromUrl,
  formatPhone,
  homeworkCodeFromUrl,
  forgetStudentToken,
  PortalError,
  savedToken,
  studentHome,
  studentLogin,
  studentLogout,
  type PortalErrorKind,
  type PortalHome,
} from '../lib/studentPortal';

const shell = 'flex min-h-[100dvh] flex-col bg-white text-[#1c2742]';
const field =
  'min-h-12 w-full rounded-xl border border-[#d9d3c3] bg-white px-4 text-xl font-bold text-deep-navy outline-none focus:ring-4 focus:ring-[#3b5bdb]/30';

/**
 * 학생용 페이지(/s) — 선생님 화면과 따로. 로그인(이름 + 보호자 전화번호) 후, 이 기기를 기억한다.
 * 오늘의 수업(새로 배우기)이 들어올 자리와 숙제 목록이 있다.
 */
export default function StudentPortalPage() {
  const [token, setToken] = useState<string | null>(() => savedToken());
  const [home, setHome] = useState<PortalHome | null>(null);
  const [error, setError] = useState<PortalErrorKind | null>(null);

  const sequence=useRef(0);
  const load = useCallback(async (tk: string) => {
    const request=++sequence.current;
    setError(null);
    try {
      const next = await studentHome(tk);
      if (savedToken() === tk && request===sequence.current) setHome(next);
    } catch (e) {
      if (savedToken() !== tk || request!==sequence.current) return;
      if (e instanceof PortalError && e.kind === 'expired') {
        forgetStudentToken();
        setToken(null);
        setHome(null);
      } else {
        setError(e instanceof PortalError ? e.kind : 'unknown');
      }
    }
  }, []);

  useEffect(() => {
    if (token && !homeworkCodeFromUrl()) void load(token);
  }, [token, load]);
  const hasDaily = home?.homework.some(h=>h.daily && !h.done);
  useEffect(() => {
    if (!token || homeworkCodeFromUrl()) return;
    const refresh = () => void load(token);
    const midnight = (Math.floor((Date.now()+9*3600000)/86400000)+1)*86400000-9*3600000;
    const timer = hasDaily ? window.setTimeout(refresh,midnight-Date.now()+100) : undefined;
    window.addEventListener("pageshow",refresh);
    window.addEventListener('focus',refresh);
    return () => { window.clearTimeout(timer); window.removeEventListener("pageshow",refresh); window.removeEventListener('focus',refresh); };
  },[token,hasDaily,load,home]);

  const homeworkCode = homeworkCodeFromUrl();
  if (!token) return <LoginView homeworkCode={homeworkCode} onDone={setToken} />;
  if (homeworkCode) return (
    <SpeechPreference token={token} beforeRedirect>
      <Navigate to={`/hw/${homeworkCode}`} replace />
    </SpeechPreference>
  );
  return (
    <HomeView
      home={home}
      error={error}
      onRetry={() => void load(token)}
      onLogout={() => {
        void studentLogout(token).catch(() => undefined);
        setHome(null);
        setToken(null);
      }}
    />
  );
}

function LoginView({ homeworkCode, onDone }: { homeworkCode: string; onDone: (token: string) => void }) {
  const { t, i18n } = useTranslation();
  const code = codeFromUrl();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PortalErrorKind | null>(null);
  const ready = name.trim().length > 0 && phone.replace(/\D/g, '').length >= 10;

  async function submit() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await studentLogin(code, name, phone, homeworkCode, remember));
    } catch (e) {
      setError(e instanceof PortalError ? e.kind : 'unknown');
      setBusy(false);
    }
  }

  return (
    <form
      className={`${shell} items-center justify-center gap-4 p-6`}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Brand />
      <h1 className="text-center text-3xl font-bold">{t('studentPortal.loginTitle')}</h1>
      <p className="max-w-xs text-center text-base text-[#5b6580]">{t('studentPortal.loginHint')}</p>
      <label className="flex w-full max-w-xs flex-col gap-1">
        <span className="text-base font-bold">{t('studentPortal.name')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={field} />
      </label>
      <label className="flex w-full max-w-xs flex-col gap-1">
        <span className="text-base font-bold">{t('studentPortal.phone')}</span>
        <input
          value={phone}
          onChange={(e) => setPhone(formatPhone(e.target.value))}
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          placeholder="010-0000-0000"
          className={field}
        />
        <span className="text-sm text-[#5b6580]">{t('studentPortal.phoneHint')}</span>
      </label>
      <label className="flex min-h-11 w-full max-w-xs items-center gap-2 whitespace-nowrap font-bold">
        <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} className="size-5 accent-[#3b5bdb]" />
        {i18n.language.startsWith('en') ? 'Stay signed in on this device' : '이 기기에서 로그인 유지'}
      </label>
      {error && (
        <p className="max-w-xs text-center text-lg text-[#3b5bdb]" role="alert">
          {t(`studentPortal.err_${error}`)}
        </p>
      )}
      <button type="submit" disabled={!ready || busy} className="min-h-14 rounded-full bg-[#3b5bdb] px-10 text-xl font-bold text-white disabled:opacity-40">
        {busy ? t('common.loading') : t('studentPortal.login')}
      </button>
    </form>
  );
}

function HomeView({
  home,
  error,
  onRetry,
  onLogout,
}: {
  home: PortalHome | null;
  error: PortalErrorKind | null;
  onRetry: () => void;
  onLogout: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const tab = params.get('tab');
  const section = tab === 'history' || tab === 'study' || tab === 'calendar' ? tab : 'homework';
  function setSection(tab: 'homework' | 'history' | 'study' | 'calendar') {
    if (section === tab && !params.has('practice')) return;
    const isBack = tab === 'homework' && section === 'history' && location.state?.fromHomework;
    if (isBack) { navigate(-1); return; }
    const next = new URLSearchParams(params);
    next.delete('practice');
    if (tab === 'homework') next.delete('tab'); else next.set('tab', tab);
    setParams(next, {state: {fromHomework: tab === 'history' && section === 'homework'}});
  }
  const [hasWordProject, setHasWordProject] = useState<boolean | null>(null);
  const history = section === 'history';
  const grammar = useGrammarPortalAssignments(home && !error ? savedToken() : null);
  const canLoadTransfer = home && !error && home.features?.homework !== false && home.features?.solo !== false
    && home.lessons?.some(lesson => !lesson.kind || lesson.kind === 'lesson');
  const transferToken = canLoadTransfer ? savedToken() : null;
  const [transfer, setTransfer] = useState<TransferState[]>([]);
  const [transferError, setTransferError] = useState(false);
  const [transferRefresh, setTransferRefresh] = useState(0);
  useEffect(() => {
    if (!transferToken) return;
    let active = true;
    void listTransferHomework(transferToken).then(rows => { if (active) setTransfer(rows); }, () => { if (active) setTransferError(true); });
    return () => { active = false; };
  }, [transferToken, transferRefresh]);
  if (error) {
    return (
      <div className={`${shell} items-center justify-center gap-4 p-6 text-center`}>
        <Brand />
        <p className="text-xl font-bold">{t(`studentPortal.err_${error}`)}</p>
        <button type="button" onClick={onRetry} className="min-h-12 rounded-full bg-[#3b5bdb] px-8 text-lg font-bold text-white">
          {t('studentPortal.retry')}
        </button>
      </div>
    );
  }
  if (!home) return <div className={`${shell} items-center justify-center text-lg text-[#5b6580]`}>{t('common.loading')}</div>;

  const soloClosed = home.features?.solo === false;
  const hwClosed = home.features?.homework === false;
  const grammarSolo = soloClosed ? [] : grammar.rows.filter(row => row.mode === 'individual');
  const grammarHomework = soloClosed || hwClosed ? [] : grammar.rows.filter(row => row.mode === 'homework' && (row.status === 'finished') === history);
  const isAdaptiveHomework = (lesson: PortalHome['lessons'][number]) => lesson.kind==='homework' && lesson.learning_path;
  const lessons = (home.lessons ?? []).filter(l=>!isAdaptiveHomework(l));
  const adaptive = hwClosed||soloClosed?[]:(home.lessons ?? []).filter(lesson => isAdaptiveHomework(lesson) && lesson.done === history);
  const firstOpenId = lessons.find((l) => !l.done && !l.path_waiting)?.id ?? null;
  const en=i18n.language.startsWith('en');
  const assignments = hwClosed ? [] : home.homework.filter(h => (h.done || !!(h.vocabulary && h.daily?.expired)) === history && (h.done || h.vocabulary || !h.daily?.expired));
  if (history) assignments.sort((a, b) => (b.finished_at ? Date.parse(b.finished_at) : 0) - (a.finished_at ? Date.parse(a.finished_at) : 0));
  const transferRows = transfer.filter(row => row.done === history);
  return (
    <div className={`${shell} gap-4 pb-[calc(5rem+env(safe-area-inset-bottom))]`}
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)', paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))', paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))' }}>
      <StudentHeader home={home} onLogout={onLogout}/>

      {!hwClosed && <SpeechPreference token={savedToken()} />}
      {section === 'homework' && !hwClosed && savedToken() && <StudentHomeworkPush token={savedToken()!} en={en} />}
      {grammar.error && <div role="status" className="mx-auto w-full max-w-xl">
        문법 목록을 불러오지 못했어요. <button type="button" onClick={grammar.retry} className="underline">다시 시도</button>
      </div>}

      {section === 'study' && savedToken() && <StudentStudyCards en={en} token={savedToken()!} />}
      {section === 'study' && !soloClosed && !isStudyDetail(params.get('practice')) && <section className="mx-auto w-full max-w-xl rounded-3xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-5">
        <h2 className="mb-1 flex items-center gap-2 text-xl font-bold">
          <span className="material-symbols-outlined text-[24px] text-[#3b5bdb]">school</span>
          {t('studentPortal.todayLesson')}
        </h2>
        {lessons.length === 0 && !grammarSolo.length && <p className="text-base text-[#5b6580]">{t('studentPortal.todayLessonEmpty')}</p>}
        <ul className="mt-3 flex flex-col gap-3">
          <GrammarPortalLinks rows={grammarSolo} />
          {lessons.map((l) => (
            <li key={l.id}>
              {l.id === firstOpenId && <div className="mb-1 text-base font-bold text-[#3b5bdb]">{t('studentPortal.todayPick')}</div>}
              <a
                href={`/s/lesson/${l.id}`}
                className={`flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 ${l.done || l.path_waiting ? 'bg-white shadow-sm ring-1 ring-[#eadfc5] text-[#5b6580]' : 'bg-[#3b5bdb] text-white'}`}
              >
                <span className="material-symbols-outlined text-[28px]">{l.done ? 'task_alt' : l.path_waiting ? 'event' : 'play_circle'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xl font-bold">
                    {l.kind === 'homework' && <span className="mr-2 rounded-full bg-deep-navy/80 px-2 py-0.5 align-middle text-sm text-white">{t('studentPortal.homeworkTag')}</span>}
                    {l.name}
                  </span>
                  <span className="block text-sm opacity-75">
                    {l.path_waiting ? `${l.path_starts_at ? (en ? 'Opens' : '시작 예정') : t('studentPortal.pathTodayComplete', { defaultValue: '오늘 학습 완료 · 다음 확인' })} ${l.path_due_at ? new Date(l.path_due_at).toLocaleDateString(undefined,{timeZone:'Asia/Seoul'}) : ''}` : l.learning_path && !l.done ? t('studentPortal.pathLearning', { defaultValue: '필요한 학습과 복습 확인을 이어가요' }) : l.done ? t('studentPortal.lessonDone') : l.progress > 0 ? t('studentPortal.lessonProgress', { progress: l.progress, total: l.total }) : t('studentPortal.lessonMinutes', { n: l.minutes })}
                  </span>
                </span>
                <span className="text-base font-bold">{l.path_waiting ? t('studentPortal.pathSchedule', { defaultValue: '일정 보기' }) : l.done ? t('studentPortal.again') : l.progress > 0 ? t('studentPortal.continue') : t('studentPortal.start')}</span>
              </a>
            </li>
          ))}
        </ul>
        {savedToken() && <ReviewSection token={savedToken()!} />}
        {!hwClosed && savedToken() && <WordMemoryPortalLinks token={savedToken()!} />}
      </section>}

      {section === 'calendar' && home.points && <section className="mx-auto w-full max-w-xl rounded-2xl bg-sky-50 p-5">
        <h2 className="text-lg font-bold">{en ? 'My points' : '내 포인트'}</h2>
        <p className="mt-1 text-2xl font-bold">{home.points.balance.toLocaleString()} {home.points.unit}</p>
      </section>}
      {section === 'calendar' && savedToken() && <StudentStampCalendar token={savedToken() as string} />}

      {(section === 'homework' || history) && <section className="mx-auto w-full max-w-xl rounded-3xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-5">
        <HomeworkHeading history={history} en={en}/>
        {hwClosed && <p className="text-base text-[#5b6580]">{t('studentPortal.featureClosed')}</p>}
        {!hwClosed && (history || hasWordProject === false) && assignments.length === 0 && adaptive.length === 0 && !grammarHomework.length && !(transferToken && (transferRows.length || transferError)) && <p className="text-base text-[#5b6580]">{history ? (en ? 'Completed homework will appear here.' : '숙제를 끝내면 여기에 모여요.') : (en ? 'No homework today.' : '오늘 할 숙제가 없어요.')}</p>}
        {transferToken && transferError && <p role="status" className="mb-2 text-sm">
          카이유 숙제를 불러오지 못했어요. <button className="underline" type="button" onClick={() => { setTransferError(false); setTransferRefresh(value => value + 1); }}>다시 시도</button>
        </p>}
        <ul className="flex flex-col gap-3">
          {transferToken && transferRows.map(row => <li key={row.assignment_id}>
            <CaillouHomeworkCard state={row} act={async (action, answer) => {
              const next = await actOnTransferHomework(transferToken, row.assignment_id, action, answer);
              setTransfer(current => current.map(item => item.assignment_id === next.assignment_id ? next : item));
            }} />
          </li>)}
          <GrammarPortalLinks rows={grammarHomework} />
          {adaptive.map(h=><li key={h.id}>
            <a href={`/s/homework/${h.id}`} className={`flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 ${h.done||h.path_waiting?'bg-white shadow-sm ring-1 ring-[#eadfc5] text-[#5b6580]':'bg-[#3b5bdb] text-white'}`}>
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">{h.done?'task_alt':h.path_waiting?'event':'play_circle'}</span>
              <span className="min-w-0 flex-1"><span className="block break-words text-lg font-bold">{h.name}</span><span className="block text-sm opacity-80">{h.done?(en?'Planned reviews complete':'계획한 복습 확인 완료'):h.path_waiting?(h.path_starts_at?(en?'Opens ':'시작 예정 '):(en?'Today’s homework complete · Next check ':'오늘 숙제 완료 · 다음 확인 '))+(h.path_due_at?new Date(h.path_due_at).toLocaleDateString(undefined,{timeZone:'Asia/Seoul'}):''):h.path_first_completed?(en?'Review available':'복습 확인할 차례예요'):(en?'Learn and practise the words you need':'필요한 단어를 배우고 연습해요')}</span>
              {!h.path_first_completed&&h.due_at&&<span className="block text-sm opacity-80">{en?'Initial deadline: ':'첫 학습 기한: '}{new Date(h.due_at).toLocaleString(undefined,{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})}</span>}</span>
              <span className="shrink-0 font-bold">{h.done?(en?'View':'보기'):h.path_waiting?t('studentPortal.pathSchedule',{defaultValue:'일정 보기'}):h.path_first_completed?(en?'Review':'복습하기'):t('studentPortal.start')}</span>
            </a>
          </li>)}
          {assignments.map(h=><StudentAssignment key={h.access} h={h} history={history} en={en}/>)}
        </ul>
      </section>}
      {section === 'homework' && savedToken() && !hwClosed && <WordMemoryPortalLinks token={savedToken() as string} onAvailability={setHasWordProject} />}
      {(section === 'homework' || history) && <button type="button" onClick={() => setSection(history ? 'homework' : 'history')} className="mx-auto min-h-12 w-full max-w-xl rounded-2xl border border-sky-200 bg-white font-bold text-blue-800">
        {history ? (en ? 'Today’s homework' : '오늘 할 숙제') : (en ? 'Completed homework' : '완료한 숙제')}
      </button>}
      {savedToken() && <ClassNoticeBanner load={() => studentNotice(savedToken() as string)} />}
      <StudentNav section={section} en={en} setSection={setSection}/>
    </div>
  );
}
