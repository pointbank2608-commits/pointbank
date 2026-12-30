import { entryInCategory, isIdiomEntry } from './wordBankCategories';
import { categoryTargets, dictionaryScene } from './dictionaryScenes';
import { WORLD_VERSION } from './wordWorlds';
import type { WordBankEntry } from './types';

export type ExplorerPlan = {
  category: string;
  idioms: boolean;
  mode: 'learn' | 'quiz';
  entryIds: string[];
  sceneVersion: string;
  worldVersion: string;
};
export type ExplorerSlide = { id: string; kind: 'wordExplorer'; explorer: ExplorerPlan };

export function inScope(item: WordBankEntry, category: string, idioms: boolean) {
  return isIdiomEntry(item) === idioms && entryInCategory(item, category);
}

// Snapshot the approved scope, never a live "all" query. Position in this array
// is the item index within the group activity, independent of shuffled order.
export function explorerPlan(category: string, idioms: boolean, mode: ExplorerPlan['mode'], entries: WordBankEntry[]): ExplorerPlan {
  const scene = dictionaryScene(category);
  return { category, idioms, mode, entryIds: categoryTargets(scene, entries).map(s => s.entry.id),
    sceneVersion: scene.version, worldVersion: WORLD_VERSION };
}

export function resolveExplorer(plan: ExplorerPlan, bank: WordBankEntry[]) {
  const scene = dictionaryScene(plan.category);
  const ids = new Set(plan.entryIds);
  const entries = bank.filter(e => ids.has(e.id) && inScope(e, plan.category, plan.idioms));
  const targets = categoryTargets(scene, entries);
  const valid = targets.length > 0 && targets.length === plan.entryIds.length &&
    plan.sceneVersion === scene.version && plan.worldVersion === WORLD_VERSION;
  return { scene, targets, valid };
}
