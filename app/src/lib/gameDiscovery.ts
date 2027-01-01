import { GAME_CATALOG, isFreeTierGame, type GameCatalogEntry } from './gameCatalog';
import { gameBrowseGroups } from './gameBrowse';
import { GAME_META } from './gameMeta';
import { prepareClassroomGame } from './gameWorkspace';
import { isNativeGameReady } from './gamePreparation';
import { guideProblem } from './gameGuide';
import type { GameTemplate, GameType } from './types';
import type { QuickActivitySource } from './quickActivity';

// Editorial pairings from the word game catalogue. These are not usage or learning scores.
const related: Partial<Record<GameType, GameType[]>> = {
  wordhoops: ['tugofwar', 'matchup', 'mysterybox'],
  tugofwar: ['wordhoops', 'matchup', 'mysterybox'],
  matchup: ['wordhoops', 'whackamole', 'typeanswer'],
  whackamole: ['wordhoops', 'matchup', 'mazechase'],
  quiz: ['gameshowquiz', 'matchup', 'mysterybox'],
  gameshowquiz: ['wordhoops', 'mysterybox', 'matchup'],
  winlosequiz: ['gameshowquiz', 'mysterybox', 'matchup'],
  truefalse: ['quiz', 'matchup', 'wordhoops'],
  flashcards: ['matchup', 'wordhoops', 'typeanswer'],
  typeanswer: ['spellword', 'matchup', 'wordhoops'],
  wordfishing: ['balloonpop', 'matchup', 'wordhoops'],
  balloonpop: ['wordfishing', 'matchup', 'wordhoops'],
  wordclaw: ['feedmonster', 'matchup', 'wordhoops'],
  feedmonster: ['wordclaw', 'matchup', 'wordhoops'],
  mazechase: ['airplane', 'matchup', 'anagram'],
  airplane: ['mazechase', 'wordhoops', 'anagram'],
  wordsearch: ['mazechase', 'crossword', 'matchup'],
  crossword: ['wordsearch', 'anagram', 'matchup'],
  anagram: ['hangman', 'mazechase', 'spellword'],
  hangman: ['anagram', 'mazechase', 'wordhoops'],
  spellword: ['anagram', 'typeanswer', 'mazechase'],
  mysterybox: ['saveorgive', 'wordhoops', 'matchup'],
  saveorgive: ['mysterybox', 'treasuredig', 'wordhoops'],
  treasuredig: ['mysterybox', 'saveorgive', 'matchup'],
  popcorn: ['mysterybox', 'wordhoops', 'mazechase'],
  baskin31: ['lastbox', 'mysterybox', 'wordhoops'],
  tictactoe: ['connect4', 'wordhoops', 'mysterybox'],
  connect4: ['tictactoe', 'wordhoops', 'mysterybox'],
  twodice: ['connect4', 'mysterybox', 'wordhoops'],
  passball: ['bomb', 'mysterybox', 'matchup'],
  bomb: ['passball', 'mysterybox', 'wordhoops'],
  lightning: ['bomb', 'mysterybox', 'matchup'],
  lastbox: ['baskin31', 'mysterybox', 'matchup'],
  telepathy: ['catchsentence', 'mysterybox', 'matchup'],
  catchsentence: ['telepathy', 'spellword', 'matchup'],
  findmissing: ['shufflefind', 'matchup', 'mysterybox'],
  shufflefind: ['findmissing', 'mysterybox', 'matchup'],
  imagequiz: ['wordclaw', 'matchup', 'mysterybox'],
  groupsort: ['matchup', 'wordhoops', 'mysterybox'],
};
const independent = new Set<GameType>(['mazechase', 'airplane', 'wordsearch', 'crossword', 'anagram', 'hangman', 'spellword', 'mysterybox', 'saveorgive', 'treasuredig', 'popcorn', 'baskin31', 'tictactoe', 'connect4', 'twodice', 'passball', 'bomb', 'lightning', 'lastbox', 'telepathy', 'catchsentence', 'findmissing', 'shufflefind']);
const sentenceGames: GameType[] = ['unscramble', 'wordtrain', 'sentencerocket', 'sentencesplash'];
const first: GameType[] = ['wordhoops', 'balloonpop', 'wordfishing', 'matchup', 'wheel', 'unscramble', 'treasuredig', 'wordclaw', 'tugofwar', 'mysterybox'];
const byType = new Map(GAME_CATALOG.map(g => [g.type, g]));
export const discoveryGames = [...new Set([...first, ...byType.keys()])].flatMap(type => byType.get(type) ?? []);
export const captions: Partial<Record<GameType, string>> = {
 tugofwar:'정답을 맞힐 때마다 줄을 당겨요',
 matchup:'영어 단어와 뜻을 짝지어요',
 mysterybox:'문제를 맞히고 상자를 열어요',
 wordhoops:'정답 공을 골라 슛을 날려요',
 whackamole:'뜻에 맞는 두더지를 잡아요',
 typeanswer:'뜻을 보고 영어로 써요',
 saveorgive:'점수를 가질지 넘길지 골라요',
 treasuredig:'단어에 답하고 보물을 찾아요',
 mazechase:'미로 속에서 같은 단어를 찾아요',
 anagram:'섞인 글자로 단어를 만들어요',
 wordfishing:'뜻에 맞는 물고기를 낚아요',
 balloonpop:'정답이 적힌 풍선을 터뜨려요',
 imagequiz:'그림을 보고 영어로 말해요'
};

export function matchesGroup(game: GameCatalogEntry, group: string) {
  if (group === 'team' || group === 'single') return GAME_META[game.type]?.play === group;
  return group === 'all' || gameBrowseGroups(game).some(g => g === group);
}

export function relatedGames(source: QuickActivitySource, current: GameType | undefined, full: boolean, choices?: GameType[]) {
  const { cards, kind } = source;
  const words = cards.map(c => c.word.trim().toLowerCase());
  if (!words.length || words.includes('') || new Set(words).size !== words.length) return [];
  const meanings = cards.map(c => c.meaning?.trim().toLowerCase());
  const missing = meanings.some(m => !m);
  const duplicates = new Set(meanings).size < cards.length;
  const images = cards.every(c => !!c.imageUrl);
  const groups = cards.every(c => c.category?.trim()) && new Set(cards.map(c => c.category)).size > 1;
  const preferred: GameType[] = current ? [...(related[current] || [])] : ['wordhoops', 'balloonpop', 'matchup'];
  if (current && images) preferred.splice(1, 0, 'imagequiz');
  if (current && groups) preferred.splice(2, 0, 'groupsort');
  const order = kind === 'sentence' ? sentenceGames : [...preferred, ...discoveryGames.map(g => g.type)];
  return [...new Set(order)].flatMap(type => {
    const game = byType.get(type);
    if (!game || type === current || (!full && !isFreeTierGame(type, choices))) return [];
    if (kind === 'word') {
      if (!related[type] && type !== 'wheel') return [];
      if (type === 'imagequiz' && !images || type === 'groupsort' && !groups) return [];
      if (missing && !independent.has(type) && !['imagequiz','groupsort','wheel'].includes(type)) return [];
      if (duplicates && ['matchup','typeanswer'].includes(type)) return [];
      if (type === 'wordhoops' && cards.length < 3) return [];
    } else if (words.some(w => !/\s/.test(w))) return [];
    const result = prepareClassroomGame(type, cards, kind);
    if (!result) return [];
    const template: Pick<GameTemplate, 'game_type' | 'items' | 'config'> = { game_type: type, items: result.items, config: result.config ?? {} };
    const { pairs, questions, typeAnswerEntries, flashcards, imageQuizItems } = template.config;
    if ([pairs, questions, typeAnswerEntries, flashcards, imageQuizItems].some(rows => rows && rows.length < cards.length)) return [];
    return isNativeGameReady(template) && !guideProblem(template) ? [game] : [];
  });
}

export function historyKey(user?: string, academy?: string) {
  return user && academy ? 'classbank:played:' + user + ':' + academy : null;
}
export function recentGames(key: string | null): GameType[] {
  if (!key) return [];
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.filter(id => byType.has(id)).slice(0, 12) : [];
  } catch { return []; }
}
export function rememberGame(key: string | null, type: GameType) {
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify([type, ...recentGames(key).filter(id => id !== type)].slice(0, 12))); }
  catch { /* Private browsing can block local storage. */ }
}
