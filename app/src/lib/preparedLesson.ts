import type { LessonPreparation } from './lessonPreparation';
import type { FullCardItem, LessonSlide, WordList } from './types';
import { grammarPoint } from './grammar';
import { clozeSegments, parseReadingText } from './readingLines';

export interface PreparedLesson {
  writes: LessonPreparation;
  name: string;
  classId: string;
  list: WordList | null;
  slides: LessonSlide[];
  cards: FullCardItem[];
  minutes?: number;
  skipped: string[];
}

export function practiceSuggestion(slides: LessonSlide[], cards: FullCardItem[], ko: boolean) {
  const grammar = slides.find(s => s.kind === 'grammar');
  if (grammar) {
    const point = grammar.content ?? grammarPoint(grammar.grammarId);
    if (point) return ko ? point.name + '을 활용해 예문을 보지 않고 자기 이야기 두 문장을 써 보세요. 다음 시간에는 다른 주어로 한 문장을 말해 봅니다.'
      : 'Write two personal sentences using ' + point.name + ' without looking. Next lesson, try a new subject.';
  }
  if (cards.length) {
    const words = cards.slice(0, 3).map(c => c.word).join(', ');
    return ko ? words + '의 뜻을 가리고 떠올린 뒤 하나를 골라 새 문장을 써 보세요. 다음 시간에는 힌트 없이 다시 말해 봅니다.'
      : 'Recall the meanings of ' + words + ' and use one in a new sentence. Try again without hints next lesson.';
  }
  const reading = slides.find(s => s.kind === 'reading');
  if (reading) {
    const line = parseReadingText(reading.source).find(l => l.en.includes('**'));
    if (line) {
      const prompt = clozeSegments(line.en).map(s => s.blank ? '____' : s.text).join('');
      return prompt + (ko ? ' · 본문을 덮고 빈칸을 채운 뒤 비슷한 문장을 하나 만들어 보세요.' : ' · Fill the gap from memory and make a similar sentence.');
    }
  }
  return null;
}
