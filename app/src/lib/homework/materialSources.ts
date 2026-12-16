import { buildCurriculumWords } from '../curriculumWords';
import { buildSchoolWordBooks } from '../schoolWordBooks';
import { animationEpisodeLibrary, type EpisodeChapter } from '../animationEpisodes';
import { wordListToCards } from '../gameFromWords';
import type { FullCardItem, WordBankEntry, WordList } from '../types';
import type { VideoClip } from '../videoClips';
import type { Material } from './materialPlan';

export interface CatalogueMaterial extends Material {
  essential?: {coreCount:number;extensionCount:number;description:string;missing:number};
  academyShared?: boolean;
  episode?: { id:string; name:string; start:number };
  chapter?: Pick<EpisodeChapter, 'title' | 'start' | 'end' | 'intent'>;
  school?: { id:string; name:string };
  band?: { id:string; name:string };
  topic?: string;
}

export function savedMaterials(lists: WordList[]): CatalogueMaterial[] {
  const unique = new Map(lists.map(list => [list.id, list]));
  return Array.from(unique.values(), list => ({
    academyShared: list.class_id === null,
    id: list.id, name: list.name, kind: list.kind === 'sentence' ? 'sentence' : 'word',
    cards: wordListToCards(list).filter(card => card.word?.trim()).map(card => ({
      ...card, meaning: card.meaning ?? '',
    })),
  }));
}

export function homeworkEpisodes(clips: VideoClip[]) {
  return animationEpisodeLibrary(clips).episodes.map(({ episode, chapters, words, source, lines }) => ({
    id: episode.id, title: episode.title, series: source.series, start: episode.start,
    thumbnail: episode.thumbnail, videoThumbnail: `https://i.ytimg.com/vi/${source.youtubeId}/hqdefault.jpg`,
    searchTitles: [episode.title, ...(episode.aliases ?? []).filter(title=>!title.includes(':episode:')),
      ...(source.episodes.length === 1 ? [source.title] : [])],
    materials: (episode.chapters.length ? chapters : []).map((chapter, index) => ({
      id: `${episode.id}/chapter/${index}`, kind: 'scene' as const, name: `${episode.title} · ${chapter.title}`,
      episode: { id: episode.id, name: episode.title, start: episode.start },
      chapter: { title: chapter.title, start: chapter.start, end: chapter.end, intent: chapter.intent },
      cards: words.filter(word => word.chapterIds.includes(index)),
      scene: {
        videoUrl: `https://www.youtube.com/watch?v=${source.youtubeId}`, start: chapter.start, end: chapter.end,
        lines: lines.filter(line => line.start >= chapter.start && line.end <= chapter.end && line.end > line.start && line.en.trim())
          .map(line => ({ s: line.start, e: line.end, en: line.en, ko: line.ko, speaker: line.speaker })),
      },
    })),
  }));
}
export type HomeworkEpisode = ReturnType<typeof homeworkEpisodes>[number];

export function sceneMaterials(clips: VideoClip[]): CatalogueMaterial[] {
  return homeworkEpisodes(clips).flatMap(episode=>episode.materials);
}

// Manually entered cards can lack a tag. Don't guess between different senses.
export function wordPosLookup(entries:WordBankEntry[]) {
  const tags=new Map<string,Set<string>>();
  for (const entry of entries) {
    const word=entry.word.trim().toLowerCase(), pos=entry.part_of_speech?.trim();
    if (!word || !pos) continue;
    for (const meaning of [entry.meaning,...entry.meaning.split(/[,;/·]/)]) {
      const key=word+'\0'+meaning.trim();
      if (!tags.has(key)) tags.set(key,new Set());
      tags.get(key)!.add(pos);
    }
  }
  return (card:FullCardItem) => {
    const word=card.word.trim().toLowerCase();
    const matches=tags.get(word+'\0'+card.meaning.trim());
    return matches?.size===1 ? matches.values().next().value : undefined;
  };
}

export function bankCard(entry: WordBankEntry): FullCardItem & {level?:number | null} {
  return { id: entry.id, level:entry.level, word: entry.word, meaning: entry.meaning, imageUrl: entry.image_url,
    partOfSpeech: entry.part_of_speech, category: entry.category, example: entry.example_sentence };
}

export function frequentMaterials(bank: WordBankEntry[]): CatalogueMaterial[] {
  const books:CatalogueMaterial[]=buildSchoolWordBooks(bank).map(book=>({
    id:book.id,kind:'frequent',name:book.title,cards:book.entries.map(bankCard),
    school:{id:book.school,name:book.school==='elementary'?'초등':book.school==='middle'?'중등':'고등'},
    band:{id:'essential',name:'필수 단어집'},topic:book.title,
    essential:{coreCount:book.coreCount,extensionCount:book.extensionCount,description:book.description,missing:book.missing},
  }));
  return [...books,...buildCurriculumWords(bank).flatMap(school =>
    school.bands.filter(band => band.id !== 'moe800').flatMap(band =>
      band.units.map(unit => ({
        id: `curriculum:${school.id}:${band.id}:${unit.id}`, kind: 'frequent' as const,
        name: [school.ko, band.label, unit.label].join(' → '),
        school: { id: school.id,name: school.ko }, band: { id: band.id, name: band.label }, topic: unit.label,
        cards: unit.sets.flatMap(set => set.entries.map(bankCard)),
      })),
    ),
  )];
}
