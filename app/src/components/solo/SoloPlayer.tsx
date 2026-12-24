import { FocusBoard } from '../grammar/focus/FocusBoard';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import PagedWorkshopStage from '../grammar/PagedWorkshopStage';
import { CAILLOU_VIDEO_ID } from '../../lib/caillouVideoCourse';
import SoloGameStep from './SoloGameStep';
import SoloReviewGame from './SoloReviewGame';
import type { SensorContext } from '../../lib/learningSensors/core';
import { useLearningActivity } from '../../lib/learningSensors/useLearningActivity';
import type { GameCheckState, GameCheckAnswer, GameCheckSummary } from '../../lib/gameLearning';
import { speak } from '../../lib/speech';
import { hasPhoneme, playPhoneme, stopPhoneme } from '../../lib/phonicsPhonemes';
import { useYoutubeSegment } from '../../lib/useYoutubeSegment';
import RainbowSpeaking from '../rainbow/RainbowSpeaking';
import RainbowStructure from '../rainbow/RainbowStructure';
import { COMMON_SFX, playSfx } from '../../lib/gameSfx';
import { POS_HINT_KO, posFromKo, RAINBOW_THEME, SPEAKING_ITEMS, STRUCTURE_ITEMS, type StructureItem } from '../../lib/rainbow';
import type { SoloClip, SoloPass, SoloPublicStep } from '../../lib/soloLessons';
import type { ClassNotice } from '../../lib/soloChat';
import ClassNoticeBanner from './ClassNoticeBanner';
import type { TestResult } from '../../lib/soloTest';
import { applyFixEdits, fixTokens } from '../../lib/grammarBlocks';
import { checkCondition, looseNorm } from '../../lib/soloLessons';
import SoloTestRunner from './SoloTestRunner';
import SoloPracticeGame from './SoloPracticeGame';
import SoloSourceVideo from './SoloSourceVideo';

/**
 * 개별수업 플레이어 — 화면이 선생님이 되어 한 단계씩 이끈다. 학생 화면(/s/lesson)과 선생님 미리보기가 같이 쓴다.
 * 채점·기록은 api 가 한다(학생: 서버, 미리보기: 이 브라우저 안).
 *  - 고르기: 한 번 틀리면 "다시 해 볼까요?"(틀린 보기는 흐려짐), 두 번 틀리면 정답을 알려 준다.
 *  - 쓰기·문장 배열: 한 번 틀리면 힌트(첫 글자·글자 수), 두 번 틀리면 정답을 알려 준다.
 *  - "모르겠어요": 정답을 알려 주고 넘어간다(선생님 현황에 막힌 단계로 보인다).
 */
export interface SoloPlayerApi {
  sensor?: SensorContext;
  /** 답 내기 → 맞았는지 */
  answer(step: number, value: string): Promise<boolean | { ok: boolean; model?: string | null }>;
  /** 단계를 끝냈다고 알리기(모르겠어요면 unsure) → 정답 글자(모르겠어요일 때) */
  advance(step: number, unsure: boolean): Promise<{ answer: string | null }>;
  /** 두 번 틀린 뒤 정답 보기 */
  reveal(step: number): Promise<string | null>;
  /** 따라 부른 녹음 보내기(보호자 동의가 있는 학생만) — 실패하면 false */
  record?(step: number, blob: Blob, seconds: number, sub?: number): Promise<boolean>;
  /** 시험 블록 답안을 한 번에 내고 채점 결과 받기 */
  submitTest(step: number, answers: (string | null)[]): Promise<TestResult>;
  /** 시험에서 틀린 문제만 다시 풀기(복습 수업으로) — 없으면 버튼이 안 보인다 */
  retryTest?(step: number, wrong: number[]): Promise<void>;
  /** 게임 단계가 쓰는 선생님의 게임 템플릿(069) — 못 읽으면 null */
  gameTemplate?(templateId: string): Promise<{ game_type: string; name: string; items: unknown[]; config: Record<string, unknown> } | null>;
  gameCheckOpen?(step: number): Promise<GameCheckState>;
  gameCheckAnswer?(step: number, question: number, value: string, request: string): Promise<GameCheckAnswer>;
}

type Phase = 'ask' | 'right' | 'wrong1' | 'shown';

const btn = 'min-h-14 rounded-2xl px-5 text-xl font-bold [touch-action:manipulation] disabled:opacity-40';
const CHOICE = ['pickWord', 'pickMeaning', 'listenPick', 'fillBlank', 'translatePick', 'pickCorrect', 'lyricBlank', 'sayPick', 'pickPos'];
/** 문장에서 낱말(첫 번째로 나오는 것)을 노랗게 표시 */
function highlightWord(sentence: string, word: string) {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`\\b${esc}\\b`, 'i').exec(sentence);
  if (!m) return sentence;
  return (
    <>
      {sentence.slice(0, m.index)}
      <span className="rounded-lg bg-[#3b5bdb] px-2 text-white">{m[0]}</span>
      {sentence.slice(m.index + m[0].length)}
    </>
  );
}

/** 낱말의 품사(명사·동사 …) — 색은 무지개 문법의 품사색과 같다. 어휘를 알아도 품사를 모르면 쓰지 못하므로 만날 때 같이 알려 준다. */
function PosBadge({ pos }: { pos: string }) {
  const c = RAINBOW_THEME.pos[posFromKo(pos) ?? 'other'];
  const hint = POS_HINT_KO[pos];
  return (
    <div className="flex flex-col items-center gap-1">
      <span
        className="rounded-full px-5 py-1 text-xl font-bold text-deep-navy"
        style={{ background: c?.bg ?? '#E5E7EB', borderBottom: `3px solid ${c?.line ?? '#9CA3AF'}` }}
      >
        {pos}
      </span>
      {hint && <span className="text-base text-[#5b6580]">{hint}</span>}
    </div>
  );
}

/** 그룹 합격선·다시 풀기에서 점수로 치는 문제(조건 영작은 뜻을 서버가 못 가려서 뺀다) */
const GRADED = ['pickWord', 'pickMeaning', 'listenPick', 'fillBlank', 'translatePick', 'pickCorrect', 'lyricBlank', 'sayPick', 'pickPos', 'spell', 'typeWord', 'dictation', 'unscramble', 'gapType', 'lineOrder', 'fixError', 'orderWrite'];
/** 강의 카드처럼 "읽고 넘기는" 단계 — 이전 카드로 돌아갈 수 있다 */
const CARD_TYPES = ['rule', 'example', 'meet'];
/** 이만큼 지난 뒤 다음 그룹이 시작될 때 쉬는 화면을 보여 준다 */
const BREAK_AFTER_MS = 8 * 60 * 1000;
const isStage = (steps: SoloPublicStep[], i: number): boolean => i > 0 && steps[i].t === 'intro' && /^\d+\.\s/.test((steps[i] as { title: string }).title);
const QUESTION = [...CHOICE, 'spell', 'typeWord', 'dictation', 'unscramble', 'gapType', 'lineOrder', 'fixError', 'orderWrite', 'condWrite'];

/**
 * 큰 화면(전자칠판·데스크톱)에서는 수업 화면이 위쪽 구석에 작게 붙어 비어 보이므로, 화면 크기에 맞춰 글자·버튼·그림을 같이 키운다.
 * 폭 640px·높이 약 700px 정도를 한 화면 기준으로 보고 최대 1.7배까지만 키운다(작은 화면은 그대로 1배).
 */
function useStageZoom(): number {
  const calc = () => {
    if (typeof window === 'undefined') return 1;
    const z = Math.min(window.innerWidth / 640, (window.innerHeight - 80) / 620);
    return Math.round(Math.max(1, Math.min(1.7, z)) * 20) / 20;
  };
  const [zoom, setZoom] = useState(calc);
  useEffect(() => {
    const on = () => setZoom(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return zoom;
}

export default function SoloPlayer({
  steps,
  startAt = 0,
  api,
  onExit,
  preview = false,
  canRecord = false,
  finishExtra,
  onHelp,
  onHelpDone,
  headerExtra,
  noticeLoader,
  history,
}: {
  steps: SoloPublicStep[];
  startAt?: number;
  api: SoloPlayerApi;
  onExit: () => void;
  preview?: boolean;
  /** 이 학생의 녹음을 서버에 보관해도 되는지(보호자 동의) */
  canRecord?: boolean;
  /** 끝 화면 아래에 더 보여 줄 것(다시 배우기·숙제 안내) */
  finishExtra?: ReactNode;
  /** "선생님 도와주세요" — 주면 위쪽에 버튼이 보인다(학생 화면만) */
  onHelp?: (step: number) => Promise<void>;
  /** 선생님이 와서 알려 준 뒤 학생이 "도와줬어요"를 누를 때 — 서버의 도움 요청도 같이 닫는다 */
  onHelpDone?: () => Promise<void>;
  /** 위쪽 줄 도움 버튼 옆에 붙는 것(선생님 채팅 버튼 등) */
  headerExtra?: ReactNode;
  /** 반 전체 공지를 읽는 함수(학생 화면만) — 주면 위쪽에 공지 띠가 뜬다 */
  noticeLoader?: () => Promise<ClassNotice | null>;
  history?: { last: number; move: (step: number) => void };
}) {
  const { t } = useTranslation();
  const [idx, setIdx] = useState(() => Math.min(startAt, Math.max(0, steps.length - 1)));
  const [historyAt, setHistoryAt] = useState<number | null>(null);
  const [hintRequest, setHintRequest] = useState(0);
  const [phase, setPhase] = useState<Phase>('ask');
  const [wrong, setWrong] = useState<number[]>([]);
  const [shownAnswer, setShownAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(startAt >= steps.length && steps.length > 0);
  const [stats, setStats] = useState({ right: 0, unsure: 0 });
  const [gameResults,setGameResults]=useState<Record<number,GameCheckSummary>>({});
  /** 틀렸거나 "모르겠어요"를 누른 단계 번호 — 끝 화면에서 다시 볼 것으로 보여 준다 */
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const markMissed = (i: number) => setMissed((cur) => (cur.has(i) ? cur : new Set(cur).add(i)));
  /** 시험 블록에서 틀린 낱말(시험은 문제 여러 개가 한 단계라 낱말로 모은다) */
  const [testMissed, setTestMissed] = useState<string[]>([]);
  const markMissedWord = (it: object) => {
    const w = 'word' in it && typeof it.word === 'string' ? it.word.trim() : '';
    if (w) setTestMissed((cur) => (cur.includes(w) ? cur : [...cur, w]));
  };
  const [error, setError] = useState(false);
  const [typed, setTyped] = useState<number[]>([]);
  const [text, setText] = useState('');
  const [heard, setHeard] = useState(false);
  const [showKo, setShowKo] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const attempts = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [helpSent, setHelpSent] = useState(false);
  /** 문제마다 "처음 답이 맞았는지"(다시 풀기에서 처음 답이 맞으면 다시 점수로 친다) — 그룹 합격선과 틀린 것 다시 풀기가 쓴다 */
  const [credit, setCredit] = useState<Record<number, boolean>>({});
  /** 그룹 결과 화면(합격선이 있는 그룹을 끝냈을 때) */
  const [result, setResult] = useState<{ start: number; end: number } | null>(null);
  /** 틀린 것 다시 풀기: 풀 단계 번호 줄과 지금 위치, 끝나면 돌아갈 곳 */
  const [retry, setRetry] = useState<{ queue: number[]; pos: number; back: { start: number; end: number } | null } | null>(null);
  const [nonce, setNonce] = useState(0);
  /** 쉬는 화면: 다음에 들어갈 그룹 나눔 화면의 번호(없으면 null) */
  const [breakNext, setBreakNext] = useState<number | null>(null);
  const lastBreakAt = useRef(Date.now());
  const touchX = useRef<number | null>(null);

  const step = steps[idx];
  const sensor = useLearningActivity(!preview && historyAt === null ? api.sensor : undefined, !finished && result === null && breakNext === null && step ? idx : null);
  const zoom = useStageZoom();
  const videoNavigation = useMemo(() => steps.some(step =>
    (step.t === 'watch' && (step.mode === 'listen' || step.clip.videoId === CAILLOU_VIDEO_ID)) || (step.t === 'lyricBlank' && !!step.afterDialogue)), [steps]);

  // 노래·영상 단계가 쓰는 유튜브 플레이어(수업 하나에 영상 하나) — 한 번만 만들고 구간만 바꿔 튼다
  const videoId = useMemo(() => {
    for (const st of steps) {
      const c = (st as { clip?: SoloClip }).clip;
      if (c?.videoId && !c.captions && !(st.t === 'lyricBlank' && st.audioQuestion) && !(st.t === 'lineSing' && st.originalOnly)) return c.videoId;
    }
    return null;
  }, [steps]);
  const yt = useYoutubeSegment(videoId);
  const clip = (step as { clip?: SoloClip } | undefined)?.clip ?? null;
  const [clipPlaying, setClipPlaying] = useState(false);
  const [sourceError, setSourceError] = useState(false);
  const audioQuestion = step?.t === 'lyricBlank' ? step.audioQuestion : undefined;
  const pronunciationPractice = step?.t === 'lineSing' ? step.practice : undefined;
  const afterDialogue = step?.t === 'lyricBlank' && !!audioQuestion && !!step.afterDialogue;
  const replayingEvidence = afterDialogue && phase === 'wrong1';
  const needsEvidence = !!audioQuestion && (!afterDialogue || replayingEvidence) && !heard;
  const sourceVideo = !!(clip?.mediaUrl || clip?.captions || audioQuestion || (step?.t === 'lineSing' && step.originalOnly));

  async function playClip(c: SoloClip, fallback?: string) {
    setClipPlaying(true);
    try {
      if (yt.ready && !yt.failed) await yt.playSegment(c.start, c.end);
      else if (fallback) speak(fallback);
    } finally {
      setClipPlaying(false);
    }
  }

  // 따라 부르기 녹음(이 기기에서 듣기, 동의가 있으면 서버에도 보관)
  const [mic, setMic] = useState<'unknown' | 'asking' | 'ready' | 'denied' | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'MediaRecorder' in window && typeof navigator.mediaDevices?.getUserMedia === 'function' ? 'unknown' : 'unsupported',
  );
  const [recording, setRecording] = useState(false);
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<'no' | 'yes' | 'fail'>('no');
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const blobRef = useRef<{ blob: Blob; seconds: number } | null>(null);
  const recStartedAt = useRef(0);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    },
    [],
  );
  useEffect(
    () => () => {
      if (clipUrl) URL.revokeObjectURL(clipUrl);
    },
    [clipUrl],
  );

  async function enableMic() {
    setMic('asking');
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMic('ready');
    } catch {
      setMic('denied');
    }
  }

  function toggleRecord(maxSeconds: number) {
    if (recording) {
      recRef.current?.stop();
      return;
    }
    if (!streamRef.current) return;
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(streamRef.current);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      setRecording(false);
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      blobRef.current = { blob, seconds: Math.round(((Date.now() - recStartedAt.current) / 1000) * 10) / 10 };
      setUploaded('no');
      setClipUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
    };
    recRef.current = rec;
    recStartedAt.current = Date.now();
    rec.start();
    setRecording(true);
    window.setTimeout(() => rec.state === 'recording' && rec.stop(), Math.max(5000, maxSeconds * 1000 + 4000));
  }

  /** 한 줄을 다 불렀으면 녹음을 보내고(동의가 있고 서버가 받을 때) 다음으로 */
  async function uploadRecording(sub = 0): Promise<void> {
    const rec = blobRef.current;
    if (rec && canRecord && api.record) {
      const ok = await guard(() => api.record!(idx, rec.blob, rec.seconds, sub));
      setUploaded(ok ? 'yes' : 'fail');
    }
    blobRef.current = null;
    setClipUrl(null);
  }

  async function finishSing() {
    await uploadRecording(0);
    await next();
  }

  /* 끝 낱말부터 지우며 말하기(fadeRead): 라운드마다 가려지는 낱말이 늘고, 마지막은 한국어 뜻만 보고 전체를 말한다 */
  const [round, setRound] = useState(0);
  const [peek, setPeek] = useState(false);
  const fadeWords = useMemo(() => (step && step.t === 'fadeRead' ? step.sentence.split(/\s+/).filter(Boolean) : []), [step]);
  const fadeHidden = useMemo(() => {
    const n = fadeWords.length;
    if (n === 0) return [0];
    const per = Math.max(1, Math.ceil(n / 4));
    const list: number[] = [0];
    for (let h = per; h < n; h += per) list.push(h);
    list.push(n);
    return list;
  }, [fadeWords]);

  // 역할극: 1번 읽기(내 대사도 보임) → 2번 내 대사 숨기고 말하기
  const [rpPass, setRpPass] = useState<1 | 2>(1);
  const [rpTurn, setRpTurn] = useState(0);
  const [rpPeek, setRpPeek] = useState(false);
  // 어법 오류 고치기: 고친 낱말(칸 번호 → 글)과 지금 고치는 칸
  const [fixEdits, setFixEdits] = useState<Record<number, string>>({});
  const [fixOpen, setFixOpen] = useState<number | null>(null);
  // 조건 영작을 맞혔을 때 서버가 돌려준 예시 답
  const [modelNote, setModelNote] = useState<string | null>(null);

  // 새 단계로 올 때: 상태 비우고, 소리 나는 단계는 자동으로 읽어 준다
  useEffect(() => {
    setPhase('ask');
    setWrong([]);
    setShownAnswer(null);
    setTyped([]);
    setText('');
    setHeard(false);
    setHintRequest(0);
    setSourceError(false);
    setShowKo(false);
    setAdvanced(false);
    setError(false);
    setClipUrl(null);
    setUploaded('no');
    blobRef.current = null;
    setRound(0);
    setPeek(false);
    setRpPass(1);
    setRpTurn(0);
    setRpPeek(false);
    setFixEdits({});
    setFixOpen(null);
    setModelNote(null);
    attempts.current = 0;
    if (!step) return;
    if (step.t === 'fadeRead') speak(step.sentence);
    if (step.t === 'meet' || (step.t === 'listenPick' && !step.practiceGame) || step.t === 'pickMeaning' || step.t === 'dictation') speak(step.word);
    if (step.t === 'example') speak(step.sentence);
    if (step.t === 'pickPos') speak(step.sentence ?? step.word);
    if (step.t === 'translatePick') speak(step.sentence);
  }, [idx, step, nonce]);

  const guard = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setError(false);
    try {
      return await fn();
    } catch {
      setError(true);
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  // 맞히면 짧은 소리, 한 번 틀리면 부드러운 소리 — 끝나면 박수와 칭찬 목소리
  useEffect(() => {
    if (phase === 'right') playSfx(4015);
    else if (phase === 'wrong1') playSfx(4025);
  }, [phase, idx]);
  useEffect(() => {
    if (!finished) return;
    playSfx(5037);
    const timer = window.setTimeout(() => playSfx(COMMON_SFX.praise), 900);
    return () => window.clearTimeout(timer);
  }, [finished]);

  async function next(unsure = false) {
    if (history) {
      history.move(Math.min(idx + 1, history.last));
      return;
    }
    const r = await guard(() => api.advance(idx, unsure));
    if (r === null) return;
    if (unsure) {
      markCredit(idx, false);
      markMissed(idx);
      setStats((s) => ({ ...s, unsure: s.unsure + 1 }));
      setAdvanced(true);
      setShownAnswer(r.answer);
      setPhase('shown');
      return;
    }
    goOn();
  }

  /** 이 단계의 처음 답을 적는다 — 다시 풀기 중이면 이번 첫 답이 맞을 때 점수를 되찾고, 아니면 처음 한 번만 적는다 */
  function markCredit(i: number, ok: boolean) {
    if (!GRADED.includes(steps[i]?.t)) return;
    setCredit((c) => (retry ? { ...c, [i]: ok || c[i] === true } : i in c ? c : { ...c, [i]: ok }));
  }

  /** i 번 단계가 속한 그룹(숫자로 시작하는 나눔 화면 ~ 다음 나눔 전) */
  function groupAt(i: number): { start: number; end: number; pass: SoloPass } | null {
    let a = i;
    while (a > 0 && !isStage(steps, a)) a--;
    if (!isStage(steps, a)) return null;
    const pass = (steps[a] as { pass?: SoloPass }).pass;
    if (!pass) return null;
    let b = a + 1;
    while (b < steps.length && !isStage(steps, b)) b++;
    return { start: a, end: b - 1, pass };
  }

  /** 그룹의 점수 — 이번에 푼(기록이 있는) 문제만 센다 */
  function scoreOf(g: { start: number; end: number }) {
    const idxs: number[] = [];
    for (let i = g.start + 1; i <= g.end; i++) if (GRADED.includes(steps[i].t) && i in credit) idxs.push(i);
    const right = idxs.filter((i) => credit[i]).length;
    return { total: idxs.length, right, missed: idxs.filter((i) => !credit[i]), pct: idxs.length ? Math.round((right / idxs.length) * 100) : 100 };
  }

  function jumpTo(i: number) {
    setIdx(i);
    setNonce((n) => n + 1);
  }

  const lastNavigable = preview ? steps.length - 1 : history?.last ?? idx;
  const canNavigate = !busy && !recording && mic !== 'asking';
  function navigateStep(i: number) {
    if (!canNavigate || i < 0 || i > lastNavigable) return;
    setHintRequest(0);
    yt.stop();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (history) history.move(i);
    else if (preview) {
      setFinished(false);
      jumpTo(i);
    } else {
      setHistoryAt(i === idx ? null : i);
    }
  }

  /** 틀린 것 다시 풀기 시작 */
  function startRetry(queue: number[], back: { start: number; end: number } | null) {
    if (queue.length === 0) return;
    setResult(null);
    setFinished(false);
    setRetry({ queue, pos: 0, back });
    jumpTo(queue[0]);
  }

  /** 새 그룹(번호 있는 나눔 화면)에 들어갈 때 오래 했으면 먼저 잠깐 쉬게 한다 */
  function enterStep(i: number) {
    if (i > 0 && isStage(steps, i) && Date.now() - lastBreakAt.current >= BREAK_AFTER_MS) {
      setBreakNext(i);
      return;
    }
    jumpTo(i);
  }

  /** 그룹(또는 수업)을 다음으로 넘긴다 */
  function leaveGroup(g: { end: number }) {
    setResult(null);
    if (g.end + 1 >= steps.length) setFinished(true);
    else enterStep(g.end + 1);
  }

  /** 강의 카드에서 이전 카드로(서버 기록은 바꾸지 않는다 — 읽기만 하는 카드라서) */
  function goBackCard() {
    if (idx > 0 && CARD_TYPES.includes(steps[idx - 1].t) && CARD_TYPES.includes(step?.t ?? '')) {
      if (videoNavigation && !retry) navigateStep(idx - 1);
      else jumpTo(idx - 1);
    }
  }

  function goOn() {
    if (retry) {
      if (retry.pos + 1 < retry.queue.length) {
        setRetry({ ...retry, pos: retry.pos + 1 });
        jumpTo(retry.queue[retry.pos + 1]);
        return;
      }
      const back = retry.back;
      setRetry(null);
      if (back) setResult(back);
      else setFinished(true);
      return;
    }
    const g = groupAt(idx);
    if (g && idx === g.end && scoreOf(g).total > 0) {
      setResult({ start: g.start, end: g.end });
      return;
    }
    if (idx + 1 >= steps.length) setFinished(true);
    else enterStep(idx + 1);
  }

  /** 답을 서버에 내고 맞았는지에 따라 단계 상태를 바꾼다 */
  async function submit(value: string, onWrong?: () => void) {
    if (history) return;
    sensor('submitted');
    const res = await guard(() => api.answer(idx, value));
    if (res === null) return;
    const ok = typeof res === 'boolean' ? res : res.ok;
    if (typeof res !== 'boolean' && res.model) setModelNote(res.model);
    attempts.current += 1;
    if (attempts.current === 1) markCredit(idx, ok);
    if (ok) {
      setPhase('right');
      setStats((s) => ({ ...s, right: s.right + 1 }));
      return;
    }
    onWrong?.();
    markMissed(idx);
    if (attempts.current >= 2) await showAnswer();
    else {
      if (afterDialogue) setHeard(false);
      if (!afterDialogue) sensor('hint');
      setPhase('wrong1');
    }
  }

  async function showAnswer() {
    const a = await guard(() => api.reveal(idx));
    if (a === null) return;
    sensor('revealed');
    setShownAnswer(a);
    setPhase('shown');
  }

  async function choose(i: number) {
    if (needsEvidence) return;
    if (busy || phase === 'right' || phase === 'shown' || wrong.includes(i)) return;
    await submit(String(i), () => setWrong((w) => [...w, i]));
  }

  async function checkSpell() {
    if (!step || step.t !== 'spell') return;
    await submit(typed.map((n) => step.letters[n]).join(''), () => setTyped([]));
  }

  async function checkUnscramble() {
    if (!step || step.t !== 'unscramble') return;
    await submit(typed.map((n) => step.words[n]).join(' '), () => setTyped([]));
  }

  async function checkFixError() {
    if (!step || step.t !== 'fixError') return;
    await submit(applyFixEdits(step.wrong, fixEdits));
  }

  async function checkLineOrder() {
    if (!step || step.t !== 'lineOrder') return;
    await submit(typed.map((n) => step.pieces[n]).join(' '), () => setTyped([]));
  }

  async function checkText() {
    if (!text.trim()) return;
    await submit(text.trim(), () => {
      setText('');
      inputRef.current?.focus();
    });
  }

  /** 지금 활동(같은 종류 단계 묶음)에서 몇 번째인지 */
  const activity = useMemo(() => {
    const cur = steps[idx];
    if (!cur || cur.t === 'intro') return null;
    let a = idx;
    while (a > 0 && steps[a - 1].t === cur.t) a--;
    let b = idx;
    while (b + 1 < steps.length && steps[b + 1].t === cur.t) b++;
    return { n: idx - a + 1, of: b - a + 1 };
  }, [steps, idx]);

  /** 끝 화면: 새로 만난 낱말 수, 다시 볼 낱말 */
  const learned = useMemo(() => new Set(steps.filter((s) => s.t === 'meet').map((s) => (s as { word: string }).word.toLowerCase())).size, [steps]);
  const review = useMemo(() => {
    const out: string[] = [];
    for (const i of [...missed].sort((a, b) => a - b)) {
      const s = steps[i] as { word?: string; sentence?: string } | undefined;
      const w = s?.word?.trim();
      if (w && !out.includes(w)) out.push(w);
    }
    for (const w of testMissed) if (!out.includes(w)) out.push(w);
    return out.slice(0, 10);
  }, [missed, steps, testMissed]);

  const percent = useMemo(() => (steps.length ? Math.round((Math.min(idx, steps.length) / steps.length) * 100) : 0), [idx, steps.length]);

  if (historyAt !== null) {
    return <SoloPlayer key={historyAt} steps={steps} startAt={historyAt} onExit={onExit}
      history={{ last: idx, move: i => setHistoryAt(i === idx ? null : i) }}
      api={{
        sensor: api.sensor,
        gameTemplate: api.gameTemplate,
        advance: async () => ({ answer: null }),
        answer: async () => false,
        reveal: async () => null,
        submitTest: async () => { throw new Error('Review does not submit tests'); },
      }} />;
  }

  if (result) {
    const sc = scoreOf(result);
    const pass = (steps[result.start] as { pass?: SoloPass }).pass as SoloPass;
    const passed = sc.pct >= pass.pct;
    const title = String((steps[result.start] as { title: string }).title).replace(/^\d+\.\s*/, '');
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-[#f8f1e3] p-6 text-center text-[#1c2742]">
        <div className="flex w-full flex-col items-center gap-5" style={{ zoom }}>
        <div className="solo-pop text-7xl">{passed ? '🎉' : '💪'}</div>
        <h1 className="text-3xl font-bold">{t('solo.groupResult', { title })}</h1>
        <p className="text-5xl font-bold tabular-nums text-[#3b5bdb]">{sc.pct}%</p>
        <p className="text-xl text-[#5b6580]">{t('solo.groupScore', { right: sc.right, total: sc.total, pct: sc.pct })}</p>
        <p className="text-lg text-[#5b6580]">{t('solo.passLineText', { pct: pass.pct })}</p>
        <p className="max-w-sm text-xl font-bold">{passed ? t('solo.passedMsg') : pass.gate ? t('solo.notPassedGate') : t('solo.notPassedRef')}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {sc.missed.length > 0 && (
            <button type="button" onClick={() => startRetry(sc.missed, result)} className={`${btn} ${passed || !pass.gate ? 'bg-[#efe8d4] text-[#1c2742]' : 'bg-[#3b5bdb] text-white'}`}>
              {t('solo.retryMissed', { count: sc.missed.length })}
            </button>
          )}
          {(passed || !pass.gate) && (
            <button type="button" onClick={() => leaveGroup(result)} className={`${btn} bg-[#3b5bdb] px-8 text-white`}>
              {t('solo.continueNext')}
            </button>
          )}
        </div>
        </div>
      </div>
    );
  }

  if (breakNext !== null && !finished && !result) {
    const nextTitle = String((steps[breakNext] as { title: string }).title).replace(/^\d+\.\s*/, '');
    const mins = Math.max(1, Math.round((Date.now() - lastBreakAt.current) / 60000));
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-[#f8f1e3] p-6 text-center text-[#1c2742]">
        <div className="flex w-full flex-col items-center gap-5" style={{ zoom }}>
          <div className="solo-pop text-7xl">☕</div>
          <h1 className="text-3xl font-bold">{t('solo.breakTitle')}</h1>
          <p className="max-w-sm text-xl text-[#5b6580]">{t('solo.breakText', { min: mins })}</p>
          <p className="text-lg text-[#3b5bdb]">{t('solo.breakNext', { title: nextTitle })}</p>
          <button
            type="button"
            onClick={() => {
              lastBreakAt.current = Date.now();
              const i = breakNext;
              setBreakNext(null);
              jumpTo(i);
            }}
            className={`${btn} bg-[#3b5bdb] px-10 text-white`}
          >
            {t('solo.breakGo')}
          </button>
        </div>
      </div>
    );
  }

  if (finished) {
    const missedAll = Object.keys(credit).map(Number).filter((i) => !credit[i]).sort((a, b) => a - b);
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-[#f8f1e3] p-6 text-center text-[#1c2742]">
        <div className="flex w-full flex-col items-center gap-5" style={{ zoom }}>
        <div className="solo-pop text-7xl">🎉</div>
        <h1 className="text-4xl font-bold">{t('solo.finishTitle')}</h1>
        {learned > 0 && <p className="text-2xl font-bold text-[#3b5bdb]">{t('solo.finishLearned', { count: learned })}</p>}
        <p className="text-xl text-[#5b6580]">{t('solo.finishStats', { right: stats.right+Object.values(gameResults).reduce((n,r)=>n+r.right,0), unsure: stats.unsure })}</p>
        {review.length > 0 && (
          <div className="w-full max-w-md rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-3 text-left">
            <div className="mb-2 text-base font-bold text-[#5b6580]">{t('solo.finishReview')}</div>
            <div className="flex flex-wrap gap-2">
              {review.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => speak(w)}
                  className="rounded-full bg-[#efe8d4] px-3 py-1.5 text-lg font-bold hover:bg-[#d9d3c3]"
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        )}
        {missedAll.length > 0 && (
          <button type="button" onClick={() => startRetry(missedAll, null)} className={`${btn} bg-[#efe8d4] text-[#1c2742]`}>
            {t('solo.retryAllMissed', { count: missedAll.length })}
          </button>
        )}
        {finishExtra}
        {preview && videoNavigation && <button type="button" onClick={() => navigateStep(steps.length - 1)} className={`${btn} bg-[#efe8d4]`}>
          이전 단계
        </button>}
        <button type="button" onClick={onExit} className={`${btn} bg-[#3b5bdb] text-white`}>
          {preview ? t('solo.closePreview') : t('solo.backHome')}
        </button>
        </div>
      </div>
    );
  }
  if (!step) return null;

  const isQuestion = QUESTION.includes(step.t);
  const answered = phase === 'right' || phase === 'shown';
  const practiceGame = 'practiceGame' in step ? step.practiceGame : undefined;
  const hintFirst = phase === 'wrong1' && (step.t === 'typeWord' || step.t === 'dictation' || step.t === 'gapType');
  const questionVideo = !!audioQuestion && !!clip;
  const hintVisible = questionVideo && (hintRequest > 0 || replayingEvidence || !afterDialogue);
  const activityLabel = audioQuestion ? '원음 듣고 고르기'
    : pronunciationPractice === 'shadow' ? '자막 없이 쉐도잉'
    : sourceVideo && step.t === 'lineSing' ? '따라 말하기'
    : step.t === 'pickWord' && !step.imageUrl ? t('solo.pickEnglishActivity') : t(`soloEdit.stepType_${step.t}`);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#f8f1e3] text-[#1c2742]">
      <header className="flex items-center gap-3 px-4 py-3">
        <button type="button" onClick={onExit} aria-label={t('solo.exit')} className="rounded-full p-2 text-[#5b6580] hover:bg-[#efe8d4]">
          <span className="material-symbols-outlined">close</span>
        </button>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#efe8d4]">
          <div className="h-full rounded-full bg-[#3b5bdb] transition-all" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-sm tabular-nums text-[#5b6580]">
          {idx + 1}/{steps.length}
        </span>
        {onHelp && (
          <button
            type="button"
            onClick={async () => {
              if (helpSent) {
                // 선생님이 와서 알려 줬다 → 버튼을 되돌리고 서버의 도움 요청도 닫는다(실패해도 화면은 되돌린다)
                sensor('help_resolved');
                setHelpSent(false);
                try {
                  await onHelpDone?.();
                } catch {
                  /* 서버가 못 닫아도 선생님이 현황판에서 닫을 수 있다 */
                }
                return;
              }
              setHelpSent(true);
              try {
                await onHelp(idx);
                sensor('help_requested');
              } catch {
                setHelpSent(false);
              }
            }}
            className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-bold hover:bg-[#efe8d4] ${
              helpSent ? 'border-warm-yellow bg-warm-yellow/15 text-[#3b5bdb]' : 'border-[#d9d3c3] text-[#5b6580]'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{helpSent ? 'check_circle' : 'back_hand'}</span>
            {helpSent ? t('solo.helpResolved') : t('solo.help')}
          </button>
        )}
        {headerExtra}
      </header>
      {videoNavigation && !retry && (
        <nav aria-label="수업 단계 이동" className="flex flex-wrap items-center justify-center gap-2 px-4 pb-3">
          <button type="button" disabled={!canNavigate || idx === 0} onClick={() => navigateStep(idx - 1)} className="min-h-11 rounded-xl border border-[#d9d3c3] px-4 font-bold disabled:opacity-40">‹ 이전 단계</button>
          <button type="button" disabled={!canNavigate || idx >= lastNavigable} onClick={() => navigateStep(idx + 1)} className="min-h-11 rounded-xl border border-[#d9d3c3] px-4 font-bold disabled:opacity-40">다음 단계 ›</button>
          {history && <button type="button" disabled={!canNavigate} onClick={() => navigateStep(history.last)} className="min-h-11 rounded-xl bg-[#efe8d4] px-4 font-bold">수업 이어하기</button>}
        </nav>
      )}
      {history && <p className="text-center text-sm text-[#5b6580]">이전 단계 복습 중</p>}

      {noticeLoader && (
        <div className="px-4 pb-2">
          <ClassNoticeBanner load={noticeLoader} />
        </div>
      )}
      {retry && (
        <div className="-mt-1 flex justify-center px-4 pb-1">
          <span className="rounded-full bg-[#3b5bdb] px-4 py-1 text-base font-bold text-white">{t('solo.retryChip', { n: retry.pos + 1, of: retry.queue.length })}</span>
        </div>
      )}
      {activity && (
        <div className="-mt-1 flex justify-center px-4 pb-1">
          <span className="rounded-full bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-1 text-base font-bold text-[#5b6580]">
            {activityLabel}
            {activity.of > 1 ? ` · ${activity.n}/${activity.of}` : ''}
          </span>
        </div>
      )}

      <main
        className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-5 pb-6 pt-2"
        style={{ zoom }}
        onTouchStart={(e) => {
          touchX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const x0 = touchX.current;
          touchX.current = null;
          const x1 = e.changedTouches[0]?.clientX;
          if (x0 === null || x1 === undefined || !step) return;
          const dx = x1 - x0;
          if (Math.abs(dx) < 70 || !CARD_TYPES.includes(step.t)) return;
          if (dx > 0) goBackCard();
          else if (step.t === 'rule' || step.t === 'example') void next();
        }}
      >
        {/* 노래·영상 플레이어: 수업 안에서 계속 켜 두고, 영상이 필요한 단계에서만 보여 준다 */}
        {pronunciationPractice === 'shadow' && (
          <p className="text-center text-lg">영상 속 목소리를 들으면서 한 박자 뒤에 따라 말해요.</p>
        )}
        {sourceVideo && clip && !questionVideo && (
          <SoloSourceVideo key={idx + ':' + nonce} clip={clip} bounded
            playLabel={pronunciationPractice === 'shadow' ? '쉐도잉 시작' : pronunciationPractice === 'repeat' ? '이 부분 듣기' : undefined}
            onCaptionShown={() => sensor('hint')}
            onPlay={() => { setSourceError(false); sensor('audio'); }}
            onHeard={() => setHeard(true)} onError={() => setSourceError(true)} />
        )}
        {sourceVideo && sourceError && (
          <p role="alert" className="rounded-xl bg-white p-3 text-center">원음을 재생하지 못했어요. 화면을 다시 열어 주세요.</p>
        )}
        {videoId && (
          <div
            className={
              clip && !sourceVideo
                ? `relative aspect-video w-full overflow-hidden rounded-2xl bg-black ${yt.failed ? 'hidden' : ''}`
                : 'pointer-events-none fixed -left-[9999px] top-0 h-48 w-80'
            }
          >
            <div id={yt.elementId} className="absolute inset-0 h-full w-full" />
          </div>
        )}
        {clip && !sourceVideo && yt.failed && <p className="rounded-xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-3 text-center text-sm text-[#5b6580]">{t('solo.videoFallback')}</p>}

        {step.t === 'watch' && (
          <>
            <p className="text-xl font-bold">{sourceVideo ? '대화를 들어 봐요' : step.mode === 'listen' ? t('solo.watchListen') : t('solo.watchSing')}</p>
            <h2 className="text-center text-2xl font-bold text-[#3b5bdb]">{step.title}</h2>
            {!sourceVideo && <button type="button" disabled={clipPlaying} onClick={() => void playClip(step.clip)} className={`${btn} w-full bg-[#efe8d4] text-[#1c2742]`}>
              {clipPlaying ? t('solo.playing') : t('solo.play')}
            </button>}
            <button type="button" disabled={busy || (sourceVideo && !heard)} onClick={() => void next()} className={`${btn} w-full bg-[#3b5bdb] text-white`}>
              {step.mode === 'listen' ? t('solo.heardAll') : t('solo.sangAll')}
            </button>
          </>
        )}

        {step.t === 'lyricBlank' && audioQuestion && (
          <>
            <p className="text-xl font-bold">{audioQuestion}</p>
            <button type="button" onClick={() => setHintRequest(n => n + 1)}
              className="min-h-11 rounded-xl border border-[#d9d3c3] bg-white px-4 font-bold text-[#304dcc]">
              힌트 보기
            </button>
            {hintVisible && clip && (
              <SoloSourceVideo key={idx + ':' + nonce} clip={clip} bounded playRequest={hintRequest}
                playLabel={replayingEvidence ? '근거 한 문장 다시 듣기' : '근거 영상 다시 재생'}
                onCaptionShown={() => sensor('hint')}
                onPlay={() => { setSourceError(false); sensor('hint'); sensor('audio'); }}
                onHeard={() => setHeard(true)} onError={() => setSourceError(true)} />
            )}
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} disabled={!!history || needsEvidence || busy} />
          </>
        )}
        {step.t === 'lyricBlank' && !audioQuestion && (
          <>
            <p className="text-xl font-bold">{t('solo.lyricQ')}</p>
            <button type="button" disabled={clipPlaying} onClick={() => void playClip(step.clip, step.sentence.replace('_____', ' '))} className="flex items-center gap-2 rounded-full bg-[#3b5bdb] px-6 py-3 text-xl font-bold text-white disabled:opacity-60">
              <span className="material-symbols-outlined">{clipPlaying ? 'graphic_eq' : 'play_arrow'}</span>
              {t('solo.listenLine')}
            </button>
            <p className="rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-4 text-center text-2xl font-bold leading-snug">{step.sentence}</p>
            {step.ko && <p className="text-lg text-[#5b6580]">{step.ko}</p>}
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} />
          </>
        )}

        {step.t === 'lineSing' && pronunciationPractice && (
          <>
            {pronunciationPractice === 'repeat' && (
              <>
                <p className="text-lg text-[#5b6580]">원음이 끝나면 따라 말해요.</p>
                {heard && <p className="rounded-2xl bg-white px-4 py-4 text-center text-3xl font-bold">{step.en}</p>}
                {heard && step.ko && <p className="text-center text-lg text-[#5b6580]">{step.ko}</p>}
              </>
            )}
            <button type="button" disabled={busy || !heard} onClick={() => void next()} className={`${btn} w-full bg-[#3b5bdb] text-white`}>
              {pronunciationPractice === 'shadow' ? '쉐도잉을 마쳤어요' : '따라 말했어요'}
            </button>
          </>
        )}
        {step.t === 'lineSing' && !pronunciationPractice && (
          <>
            <p className="text-lg text-[#5b6580]">{t('solo.singPrompt')}</p>
            {(!sourceVideo || heard) && <p className="rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-4 text-center text-3xl font-bold leading-snug">{step.en}</p>}
            {(!sourceVideo || heard) && step.ko && (showKo ? (
              <p className="text-xl text-[#5b6580]">{step.ko}</p>
            ) : (
              <button type="button" onClick={() => { sensor('hint'); setShowKo(true); }} className="rounded-full border border-[#d9d3c3] px-4 py-1.5 text-base text-[#5b6580]">
                {t('solo.showKo')}
              </button>
            ))}
            {!sourceVideo && <button type="button" disabled={clipPlaying} onClick={() => void playClip(step.clip, step.en)} className={`${btn} w-full bg-[#efe8d4] text-[#1c2742]`}>
              {clipPlaying ? t('solo.playing') : t('solo.listenLine')}
            </button>}
            {mic === 'unknown' && (
              <div className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-3 text-sm text-[#5b6580]">
                <p>{t('solo.micExplain')}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void enableMic()} className={`${btn} flex-1 bg-white text-deep-navy`}>
                    {t('solo.micOn')}
                  </button>
                  <button type="button" onClick={() => setMic('unsupported')} className={`${btn} flex-1 bg-[#efe8d4] text-[#1c2742]`}>
                    {t('solo.micSkip')}
                  </button>
                </div>
              </div>
            )}
            {mic === 'denied' && <p className="text-center text-base text-[#5b6580]">{t('solo.micDenied')}</p>}
            {mic === 'ready' && (
              <button type="button" disabled={sourceVideo && !heard} onClick={() => toggleRecord(step.clip.end - step.clip.start)} className={`${btn} w-full ${recording ? 'bg-rose-600' : 'bg-[#efe8d4]'} text-white`}>
                <span aria-hidden="true" className="material-symbols-outlined align-middle">{recording ? 'stop_circle' : 'mic'}</span> {recording ? t('solo.stopRecording') : t('solo.recordMe')}
              </button>
            )}
            {clipUrl && (
              <div className="flex w-full flex-col items-center gap-1">
                <span className="text-sm text-[#5b6580]">{t('solo.myVoice')}</span>
                <audio src={clipUrl} controls className="w-full" />
              </div>
            )}
            {uploaded === 'fail' && <p className="text-center text-sm text-[#3b5bdb]">{t('solo.uploadFail')}</p>}
            {canRecord && mic === 'ready' && <p className="text-center text-xs text-[#5b6580]">{t('solo.recordSavedNote')}</p>}
            <button
              type="button"
              disabled={busy || recording || (sourceVideo && !heard) || (mic === 'ready' && !clipUrl)}
              onClick={() => void finishSing()}
              className={`${btn} w-full bg-[#3b5bdb] text-white`}
            >
              {sourceVideo ? '따라 말했어요' : t('solo.sangIt')}
            </button>
          </>
        )}

        {step.t === 'fadeRead' && (
          <>
            <p className="text-lg text-[#5b6580]">{round === fadeHidden.length - 1 ? t('solo.fadeLast') : round === 0 ? t('solo.fadeFirst') : t('solo.fadeMid')}</p>
            <Picture url={step.imageUrl ?? null} />
            {step.ko && <p className="text-center text-2xl font-bold leading-snug">{step.ko}</p>}
            <div className="flex w-full flex-wrap items-center justify-center gap-2 rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-3 py-4" aria-live="polite">
              {fadeWords.map((w, i) => {
                const hidden = i >= fadeWords.length - fadeHidden[round] && !peek;
                return hidden ? (
                  <span key={i} className="inline-block h-9 rounded-lg border-b-4 border-warm-yellow/70 bg-white ring-1 ring-[#eadfc5]" style={{ width: `${Math.max(2.2, w.length * 0.95)}rem` }} />
                ) : (
                  <span key={i} className="text-3xl font-bold">
                    {w}
                  </span>
                );
              })}
            </div>
            <div className="flex w-full flex-wrap justify-center gap-2">
              <button type="button" onClick={() => speak(step.sentence)} className="flex items-center gap-2 rounded-full bg-[#efe8d4] px-5 py-2 text-lg font-bold">
                <span className="material-symbols-outlined">volume_up</span>
                {t('solo.listenAgain')}
              </button>
              {round > 0 && (
                <button type="button" onMouseDown={() => setPeek(true)} onMouseUp={() => setPeek(false)} onMouseLeave={() => setPeek(false)} onTouchStart={() => setPeek(true)} onTouchEnd={() => setPeek(false)} className="rounded-full border border-[#d9d3c3] px-5 py-2 text-lg text-[#5b6580]">
                  {t('solo.peek')}
                </button>
              )}
            </div>
            <div className="flex gap-1.5" aria-hidden>
              {fadeHidden.map((_, i) => (
                <span key={i} className={`h-2.5 w-2.5 rounded-full ${i <= round ? 'bg-warm-yellow' : 'bg-[#efe8d4]'}`} />
              ))}
            </div>
            {round === fadeHidden.length - 1 && (
              <>
                {mic === 'unknown' && (
                  <div className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-3 text-sm text-[#5b6580]">
                    <p>{t('solo.micExplain')}</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => void enableMic()} className={`${btn} flex-1 bg-white text-deep-navy`}>
                        {t('solo.micOn')}
                      </button>
                      <button type="button" onClick={() => setMic('unsupported')} className={`${btn} flex-1 bg-[#efe8d4] text-[#1c2742]`}>
                        {t('solo.micSkip')}
                      </button>
                    </div>
                  </div>
                )}
                {mic === 'ready' && (
                  <button type="button" onClick={() => toggleRecord(Math.max(4, fadeWords.length))} className={`${btn} w-full ${recording ? 'bg-rose-600' : 'bg-[#efe8d4]'} text-white`}>
                    <span className="material-symbols-outlined align-middle">{recording ? 'stop_circle' : 'mic'}</span> {recording ? t('solo.stopRecording') : t('solo.recordMe')}
                  </button>
                )}
                {clipUrl && <audio src={clipUrl} controls className="w-full" />}
                {uploaded === 'fail' && <p className="text-center text-sm text-[#3b5bdb]">{t('solo.uploadFail')}</p>}
              </>
            )}
            <button
              type="button"
              disabled={busy || recording}
              onClick={async () => {
                if (round < fadeHidden.length - 1) {
                  setRound(round + 1);
                  setPeek(false);
                  return;
                }
                await uploadRecording(0);
                await next();
              }}
              className={`${btn} w-full bg-[#3b5bdb] text-white`}
            >
              {round < fadeHidden.length - 1 ? t('solo.saidNext') : t('solo.saidIt')}
            </button>
          </>
        )}

        {step.t === 'sayPick' && (
          <>
            <p className="text-xl font-bold">{t('solo.sayPickQ')}</p>
            <Picture url={step.imageUrl ?? null} />
            <p className="rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-3 text-center text-2xl font-bold leading-snug">{step.situation}</p>
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} />
          </>
        )}

        {(step.t === 'rainbowSpeak' || step.t === 'rainbowStructure') && (() => {
          const sp = step.t === 'rainbowSpeak' ? SPEAKING_ITEMS.find((i) => i.id === step.itemId) : null;
          const st = step.t === 'rainbowStructure' ? STRUCTURE_ITEMS.find((i) => i.id === step.itemId) : null;
          if (!sp && !st) {
            return (
              <button type="button" onClick={() => void next()} className={`${btn} bg-[#3b5bdb] text-white`}>
                {t('solo.next')}
              </button>
            );
          }
          return (
            <div className="relative h-[min(76dvh,680px)] w-full">
              {sp ? (
                <RainbowSpeaking key={idx} items={[sp]} compact onComplete={() => void next()} />
              ) : (
                <RainbowStructure key={idx} items={[st as StructureItem]} compact onComplete={() => void next()} />
              )}
            </div>
          );
        })()}

        {step.t === 'roleplay' && (() => {
          const lines = step.lines;
          const line = lines[rpTurn];
          const mine = line?.who === 'me';
          const independent = step.speakFirst;
          const speakingPass = independent || rpPass === 2;
          const hideMine = speakingPass && mine && !rpPeek;
          const advanceTurn = async () => {
            if (rpTurn + 1 < lines.length) {
              setRpTurn(rpTurn + 1);
              setRpPeek(false);
              setClipUrl(null);
              blobRef.current = null;
              return;
            }
            if (!independent && rpPass === 1) {
              setRpPass(2);
              setRpTurn(0);
              setRpPeek(false);
              return;
            }
            await next();
          };
          return (
            <>
              <Picture url={step.imageUrl ?? null} />
              <p className="text-lg text-[#5b6580]">{independent ? step.title : rpPass === 1 ? t('solo.rpPass1') : t('solo.rpPass2')}</p>
              <div className="flex w-full flex-col gap-2">
                {lines.slice(0, rpTurn + 1).map((l, i) => {
                  const isCur = i === rpTurn;
                  const hide = speakingPass && l.who === 'me' && (!isCur || !rpPeek);
                  return (
                    <div key={i} className={`flex ${l.who === 'me' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[88%] rounded-2xl px-4 py-3 ${l.who === 'me' ? 'bg-warm-yellow text-deep-navy' : 'bg-[#efe8d4]'} ${isCur ? 'ring-2 ring-[#3b5bdb]' : 'opacity-80'}`}>
                        <div className="text-xs opacity-70">{l.speaker}</div>
                        <div className="text-xl font-bold leading-snug">{hide ? <span className="opacity-60">{l.ko}</span> : l.en}</div>
                        {!hide && l.ko && <div className="mt-0.5 text-sm opacity-70">{l.ko}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
              {line && (
                <div className="flex w-full flex-col gap-2">
                  {!mine && (
                    <button type="button" onClick={() => speak(line.en)} className="flex items-center justify-center gap-2 rounded-full bg-[#efe8d4] px-5 py-2 text-lg font-bold">
                      <span className="material-symbols-outlined">volume_up</span>
                      {t('solo.listenAgain')}
                    </button>
                  )}
                  {mine && (
                    <>
                      {!speakingPass && (
                        <button type="button" onClick={() => speak(line.en)} className="flex items-center justify-center gap-2 rounded-full bg-[#efe8d4] px-5 py-2 text-lg font-bold">
                          <span className="material-symbols-outlined">volume_up</span>
                          {t('solo.listenAgain')}
                        </button>
                      )}
                      {hideMine && (!independent || clipUrl) && (
                        <button type="button" onClick={() => { if (independent) sensor('revealed'); setRpPeek(true); }} className="rounded-full border border-[#d9d3c3] px-5 py-2 text-lg text-[#5b6580]">
                          {independent ? '예시 답변 보기' : t('solo.showAnswer')}
                        </button>
                      )}
                      {speakingPass && mic === 'unknown' && (
                        <div className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-3 text-sm text-[#5b6580]">
                          <p>{t('solo.micExplain')}</p>
                          <div className="mt-2 flex gap-2">
                            <button type="button" onClick={() => void enableMic()} className={`${btn} flex-1 bg-white text-deep-navy`}>
                              {t('solo.micOn')}
                            </button>
                            <button type="button" onClick={() => setMic('unsupported')} className={`${btn} flex-1 bg-[#efe8d4] text-[#1c2742]`}>
                              {t('solo.micSkip')}
                            </button>
                          </div>
                        </div>
                      )}
                      {speakingPass && mic === 'ready' && (
                        <button type="button" onClick={() => toggleRecord(Math.max(4, line.en.split(/\s+/).length))} className={`${btn} w-full ${recording ? 'bg-rose-600' : 'bg-[#efe8d4]'} text-white`}>
                          <span aria-hidden="true" className="material-symbols-outlined align-middle">{recording ? 'stop_circle' : 'mic'}</span> {recording ? t('solo.stopRecording') : t('solo.recordMe')}
                        </button>
                      )}
                      {speakingPass && clipUrl && <audio src={clipUrl} controls className="w-full" />}
                    </>
                  )}
                  <button
                    type="button"
                    disabled={busy || recording || (independent && mine && (mic === 'unknown' || mic === 'asking' || (mic === 'ready' && !clipUrl)))}
                    onClick={async () => {
                      if (speakingPass && mine) await uploadRecording(rpTurn);
                      if (mine && !speakingPass) speak(line.en);
                      await advanceTurn();
                    }}
                    className={`${btn} w-full bg-[#3b5bdb] text-white`}
                  >
                    {mine ? (independent ? '말했어요' : t('solo.saidIt')) : t('solo.next')}
                  </button>
                  {mic === 'ready' && canRecord && speakingPass && mine && <p className="text-center text-xs text-[#5b6580]">{t('solo.recordSavedNote')}</p>}
                </div>
              )}
            </>
          );
        })()}

        {step.t === 'test' && (
          <SoloTestRunner
            key={idx}
            step={step}
            onAudio={() => sensor('audio')}
            onSubmit={async (answers) => {
              const r = await api.submitTest(idx, answers);
              setStats((st) => ({ ...st, right: st.right + r.score }));
              r.items.forEach((it, k) => {
                if (!it.correct) markMissedWord(step.items[k]);
              });
              return r;
            }}
            onDone={goOn}
            onRetry={api.retryTest ? (wrong) => api.retryTest!(idx, wrong) : undefined}
          />
        )}

        {step.t === 'intro' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
            {step.imageUrl ? <Picture url={step.imageUrl} wide /> : <div className="text-6xl">{/^\d+\.\s/.test(step.title) ? '⏱️' : '📚'}</div>}
            <h1 className="text-3xl font-bold">{step.title}</h1>
            <p className="max-w-sm text-xl text-[#5b6580]">{/^\d+$/.test(step.text) ? t('solo.introText', { count: Number(step.text) || 0 }) : step.text}</p>
            <button type="button" disabled={busy} onClick={() => void next()} className={`${btn} bg-[#3b5bdb] px-10 text-white`}>
              {t(/^\d+\.\s/.test(step.title) ? 'solo.startStage' : 'solo.start')}
            </button>
          </div>
        )}

        {step.t === 'game' && (step.review ? (
          <SoloReviewGame key={idx} step={step} busy={busy} onDone={() => void next()} onSignal={sensor} />
        ) : (
          <SoloGameStep key={`${idx}-${step.templateId}`} step={step} load={api.gameTemplate} busy={busy} api={api} stepIndex={idx} preview={preview} onDone={(summary) => {if(summary){setGameResults(old=>({...old,[idx]:summary}));summary.missed.forEach(word=>markMissedWord({word}));}void next();}} />
        ))}

        {step.t === 'meet' && (
          <>
            <p className="text-lg text-[#5b6580]">{t('solo.meetPrompt')}</p>
            <Picture url={step.imageUrl} />
            <button type="button" onClick={() => { speak(step.word); setHeard(true); }} className="flex items-center gap-3 rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-6 py-3 text-5xl font-bold">
              <span className="material-symbols-outlined text-[40px] text-[#3b5bdb]">volume_up</span>
              {step.word}
            </button>
            {step.pos && <PosBadge pos={step.pos} />}
            <p className="text-2xl text-[#5b6580]">{step.meaning}</p>
            {step.example && (
              <button type="button" onClick={() => speak(step.example ?? '')} className="rounded-xl bg-white ring-1 ring-[#eadfc5] px-4 py-2 text-lg text-[#5b6580]">
                🔊 {step.example}
              </button>
            )}
            <p className="mt-1 text-center text-lg text-[#3b5bdb]">{t('solo.sayIt')}</p>
            <button type="button" disabled={busy} onClick={() => void next()} className={`${btn} w-full bg-[#3b5bdb] text-white`}>
              {heard ? t('solo.saidIt') : t('solo.saidItFirst')}
            </button>
          </>
        )}

        {step.t === 'rule' && step.practice && (() => {
          const stage=/^([1-6])\s*\/\s*6$/.exec(step.pattern);
          const stageIndex=stage?Number(stage[1])-1:0;
          const opening=steps[idx-stageIndex];
          return <div className="workshop-reading"><PagedWorkshopStage key={idx} grade={step.practice.lessonGrade} step={stageIndex} total={stage?6:1}
            title={step.title} topic={stageIndex<5?step.practice.lessonTopic:undefined}
            map={stage && opening?.t==='rule'?opening.practice:undefined} onHelp={()=>sensor('hint')} prompt={step.explain}
            practice={step.practice} review={step.tip} onReveal={()=>{sensor('submitted');sensor('revealed');}}
            onPrevious={stageIndex && canNavigate?()=>navigateStep(idx-1):undefined} onNext={busy?undefined:()=>void next()}
            nextLabel={idx+1===steps.length?t('curriculum.play.finish'):t('myGrammar.next')}/></div>;
        })()}

        {step.t==='rule'&&step.focus&&<>
          <FocusBoard key={idx} plan={step.focus} student onCue={action=>{if(action!=='shown')sensor(action)}}/>
          <button type="button" disabled={busy} onClick={()=>void next()} className={btn+' w-full bg-[#3b5bdb] text-white'}>
            {idx+1===steps.length?t('curriculum.play.finish'):t('myGrammar.next')}
          </button>
        </>}
        {step.t === 'rule' && !step.practice && !step.focus && (
          <>
            <p className="text-lg text-[#5b6580]">{t('solo.rulePrompt')}</p>
            <h2 className="text-center text-2xl font-bold">{step.title}</h2>
            <div className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-4 text-center text-2xl font-bold text-[#3b5bdb]">{step.pattern}</div>
            <p className="whitespace-pre-line text-center text-lg text-[#5b6580]">{step.explain}</p>
            {!!step.phonemes?.length && <RulePhonemes key={idx} sounds={step.phonemes} onAudio={() => sensor('audio')} />}
            {step.lines.length > 0 && (
              <ul className="w-full list-disc space-y-1.5 rounded-2xl bg-white ring-1 ring-[#eadfc5] py-3 pl-8 pr-4 text-left text-lg text-[#5b6580]">
                {step.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )}
            {step.tip && <p className="text-center text-xl font-bold text-emerald-600">💡 {step.tip}</p>}
            <button type="button" disabled={busy} onClick={() => void next()} className={`${btn} w-full bg-[#3b5bdb] text-white`}>
              {t('solo.readIt')}
            </button>
          </>
        )}

        {step.t === 'example' && (
          <>
            <p className="text-lg text-[#5b6580]">{t('solo.examplePrompt')}</p>
            <button type="button" onClick={() => { speak(step.sentence); setHeard(true); }} className="flex w-full items-center gap-3 rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-5 py-5 text-left text-3xl font-bold leading-snug">
              <span className="material-symbols-outlined shrink-0 text-[36px] text-[#3b5bdb]">volume_up</span>
              {step.sentence}
            </button>
            {step.ko &&
              (showKo ? (
                <p className="text-2xl text-[#5b6580]">{step.ko}</p>
              ) : (
                <button type="button" onClick={() => setShowKo(true)} className="rounded-full border border-[#d9d3c3] px-5 py-2 text-lg text-[#5b6580]">
                  {t('solo.showKo')}
                </button>
              ))}
            <p className="text-center text-lg text-[#3b5bdb]">{t('solo.readAloud')}</p>
            <button type="button" disabled={busy} onClick={() => void next()} className={`${btn} w-full bg-[#3b5bdb] text-white`}>
              {t('solo.readIt')}
            </button>
          </>
        )}

        {practiceGame && 'practiceGame' in step && (
          <SoloPracticeGame
            key={`${idx}-${practiceGame === 'train' && phase === 'wrong1'}`}
            step={step}
            disabled={busy || answered}
            wrong={wrong}
            retryAfterError={error}
            onPick={(i) => void choose(i)}
            onOrder={(value) => void submit(value)}
            onAudio={() => sensor('audio')}
          />
        )}

        {step.t === 'pickWord' && !practiceGame && (
          <>
            <p className="text-xl font-bold">{t(step.imageUrl ? 'solo.pickWordQ' : 'solo.pickEnglishFromMeaning')}</p>
            <Picture url={step.imageUrl} />
            {!step.imageUrl && <p className="text-3xl font-bold">{step.meaning}</p>}
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} disabled={!!history || busy} />
          </>
        )}

        {step.t === 'pickMeaning' && (
          <>
            <p className="text-xl font-bold">{t('solo.pickMeaningQ')}</p>
            <Picture url={step.imageUrl} />
            <button type="button" onClick={() => speak(step.word)} className="flex items-center gap-3 rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-6 py-3 text-5xl font-bold">
              <span className="material-symbols-outlined text-[40px] text-[#3b5bdb]">volume_up</span>
              {step.word}
            </button>
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} disabled={!!history || busy} />
          </>
        )}

        {step.t === 'pickPos' && (
          <>
            <p className="text-xl font-bold">{step.sentence ? t('solo.pickPosSentenceQ') : t('solo.pickPosQ')}</p>
            {step.sentence ? (
              <button type="button" onClick={() => speak(step.sentence ?? '')} className="rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-5 py-4 text-center text-3xl font-bold leading-snug">
                {highlightWord(step.sentence, step.word)}
              </button>
            ) : (
              <button type="button" onClick={() => speak(step.word)} className="flex items-center gap-3 rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-6 py-3 text-5xl font-bold">
                <span className="material-symbols-outlined text-[40px] text-[#3b5bdb]">volume_up</span>
                {step.word}
              </button>
            )}
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} />
          </>
        )}

        {step.t === 'listenPick' && !practiceGame && (
          <>
            <p className="text-xl font-bold">{step.prompt ?? t('solo.listenQ')}</p>
            <button type="button" onClick={() => speak(step.word)} className="flex items-center gap-2 rounded-full bg-[#3b5bdb] px-6 py-3 text-xl font-bold text-white">
              <span className="material-symbols-outlined">volume_up</span>
              {t('solo.listenAgain')}
            </button>
            <div className="grid w-full grid-cols-2 gap-3">
              {step.options.map((o, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={wrong.includes(i) || answered}
                  onClick={() => void choose(i)}
                  className={`flex min-h-32 flex-col items-center justify-center gap-1 rounded-2xl p-2 ${wrong.includes(i) ? 'bg-white shadow-sm ring-1 ring-[#eadfc5] opacity-40' : 'bg-white text-deep-navy'} [touch-action:manipulation]`}
                >
                  {step.images[i] ? <img src={step.images[i] ?? ''} alt="" className="h-24 w-24 object-contain" /> : <span className="text-2xl font-bold">{o}</span>}
                  {answered && step.images[i] && <span className="text-base font-bold">{o}</span>}
                </button>
              ))}
            </div>
          </>
        )}

        {step.t === 'spell' && !practiceGame && (
          <>
            <p className="text-xl font-bold">{t('solo.spellQ')}</p>
            <Picture url={step.imageUrl} />
            <p className="text-2xl text-[#5b6580]">{step.meaning}</p>
            <div className="flex min-h-16 flex-wrap items-center justify-center gap-2" aria-live="polite">
              {step.letters.map((_, slot) => (
                <span key={slot} className="flex h-14 w-12 items-center justify-center rounded-xl border-2 border-[#d9d3c3] bg-white shadow-sm ring-1 ring-[#eadfc5] text-3xl font-bold">
                  {typed[slot] !== undefined ? step.letters[typed[slot]] : ''}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {step.letters.map((l, n) => (
                <button
                  key={n}
                  type="button"
                  disabled={typed.includes(n) || answered || busy}
                  onClick={() => setTyped((a) => [...a, n])}
                  className="h-14 w-12 rounded-xl bg-white text-3xl font-bold text-deep-navy shadow-[0_4px_0_#9aa3b5] [touch-action:manipulation] disabled:opacity-30"
                >
                  {l}
                </button>
              ))}
            </div>
            {!answered && (
              <div className="flex w-full gap-3">
                <button type="button" onClick={() => setTyped((a) => a.slice(0, -1))} disabled={typed.length === 0} className={`${btn} flex-1 bg-[#efe8d4]`}>
                  {t('solo.erase')}
                </button>
                <button type="button" onClick={() => void checkSpell()} disabled={typed.length !== step.letters.length || busy} className={`${btn} flex-1 bg-[#3b5bdb] text-white`}>
                  {t('solo.check')}
                </button>
              </div>
            )}
          </>
        )}

        {(step.t === 'typeWord' || step.t === 'dictation') && (
          <>
            {step.t === 'typeWord' ? (
              <>
                <p className="text-xl font-bold">{t('solo.typeQ')}</p>
                <Picture url={step.imageUrl} />
                <p className="text-3xl font-bold">{step.meaning}</p>
              </>
            ) : (
              <>
                <p className="text-xl font-bold">{t('solo.dictationQ')}</p>
                <button type="button" onClick={() => speak(step.word)} className="flex items-center gap-2 rounded-full bg-[#3b5bdb] px-6 py-3 text-xl font-bold text-white">
                  <span className="material-symbols-outlined">volume_up</span>
                  {t('solo.listenAgain')}
                </button>
              </>
            )}
            <p className="font-mono text-2xl tracking-[0.3em] text-[#5b6580]" aria-label={t('solo.lettersHint', { n: step.length })}>
              {hintFirst && step.t === 'typeWord' ? `${step.first}${'_'.repeat(Math.max(0, step.length - 1))}` : '_'.repeat(step.length)}
            </p>
            {!answered && (
              <form
                className="flex w-full flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void checkText();
                }}
              >
                <input
                  ref={inputRef}
                  autoFocus={!history}
                  disabled={!!history}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="min-h-14 w-full rounded-2xl border border-[#d9d3c3] bg-white px-4 text-center text-3xl font-bold text-deep-navy outline-none focus:ring-4 focus:ring-warm-yellow"
                />
                <button type="submit" disabled={!text.trim() || busy} className={`${btn} bg-[#3b5bdb] text-white`}>
                  {t('solo.check')}
                </button>
              </form>
            )}
          </>
        )}

        {step.t === 'fillBlank' && !practiceGame && (
          <>
            <p className="text-xl font-bold">{t('solo.fillQ')}</p>
            <p className="rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-4 text-center text-2xl font-bold leading-snug">{step.sentence}</p>
            <p className="text-lg text-[#5b6580]">{step.meaning}</p>
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} />
          </>
        )}

        {step.t === 'translatePick' && (
          <>
            <p className="text-xl font-bold">{t('solo.translateQ')}</p>
            <button type="button" onClick={() => speak(step.sentence)} className="flex w-full items-center gap-3 rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-5 py-4 text-left text-2xl font-bold leading-snug">
              <span className="material-symbols-outlined shrink-0 text-[32px] text-[#3b5bdb]">volume_up</span>
              {step.sentence}
            </button>
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} />
          </>
        )}

        {step.t === 'pickCorrect' && !practiceGame && (
          <>
            {step.imageUrl && <img src={step.imageUrl} alt="비교할 두 대상" className="max-h-52 w-full object-contain" />}
            <p className="whitespace-pre-line text-xl font-bold">{step.practiceItem ? step.prompt : t('solo.correctQ')}</p>
            <Options options={step.options} wrong={wrong} phase={phase} onPick={(i) => void choose(i)} />
            {answered && step.why && <p className="text-center text-lg text-[#5b6580]">💡 {step.why}</p>}
          </>
        )}

        {step.t === 'gapType' && (
          <>
            <p className="text-xl font-bold">{step.practiceItem ? step.ko : t('solo.gapQ')}</p>
            {step.clip && (
              <button type="button" disabled={clipPlaying} onClick={() => void playClip(step.clip!, step.sentence.replace('_____', ' '))} className="flex items-center gap-2 rounded-full bg-[#3b5bdb] px-5 py-2 text-lg font-bold text-white disabled:opacity-60">
                <span className="material-symbols-outlined">{clipPlaying ? 'graphic_eq' : 'play_arrow'}</span>
                {t('solo.listenLine')}
              </button>
            )}
            <p className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-4 text-center text-2xl font-bold leading-snug"><span className="whitespace-pre-line">{step.sentence}</span></p>
            {!step.practiceItem && step.ko && <p className="text-lg text-[#5b6580]">{step.ko}</p>}
            <p className="font-mono text-2xl tracking-[0.3em] text-[#5b6580]" aria-label={t('solo.lettersHint', { n: step.length })}>
              {hintFirst ? `${step.first}${'_'.repeat(Math.max(0, step.length - 1))}` : '_'.repeat(step.length)}
            </p>
            {!answered && (
              <form
                className="flex w-full flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void checkText();
                }}
              >
                <input
                  ref={inputRef}
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="min-h-14 w-full rounded-2xl border border-[#d9d3c3] bg-white px-4 text-center text-3xl font-bold text-deep-navy outline-none focus:ring-4 focus:ring-warm-yellow"
                />
                <button type="submit" disabled={!text.trim() || busy} className={`${btn} bg-[#3b5bdb] text-white`}>
                  {t('solo.check')}
                </button>
              </form>
            )}
          </>
        )}

        {step.t === 'orderWrite' && (() => {
          // 주어진 낱말 칸을 눌러 아래 글칸에 이어 붙이거나 직접 써도 된다. 이미 쓴 낱말은 흐려진다.
          const left = new Map<string, number>();
          for (const w of looseNorm(text).split(' ').filter(Boolean)) left.set(w, (left.get(w) ?? 0) + 1);
          return (
            <>
              <p className="text-xl font-bold">{t('solo.writeQ')}</p>
              <p className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-4 text-center text-2xl font-bold leading-snug whitespace-pre-line">{step.ko}</p>
              <p className="text-center text-base text-[#5b6580]">{t('solo.writeBank')}</p>
              <div className="flex w-full flex-wrap justify-center gap-2">
                {step.words.map((w, n) => {
                  const key = looseNorm(w);
                  const have = step.practiceItem ? (' '+looseNorm(text)+' ').split(' '+key+' ').length - 1 : left.get(key) ?? 0;
                  // 같은 낱말이 여러 번 나와도 쓴 만큼만 흐려진다
                  const seenBefore = step.words.slice(0, n).filter((x) => looseNorm(x) === key).length;
                  const used = have > seenBefore;
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={answered || busy || (!!step.practiceItem && used)}
                      onClick={() => setText((cur) => `${cur.trim() ? `${cur.trim()} ` : ''}${w}`)}
                      className={`min-h-12 rounded-xl px-3 text-2xl font-bold [touch-action:manipulation] ${used ? 'bg-[#efe8d4] text-[#5b6580]' : 'bg-white text-deep-navy shadow-[0_4px_0_#9aa3b5]'}`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
              {!answered && (
                <form
                  className="flex w-full flex-col gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void checkText();
                  }}
                >
                  <input
                    ref={inputRef}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    autoComplete="off"
                    autoCapitalize="sentences"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={t('solo.writePlaceholder')}
                    className="min-h-14 w-full rounded-2xl border border-[#d9d3c3] bg-white px-4 text-center text-2xl font-bold text-deep-navy outline-none focus:ring-4 focus:ring-warm-yellow"
                  />
                  <div className="flex w-full gap-3">
                    <button type="button" onClick={() => setText((cur) => cur.trim().split(/\s+/).slice(0, -1).join(' '))} disabled={!text.trim()} className={`${btn} flex-1 bg-[#efe8d4]`}>
                      {t('solo.erase')}
                    </button>
                    <button type="submit" disabled={!text.trim() || busy} className={`${btn} flex-1 bg-[#3b5bdb] text-white`}>
                      {t('solo.check')}
                    </button>
                  </div>
                </form>
              )}
            </>
          );
        })()}

        {step.t === 'condWrite' && (
          <>
            <p className="text-xl font-bold">{t('solo.condQ')}</p>
            <p className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-4 text-center text-2xl font-bold leading-snug whitespace-pre-line">{step.ko}</p>
            <ul className="w-full space-y-1.5 rounded-2xl bg-white ring-1 ring-[#eadfc5] px-4 py-3 text-left text-lg" aria-label={t('solo.condTitle')}>
              <li className="text-base font-bold text-[#5b6580]">{t('solo.condTitle')}</li>
              {step.conditions.map((c, i) => {
                const r = text.trim() ? checkCondition(c, text) : null;
                return (
                  <li key={i} className="flex items-start gap-2">
                    <span className={`material-symbols-outlined mt-0.5 shrink-0 text-[20px] ${r === true ? 'text-emerald-600' : r === false ? 'text-[#3b5bdb]' : 'text-[#5b6580]'}`}>
                      {r === true ? 'check_circle' : r === false ? 'radio_button_unchecked' : 'circle'}
                    </span>
                    <span className={r === true ? 'text-[#1c2742]' : 'text-[#5b6580]'}>{c.text}</span>
                  </li>
                );
              })}
            </ul>
            {!answered && (
              <form
                className="flex w-full flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void checkText();
                }}
              >
                <textarea
                  value={text}
                  rows={2}
                  onChange={(e) => setText(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="sentences"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={t('solo.writePlaceholder')}
                  className="w-full rounded-2xl border border-[#d9d3c3] bg-white px-4 py-3 text-center text-2xl font-bold text-deep-navy outline-none focus:ring-4 focus:ring-warm-yellow"
                />
                <button type="submit" disabled={!text.trim() || busy} className={`${btn} bg-[#3b5bdb] text-white`}>
                  {t('solo.check')}
                </button>
              </form>
            )}
            {phase === 'right' && (
              <div className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-3 text-center">
                <p className="text-base text-[#5b6580]">{t('solo.condYours')}</p>
                <p className="text-xl font-bold">{text}</p>
                {modelNote && (
                  <>
                    <p className="mt-2 text-base text-[#5b6580]">{t('solo.condModel')}</p>
                    <p className="text-xl font-bold text-emerald-600">{modelNote}</p>
                  </>
                )}
                <p className="mt-2 text-sm text-[#5b6580]">{t('solo.condTeacher')}</p>
              </div>
            )}
          </>
        )}

        {step.t === 'fixError' && (() => {
          const tokens = fixTokens(step.wrong);
          const edited = Object.keys(fixEdits).length > 0;
          return (
            <>
              <p className="text-xl font-bold">{t('solo.fixQ')}</p>
              <p className="text-center text-base text-[#5b6580]">{t('solo.fixHow')}</p>
              <div className="flex w-full flex-wrap items-center justify-center gap-2 rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-3 py-4" aria-live="polite">
                {tokens.map((w, i) => {
                  const changed = i in fixEdits;
                  if (fixOpen === i && !answered) {
                    return (
                      <input
                        key={i}
                        autoFocus
                        value={fixEdits[i] ?? w}
                        onChange={(e) => setFixEdits((cur) => ({ ...cur, [i]: e.target.value }))}
                        onBlur={() => {
                          setFixOpen(null);
                          setFixEdits((cur) => {
                            // 처음과 같으면 고친 것으로 치지 않는다
                            if (cur[i] !== undefined && cur[i].trim() === w) {
                              const { [i]: _drop, ...rest } = cur;
                              return rest;
                            }
                            return cur;
                          });
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        size={Math.max(4, (fixEdits[i] ?? w).length + 1)}
                        className="min-h-12 rounded-xl bg-white px-3 text-center text-2xl font-bold text-deep-navy outline-none ring-4 ring-warm-yellow"
                      />
                    );
                  }
                  const shown = changed ? fixEdits[i].trim() : w;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={answered || busy}
                      onClick={() => setFixOpen(i)}
                      className={`min-h-12 rounded-xl px-3 text-2xl font-bold [touch-action:manipulation] ${changed ? 'bg-[#3b5bdb] text-white' : 'bg-white ring-1 ring-[#eadfc5] text-white shadow-[0_4px_0_#9aa3b5]'}`}
                    >
                      {shown || '∅'}
                    </button>
                  );
                })}
              </div>
              {edited && !answered && <p className="text-center text-lg text-[#5b6580]">{t('solo.fixResult')} <span className="font-bold text-[#3b5bdb]">{applyFixEdits(step.wrong, fixEdits) || '…'}</span></p>}
              {step.ko && <p className="text-lg text-[#5b6580]">{step.ko}</p>}
              {!answered && (
                <div className="flex w-full gap-3">
                  <button type="button" onClick={() => { setFixEdits({}); setFixOpen(null); }} disabled={!edited} className={`${btn} flex-1 bg-[#efe8d4]`}>
                    {t('solo.fixReset')}
                  </button>
                  <button type="button" onClick={() => void checkFixError()} disabled={!edited || busy} className={`${btn} flex-1 bg-[#3b5bdb] text-white`}>
                    {t('solo.check')}
                  </button>
                </div>
              )}
              {answered && step.why && <p className="text-center text-lg text-[#5b6580]">💡 {step.why}</p>}
            </>
          );
        })()}

        {step.t === 'lineOrder' && (
          <>
            <p className="text-xl font-bold">{t('solo.lineOrderQ')}</p>
            {step.clip && (
              <button type="button" disabled={clipPlaying} onClick={() => void playClip(step.clip!)} className="flex items-center gap-2 rounded-full bg-[#3b5bdb] px-5 py-2 text-lg font-bold text-white disabled:opacity-60">
                <span className="material-symbols-outlined">{clipPlaying ? 'graphic_eq' : 'play_arrow'}</span>
                {t('solo.listenLine')}
              </button>
            )}
            <ol className="flex min-h-20 w-full flex-col gap-2 rounded-2xl border-2 border-dashed border-[#d9d3c3] p-3" aria-live="polite">
              {typed.length === 0 && <li className="text-center text-base text-[#5b6580]">{t('solo.lineOrderEmpty')}</li>}
              {typed.map((n, k) => (
                <li key={k}>
                  <button type="button" disabled={answered} onClick={() => setTyped((a) => a.filter((_, j) => j !== k))} className="flex w-full items-center gap-2 rounded-xl bg-white px-3 py-2 text-left text-xl font-bold text-deep-navy">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-deep-navy text-base text-white">{k + 1}</span>
                    {step.pieces[n]}
                  </button>
                </li>
              ))}
            </ol>
            <div className="flex w-full flex-col gap-2">
              {step.pieces.map((p, n) => (
                <button
                  key={n}
                  type="button"
                  disabled={typed.includes(n) || answered || busy}
                  onClick={() => setTyped((a) => [...a, n])}
                  className="rounded-xl bg-white ring-1 ring-[#eadfc5] px-4 py-3 text-left text-xl font-bold text-deep-navy shadow-[0_4px_0_#9aa3b5] [touch-action:manipulation] disabled:opacity-30"
                >
                  {p}
                </button>
              ))}
            </div>
            {!answered && (
              <div className="flex w-full gap-3">
                <button type="button" onClick={() => setTyped((a) => a.slice(0, -1))} disabled={typed.length === 0} className={`${btn} flex-1 bg-[#efe8d4]`}>
                  {t('solo.erase')}
                </button>
                <button type="button" onClick={() => void checkLineOrder()} disabled={typed.length !== step.pieces.length || busy} className={`${btn} flex-1 bg-[#3b5bdb] text-white`}>
                  {t('solo.check')}
                </button>
              </div>
            )}
          </>
        )}

        {step.t === 'unscramble' && !practiceGame && (
          <>
            <p className="text-xl font-bold">{t('solo.unscrambleQ')}</p>
            {step.clip && (
              <button type="button" disabled={clipPlaying} onClick={() => void playClip(step.clip!)} className="flex items-center gap-2 rounded-full bg-[#3b5bdb] px-5 py-2 text-lg font-bold text-white disabled:opacity-60">
                <span className="material-symbols-outlined">{clipPlaying ? 'graphic_eq' : 'play_arrow'}</span>
                {t('solo.listenLine')}
              </button>
            )}
            <div className="flex min-h-20 w-full flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#d9d3c3] p-3" aria-live="polite">
              {typed.map((n, k) => (
                <button key={k} type="button" disabled={answered} onClick={() => setTyped((a) => a.filter((_, j) => j !== k))} className="rounded-xl bg-white px-3 py-2 text-2xl font-bold text-deep-navy">
                  {step.words[n]}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {step.words.map((w, n) => (
                <button
                  key={n}
                  type="button"
                  disabled={typed.includes(n) || answered || busy}
                  onClick={() => setTyped((a) => [...a, n])}
                  className="rounded-xl bg-white ring-1 ring-[#eadfc5] px-3 py-2 text-2xl font-bold text-deep-navy shadow-[0_4px_0_#9aa3b5] [touch-action:manipulation] disabled:opacity-30"
                >
                  {w}
                </button>
              ))}
            </div>
            {!answered && (
              <div className="flex w-full gap-3">
                <button type="button" onClick={() => setTyped((a) => a.slice(0, -1))} disabled={typed.length === 0} className={`${btn} flex-1 bg-[#efe8d4]`}>
                  {t('solo.erase')}
                </button>
                {!history && <button type="button" onClick={() => void checkUnscramble()} disabled={typed.length !== step.words.length || busy} className={`${btn} flex-1 bg-[#3b5bdb] text-white`}>
                  {t('solo.check')}
                </button>}
              </div>
            )}
          </>
        )}

        {/* 결과 말풍선 */}
        {isQuestion && phase === 'wrong1' && <Banner tone="try">{replayingEvidence && !heard ? '답의 단서가 되는 문장만 다시 들어 봐요.' : hintFirst ? t('solo.tryAgainHint') : t('solo.tryAgain')}</Banner>}
        {isQuestion && phase === 'right' && <Banner tone="ok">{step.t==='condWrite' && step.practiceItem ? '분량 조건을 채웠어요. 예시와 뜻을 비교해 보세요.' : t('solo.great')}</Banner>}
        {answered && 'practiceExplanation' in step && step.practiceExplanation && (
          <div className="rounded-2xl bg-white p-4 text-lg text-deep-navy">{step.practiceExplanation}</div>
        )}
        {isQuestion && phase === 'shown' && (
          <Banner tone="show">
            {t('solo.answerIs')} <span className="font-bold">{shownAnswer ?? ''}</span>
          </Banner>
        )}
        {isQuestion && (phase === 'shown' || (phase === 'wrong1' && (practiceGame || wrong.length >= 2))) && (step as { tip?: string }).tip && (
          <div className="w-full rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] px-4 py-3 text-center text-lg text-[#5b6580]">
            <span className="mr-2 font-bold text-[#3b5bdb]">{t('solo.whyTip')}</span>
            {(step as { tip?: string }).tip}
          </div>
        )}
        {error && <p className="text-center text-lg text-[#3b5bdb]" role="alert">{t('solo.error')}</p>}

        {isQuestion && answered && (
          <button type="button" disabled={busy} onClick={() => (phase === 'right' || !advanced ? void next() : goOn())} className={`${btn} w-full bg-[#3b5bdb] text-white`}>
            {t('solo.next')}
          </button>
        )}

        {!history && (!('practiceItem' in step) || phase==='wrong1') && step.t !== 'intro' && step.t !== 'test' && step.t !== 'watch' && step.t !== 'lineSing' && step.t !== 'fadeRead' && step.t !== 'roleplay' && step.t !== 'rainbowSpeak' && step.t !== 'rainbowStructure' && !answered && !needsEvidence && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void next(true)}
            className="mt-auto rounded-full border border-[#d9d3c3] px-5 py-2 text-base text-[#5b6580] hover:bg-[#efe8d4]"
          >
            {t('solo.dontKnow')}
          </button>
        )}
        {!isQuestion && phase === 'shown' && (
          <button type="button" onClick={goOn} className={`${btn} w-full bg-[#3b5bdb] text-white`}>
            {t('solo.next')}
          </button>
        )}
        {preview && <p className="text-sm text-[#5b6580]">{t('solo.previewNote')}</p>}
        {CARD_TYPES.includes(step.t) && (() => {
          let a = idx;
          while (a > 0 && CARD_TYPES.includes(steps[a - 1].t)) a--;
          let b = idx;
          while (b + 1 < steps.length && CARD_TYPES.includes(steps[b + 1].t)) b++;
          const total = b - a + 1;
          if (total < 2) return null;
          return (
            <div className="flex w-full items-center justify-center gap-3 text-[#5b6580]">
              <button
                type="button"
                onClick={goBackCard}
                disabled={idx === a}
                aria-label={t('solo.cardPrev')}
                className="flex min-h-11 items-center gap-1 rounded-full border border-[#d9d3c3] px-4 text-base font-bold disabled:opacity-30"
              >
                <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                {t('solo.cardPrev')}
              </button>
              <span className="text-base tabular-nums" aria-label={t('solo.cardPos', { n: idx - a + 1, of: total })}>
                {total <= 12
                  ? Array.from({ length: total }, (_, i) => (
                      <span key={i} className={`mx-0.5 inline-block h-2.5 w-2.5 rounded-full ${i === idx - a ? 'bg-[#3b5bdb]' : 'bg-[#d9d3c3]'}`} />
                    ))
                  : t('solo.cardPos', { n: idx - a + 1, of: total })}
              </span>
            </div>
          );
        })()}
      </main>
    </div>
  );
}

function RulePhonemes({ sounds, onAudio }: {
  sounds: { ruleId: string; letter: string }[];
  onAudio: () => void;
}) {
  const { t } = useTranslation();
  const active = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      stopPhoneme();
    };
  }, []);

  async function play(ruleId: string) {
    setPlaying(true);
    setFailed(false);
    const ok = await playPhoneme(ruleId);
    if (!active.current) return;
    setPlaying(false);
    setFailed(!ok);
    if (ok) onAudio();
  }

  return (
    <div className="space-y-2 text-center">
      <div className="flex flex-wrap justify-center gap-2">
        {sounds.filter(({ ruleId }) => hasPhoneme(ruleId)).map(({ ruleId, letter }) => (
          <button key={ruleId} type="button" disabled={playing} onClick={() => void play(ruleId)}
            className="min-h-12 rounded-full bg-[#3b5bdb] px-5 font-bold text-white disabled:opacity-60">
            {t('solo.listenPhoneme', { letter })}
          </button>
        ))}
      </div>
      {failed && <p role="status">{t('solo.audioPlaybackFailed')}</p>}
    </div>
  );
}

function Picture({ url, wide = false }: { url: string | null; wide?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) return null;
  return (
    <img
      src={url}
      alt=""
      onError={() => setBroken(true)}
      className={wide ? 'w-full max-w-md rounded-3xl bg-white object-cover' : 'max-h-56 w-full max-w-sm rounded-3xl bg-white object-contain p-2 sm:max-h-64'}
    />
  );
}

function Options({ options, wrong, phase, onPick, disabled }: { options: string[]; wrong: number[]; phase: Phase; onPick: (i: number) => void; disabled?: boolean }) {
  return (
    <div className="grid w-full gap-3">
      {options.map((o, i) => (
        <button
          key={i}
          type="button"
          disabled={disabled || wrong.includes(i) || phase === 'right' || phase === 'shown'}
          onClick={() => onPick(i)}
          className={`min-h-16 rounded-2xl px-4 py-2 text-xl font-bold leading-snug [touch-action:manipulation] sm:text-2xl ${wrong.includes(i) ? 'bg-white shadow-sm ring-1 ring-[#eadfc5] text-[#5b6580] line-through' : 'bg-white text-deep-navy shadow-[0_4px_0_#9aa3b5] active:translate-y-0.5 active:shadow-none'}`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function Banner({ tone, children }: { tone: 'ok' | 'try' | 'show'; children: React.ReactNode }) {
  const cls = tone === 'ok' ? 'bg-emerald-100 text-emerald-800' : tone === 'try' ? 'bg-[#dbe4ff] text-[#3b5bdb]' : 'bg-sky-100 text-sky-800';
  const anim = tone === 'ok' ? 'solo-pop' : tone === 'try' ? 'solo-shake' : '';
  return <div className={`w-full rounded-2xl px-4 py-3 text-center text-xl ${cls} ${anim}`}>{children}</div>;
}
