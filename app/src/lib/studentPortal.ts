import { supabase } from './supabase';

/**
 * 학생 포털 — 이름과 보호자 전화번호로 로그인한다.
 * 이메일 계정(Supabase Auth)을 쓰지 않는다. 서버 함수는 supabase/045_student_portal.sql.
 */
const TOKEN_KEY = 'classbank.studentToken';

export type PortalErrorKind = 'bad_login' | 'ambiguous_login' | 'locked' | 'expired' | 'network' | 'unknown';

export class PortalError extends Error {
  kind: PortalErrorKind;
  constructor(kind: PortalErrorKind) {
    super(kind);
    this.kind = kind;
  }
}

export interface PortalHomework {
  vocabulary?: import('./homework/vocabularySchedule').VocabularyProgress;
  daily?: {mode:'deadline'|'mastery'|'target'; day:string; done:boolean; expired:boolean; words:number; activities:number; unconfirmed:number|null};
  activity_count?: number;
  started?: boolean;
  readyToSubmit?: boolean;
  watchSubmitted?: boolean;
  finished_at?: string | null;
  title: string;
  due_at: string | null;
  access: string;
  done: boolean;
}

export interface PortalLesson {
  learning_path?: boolean;
  path_waiting?: boolean;
  path_due_at?: string | null;
  path_starts_at?: string | null;
  path_first_completed?: boolean;
  path_round?: number;
  id: string;
  name: string;
  minutes: number;
  progress: number;
  total: number;
  done: boolean;
  due_at: string | null;
  kind?: 'lesson' | 'homework' | 'review';
}

export interface PortalHome {
  points?: {balance: number; unit: string} | null;
  /** 선생님이 닫은 기능이면 false(074 이후 서버가 준다) */
  features?: { solo?: boolean; homework?: boolean };
  name: string;
  lessons: PortalLesson[];
  academy: string;
  class_name: string;
  homework: PortalHomework[];
}

function toError(err: unknown): PortalError {
  const msg = String((err as { message?: string })?.message ?? err ?? '');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return new PortalError('network');
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) return new PortalError('network');
  for (const k of ['bad_login', 'ambiguous_login', 'locked', 'expired'] as const) if (msg.includes(k)) return new PortalError(k);
  return new PortalError('unknown');
}

async function rpc<T>(fn: string, args: Record<string, unknown>, fallback?: string): Promise<T> {
  let res;
  try {
    res = await supabase.rpc(fn, args);
  } catch (e) {
    throw toError(e);
  }
  if (fallback && (res.error?.code === 'PGRST202' || res.error?.code === '42883' ||
    (!res.error && (!res.data || Array.isArray(res.data))))) return rpc<T>(fallback, args);
  if (res.error) throw toError(res.error);
  const data = res.data as T & { error?: string };
  if (data && typeof data === 'object' && 'error' in data && data.error) throw toError(data.error);
  return data;
}

let volatileToken: string | null = null;

function readSession(storage: 'sessionStorage' | 'localStorage'): string | null {
  try {
    return window[storage].getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
function writeSession(storage: 'sessionStorage' | 'localStorage', value: string | null) {
  try {
    if (value === null) window[storage].removeItem(TOKEN_KEY);
    else window[storage].setItem(TOKEN_KEY, value);
  } catch {
    /* 저장이 막힌 브라우저면 이번 방문에서만 쓴다 */
  }
}

/** 학원 코드가 미리 적힌 학생 주소 — 학생이 코드를 따로 치지 않게 한다 */
export function studentLink(code: string): string {
  return `${window.location.origin}/s?c=${encodeURIComponent(code)}`;
}

/** 주소의 ?c=코드(6자리 영문·숫자) */
export function codeFromUrl(): string {
  const c = new URLSearchParams(window.location.search).get('c') ?? '';
  const clean = c.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return clean.length === 6 ? clean : '';
}

export const savedToken = () => volatileToken ?? readSession('sessionStorage') ?? readSession('localStorage');

export function homeworkCodeFromUrl(): string {
  const code = new URLSearchParams(window.location.search).get('hw') ?? '';
  return /^\d{6}$/.test(code) ? code : '';
}

export async function studentLogin(code: string, name: string, phone: string, homeworkCode = '', remember = false): Promise<string> {
  const credentials = {
    p_name: name.trim(),
    p_phone: phone,
    p_device: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 100) : null,
  };
  const academyCode = code.trim().toUpperCase();
  const r = homeworkCode
    ? await rpc<{ token: string }>('student_login_for_homework', { ...credentials, p_homework_code: homeworkCode })
    : academyCode
      ? await rpc<{ token: string }>('student_login', { ...credentials, p_code: academyCode })
      : await rpc<{ token: string }>('student_login_by_phone', credentials);
  forgetStudentToken();
  volatileToken = r.token;
  writeSession(remember ? 'localStorage' : 'sessionStorage', r.token);
  return r.token;
}

export async function studentHome(token: string): Promise<PortalHome> {
  type Row = PortalHomework & {submission?: true | import('../components/homework/submissionReview').PracticeSnapshot | null};
  const home=await rpc<Omit<PortalHome,'homework'> & {homework:Row[]}>('student_home_with_vocab_schedule', { p_token: token }, 'student_home');
  const homework = await Promise.all(home.homework.map(async ({submission, ...h}) => {
    if (h.finished_at || h.done) return {...h,done:true};
    if (!submission) return h;
    const readyToSubmit = submission === true ||
      await (await import('../components/homework/submissionReview')).practiceComplete(submission);
    return {...h,readyToSubmit};
  }));
  return {...home,homework};
}

/** 학생이 끝낸 숙제(날짜별 도장) — 068 student_stamps */
export interface HomeworkFollowup { title: string; issued: string; done: string | null }
export interface PortalStamp {
  retainedId?: string;
  revision?: number;
  followups?: HomeworkFollowup[];
  kind?: 'done' | 'missing' | 'attendance' | 'watch';
  video?: string;
  views?: number;
  target?: number;
  day: string;
  title: string;
}
export async function studentStamps(token: string, from: string, to: string): Promise<PortalStamp[]> {
  return rpc<PortalStamp[]>('student_stamps', { p_token: token, p_from: from, p_to: to });
}

export async function studentLogout(token: string): Promise<void> {
  // Remove local access synchronously, including when the device is offline.
  forgetStudentToken();
  await supabase.rpc('student_logout', { p_token: token });
}

export function forgetStudentToken() {
  volatileToken = null;
  writeSession('sessionStorage', null);
  writeSession('localStorage', null);
}

/** 전화번호 입력 보기 좋게: 010-1234-5678 */
export function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
}

/* ---------------- 원장·선생님 쪽: 학원 학생 코드, 학부모 번호 등록 ---------------- */

export interface GuardianStatus {
  student_id: string;
  last4: string;
  consent_at: string;
  record_consent_at?: string | null;
}

export async function fetchStudentCode(): Promise<string> {
  const { data, error } = await supabase.rpc('academy_student_code');
  if (error) throw new Error(error.message);
  return data as string;
}

export async function resetStudentCode(): Promise<string> {
  const { data, error } = await supabase.rpc('academy_student_code_reset');
  if (error) throw new Error(error.message);
  return data as string;
}

export async function fetchGuardianStatus(): Promise<GuardianStatus[]> {
  const { data, error } = await supabase.rpc('student_guardian_status');
  if (error) throw new Error(error.message);
  return (data ?? []) as GuardianStatus[];
}

export async function saveGuardianPhone(studentId: string, phone: string, consent: boolean): Promise<void> {
  const { error } = await supabase.rpc('student_guardian_set', { p_student: studentId, p_phone: phone, p_consent: consent });
  if (error) throw new Error(error.message);
}

export async function revealGuardianPhone(studentId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('student_guardian_reveal', { p_student: studentId });
  if (error) throw new Error(error.message);
  return (data as string | null) ?? null;
}

export async function clearGuardianPhone(studentId: string): Promise<void> {
  const { error } = await supabase.rpc('student_guardian_clear', { p_student: studentId });
  if (error) throw new Error(error.message);
}
