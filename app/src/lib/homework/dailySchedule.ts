import { newBlock } from './blocks';
import type { Material } from './materialPlan';
import type { HwItemDraft } from './types';
import { SKILL } from './build';

/** Keep the source ID and sense. Only include cards used in the configured activities. */
export function masteryChecks(plans: {material: Material; items: HwItemDraft[]}[], games: HwItemDraft[], en: boolean) {
  if (!plans.length || plans.some(({material}) => material.kind !== 'word' && material.kind !== 'frequent')) return [];
  const checks: HwItemDraft[] = [];
  const seen = new Set<string>();
  const pair = (word:string, meaning:string) => JSON.stringify([word.trim().toLowerCase(),meaning.trim()]);
  const gameWords = new Set<string>();
  for (const game of games) {
    for (const q of game.config.reviewPlay?.rounds ?? game.content.questions) if (q.card) gameWords.add(pair(q.card.word,q.card.meaning));
    const block = game.config.block;
    if (block?.method === 'flip') for (const line of block.text.split('\n')) {
      const [word,meaning] = line.split('|');
      if (word && meaning) gameWords.add(pair(word,meaning));
    }
  }
  for (const {material,items} of plans) {
    const used = new Set(items.flatMap(item => [
      item.config.block?.materialEntryId, ...item.content.questions.map(q => q.contentId),
    ]));
    for (const card of material.cards) {
      const word = card.word.trim(), meaning = card.meaning.trim();
      const identity = pair(word,meaning);
      if (!used.has(card.id) && !gameWords.has(identity)) continue;
      if (!word || !meaning || word.includes('/') || word.length > 300) return [];
      if (seen.has(identity)) continue;
      seen.add(identity);
      const item = newBlock('recall');
      item.title = en ? 'Independent word check' : '힌트 없이 단어 확인';
      Object.assign(item.config.block!, {method:'material:spell', groupKey:'daily-word-check', materialEntryId:card.id, materialName:item.title});
      item.content.questions = [{id:crypto.randomUUID(), qtype:'text', style:'content', skill:SKILL.spelling,
        prompt:meaning, correct:word, word, contentId:card.id, card:{word,meaning}, gen:'daily-word-check-v1'}];
      checks.push(item);
    }
  }
  return checks;
}
