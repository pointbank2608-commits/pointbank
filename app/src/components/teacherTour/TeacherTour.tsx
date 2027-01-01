import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLessonRunner } from '../../context/LessonRunnerContext';
import { useFeature } from '../../lib/features';
import { tourProgressKey, TOUR_EVENT, type TourEvent } from '../../lib/teacherTour';
import AccessibleDialog from '../AccessibleDialog';
import { currentStep, lessons, returnToTourTarget, topics, type Checkpoints, type Step, type Topic } from './steps';
import { trackTour, visibleHint } from './analytics';
import './teacherTour.css';

type Progress = { done: Topic[]; last?: Topic; lessonId?: string; assignmentId?: string };
function read(key: string): Progress {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    if (Array.isArray(data.done)) return {
      done: topics.filter(t => data.done.includes(t)),
      last: topics.find(t => t === data.last),
      lessonId: typeof data.lessonId === 'string' ? data.lessonId : undefined,
      assignmentId: typeof data.assignmentId === 'string' ? data.assignmentId : undefined,
    };
  } catch { /* Browsers can disable storage. */ }
  return {done: []};
}

const successes: Partial<Record<TourEvent, [Topic, string, string]>> = {
  studentAdded: ['roster', '학생을 등록했어요. 이제 이 반의 수업을 만들어 볼까요?', 'Student registered! Create a lesson for this class next.'],
  wordSaved: ['words', '단어를 저장했어요! 같은 방법으로 단어와 뜻을 더 넣으면 수업과 게임에 쓸 수 있어요.', 'Word saved! Add more words and meanings for lessons and games.'],
  gameSaved: ['game', '내 단어로 만든 게임을 저장했어요!', 'Your game is saved!'],
  lessonSaved: ['lesson', '수업을 저장했어요. 이제 직접 진행해 볼까요?', 'Lesson saved! Try presenting it now.'],
};

const mascot = <img src="/ui2/m-pencil.webp" alt="" draggable={false} />;

export default function TeacherTour({ teacherId, onClose }: {teacherId: string; onClose: () => void}) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const { hasFullAccess } = useAuth();
  const group = useFeature('group');
  const homework = useFeature('homework');
  const available = topics.filter(t => {
    if (t === 'lesson' || t === 'present') return hasFullAccess && group;
    if (t === 'preview' || t === 'send') return hasFullAccess && homework;
    return t !== 'roster' || hasFullAccess;
  });
  const key = tourProgressKey(teacherId);
  const [progress, setProgress] = useState(() => read(key));
  const [active, setActive] = useState<Topic | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const opened = useRef(false);
  const lastHint = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    trackTour('', 'menu');
  }, []);
  useEffect(() => {
    if (!active || !step || step.complete) return;
    const hint = step.hintCode ?? (step.target && visibleHint(step.target));
    if (!hint || hint === lastHint.current) return;
    lastHint.current = hint;
    trackTour(active, hint);
  }, [active, step]);
  const [host, setHost] = useState<Element>(document.body);
  const flags = useRef<Checkpoints>({});
  const { pathname } = useLocation();
  const { runner } = useLessonRunner();
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(progress)); } catch { /* Keep progress in memory. */ }
  }, [key, progress]);

  function start(topic: Topic) {
    lastHint.current = undefined;
    trackTour(topic, 'start');
    flags.current = {lessonId: progress.lessonId, assignmentId: progress.assignmentId};
    setStep(null);
    setActive(topic);
    setProgress(p => ({...p, last: topic}));
  }

  useEffect(() => {
    if (!active) return;
    const f = flags.current;
    if (active === 'present' && runner) {
      f.presented = true;
      if (runner.stepIndex > 0 || runner.steps.length === 1) f.moved = true;
    }
    let frame = 0;
    let finished = !!step?.complete;
    function finish(result: Step) {
      if (finished || !active) return;
      finished = true;
      trackTour(active, 'complete');
      setStep(result);
      setProgress(p => ({...p, last: undefined, done: p.done.includes(active) ? p.done : [...p.done, active],
        lessonId: f.lessonId, assignmentId: active === 'send' ? undefined : p.assignmentId}));
    }
    function refresh() {
      frame = 0;
      if (!active) return;
      // A teacher who opened another playable board has already reached the sample goal.
      if (pathname.startsWith('/games/') && active !== 'present' && !(f.launched && pathname === '/games/wheel')
        && document.querySelector('.game-workspace[data-play-mode="play"] [data-game-stage]:not([inert])')) {
        if (active === 'sample' && !finished) {
          // Let the progress effect persist completion before unmounting the guide.
          finish({target:null, complete:true, ko:'게임을 열었어요.', en:'Game opened.'});
        } else onClose();
        return;
      }
      const modal = document.querySelectorAll('dialog[open]:modal');
      const top = modal[modal.length - 1] ?? document.fullscreenElement ?? document.body;
      setHost(top);
      if (finished) {
        const target = top === document.body ? returnToTourTarget() : null;
        setStep(prev => prev?.complete && prev.target !== target ? {...prev, target} : prev);
        return;
      }
      if (active === 'preview' && document.querySelector('.hw-preview-dialog') && document.querySelector('.material-review-selected')) f.previewed = true;
      if (active === 'game' && f.launched && document.querySelector('[data-tour="spin"][data-spun=true]')) f.played = true;
      const s = currentStep(active, pathname, f);
      if (s.complete) {
        if (active !== 'present' || !runner) finish(s);
        return;
      }
      if (s.target && !top.contains(s.target)) {
        s.target = null;
        s.ko = '열린 창을 확인하고 닫으면 안내를 이어갈게요.';
        s.en = 'Review and close the open window to continue.';
      }
      setStep(prev => prev?.target === s.target && prev.ko === s.ko ? prev : s);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(refresh);
    }
    function click(e: MouseEvent) {
      const el = e.target;
      if (!(el instanceof Element)) return;
      const action = el.closest<HTMLElement>('[data-tour]')?.dataset.tour;
      if (action === 'tutorial') {
        setActive(null);
        trackTour('', 'menu');
        return;
      }
      if (action === 'wheel') {
        f.launched = el.closest<HTMLElement>('[data-kind]')?.dataset.kind === (active === 'sample' ? 'sample' : 'word');
        f.played = false;
      }
      if (el.closest('[data-class-chip-row] button')) f.classSelected = true;
      if (action === 'minutes') { f.minutes = true; f.gamePicked = false; }
      if (action === 'pick-game') f.gamePicked = true;
      schedule();
    }
    function saved(event: Event) {
      const {action, id} = (event as CustomEvent<{action: TourEvent; id?: string}>).detail;
      if (action === 'homeworkSent' && active === 'send' && id) {
        f.assignmentId = id;
        setProgress(p => ({...p, assignmentId: id}));
        schedule();
      }
      const match = successes[action];
      if (!match || match[0] !== active || (active === 'game' && !f.played)) return;
      if (active === 'lesson') f.lessonId = id;
      finish({target: null, complete: true, ko: match[1], en: match[2]});
    }
    // Re-evaluate the real screen after React commits, including lazy routes and native dialogs.
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {subtree:true, childList:true, attributeFilter:[
      'open','data-play-mode','disabled','aria-selected','aria-pressed','aria-expanded','data-spun','inert','hidden','checked','value',
    ]});
    document.addEventListener('click', click, true);
    document.addEventListener('input', schedule, true);
    document.addEventListener('change', schedule, true);
    document.addEventListener('fullscreenchange', schedule);
    window.addEventListener('resize', schedule);
    window.addEventListener(TOUR_EVENT, saved);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener('click', click, true);
      document.removeEventListener('input', schedule, true);
      document.removeEventListener('change', schedule, true);
      document.removeEventListener('fullscreenchange', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener(TOUR_EVENT, saved);
    };
  }, [active, pathname, runner, step?.complete, onClose]);

  const title = (t: Topic) => lessons[t][en ? 1 : 0];
  const close = en ? 'Close tutorial' : '튜토리얼 닫기';
  if (!active) return <AccessibleDialog label={en ? 'Tutorials' : '튜토리얼'} onClose={onClose} className="teacher-tour-menu">
    <header>{mascot}<div>
      <h2>{en ? 'Shall we try it together?' : '선생님, 같이 해볼까요?'}</h2>
      <p>{en ? 'Pick a task and follow the red outline. Return anytime from More → Tutorial.' : '배우고 싶은 걸 고르세요. 빨간 테두리를 따라 직접 해봐요. 더보기 → 튜토리얼에서 다시 열 수 있어요.'}</p>
    </div></header>
    <ol>{available.map(t => <li key={t}>
      <button type="button" onClick={() => start(t)}>
        <span className="tour-number">{topics.indexOf(t)+1}</span>
        <span>{title(t)}</span>
        {progress.last === t ? <small>{en ? 'Resume' : '이어서'}</small> : progress.done.includes(t) && <small>{en ? 'Done' : '완료'}</small>}
      </button>
    </li>)}</ol>
    <footer><span>{available.filter(t => progress.done.includes(t)).length} / {available.length} {en ? 'completed' : '완료'}</span>
          <button type="button" onClick={onClose}>{en ? 'Close' : '닫기'}</button></footer>
  </AccessibleDialog>;
  const next = available[available.indexOf(active)+1];
  if (!step) return null;
  return createPortal(<Coach key={active} step={step} title={title(active)} en={en}>
    <button type="button" onClick={() => setActive(null)}>{en ? 'All tutorials' : '목록'}</button>
    {step.complete && next && <button type="button" className="tour-next" onClick={() => start(next)}>{title(next)} →</button>}
    <button type="button" onClick={onClose} aria-label={close}>{step.complete ? (en ? 'Finish' : '마치기') : (en ? 'Exit' : '종료')}</button>
  </Coach>, host);
}

function Coach({step, title, en, children}: {step: Step; title: string; en: boolean; children: React.ReactNode}) {
  const ref = useRef<HTMLElement>(null);
  const [mini, setMini] = useState(false);
  useLayoutEffect(() => {
    const card = ref.current!;
    const target = step.target;
    const viewport = window.visualViewport;
    function place() {
      const w = viewport?.width ?? innerWidth, h = viewport?.height ?? innerHeight;
      const {width, height} = card.getBoundingClientRect();
      const r = target?.getBoundingClientRect();
      let x = w-width-14, y = h-height-14;
      if (r && !mini) {
        x = r.left + (r.width-width)/2;
        if (w-r.right >= width+28 || r.left >= width+28) {
          x = w-r.right >= width+28 ? r.right+16 : r.left-width-16;
          y = r.top + (r.height-height)/2;
        } else y = h-r.bottom >= height+28 || h-r.bottom > r.top ? r.bottom+16 : r.top-height-16;
      }
      card.style.left = (viewport?.offsetLeft ?? 0) + Math.max(8, Math.min(x, w-width-8)) + 'px';
      card.style.top = (viewport?.offsetTop ?? 0) + Math.max(8, Math.min(y, h-height-8)) + 'px';
    }
    target?.setAttribute('data-tour-highlight', '');
    if (target && !mini && !document.activeElement?.matches('input,textarea,select')) {
      target.scrollIntoView({block: 'nearest', inline: 'nearest', behavior:'instant'});
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(card);
    if (target) observer.observe(target);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    viewport?.addEventListener('resize', place);
    return () => {
      target?.removeAttribute('data-tour-highlight');
      observer.disconnect();
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      viewport?.removeEventListener('resize', place);
    };
  }, [step, mini]);
  return <aside ref={ref} className={'teacher-tour-coach'+(mini ? ' tour-mini' : '')} aria-label={title}>
    <button type="button" className="tour-mascot" aria-expanded={!mini} onClick={() => setMini(!mini)}
      aria-label={en ? 'Toggle instructions' : '안내 접기 또는 펼치기'}>{mascot}</button>
    {!mini && <div><strong>{step.complete ? (en ? '✓ Complete' : '✓ 완료') : title}</strong>
      <p role="status">{en ? step.en : step.ko}</p>
      {step.complete && <div className="tour-return" role="note">
        <b>{en ? 'Menu → More → Tutorial' : '메뉴 → 더보기 → 튜토리얼'}</b>
        {step.target?.dataset.tour === 'tutorial'
          ? (en ? 'Tap here to try any tutorial again.' : '다시 해 보고 싶을 때는 여기를 누르세요.')
          : step.target?.dataset.tour === 'menu'
          ? (en ? 'Open the top-left menu, then More to find Tutorial again.' : '다시 보려면 왼쪽 위 메뉴를 열고 더보기에서 튜토리얼을 누르세요.')
          : step.target
          ? (en ? 'To come back, open More on the left and select Tutorial.' : '다시 보려면 왼쪽 더보기를 열고 튜토리얼을 누르세요.')
          : (en ? 'Back on the main screen, open More and select Tutorial anytime.' : '기본 화면으로 돌아가면 더보기에서 튜토리얼을 다시 열 수 있어요.')}
      </div>}
      <div className="tour-actions">{children}</div>
    </div>}
  </aside>;
}
