export type Role = 'owner' | 'teacher' | 'student' | 'admin';

export interface Academy {
  id: string;
  name: string;
  point_unit: string;
  logo_url: string | null;
  created_at: string;
  plan: 'free' | 'paid';
  plan_status: 'active' | 'pending_cancel';
  next_billing_at: string | null;
  card_brand: string | null;
  card_last4: string | null;
  /** 019 결제 컬럼 — 결제 실패 횟수·유료 만료일(원장 화면 결제 안내 띠에 쓴다) */
  billing_failure_count?: number;
  plan_expires_at?: string | null;
  /** 14일 전체 체험 종료일(080, 한국 날짜) — 이 날까지는 유료와 같은 기능 */
  trial_ends_at?: string | null;
  /** 학원별 기능 열기·닫기(074) — 적지 않은 칸은 기본값(lib/features.ts) */
  features?: Partial<Record<'group' | 'solo' | 'homework', boolean>> | null;
}

export interface Profile {
  free_game_choices?: GameType[];
  id: string;
  academy_id: string | null;
  role: Role;
  display_name: string;
  created_at: string;
}

export interface ClassRow {
  id: string;
  academy_id: string;
  name: string;
  sort_order: number;
  /** 수업 요일·시간(084a). 없으면 null/undefined. */
  schedule?: { days: number[]; time: string; minutes: number } | null;
  created_at: string;
}

export interface Student {
  id: string;
  academy_id: string;
  class_id: string;
  name: string;
  claim_code: string;
  user_id: string | null;
  created_at: string;
}

export interface Preset {
  id: string;
  academy_id: string;
  label: string;
  delta: number;
  sort_order: number;
  /** 숙제 캘린더에 반영할 프리셋인지 (양수=완료, 음수=미제출) */
  is_homework: boolean;
  created_at: string;
}

export interface BillingHistoryRow {
  id: string;
  academy_id: string;
  billed_at: string;
  period_start: string;
  period_end: string;
  student_count: number;
  amount_krw: number;
  base_amount_krw?: number | null;
  student_unit_amount_krw?: number | null;
  billed_student_count?: number | null;
  price_snapshot_source?: 'recorded' | 'reconstructed' | null;
  referral_credit_krw?: number;
  status: 'success' | 'failed';
  portone_payment_id: string | null;
  failure_reason: string | null;
  created_at: string;
}

export interface Transaction {
  id: string;
  academy_id: string;
  class_id: string | null;
  student_id: string;
  delta: number;
  reason: string;
  created_by: string | null;
  created_by_name: string;
  /** 지급 당시 사용한 프리셋이 숙제 관련으로 표시돼 있었는지 (프리셋이 나중에 바뀌어도 유지) */
  is_homework: boolean;
  created_at: string;
}

export interface StudentBalance {
  student_id: string;
  academy_id: string;
  class_id: string;
  name: string;
  balance: number;
  tx_count: number;
  last_tx_at: string | null;
}

export interface RankRow {
  student_id: string;
  name: string;
  class_name: string;
  balance: number;
}

/** 학생 카드 한 장에 필요한 정보를 합쳐놓은 형태 */
export interface StudentWithBalance extends Student {
  balance: number;
}

export interface Settlement {
  id: string;
  academy_id: string;
  class_id: string;
  settled_on: string;
  settled_by: string | null;
  settled_by_name: string;
  total_delta: number;
  student_count: number;
  created_at: string;
}

/** ranking_summary RPC 결과 */
export interface SummaryRow {
  student_id: string;
  name: string;
  class_name: string;
  balance: number;
  earned: number;
  spent: number;
  tx_count: number;
}

/** admin_list_academies() RPC 결과 */
export interface AdminAcademyRow {
  academy_id: string;
  name: string;
  point_unit: string;
  created_at: string;
  owner_count: number;
  teacher_count: number;
  student_count: number;
  plan: 'free' | 'paid';
  plan_expires_at: string | null;
}

export interface Attendance {
  id: string;
  academy_id: string;
  class_id: string;
  student_id: string;
  attended_on: string; // YYYY-MM-DD
  checked_in_at: string | null;
  checked_out_at: string | null;
  checked_in_by: string | null;
  checked_out_by: string | null;
  created_at: string;
}

/** 반별 통장 화면에서 카드 한 장이 쓰는 데이터 */
export interface BoardRow {
  studentId: string;
  name: string;
  /** 오늘 적립분 */
  today: number;
  /** 누적 잔액 (토글을 켰을 때만 표시) */
  total: number;
  /** 오늘 거래 내역 */
  todayTx: Transaction[];
}

/* ---------------- 미니게임 ---------------- */

export type GameType =
  | 'balloonpop'
  | 'wordtrain'
  | 'wordfishing'
  | 'sentencerocket'
  | 'grammardetective'
  | 'treasurehunt'
  | 'wordclaw'
  | 'feedmonster'
  | 'sentencebridge'
  | 'sentencetower'
  | 'wheel'
  | 'ladder'
  | 'order'
  | 'bomb'
  | 'timer'
  | 'tictactoe'
  | 'saveorgive'
  | 'findmissing'
  | 'baskin31'
  | 'connect4'
  | 'popcorn'
  | 'passball'
  | 'twodice'
  | 'quiz'
  | 'hangman'
  | 'truefalse'
  | 'matchup'
  | 'whackamole'
  | 'flashcards'
  | 'anagram'
  | 'groupsort'
  | 'unscramble'
  | 'sentencesplash'
  | 'grammarlab'
  | 'grammarverb'
  | 'grammarauction'
  | 'grammarwrite'
  | 'grammarpos'
  | 'grammarframe'
  | 'grammarcompare'
  | 'grammarlink'
  | 'grammarhabit'
  | 'grammarpassive'
  | 'grammarcond'
  | 'grammarrelative'
  | 'grammarask'
  | 'grammarshop'
  | 'shufflefind'
  | 'telepathy'
  | 'wordhoops'
  | 'tugofwar'
  | 'typeanswer'
  | 'spellword'
  | 'rankorder'
  | 'wordsearch'
  | 'crossword'
  | 'mathgen'
  | 'mazechase'
  | 'airplane'
  | 'labeleddiagram'
  | 'imagequiz'
  | 'gameshowquiz'
  | 'winlosequiz'
  | 'watermelon'
  | 'quizshow'
  | 'shopping'
  | 'treasuredig'
  | 'fourclues'
  | 'catchsentence'
  | 'lastbox'
  | 'mysterybox'
  | 'airport'
  | 'restaurant'
  | 'icecream'
  | 'doctor'
  | 'lightning';

/** 대회 퀴즈쇼 문제 종류 — 4지선다 / O·X / 주관식(철자 쓰기) / 부저(먼저 누른 사람이 말로 답). */
export type LiveQuestionKind = 'choice' | 'ox' | 'text' | 'buzzer';

export interface LiveQuestion {
  // Only the teacher's first timed gate holds the source pool. live_state omits it.
  racePool?: LiveQuestion[];
  raceSeconds?: number;
  raceEndsAt?: number;
  raceGate?: number;
  id: string;
  kind: LiveQuestionKind;
  /** 칠판에 크게 나오는 문제 */
  prompt: string;
  imageUrl?: string | null;
  /** choice 전용 보기 */
  choices?: string[];
  /** choice: 정답 보기 번호, ox: 0 = O, 1 = X */
  correctIndex?: number;
  /** text·buzzer 정답. 여러 개 인정하려면 '/'로 나눈다(color/colour). */
  answer?: string;
  /** 맞혔을 때 점수(기본 1000) */
  points?: number;
  /** 제한 시간(초, 기본 20). 부저는 시간 제한 없음. */
  seconds?: number;
  /** 라운드 이름(예: "1라운드 · 뜻 고르기") — 바뀔 때 칠판에 라운드 화면이 나온다. */
  round?: string;
  /**
   * 칠판 표시 방식(2026-09-28 새 라운드). 답하는 방식은 kind 그대로(choice/text):
   * picture = revealImage 를 흐리게 시작해 점점 선명하게, listen = speak 를 읽어 주고 글자는 안 보임,
   * scramble = prompt(섞인 글자)를 타일로, blank = 빈칸 있는 예문.
   * speak·revealImage 는 학생 휴대폰으로 가지 않는다(live_state 는 kind·prompt·imageUrl·choices·seconds·round 만 보냄).
   */
  style?: LiveQuestionStyle;
  speak?: string;
  revealImage?: string | null;
  /** 자동 만들기의 라운드 종류 — 편집 화면 묶음·다시 만들기에 쓴다 */
  roundType?: ContestRoundType;
  /** 선생님이 직접 만든 문제(자동 만들기를 다시 해도 남는다) */
  custom?: boolean;
}

export type LiveQuestionStyle = 'picture' | 'listen' | 'scramble' | 'blank';
export type ContestRoundType = 'choice' | 'ox' | 'text' | 'buzzer' | 'picture' | 'listen' | 'scramble' | 'blank';
export interface ContestRoundSetting {
  type: ContestRoundType;
  /** -1: 사용 가능한 전체 항목. 기존 양수 설정은 유지한다. */
  count: number;
  on: boolean;
  seconds?: number;
  points?: number;
}

export interface GameItem {
  id: string;
  label: string;
  /**
   * 수박 문장 게임 전용: 이 단어가 문장에서 맡는 자리(주어/동사/목적어 등).
   * 다른 게임은 무시한다. 값은 `sentencePatterns.ts` 의 SentenceSlot.
   */
  slot?: string | null;
}

/** 한 수만 되돌리기가 있는 게임 컴포넌트가 forwardRef로 노출하는 손잡이. */
export interface UndoHandle {
  undo: () => void;
}

/** 배경음악 선택. 기본 제공 효과음이거나, 학원이 직접 올린 음원. */
export type MusicSelection =
  | { kind: 'builtin'; id: string }
  | { kind: 'upload'; path: string; name: string; url: string };

export interface GameTemplateConfig {
  popcornPopCount?: number;
  /** 공 돌리기: 한 라운드에 나오는 단어/문장 수 */
  passBallRoundWords?: number;
  /** 플래시카드: 카드 뒷면에 품사·예문(사전에서 찾음)도 함께 보여 줄지 */
  flashcardsShowPos?: boolean;
  flashcardsShowExample?: boolean;
  /** 라운드당 카드 수. 없으면 낱말 전부 + POP 카드. */
  popcornRoundCards?: number;
  /** Current-session guided edit; save updates this existing game without changing its scope. */
  editingTemplateId?: string;
  setupKind?: 'word' | 'sentence' | 'names' | 'numbers';
  /** Name of the source retained while this game's local question copy is edited. */
  gameMaterialName?: string;
  gameMaterialId?: string;
  wordQuestionDirection?: 'wordToMeaning' | 'meaningToWord';
  /** UI guard: native question edits must not be replaced by an older source snapshot. */
  gameSourceFingerprint?: string;
  /** Internal lesson snapshot, not an explicit My games save. Legacy games remain visible. */
  lessonSnapshot?: boolean;
  adventure?: import('./adventureGames').AdventureConfig;
  storybook?: import('./storybook').StorybookConfig;
  /** 문법별 게임(문장 변신 연구소 등): 문제를 만들 문법 항목 id */
  grammarId?: string;
  /** 문법별 게임: 저장할 때 같이 담는 참여 방식(0 = 없음/개인, 1~4 = 팀 수)과 점수 표시 */
  grammarPlay?: { teams: number; showScore: boolean };
  /** Sentence Splash: time limit in seconds for each sentence. */
  splashSeconds?: number;
  classroomSource?: { id: string; name: string; kind: 'word' | 'sentence'; version: string; cards: FullCardItem[] };
  /** 사다리 전용: 맨 아래 결과 라벨 (items 와 개수가 같아야 함). 없으면 items 를 그대로 재사용. */
  results?: GameItem[];
  /** Ladder bottom labels: legacy configurations keep their input order. */
  ladderResultOrder?: 'input' | 'random';
  ladderMode?: 'normal' | 'study';
  ladderStudy?: LadderStudy;
  /** 시한폭탄 전용: 폭발까지 걸리는 시간(초)의 무작위 범위. */
  /** Bomb-only running sound. Undefined preserves the original clock audio. */
  bombSound?: import('./bombSound').BombSound;
  bombRange?: { min: number; max: number };
  /** 시한폭탄 진행 방식: 참가자 순서대로(pass) / 타이머만(timer) */
  bombMode?: 'pass' | 'timer';
  /** 타이머만 모드의 단어: none 없음 / during 한 단어씩 돌아가며 / after 터진 뒤 단어 보드 */
  bombTimerWords?: 'none' | 'during' | 'after';
  /** 시한폭탄: 터진 뒤 다음 판을 걸린 친구부터 시작(기본 켜짐) */
  bombStartFromCaught?: boolean;
  /** 시한폭탄 전용: 폭탄이 넘어갈 때마다 무작위로 하나 보여주는 읽을 단어·문장 목록. */
  words?: GameItem[];
  /** 타이머 맞추기 전용: 목표 시간(밀리초). */
  targetMs?: number;
  timerMode?: 'practice' | 'ranked';
  timerShowClock?: boolean;
  wheelEliminate?: boolean;
  /** 재생할 배경음악. 없으면 무음. */
  music?: MusicSelection | null;
  /** 결과가 확정되는 순간 울리는 사운드. 한 번도 설정 안 했으면(undefined) "짜잔"을 기본으로 쓴다. */
  resultSound?: MusicSelection | null;
  /** Save it or Give it 전용: 상자를 열었을 때 나올 수 있는 반전 결과 목록. */
  rewardPool?: SaveOrGiveReward[];
  /** Save it or Give it 전용: 개인전(학생 각자) / 팀전(N개 팀) 모드. 기본은 팀전. */
  saveOrGiveMode?: 'individual' | 'team';
  /** Save it or Give it 전용: 팀전일 때 팀 수 (기본 2). */
  saveOrGiveTeamCount?: number;
  /** Save it or Give it 전용: 개인전일 때 참가자 명단(학생 명단에서 담음). items(상자 안 단어·상품
   * 목록)와는 별개다. */
  saveOrGiveParticipants?: GameItem[];
  /** 사라진 항목 찾기 전용: 한 판에서 몇 개를 숨길지 (기본 1). */
  revealCount?: number;
  /** 사라진 항목 찾기 전용: 숨긴 뒤 카드 자리를 섞을지 (기본 끔). */
  shuffleCards?: boolean;
  /** 사라진 항목 찾기 전용: 카드를 외우는 시간(초). undefined(한 번도 설정 안 함) → 기본값(10초).
   * null(선생님이 "직접 진행"을 골라 시간제한을 껐음) → 시간 없이 "섞기" 버튼으로 수동 진행. */
  memorizeSeconds?: number | null;
  /** 베스킨라빈스31 전용: 이 숫자에 도달하면 지는 목표 숫자 (기본 31). */
  targetCount?: number;
  /** 공 돌리기 전용: 음악이 멈추기까지 걸리는 시간(초)의 무작위 범위. */
  ballRange?: { min: number; max: number };
  /**
   * 퀴즈 전용: 질문+보기 목록. 퀴즈는 항목이 "단어 하나"가 아니라 "질문+정답 보기 여러 개"라
   * 공용 items 로 표현이 안 돼서 여기 별도로 둔다 — 그래서 퀴즈는 "다른 게임으로 열기"
   * 대상에서 자연히 빠진다(콘텐츠 모양이 다른 게임들과 안 맞음).
   */
  questions?: QuizQuestion[];
  /** 행맨 전용: 한 단어당 허용되는 오답 횟수 (기본 6). */
  maxAttempts?: number;
  /**
   * 참 또는 거짓 전용: 문장+정답(참/거짓) 목록. 퀴즈와 마찬가지로 공용 items 모델과
   * 모양이 달라 여기 별도로 둔다 — "다른 게임으로 열기" 대상에서 자연히 제외된다.
   */
  statements?: TrueFalseStatement[];
  /**
   * 매치업·두더지잡기 전용: 단어+뜻 짝 목록. 공용 items 모델(단일 라벨)로는 "짝"을
   * 표현할 수 없어 별도로 둔다 — 다른 게임으로 열기 대상에서 자연히 제외된다.
   */
  pairs?: MatchPair[];
  /** 매치업 전용: 점토 트레이(A, 기본) 또는 매달린 나무 이름표(B). */
  matchupStyle?: 'trays' | 'tags';
  /** 두더지잡기 전용: 보드에 단어를 두고 구멍에서 뜻을 고를지, 반대로 할지. */
  whackMode?: 'wordToMeaning' | 'meaningToWord';
  /** 장보기 전용: 진열대에 놓는 물건(그림 + 낱말). 이미지 퀴즈와 같은 모양. */
  shopItems?: ImageQuizItem[];
  /** 장보기 전용: market 통째로 그린 식품 마트 그림(물건이 정해져 있어 준비가 필요 없다) / words 내 단어장 가게(shopItems).
   * 없으면 shopItems 가 있을 때 words, 아니면 market. */
  shopScene?: 'market' | 'clothes' | 'stationery' | 'toys' | 'words';
  /** 보물 땅파기 전용: 팀 수(2~4, 기본 3)와 모래 언덕 수(12/20/30, 기본 20). */
  digTeams?: number;
  /** 미스터리 박스 전용: 상자 칸 수(20·28, 기본 28). 팀 수는 boxTeams 를 같이 쓴다. */
  mysteryBlocks?: number;
  /** 미스터리 박스 진행 방식: mushroom 낱말 3개 중 하나를 골라 버섯(−1·+1·+3) 공개(기본) / quiz 문제를 맞히면 박스를 받는 방식. */
  mysteryMode?: 'mushroom' | 'quiz';
  /** 공항 롤플레이 전용: 돌림판·대화 연습에 쓰는 장소(checkin·security·gate, 기본 셋 다) */
  airportPlaces?: string[];
  /** 공항 롤플레이 전용: 우리말 해석을 처음부터 보여 주기 */
  airportKo?: boolean;
  /** 레스토랑 롤플레이 전용: 쓸 메뉴 단계(pizza·taco·cafe·cafe2, 기본 넷 다) */
  restaurantLevels?: string[];
  /** 레스토랑 롤플레이 전용: 우리말 해석을 처음부터 보여 주기 */
  restaurantKo?: boolean;
  /** 아이스크림 가게 전용: 우리말 해석을 처음부터 보여 주기 */
  iceCreamKo?: boolean;
  /** 아이스크림 가게: 메뉴 수준(basic 쉬운 맛 6가지 / full PPT 9가지)과 가격 기호(£·$) */
  iceCreamMenu?: string;
  iceCreamCurrency?: string;
  /** 병원 롤플레이 전용: 우리말 해석을 처음부터 보여 주기 */
  doctorKo?: boolean;
  /** 번개 피하기 전용: 학생 수(2~40)와 번개가 치기까지의 최소·최대 초 */
  lightningPlayers?: number;
  lightningMin?: number;
  lightningMax?: number;
  /** 번개 피하기 캐릭터: sheep|boy|girl|umbrella|zeus|mermaid */
  lightningChar?: string;
  /** 컵 속 친구 찾기 전용: 팀 수(1~4)·컵 수(3~5)·섞는 속도(slow|normal|fast)·판 수(1~30) */
  shuffleTeams?: number;
  shuffleMode?: 'none' | 'solo' | 'team';
  shuffleCups?: number;
  shuffleSpeed?: string;
  shuffleRounds?: number;
  /** 텔레파시 전용: 팀 수(2~6)·후보 수(3~4)·판 수(1~30)·적는 시간(초, 0=제한 없음) */
  telepathyTeams?: number;
  telepathyMode?: 'none' | 'solo' | 'team';
  telepathyChoices?: number;
  telepathyRounds?: number;
  telepathySeconds?: number;
  /** 단어 농구 대결 전용: 팀 수(1=혼자 연습·2=두 팀 대결)·문제 수(3~30)·문제 방식(meaning 뜻 고르기·word 영어 고르기·mixed 섞기). 낱말은 pairs(영어·뜻)를 쓴다. */
  hoopsTeams?: number;
  hoopsShots?: number;
  hoopsMode?: 'meaning' | 'word' | 'mixed' | 'picture';
  tugMode?: 'text' | 'picture';
  pictureWords?: Pick<FullCardItem, 'id' | 'word' | 'imageUrl'>[];
  pictureWordMode?: boolean;
  twoDiceSize?: number;
  twoDiceTeams?: number;
  twoDiceMode?: 'none' | 'solo' | 'team';
  twoDiceRounds?: number;
  pictureWordListId?: string;
  /** race 정해진 슛을 먼저 끝내기 · timed 제한 시간 안에 많이 넣기, 그리고 제한 시간(초) */
  hoopsRule?: 'race' | 'timed';
  hoopsSeconds?: number;
  /** 줄다리기 대결 전용: 이기는 데 필요한 칸 수·틀렸을 때 얼음 시간(초)·제한 시간(초, 0=제한 없음). 문제는 questions(퀴즈 문제)를 쓴다. */
  tugPull?: number;
  tugFreeze?: number;
  tugSeconds?: number;
  /** 마지막 박스 챌린지 전용: 학생 번호 수(팀, 2~8)와 박스 수(15·21·31). */
  boxTeams?: number;
  boxCount?: number;
  /** 문장 잡기 전용: 팀 수(2~4)·단계(1~5)·문장이 보이거나 움직이는 시간(초). */
  catchTeams?: number;
  catchLevel?: number;
  catchSeconds?: number;
  /** 단서 네 개 전용: 팀 수(2~4, 기본 3). */
  clueTeams?: number;
  digMounds?: number;
  /** 장보기 전용: list 목록 외우고 담기(기본) / dish 요리 재료 담기 / event 특별한 날 장보기. */
  shopMode?: 'list' | 'dish' | 'event';
  /** 장보기 전용: 쇼핑 목록에 넣을 물건 수(기본 6). */
  shopListSize?: number;
  /** 장보기 전용: 목록 외우는 시간(초, 기본 10). null 이면 선생님이 직접 넘긴다. */
  shopMemorizeSeconds?: number | null;
  /** 두더지 잡기 시간 제한(초), 0·없음 = 제한 없음 */
  whackSeconds?: number;
  /**
   * 답 입력하기 전용: 질문(또는 빈칸 있는 문장)+정답 목록. 워드월의 "답을 입력합니다"와
   * "문장 완성"은 둘 다 "프롬프트 보여주고 텍스트로 답 입력받기"라는 같은 상호작용이라
   * 하나의 게임에 모드 옵션(typeAnswerMode)으로 합쳤다.
   */
  typeAnswerEntries?: TypeAnswerEntry[];
  /** 답 입력하기 전용: 'question'(질문에 답하기) 또는 'cloze'(빈칸 채우기 — 프롬프트에 ___ 포함). 기본 'question'. */
  typeAnswerMode?: 'question' | 'cloze';
  /** 답 입력하기 전용: 나무 공책(A, 기본) 또는 점토 말풍선(B). */
  typeAnswerStyle?: 'notebook' | 'bubble';
  /** 단어 철자 전용: 단어를 보여주는 시간(초). 기본 3. */
  spellPreviewSeconds?: number;
  /** 단어 철자 전용: 나무 슬레이트(A, 기본) 또는 점토 스탬프(B). */
  spellwordStyle?: 'slate' | 'stamps';
  /** 순위 전용: 나무 단상(A, 기본) 또는 점토 명패(B). */
  rankOrderStyle?: 'podium' | 'plates';
  /** 워드서치 전용: 나무 격자판(A, 기본) 또는 점토 타일(B). */
  wordSearchStyle?: 'board' | 'tiles';
  /** 크로스워드 전용: 나무 퍼즐판(A, 기본) 또는 점토 블록(B). */
  crosswordStyle?: 'board' | 'blocks';
  /** 수학 문제 생성기 전용: 나무 칠판(A, 기본) 또는 점토 숫자(B). */
  mathgenStyle?: 'slate' | 'blocks';
  /** 미로 찾기 전용: 나무 미로(A, 기본) 또는 점토 정원(B). */
  mazeChaseStyle?: 'wood' | 'garden';
  /** 비행기 전용: 나무 활주로(A, 기본) 또는 점토 하늘(B). */
  airplaneStyle?: 'wood' | 'clay';
  /** 명칭이 있는 다이어그램 전용: 나무 액자(A, 기본) 또는 점토 핀(B). */
  labeledDiagramStyle?: 'wood' | 'clay';
  /**
   * 수학 문제 생성기 전용: 단어 리스트 대신 설정값(연산 종류·숫자 범위·문제 개수)으로
   * 매번 새 문제를 만들어낸다. 그래서 items 를 아예 쓰지 않는 유일한 게임이다.
   */
  mathOperations?: MathOperation[];
  mathMin?: number;
  mathMax?: number;
  mathQuestionCount?: number;
  /** 그룹 정렬 전용: 그룹(이름+소속 항목) 목록. 항목이 어느 그룹인지가 곧 정답이라 공용 items 모델로는 표현이 안 돼 별도로 둔다. */
  groups?: GroupSortGroup[];
  /** 그룹 정렬 전용: 나무 상자(A, 기본) 또는 점토 바구니(B). */
  groupSortStyle?: 'crates' | 'baskets';
  /** 플래시카드 전용: 카드 앞(left)/뒤(right) 목록. 매치업의 MatchPair 모양을 그대로 재사용한다. */
  flashcards?: MatchPair[];
  /** 플래시카드 전용: 나무 액자(A, 기본) 또는 점토 카드(B). */
  flashcardsStyle?: 'wood' | 'clay';
  /** 애너그램 전용: 나무 글자판+점토 타일(A, 기본) 또는 매달린 이름표(B). */
  anagramStyle?: 'rack' | 'tags';
  /** 문장 배열하기 전용: 나무 글자판+점토 타일(A, 기본) 또는 매달린 이름표(B). */
  unscrambleStyle?: 'rack' | 'tags';
  /** 명칭이 있는 다이어그램 전용: 배경으로 쓸 업로드 이미지 URL. */
  diagramImageUrl?: string;
  /** 명칭이 있는 다이어그램 전용: 이미지 위에 찍은 핀(정답 라벨+좌표) 목록. */
  diagramPins?: DiagramPin[];
  /** 이미지 퀴즈 전용: 사진+정답 목록. */
  imageQuizItems?: ImageQuizItem[];
  /** 이미지 퀴즈 전용: 사진이 흐림에서 선명해지기까지 걸리는 시간(초). 기본 6. */
  imageQuizRevealSeconds?: number;
  /** 이미지 퀴즈 전용: 나무 액자(A, 기본) 또는 점토 창(B). */
  imageQuizStyle?: 'wood' | 'clay';
  /** 게임쇼 퀴즈 전용: 몇 번째 문제마다 보너스(2배 점수)로 만들지 (기본 5). */
  gameShowBonusEvery?: number;
  /** 게임쇼 퀴즈 전용: 팀마다 쓸 수 있는 "반반(50:50)" 라이프라인 개수 (기본 2). */
  gameShowLifelines?: number;
  /** 게임쇼 퀴즈 전용: 나무 무대(A, 기본) 또는 점토 스튜디오(B). */
  gameShowStyle?: 'wood' | 'clay';
  /** 대회 퀴즈쇼 전용: 문제(라운드별 종류가 섞인다). 시작하면 live_sessions 로 복사된다. */
  liveQuestions?: LiveQuestion[];
  /** 대회 퀴즈쇼 전용: 자동 만들기 라운드 설정(순서·켜기·문제 수) */
  liveContestRounds?: ContestRoundSetting[];
  /** 대회 퀴즈쇼 전용: 빨리 맞힐수록 점수를 더 줄지(기본 켬). */
  liveSpeedBonus?: boolean;
  /** 퀴즈를 이기거나 잃기 전용: 팀 시작 점수 (기본 100). */
  winLoseStartScore?: number;
  /** 퀴즈를 이기거나 잃기 전용: 베팅 금액 선택지 (기본 [10, 20, 50]). */
  winLoseBetOptions?: number[];
  /** 퀴즈를 이기거나 잃기 전용: 나무 테이블(A, 기본) 또는 점토 칩(B). */
  winLoseStyle?: 'wood' | 'clay';
  /**
   * 수박 문장 게임 전용: SENTENCE_PATTERNS 의 id (sv, svo, …).
   * 없으면 기본값 svo. 새 문장 틀은 sentencePatterns.ts 에만 추가하면 된다.
   */
  watermelonPatternId?: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  choices: string[];
  correctIndex: number;
  imageUrl?: string;
}

export interface TrueFalseStatement {
  id: string;
  text: string;
  isTrue: boolean;
  /** 틀렸을 때만 보여주는 선택 설명. 비우면 안 나온다. */
  explanation?: string;
}

export interface MatchPair {
  id: string;
  left: string;
  right: string;
}

export interface GroupSortItem {
  id: string;
  text: string;
}

export interface GroupSortGroup {
  id: string;
  name: string;
  items: GroupSortItem[];
}

export interface TypeAnswerEntry {
  id: string;
  prompt: string;
  answer: string;
}

export type MathOperation = 'add' | 'sub' | 'mul' | 'div';

/** Save it or Give it 상자 결과 하나. kind:'points' 면 value 만큼 점수 증감, kind:'swap' 이면 두 팀 점수를 서로 바꾼다. */
export interface SaveOrGiveReward {
  kind: 'points' | 'swap';
  value?: number;
}

/** 명칭이 있는 다이어그램 전용: 이미지 위 핀 하나. x/y 는 이미지 너비/높이 대비 0~1 비율. */
export interface DiagramPin {
  id: string;
  label: string;
  x: number;
  y: number;
}

/** 이미지 퀴즈 전용: 사진 한 장 + 정답. */
export interface ImageQuizItem {
  id: string;
  imageUrl: string;
  answer: string;
}

/** 단어+뜻+이미지를 한꺼번에 쓰는 인쇄물(메모리 카드 등) 전용. 이미지는 없을 수 있다. */
export type LadderFace = 'word' | 'meaning' | 'imageUrl';
export interface LadderStudy {
  from: LadderFace;
  to: LadderFace;
  cards: FullCardItem[];
  listId?: string;
  listName?: string;
  listVersion?: string;
}

export interface FullCardItem {
  /** Explicit shared or teacher-selected line art; separate from the colour picture. */
  lineartUrl?: string | null;
  id: string;
  word: string;
  meaning: string;
  imageUrl: string | null;
  /** 사전·단어장에서 담았을 때만 있다(분류하기 워크시트가 묶는 기준). 직접 입력한 단어는 없다. */
  category?: string | null;
  /** 사전에서 담았을 때만 있는 예문(문장 순서 바꾸기가 쓴다). */
  example?: string | null;
  /** 사전에서 담았을 때만 있는 품사(단어 리스트가 보여준다). */
  partOfSpeech?: string | null;
  /** 파닉스에서 담았을 때만 있는 소리 규칙 글자를 {} 로 감싼 표기(예: "r{ai}n"). 파닉스 전용 워크시트가 쓴다. */
  patternMarked?: string | null;
  /** 영상 묶음 단어: 예문 해석과 그 예문이 나오는 시간(단어 소개의 "장면 보기") */
  exampleKo?: string | null;
  sceneTime?: number | null;
}

/* ---------------- 단어장 (교육부 지정 초등 필수 영단어 800, 학원 구분 없는 공용 사전) ---------------- */

export interface WordBankEntry {
  id: string;
  word: string;
  sense_number: number;
  part_of_speech: string;
  meaning: string;
  example_sentence: string | null;
  category: string | null;
  image_url: string | null;
  sort_order: number;
  /** 020 마이그레이션 전에는 응답에 아예 없다 — 전부 optional로 다룬다. */
  level?: number | null;
  subcategory?: string | null;
  extra_categories?: string[] | null;
  origin?: 'moe' | 'classbank' | null;
  /** 교육부 지정 초등 영단어 800 목록의 번호(1~800)와 DAY(1~16, 하루 50개). 048 마이그레이션 전에는 없다. */
  moe800_no?: number | null;
  moe800_day?: number | null;
}

/* ---------------- 파닉스(소리 규칙) 단어, 학원 구분 없는 공용 데이터 ---------------- */

export interface PhonicsBankEntry {
  /** Shared coloring asset, paired with this word's current color image. */
  lineart_url?: string | null;
  /** Curriculum IDs are immutable; historical database IDs remain untouched. */
  curriculum?: boolean;
  stageId?: string;
  ruleId?: string;
  unitId?: string;
  unitIds?: string[];
  wordId?: string;
  tier?: 'basic' | 'extension' | 'legacy' | 'candidate';
  soundId?: string;
  targets?: number[];
  reviewFlags?: string[];
  audio?: { provider: string; text: string; recordingUrl: string | null };
  id: string;
  word: string;
  /** 소리 규칙에 해당하는 글자를 {} 로 감싼 문자열. 예: "r{ai}n", 비연속 규칙은 "b{a}k{e}". */
  pattern_marked: string;
  step: number;
  rule: string;
  meaning: string | null;
  image_url: string | null;
  sort_order: number;
}

export interface GameTemplate {
  id: string;
  academy_id: string;
  /** null 이면 학원 전체 공용 (반 상관없이 어디서나 보임) */
  class_id: string | null;
  game_type: GameType;
  name: string;
  items: GameItem[];
  config: GameTemplateConfig;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/* ---------------- 단어장(선생님이 반/수업별로 만드는 것 — word_bank 와 다름) ---------------- */

export interface WordListItem {
  /** Source/provenance of episode vocabulary; context suggestions are not transcript quotations. */
  videoSource?: {version:1;youtubeId:string;episodeId:string;episodeStart:number;episodeEnd:number;
    chapters:{start:number;end:number;basis?:'script'|'scene-context'}[];basis:'script'|'scene-context'};
  /** Optional dictionary example retained when saving workbook vocabulary. */
  example?: string | null;
  id: string;
  word: string;
  meaning: string;
  /** "사전에서 선택"으로 담았을 때만 채워짐(word_bank.image_url 복사). 직접 입력이면 null. */
  image_url: string | null;
  /** "사전에서 선택"으로 담았을 때만 채워짐(word_bank.category 복사). 그룹정렬 자동 그룹화에 씀. */
  category: string | null;
  /** "사전에서 선택"으로 담았을 때만 채워짐(word_bank.part_of_speech 복사). 수박 문장 게임 자리 자동 부여에 씀. */
  partOfSpeech?: string | null;
  /** 파닉스에서 담았을 때만(phonics_bank.pattern_marked 복사, 예: "r{ai}n") — 수업 카드의 규칙 글자 강조·파닉스 워크시트가 쓴다. */
  patternMarked?: string | null;
  /** 노래 가사에서 담은 문법 항목이면 문법 라이브러리의 id(grammarPoints.json) — 이 문법으로 수업·문법 슬라이드를 이을 때 쓴다. */
  grammarId?: string | null;
}

/** 단어장(단어 + 뜻) 또는 문장 목록(영어 문장 + 해석, 066) — 같은 표를 쓰고 항목 모양(word/meaning)은 같다 */
export type WordListKind = 'word' | 'sentence';

export interface WordList {
  id: string;
  academy_id: string;
  /** null 이면 학원 전체 공용 */
  class_id: string | null;
  name: string;
  /** 없으면(066 전) 단어장 */
  kind?: WordListKind;
  /** 단어장 그룹 이름(067) — 없거나 null 이면 그룹 없음 */
  group_name?: string | null;
  items: WordListItem[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/* ---------------- 내 커리큘럼 (반별 수업 유닛 — 단어장+슬라이드 목록 묶음) ---------------- */

/** 슬라이드 한 장. id 는 드래그 순서변경 시 React key 겸 dnd-kit sortable id.
 * 캔바 프레젠테이션처럼 이미지·영상·게임을 자유 순서로 배치한다(2026-09-24 슬라이드 빌더 도입).
 * 다음 단계에서 'flashcard'/'worksheet' kind 를 추가할 자리를 남겨둔다 — 지금은 구현하지 않음. */
export interface ImageSlide {
  id: string;
  kind: 'image';
  /** 스토리지 경로(삭제용). lesson-slide-images 버킷 기준. */
  imagePath: string;
  imageUrl: string;
}

export interface PdfSlide {
  id: string;
  kind: 'pdf';
  title: string;
  pdfPath: string;
  thumbnailPath: string;
}

export interface PhonicsClassPlay {
  classId: string | null;
  mode: 'none' | 'solo' | 'team';
  teamCount: number;
  autoTurn: boolean;
  absentIds: string[];
  order?: import('./teamOrder').TeamOrderState;
}

export interface PhonicsGameSlide {
  id: string;
  kind: 'phonicsGame';
  gameId: string;
  unitId?: string;
  rounds?: 3 | 6 | 10;
  level?: 'easy' | 'normal' | 'hard';
  teams?: 1 | 2 | 3 | 4;
  classPlay?: PhonicsClassPlay;
}

export interface AnimationExpression {
  text: string;
  original?: string;
  explanation?: string;
  examples: {situation:string;answer:string}[];
}
export interface VideoSlide {
  animationSession?: { source:string; words:{word:string;meaning:string;imageUrl?:string}[]; originalUrl:string; originalStart?:number; originalEnd?:number; expression?:AnimationExpression; expressions?:AnimationExpression[]; practiceSentences?:string[] };
  /** Episode/chapter snapshot chosen by the teacher; remains editable with the lesson. */
  animationEpisode?: {id:string;revision:number;start:number;end:number};
  chapters?: {title:string;start:number;end:number;selected?:boolean}[];
  source?: string;
  timedQuestions?: import('./videoQuestions').VideoQuestion[];
  questionLesson?: boolean;
  questionVersion?: 1;
  clipId?: string;
  stemFrame?: import('./stemTypes').StemFrame;
  stemMeta?: import('./stemTypes').StemMeta;
  title?: string;
  id: string;
  kind: 'video';
  videoUrl: string;
  /** 처음 정해 둘 구간(초) — 영상 라이브러리 장면이면 그 장면만 */
  startSec?: number;
  endSec?: number;
}

export interface GameSlide {
  stemFrame?: import('./stemTypes').StemFrame;
  stemMeta?: import('./stemTypes').StemMeta;
  id: string;
  kind: 'game';
  gameType: GameType;
  /** 편집 화면에서 미리 만들어/골라 둔 게임 콘텐츠(game_templates.id). 발표 중엔 이 템플릿을
   * 그대로 연다 — 없으면 그 게임 페이지가 반의 첫 템플릿을 연다. */
  templateId?: string;
  /** 게임 내용을 자동으로 만들 때 쓴 수업 단어장(id) — 수업 단어장이 바뀌면 이 슬라이드의 게임 내용도 새로 만든다. */
  autoWordListId?: string;
  /** Explicitly saved slide content takes precedence over automatically supplied lesson content. */
  useOwnGameContent?: boolean;
  /** "이 블록만 다른 단어장"으로 만든 경우 그 단어장(id) — 있으면 수업 단어장이 바뀌어도 건드리지 않는다. */
  ownWordListId?: string;
}

/** 워크시트 탭별 세부 옵션(WorksheetPrintPage.tsx 의 listShow/tracingShow/showAnswerKey/
 * includeAnswers/askTemplate/coloring 을 그대로 저장). worksheetGenerators.ts 의
 * ColoringOptions/AskTemplate 타입을 그대로 가져오면 그 파일이 이 파일(FullCardItem)을 거꾸로
 * 참조하고 있어 순환 참조가 생긴다 — 구조적으로 같은 리터럴 타입을 여기 복제해 피한다. 전부
 * optional이라 예전에 저장된 슬라이드(옵션 없음)도 기본값으로 그대로 동작한다. */
export interface WorksheetSlideOptions {
  listShow?: { pos: boolean; example: boolean; image: boolean };
  tracingShow?: { meaning: boolean; image: boolean };
  showAnswerKey?: boolean;
  includeAnswers?: boolean;
  askTemplate?: 'like' | 'have' | 'see';
  /** 선 잇기: 그림 아래에 한글 뜻 넣기 */
  matchMeaning?: boolean;
  coloringTitle?: string;
  coloringLabelMode?: 'word' | 'write' | 'none';
  coloringPerPage?: 4 | 6 | 8 | 9;
  coloringDecorTheme?: string | null;
}

/** 수업 자료실(플래시카드·워크시트·빙고·메모리 카드 등) 화면 하나. materialId 는
 * lib/materialsCatalog.ts 의 MATERIALS_CATALOG 항목 id. materialId 가 'worksheet' 일 때만
 * worksheetTab 을 같이 저장할 수 있다 — /materials/worksheet 페이지 안 18개 탭(빈칸 채우기·
 * 선 잇기 등) 중 어떤 탭을 열어둘지(WorksheetPrintPage 의 Tab, lib/worksheetGenerators.ts 의
 * NEW_WORKSHEET_KINDS + 'list'/'card'/'tracing'/'quiz'). 없으면 그 페이지의 기본 탭(단어
 * 리스트)으로 연다. worksheetOptions 는 그 탭의 세부 설정(2026-09-25 추가) — 발표 중엔 옵션
 * 컨트롤이 안 보이므로 여기서 미리 정해둔 값이 그대로 쓰인다. */
export interface MaterialSlide {
  /** Confirmed word forms and their authored practice contexts. */
  grammarWords?: import('./grammarCoreWords').GrammarWordSelection;
  phonicsStage1?: { unitId: string; view: 'slides' | 'workbook'; lesson: 1 | 2; optional?: boolean };
  id: string;
  kind: 'material';
  materialId: string;
  worksheetTab?: string;
  worksheetOptions?: WorksheetSlideOptions;
  /** 발표 중 워크시트 화면 바탕(칠판·화이트보드 등, lib/boardThemes.ts). 없으면 앱 기본 바탕. */
  boardTheme?: string | null;
  /** 이 슬라이드만의 단어(주제별 워크시트는 사전 주제에서, 파닉스 워크시트는 파닉스 단계에서 고른 것).
   * 있으면 수업 단어장 대신 쓴다(2026-09-27). 고른 그대로 저장해 두어 발표 때 다시 찾지 않는다. */
  words?: FullCardItem[];
  /** 주제별 워크시트의 주제(사전 카테고리) — 색칠하기 제목·장식 주제에 쓴다. */
  topic?: string;
  /** 파닉스 워크시트(materialId 'phonics') 유형과 옵션 — 발표 중엔 고르는 화면 없이 이대로 나온다. */
  phonicsTab?: string;
  phonicsOptions?: PhonicsSlideOptions;
  /** 파닉스 워크북(materialId 'cvcworkbook'·'longvowelworkbook')에서 인쇄할 유닛 번호 — 발표 중엔 이 유닛이 그대로 나온다. */
  cvcUnits?: number[];
  /** Stable curriculum references for new saves; cvcUnits is retained for old lessons. */
  phonicsUnitIds?: string[];
}

export interface PhonicsSlideOptions {
  includeAnswers?: boolean;
  cuteColor?: boolean;
  showMeaning?: boolean;
  showImage?: boolean;
}

/** 외부 웹페이지(캔바 프레젠테이션·출판사 E-book 등) 슬라이드. mode:
 * - 'embed' : 슬라이드 안에 iframe 으로 띄운다(캔바 view?embed 링크처럼 끼워 넣기를 허용하는 곳).
 * - 'window': 로그인이 필요한 E-book처럼 다른 사이트 안에선 로그인이 안 되는 곳 — 수업 중 큰 버튼으로
 *   새 창을 연다(선생님 브라우저의 로그인이 그대로 쓰인다). lib/webSlides.ts 가 주소로 기본값을 고른다. */
export interface WebSlide {
  id: string;
  kind: 'web';
  url: string;
  title?: string;
  mode: 'embed' | 'window';
}

/** "직접 만들기" 슬라이드(PPT처럼 텍스트 상자·이미지를 자유 배치, 2026-09-25). 좌표·크기는 전부
 * 16:9 무대 기준 %(0~100), 글자 크기는 무대 높이 대비 %(cqh) — 편집 화면·썸네일·발표 화면 어디서
 * 그려도 같은 비율로 보인다. */
export interface CanvasElementBase {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 도(°), 가운데를 중심으로 돌린다 */
  rotate?: number;
  /** 0~1 (없으면 1) */
  opacity?: number;
  /** 잠그면 옮기기·크기·돌리기·지우기가 안 된다 */
  locked?: boolean;
  /** 같은 값이면 한 덩어리로 선택·이동한다 */
  group?: string;
  /** 발표 중 나타나거나 사라지는 효과(없으면 처음부터 보임) */
  motion?: CanvasMotion | null;
  /** 좌우·위아래 뒤집기(2026-10-14) */
  flipX?: boolean;
  flipY?: boolean;
}

/** 발표 중 효과(2026-10-05) — 파워포인트처럼 순서대로. click: 클릭할 때마다 새 단계 · with: 앞 효과와 함께 · auto: 앞 효과가 끝나면 */
export type CanvasMotionEffect = 'fade' | 'pop' | 'zoom' | 'slide-left' | 'slide-right' | 'slide-up' | 'slide-down' | 'wipe' | 'bounce' | 'spin' | 'draw';
export interface CanvasMotion {
  effect: CanvasMotionEffect;
  /** true 면 나타나는 게 아니라 사라진다(가리개) */
  out?: boolean;
  trigger: 'click' | 'with' | 'auto';
  /** 초 */
  duration: number;
  /** 초 */
  delay: number;
}
export interface CanvasTextElement extends CanvasElementBase {
  type: 'text';
  text: string;
  listen?: boolean;
  voiceTone?: import('./speech').CanvasVoiceTone;
  sentenceSource?: { listId: string; itemId: string };
  /** 무대 높이 대비 % */
  fontSize: number;
  /** 자동 생성한 글상자는 이 크기를 상한으로 두고 칸 안에 맞춘다. */
  fitText?: boolean;
  color: string;
  bold: boolean;
  italic?: boolean;
  align: 'left' | 'center' | 'right';
  font: 'sans' | 'round' | 'kids' | 'hand';
  /** 글상자 배경색(없으면 투명) */
  fill?: string | null;
  /** 밑줄(글 전체) */
  underline?: boolean;
  /** 글 일부만 서식(색·굵게·기울임·밑줄)이 다른 구간(글자 위치 범위, 2026-10-14) — 없으면 글 전체가 같다 */
  runs?: { start: number; end: number; color?: string; bold?: boolean; italic?: boolean; underline?: boolean; size?: number }[];
}
export interface CanvasImageElement extends CanvasElementBase {
  type: 'image';
  url: string;
  /** 직접 올린 이미지만 있다(lesson-slide-images). 사전 그림은 없음. */
  path?: string;
  fit: 'contain' | 'cover';
  /** 그림 필터(없으면 원본) */
  filter?: 'gray' | 'sepia' | 'bright' | 'dark' | 'contrast' | 'soft';
  /** 그림 모양 자르기: 둥근 모서리·원 */
  mask?: 'round' | 'circle';
  /** 가장자리 자르기(상자 크기 대비 %, 0~45) */
  crop?: { t: number; r: number; b: number; l: number };
}
/** 그려지는 표시(2026-10-05) — 체크·동그라미·X·화살표·밑줄·별·네모. 손으로 그린 듯한 선이고, 기본 효과는 "그려지기" */
export type CanvasMarkShape = 'check' | 'circle' | 'cross' | 'arrow' | 'underline' | 'star' | 'box';
export interface CanvasMarkElement extends CanvasElementBase {
  type: 'mark';
  shape: CanvasMarkShape;
  color: string;
  /** 선 굵기(무대 높이 %) */
  stroke: number;
}
/** 도형(2026-10-05) — 네모·둥근 네모·원·삼각형·마름모·별·말풍선·블록 화살표(채우기+테두리), 선·화살표 선(테두리만) */
export type CanvasShapeKind = 'rect' | 'roundrect' | 'ellipse' | 'triangle' | 'diamond' | 'star' | 'speech' | 'blockarrow' | 'line' | 'arrow';
export interface CanvasShapeElement extends CanvasElementBase {
  type: 'shape';
  shape: CanvasShapeKind;
  /** 채우기(없으면 투명) */
  fill: string | null;
  /** 테두리 색(없으면 테두리 없음) */
  stroke: string | null;
  /** 테두리 굵기(무대 높이 %) */
  strokeWidth: number;
  dash: 'solid' | 'dashed' | 'dotted';
  /** 둥근 네모의 모서리 둥글기(무대 높이 %) */
  radius?: number;
  /** 도형 안 글자(2026-10-14, 선·화살표 선 제외) */
  label?: string;
  labelColor?: string;
  /** 무대 높이 대비 % */
  labelSize?: number;
  labelBold?: boolean;
}
export type CanvasElement = CanvasTextElement | CanvasImageElement | CanvasMarkElement | CanvasShapeElement;
export interface CanvasSlide {
  id: string;
  kind: 'canvas';
  background: string;
  /** 칠판·화이트보드 등 배경 테마(lib/boardThemes.ts). 있으면 background 색 대신 이걸 그린다. */
  theme?: string | null;
  backgroundImageUrl?: string | null;
  backgroundImagePath?: string | null;
  elements: CanvasElement[];
  /** 효과가 나오는 순서(요소 id). 없으면 요소 순서대로 */
  motionOrder?: string[];
}

/** "카드로 외우기" 슬라이드 — 단어 사전의 카드로 외우기 화면(FlashcardStudy)을 수업 단어장으로 띄운다. */
export interface StudySlide {
  id: string;
  kind: 'study';
  /** 섞은 순서로 시작 */
  shuffle?: boolean;
  /** 이 슬라이드만 쓰는 단어(2026-10-03) — 있으면 수업 단어장 대신 이것. 슬라이드를 복사해 서로 다른 단어로 쓰려고. */
  words?: FullCardItem[];
  /** Material this slide already supplied to the lesson before slide-only edits. */
  lessonSourceWords?: FullCardItem[];
}

/** "문법" 슬라이드 — 초등 영문법(lib/grammar.ts)의 한 항목을 칠판 화면(GrammarBoard)으로 띄운다. */
export interface GrammarSlide {
  id: string;
  kind: 'grammar';
  focus?: import('../components/grammar/focus/catalog').FocusPlan;
  practice?: import('./grammarPractice').PracticePlan;
  grammarId: string;
  content?: import('./grammar').GrammarBoardContent;
  librarySource?: {id:string; revision:number; owner:string; academy:string};
  /** 수업 단어장 낱말로 만든 예문도 같이 보여줄지 */
  useWordList?: boolean;
  words?: FullCardItem[];
  /** 단어장 예문 조합(다시 섞기) — 같은 값이면 미리보기와 발표가 같은 문장 */
  seed?: number;
  /** 칠판·화이트보드 배경(lib/boardThemes.ts). 없으면 녹색 칠판. */
  boardTheme?: string | null;
  /** 발표 시작할 때 예문 해석을 켠 채로 */
  showKo?: boolean;
  /** 발표 시작할 때 예문을 하나씩 꺼내지 않고 모두 보여주기 */
  revealAll?: boolean;
}

/** "노래·지문 한 줄씩" 슬라이드 — 원문 형식은 lib/readingLines.ts. 가사 등 원문은 이 수업 안에만 저장. */
export interface ReadingSlide {
  id: string;
  kind: 'reading';
  title?: string;
  /** 한 줄에 "[분:초] 영어 | 해석", ** ** = 강조·빈칸 */
  source: string;
  videoUrl?: string | null;
  mode: 'lines' | 'cloze';
  boardTheme?: string | null;
}

/** 쉐도잉 슬라이드(2026-10-03) — 유튜브 영상을 대사표(lib/shadowLines.ts)의 한 문장씩 재생하고 멈춰서 따라 말한다.
 * 대본은 이 수업 안에만 저장(저작권). AI 발음 채점은 하지 않는다. */
export interface ShadowSlide {
  id: string;
  kind: 'shadow';
  title?: string;
  /** 한 줄에 "[시작-끝] 배역: 영어 | 해석" */
  source: string;
  videoUrl?: string | null;
  /** video 영상 따라하기(쉬지 않고 재생) · auto 자동 듣고 따라하기(문장마다 멈췄다 저절로 다음) · manual 듣고 따라하기(클리커로 넘김) */
  flow?: 'video' | 'auto' | 'manual';
  /** 한 문장을 몇 번 따라 할지(1~5) */
  repeat?: number;
  /** 재생 속도(0.5~2배) */
  speed?: number;
  /** 시작할 때 자막: 영어+한글 / 영어 / 한글 / 빈칸 / 없음 */
  subtitle?: 'both' | 'en' | 'ko' | 'cloze' | 'none';
  /** 배역 나눠 따라하기 — 팀 수(0 이면 끔) */
  roleTeams?: number;
  /** 영상 라이브러리(video_clips)에서 고른 장면이면 그 id — 장면이 내려가면 슬라이드도 막는다(2026-10-03) */
  clipId?: string;
}

/** Q&A 슬라이드(2026-10-03, 클래스5 무비 수업 참고) — 영상 내용 질문을 하나씩, 정답 공개, 장면 보기 */
export interface QnaSlide {
  grammarWordSource?: import('./grammarCoreWords').GrammarWordReference;
  id: string;
  kind: 'qna';
  title?: string;
  questions: { q: string; a: string; qKo?: string; aKo?: string; time?: number; grammarWord?: { id: string; contentId: string } }[];
  /** 장면 보기에 쓰는 영상(선택) */
  videoUrl?: string | null;
  boardTheme?: string | null;
  showKo?: boolean;
  /** 영상 라이브러리 장면에서 가져왔으면 그 id(장면이 내려가면 막는다) */
  clipId?: string;
}

/** "무지개 문법" 슬라이드(2026-10-11) — 그림 보고 말하기(6단계) 또는 구조 보기(역할 색). 문장 자료는 lib/rainbow.ts. */
export interface RainbowSlide {
  id: string;
  kind: 'rainbow';
  mode: 'speak' | 'structure';
  /** 비어 있거나 없으면 모든 문장 */
  itemIds?: string[];
  /** 독립 말하기에서 한국어 문장을 처음부터 보여 줄지 */
  showKo?: boolean;
}

/** "바꿔 말하기" 슬라이드(2026-10-03) — 영화 문장 하나를 틀로 단서만 바꿔 말하기(클래스5 "문법 포인트" 카드 참고) */
export interface DrillSlide {
  id: string;
  kind: 'drill';
  title?: string;
  /** 본보기 문장(영화 대사) */
  sentence: string;
  sentenceKo?: string;
  /** 한 줄 설명 (예: "should + 동사원형: ~해야 한다") */
  point: string;
  drills: { cue: string; answer: string; answerKo?: string }[];
  videoUrl?: string | null;
  /** 본보기 문장이 나오는 시간(장면 보기) */
  time?: number;
  boardTheme?: string | null;
  clipId?: string;
}

/** "단어 소개" 슬라이드(2026-09-27) — 수업 단어장의 단어를 사전 카드처럼 칠판에 크게, 한 단계씩(그림 → 단어 → 뜻 → 예문). */
export interface WordShowSlide {
  id: string;
  kind: 'wordshow';
  recall?: 'word' | 'sentence' | 'check';
  shuffle?: boolean;
  /** 이 슬라이드만 쓰는 단어(2026-10-03) — 있으면 수업 단어장 대신 이것. 슬라이드를 복사해 서로 다른 단어로 쓰려고. */
  words?: FullCardItem[];
  /** Material this slide already supplied to the lesson before slide-only edits. */
  lessonSourceWords?: FullCardItem[];
  /** 단어가 나올 때 한 번 읽어 주기(기본 켬) */
  autoSpeak?: boolean;
  boardTheme?: string | null;
  /** 단어의 sceneTime 을 틀어 줄 영상(영상 묶음에서 만든 슬라이드) */
  videoUrl?: string | null;
}

/** "출석 체크" 슬라이드(2026-09-27) — 이름을 누르면 학생관리 출석부에 오늘 등원으로 기록. */
export interface AttendanceSlide {
  id: string;
  kind: 'attendance';
  boardTheme?: string | null;
}

/** 보조 블록(BLOCK_SPEC) — 슬라이드의 주 블록 곁에 놓이는 작은 것. 발표 중에만 보이고 키보드를 쓰지 않는다. */
export type HelperPosition = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-right';
export type SlideHelper =
  | { id: string; type: 'title'; text: string; position: HelperPosition }
  | { id: string; type: 'timer'; seconds: number; position: HelperPosition }
  | { id: string; type: 'scoreboard'; teams: number; position: HelperPosition };

/** helpers: 보조 블록. ownWordListId: "이 블록만 다른 단어장"으로 고른 단어장(없으면 수업 단어장을 같이 쓴다). */
export type LessonSlide = LessonSlideBase & { helpers?: SlideHelper[]; ownWordListId?: string; animationGuide?: {clipId:string;minutes:number;question:string;expected:string;hint:string;next:string} };

export type LessonSlideBase =
  | import('./lessonExplorer').ExplorerSlide
  | import('./lessonArcade').ArcadeSlide
  | import('./stemTypes').StemSlide
  | ImageSlide
  | PdfSlide
  | PhonicsGameSlide
  | VideoSlide
  | GameSlide
  | MaterialSlide
  | WebSlide
  | CanvasSlide
  | StudySlide
  | GrammarSlide
  | ReadingSlide
  | ShadowSlide
  | QnaSlide
  | DrillSlide
  | RainbowSlide
  | WordShowSlide
  | AttendanceSlide;

/** 옛 데이터 호환용 — 마이그레이션 전 playlist 가 이 모양이면 lib/lessonSlides.ts 의
 * effectiveSlides() 가 GameSlide[] 로 간주해 읽는다. */
export interface LegacyCurriculumStep {
  id: string;
  gameType: GameType;
}

export interface CurriculumLesson {
  id: string;
  academy_id: string;
  /** null 이면 학원 전체 공용 */
  class_id: string | null;
  name: string;
  /** 이 레슨(모든 게임 슬라이드)이 공통으로 쓰는 단어장. 삭제되면 null(레슨 자체는 남음). */
  word_list_id: string | null;
  /** 예전 데이터 호환용 컬럼 — 더 이상 새로 쓰지 않는다. 영상은 이제 playlist 안의
   * VideoSlide 로 순서 자유롭게 들어간다. effectiveSlides() 가 이 값을 읽어 옛 레슨에
   * 한해서만 맨 앞 영상 슬라이드로 합성해준다. */
  video_url: string | null;
  /** 자유 태그(예: "초2", "P1"). 강제 분류가 아니라 화면 표시·정렬용 힌트일 뿐. */
  level: string | null;
  /** DB 컬럼명은 그대로 playlist(jsonb) 지만, 이제 슬라이드 목록이다. 옛 레슨은
   * LegacyCurriculumStep[] 모양일 수 있어 effectiveSlides() 를 거쳐서 쓴다. */
  playlist: LessonSlide[] | LegacyCurriculumStep[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}
