import type { HwItemDraft } from './types';

export type VocabularyMode = 'mastery' | 'deadline' | 'target';
export type VocabularyPlan = { version: 1; dailyLimit: number };
export type VocabularyProgress = { mode: VocabularyMode; new: number; review: number; total: number; confirmed: number; remaining: number; unseen: number; days: number | null; atRisk: boolean };
export const vocabularyDays = (due: string, now = Date.now()) => due
  ? Math.floor((Date.parse(due) + 32400000) / 86400000) - Math.floor((now + 32400000) / 86400000) + 1 : 0;
export const vocabularyNewQuota = (words: number, days: number) => Math.ceil(words / Math.max(1, days - 2));

/** Split quizzes by source entry so the server can publish a bounded daily selection.
 * The original content ID, meaning and question version remain in each snapshot. */
export function vocabularyItems(items: HwItemDraft[], checks: HwItemDraft[]) {
  const keys = new Map(checks.map((c, n) => [c.config.block?.materialEntryId, `v1-${n}`]));
  const pair = (word: string, meaning: string) => JSON.stringify([word.trim().toLowerCase(),meaning.trim()]);
  const senses = new Map(checks.map((c,n) => [pair(c.content.questions[0].word ?? '', c.content.questions[0].prompt), `v1-${n}`]));
  const result: HwItemDraft[] = [];
  let unsupported = false;
  for (const item of items) {
    if (!item.config.block || item.kind === 'game') { unsupported = true; continue; }
    const parts = item.content.questions.length ? item.content.questions.map(q => ({
      ...item, config: { ...item.config, block: { ...item.config.block!, materialEntryId: q.contentId } },
      content: { ...item.content, questions: [q] },
    })) : [item];
    for (const part of parts) {
      const card = part.content.questions[0]?.card;
      const block = part.config.block!;
      const key = senses.get(pair(card?.word ?? block.text, card?.meaning ?? block.translation)) ?? keys.get(block.materialEntryId);
      if (!key) { unsupported = true; continue; }
      result.push({ ...part, config: { ...part.config, block: { ...part.config.block!, vocabularyKey: key } } });
    }
  }
  for (const check of checks) result.push({ ...check,
    config: { ...check.config, block: { ...check.config.block!, vocabularyKey: keys.get(check.config.block?.materialEntryId) } },
  });
  return { items: result, unsupported };
}
