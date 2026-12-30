import {arcadeLabel} from '../lib/lessonArcade';
import { practiceLabel } from '../lib/grammarPractice';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { useLearningActivity } from '../lib/learningSensors/useLearningActivity';
import { lessonViewChannel, lessonViewCreate, lessonViewEnd, lessonViewUpdate, type LessonViewSnapshot } from '../lib/lessonView';
import { PresentSyncContext, type PresentSyncApi, type SubState } from '../lib/presentSync';
import { decorThemeFor, TOPIC_TITLES } from '../lib/topicWorksheets';
import { ONBOARDING_PRESENTED_KEY } from '../components/OnboardingChecklist';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGameEmbed } from './GameEmbedContext';
import { GAME_CATALOG } from '../lib/gameCatalog';
import { PHONICS_GAMES } from '../lib/phonicsGames';
import { lessonSlideWords, ownLessonSlideWords, wordListToCards } from '../lib/gameFromWords';
import { effectiveSlides } from '../lib/lessonSlides';
import { lessonGameRequirement, lessonGameSources, resolveLessonGame } from '../lib/lessonGameContent';
import { MATERIALS_CATALOG } from '../lib/materialsCatalog';
import { resolveFocus } from '../components/grammar/focus/resolve';
import { GRAMMAR_WORD_SHEET } from '../lib/grammarCoreWords';
import type { CurriculumLesson, GameType, SlideHelper, WordList } from '../lib/types';

export interface RunnerStep {
  kind: 'wordExplorer' | 'arcade' | 'stem' | 'image' | 'pdf' | 'phonicsGame' | 'canvas' | 'study' | 'grammar' | 'reading' | 'shadow' | 'qna' | 'drill' | 'rainbow' | 'wordshow' | 'attendance' | 'video' | 'web' | 'game' | 'material' | 'print';
  path: string;
  label: string;
  activityTitle?: string;
  sourceClipId?: string;
  sourceVideoUrl?: string | null;
  icon: string;
  /** 이동할 때 같이 넘길 router state — 워크시트 탭 미리 지정 등(materialsHandoff.ts 의
   * MaterialsHandoffState 모양). */
  navState?: Record<string, unknown>;
  /** 이 단계를 만든 슬라이드 — "이 슬라이드부터 발표", 수업을 마친 뒤 편집 화면의 같은 슬라이드로 돌아가기에 쓴다. */
  slideId?: string;
  /** 이 슬라이드의 보조 블록(제목·타이머·점수판) — 발표 중 SlideHelpersLayer 가 그린다 */
  helpers?: SlideHelper[];
}

export interface StartOptions {
  /** 이 슬라이드부터 시작(없으면 처음부터) */
  startSlideId?: string;
  /** 편집 화면에서 발표를 시작함 — "수업 마치기"를 누르면 편집 화면(마지막으로 본 슬라이드)으로 돌아간다. */
  returnToEdit?: boolean;
}

interface RunnerState {
  lessonId: string;
  lessonName: string;
  /** 이 수업을 하는 반 — 발표 중 포인트 주기, 게임 페이지 반 맞추기에 쓴다. */
  classId: string | null;
  steps: RunnerStep[];
  stepIndex: number;
  returnToEdit?: boolean;
  /** 수업을 시작한 시각(ms) — 마무리 화면의 수업 분 */
  startedAt: number;
  /** 수업 낱말(마무리 화면 알림장 문구용) */
  words: string[];
  /** 학생 따라보기에 올릴 수업 묶음(슬라이드 + 수업 단어) — 시작할 때 만들어 둔다 */
  viewSnapshot?: LessonViewSnapshot;
  /** 켜 둔 학생 따라보기(온라인 수업) */
  view?: { id: string; code: string };
}

interface RunnerValue {
  recordExplorerAction: (action:'audio'|'hint'|'revealed'|'shown'|'submitted', index:number)=>void;
  recordSlideAudio: () => void;
  recordGrammarCue: (action: 'shown' | 'submitted' | 'hint' | 'revealed', stageIndex: number) => void;
  replaceGame: (type: GameType, templateId: string, state: Record<string, unknown>) => void;
  runner: RunnerState | null;
  preparingCollectionGame: boolean;
  /** 수업 준비 화면의 "▶ 내 수업하기" 버튼이 호출한다 — PPT의 "슬라이드 쇼 시작"과 같다.
   * wordList 는 lesson.word_list_id 로 미리 찾아둔 실제 단어장(호출부가 이미 목록을 들고 있어
   * 여기서 새로 fetch 하지 않음 — fetch를 넣으면 비동기가 껴서 풀스크린 진입에 필요한 "클릭
   * 이벤트 핸들러 안에서 동기 호출"조건이 깨질 수 있다). */
  start: (lesson: CurriculumLesson, wordList: WordList | null, classId: string | null, opts?: StartOptions) => void;
  next: () => void;
  prev: () => void;
  goTo: (index: number) => void;
  exit: () => void;
  /** 브라우저 Fullscreen API 상태 — LessonRunnerBar(버튼)와 AppLayout(사이드바·상단바를 진짜
   * 전체화면일 때만 감추는 용도) 둘 다 같은 값을 봐야 해서 여기 한 곳에서만 구독한다
   * (2026-09-25, 이전엔 LessonRunnerBar 안에 로컬 state로 따로 있었음). */
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  /** 발표 화면 확대·축소(두 손가락 핀치·Ctrl+휠·진행바 버튼). 슬라이드를 넘기면 100%로 돌아간다.
   * PresentZoomArea 가 화면에 적용하고, LessonRunnerBar 가 버튼으로 조절한다. */
  zoom: PresentZoom;
  setZoom: (next: PresentZoom | ((prev: PresentZoom) => PresentZoom)) => void;
  /** 학생 따라보기 링크 켜기/끄기(온라인·줌 수업) */
  startView: () => Promise<void>;
  stopView: () => Promise<void>;
}

export interface PresentZoom {
  scale: number;
  x: number;
  y: number;
}

export const PRESENT_ZOOM_IDENTITY: PresentZoom = { scale: 1, x: 0, y: 0 };
export const PRESENT_ZOOM_MIN = 0.5;
export const PRESENT_ZOOM_MAX = 4;

const STORAGE_KEY = 'classbank.lessonRunner';

/** 발표 중 PPT처럼 Space·Enter·방향키·클릭으로 넘기는 슬라이드 — 게임·영상·워크시트·웹페이지는 그 키·클릭이
 * 그 화면의 조작이라 빼고, 클리커(PageDown/PageUp)로만 넘긴다. */
export const PPT_KEY_KINDS: RunnerStep['kind'][] = ['image', 'canvas', 'grammar', 'reading', 'shadow', 'qna', 'drill', 'rainbow', 'study', 'wordshow', 'attendance'];

const LessonRunnerContext = createContext<RunnerValue | null>(null);

export function LessonRunnerProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const preparingCollectionGame = location.pathname.startsWith('/games/')
    && (location.state as { prepareInToolbar?: boolean } | null)?.prepareInToolbar === true;
  const [runner, setRunner] = useState<RunnerState | null>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as RunnerState) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (runner) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(runner));
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // 저장 실패해도(프라이빗 모드 등) 진행에는 지장 없다 — 새로고침 복원만 안 될 뿐.
    }
  }, [runner]);

  // Teacher-side presentation flow only; never a per-student learning result.
  const recordActivity = useLearningActivity(runner ? { source: 'group', credential: '', resource: runner.lessonId } : undefined, runner?.stepIndex ?? null);

  const [zoom, setZoom] = useState<PresentZoom>(PRESENT_ZOOM_IDENTITY);
  // 다음/이전 슬라이드로 가거나 수업을 새로 시작·마치면 확대는 풀고 100%로.
  useEffect(() => {
    setZoom(PRESENT_ZOOM_IDENTITY);
  }, [runner?.lessonId, runner?.stepIndex]);

  const [isFullscreen, setIsFullscreen] = useState(() => document.fullscreenElement != null);

  useEffect(() => {
    function onChange() {
      setIsFullscreen(document.fullscreenElement != null);
    }
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if(document.documentElement.dataset.lessonExpanded==='true'){delete document.documentElement.dataset.lessonExpanded;setIsFullscreen(false);window.dispatchEvent(new Event('classbank:lesson-expanded'));return;}
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else {const fallback=()=>{document.documentElement.dataset.lessonExpanded='true';setIsFullscreen(true);window.dispatchEvent(new Event('classbank:lesson-expanded'));};if(document.documentElement.requestFullscreen)void document.documentElement.requestFullscreen().catch(fallback);else fallback();}
    // 권한 없음 등으로 실패해도(catch로 삼킴) 진행바 자체는 계속 동작해야 한다.
  }, []);

  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&document.documentElement.dataset.lessonExpanded==='true'){delete document.documentElement.dataset.lessonExpanded;setIsFullscreen(false);window.dispatchEvent(new Event('classbank:lesson-expanded'));}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
  useEffect(()=>{if(!runner){delete document.documentElement.dataset.lessonExpanded;setIsFullscreen(!!document.fullscreenElement);}},[runner?.lessonId]);

  const start = useCallback(
    (lesson: CurriculumLesson, wordList: WordList | null, classId: string | null, opts?: StartOptions) => {
      const sourceSlides=effectiveSlides(lesson);
      const isStem=sourceSlides.some(s=>s.kind==='stem'||(s.kind==='game'||s.kind==='video')&&s.stemMeta);
      const listWords=wordListToCards(wordList);
      const gameSources = lessonGameSources(sourceSlides, wordList, listWords.length ? listWords : lessonSlideWords(sourceSlides));
      const materialsWords=listWords.length||!isStem?listWords:lessonSlideWords(sourceSlides);
      const steps: RunnerStep[] = [];
      let currentSlideId: string | undefined;
      let activityTitle: string | undefined, sourceClipId: string | undefined, sourceVideoUrl: string | null | undefined;
      let currentHelpers: SlideHelper[] | undefined;
      const push = (step: RunnerStep) => steps.push({ ...step, slideId: currentSlideId, helpers: currentHelpers, activityTitle, sourceClipId, sourceVideoUrl });
      for (const slide of effectiveSlides(lesson)) {
        currentSlideId = slide.id;
        activityTitle = 'title' in slide && typeof slide.title === 'string' ? slide.title : undefined;
        sourceClipId = 'clipId' in slide ? slide.clipId : undefined;
        sourceVideoUrl = 'videoUrl' in slide ? slide.videoUrl : undefined;
        currentHelpers = slide.helpers && slide.helpers.length > 0 ? slide.helpers : undefined;
        if(slide.kind==='wordExplorer'){
          push({kind:'wordExplorer',path:`/curriculum/${lesson.id}/slide/${slide.id}`,label:t('dictionaryScene.explorer')+' · '+slide.explorer.category,icon:'travel_explore'});
        } else if(slide.kind==='stem'){
          push({kind:'stem',path:`/curriculum/${lesson.id}/slide/${slide.id}`,label:slide.frame.title,icon:'science'});
        } else if (slide.kind === 'pdf' || slide.kind === 'phonicsGame') {
          const game = slide.kind === 'phonicsGame' ? PHONICS_GAMES.find(g => g.id === slide.gameId) : undefined;
          push({ kind: slide.kind, path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: slide.kind === 'pdf' ? slide.title : game?.[t('lessonUx.language') === 'en' ? 'en' : 'ko'] ?? t('gameBrowse.phonics'),
            icon: slide.kind === 'pdf' ? 'picture_as_pdf' : 'hearing',
            navState: slide.kind === 'phonicsGame' ? { materialsWords: gameSources.cards } : undefined });
        } else if (slide.kind === 'image') {
          push({
            kind: 'image',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: t('curriculum.slides.kindImage'),
            icon: 'image',
          });
        } else if (slide.kind === 'canvas') {
          const firstText = slide.elements.find((el) => el.type === 'text' && el.text.trim());
          push({
            kind: 'canvas',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: firstText && firstText.type === 'text' ? firstText.text.trim().split(/\r?\n/)[0] : t('curriculum.slides.kindCanvas'),
            icon: 'dashboard_customize',
          });
        } else if (slide.kind === 'shadow') {
          push({
            kind: 'shadow',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: slide.title?.trim() || t('curriculum.shadow.defaultTitle'),
            icon: 'record_voice_over',
          });
        } else if (slide.kind === 'rainbow') {
          push({
            kind: 'rainbow',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: t(slide.mode === 'structure' ? 'rainbow.mode_structure' : 'rainbow.mode_speak'),
            icon: 'palette',
          });
        } else if (slide.kind === 'drill') {
          push({
            kind: 'drill',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: slide.title?.trim() || t('drill.title'),
            icon: 'swap_horiz',
          });
        } else if (slide.kind === 'qna') {
          push({
            kind: 'qna',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: slide.title?.trim() || t('qna.title'),
            icon: 'forum',
          });
        } else if (slide.kind === 'reading') {
          push({
            kind: 'reading',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: slide.title?.trim() || t('curriculum.reading.defaultTitle'),
            icon: slide.mode === 'cloze' ? 'hearing' : 'lyrics',
          });
        } else if (slide.kind === 'arcade') {
          push({kind:'arcade', path:`/curriculum/${lesson.id}/slide/${slide.id}`, label:arcadeLabel(slide.arcade), icon:'sports_esports'});
        } else if (slide.kind === 'grammar') {
          const point = resolveFocus(slide);
          push({
            kind: 'grammar',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: slide.practice ? practiceLabel(slide.practice) : point?.title ?? t('curriculum.slides.kindGrammar'),
            icon: 'rule',
            navState: slide.useWordList ? { materialsWords: slide.words ?? materialsWords } : undefined,
          });
        } else if (slide.kind === 'study') {
          // 카드는 수업 단어장으로 — 슬라이드 화면이 navigation state 의 materialsWords 를 읽는다.
          push({
            kind: 'study',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: t('curriculum.slides.kindStudy'),
            icon: 'style',
            navState: { materialsWords: ownLessonSlideWords(slide) ?? materialsWords },
          });
        } else if (slide.kind === 'wordshow') {
          push({
            kind: 'wordshow',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: t('curriculum.slides.kindWordShow'),
            icon: 'menu_book',
            navState: { materialsWords: ownLessonSlideWords(slide) ?? materialsWords },
          });
        } else if (slide.kind === 'attendance') {
          push({
            kind: 'attendance',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: t('curriculum.slides.kindAttendance'),
            icon: 'how_to_reg',
          });
        } else if (slide.kind === 'video') {
          push({
            kind: 'video',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: t('curriculum.play.stepVideo'),
            icon: 'smart_display',
          });
        } else if (slide.kind === 'web') {
          push({
            kind: 'web',
            path: `/curriculum/${lesson.id}/slide/${slide.id}`,
            label: slide.title?.trim() || t('curriculum.slides.kindWeb'),
            icon: slide.mode === 'window' ? 'menu_book' : 'language',
          });
        } else if (slide.kind === 'game') {
          const entry = GAME_CATALOG.find((g) => g.type === slide.gameType);
          if (!entry) continue;
          // 편집 화면에서 미리 만들어 둔 게임 콘텐츠(game_templates)를 그대로 연다 —
          // useGameTemplates 가 openTemplateId/openClassId 를 읽어 그 템플릿을 고른다.
          const navState: Record<string, unknown> = {};
          navState.materialsWords = materialsWords;
          if (slide.templateId) navState.openTemplateId = slide.templateId;
          const match = resolveLessonGame(slide, sourceSlides, gameSources);
          const followsGrammar = match.kind === 'grammar' && match.hasGrammarSlide;
          if (!slide.templateId || followsGrammar) {
            navState.lessonGameContent = match.content;
            if (!match.content) {
              const reason = lessonGameRequirement(slide.gameType, match);
              navState.lessonGameIssue = t(reason.key, { count: reason.count });
            }
          }
          if (classId) navState.openClassId = classId;
          push({
            kind: 'game',
            path: entry.path,
            label: t(entry.nameKey),
            icon: entry.icon,
            navState: Object.keys(navState).length > 0 ? navState : undefined,
          });
        } else {
          // 예전 "주제별 워크시트 라이브러리" 슬라이드는 고르는 화면이라 발표에 안 맞다 — 워크시트로 연다
          // (주제 단어는 이제 워크시트 슬라이드의 "단어: 주제에서 고르기"로 정한다, 2026-09-27).
          if (slide.grammarWords && slide.materialId === GRAMMAR_WORD_SHEET) {
            push({ kind: 'material', path: `/curriculum/${lesson.id}/slide/${slide.id}`, label: t('grammarLesson.coreSheet'), icon: 'print' });
            continue;
          }
          const materialId = slide.materialId === 'library' ? 'worksheet' : slide.materialId;
          const entry = MATERIALS_CATALOG.find((m) => m.id === materialId);
          if (!entry) continue;
          const navState: Record<string, unknown> = {};
          if (slide.worksheetTab) navState.materialsTab = slide.worksheetTab;
          if (slide.worksheetOptions) navState.materialsWorksheetOptions = slide.worksheetOptions;
          // 슬라이드만의 단어(주제·파닉스 단계에서 고른 것)가 있으면 수업 단어장 대신
          const slideWords = slide.words && slide.words.length > 0 ? slide.words : materialsWords;
          if (slideWords.length > 0) navState.materialsWords = slideWords;
          if (slide.topic) {
            navState.materialsColoringTitle = TOPIC_TITLES[slide.topic] ?? slide.topic;
            navState.materialsDecorTheme = decorThemeFor(slide.topic);
          }
          if (Array.isArray(slide.phonicsUnitIds)) navState.phonicsUnitIds = slide.phonicsUnitIds;
          if (slide.phonicsStage1) navState.phonicsStage1 = slide.phonicsStage1;
          else if ((slide.materialId === 'cvcworkbook' || slide.materialId === 'longvowelworkbook') && Array.isArray(slide.cvcUnits)) navState.cvcUnits = slide.cvcUnits;
          if (slide.materialId === 'phonics') {
            if (slide.phonicsTab) navState.materialsTab = slide.phonicsTab;
            if (slide.phonicsOptions) navState.phonicsOptions = slide.phonicsOptions;
          }
          push({
            kind: 'material',
            path: materialId==='phonicsstage1'&&slide.phonicsStage1?'/phonics/stage-1':entry.path,
            label: t(entry.nameKey),
            icon: entry.icon,
            navState: Object.keys(navState).length > 0 ? navState : undefined,
          });
        }
      }
      if(!isStem)steps.push({
        kind: 'print',
        path: '/materials/worksheet',
        label: t('curriculum.play.stepPrint'),
        icon: 'print',
        navState: materialsWords.length > 0 ? { materialsWords } : undefined,
      });

      if (steps.length === 0) return;
      const found = opts?.startSlideId ? steps.findIndex((s) => s.slideId === opts.startSlideId) : -1;
      const startIndex = found >= 0 ? found : 0;
      setRunner({
        lessonId: lesson.id,
        lessonName: lesson.name,
        classId,
        steps,
        stepIndex: startIndex,
        returnToEdit: !!opts?.returnToEdit,
        startedAt: Date.now(),
        words: (wordList?.items ?? materialsWords).map((i) => i.word),
        viewSnapshot: { slides: effectiveSlides(lesson), words: materialsWords },
      });
      try {
        localStorage.setItem(ONBOARDING_PRESENTED_KEY, '1');
      } catch {
        /* 체크리스트 표시만 못 한다 */
      }
      const first = steps[startIndex];
      navigate(first.path, first.navState ? { state: first.navState } : undefined);
    },
    [t, navigate],
  );

  const goTo = useCallback(
    (index: number) => {
      if (!runner) return;
      const clamped = Math.max(0, Math.min(runner.steps.length - 1, index));
      setRunner({ ...runner, stepIndex: clamped });
      const step = runner.steps[clamped];
      navigate(step.path, step.navState ? { state: step.navState } : undefined);
    },
    [runner, navigate],
  );

  const next = useCallback(() => {
    if (!runner) return;
    goTo(runner.stepIndex + 1);
  }, [runner, goTo]);

  const replaceGame = useCallback((type: GameType, templateId: string, state: Record<string, unknown>) => {
    if (!runner || runner.steps[runner.stepIndex]?.kind !== 'game') throw new Error('not_game');
    if (runner.view) throw new Error('stop_shared_view_first');
    const game = GAME_CATALOG.find((entry) => entry.type === type);
    if (!game) throw new Error('unknown_game');
    const steps = runner.steps.map((step, index) => index === runner.stepIndex ? { ...step, path: game.path, label: t(game.nameKey), navState: { ...state, openTemplateId: templateId } } : step);
    const slideId = runner.steps[runner.stepIndex].slideId;
    const viewSnapshot = runner.viewSnapshot ? { ...runner.viewSnapshot, slides: runner.viewSnapshot.slides.map((slide) => slide.id === slideId && slide.kind === 'game' ? { ...slide, gameType:type, templateId } : slide) } : undefined;
    setRunner({ ...runner, steps, viewSnapshot });
    navigate(game.path, { state });
  }, [runner, navigate, t]);

  const prev = useCallback(() => {
    if (!runner) return;
    goTo(runner.stepIndex - 1);
  }, [runner, goTo]);

  const exit = useCallback(() => {
    if (runner?.view) void lessonViewEnd(runner.view.id);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    // 편집 화면에서 시작한 발표면, 마지막으로 보던 슬라이드가 선택된 편집 화면으로 돌아간다.
    const back = runner?.returnToEdit
      ? { reopenLessonId: runner.lessonId, reopenSlideId: runner.steps[runner.stepIndex]?.slideId }
      : undefined;
    // 편집 화면으로 돌아가는 게 아니면 "마무리" 화면을 띄운다.
    const wrapUp =
      runner && !runner.returnToEdit
        ? { lessonName: runner.lessonName, classId: runner.classId, minutes: Math.max(1, Math.round((Date.now() - runner.startedAt) / 60000)), words: runner.words }
        : undefined;
    setRunner(null);
    navigate('/curriculum', back ? { state: back } : wrapUp ? { state: { wrapUp } } : undefined);
  }, [navigate, runner]);

  // 발표 리모컨(클리커)·키보드: PageDown/PageUp 으로 다음/이전 슬라이드. 슬라이드 안에서 단계가 있는
  // 화면(문법 예문 하나씩 보기, 카드로 외우기)은 capture 단계에서 먼저 받아 처리하고 전파를 막는다 —
  // 그 화면의 단계를 다 넘기면 여기까지 와서 다음 슬라이드로 넘어간다(PPT 애니메이션처럼).
  useEffect(() => {
    if (!runner) return;
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      // PPT처럼: 게임·영상·워크시트가 아닌 "보여주는" 슬라이드에서는 Space·Enter·→·↓·N 으로 다음,
      // ←·↑·Backspace·P 로 이전. 슬라이드 안 단계(문법 예문·가사 줄·카드)가 먼저 받도록 PageDown/PageUp
      // 으로 바꿔 다시 보낸다 — 그 화면이 다 넘기면 PageDown 이 여기로 돌아와 다음 슬라이드가 된다.
      const kind = runner?.steps[runner.stepIndex]?.kind;
      if (kind && PPT_KEY_KINDS.includes(kind) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const forward = [' ', 'Enter', 'ArrowRight', 'ArrowDown', 'n', 'N'].includes(e.key);
        const back = ['ArrowLeft', 'ArrowUp', 'Backspace', 'p', 'P'].includes(e.key);
        if (forward || back) {
          e.preventDefault();
          (el ?? document.body).dispatchEvent(
            new KeyboardEvent('keydown', { key: forward ? 'PageDown' : 'PageUp', bubbles: true, cancelable: true }),
          );
          return;
        }
      }
      if (e.defaultPrevented) return;
      if (e.key === 'PageDown') {
        e.preventDefault();
        next();
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        prev();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [runner, next, prev]);

  /* ---------- 학생 따라보기(2026-09-27) ---------- */
  const view = runner?.view ?? null;
  const currentSlideId = runner ? runner.steps[runner.stepIndex]?.slideId ?? null : null;
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  // 보드가 알린 마지막 단계(어느 슬라이드 것인지 같이) — 슬라이드가 바뀐 알림보다 새 보드의 첫 알림이 먼저 올 수 있어서
  const subRef = useRef<{ slideId: string | null; sub: SubState } | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);

  const startView = useCallback(async () => {
    if (!runner || runner.view) return;
    const row = await lessonViewCreate(runner.lessonName, runner.viewSnapshot ?? { slides: [], words: [] }, currentSlideId);
    setRunner((r) => (r ? { ...r, view: row } : r));
  }, [runner, currentSlideId]);

  const stopView = useCallback(async () => {
    if (!runner?.view) return;
    const id = runner.view.id;
    void channelRef.current?.send({ type: 'broadcast', event: 'state', payload: { ended: true } });
    setRunner((r) => (r ? { ...r, view: undefined } : r));
    await lessonViewEnd(id);
  }, [runner]);

  // 방송 채널(켜져 있는 동안)
  useEffect(() => {
    if (!view) return;
    const ch = supabase.channel(lessonViewChannel(view.code));
    ch.subscribe();
    channelRef.current = ch;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(ch);
    };
  }, [view?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const pushState = useCallback(
    (slideId: string | null, sub: SubState, saveNow: boolean) => {
      if (!view) return;
      void channelRef.current?.send({ type: 'broadcast', event: 'state', payload: { slide_id: slideId, sub } });
      window.clearTimeout(saveTimer.current);
      const save = () => void lessonViewUpdate(view.id, slideId, sub);
      if (saveNow) save();
      else saveTimer.current = window.setTimeout(save, 500);
    },
    [view],
  );

  // 슬라이드를 넘기면 바로 알린다(단계는 새 슬라이드의 보드가 다시 알린다)
  useEffect(() => {
    if (!view) return;
    const sub = subRef.current?.slideId === currentSlideId ? subRef.current.sub : null;
    pushState(currentSlideId, sub, true);
  }, [view, currentSlideId, runner?.stepIndex, pushState]);

  const teacherSync = useMemo<PresentSyncApi | null>(
    () =>
      view
        ? {
            role: 'teacher',
            remote: null,
            report: (sub) => {
              subRef.current = { slideId: currentSlideId, sub };
              pushState(currentSlideId, sub, false);
            },
          }
        : null,
    [view, currentSlideId, pushState],
  );

  return (
    <LessonRunnerContext.Provider
      value={{ runner, preparingCollectionGame, start, next, prev, goTo, replaceGame, exit, isFullscreen, toggleFullscreen, zoom, setZoom, startView, stopView, recordSlideAudio: () => recordActivity('audio'), recordExplorerAction: recordActivity, recordGrammarCue: recordActivity }}
    >
      <PresentSyncContext.Provider value={teacherSync}>
      {children}
      </PresentSyncContext.Provider>
    </LessonRunnerContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLessonRunner(): RunnerValue {
  const ctx = useContext(LessonRunnerContext);
  if (!ctx) throw new Error('useLessonRunner 는 LessonRunnerProvider 안에서만 사용할 수 있습니다.');
  return ctx;
}

/** Editable lesson slots and games opened from a collection have their own preparation even during an active lesson. */
// eslint-disable-next-line react-refresh/only-export-components
export function usePresenting(): boolean {
  const ctx = useContext(LessonRunnerContext);
  const editingSlide = useGameEmbed()?.slideId;
  return ctx?.runner != null && !ctx.preparingCollectionGame && !editingSlide;
}

/** Shared video controls can use the existing lesson fullscreen without requiring a lesson provider. */
// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalLessonRunner() { return useContext(LessonRunnerContext); }
