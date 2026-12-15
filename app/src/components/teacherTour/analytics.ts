import { supabase } from '../../lib/supabase';
import type { Topic } from './steps';

// Fixed categories only. Never serialize a target, input value, guidance text or route.
export const hints = {
  navigate: ['메뉴 이동', 'Navigation'],
  select: ['게임 선택', 'Select a game'],
  input: ['자료 입력', 'Enter material'],
  play: ['게임 실행', 'Play'],
  save: ['저장', 'Save'],
  class: ['반 선택·추가', 'Select or add a class'],
  student: ['학생 등록', 'Add a student'],
  material: ['자료 선택', 'Select material'],
  duration: ['수업 시간 선택', 'Choose duration'],
  change: ['수업 게임 바꾸기', 'Change lesson game'],
  advance: ['수업 진행', 'Present lesson'],
  end: ['수업 마치기', 'End lesson'],
  configure: ['숙제 구성', 'Configure homework'],
  review: ['복습 게임 선택', 'Choose review game'],
  preview: ['학생 화면 미리보기', 'Student preview'],
  recipients: ['받을 학생 선택', 'Select recipients'],
  title: ['숙제 제목 입력', 'Enter homework title'],
  schedule: ['마감일·일정 확인', 'Check due date and schedule'],
  seats: ['자리·결제 확인', 'Check seats and payment'],
  need_words: ['단어장 준비', 'Prepare a word list'],
  send: ['발송 확인', 'Confirm sending'],
  results: ['결과 열기', 'Open results'],
} as const;
export type Hint = keyof typeof hints;
const controls: Record<string, Hint> = {};
function group(hint: Hint, names: string) {
  for (const name of names.split(' ')) controls[name] = hint;
}
group('navigate', 'menu games wordlists lesson class exit-game wrap-close');
group('select', 'create-game kind-sample kind-word wheel game-back');
group('play', 'spin guide-done');
group('save', 'saves save-game save-lesson add-word');
group('input', 'game-text game-next new-list list-name create-list manual word meaning lesson-paste');
group('class', 'add-class');
group('student', 'add-student student-name student-phone student-consent student-submit paid-student');
group('material', 'quick group-mode vocab source-mine source-topic topic-choice lesson-list new-homework hw-words');
group('duration', 'minutes');
group('change', 'swap pick-game');
group('advance', 'present confirm-start next-slide');
group('end', 'end-lesson');
group('configure', 'configure');
group('recipients', 'recipients');
group('send', 'send seat-send seat-review');
group('results', 'results hw-list');

export function visibleHint(el: HTMLElement): Hint | undefined {
  if (el.dataset.tour && Object.hasOwn(controls,el.dataset.tour)) return controls[el.dataset.tour];
  if (el.closest('[data-class-chip-row]')) return 'class';
  if (el.closest('[data-minutes]')) return 'duration';
  if (el.closest('[data-lesson]')) return 'advance';
  if (el.closest('[aria-labelledby="hw-recipients"]')) return 'recipients';
  if (el.matches('.hw-form-row input[maxlength="120"]')) return 'title';
  if (el.closest('[data-staff-sidebar]')) return 'navigate';
  if (el.closest('[data-game-start-card],[data-game-ready-overlay]')) return 'play';
  if (el.closest('.hw-review-picker,.material-review-games,.material-review-add')) return 'review';
  if (el.closest('.hw-preview-dialog,.hw-assignment-preview')) return 'preview';
  if (el.closest('.hw-source-head')) return 'material';
  if (el.closest('.hw-activity-quantity')) return 'configure';
  if (el.closest('.hw-form-row')) return 'recipients';
}

// Fire and forget. Server time and auth.uid() are authoritative. Retrying the same
// step updates its last visit without incrementing any unique teacher counts.
export function trackTour(topic: '' | Topic, action: 'welcome' | 'menu' | 'later' | 'start' | 'complete' | Hint) {
  void supabase.rpc('record_teacher_tour', {p_topic: topic, p_action: action})
    .then(({error}) => {
      if (error && import.meta.env.DEV) console.warn('Tutorial tracking unavailable', error.code);
    }, () => undefined);
}
