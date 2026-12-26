import type { GameType } from './types';

/**
 * 게임 용도 구분. GamesPage.tsx 필터 탭과 커뮤니케이션(카테고리별로 무엇이 몇 개인지)에 쓴다.
 * - simple: 어떤 단어 리스트든 넣을 수 있는 범용 교실 게임(팀 대결·랜덤 뽑기 등)
 * - vocabulary: 단어 뜻/철자 암기에 특화된 게임(워드월 스타일 템플릿)
 * - sentence: 문장 만들기/어순 연습
 * - listening / reading / speaking: 각 언어 영역 특화
 */
export type GameCategory = 'simple' | 'vocabulary' | 'sentence' | 'listening' | 'reading' | 'speaking' | 'roleplay';

/** 수업의 순간 — 선생님이 "지금 수업에 뭐가 필요하지?"로 고르는 6칸(+기타). 게임 목록·수업 만들기의 게임 고르기가 같이 쓴다. */
export type GameMoment = 'warmup' | 'learn' | 'practice' | 'speak' | 'team' | 'wrapup' | 'other';
export const GAME_MOMENTS: GameMoment[] = ['warmup', 'learn', 'practice', 'speak', 'team', 'wrapup', 'other'];

export interface GameCatalogEntry {
  type: GameType;
  /**
   * 참고용 번호. "3번 게임 고쳐줘" 식으로 대화에서 가리키기 위한 용도일 뿐, game_type
   * 문자열이 실제 식별자다 — DB에는 번호가 저장되지 않으니 순서를 바꿔도 데이터는 안 깨진다.
   */
  number: number;
  /** 옛 분류(호환용) — 새 화면은 moment 를 쓴다. */
  category: GameCategory;
  /** 수업의 순간(필수). */
  moment: GameMoment;
  /** 이 게임이 필요로 하는 최소 항목 개수. 모자라면 각 게임이 반복/샘플링으로 자동 보정한다. */
  minItems: number;
  icon: string;
  path: string;
  /** GamesPage 카드 커버 사진 경로. 없으면 그라데이션+아이콘으로 대체 표시. */
  cover: string | null;
  nameKey: string;
  descKey: string;
  /** Always editable for free teachers, in addition to their three personal choices. */
  tier?: 'free';
}

/**
 * 전체 게임 메타데이터 — 단일 소스. GamesPage.tsx(카드 목록), OpenInOtherGame.tsx(다른
 * 게임으로 열기 후보)가 전부 여기서 읽는다. 새 게임을 추가하면 여기에 한 줄만 추가하면
 * 두 화면 모두에 자동 반영된다.
 */
export const GAME_CATALOG: GameCatalogEntry[] = [
  {type:'balloonpop',number:54,moment:'practice',category:'vocabulary',minItems:3,icon:'celebration',path:'/games/balloonpop',cover:'/covers/game-balloonpop.jpg',nameKey:'gamesList.balloonpopName',descKey:'gamesList.balloonpopDesc'},
  {type:'wordtrain',number:55,moment:'practice',category:'sentence',minItems:1,icon:'train',path:'/games/wordtrain',cover:'/covers/game-wordtrain.jpg',nameKey:'gamesList.wordtrainName',descKey:'gamesList.wordtrainDesc'},
  {type:'wordfishing',number:56,moment:'practice',category:'vocabulary',minItems:3,icon:'set_meal',path:'/games/wordfishing',cover:'/covers/game-wordfishing.jpg',nameKey:'gamesList.wordfishingName',descKey:'gamesList.wordfishingDesc'},
  {type:'sentencerocket',number:57,moment:'practice',category:'sentence',minItems:1,icon:'rocket_launch',path:'/games/sentencerocket',cover:'/covers/game-sentencerocket.jpg',nameKey:'gamesList.sentencerocketName',descKey:'gamesList.sentencerocketDesc'},
  {type:'grammardetective',number:58,moment:'practice',category:'sentence',minItems:1,icon:'search',path:'/games/grammardetective',cover:'/covers/game-grammardetective.jpg',nameKey:'gamesList.grammardetectiveName',descKey:'gamesList.grammardetectiveDesc'},
  {type:'treasurehunt',number:59,moment:'practice',category:'reading',minItems:1,icon:'map',path:'/games/treasurehunt',cover:'/covers/game-treasurehunt.jpg',nameKey:'gamesList.treasurehuntName',descKey:'gamesList.treasurehuntDesc'},
  {type:'wordclaw',number:60,moment:'practice',category:'vocabulary',minItems:1,icon:'toys',path:'/games/wordclaw',cover:'/covers/game-wordclaw.jpg',nameKey:'gamesList.wordclawName',descKey:'gamesList.wordclawDesc'},

  { type: 'feedmonster', number: 51, moment: 'practice', category: 'vocabulary', minItems: 3, icon: 'pets', path: '/games/feedmonster', cover: '/covers/game-feedmonster-v2.svg', nameKey: 'gamesList.feedmonsterName', descKey: 'gamesList.feedmonsterDesc' },
  { type: 'sentencebridge', number: 52, moment: 'practice', category: 'sentence', minItems: 5, icon: 'landscape', path: '/games/sentencebridge', cover: '/covers/game-sentencebridge-v2.svg', nameKey: 'gamesList.sentencebridgeName', descKey: 'gamesList.sentencebridgeDesc' },
  { type: 'sentencetower', number: 53, moment: 'learn', category: 'sentence', minItems: 1, icon: 'castle', path: '/games/sentencetower', cover: '/covers/game-sentencetower-v2.svg', nameKey: 'gamesList.sentencetowerName', descKey: 'gamesList.sentencetowerDesc' },
  {
    // 텔레파시(2026-10-20, PPT "Pokemon Telepathy Game"): 알에서 어떤 친구가 나올지 팀마다 미리 적고, 열어 보고 맞힌 팀이 점수를 얻는다.
    type: 'telepathy', number: 50, moment: 'team', category: 'vocabulary',
    minItems: 3, icon: 'psychology_alt', path: '/games/telepathy',
    cover: '/covers/game-telepathy.jpg',
    nameKey: 'gamesList.telepathyName', descKey: 'gamesList.telepathyDesc',
  },
  {
    // 컵 속 친구 찾기(2026-10-20, PPT "Pokemon Shuffle"): 컵 아래 숨은 동물 친구를 섞기가 끝난 뒤 찾는다. 컵 아래 낱말·문장을 읽으며 고른다.
    type: 'shufflefind', number: 49, moment: 'speak', category: 'speaking',
    minItems: 3, icon: 'shuffle', path: '/games/shufflefind',
    cover: '/covers/game-shufflefind.jpg',
    nameKey: 'gamesList.shufflefindName', descKey: 'gamesList.shufflefindDesc',
  },
  // 문법별 게임(2026-11-03): 문법 항목 하나(config.grammarId)로 문제를 규칙으로 만든다.
  { type: 'grammarlab', number: 61, moment: 'practice', category: 'sentence', minItems: 1, icon: 'science', path: '/games/grammarlab', cover: '/covers/game-grammarlab.jpg', nameKey: 'gamesList.grammarlabName', descKey: 'gamesList.grammarlabDesc' },
  { type: 'grammarverb', number: 62, moment: 'practice', category: 'sentence', minItems: 1, icon: 'link', path: '/games/grammarverb', cover: '/covers/game-grammarverb.jpg', nameKey: 'gamesList.grammarverbName', descKey: 'gamesList.grammarverbDesc' },
  { type: 'grammarauction', number: 63, moment: 'team', category: 'sentence', minItems: 1, icon: 'gavel', path: '/games/grammarauction', cover: '/covers/game-grammarauction.jpg', nameKey: 'gamesList.grammarauctionName', descKey: 'gamesList.grammarauctionDesc' },
  { type: 'grammarwrite', number: 64, moment: 'team', category: 'sentence', minItems: 1, icon: 'edit_note', path: '/games/grammarwrite', cover: '/covers/game-grammarwrite.jpg', nameKey: 'gamesList.grammarwriteName', descKey: 'gamesList.grammarwriteDesc' },
  { type: 'grammarpos', number: 65, moment: 'practice', category: 'sentence', minItems: 1, icon: 'search', path: '/games/grammarpos', cover: '/covers/game-grammarpos.jpg', nameKey: 'gamesList.grammarposName', descKey: 'gamesList.grammarposDesc' },
  { type: 'grammarframe', number: 66, moment: 'practice', category: 'sentence', minItems: 1, icon: 'view_module', path: '/games/grammarframe', cover: '/covers/game-grammarframe.jpg', nameKey: 'gamesList.grammarframeName', descKey: 'gamesList.grammarframeDesc' },
  { type: 'grammarcompare', number: 67, moment: 'practice', category: 'sentence', minItems: 1, icon: 'balance', path: '/games/grammarcompare', cover: '/covers/game-grammarcompare.jpg', nameKey: 'gamesList.grammarcompareName', descKey: 'gamesList.grammarcompareDesc' },
  { type: 'grammarlink', number: 68, moment: 'practice', category: 'sentence', minItems: 1, icon: 'link', path: '/games/grammarlink', cover: '/covers/game-grammarlink.jpg', nameKey: 'gamesList.grammarlinkName', descKey: 'gamesList.grammarlinkDesc' },
  { type: 'grammarhabit', number: 69, moment: 'practice', category: 'sentence', minItems: 1, icon: 'calendar_month', path: '/games/grammarhabit', cover: '/covers/game-grammarhabit.jpg', nameKey: 'gamesList.grammarhabitName', descKey: 'gamesList.grammarhabitDesc' },
  { type: 'grammarpassive', number: 70, moment: 'practice', category: 'sentence', minItems: 1, icon: 'photo_camera', path: '/games/grammarpassive', cover: '/covers/game-grammarpassive.jpg', nameKey: 'gamesList.grammarpassiveName', descKey: 'gamesList.grammarpassiveDesc' },
  { type: 'grammarcond', number: 71, moment: 'practice', category: 'sentence', minItems: 1, icon: 'explore', path: '/games/grammarcond', cover: '/covers/game-grammarcond.jpg', nameKey: 'gamesList.grammarcondName', descKey: 'gamesList.grammarcondDesc' },
  { type: 'grammarrelative', number: 72, moment: 'practice', category: 'sentence', minItems: 1, icon: 'person_search', path: '/games/grammarrelative', cover: '/covers/game-grammarrelative.jpg', nameKey: 'gamesList.grammarrelativeName', descKey: 'gamesList.grammarrelativeDesc' },
  { type: 'grammarask', number: 73, moment: 'team', category: 'sentence', minItems: 1, icon: 'quiz', path: '/games/grammarask', cover: '/covers/game-grammarask.jpg', nameKey: 'gamesList.grammaraskName', descKey: 'gamesList.grammaraskDesc' },
  { type: 'grammarshop', number: 74, moment: 'practice', category: 'sentence', minItems: 1, icon: 'shopping_basket', path: '/games/grammarshop', cover: '/covers/game-grammarshop.jpg', nameKey: 'gamesList.grammarshopName', descKey: 'gamesList.grammarshopDesc' },
  {
    type: 'sentencesplash', number: 48, moment: 'practice', category: 'sentence',
    minItems: 1, icon: 'water', path: '/games/sentencesplash',
    cover: '/covers/game-sentencesplash.svg',
    nameKey: 'gamesList.sentencesplashName', descKey: 'gamesList.sentencesplashDesc',
  },
  {
    type: 'wheel',
    number: 1,
    moment: 'warmup',
    category: 'simple',
    minItems: 1,
    icon: 'target',
    path: '/games/wheel',
    cover: '/covers/game-wheel.jpg',
    nameKey: 'gamesList.wheelName',
    descKey: 'gamesList.wheelDesc',
    tier: 'free',
  },
  {
    type: 'ladder',
    number: 2,
    moment: 'warmup',
    category: 'simple',
    minItems: 2,
    icon: 'alt_route',
    path: '/games/ladder',
    cover: '/covers/game-ladder.jpg',
    nameKey: 'gamesList.ladderName',
    descKey: 'gamesList.ladderDesc',
    tier: 'free',
  },
  {
    type: 'order',
    number: 3,
    moment: 'warmup',
    category: 'simple',
    minItems: 2,
    icon: 'sports_baseball',
    path: '/games/order',
    cover: '/covers/game-balls.jpg',
    nameKey: 'gamesList.orderName',
    descKey: 'gamesList.orderDesc',
  },
  {
    type: 'bomb',
    number: 4,
    moment: 'warmup',
    category: 'simple',
    minItems: 1,
    icon: 'bolt',
    path: '/games/bomb',
    cover: '/covers/game-bomb.jpg',
    nameKey: 'gamesList.bombName',
    descKey: 'gamesList.bombDesc',
  },
  {
    type: 'timer',
    number: 5,
    moment: 'warmup',
    category: 'simple',
    minItems: 1,
    icon: 'timer',
    path: '/games/timer',
    cover: '/covers/game-timer.jpg',
    nameKey: 'gamesList.timerName',
    descKey: 'gamesList.timerDesc',
  },
  {
    type: 'tictactoe',
    number: 6,
    moment: 'team',
    category: 'simple',
    minItems: 1,
    icon: 'grid_3x3',
    path: '/games/tictactoe',
    cover: '/covers/game-tictactoe.jpg',
    nameKey: 'gamesList.tictactoeName',
    descKey: 'gamesList.tictactoeDesc',
  },
  {
    type: 'saveorgive',
    number: 7,
    moment: 'team',
    category: 'simple',
    minItems: 1,
    icon: 'redeem',
    path: '/games/saveorgive',
    cover: '/covers/game-saveorgive.webp',
    nameKey: 'gamesList.saveorgiveName',
    descKey: 'gamesList.saveorgiveDesc',
  },
  {
    type: 'findmissing',
    number: 8,
    moment: 'practice',
    category: 'simple',
    minItems: 2,
    icon: 'search',
    path: '/games/findmissing',
    cover: '/covers/game-findmissing.webp',
    nameKey: 'gamesList.findmissingName',
    descKey: 'gamesList.findmissingDesc',
  },
  {
    type: 'baskin31',
    number: 9,
    moment: 'team',
    category: 'simple',
    minItems: 1,
    icon: 'icecream',
    path: '/games/baskin31',
    cover: '/covers/game-baskin31.webp',
    nameKey: 'gamesList.baskin31Name',
    descKey: 'gamesList.baskin31Desc',
  },
  {
    type: 'connect4',
    number: 10,
    moment: 'team',
    category: 'simple',
    minItems: 1,
    icon: 'grid_on',
    path: '/games/connect4',
    cover: '/covers/game-connect4.webp',
    nameKey: 'gamesList.connect4Name',
    descKey: 'gamesList.connect4Desc',
  },
  {
    type: 'popcorn',
    number: 11,
    moment: 'warmup',
    category: 'simple',
    minItems: 1,
    icon: 'casino',
    path: '/games/popcorn',
    cover: '/covers/game-popcorn.webp',
    nameKey: 'gamesList.popcornName',
    descKey: 'gamesList.popcornDesc',
  },
  {
    type: 'passball',
    number: 12,
    moment: 'warmup',
    category: 'simple',
    minItems: 1,
    icon: 'sports_volleyball',
    path: '/games/passball',
    cover: '/covers/game-passball.webp',
    nameKey: 'gamesList.passballName',
    descKey: 'gamesList.passballDesc',
  },
  {
    type: 'twodice',
    number: 13,
    moment: 'team',
    category: 'simple',
    minItems: 1,
    icon: 'casino',
    path: '/games/twodice',
    cover: '/covers/game-twodice.jpg',
    nameKey: 'gamesList.twodiceName',
    descKey: 'gamesList.twodiceDesc',
  },
  {
    type: 'quiz',
    number: 14,
    moment: 'wrapup',
    category: 'vocabulary',
    // 퀴즈는 항목(단어) 리스트가 아니라 질문+보기 구조라 다른 게임에서 "퀴즈로 열기"가
    // 성립하지 않는다 — 실제 항목 개수로는 절대 못 채울 값을 넣어 후보에서 자연히 빠지게 한다.
    minItems: 999,
    icon: 'quiz',
    path: '/games/quiz',
    cover: '/covers/game-quiz.jpg',
    nameKey: 'gamesList.quizName',
    descKey: 'gamesList.quizDesc',
  },
  {
    type: 'hangman',
    number: 15,
    moment: 'practice',
    category: 'vocabulary',
    minItems: 1,
    icon: 'abc',
    path: '/games/hangman',
    cover: '/covers/game-hangman.jpg',
    nameKey: 'gamesList.hangmanName',
    descKey: 'gamesList.hangmanDesc',
  },
  {
    type: 'truefalse',
    number: 16,
    moment: 'wrapup',
    category: 'vocabulary',
    // 퀴즈와 마찬가지로 문장+정답 구조라 공용 items 모델과 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'fact_check',
    path: '/games/truefalse',
    cover: '/covers/game-truefalse.jpg',
    nameKey: 'gamesList.truefalseName',
    descKey: 'gamesList.truefalseDesc',
  },
  {
    type: 'matchup',
    number: 17,
    moment: 'practice',
    category: 'vocabulary',
    // 단어+뜻 짝 구조라 공용 items 모델과 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'link',
    path: '/games/matchup',
    cover: '/covers/game-matchup.jpg',
    nameKey: 'gamesList.matchupName',
    descKey: 'gamesList.matchupDesc',
  },
  {
    // 단어 농구 대결(2026-11-07, 인스타그램 수업 영상 "Math Hoops"의 두 팀 동시 풀이 방식 참고): 정답 공을 눌러 슛하는 단어 게임.
    type: 'wordhoops', number: 75, moment: 'team', category: 'vocabulary',
    minItems: 999, icon: 'sports_basketball', path: '/games/wordhoops',
    cover: '/covers/game-wordhoops.svg',
    nameKey: 'gamesList.wordhoopsName', descKey: 'gamesList.wordhoopsDesc',
  },
  {
    // 줄다리기 대결(2026-11-08, 인스타그램 수업 영상 "Tug of War Interactive game"의 방식 참고): 두 팀이 각자 문제를 풀어 줄을 당긴다.
    type: 'tugofwar', number: 76, moment: 'team', category: 'vocabulary',
    minItems: 999, icon: 'sports_kabaddi', path: '/games/tugofwar',
    cover: '/covers/game-tugofwar.jpg',
    nameKey: 'gamesList.tugofwarName', descKey: 'gamesList.tugofwarDesc',
  },
  {
    type: 'whackamole',
    number: 18,
    moment: 'practice',
    category: 'vocabulary',
    // 단어+뜻 짝 구조라 공용 items 모델과 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'touch_app',
    path: '/games/whackamole',
    cover: '/covers/game-whackamole.jpg',
    nameKey: 'gamesList.whackamoleName',
    descKey: 'gamesList.whackamoleDesc',
  },
  {
    type: 'flashcards',
    number: 19,
    moment: 'learn',
    category: 'vocabulary',
    // 앞/뒤 카드 짝 구조라 공용 items 모델과 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'flip',
    path: '/games/flashcards',
    cover: '/covers/game-flashcards.jpg',
    nameKey: 'gamesList.flashcardsName',
    descKey: 'gamesList.flashcardsDesc',
  },
  {
    type: 'anagram',
    number: 20,
    moment: 'practice',
    category: 'vocabulary',
    minItems: 1,
    icon: 'shuffle',
    path: '/games/anagram',
    cover: '/covers/game-anagram.jpg',
    nameKey: 'gamesList.anagramName',
    descKey: 'gamesList.anagramDesc',
  },
  {
    type: 'groupsort',
    number: 21,
    moment: 'practice',
    category: 'vocabulary',
    // 그룹(이름+소속 항목) 구조라 공용 items 모델과 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'category',
    path: '/games/groupsort',
    cover: '/covers/game-groupsort.webp',
    nameKey: 'gamesList.groupsortName',
    descKey: 'gamesList.groupsortDesc',
  },
  {
    type: 'unscramble',
    number: 22,
    moment: 'practice',
    category: 'sentence',
    // 문장(여러 단어)이 통째로 하나의 항목이라 다른 게임(칸에 짧은 단어를 넣는 식)과는
    // 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'reorder',
    path: '/games/unscramble',
    cover: '/covers/game-unscramble.jpg',
    nameKey: 'gamesList.unscrambleName',
    descKey: 'gamesList.unscrambleDesc',
  },
  {
    type: 'typeanswer',
    number: 23,
    moment: 'practice',
    category: 'vocabulary',
    // 질문/빈칸+정답 구조라 공용 items 모델과 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'keyboard',
    path: '/games/typeanswer',
    cover: '/covers/game-typeanswer.jpg',
    nameKey: 'gamesList.typeanswerName',
    descKey: 'gamesList.typeanswerDesc',
  },
  {
    type: 'spellword',
    number: 24,
    moment: 'practice',
    category: 'vocabulary',
    minItems: 1,
    icon: 'edit',
    path: '/games/spellword',
    cover: '/covers/game-spellword.jpg',
    nameKey: 'gamesList.spellwordName',
    descKey: 'gamesList.spellwordDesc',
  },
  {
    type: 'rankorder',
    number: 25,
    moment: 'practice',
    category: 'vocabulary',
    minItems: 2,
    icon: 'sort',
    path: '/games/rankorder',
    cover: '/covers/game-rankorder.jpg',
    nameKey: 'gamesList.rankorderName',
    descKey: 'gamesList.rankorderDesc',
  },
  {
    type: 'wordsearch',
    number: 26,
    moment: 'practice',
    category: 'vocabulary',
    minItems: 2,
    icon: 'grid_view',
    path: '/games/wordsearch',
    cover: '/covers/game-wordsearch.jpg',
    nameKey: 'gamesList.wordsearchName',
    descKey: 'gamesList.wordsearchDesc',
  },
  {
    type: 'crossword',
    number: 27,
    moment: 'practice',
    category: 'vocabulary',
    minItems: 2,
    icon: 'border_all',
    path: '/games/crossword',
    cover: '/covers/game-crossword.jpg',
    nameKey: 'gamesList.crosswordName',
    descKey: 'gamesList.crosswordDesc',
  },
  {
    type: 'mathgen',
    number: 28,
    moment: 'other',
    // 단어 리스트가 아니라 설정값으로 문제를 매번 새로 만들어내는 유일한 게임이라
    // 다른 카테고리에 안 맞는다 — 특정 콘텐츠 없이도 쓸 수 있는 범용 도구라는 점에서 simple로 분류.
    category: 'simple',
    // items 를 아예 안 써서(설정값만으로 문제 생성) 다른 게임으로 열기 대상/후보 양쪽에서 자연히 제외된다.
    minItems: 999,
    icon: 'calculate',
    path: '/games/mathgen',
    cover: '/covers/game-mathgen.jpg',
    nameKey: 'gamesList.mathgenName',
    descKey: 'gamesList.mathgenDesc',
  },
  {
    type: 'mazechase',
    number: 29,
    moment: 'practice',
    category: 'vocabulary',
    minItems: 2,
    icon: 'directions_run',
    path: '/games/mazechase',
    cover: '/covers/game-mazechase.jpg',
    nameKey: 'gamesList.mazechaseName',
    descKey: 'gamesList.mazechaseDesc',
  },
  {
    type: 'airplane',
    number: 30,
    moment: 'practice',
    category: 'vocabulary',
    minItems: 2,
    icon: 'flight',
    path: '/games/airplane',
    cover: '/covers/game-airplane.jpg',
    nameKey: 'gamesList.airplaneName',
    descKey: 'gamesList.airplaneDesc',
  },
  {
    type: 'labeleddiagram',
    number: 31,
    moment: 'learn',
    category: 'vocabulary',
    // 배경 이미지 위 핀 구조라 공용 items 모델과 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'pin_drop',
    path: '/games/labeleddiagram',
    cover: '/covers/game-labeleddiagram.jpg',
    nameKey: 'gamesList.labeleddiagramName',
    descKey: 'gamesList.labeleddiagramDesc',
  },
  {
    type: 'imagequiz',
    number: 32,
    moment: 'wrapup',
    category: 'vocabulary',
    // 사진+정답 구조라 공용 items 모델과 안 맞아 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'photo_camera',
    path: '/games/imagequiz',
    cover: '/covers/game-imagequiz.jpg',
    nameKey: 'gamesList.imagequizName',
    descKey: 'gamesList.imagequizDesc',
  },
  {
    type: 'gameshowquiz',
    number: 33,
    moment: 'team',
    category: 'vocabulary',
    // 퀴즈와 마찬가지로 질문+보기 구조라 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'stadia_controller',
    path: '/games/gameshowquiz',
    cover: '/covers/game-gameshowquiz.jpg',
    nameKey: 'gamesList.gameshowquizName',
    descKey: 'gamesList.gameshowquizDesc',
  },
  {
    type: 'winlosequiz',
    number: 34,
    moment: 'team',
    category: 'vocabulary',
    // 퀴즈와 마찬가지로 질문+보기 구조라 다른 게임으로 열기에서 빠진다.
    minItems: 999,
    icon: 'casino',
    path: '/games/winlosequiz',
    cover: '/covers/game-winlosequiz.jpg',
    nameKey: 'gamesList.winlosequizName',
    descKey: 'gamesList.winlosequizDesc',
  },
  {
    type: 'watermelon',
    number: 35,
    moment: 'practice',
    category: 'sentence',
    minItems: 2,
    icon: 'nutrition',
    path: '/games/watermelon',
    cover: '/covers/game-watermelon.jpg',
    nameKey: 'gamesList.watermelonName',
    descKey: 'gamesList.watermelonDesc',
  },
  {
    // 대회 퀴즈쇼(2026-09-26): 학생이 휴대폰으로 QR 입장해 답하는 실시간 대회. 질문 구조라 다른 게임으로 열기에서 빠진다.
    type: 'quizshow',
    number: 36,
    moment: 'wrapup',
    category: 'vocabulary',
    minItems: 999,
    icon: 'emoji_events',
    path: '/games/quizshow',
    cover: '/live-party/party-plaza.webp',
    nameKey: 'gamesList.quizshowName',
    descKey: 'gamesList.quizshowDesc',
  },
  {
    // 장보기(2026-10-02): 진열대의 단어 그림을 카트에 담으며 a / an / some 으로 말한다. 그림이 있는 낱말이 필요해 다른 게임으로 열기에서 빠진다.
    type: 'shopping',
    number: 37,
    moment: 'speak',
    category: 'roleplay',
    minItems: 999,
    icon: 'shopping_cart',
    path: '/games/shopping',
    cover: '/covers/game-shopping.jpg',
    nameKey: 'gamesList.shoppingName',
    descKey: 'gamesList.shoppingDesc',
  },
  {
    // 보물 땅파기(2026-10-14, PPT "Buried Bells" 방식만 참고): 언덕을 골라 단어 카드에 답하면 땅을 파고, 한 곳에 보물이 묻혀 있다.
    type: 'treasuredig',
    number: 38,
    moment: 'team',
    category: 'vocabulary',
    minItems: 1,
    icon: 'savings',
    path: '/games/treasuredig',
    cover: '/covers/game-treasuredig.jpg',
    nameKey: 'gamesList.treasuredigName',
    descKey: 'gamesList.treasuredigDesc',
  },
  {
    // 단서 네 개(2026-10-14, PPT "4 Words 1 Question" 방식만 참고): 단서 카드를 하나씩 열며 비밀 낱말을 맞히고 그 낱말로 질문을 만든다.
    type: 'fourclues',
    number: 39,
    moment: 'team',
    category: 'vocabulary',
    minItems: 1,
    icon: 'manage_search',
    path: '/games/fourclues',
    cover: '/covers/game-fourclues.jpg',
    nameKey: 'gamesList.fourcluesName',
    descKey: 'gamesList.fourcluesDesc',
  },
  {
    // 문장 잡기(2026-10-14, PPT "Catch the Sentence" 5단계): 문장이 잠깐 나타났다 사라지거나 섞인 낱말이 날아다니면 받아 쓴다.
    type: 'catchsentence',
    number: 40,
    moment: 'practice',
    category: 'sentence',
    minItems: 1,
    icon: 'visibility',
    path: '/games/catchsentence',
    cover: '/covers/game-catchsentence.jpg',
    nameKey: 'gamesList.catchsentenceName',
    descKey: 'gamesList.catchsentenceDesc',
  },
  {
    // 번개 피하기(2026-10-16, PPT "Bad Luck Billy"): 모두 서서 같은 글을 차례로 읽다가 번개가 칠 때 읽던 학생이 아웃, 마지막까지 선 학생이 승리.
    type: 'lightning',
    number: 47,
    moment: 'practice',
    category: 'sentence',
    minItems: 1,
    icon: 'thunderstorm',
    path: '/games/lightning',
    cover: '/covers/game-lightning.jpg',
    nameKey: 'gamesList.lightningName',
    descKey: 'gamesList.lightningDesc',
  },
  {
    // 마지막 박스 챌린지(2026-10-14, PPT "Chain Reaction"): 박스를 1~3개씩 읽다가 마지막 박스를 읽은 학생이 돌림판을 돌려 팀과 듣기·말하기·쓰기 도전을 한다.
    type: 'lastbox',
    number: 41,
    moment: 'speak',
    category: 'speaking',
    minItems: 1,
    icon: 'redeem',
    path: '/games/lastbox',
    cover: '/covers/game-lastbox.jpg',
    nameKey: 'gamesList.lastboxName',
    descKey: 'gamesList.lastboxDesc',
  },
  {
    // 미스터리 박스(2026-10-14, PPT "Super Mario Mystery Box" 방식만 참고): 문제를 맞히면 미스터리 박스를 받고, 가질지 다른 팀에 줄지 정한 뒤 열어 점수를 받거나 잃는다.
    type: 'mysterybox',
    number: 42,
    moment: 'team',
    category: 'vocabulary',
    minItems: 1,
    icon: 'redeem',
    path: '/games/mysterybox',
    cover: '/covers/game-mysterybox.jpg',
    nameKey: 'gamesList.mysteryboxName',
    descKey: 'gamesList.mysteryboxDesc',
  },
  {
    // 공항 롤플레이(2026-10-15, PPT "ESL Airport Role Play Lesson for Beginners"): 낱말 → 가는 순서 → 대본 연습 → 돌림판·상자로 장소·역할 정해 대화 → 전광판 읽기.
    type: 'airport',
    number: 43,
    moment: 'speak',
    category: 'roleplay',
    minItems: 999,
    icon: 'flight',
    path: '/games/airport',
    cover: '/covers/game-airport.jpg',
    nameKey: 'gamesList.airportName',
    descKey: 'gamesList.airportDesc',
  },
  {
    // 레스토랑 롤플레이(2026-10-15, PPT "Ordering Food at a Restaurant"): 메뉴 → 서버·손님 주문 대화 → 짝 연습(Switch!). 피자 카페·타코 식당·카페 단계 3·4.
    type: 'restaurant',
    number: 44,
    moment: 'speak',
    category: 'roleplay',
    minItems: 999,
    icon: 'restaurant',
    path: '/games/restaurant',
    cover: '/covers/game-restaurant.jpg',
    nameKey: 'gamesList.restaurantName',
    descKey: 'gamesList.restaurantDesc',
  },
  {
    // 아이스크림 가게 롤플레이(2026-10-15, PPT "ESL Ice Cream Shop Role Play"): 메뉴 → 주문(크기·담기·맛·토핑으로 아이스크림 쌓기) → 대화 기억하기 → 짝 연습.
    type: 'icecream',
    number: 45,
    moment: 'speak',
    category: 'roleplay',
    minItems: 999,
    icon: 'icecream',
    path: '/games/icecream',
    cover: '/covers/game-icecream.jpg',
    nameKey: 'gamesList.icecreamName',
    descKey: 'gamesList.icecreamDesc',
  },
  {
    // 병원 롤플레이(2026-10-15, PPT "ESL Let's Go to the Doctor"): 아픈 곳 낱말 8개 → 짝 맞추기 → What's the problem? → 진료실 대화(의사·환자, Switch!).
    type: 'doctor',
    number: 46,
    moment: 'speak',
    category: 'roleplay',
    minItems: 999,
    icon: 'medical_services',
    path: '/games/doctor',
    cover: '/covers/game-doctor.jpg',
    nameKey: 'gamesList.doctorName',
    descKey: 'gamesList.doctorDesc',
  },

];

export function getGameCatalogEntry(type: GameType): GameCatalogEntry | undefined {
  return GAME_CATALOG.find((g) => g.type === type);
}

/** Eligible for one of the three teacher-selected slots. */
export function canChooseFreeGame(type: GameType): boolean {
  return type !== 'quizshow' && !!getGameCatalogEntry(type) && getGameCatalogEntry(type)?.tier !== 'free';
}

export function isFreeTierGame(type: GameType, choices: readonly GameType[] = []): boolean {
  return getGameCatalogEntry(type)?.tier === 'free' || (canChooseFreeGame(type) && choices.includes(type));
}
