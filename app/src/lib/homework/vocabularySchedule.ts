import type { HwItemDraft } from './types';
import type { Material } from './materialPlan';
import {buildReviewGames,reviewGameSource,reviewGameNames,type ReviewGame} from './materialReviewGames';

export type VocabularyMode = 'mastery' | 'deadline' | 'target';
export type VocabularyPlan = { version: 1; dailyLimit: number } | {
  version: 2; minutes: number; secondsPerWord: number;
};
export type VocabularyProgress = { fixed?:boolean; studyDays?:number; freshDone?:number; reviewDone?:number; todayDone?:number; catchUp?:number; dayNumber?:number; unresolved?:number; mode: VocabularyMode; new: number; review: number; total: number; confirmed: number; remaining: number; unseen: number; days: number | null; atRisk: boolean;
  paced?: boolean; diagnosis?: number; minutes?: number; expected?: number };
export const vocabularyDays = (due: string, now = Date.now()) => due
  ? Math.floor((Date.parse(due) + 32400000) / 86400000) - Math.floor((now + 32400000) / 86400000) + 1 : 0;
export const vocabularyNewQuota = (words: number, days: number) => Math.ceil(words / Math.max(1, days - 2));
const identity=(word:string,meaning:string)=>JSON.stringify([word.trim().toLowerCase(),meaning.trim()]);

/** Small immutable boards let the server select games from today's words and familiar partners.
 * All generators are the same ones used by ordinary homework; game results remain practice. */
export function vocabularyReviewGames(materials:Material[],games:ReviewGame[],checks:HwItemDraft[],en:boolean) {
  const keys=new Map(checks.map((item,n)=>[identity(item.content.questions[0].word??'',item.content.questions[0].prompt),`v1-${n}`]));
  const sourceIds=new Map(checks.map(item=>[identity(item.content.questions[0].word??'',item.content.questions[0].prompt),item.content.questions[0].contentId]));
  const sources=materials.map(m=>({...m,cards:m.cards.filter(c=>keys.has(identity(c.word,c.meaning)))}));
  const items:HwItemDraft[]=[],issues:string[]=[];
  for(const game of games) {
    const source=reviewGameSource(sources,game,en);
    if(source.reason){issues.push(reviewGameNames[game][en?1:0]+' · '+source.reason);continue;}
    const remaining=[...source.cards];let count=0;
    while(remaining.length) {
      const first=remaining.shift()!;
      const wrap=(cards:Material['cards'])=>[{id:'vocabulary-game',name:reviewGameNames[game][en?1:0],kind:'word' as const,cards}];
      const buddy=remaining.findIndex(c=>!reviewGameSource(wrap([first,c]),game,en).reason);
      const cards=buddy>=0?[first,remaining.splice(buddy,1)[0]]:[first];
      if(reviewGameSource(wrap(cards),game,en).reason)continue;
      const built=buildReviewGames(wrap(cards),[game],en);
      for(const item of built.items){
        item.config.block!.vocabularyKeys=cards.map(c=>keys.get(identity(c.word,c.meaning))!);
        for(const round of item.config.reviewPlay?.rounds??[])if(round.card)round.contentId=sourceIds.get(identity(round.card.word,round.card.meaning));
        items.push(item);count++;
      }
    }
    if(!count)issues.push(reviewGameNames[game][en?1:0]+' · '+(en?'Choose suitable word activities first.':'먼저 게임에 쓸 단어 활동을 골라 주세요.'));
  }
  return {items,issues};
}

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
  for (const [n,check] of checks.entries()) result.push({ ...check,
    config: { ...check.config, block: { ...check.config.block!, vocabularyKey: `v1-${n}` } },
  });
  return { items: result, unsupported };
}
