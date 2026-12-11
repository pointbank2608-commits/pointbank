import type { HwItem } from './types';

export interface HomeworkActivityGroup {
  key: string;
  title: string;
  materialName?: string;
  indices: number[];
  count: number;
}

/** Each recording retains its own server item and permissions. Only its presentation is grouped. */
export function activityCardCount(item: HwItem): number {
  const questions = item.content?.questions?.length ?? 0;
  const block = item.config.block;
  if (item.config.watch) return 1;
  if (block?.method === 'flip') return block.text.split('\n').filter(line => line.split('|')[0].trim()).length;
  if (item.config.reviewPlay) return item.config.reviewPlay.rounds.length;
  if (block && block.completion !== 'answers') return 1;
  return questions + (item.kind === 'shadowing' ? item.content?.lines?.length ?? 0 : 0);
}

export function activityGroups(items: HwItem[]): HomeworkActivityGroup[] {
  const groups = new Map<string, HomeworkActivityGroup>();
  items.forEach((item, index) => {
    const count = activityCardCount(item);
    if (!count) return;
    const block = item.config.block;
    const key = block?.groupKey ?? item.id;
    let group = groups.get(key);
    if (!group) {
      group = { key, title: item.title, materialName: block?.materialName, indices: [], count: 0 };
      groups.set(key, group);
    }
    group.indices.push(index);
    group.count += count;
  });
  return [...groups.values()];
}

/** Published material keys contain [kind, source ID, activity, settings]. Older groups can lack this metadata. */
export function studentMaterialLabels(groups: HomeworkActivityGroup[], en: boolean) {
  const kinds: Record<string, string> = en
    ? {word:'Word list', sentence:'Sentences', scene:'Animation', frequent:'Core words'}
    : {word:'단어장', sentence:'문장 모음', scene:'애니메이션', frequent:'빈출 단어'};
  const sources = new Map<string, string>();
  const sourceForGroup = new Map<string,string>();
  for (const group of groups) {
    if (!group.materialName) continue;
    let id = group.materialName;
    let label = group.materialName;
    if (group.key.startsWith('[')) {
      try {
        const key: unknown = JSON.parse(group.key);
        if (Array.isArray(key) && typeof key[0] === 'string' && typeof key[1] === 'string' && Object.hasOwn(kinds,key[0])) {
          id = JSON.stringify(key.slice(0,2));
          label = kinds[key[0]] + ' · ' + label;
        }
      } catch { /* Legacy group keys can be free text. */ }
    }
    sources.set(id,label);
    sourceForGroup.set(group.key,id);
  }
  const singleName = sources.size === 1 && sourceForGroup.size === groups.length ? groups[0]?.materialName : undefined;
  const labels = new Map<string,string>();
  const seen = new Map<string,number>();
  for (const [id,name] of sources) {
    const ordinal = (seen.get(name) ?? 0) + 1;
    seen.set(name,ordinal);
    labels.set(id,ordinal === 1 ? name : name + ' (' + ordinal + ')');
  }
  return {singleName, labelFor: (group: HomeworkActivityGroup) => labels.get(sourceForGroup.get(group.key) ?? '')};
}

export function activityCountLabel(item: HwItem, count: number, en: boolean) {
  const method = item.config.block?.method;
  const activity = method?.startsWith('material:') ? method.slice('material:'.length) : '';
  let unit = ['개', 'card'];
  if (['learn', 'choice', 'say', 'spell', 'sceneWords'].includes(activity)) unit = ['단어', 'word'];
  else if (['listen', 'repeat', 'hide', 'order', 'write', 'echo'].includes(activity)) unit = ['문장', 'sentence'];
  else if (['watch', 'shadow', 'dub'].includes(activity)) unit = ['장면', 'scene'];
  else if (item.content.questions.length) unit = ['문항', 'question'];
  if (en) return `${count} ${unit[1]}${count === 1 ? '' : 's'}`;
  return activity && unit[0] !== '개' ? `${unit[0]} ${count}개` : `${count}${unit[0]}`;
}

/** Finish the chosen activity, then follow assignment order, wrapping to earlier unfinished activities. */
export function nextActivityCard(items: HwItem[], groups: HomeworkActivityGroup[], completed: Set<string>, current: number) {
  const position = groups.findIndex(group => group.indices.includes(current));
  for (let offset = 0; offset < groups.length && position >= 0; offset++) {
    const group = groups[(position + offset) % groups.length];
    const index = group.indices.find(i => !completed.has(items[i].id));
    if (index !== undefined) {
      const method = items[current].config.block?.method;
      const sameMaterialActivity = method?.startsWith('material:') && method === items[index].config.block?.method;
      return { index, transition: offset > 0 && !sameMaterialActivity };
    }
  }
  return null;
}
