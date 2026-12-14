/**
 * 학생 숙제 서버 호출(로그인 없음 — 숙제 열쇠 하나로). 답·진행 기록은 보내기 전에 이 기기에 먼저 적어 두고(대기열),
 * 인터넷이 끊기면 다시 연결됐을 때 같은 client_id 로 다시 보낸다 — 서버가 client_id 로 한 번만 남긴다.
 * 학생 이름·id 는 URL·저장소에 남기지 않는다(열쇠만).
 */
import { supabase } from '../supabase';
import { PortalError } from '../studentPortal';
import { openDelivery, deliveryAction } from '../learningSensors/delivery';
import type { HwErrorKind, HwOpenInfo, HwStudentState, WatchReceipt, HwSubmitResult } from './types';

const tokenKey = (code: string) => `classbank.hw.${code}`;
const queueKey = (token: string) => `classbank.hwq.${token}`;

export function readToken(code: string): string | null {
  try {
    return localStorage.getItem(tokenKey(code));
  } catch {
    return null;
  }
}
export function saveToken(code: string, token: string) {
  try {
    localStorage.setItem(tokenKey(code), token);
  } catch {
    /* 새로고침하면 다시 들어오면 된다 */
  }
}
export function forgetToken(code: string) {
  try {
    localStorage.removeItem(tokenKey(code));
  } catch {
    /* 무시 */
  }
}

export class HwError extends Error {
  kind: HwErrorKind;
  constructor(kind: HwErrorKind) {
    super(kind);
    this.kind = kind;
  }
}

function toError(err: unknown): HwError {
  const msg = String((err as { message?: string })?.message ?? err ?? '');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return new HwError('network');
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) return new HwError('network');
  if (msg.includes('feature_closed')) return new HwError('feature_closed');
  for (const k of ['not_found', 'closed', 'past_due', 'bad_login', 'locked', 'incomplete'] as const) if (msg.includes(k)) return new HwError(k);
  return new HwError('unknown');
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  let res;
  try {
    res = await supabase.rpc(fn, args);
  } catch (e) {
    throw toError(e);
  }
  if (res.error) throw toError(res.error);
  const data = res.data as T & { error?: string };
  if (data && typeof data === 'object' && 'error' in data && data.error) throw toError(data.error);
  return data;
}

export const hwOpen = (code: string) => rpc<HwOpenInfo>('hw_open', { p_code: code });

export async function hwLoginName(code: string, name: string, pin: string): Promise<string> {
  const r = await rpc<{ token: string }>('hw_login_name', { p_code: code, p_name: name, p_pin: pin });
  saveToken(code, r.token);
  return r.token;
}

/** 개인 링크(QR) — 열쇠와 숙제 번호를 돌려준다 */
export async function hwOpenPersonal(access: string, portalToken?: string | null): Promise<{ token?: string; code: string; requires_login?: boolean }> {
  if (portalToken) return rpc('student_open_homework_target', {p_access:access,p_token:portalToken});
  const r = await rpc<{ token?: string; code: string; requires_login?: boolean }>('hw_open_personal', { p_access: access });
  if (r.token) saveToken(r.code, r.token);
  return r;
}

export async function hwOpenFromPortal(portalToken: string, code: string): Promise<string> {
  try {
    const { data, error } = await supabase.rpc('student_open_homework', { p_token: portalToken, p_code: code });
    if (error?.message === 'expired') throw new PortalError('expired');
    if (error || data?.error) throw error ?? data.error;
    return data.token;
  } catch (error) {
    if (error instanceof PortalError) throw error;
    throw toError(error);
  }
}

export const hwSpellingHint = (token:string,itemId:string,index:number,level:import('./spellingHints').HintLevel) =>
  rpc<import('./spellingHints').SpellingHint>('hw_spelling_hint',{p_token:token,p_item:itemId,p_index:index,p_level:level});

/** Recover offline answers without opening another sensor run or submitting the assignment. */
export async function syncHomeworkAnswers(token:string) {
  const sent=await flush(token);
  if(!sent.ok) throw sent.error??new HwError('network');
  return (await rpc<HwStudentState>('hw_state',{p_token:token})).answers;
}

export async function hwState(token: string): Promise<HwStudentState> {
  const state = await rpc<HwStudentState>('hw_state', { p_token: token });
  // Reopening a submitted assignment must not register a new learning run.
  if (state.finished || state.watchDay?.receipt || state.daily?.done || state.daily?.renew) return state;
  return openDelivery('homework', token, null, () => Promise.resolve(state)).catch(e => { throw toError(e); });
}

/** 영상 시청 기록(093) — 본 초를 서버에 알리고, 한 번 다 봤으면 completed */
export interface WatchReport {
  stampTotal?: number;
  stamped?: boolean;
  stampAwarded?: boolean;
  completed: boolean;
  views: number;
  target: number;
}
export const hwWatchReport = (token: string, itemId: string, viewKey: string, durationSec: number, watchedSec: number) =>
  rpc<WatchReport>('hw_watch_report', { p_token: token, p_item_id: itemId, p_view: viewKey, p_duration: Math.round(durationSec), p_watched: Math.round(watchedSec) });
/** 영상마다 목표 횟수와 본 날짜(한국 시간 YYYY-MM-DD) */
export interface WatchItemState {
  stampTotal?: number;
  today?: string;
  item_id: string;
  target: number;
  days: string[];
}
export const hwWatchState = (token: string) => rpc<WatchItemState[]>('hw_watch_state', { p_token: token });

/* ---------- 대기열 ---------- */

export type QueuedOp =
  | { op: 'submit'; runId?: string; clientId: string; itemId: string; qIndex: number; response: string; ms: number }
  | { op: 'progress'; clientId: string; itemId: string; event: 'shadow_line' | 'item_complete'; meta: Record<string, unknown> };

function readQueue(token: string): QueuedOp[] {
  try {
    return JSON.parse(localStorage.getItem(queueKey(token)) ?? '[]') as QueuedOp[];
  } catch {
    return [];
  }
}
function writeQueue(token: string, q: QueuedOp[]) {
  try {
    if (q.length) localStorage.setItem(queueKey(token), JSON.stringify(q));
    else localStorage.removeItem(queueKey(token));
  } catch {
    /* 저장소가 막힌 기기 — 메모리에서만 재시도 */
  }
}

async function send(token: string, op: QueuedOp): Promise<HwSubmitResult | null> {
  if (op.op === 'submit' && op.runId) return deliveryAction<HwSubmitResult>(op.runId, token, op.qIndex, 'answer', { response: op.response, client_id: op.clientId, ms: Math.round(op.ms) }).catch(e => { throw toError(e); });
  if (op.op === 'submit')
    return rpc<HwSubmitResult>('hw_submit', { p_token: token, p_item_id: op.itemId, p_q_index: op.qIndex, p_response: op.response, p_client_id: op.clientId, p_ms: Math.round(op.ms) });
  await rpc('hw_progress', { p_token: token, p_item_id: op.itemId, p_event: op.event, p_meta: op.meta, p_client_id: op.clientId });
  return null;
}

/** A recording card advances only after the server acknowledges the uploaded take.
 * Keep the take in IndexedDB on network failure; a queued background completion
 * could otherwise commit an older recording while the student re-records. */
export async function commitRecording(token: string, itemId: string, meta: Record<string, unknown>, clientId: string) {
  await send(token, { op: 'progress', clientId, itemId, event: 'item_complete', meta });
}

/** 대기열에 넣고 바로 보내 본다. 인터넷 문제면 'queued'(나중에 다시), 숙제가 닫혔으면 오류를 던진다. */
export async function enqueue(token: string, op: QueuedOp): Promise<HwSubmitResult | null | 'queued'> {
  writeQueue(token, [...readQueue(token), op]);
  // 앞에 밀린 것부터
  const flushed = await flush(token);
  if (!flushed.ok) {
    if (flushed.error && flushed.error.kind !== 'network') throw flushed.error;
    return 'queued';
  }
  return flushed.results.get(op.clientId) ?? null;
}

type FlushResult = { ok: boolean; results: Map<string, HwSubmitResult | null>; error?: HwError };
const flushing = new Map<string, Promise<FlushResult>>();
export function flush(token: string): Promise<FlushResult> {
  const running = flushing.get(token);
  if (running) return running;
  const next = drain(token).finally(() => flushing.delete(token));
  flushing.set(token, next);
  return next;
}
async function drain(token: string): Promise<FlushResult> {
  const results = new Map<string, HwSubmitResult | null>();
  let q = readQueue(token);
  while (q.length) {
    try {
      results.set(q[0].clientId, await send(token, q[0]));
    } catch (e) {
      const err = e instanceof HwError ? e : toError(e);
      // 진행 기록이 아직 못 끝난 활동이면(incomplete) 그 기록만 버린다 — 학생이 다시 끝내면 된다
      if (err.kind === 'incomplete') {
        q = readQueue(token).filter((op) => op.clientId !== q[0].clientId);
        writeQueue(token, q);
        continue;
      }
      return { ok: false, results, error: err };
    }
    const sentId = q[0].clientId;
    q = readQueue(token).filter((op) => op.clientId !== sentId);
    writeQueue(token, q);
  }
  return { ok: true, results };
}

export const pendingCount = (token: string) => readQueue(token).length;
/** 아직 못 보낸 답(이어 풀기 때 "이미 낸 답"으로 친다) */
export const pendingOps = (token: string) => readQueue(token);

export const hwShortResume = (token: string) => rpc<string | null>('hw_short_resume', { p_token: token });
export const hwDailyRoll = (token: string) => rpc<string>('hw_daily_roll', {p_token:token});

export async function hwFinish(token: string, shortRepeat = false, watchDay?:string) {
  const f = await flush(token);
  if (!f.ok) throw f.error ?? new HwError('network');
  if (watchDay) return rpc<WatchReceipt>('hw_submit_watch_day',{p_token:token,p_day:watchDay});
  return rpc<{ score: number; total: number } | { next_token: string } | {today_done:true}>(shortRepeat ? 'hw_short_finish' : 'hw_finish', { p_token: token });
}

export async function hwChoiceReview(token:string,id:string,index:number,step:string,response:string,ms:number,revision:string) {
  if(pendingCount(token)) await syncHomeworkAnswers(token);
  return rpc<HwSubmitResult>('hw_choice_review',{p_token:token,p_item:id,p_idx:index,p_step:step,p_response:response,p_ms:Math.round(ms),p_version:revision});
}
export async function hwRedo(token:string,revision:string,parts:unknown[]) {
  if(pendingCount(token)) await syncHomeworkAnswers(token);
  await rpc('hw_redo_activity',{p_token:token,p_revision:revision,p_parts:parts});
}
