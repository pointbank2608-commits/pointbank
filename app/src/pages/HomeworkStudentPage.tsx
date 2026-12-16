import { prepareCards } from '../components/homework/listeningAudio';
import { SpeechPreference } from '../components/homework/SpeechPreference';
import { hwChoiceReview, hwRedo } from '../lib/homework/studentApi';
import VocabularyProgress from '../components/homework/VocabularyProgress';
import { hwSpellingHint } from '../lib/homework/studentApi';
import '../i18n/materialHomeworkLocales';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import HomeworkRunner from '../components/homework/HomeworkRunner';
import CompletedHomework from '../components/homework/CompletedHomework';
import ClassNoticeBanner from '../components/solo/ClassNoticeBanner';
import { useToast } from '../context/ToastContext';
import { hwNotice } from '../lib/soloChat';
import { answerKey, type AnswerResult, type RunnerApi, type SaveState } from '../components/homework/runnerTypes';
import { forgetStudentToken, PortalError, savedToken } from '../lib/studentPortal';
import { uploadRecording } from '../lib/homework/blockApi';
import {
  enqueue,
  commitRecording,
  flush,
  forgetToken,
  HwError,
  hwFinish,
  hwDailyRoll,
  hwShortResume,
  saveToken,
  hwOpenPersonal,
  hwOpenFromPortal,
  hwState,
  syncHomeworkAnswers,
  hwWatchReport,
  hwWatchState,
  pendingCount,
  pendingOps,
  readToken,
} from '../lib/homework/studentApi';
import type { HwErrorKind, HwStudentState } from '../lib/homework/types';

type Screen =
  | { k: 'loading' }
  | { k: 'play'; token: string; state: HwStudentState }
  | { k: 'error'; kind: HwErrorKind; retry?: () => void };

const shell = 'flex min-h-[100dvh] flex-col bg-white text-[#1c2742]';

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));

const kindOf = (e: unknown): HwErrorKind => (e instanceof HwError ? e.kind : 'unknown');

/**
 * 학생 숙제(Classbank Student) — 학생 포털(/s)에서 숙제 목록의 개인 링크(/hw/p/:access)로 열린다.
 * 공유 숙제 번호는 학생 포털 세션을 통해 확인하고, 필요하면 같은 숙제로 돌아오는 로그인 링크로 연결한다.
 * 채점은 서버가 하고, 답은 이 기기에 먼저 적어 둔 뒤 보낸다(인터넷이 끊겨도 이어서, 다시 연결되면 자동 전송).
 * 학생 이름·id 는 URL 에 넣지 않는다.
 */
export default function HomeworkStudentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const fromCompleted = useLocation().state?.fromCompleted === true;
  const { code = '', access = '' } = useParams();
  const [screen, setScreen] = useState<Screen>({ k: 'loading' });

  const enter = useCallback(async (tok: string) => {
    let s = await hwState(tok);
    if (s.daily?.renew) {
      tok = await hwDailyRoll(tok);
      saveToken(code,tok);
      s = await hwState(tok);
    }
    if (!s.finished) {
      const done = new Set(s.item_attempts.filter(a => a.finished).map(a => a.item_id));
      let index = s.items.findIndex(item => !done.has(item.id));
      try {
        const last = localStorage.getItem('classbank.hw.position.' + tok);
        const resume = s.items.findIndex(item => item.id === last && !done.has(item.id));
        if (resume >= 0) index = resume;
      } catch { /* Optional device bookmark. */ }
      if (index >= 0) prepareCards(s.items[index].config.block, s.items[index+1]?.config.block);
    }
    setScreen({ k: 'play', token: tok, state: s });
  }, [code]);

  const start = useCallback(async () => {
    setScreen({ k: 'loading' });
    // 개인 링크: 열쇠를 받아 반 숙제 주소로 옮긴다(개인 열쇠가 주소창에 남지 않게)
    if (access) {
      try {
        const r = await hwOpenPersonal(access, savedToken());
        if (r.requires_login) {
          navigate(`/s?hw=${encodeURIComponent(r.code)}`, { replace: true });
          return;
        }
        navigate(`/hw/${r.code}`, { replace: true, state: {fromCompleted} });
      } catch (e) {
        const k = kindOf(e);
        setScreen({ k: 'error', kind: k, retry: k === 'network' ? () => void start() : undefined });
      }
      return;
    }
    if (!code) {
      navigate('/s', { replace: true });
      return;
    }
    const saved = savedToken() ? null : readToken(code);
    if (saved) {
      try {
        try {
          await enter(saved);
        } catch (e) {
          if (kindOf(e) !== 'not_found') throw e;
          const next = await hwShortResume(saved);
          if (!next) throw e;
          saveToken(code, next);
          await enter(next);
        }
        return;
      } catch (e) {
        const k = kindOf(e);
        if (k === 'network' || k === 'closed' || k === 'past_due') {
          setScreen({ k: 'error', kind: k, retry: k === 'network' ? () => void start() : undefined });
          return;
        }
        forgetToken(code);
      }
    }
    if (!/^\d{6}$/.test(code)) {
      setScreen({ k: 'error', kind: 'not_found' });
      return;
    }
    const portalToken = savedToken();
    if (portalToken) {
      try {
        await enter(await hwOpenFromPortal(portalToken, code));
        return;
      } catch (e) {
        if (e instanceof PortalError && e.kind === 'expired') {
          forgetStudentToken();
        } else {
          const kind = kindOf(e);
          setScreen({ k: 'error', kind, retry: kind === 'network' ? () => void start() : undefined });
          return;
        }
      }
    }
    navigate(`/s?hw=${encodeURIComponent(code)}`, { replace: true });
  }, [access, code, enter, fromCompleted, navigate]);

  useEffect(() => {
    void start();
  }, [start]);

  const practiceDay = screen.k==='play' ? screen.state.daily?.day ?? screen.state.watchDay?.day : undefined;
  const watchClock=screen.k==='play' ? screen.state.watchDay?.serverTime : undefined;
  useEffect(() => {
    if (!practiceDay) return;
    const midnight = Date.parse(practiceDay+'T00:00:00+09:00')+86400000;
    const remaining = midnight-(watchClock ? Date.parse(watchClock) : Date.now());
    const refreshAt = Date.now()+remaining;
    const refresh = () => {
      if (Date.now() >= refreshAt) void start();
    };
    const timer=window.setTimeout(refresh,Math.max(0,remaining+100));
    window.addEventListener('focus',refresh);
    return () => {window.clearTimeout(timer);window.removeEventListener('focus',refresh);};
  },[practiceDay,watchClock,start]);

  if (screen.k === 'loading') return <div className={`${shell} items-center justify-center text-lg text-[#5b6580]`}>{t('studentHw.loading')}</div>;
  if (screen.k === 'error') return <ErrorScreen kind={screen.kind} onRetry={screen.retry} onHome={() => navigate('/hw')} />;
  if (screen.state.finished && (fromCompleted || !screen.state.watchDay?.receipt)) return <div className={shell}><CompletedHomework token={screen.token} state={screen.state} onHome={() => fromCompleted ? navigate(-1) : navigate('/s?tab=history', {replace:true})} /></div>;
  if (screen.state.daily?.done) return <div className={shell+' items-center justify-center gap-4 p-6 text-center'}>
    <h1 className="text-3xl font-bold">{t('materialHomework:todayComplete',{defaultValue:'오늘 완료'})}</h1>
    <p>{t('materialHomework:tomorrow',{defaultValue:'오늘 분량을 마쳤어요. 내일 이 숙제에서 이어서 연습해요.'})}</p>
    <button type="button" className="min-h-12 rounded-full bg-primary px-6 font-bold text-white" onClick={()=>navigate('/s',{replace:true})}>{t('materialHomework:portalHome',{defaultValue:'학생 홈으로'})}</button>
  </div>;
  return (
    <PlayScreen
      key={screen.token+(practiceDay??'')}
      token={screen.token}
      state={screen.state}
      onNextRound={async next => { saveToken(code, next); await enter(next); }}
      onFatal={(kind) => setScreen({ k: 'error', kind, retry: kind === 'network' ? () => void start() : undefined })}
      onHome={savedToken() ? () => navigate('/s') : undefined}
    />
  );
}

/* ---------- 오류 화면 ---------- */

const ERROR_ICON: Record<HwErrorKind, string> = {
  not_found: 'search_off',
  feature_closed: 'lock_clock',
  closed: 'lock',
  past_due: 'event_busy',
  bad_login: 'person_off',
  locked: 'hourglass_top',
  network: 'wifi_off',
  incomplete: 'pending',
  unknown: 'error',
};

function ErrorScreen({ kind, onRetry, onHome }: { kind: HwErrorKind; onRetry?: () => void; onHome: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={`${shell} items-center justify-center gap-4 p-6 text-center`} role="alert">
      <span className="material-symbols-outlined text-[64px] text-[#3b5bdb]">{ERROR_ICON[kind]}</span>
      <p className="max-w-sm text-2xl font-bold">{t(`studentHw.err_${kind}`)}</p>
      <p className="max-w-sm text-base text-[#5b6580]">{t(`studentHw.errHelp_${kind}`)}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="min-h-14 rounded-full bg-[#3b5bdb] px-10 text-lg font-bold text-white">
          {t('studentHw.tryAgain')}
        </button>
      )}
      <button type="button" onClick={onHome} className="min-h-12 rounded-full bg-[#efe8d4] px-8 text-base font-bold">
        {t('studentHw.otherCode')}
      </button>
    </div>
  );
}

/* ---------- 푸는 화면 ---------- */

function PlayScreen({ token, state, onFatal, onHome, onNextRound }: { token: string; state: HwStudentState; onFatal: (k: HwErrorKind) => void; onHome?: () => void; onNextRound: (token: string) => Promise<void> }) {
  const { t, i18n } = useTranslation();
  const { notify } = useToast();
  const shownReceipts = useRef(new Set<string>());
  const [saveState, setSaveState] = useState<SaveState>(() => (pendingCount(token) ? 'offline' : 'saved'));
  const finishedRef = useRef(state.finished);

  const initialAnswers = useMemo(() => {
    const m = new Map<string, AnswerResult>();
    for (const a of state.answers) m.set(answerKey(a.item_id, a.q_index), { correct: a.correct, answer: a.answer });
    // 아직 못 보낸 답도 "낸 답"으로(같은 문제를 두 번 묻지 않게)
    for (const op of pendingOps(token)) if (op.op === 'submit' && !m.has(answerKey(op.itemId, op.qIndex))) m.set(answerKey(op.itemId, op.qIndex), { correct: null, answer: null });
    return m;
  }, [state, token]);
  const finishedItems = useMemo(() => new Set([...state.item_attempts.filter((x) => x.finished).map((x) => x.item_id), ...(state.watchDay?.capped ?? [])]), [state]);
  const shadowLinesDone = useMemo(() => new Map(state.item_attempts.map((x) => [x.item_id, x.meta?.lines ?? 0])), [state]);

  const syncState = useCallback(() => setSaveState(pendingCount(token) ? (navigator.onLine === false ? 'offline' : 'saving') : 'saved'), [token]);

  // 다시 연결되면, 또 밀린 게 있으면 15초마다 보낸다
  useEffect(() => {
    const retry = async () => {
      if (!pendingCount(token)) return;
      setSaveState('saving');
      const r = await flush(token);
      if (!r.ok && r.error && r.error.kind !== 'network' && !finishedRef.current) onFatal(r.error.kind);
      setSaveState(r.ok ? 'saved' : 'offline');
    };
    const onOnline = () => void retry();
    const onOffline = () => pendingCount(token) && setSaveState('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const id = window.setInterval(() => void retry(), 15000);
    void retry();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(id);
    };
  }, [token, onFatal]);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T> => {
      setSaveState('saving');
      try {
        const r = await fn();
        syncState();
        return r;
      } catch (e) {
        const k = kindOf(e);
        setSaveState('error');
        if (!finishedRef.current && k !== 'network') onFatal(k);
        throw e;
      }
    },
    [onFatal, syncState],
  );

  const api = useMemo<RunnerApi>(
    () => ({
      cacheScope: token,
      review:(...args)=>hwChoiceReview(token,...args),
      redo:(revision,parts)=>hwRedo(token,revision,parts),
      syncAnswers: ()=>run(async()=>{
        const rows=await syncHomeworkAnswers(token);
        return new Map(rows.map(a=>[answerKey(a.item_id,a.q_index),{correct:a.correct,answer:a.answer}]));
      }),
      spellingHint: (item,index,level) => hwSpellingHint(token,item,index,level),
      sensor: { source: 'homework', credential: token, runs: state.sensor_runs },
      uploadRecording: (itemId, blob, duration) => uploadRecording(token, itemId, blob, duration),
      submit: (itemId, qIndex, response, ms) =>
        run(async () => {
          const r = await enqueue(token, { op: 'submit', runId: state.sensor_runs?.[itemId], clientId: newId(), itemId, qIndex, response, ms });
          if (r === 'queued' || !r) return { correct: null, answer: null };
          return { correct: r.correct, answer: r.answer };
        }),
      progress: async (itemId, event, meta) => {
        if (event === 'item_complete' && (typeof meta.recording === 'string' || meta.speechSkipped === true)) {
          setSaveState('saving');
          try {
            await commitRecording(token, itemId, meta, typeof meta.submission === 'string' ? meta.submission : newId());
            syncState();
          } catch (error) {
            setSaveState('error');
            throw error;
          }
          return;
        }
        await run(async () => {
          await enqueue(token, { op: 'progress', clientId: newId(), itemId, event, meta });
        });
      },
      // 시청 기록은 5초마다 가는 작은 호출이라 저장 상태 표시(run)에 올리지 않는다
      watch: {
        report: async (itemId, viewKey, durationSec, watchedSec) => {
          const receipt = await hwWatchReport(token, itemId, viewKey, durationSec, watchedSec);
          if (receipt.stamped && !shownReceipts.current.has(viewKey)) {
            shownReceipts.current.add(viewKey);
            const title = state.items.find(item=>item.id===itemId)?.title ?? '';
            const stamp = i18n.language.startsWith('en') ? '1 viewing stamp earned' : '시청 스탬프 1개 적립';
            notify(`${title} · ${receipt.views}/${receipt.target} · ${stamp}`);
          }
          return receipt;
        },
        state: () => hwWatchState(token),
      },
      finish: async () => {
        setSaveState('saving');
        try {
          const r = await hwFinish(token, !!state.shortRepeat, state.watchDay?.day);
          if ('today_done' in r) {
            await onNextRound(token);
            return {nextRound:true};
          }
          if ('next_token' in r) {
            await onNextRound(r.next_token);
            return { nextRound: true };
          }
          finishedRef.current = true;
          setSaveState('saved');
          const s = await hwState(token).catch(() => null);
          const answers = s ? new Map(s.answers.map((a) => [answerKey(a.item_id, a.q_index), { correct: a.correct, answer: a.answer } as AnswerResult])) : undefined;
          return { ...r, answers };
        } catch (e) {
          const k = kindOf(e);
          setSaveState(k === 'network' ? 'offline' : 'error');
          if (k !== 'network' && k !== 'incomplete' && !finishedRef.current) onFatal(k);
          throw e;
        }
      },
    }),
    [token, run, onFatal, onNextRound, state.shortRepeat, state.watchDay, state.sensor_runs, state.items, notify, i18n],
  );

  return (
    <div className={shell}>
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
        <div className="px-4 pt-3">
          <ClassNoticeBanner load={() => hwNotice(token)} />
          {state.vocabulary && <VocabularyProgress progress={state.vocabulary} ended={state.finished} en={i18n.language.startsWith('en')}/> }
          {state.shortRepeat && <aside className="rounded-xl bg-white p-3 text-center">
            <strong>{t('wordMemory.roundStatus', state.shortRepeat)}</strong>
            {state.shortRepeat.threshold !== null && <p>{t('wordMemory.passAbove', { threshold: state.shortRepeat.threshold })}</p>}
            {state.shortRepeat.lastScore !== null && <p>{t('wordMemory.lastRoundScore', { score: state.shortRepeat.lastScore, total: state.shortRepeat.lastTotal })}</p>}
          </aside>}
        </div>
        <SpeechPreference token={savedToken()} homework={token}>
        <HomeworkRunner
          startImmediately
          title={state.title}
          studentName={state.name}
          items={state.items}
          initialAnswers={initialAnswers}
          initialMeta={state.item_attempts}
          reviewRound={state.daily?.day??String(state.shortRepeat?.round??1)}
          watchDay={state.watchDay}
          finishedItems={finishedItems}
          shadowLinesDone={shadowLinesDone}
          alreadyFinished={state.finished}
          api={api}
          saveState={saveState}
          onHome={onHome ?? (state.watchDay ? () => window.location.assign('/s') : undefined)}
        />
        </SpeechPreference>
      </div>
    </div>
  );
}
