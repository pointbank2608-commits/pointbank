import { createCurriculumLesson, createGameTemplate, createWordList } from './api';
import type { LessonSlide, WordList } from './types';

type GameInput = Parameters<typeof createGameTemplate>[0];
type ListInput = Parameters<typeof createWordList>[0];
type LessonInput = Parameters<typeof createCurriculumLesson>[0];

export interface PreparationWrites {
  game: (input: GameInput) => Promise<{ id: string }>;
  list: (input: ListInput) => Promise<WordList>;
}

/** 미리보기와 저장이 같은 문항·보기 순서를 사용한다. 미리보기에서는 DB를 쓰지 않는다. */
export class LessonPreparation implements PreparationWrites {
  readonly games = new Map<string, GameInput>();
  private readonly lists = new Map<string, ListInput>();
  private readonly savedLists = new Map<string, WordList>();
  private readonly savedGames = new Map<string, string>();

  isPendingList(id: string) { return this.lists.has(id); }
  savedList(id: string) { return this.savedLists.get(id); }

  game = async (input: GameInput) => {
    const id = crypto.randomUUID();
    this.games.set(id, input);
    return { id };
  };

  list = async (input: ListInput): Promise<WordList> => {
    const id = crypto.randomUUID();
    this.lists.set(id, input);
    const now = new Date().toISOString();
    return { id, name: input.name ?? '', items: input.items, kind: input.kind, academy_id: input.academyId,
      class_id: input.classId, created_by: input.teacherId, created_at: now, updated_at: now };
  };

  /** 같은 초안에서 저장을 재시도하면 성공한 쓰기는 재사용한다. */
  async commit(input: LessonInput) {
    const listId = async (id: string) => {
      const pending = this.lists.get(id);
      if (!pending) return id;
      const saved = this.savedLists.get(id) ?? await createWordList(pending);
      this.savedLists.set(id, saved);
      return saved.id;
    };
    const wordListId = input.wordListId ? await listId(input.wordListId) : null;
    const playlist: LessonSlide[] = [];
    for (const source of input.playlist) {
      const slide = { ...source };
      if (slide.ownWordListId) slide.ownWordListId = await listId(slide.ownWordListId);
      if (slide.kind === 'game') {
        if (slide.autoWordListId) slide.autoWordListId = await listId(slide.autoWordListId);
        const key = slide.templateId;
        const pending = key && this.games.get(key);
        if (key && pending) {
          slide.templateId = this.savedGames.get(key) ?? (await createGameTemplate({
            ...pending, config: { ...pending.config, lessonSnapshot: true },
          })).id;
          this.savedGames.set(key, slide.templateId);
        }
      }
      playlist.push(slide);
    }
    const lesson = await createCurriculumLesson({ ...input, wordListId, playlist });
    return { lesson, lists: [...this.savedLists.values()] };
  }
}
