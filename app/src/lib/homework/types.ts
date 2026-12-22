/**
 * Classbank Student 숙제 2단계(2026-10-05, `supabase/041_homework_v2.sql`) — 숙제·활동·문제의 모양.
 * 문제 하나는 서버 채점 형식(qtype + correct)이고, 학생에게 갈 때 서버가 correct 를 뺀다.
 */

/** choice: 보기 번호 · text: 철자 입력('/'로 여러 답) · order: 낱말·글자 순서(배열) */
export type HwQType = 'choice' | 'text' | 'order';

export const MAX_YOUTUBE_WATCH_VIEWS = 20;

/** 문제 화면 모양(채점과 무관, 그리기만) */
export type HwQStyle = 'meaning' | 'reverse' | 'picture' | 'listen' | 'blank' | 'spell' | 'letters' | 'sentence' | 'ox' | 'match' | 'content' | 'flash' | 'fade' | 'confuse' | 'whack' | 'fish' | 'balloon' | 'hangman' | 'dictation' | 'typepic' | 'hint' | 'copy' | 'swrite' | 'sfade' | 'frame' | 'monster' | 'claw' | 'maze' | 'plane' | 'group' | 'cross' | 'detective' | 'train' | 'rocket' | 'tower' | 'bridge' | 'splash';

/** 문제를 만든 낱말 카드 스냅샷 — 학습 기록에 같이 남아 추천 숙제 재료가 된다 */
export interface HwCard {
  word: string;
  meaning: string;
  imageUrl?: string | null;
  example?: string | null;
}

export interface HwQuestion {
  id: string;
  qtype: HwQType;
  style?: HwQStyle;
  prompt: string;
  /** 작은 보조 글(뜻 힌트 등) */
  sub?: string;
  imageUrl?: string | null;
  /** 읽어 줄 영어(듣고 고르기·철자) */
  speak?: string | null;
  choices?: string[];
  /** order: 섞인 조각 */
  tokens?: string[];
  /** order: 정답을 보여 줄 때 이을 글자(글자 '' · 낱말 ' ') */
  joiner?: string;
  /** 정답 — 학생 화면에는 오지 않는다(선생님 미리보기·만들 때만) */
  correct?: number | string | string[];
  skill: string;
  word: string;
  contentId?: string;
  difficulty?: number;
  conceptTags?: string[];
  /** 문제 생성 버전 */
  gen: string;
  card?: HwCard;
  round?: string;
  /** flash 문제: 낱말을 보여 주는 시간(밀리초). 지나면 가려지고 떠올려 쓴다 */
  flashMs?: number;
  /** 안내형 숙제의 철자 문제(힌트 설정 적용 대상) */
  guidedSpelling?: boolean;
  /** 빠진 알파벳 채우기: 정답은 빠진 글자 하나 */
  missingLetter?: boolean;
}

export type HwItemKind = 'quiz' | 'worksheet' | 'game' | 'shadowing';
export type HwGameKind = 'matchup' | 'anagram' | 'spelling' | 'whack' | 'fish' | 'balloon' | 'hangman' | 'monster' | 'claw' | 'maze' | 'plane' | 'group' | 'cross' | 'detective' | 'train' | 'rocket' | 'tower' | 'bridge' | 'splash';
export type HwSheetKind = 'choose' | 'blank' | 'order';

export interface HwShadowLine {
  s: number;
  e: number;
  en: string;
  ko?: string;
  speaker?: string | null;
}

export interface HwItemContent {
  questions: HwQuestion[];
  /** 쉐도잉 */
  videoId?: string;
  clipId?: string;
  lines?: HwShadowLine[];
}

export interface HwItemConfig {
  /** Local game content. Game rounds are never submitted as graded homework questions. */
  reviewPlay?: { version: 1; game: import('./materialReviewGames').ReviewGame; rounds: HwQuestion[] };
  /** Teacher-added videos use the existing server watch checks. */
  watchSegment?: boolean;
  youtubePlaylist?: boolean;
  watchAutoplay?: boolean;
  watchDailyMax?: number;
  materialList?: { id: string; name: string; kind: 'word' | 'sentence'; version: string };
  grammarWordSource?: import('../grammarCoreWords').GrammarWordReference;
  /** Versioned homework activity, while preserving the legacy item and player contracts. */
  block?: import('./blocks').HomeworkBlock;
  game?: HwGameKind;
  sheets?: HwSheetKind[];
  legacy?: boolean;
  /** 유치원 친구용 화면(큰 버튼·목소리 안내·도장) */
  kids?: boolean;
  /** 영상 하나를 끝까지 보면 끝나는 활동(유치원 영상 보기 숙제) */
  watch?: boolean;
  /** 영상 보기 활동: 한 영상을 끝까지 몇 번 보면 끝나는지(1~10, 093) */
  targetViews?: number;
  /** 맞춤 칸(초안 전용): 보낼 때 학생마다 추천 엔진이 활동으로 채운다 — 배정된 숙제에는 남지 않는다 */
  slot?: import('./slots').SlotConfig;
}

export interface HwItemDraft {
  kind: HwItemKind;
  title: string;
  config: HwItemConfig;
  content: HwItemContent;
}

export interface HwItem extends HwItemDraft {
  id: string;
}

/** 만들 숙제의 활동 구성(5·10·15분 추천 또는 직접 설정) */
export interface HwPlan {
  quizMeaning: number;
  quizListen: number;
  quizPicture: number;
  sheetChoose: number;
  sheetBlank: number;
  sheetOrder: number;
  gameMatchup: number;
  gameAnagram: number;
  gameSpelling: number;
  /** 쉐도잉 문장 수(0 이면 쉐도잉 없음) */
  shadowLines: number;
  /** 쉐도잉 뒤 내용 확인 문제 */
  contentCheck: boolean;
}

/* ---------- 서버 응답 ---------- */

export interface HwServerAnswer {
  item_id: string;
  q_index: number;
  correct: boolean;
  response: string | null;
  answer: string | null;
}

export interface HwServerItemAttempt {
  item_id: string;
  finished: boolean;
  score: number;
  total: number;
  meta: { revision?:string; choiceReview?: Record<string,{studied?:boolean;correct?:boolean}>; listens?: number; repeats?: number; lines?: number; recording?: string | null; response?: string | null; recordingCheck?: string };
}

export interface WatchReward {
  views:number; goal:number; videos:number; stamps:number; regular:boolean; final:boolean;
}
export interface WatchReceipt { score:number; total:number; reward:WatchReward }
export interface HwStudentState {
  watchDay?: { day:string; serverTime:string; capped:string[]; regularDone:boolean; receipt:WatchReceipt|null };
  vocabulary?: import('./vocabularySchedule').VocabularyProgress;
  daily?: {day:string; done:boolean; renew:boolean};
  finished_at?: string;
  shortRepeat?: { round: number; minimum: number; threshold: number | null; lastScore: number | null; lastTotal: number | null };
  sensor_runs?: Record<string, string>;
  title: string;
  name: string;
  due_at: string | null;
  finished: boolean;
  items: HwItem[];
  answers: HwServerAnswer[];
  item_attempts: HwServerItemAttempt[];
}

export interface HwOpenInfo {
  title: string;
  class_name: string | null;
  due_at: string | null;
  closed: boolean;
  past_due: boolean;
  count: number;
  kinds: HwItemKind[];
}

export interface HwSubmitResult {
  correct: boolean;
  answer: string | null;
  first: boolean;
}

/** 학생 화면의 오류 종류(서버 코드 → 쉬운 문구) */
export type HwErrorKind = 'not_found' | 'feature_closed' | 'closed' | 'past_due' | 'bad_login' | 'locked' | 'network' | 'incomplete' | 'unknown';
