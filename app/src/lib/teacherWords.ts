import type { FullCardItem } from './types';

// Prefer explicit spreadsheet columns and pipes. Otherwise keep the entire
// English phrase before the Korean gloss, including spaces and punctuation.
export function splitWordRow(input: string): [string, string] {
  const line = input.replace(/^\uFEFF/, '');
  const explicit = line.search(/[\t|]/);
  if (explicit >= 0) return [line.slice(0, explicit).trim(), line.slice(explicit + 1).trim()];
  const clean = line.trim();
  const equals = clean.search(/\s[=＝]\s/);
  if (equals >= 0) return [clean.slice(0, equals).trim(), clean.slice(equals + 2).trim()];
  const comma = clean.indexOf(',');
  const korean = clean.search(/\s+(?=[가-힣ㄱ-ㅎㅏ-ㅣ])/u);
  const at = comma >= 0 && (korean < 0 || comma < korean) ? comma : korean;
  if (at < 0) return [clean, ''];
  const unquote = (v: string) => v.trim().replace(/^"(.*)"$/, '$1');
  return [unquote(clean.slice(0, at)), unquote(clean.slice(at + 1))];
}

export function parseTeacherWords(raw: string): FullCardItem[] {
  return raw.split(/\r\n?|\n/).filter(s => s.trim()).map((row, i) => {
    const [word, meaning] = splitWordRow(row);
    return { id: 'input-' + i, word, meaning, imageUrl: null, category: null };
  });
}

const fallback = new Map<string,string>();
function read(key: string) {
  try { return fallback.get(key) ?? sessionStorage.getItem(key); }
  catch { return fallback.get(key); }
}
function write(key: string, value: string) {
  try { sessionStorage.setItem(key, value); fallback.delete(key); }
  catch { fallback.set(key, value); }
}
export function selectedMaterial(key: string | null) {
  return key && read(key + ':list') || 'sample';
}
export function selectMaterial(key: string | null, id: string) {
  if (key) write(key + ':list', id);
}
export function rememberWords(key: string | null, cards: FullCardItem[]) {
  if (!key || !cards.length) return;
  write(key + ':typed', JSON.stringify(cards));
  selectMaterial(key, 'temporary');
}
export function lastWords(key: string | null): FullCardItem[] {
  if (!key) return [];
  try {
    const rows = JSON.parse(read(key + ':typed') || '[]');
    return Array.isArray(rows) && rows.every(c => c && typeof c.word==='string' && typeof c.meaning==='string' && typeof c.id==='string') ? rows : [];
  } catch { return []; }
}
