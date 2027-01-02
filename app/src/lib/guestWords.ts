import type { FullCardItem } from './types';
import { trialCards } from './trialGame';
import { parseTeacherWords } from './teacherWords';
import meanings from '../data/guestMeanings.json';

export type GuestRow = {word:string; meaning:string};
export const maxRows = 10;
// Small local subset of data/phonics/words.json plus common classroom terms.
// Suggestions are editable. The authenticated word bank is never queried here.
const glossary = new Map(Object.entries(meanings));
export const suggestMeaning = (word:string) => glossary.get(word.trim().toLowerCase()) ?? '';
export const examples = () => trialCards.map(({word,meaning})=>({word,meaning}));

export function pastedRows(raw:string) {
  return parseTeacherWords(raw).map(({word,meaning})=>({word,meaning:meaning || suggestMeaning(word)}));
}

export function checkGuestRows(rows:GuestRow[], en:boolean, forGame:boolean) {
  const words = new Set<string>(), meanings = new Set<string>();
  const cards:FullCardItem[] = [];
  const invalid = (index:number, message:string, field:'word'|'meaning'='word')=>({index,field,message,cards:[] as FullCardItem[]});
  for (const [i,row] of rows.entries()) {
    const word = row.word.trim(), meaning = row.meaning.trim();
    if (!word && !meaning) continue;
    const prefix = en ? 'Row '+(i+1)+' · ' : (i+1)+'번째 줄에 ';
    if (!word || !meaning) return invalid(i, prefix + (!word ? (en?'Enter a word.':'영어 단어를 입력해 주세요.') : (en?'Enter a meaning.':'뜻을 입력해 주세요.')),word?'meaning':'word');
    if (word.length>40 || meaning.length>40) return invalid(i,prefix+(en?'Use up to 40 characters per field.':'각 칸을 40자 이내로 입력해 주세요.'),word.length>40?'word':'meaning');
    if (forGame && words.has(word.toLowerCase())) return invalid(i,prefix+(en?'Duplicate word.':'같은 단어가 있어요. 게임에는 서로 다른 단어를 써 주세요.'));
    if (forGame && meanings.has(meaning.toLowerCase())) return invalid(i,prefix+(en?'Use different meanings to play.':'같은 뜻이 있어요. 게임에는 서로 다른 뜻을 써 주세요.'),'meaning');
    words.add(word.toLowerCase());
    meanings.add(meaning.toLowerCase());
    cards.push({id:'guest-'+i,word,meaning,imageUrl:null,category:null});
  }
  if (!cards.length || (forGame && cards.length<3)) return invalid(rows.findIndex(r=>!r.word.trim()),
    forGame?(en?'Games need at least 3 pairs.':'게임에는 단어와 뜻이 3쌍 이상 필요해요.'):(en?'Enter a word and meaning.':'단어와 뜻을 한 쌍 이상 입력해 주세요.'));
  return {cards, message:'',index:-1,field:'word' as const};
}

// Leave the words off URLs, auth metadata and analytics. Only an explicit
// signup carries a short-lived draft through email confirmation in this browser.
const pending = 'classddak.guest.signup';
const confirmed = 'classddak.guest.confirm';
export function stageGuestDraft(rows:GuestRow[]) {
  try {
    sessionStorage.removeItem(pending);
    if (rows.length) sessionStorage.setItem(pending, JSON.stringify({rows,expires:Date.now()+30*60_000}));
    return true;
  } catch { return false; }
}
export function readGuestDraft(owner?:string): FullCardItem[] {
  try {
    const store = owner ? localStorage : sessionStorage;
    const key = owner ? confirmed : pending;
    const data = JSON.parse(store.getItem(key) || 'null');
    if (!data) return [];
    if (!(data.expires>Date.now()) || !Array.isArray(data.rows) || data.rows.length>maxRows ||
      !data.rows.every((r:GuestRow)=>typeof r?.word==='string' && typeof r?.meaning==='string')) {
      store.removeItem(key);
      return [];
    }
    return data.owner===owner ? checkGuestRows(data.rows,false,false).cards : [];
  } catch { return []; }
}
export function bindGuestDraft(owner:string) {
  const cards = readGuestDraft();
  if (!cards.length) return;
  try {
    localStorage.setItem(confirmed,JSON.stringify({owner,expires:Date.now()+30*60_000,rows:cards.map(({word,meaning})=>({word,meaning}))}));
    sessionStorage.removeItem(pending);
  } catch { /* Storage restrictions must not block signup. */ }
}
export function clearGuestDraft(owner:string) {
  try {
    if (readGuestDraft(owner).length) localStorage.removeItem(confirmed);
  } catch { /* Private browsing. */ }
}
