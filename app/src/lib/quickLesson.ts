import { parseReadingText } from './readingLines';
import type { PreparationWrites } from './lessonPreparation';
import { createGameTemplate, createWordList } from './api';
import { makeUnscrambleTemplate } from './lessonRecipes';
import { makeGrammarGameTemplates, type GrammarGames } from './grammarLesson';
import { buildGameContent, canBuildFromWords, lessonGameTemplateName } from './gameFromWords';
import type { FullCardItem, GameType, LessonSlide, WordBankEntry, WordList } from './types';

/** 질문 3개 수업 만들기 — 규칙 기반(AI 없음)으로 "분"에 맞는 수업 구성을 만든다. */
export type QuickMinutes = 20 | 40 | 50;
export type QuickSlot = 'warmup' | 'learn' | 'practice' | 'recall' | 'sentence' | 'team' | 'wrapup' | 'sheet';

export interface QuickRow {
  slot: QuickSlot;
  minutes: number;
  /** learn·sheet 은 games 가 비어 있다 */
  games: GameType[];
}

/** 칸마다 "바꾸기"로 고를 수 있는 게임(단어장만으로 내용이 만들어지는 것) */
export const QUICK_ALTERNATIVES: Partial<Record<QuickSlot, GameType[]>> = {
  practice: ['matchup', 'quiz', 'whackamole'],
  team: ['lightning', 'twodice', 'passball', 'popcorn'],
};

export function planQuickLesson(minutes: QuickMinutes | 10): QuickRow[] {
  if (minutes === 10) return [
    { slot:'learn', minutes:3, games:[] },
    { slot:'practice', minutes:4, games:['matchup'] },
    { slot:'wrapup', minutes:3, games:[] },
  ];
  if (minutes === 20) {
    return [
      { slot: 'learn', minutes: 8, games: [] },
      { slot: 'recall', minutes: 7, games: [] },
      { slot: 'wrapup', minutes: 5, games: [] },
    ];
  }
  if (minutes === 40) {
    return [
      { slot: 'warmup', minutes: 4, games: [] },
      { slot: 'learn', minutes: 8, games: [] },
      { slot: 'practice', minutes: 7, games: ['matchup'] },
      { slot: 'recall', minutes: 8, games: [] },
      { slot: 'team', minutes: 8, games: ['lightning'] },
      { slot: 'wrapup', minutes: 5, games: [] },
    ];
  }
  return [
    { slot: 'warmup', minutes: 5, games: [] },
    { slot: 'learn', minutes: 9, games: [] },
    { slot: 'practice', minutes: 8, games: ['matchup'] },
    { slot: 'recall', minutes: 7, games: [] },
    { slot: 'sentence', minutes: 8, games: [] },
    { slot: 'team', minutes: 8, games: ['lightning'] },
    { slot: 'wrapup', minutes: 5, games: [] },
  ];
}

/** "바꾸기" 창에 보여 줄, 이 칸에서 고를 수 있는 게임 목록 */
export function quickGameChoices(row: QuickRow): GameType[] {
  if (row.slot === 'learn' || row.slot === 'sheet') return [];
  return (QUICK_ALTERNATIVES[row.slot] ?? []).filter((g) => canBuildFromWords(g));
}

/** 칸의 게임 하나를 골라 고른 게임으로 바꾼다(다른 자리에 이미 쓴 게임이면 서로 자리를 맞바꾼다) */
export function setQuickGame(row: QuickRow, index: number, game: GameType): QuickRow {
  const games = [...row.games];
  const other = games.indexOf(game);
  if (other >= 0 && other !== index) games[other] = games[index];
  games[index] = game;
  return { ...row, games };
}

/** 칸의 게임 하나를 같은 칸의 다음 후보로 바꾼다(이미 쓴 게임은 건너뜀) */
export function swapQuickGame(row: QuickRow, index: number): QuickRow {
  if (row.slot === 'learn' || row.slot === 'sheet') return row;
  const pool = quickGameChoices(row);
  const current = row.games[index];
  const start = pool.indexOf(current);
  for (let step = 1; step <= pool.length; step += 1) {
    const next = pool[(start + step) % pool.length];
    if (!row.games.includes(next)) {
      const games = [...row.games];
      games[index] = next;
      return { ...row, games };
    }
  }
  return row;
}

const uid = () => crypto.randomUUID();

/** 계획을 슬라이드로: 맨 앞 출석 → 칸 순서대로 */
export function quickRowsToSlides(rows: QuickRow[], words?: FullCardItem[], review: FullCardItem[] = [], gameCards?: Map<string,FullCardItem[]>): LessonSlide[] {
  const slides: LessonSlide[] = [{ id: uid(), kind: 'attendance', boardTheme: 'green' }];
  const recall = (mode: 'word'|'sentence'|'check', cards = words): LessonSlide => ({
    id:uid(), kind:'wordshow', boardTheme:'green', recall:mode, autoSpeak:false, words:cards,
  });
  const hasSentenceRow = rows.some(row => row.slot === 'sentence');
  const reviewOnly = rows.reduce((sum,row) => sum + row.minutes, 0) === 10;
  for (const row of rows) {
    if (row.slot === 'learn') {
      slides.push(reviewOnly ? { id: uid(), kind: 'study', words } : { id: uid(), kind: 'wordshow', boardTheme: 'green', words });
    } else if (row.slot === 'warmup') {
      slides.push(recall('word',review.length ? review : words));
    } else if (row.slot === 'recall') {
      slides.push(recall('word'));
      if (rows.some(other => other.slot === 'team') && !hasSentenceRow) slides.push(recall('sentence'));
    } else if (row.slot === 'sentence') {
      slides.push(recall('sentence'));
    } else if (row.slot === 'wrapup') {
      slides.push(recall('check',words?.slice(0,4)));
    } else if (row.slot === 'sheet') {
      slides.push({ id: uid(), kind: 'material', materialId: 'worksheet', worksheetTab: 'match', boardTheme: 'whiteboard' });
    } else {
      for (const g of row.games) {
        const id = uid();
        slides.push({ id, kind: 'game', gameType: g });
        if (words) gameCards?.set(id, row.slot === 'team' ? [...words,...review] : words);
      }
    }
  }
  return slides;
}

/** 게임 슬라이드마다 단어장으로 게임 내용(템플릿)을 만들어 붙인다(내용을 만들 수 없는 게임은 그대로) */
export async function attachQuickGames(params: {
  writes?: PreparationWrites;
  slides: LessonSlide[];
  cards: FullCardItem[];
  gameCards?: Map<string,FullCardItem[]>;
  academyId: string;
  classId: string;
  teacherId: string;
  lessonName: string;
  listName: string;
}): Promise<LessonSlide[]> {
  const out: LessonSlide[] = [];
  for (const slide of params.slides) {
    if (slide.kind !== 'game' || slide.templateId) {
      out.push(slide);
      continue;
    }
    const content = buildGameContent(slide.gameType, params.gameCards?.get(slide.id) ?? params.cards);
    if (!content) {
      out.push(slide);
      continue;
    }
    const tpl = await (params.writes?.game ?? createGameTemplate)({
      academyId: params.academyId,
      classId: params.classId,
      gameType: slide.gameType,
      name: lessonGameTemplateName(params.lessonName, params.listName),
      items: content.items,
      config: content.config,
      teacherId: params.teacherId,
    });
    out.push({ ...slide, templateId: tpl.id });
  }
  return out;
}

/** 붙여넣은 교재 단어표를 카드로. 한 줄에 하나: "apple 사과", "apple - 사과", "apple, 사과", "apple\t사과", 영어만 써도 된다. */
export function parsePastedWords(text: string, bank: WordBankEntry[]): FullCardItem[] {
  const byWord = new Map<string, WordBankEntry>();
  for (const e of bank) {
    const k = e.word.trim().toLowerCase();
    if (!byWord.has(k)) byWord.set(k, e);
  }
  const seen = new Set<string>();
  const cards: FullCardItem[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').trim();
    if (!line) continue;
    const hangul = line.search(/[가-힣]/);
    let word: string;
    let meaning = '';
    if (hangul >= 0) {
      word = line.slice(0, hangul);
      meaning = line.slice(hangul).trim();
    } else {
      const parts = line.split(/\t|\s[-–=:|]\s|\s*[|=]\s*/);
      word = parts[0];
      meaning = parts.slice(1).join(' ').trim();
    }
    word = word.replace(/[\s\-–=:|,;·]+$/g, '').trim();
    if (!word || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    const hit = byWord.get(word.toLowerCase());
    cards.push({
      id: uid(),
      word,
      meaning: meaning || hit?.meaning || '',
      imageUrl: hit?.image_url ?? null,
      category: hit?.category ?? null,
      example: hit?.example_sentence ?? null,
      partOfSpeech: hit?.part_of_speech ?? null,
    });
  }
  return cards;
}

/* ---------------- 수업 종류(질문 2) ---------------- */

/** 가르칠 것의 종류 — 종류마다 이미 있는 수업 구성(레시피·노래·영상 수업)을 그대로 쓴다. */
export type QuickKind = 'vocab' | 'grammar' | 'phonics' | 'situation' | 'video' | 'song' | 'reading';
export const QUICK_KINDS: { id: QuickKind; icon: string }[] = [
  { id: 'vocab', icon: 'abc' },
  { id: 'grammar', icon: 'rule' },
  { id: 'phonics', icon: 'spellcheck' },
  { id: 'situation', icon: 'forum' },
  { id: 'video', icon: 'movie' },
  { id: 'song', icon: 'music_note' },
  { id: 'reading', icon: 'menu_book' },
];

/** 상황 표현 — 역할극 수업(레시피 있음) */
export const ROLEPLAY_SITUATIONS = ['airport', 'restaurant', 'icecream', 'doctor', 'lightning', 'shopping'] as const;
export type RoleplaySituation = (typeof ROLEPLAY_SITUATIONS)[number];

/** 단어 수업의 진행 방식 */
export type VocabStyle = 'normal' | 'contest' | 'review';

/** 직접 표시한 낱말이 없으면 문장별 긴 낱말 하나를 가린다. 시간표시와 번역은 보존한다. */
export function prepareReading(source: string) {
  if (/\*\*[^*\n]+\*\*/.test(source)) return source;
  return source.split(/\r?\n/).map(line => {
    const en = parseReadingText(line)[0]?.en;
    if (!en) return line;
    const word = en.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)?.sort((a, b) => b.length - a.length)[0];
    return word ? line.replace(en, () => en.replace(word, '**' + word + '**')) : line;
  }).join('\n');
}

export interface QuickHelpers {
  makeWordList: (words: FullCardItem[], name: string) => Promise<boolean>;
  makeUnscramble: (grammarId: string) => Promise<string | null>;
  makeGrammarGames: (grammarId: string) => Promise<GrammarGames>;
  makeUnscrambleFromSentences: (sentences: string[], name: string) => Promise<string | null>;
  makeGameFromWords: (gameType: GameType, words: FullCardItem[], name: string) => Promise<string | null>;
  /** 레시피가 만든 단어장들(맨 뒤가 가장 최근) */
  createdLists: () => WordList[];
}

/** 수업 레시피·노래·영상 수업이 요구하는 "만들어 주는 함수"를 (학원·반·선생님)에 맞춰 만든다. */
export function createQuickHelpers(p: { writes?: PreparationWrites; academyId: string; classId: string; teacherId: string; t: (k: string, o?: Record<string, unknown>) => string }): QuickHelpers {
  const lists: WordList[] = [];
  return {
    createdLists: () => lists,
    makeWordList: async (words, name) => {
      try {
        lists.push(
          await (p.writes?.list ?? createWordList)({
            academyId: p.academyId,
            classId: p.classId,
            name,
            items: words.map((w) => ({
              id: crypto.randomUUID(),
              word: w.word,
              meaning: w.meaning,
              image_url: w.imageUrl,
              category: w.category ?? null,
              partOfSpeech: w.partOfSpeech ?? null,
              patternMarked: w.patternMarked ?? null,
            })),
            teacherId: p.teacherId,
          }),
        );
        return true;
      } catch {
        return false;
      }
    },
    makeGrammarGames: (grammarId) =>
      makeGrammarGameTemplates({
        writes: p.writes,
        grammarId,
        academyId: p.academyId,
        classId: p.classId,
        teacherId: p.teacherId,
        name: (pointName) => p.t('grammarLesson.gameTemplateName', { name: pointName }),
        teamName: (pointName) => p.t('grammarLesson.teamQuizName', { name: pointName }),
        focusName: (gameType, pointName) => p.t('grammarLesson.focusName', { game: p.t(`gamesList.${gameType}Name`), name: pointName }),
      }),
    makeUnscramble: (grammarId) =>
      makeUnscrambleTemplate({
        writes: p.writes,
        grammarId,
        academyId: p.academyId,
        classId: p.classId,
        teacherId: p.teacherId,
        name: (pointName) => p.t('grammar.gameTemplateName', { name: pointName }),
      }).catch(() => null),
    makeUnscrambleFromSentences: async (sentences, name) => {
      try {
        const tpl = await (p.writes?.game ?? createGameTemplate)({
          academyId: p.academyId,
          classId: p.classId,
          gameType: 'unscramble',
          name,
          items: sentences.map((label) => ({ id: crypto.randomUUID(), label })),
          teacherId: p.teacherId,
        });
        return tpl.id;
      } catch {
        return null;
      }
    },
    makeGameFromWords: async (gameType, words, name) => {
      const content = buildGameContent(gameType, words);
      if (!content) return null;
      try {
        const tpl = await (p.writes?.game ?? createGameTemplate)({ academyId: p.academyId, classId: p.classId, gameType, name, items: content.items, config: content.config, teacherId: p.teacherId, });
        return tpl.id;
      } catch {
        return null;
      }
    },
  };
}

/** 문장 은행의 상황 문장으로 연습 수업: 문장 배열하기 · 문장 잡기 · 번개 피하기 */
export async function buildSentenceBankSlides(p: {
  writes?: PreparationWrites;
  sentences: { en: string; ko: string }[];
  academyId: string;
  classId: string;
  teacherId: string;
  name: string;
}): Promise<LessonSlide[]> {
  const slides: LessonSlide[] = [{ id: crypto.randomUUID(), kind: 'attendance', boardTheme: 'green' }];
  const make = async (gameType: GameType, label: (s: { en: string; ko: string }) => string) => {
    try {
      const tpl = await (p.writes?.game ?? createGameTemplate)({
        academyId: p.academyId,
        classId: p.classId,
        gameType,
        name: p.name,
        items: p.sentences.map((s) => ({ id: crypto.randomUUID(), label: label(s) })),
        teacherId: p.teacherId,
      });
      slides.push({ id: crypto.randomUUID(), kind: 'game', gameType, templateId: tpl.id });
    } catch {
      slides.push({ id: crypto.randomUUID(), kind: 'game', gameType });
    }
  };
  await make('unscramble', (s) => s.en);
  await make('catchsentence', (s) => (s.ko ? `${s.en} | ${s.ko}` : s.en));
  await make('lightning', (s) => (s.ko ? `${s.en} | ${s.ko}` : s.en));
  return slides;
}
