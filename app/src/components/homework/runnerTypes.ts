import type { WatchReward } from '../../lib/homework/types';
import type { SensorContext } from '../../lib/learningSensors/core';
import type { WatchItemState, WatchReport } from '../../lib/homework/studentApi';
import type { HintLevel, SpellingHint } from '../../lib/homework/spellingHints';

/** 숙제 진행 화면들이 같이 쓰는 모양 */

/** 답 하나의 결과. correct=null 은 인터넷이 끊겨 아직 채점 전(이 기기에 저장해 둠) */
export interface AnswerResult {
  correct: boolean | null;
  /** 정답 글(채점한 뒤에만) */
  answer: string | null;
}

/** 진행 화면이 서버(또는 미리보기)를 부르는 방법 */
export interface RunnerApi {
  sensor?: Omit<SensorContext, 'resource' | 'runId'> & { runs?: Record<string, string> };
  cacheScope?: string;
  review?: (id:string,index:number,step:'intro'|'study'|'retry',response:string,ms:number,revision:string)=>Promise<AnswerResult>;
  redo?: (revision:string,parts:RedoPart[])=>Promise<void>;
  syncAnswers?: () => Promise<Map<string,AnswerResult>>;
  uploadRecording?: (itemId: string, blob: Blob, duration: number) => Promise<string>;
  submit: (itemId: string, qIndex: number, response: string, ms: number) => Promise<AnswerResult>;
  progress: (itemId: string, event: 'shadow_line' | 'item_complete', meta: Record<string, unknown>) => Promise<void>;
  /** 영상 시청 기록(093). 없으면(미리보기·093 전) 영상 끝(ENDED)만으로 끝난 것으로 본다 */
  watch?: {
    report: (itemId: string, viewKey: string, durationSec: number, watchedSec: number, ended?: boolean) => Promise<WatchReport>;
    state: () => Promise<WatchItemState[]>;
  };
  /** 철자 힌트 요청(안내형 철자 문제). level 0=현재 상태 조회 */
  spellingHint?: (itemId: string, qIndex: number, level: HintLevel) => Promise<SpellingHint>;
  /** 끝내기. answers 가 오면(서버가 다시 채점한 결과) 결과 화면이 그걸 쓴다 */
  finish: () => Promise<{ score: number; total: number; reward?: WatchReward; answers?: Map<string, AnswerResult> } | { nextRound: true }>;
}

export type SaveState = 'saved' | 'saving' | 'offline' | 'error';

export const answerKey = (itemId: string, qIndex: number) => `${itemId}:${qIndex}`;

export type RedoPart={
  id:string; previous:string;
  answers:{response:string;ms:number;retry?:string}[];
  meta?:Record<string,unknown>;
};
