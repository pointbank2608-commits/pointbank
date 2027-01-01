import type { Hint } from './analytics';

export const lessons = {
  sample: ['게임 바로 해보기', 'Play a sample game'],
  game: ['내 단어로 게임 만들기', 'Create and save a game'],
  words: ['단어장 만들기', 'Make a word list'],
  roster: ['우리 반과 학생 등록하기', 'Add a class and student'],
  lesson: ['수업 만들기', 'Create a lesson'],
  present: ['수업 진행하기', 'Present a lesson'],
  preview: ['게임 숙제 만들고 미리보기', 'Preview game homework'],
  send: ['숙제 보내고 결과 확인하기', 'Send homework and see results'],
} as const;

export type Topic = keyof typeof lessons;
export const topics = Object.keys(lessons) as Topic[];
export type Step = { target: HTMLElement | null; ko: string; en: string; complete?: boolean; hintCode?: Hint };
export type Checkpoints = {
  lessonId?: string;
  assignmentId?: string;
  classSelected?: boolean;
  minutes?: boolean;
  gamePicked?: boolean;
  played?: boolean;
  presented?: boolean;
  moved?: boolean;
  previewed?: boolean;
  launched?: boolean;
};

function find(selector: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(selector))
    .find(el => el.getClientRects().length && !el.closest('[inert]') && getComputedStyle(el).visibility !== 'hidden') ?? null;
}

const control = (name: string) => find(`[data-tour="${name}"]`);
export function returnToTourTarget() {
  return control('tutorial') ?? control('more') ?? control('menu');
}
const value = (el: HTMLElement | null) => (el as HTMLInputElement | null)?.value?.trim() ?? '';
const disabled = (el: HTMLElement | null) => !!el?.matches(':disabled');
const hint = (target: HTMLElement | null, ko: string, en: string, hintCode?: Hint): Step => ({target, ko, en, hintCode});
const done = (ko: string, en: string): Step => ({target: null, ko, en, complete: true});

function menu(group: string, ko: string, en: string, child?: string) {
  const item = child && find(`[data-staff-sidebar] a[href="/${child}"]`);
  if (item) return hint(item, ko, en);
  if (!control(group)) return hint(control('menu'), '왼쪽 위 메뉴를 열어 주세요.', 'Open the menu at the top left.');
  if (child) return hint(control(group), '왼쪽에서 ‘학생관리’를 눌러 주세요.', 'Choose Student management.');
  return hint(control(group), ko, en);
}

function gameStep(sample: boolean, path: string, flags: Checkpoints) {
  if (flags.launched && path === '/games/wheel') {
    const apply = control('guide-done');
    if (apply) return hint(apply, '단어를 확인하고 ‘완료’를 눌러 주세요.', 'Check the words and press Done.');
    const start = find('[data-game-start-card] button, [data-game-ready-overlay] button');
    if (start) return hint(start, '준비됐어요. 게임을 시작해 보세요!', 'Start the game!');
    const spin = control('spin');
    if (!flags.played && spin?.dataset.spun !== 'true') {
      return disabled(spin) ? hint(null, '어떤 단어가 나올까요?', 'Which word will come up?')
        : hint(spin, '‘돌리기’를 눌러 단어를 뽑아 보세요.', 'Spin the wheel to pick a word.');
    }
    if (sample) return done('첫 돌림판을 돌렸어요! 이번에는 내 단어로 만들어 볼까요?', 'You spun the wheel! Try your own words next.');
    const save = control('save-game');
    const tools = find('[data-tools-toggle][aria-expanded="false"]');
    if (!save && !control('saves') && tools) return hint(tools, '도구를 열어 주세요.', 'Open Tools.');
    return save ? hint(save, '이름을 확인하고 저장해 주세요. 나중에 다시 불러올 수 있어요.', 'Check the name and save to use it again.')
      : hint(control('saves'), '이제 ‘저장/불러오기’를 열어 주세요.', 'Open Save / Load.');
  }
  if (path !== '/games') return menu('games', '왼쪽 메뉴에서 ‘게임’을 눌러 보세요.', 'Choose Games in the menu.');
  const wheel = control('wheel');
  const back = control('game-back');
  if (back && (wheel ? wheel.dataset.kind !== (sample ? 'sample' : 'word') : sample || !control('game-text'))) {
    return hint(back, '뒤로 가서 안내한 게임 자료를 선택해 주세요.', 'Go back and choose the suggested source.');
  }
  if (wheel) return hint(wheel, '‘돌림판’을 골라 주세요.', 'Choose the wheel.');
  const input = control('game-text');
  if (input) {
    return value(input) ? hint(control('game-next'), '단어를 한 줄씩 더 적어도 돼요. 다 적었으면 ‘다음’을 누르세요.', 'Add more words, one per line, then choose Next.')
      : hint(input, 'apple, banana, cat을 한 줄에 하나씩 적어 보세요. 저장한 단어장을 불러와도 돼요.', 'Enter apple, banana and cat on separate lines, or load a saved list.');
  }
  if (control('kind-sample')) return sample
    ? hint(control('kind-sample'), '‘샘플로 먼저 해보기’를 선택하세요.', 'Choose Try a sample first.')
    : hint(control('kind-word'), '‘단어로 만들기’를 눌러 주세요.', 'Choose the word option.');
  return hint(control('create-game'), '‘+ 게임 만들기’를 눌러 주세요.', 'Select Create a game.');
}

function wordStep() {
  const create = control('create-list');
  if (create) return value(control('list-name')) ? hint(create, '만들기 버튼을 눌러 단어장을 열어 주세요.', 'Create and open the list.')
    : hint(control('list-name'), '단어장 이름을 적어 보세요. 예를 들어 ‘과일’은 어때요?', 'Name your list, for example Fruit.');
  const word = control('word');
  if (!word && control('manual')) return hint(control('manual'), '직접 입력을 선택해 보세요.', 'Choose manual entry.');
  if (!word) return hint(control('new-list'), '‘단어장 만들기’를 눌러 주세요.', 'Create a word list.');
  if (!value(word)) return hint(word, '영어 단어를 적어 보세요. 예를 들어 apple을 넣어 볼까요?', 'Type a word such as apple.');
  if (!value(control('meaning'))) return hint(control('meaning'), '옆 칸에 뜻을 적어 주세요.', 'Enter the meaning next to the word.');
  return hint(control('add-word'), '추가하면 이 단어장에 저장돼요.', 'Add the word to save it to your list.');
}

function rosterStep(flags: Checkpoints) {
  const name = control('student-name');
  if (!name) {
    const chips = find('[data-class-chip-row] button');
    if (!chips || !flags.classSelected) return hint(control('add-class'), '반 이름을 입력해 새 반을 만들거나, 위에 있는 반을 직접 선택해 주세요.', 'Add a class or select an existing class.');
    return hint(control('add-student'), '선택한 반을 확인하고 ‘학생 추가’를 눌러 주세요.', 'Check the class and select Add student.');
  }
  if (!value(name)) return hint(name, '등록할 학생 이름을 입력해 주세요.', 'Enter the student’s name.');
  const phone = control('student-phone');
  if (phone && value(phone).replace(/\D/g,'').length < 10) return hint(phone, '학생 로그인에 쓸 번호를 넣어 주세요. 나중에 입력하려면 빈칸으로 두고 아래 등록 버튼을 누르세요.', 'Add a login phone or leave it blank and register below to add it later.');
  const consent = control('student-consent');
  if (consent?.matches(':not(:checked)')) return hint(consent, '동의 내용을 확인한 후 해당할 때만 체크해 주세요.', 'Read the consent text and check it only if applicable.');
  if (control('paid-student')) return hint(null, '유료 등록입니다. 금액을 확인하고 실제 등록할 때만 결제하세요.', 'This registration is paid. Review the amount before deciding.', 'seats');
  return hint(control('student-submit'), '등록 정보와 학생 자리를 확인하고 실제 등록할 때만 눌러 주세요.', 'Check the details and seat before registering this student.');
}

function lessonStep(flags: Checkpoints) {
  if (control('pick-game')) return hint(control('pick-game'), '수업에 쓸 게임을 하나 골라 주세요.', 'Choose a game for this activity.');
  const save = control('save-lesson');
  if (!save) {
    if (!control('quick') && control('group-mode')) return hint(control('group-mode'), '단체수업으로 전환해 주세요.', 'Switch to group lessons.');
    if (disabled(control('quick'))) return hint(find('[data-class-chip-row]'), '반을 먼저 선택하세요. 등록한 반이 없다면 학생관리에서 추가해 주세요.', 'Select a class or add one in Student management.');
    return hint(control('quick'), '‘추천 구성으로 만들기’를 눌러 보세요.', 'Choose the suggested lesson builder.');
  }
  if (!control('source-mine')) return hint(control('vocab'), '학습 주제에서 ‘단어’를 선택해 주세요.', 'Select Vocabulary.');
  if (disabled(save)) {
    const list = control('lesson-list');
    if (list) return hint(list, '수업에 쓸 단어장을 선택해 주세요.', 'Select a word list for this lesson.');
    if (control('source-mine')?.matches('[aria-pressed=true]')) return hint(control('source-topic'), '단어장이 없다면 추천 주제를 골라도 돼요.', 'Choose a suggested topic if you need words.');
    if (control('source-topic')?.matches('[aria-pressed=true]')) return hint(control('topic-choice'), '원하는 주제를 선택하세요.', 'Choose a topic.');
    if (value(control('lesson-paste'))) return hint(control('lesson-paste'), '단어를 네 개 이상 한 줄씩 넣어 주세요.', 'Enter at least four words on separate lines.');
    return hint(control('source-mine'), '반을 확인하고 ‘내 단어장’을 눌러 보세요.', 'Check the class, then choose My word lists.');
  }
  if (control('minutes') && !flags.minutes) return hint(find('[data-minutes="40"]'), '수업 시간을 고르세요. 게임도 바꿔 보려면 40분이나 50분을 눌러 주세요.', 'Choose a duration. Try 40 or 50 minutes to customize a game.');
  if (control('swap') && !flags.gamePicked) return hint(control('swap'), '‘바꾸기’를 눌러 수업에 들어갈 게임을 골라 보세요.', 'Select Change to pick a game.');
  return hint(save, '활동 순서를 확인하고 ‘저장해 두기’를 눌러 주세요.', 'Check the sequence and save the lesson.');
}

function presentationStep(flags: Checkpoints) {
  if (control('confirm-start')) return hint(control('confirm-start'), '소리와 화면을 확인한 뒤 수업을 시작하세요.', 'Check audio and display, then start.');
  const next = control('next-slide');
  if (next) {
    if (!flags.moved && !disabled(next)) return hint(next, '오른쪽 화살표를 눌러 다음 활동으로 넘어가 보세요.', 'Use the right arrow to move to the next activity.');
    return hint(control('end-lesson'), '활동을 이어가세요. 수업이 끝나면 ‘수업 마치기’를 눌러 주세요.', 'Keep teaching. Select End lesson when ready.');
  }
  if (flags.presented && flags.moved) return done('수업을 마쳤어요. 같은 단어로 복습 숙제를 만들어 볼까요?', 'Lesson finished! Try making review homework.');
  const saved = flags.lessonId && find(`[data-lesson="${CSS.escape(flags.lessonId)}"]`);
  const start = saved || control('present');
  if (start) return hint(start, '진행할 수업에서 시작 버튼을 눌러 주세요.', 'Start the lesson you want to present.');
  if (control('group-mode')?.matches('[aria-pressed=false]')) return hint(control('group-mode'), '단체수업으로 전환해 주세요.', 'Switch to group lessons.');
  return hint(control('quick'), '수업이 있는 반을 선택하거나 수업을 먼저 만들어 주세요.', 'Choose a class with a lesson or create one first.');
}

function homeworkStep(preview: boolean, flags: Checkpoints) {
  if (!preview && flags.assignmentId) {
    const which = '[data-assignment="' + CSS.escape(flags.assignmentId) + '"]';
    if (find('[data-tour="report"]' + which)) return done('방금 보낸 숙제의 결과예요. 학생이 제출하면 여기서 확인할 수 있어요.', 'Here are your results. Check back as students submit.');
    const results = find('[data-tour="results"]' + which);
    if (results) return results.matches('[aria-expanded=true]')
      ? hint(null, '결과를 불러오고 있어요. 오류가 나면 다시 열어 주세요.', 'Loading results. Reopen the report if there is an error.')
      : hint(results, '이 숙제의 ‘결과’를 눌러 보세요.', 'Open Results for the homework you sent.');
    return hint(control('hw-list'), '이미 발송했어요. 보낸 반의 목록에서 해당 숙제의 결과를 열어 주세요.', 'Already sent. Open its results in the correct class list.');
  }
  if (preview && find('.hw-preview-dialog') && !find('.material-review-selected')) return hint(find('.hw-preview-dialog header button'), '미리보기를 닫고 복습 게임을 먼저 추가하세요.', 'Close the preview and add a review game first.');
  if (find('.hw-preview-dialog')) return hint(find('.hw-preview-dialog header button'), '학생처럼 게임을 해 보고, 다 보셨으면 닫아 주세요. 학생에게 전송되지 않아요.', 'Try the student view and close it when ready. This does not send homework.');
  if (preview && flags.previewed) return done('학생 화면을 확인했어요. 이 구성으로 숙제를 보내 볼까요?', 'Preview complete! Ready to choose recipients?');
  if (find('dialog.hw-review-picker[open]')) {
    if (find('.material-review-option[aria-pressed=true]')) return hint(find('.hw-review-picker footer .hw-forward'), '원하는 게임을 골랐다면 적용을 눌러 주세요.', 'Apply your game selection.');
    const choice = find('.material-review-option:enabled');
    return choice ? hint(choice, '사용 가능한 복습 게임 중 하나를 골라 주세요.', 'Choose an available review game.')
      : hint(find('.hw-review-picker footer button'), '게임에 필요한 단어 수와 뜻을 확인하고 자료를 더 선택해 주세요.', 'Check the game requirements and add more suitable words.');
  }
  if (find('dialog.hw-deadline-dialog[open]')) return hint(null, '마감일을 고르고 확인해 주세요.', 'Select and confirm the due date.', 'schedule');
  if (control('seat-review')) return hint(null, '추가 자리나 결제가 필요할 수 있어요. 비용과 승인 내용을 확인한 후 결정하세요.', 'Extra seats or payment may be required. Review the details before deciding.', 'seats');
  if (control('seat-send')) return hint(control('seat-send'), '받을 학생 수와 자리를 확인하고 실제로 보낼 때만 눌러 주세요.', 'Check the recipient and seat counts. Only click to send for real.');
  const send = control('send');
  if (send) {
    const title = find('.hw-form-row input[maxlength="120"]');
    if (!value(title)) return hint(title, '숙제 제목을 적어 주세요.', 'Enter a homework title.');
    if (!find('[aria-labelledby="hw-recipients"] input:checked')) {
      const student = find('[aria-labelledby="hw-recipients"] input');
      return student ? hint(student, '숙제를 받을 학생을 선택해 주세요.', 'Select recipients.')
        : hint(find('.hw-form-row select'), '학생이 등록된 반을 골라 주세요.', 'Select a class with students.');
    }
    if (preview) return hint(find('.hw-studio-footer .hw-back'), '이전 단계로 돌아가서 학생 화면을 열어 보세요.', 'Go back to preview the assignment.');
    return disabled(send) ? hint(null, '숙제 일정과 마감일, 화면에 표시된 안내를 확인해 주세요.', 'Check the schedule, due date and any messages.', 'schedule')
      : hint(send, '실제로 발송돼요. 반, 학생과 마감일을 확인하고 보낼 때만 눌러 주세요.', 'This sends real homework. Verify the class, recipients and due date first.');
  }
  const next = control('recipients');
  if (next) {
    if (!preview && !disabled(next)) return hint(next, '숙제 내용을 확인하고 학생에게 보내기 단계로 이동하세요.', 'Review the activities and continue to recipients.');
    if (!find('.material-review-selected') && find('.material-review-add')) return hint(find('.material-review-add'), '‘복습 게임 추가’를 눌러 주세요.', 'Choose Add review game.');
    const button = find('.hw-assignment-preview');
    if (preview && button && !disabled(button)) return hint(button, '학생 화면 미리보기를 열어 보세요.', 'Open the student preview.');
    return hint(find('.hw-activity-quantity input:enabled'), '학습 활동을 하나 고르고, 부족한 자료가 있는지 확인하세요.', 'Select an activity and check for missing materials.');
  }
  const configure = control('configure');
  if (configure) {
    if (!disabled(configure)) return hint(configure, '자료를 확인하고 숙제 구성으로 넘어가세요.', 'Continue to homework setup.');
    if (control('hw-words')?.matches('[aria-selected=false]')) return hint(control('hw-words'), '‘단어’를 선택하세요.', 'Choose Words.');
    const source = find('.hw-source-head input:enabled');
    return source ? hint(source, '단어장 오른쪽에 체크하세요. 뜻이 있는 단어가 충분한 자료를 추천해요.', 'Check a list with several words and meanings.')
      : hint(null, '단어장이 필요해요. 튜토리얼 목록에서 단어장 만들기를 먼저 해 보세요.', 'Create a word list with the word list tutorial first.', 'need_words');
  }
  const start = control('new-homework');
  return !start || disabled(start) ? hint(null, '숙제 목록에서 반을 선택하세요. 반이 없다면 먼저 등록해 주세요.', 'Choose a class on the homework page or create a class first.', 'class')
    : hint(start, '‘새 숙제 내기’를 눌러 주세요.', 'Select New homework.');
}

export function currentStep(topic: Topic, path: string, flags: Checkpoints): Step {
  if (topic !== 'present' && control('wrap-close')) return hint(control('wrap-close'), '수업 요약을 확인하고 창을 닫아 주세요.', 'Review and close the lesson summary.');
  if (path.startsWith('/games/') && !(flags.launched && path === '/games/wheel') && topic !== 'present')
    return hint(null, '선택한 게임을 시작해 보세요.', 'Start your chosen game.');
  switch (topic) {
    case 'sample':
    case 'game': return gameStep(topic === 'sample', path, flags);
    case 'words': return path === '/wordlists' ? wordStep() : menu('wordlists', '왼쪽 메뉴에서 ‘내 자료’를 열어 주세요.', 'Choose My materials.');
    case 'roster': return path === '/attendance' ? rosterStep(flags) : menu('class', '‘학생·출석’을 눌러 주세요.', 'Choose Attendance.', 'attendance');
    case 'lesson':
    case 'present':
      if (topic === 'present' && (flags.presented || control('next-slide'))) return presentationStep(flags);
      if (path !== '/curriculum') return menu('lesson', '왼쪽에서 ‘내 수업’을 열어 주세요.', 'Choose Lessons.');
      return topic === 'lesson' ? lessonStep(flags) : presentationStep(flags);
    case 'preview':
    case 'send': return path === '/homework' ? homeworkStep(topic === 'preview', flags) : menu('class', '‘숙제’를 눌러 주세요.', 'Choose Homework.', 'homework');
  }
}
