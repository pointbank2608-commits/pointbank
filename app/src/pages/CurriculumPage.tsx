import '../styles/lesson-activity-picker.css';
import BackButton from '../components/BackButton';
import { useFeature } from '../lib/features';
import { practiceSuggestion, type PreparedLesson } from '../lib/preparedLesson';
import SaveWordStyle from '../components/SaveWordStyle';
import { personalStyleKey } from '../lib/lessonStyles';
import QuickLessonWizard from '../components/QuickLessonWizard';
import StartCheck, { startCheckSkipped } from '../components/StartCheck';
import LessonWrapUp, { type WrapUpInfo } from '../components/LessonWrapUp';
import { useCallback,useEffect, useRef, useState } from 'react';
import { fetchVideoClips, type VideoClip } from '../lib/videoClips';
import {animationEpisodeLibrary} from '../lib/animationEpisodes';
import {episodeGroupLesson,type EpisodeGroupSelection} from '../lib/animationEpisodeGroup';
import { setToCards } from '../lib/curriculumWords';
import LessonRecipePicker from '../components/LessonRecipePicker';
import LessonLibraryModal from '../components/LessonLibraryModal';
import { SaveStyleModal, StartFromStyleModal } from '../components/LessonStyleModals';
import { makeGrammarGameTemplates } from '../lib/grammarLesson';
import SoloLessonsPanel from '../components/solo/SoloLessonsPanel';
import { makeUnscrambleTemplate } from '../lib/lessonRecipes';
import ShareLessonModal from '../components/ShareLessonModal';
import LessonWordListModal from '../components/LessonWordListModal';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ClassChipRow from '../components/ClassChipRow';
import LessonSlideSorter from '../components/LessonSlideSorter';
import { useAuth } from '../context/AuthContext';
import { useAcademyAi } from '../lib/useAcademyAi';
import { useLessonRunner } from '../context/LessonRunnerContext';
import { useToast } from '../context/ToastContext';
import {
  createCurriculumLesson,
  createGameTemplate,
  createWordList,
  deleteCurriculumLesson,
  fetchAllCurriculumLessons,
  fetchAllWordLists,
  fetchCurriculumLessons,
  fetchDeletedLessons,
  fetchWordLists,
  generateWordListFromVideo,
  restoreDeletedLesson,
  updateCurriculumLesson,
  type ContentRevision,
} from '../lib/api';
import LessonHistoryModal from '../components/LessonHistoryModal';
import MoreMenu from '../components/MoreMenu';
import { useClasses } from '../lib/useClasses';
import { buildGameContent, lessonGameTemplateName, lessonSlideWords, wordListToCards } from '../lib/gameFromWords';
import { lessonGameSources, resolveLessonGame } from '../lib/lessonGameContent';
import { enrichCards, loadWordBank } from '../lib/wordBankCache';
import { lessonCover } from '../lib/lessonCover';
import { effectiveSlides } from '../lib/lessonSlides';
import {LESSON_CHANGED} from '../lib/lessonChanges';
import { extractYoutubeId } from '../lib/youtube';
import { copyLessonToClass } from '../lib/copyLesson';
import type { CurriculumLesson, FullCardItem, LessonSlide, WordList } from '../lib/types';

function uid(): string {
  return crypto.randomUUID();
}

/** 수업 만들기 화면의 "유튜브 영상으로 단어 자동 추출" 칸 — 2026-09-27 사용자 결정으로 숨김(레시피·단어장 고르기와
 * 같은 자리에선 필요 없음). 코드는 남겨 두고, 필요하면 나중에 유튜브 슬라이드 쪽에 넣는다. */
const SHOW_VIDEO_WORD_EXTRACT = false;

type LessonSortKey = 'updated' | 'created' | 'name';
type LessonSort = { key: LessonSortKey; dir: 'asc' | 'desc' };
const LESSON_SORT_KEYS: LessonSortKey[] = ['updated', 'created', 'name'];
const LESSON_SORT_KEY = 'classbank.lessonSort2';
/** 처음 누를 때 방향: 날짜는 최근 것 먼저, 이름은 가나다 */
const firstDir = (k: LessonSortKey): 'asc' | 'desc' => (k === 'name' ? 'asc' : 'desc');

export default function CurriculumPage() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const { start } = useLessonRunner();
  const { academy, profile } = useAuth();
  const aiEnabled = useAcademyAi();
  const { notify, run } = useToast();
  const { classes, selectedId: staffClassId, select: selectClass, reorder: reorderClasses } = useClasses(academy?.id);
  const soloOpen = useFeature('solo');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [styleStartOpen, setStyleStartOpen] = useState(false);
  const [styleSaveLesson, setStyleSaveLesson] = useState<CurriculumLesson | null>(null);
  const homeworkOpen = useFeature('homework');
  // 단체수업(선생님이 진행) / 개별수업(학생이 혼자) — 목록과 만들기가 따로
  const [mode, setModeRaw] = useState<'group' | 'solo'>(() => {
    const requestedMode=new URLSearchParams(location.search).get('mode');
    if(requestedMode==='solo'||requestedMode==='group')return requestedMode;
    try {
      return localStorage.getItem('classbank.lessonMode') === 'solo' ? 'solo' : 'group';
    } catch {
      return 'group';
    }
  });
  const setMode = setModeRaw;
  const changeMode = (m: 'group' | 'solo') => {
    setMode(m);
    try {
      localStorage.setItem('classbank.lessonMode', m);
    } catch {
      /* 저장이 막힌 브라우저 */
    }
  };

  const [loadedLists, setWordLists] = useState<WordList[]>([]);
  const [prepared, setPrepared] = useState<PreparedLesson | null>(null);
  const [assembling, setAssembling] = useState(false);
  const [prepareFailed, setPrepareFailed] = useState(false);
  const ko = i18n.language.startsWith('ko');
  const wordLists = prepared?.list && !loadedLists.some(l => l.id === prepared.list?.id)
    ? [prepared.list, ...loadedLists] : loadedLists;
  const [lessons, setLessons] = useState<CurriculumLesson[]>([]);
  const [showAllClasses, setShowAllClasses] = useState(false);
  const groupView = mode === 'group' || !soloOpen;
  const allClasses = groupView && showAllClasses;
  // 수업 목록 정렬·찾기(2026-10-05) — 정렬은 이 기기에 기억
  const [lessonSort, setLessonSort] = useState<LessonSort>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(LESSON_SORT_KEY) ?? 'null') as LessonSort | null;
      if (v && LESSON_SORT_KEYS.includes(v.key) && (v.dir === 'asc' || v.dir === 'desc')) return v;
    } catch {
      /* 처음 값으로 */
    }
    return { key: 'updated', dir: 'desc' };
  });
  const [lessonQuery, setLessonQuery] = useState('');
  const [deletedLessons, setDeletedLessons] = useState<ContentRevision[]>([]);
  const [historyLesson, setHistoryLesson] = useState<CurriculumLesson | null>(null);
  const [loading, setLoading] = useState(true);

  const reloadVersion=useRef(0);
  const loadedScope=useRef('');
  const invalidateReload=useCallback(()=>{++reloadVersion.current;},[]);
  const reload=useCallback(async () => {
    const version=++reloadVersion.current;
    if (!academy?.id) {
      setWordLists([]);
      setLessons([]);
      setDeletedLessons([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const scope=`${academy.id}:${allClasses ? 'all' : staffClassId ?? ''}`;
    if(loadedScope.current!==scope){setWordLists([]);setLessons([]);setDeletedLessons([]);}
    try {
      const [wl, ls] = await Promise.all([
        allClasses ? fetchAllWordLists(academy.id, 'all') : fetchWordLists(academy.id, staffClassId || '', 'all'),
        allClasses ? fetchAllCurriculumLessons(academy.id) : fetchCurriculumLessons(academy.id, staffClassId || ''),
      ]);
      if(version!==reloadVersion.current)return;
      loadedScope.current=scope;
      setWordLists(wl);
      setLessons(ls);
      try {
        const deleted=await fetchDeletedLessons(academy.id, allClasses ? null : staffClassId || '');
        if(version===reloadVersion.current)setDeletedLessons(deleted);
      } catch {
        if(version===reloadVersion.current)setDeletedLessons([]);
      }
    } catch (err) {
      if(version===reloadVersion.current)notify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      if(version===reloadVersion.current)setLoading(false);
    }
  },[academy?.id,staffClassId,allClasses,notify]);

  useEffect(() => {
    void reload();
    return invalidateReload;
  }, [reload,invalidateReload]);

  useEffect(()=>{const changed=(event:Event)=>{if((event as CustomEvent).detail?.academyId===academy?.id)void reload();};window.addEventListener(LESSON_CHANGED,changed);return()=>window.removeEventListener(LESSON_CHANGED,changed);},[academy?.id,reload]);
  const [showForm, setShowForm] = useState(false);
  /** null 이면 새로 만드는 중, 값이 있으면 그 레슨을 수정하는 중(2026-09-24 수정 기능 추가). */
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [wordListId, setWordListId] = useState('');
  const [sentenceListId, setSentenceListId] = useState('');
  // 수업 화면 안에서 단어장 만들기·고치기(LessonWordListModal). listId 가 있으면 그 단어장 편집.
  const [wordListModal, setWordListModal] = useState<{ listId: string | null } | null>(null);
  function openWordListModal(mode: 'new' | 'edit') {
    setWordListModal({ listId: mode === 'edit' && wordListId ? wordListId : null });
  }

  async function handleEditWordList() {
    const wl = wordLists.find((w) => w.id === wordListId);
    if (!wl || !academy?.id || !profile) return;
    const usedBy = lessons.filter((l) => l.word_list_id === wl.id && l.id !== editingId).length;
    const shared = wl.class_id == null || usedBy > 0;
    if (shared) {
      if (!confirm(t('curriculum.wordListTools.sharedConfirm', { count: usedBy, name: wl.name }))) return;
      const copy = await createWordList({
        academyId: academy.id,
        classId: formClassId,
        name: wl.name,
        items: wl.items,
        teacherId: profile.id,
      });
      setWordLists((prev) => [...prev, copy]);
      setWordListId(copy.id);
      setWordListModal({ listId: copy.id });
      return;
    }
    openWordListModal('edit');
  }
  const [videoUrl, setVideoUrl] = useState('');
  const [level, setLevel] = useState('');
  // 편집 중인 레슨의 반(없으면 지금 보고 있는 반) — 게임 내용(템플릿)을 이 반 것으로 고르고 만든다.
  const [formTarget,setFormTarget]=useState<{id:string|null}|null>(null);
  const formClassId = formTarget ? formTarget.id : staffClassId ?? null;
  const classWordLists = wordLists.filter(list => !list.class_id || list.class_id === formClassId || list.id === wordListId);
  const sentenceLists = wordLists.filter(list => list.kind === 'sentence' && (!list.class_id || list.class_id === formClassId));
  const [playlist, setPlaylist] = useState<LessonSlide[]>([]);
  const pendingList = prepared?.writes.isPendingList(wordListId);
  const practice = prepared && !assembling && practiceSuggestion(playlist,
    wordListId === prepared.list?.id ? prepared.cards : wordListToCards(wordLists.find(l => l.id === wordListId) ?? null), ko);

  function prepareLesson(next: PreparedLesson) {
    resetForm();
    setQuickOpen(true);
    setPrepared(next);
    if (next.classId !== staffClassId) selectClass(next.classId);
    setShowAllClasses(false);
    setFormTarget({ id: next.classId });
    setName(next.name);
    setWordListId(next.list?.id ?? '');
    const play = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setAssembling(play);
    setPlaylist(play ? next.slides.slice(0, 1) : next.slides);
    setSavedSnapshot('');
    setShowForm(true);
  }

  useEffect(() => {
    if (!prepared || !assembling) return;
    const kind = playlist.at(-1)?.kind;
    const delay = kind === 'attendance' ? 850 : kind === 'game' ? 1750 : 2050;
    const timer = window.setTimeout(() => {
      if (playlist.length < prepared.slides.length) setPlaylist(prepared.slides.slice(0, playlist.length + 1));
      else setAssembling(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [prepared, assembling, playlist]);

  function finishPreparation() {
    if (!prepared) return;
    setPlaylist(prepared.slides);
    setAssembling(false);
  }

  function chooseEditorList(id: string) {
    if (prepared && id !== wordListId) {
      setPlaylist(prev => prev.map(s => s.kind === 'game' && s.autoWordListId === wordListId && !s.ownWordListId
        ? { ...s, templateId: undefined, autoWordListId: undefined } : s));
    }
    setWordListId(id);
  }
  const [submitting, setSubmitting] = useState(false);
  const saveLock = useRef(false);
  const [highlightedLesson, setHighlightedLesson] = useState<string | null>(null);
  useEffect(() => {
    if (!highlightedLesson || showForm) return;
    const frame = requestAnimationFrame(() => {
      const card = document.getElementById(`lesson-card-${highlightedLesson}`);
      card?.scrollIntoView({ block: 'nearest' });
      card?.focus({ preventScroll: true });
    });
    const timer = window.setTimeout(() => setHighlightedLesson(null), 3500);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [highlightedLesson, showForm]);
  const [extracting, setExtracting] = useState(false);
  // 편집을 연 순간의 내용 — 취소할 때 바뀐 게 있으면 한 번 묻는다.
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [reopenSlideId, setReopenSlideId] = useState<string | null>(null);
  const navigate = useNavigate();
  const formSnapshot = JSON.stringify({ name, wordListId, level, playlist });
  const dirty = showForm && formSnapshot !== savedSnapshot;

  async function handleExtractFromVideo() {
    if (!academy?.id || !profile) return;
    const videoId = extractYoutubeId(videoUrl);
    if (!videoId) {
      notify(t('curriculum.player.invalidUrl'), 'error');
      return;
    }
    setExtracting(true);
    try {
      const words = await generateWordListFromVideo(videoId);
      if (words.length === 0) {
        notify(t('curriculum.aiExtractEmpty'), 'error');
        return;
      }
      const list = await createWordList({
        academyId: academy.id,
        classId: staffClassId,
        name: t('curriculum.aiExtractedListName', { name: name.trim() || videoId }),
        items: words.map((w) => ({ id: uid(), word: w.word, meaning: w.meaning, image_url: null, category: null })),
        teacherId: profile.id,
      });
      setWordLists((prev) => [list, ...prev]);
      setWordListId(list.id);
      notify(t('curriculum.aiExtractSuccess', { count: words.length }));
    } catch (err) {
      notify(t('curriculum.aiExtractNotReady'), 'error');
      // eslint-disable-next-line no-console
      console.error(err);
    } finally {
      setExtracting(false);
    }
  }

  /* ---------- 자동 임시저장(초안, 2026-09-26) ----------
   * 뒤로가기·다른 메뉴·새로고침·탭 닫기로 편집 화면을 떠나도 만들던 내용이 날아가지 않게, 바뀔 때마다
   * 이 브라우저에 초안을 저장한다(학원당 하나). 다시 들어오면 "이어서 만들기 / 버리기"를 묻는다.
   * 서버에는 선생님이 "저장"을 눌렀을 때만 반영한다(새 수업이 저절로 생기거나 게임 내용이 자동으로
   * 만들어지지 않게). 저장하면 초안은 지운다. */
  const draftKey = academy?.id ? `classbank.lessonDraft.${academy.id}` : null;
  interface LessonDraft {
    editingId: string | null;
    classId: string | null;
    name: string;
    wordListId: string;
    sentenceListId?: string;
    level: string;
    videoUrl: string;
    playlist: LessonSlide[];
    savedAt: number;
  }
  const [draft, setDraft] = useState<LessonDraft | null>(null);
  const [pendingRestore, setPendingRestore] = useState<LessonDraft | null>(null);

  function readDraft(): LessonDraft | null {
    if (!draftKey) return null;
    try {
      const raw = localStorage.getItem(draftKey);
      return raw ? (JSON.parse(raw) as LessonDraft) : null;
    } catch {
      return null;
    }
  }
  function clearDraft() {
    if (!draftKey) return;
    try {
      localStorage.removeItem(draftKey);
    } catch {
      /* 저장소를 못 쓰면 초안 기능만 빠진다 */
    }
    setDraft(null);
  }

  // 바뀐 내용을 잠깐 모았다가 저장(타자 칠 때마다 쓰지 않게). 바뀐 게 없으면(방금 저장함) 초안을 지운다.
  useEffect(() => {
    if (!draftKey || !showForm || prepared) return;
    if (!dirty) {
      // 방금 저장했거나 바꾼 게 없음 — 단, 지금 여는 수업의 초안일 때만 지운다(다른 수업 초안은 남긴다).
      const current = readDraft();
      if (current && (current.editingId ?? null) === (editingId ?? null)) clearDraft();
      return;
    }
    const timer = window.setTimeout(() => {
      const data: LessonDraft = { editingId, classId: formClassId, name, wordListId, sentenceListId, level, videoUrl, playlist, savedAt: Date.now() };
      try {
        localStorage.setItem(draftKey, JSON.stringify(data));
      } catch {
        /* 용량 초과 등 — 초안만 못 남긴다 */
      }
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, showForm, dirty, name, wordListId, sentenceListId, level, videoUrl, playlist, editingId, prepared]);

  // 편집 화면이 닫혀 있을 때 남은 초안이 있으면 알려 준다.
  useEffect(() => {
    if (showForm || loading) return;
    setDraft(readDraft());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm, loading, draftKey]);

  // 저장하지 않고 탭을 닫거나 새로고침하려 하면 브라우저가 한 번 묻는다.
  useEffect(() => {
    if (!dirty) return;
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  function applyDraft(d: LessonDraft) {
    const lesson = d.editingId ? lessons.find((l) => l.id === d.editingId) : null;
    if (lesson) openEditForm(lesson);
    else {
      resetForm();
      setSavedSnapshot(JSON.stringify({ name: '', wordListId: '', level: '', playlist: [] }));
      setShowForm(true);
    }
    setFormTarget({id:d.classId});
    setName(d.name);
    setWordListId(d.wordListId);
    setSentenceListId(d.sentenceListId ?? '');
    setLevel(d.level);
    setVideoUrl(d.videoUrl);
    setPlaylist(d.playlist);
    setDraft(null);
  }

  function continueDraft() {
    if (!draft) return;
    // 다른 반에서 만들던 초안이면 그 반으로 옮긴 뒤(목록을 다시 불러온 뒤) 연다.
    if (draft.classId && draft.classId !== staffClassId) {
      setPendingRestore(draft);
      selectClass(draft.classId);
      return;
    }
    applyDraft(draft);
  }

  useEffect(() => {
    if (!pendingRestore || loading || pendingRestore.classId !== staffClassId) return;
    applyDraft(pendingRestore);
    setPendingRestore(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRestore, loading, staffClassId, lessons]);

  function discardDraft() {
    if (!confirm(t('curriculum.draft.discardConfirm'))) return;
    clearDraft();
  }

  const editReturn=useRef<{y:number;trigger:HTMLElement|null}|null>(null);
  const editForm=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(showForm){requestAnimationFrame(()=>{
      const status = editForm.current?.querySelector<HTMLElement>('[data-preparation]');
      (status ?? editForm.current)?.scrollIntoView({block:'start'});
      (status ?? editForm.current?.querySelector<HTMLInputElement>('input'))?.focus({preventScroll:true});
    });}
    else if(editReturn.current){const saved=editReturn.current;editReturn.current=null;requestAnimationFrame(()=>{window.scrollTo({top:saved.y});if(saved.trigger?.isConnected)saved.trigger.focus({preventScroll:true});});}
  },[showForm,editingId]);
  function resetForm() {
    setPrepared(null);
    setAssembling(false);
    setPrepareFailed(false);
    setQuickOpen(false);
    setReopenSlideId(null);
    setFormTarget({id:staffClassId??null});
    setEditingId(null);
    setName('');
    setWordListId('');
    setSentenceListId('');
    setVideoUrl('');
    setLevel('');
    setPlaylist([]);
    setShowForm(false);
  }

  function openCreateForm() {
    if (dirty && !confirm(t('curriculum.discardConfirm'))) return;
    resetForm();
    setSavedSnapshot(JSON.stringify({ name: '', wordListId: '', level: '', playlist: [] }));
    setShowForm(true);
  }

  function handleCancel() {
    if (dirty && !confirm(t('curriculum.discardConfirm'))) return;
    if (!prepared) clearDraft();
    resetForm();
  }

  /** 레슨 카드의 "편집"을 누르면 그 레슨 내용을 폼에 채워서 연다. 영상은 예전엔 별도
   * 컬럼(video_url)이었을 수 있어 effectiveSlides()로 슬라이드 형태로 통일해서 불러온다. */
  function openEditForm(lesson: CurriculumLesson) {
    if(!showForm)editReturn.current={y:window.scrollY,trigger:document.activeElement as HTMLElement};
    setFormTarget({id:lesson.class_id});
    setEditingId(lesson.id);
    setName(lesson.name);
    setWordListId(lesson.word_list_id ?? '');
    setVideoUrl('');
    setLevel(lesson.level ?? '');
    const initialSlides=effectiveSlides(lesson);
    const source = initialSlides.flatMap(slide => slide.kind === 'canvas' ? slide.elements : [])
      .find(el => el.type === 'text' && el.sentenceSource && wordLists.some(list => list.id === el.sentenceSource?.listId));
    setSentenceListId(source?.type === 'text' ? source.sentenceSource?.listId ?? '' : '');
    setPlaylist(initialSlides);
    setSavedSnapshot(
      JSON.stringify({ name: lesson.name, wordListId: lesson.word_list_id ?? '', level: lesson.level ?? '', playlist: initialSlides }),
    );
    setShowForm(true);
  }

  // 영상 라이브러리 메뉴의 "이 장면으로 수업 만들기"(2026-10-03) — 새 수업을 열고 레시피가 그 장면으로 채운다
  const [autoClipActivities,setAutoClipActivities]=useState<import('../lib/clipActivities').ClipActivity[]|undefined>();
  const [autoClipPlan,setAutoClipPlan]=useState<import('../lib/animationScene').AnimationLessonPlan>();
  const [autoClip, setAutoClip] = useState<VideoClip | null>(null);
  const clipHandled = useRef<string | null>(null);
  const episodeHandled = useRef<string|null>(null);
  useEffect(()=>{
    const selection=(location.state as {createFromEpisode?:EpisodeGroupSelection}|null)?.createFromEpisode;
    if(!selection||loading||episodeHandled.current===location.key)return;
    episodeHandled.current=location.key;
    void fetchVideoClips().then(clips=>{
      const material=animationEpisodeLibrary(clips).episodes.find(item=>item.episode.id===selection.episodeId);
      if(!material)throw Error('Episode unavailable');
      const draft=episodeGroupLesson(material,selection);
      openCreateForm();setMode('group');setName(draft.name);setPlaylist(draft.slides);
      navigate('/curriculum?mode=group',{replace:true});
    }).catch(()=>notify(t('animationSolo.loadError'),'error'));
    // The inbound selection is consumed once; subsequent form edits are the teacher's draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[location.key,loading]);
  // 오늘 화면의 "샘플로 1분 체험하기"(2026-10-17) — 새 수업 창을 열고 샘플 단어 수업을 바로 채운다
  const [autoSample, setAutoSample] = useState(false);
  const sampleHandled = useRef<string | null>(null);
  useEffect(() => {
    const st = location.state as { createSample?: boolean } | null;
    if (!st?.createSample || loading || sampleHandled.current === location.key) return;
    sampleHandled.current = location.key;
    navigate('/curriculum', { replace: true });
    openCreateForm();
    setAutoSample(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, loading]);
  useEffect(() => {
    const st = location.state as { createFromClipId?: string;clipActivities?:import('../lib/clipActivities').ClipActivity[]; clipPlan?:import('../lib/animationScene').AnimationLessonPlan } | null;
    if (!st?.createFromClipId || loading || clipHandled.current === location.key) return;
    clipHandled.current = location.key;
    const clipId = st.createFromClipId;
    navigate('/curriculum', { replace: true });
    void fetchVideoClips().then((clips) => {
      const clip = clips.find((c) => c.id === clipId);
      if (!clip) return;
      openCreateForm();
      setAutoClipActivities(st.clipActivities);
      setAutoClipPlan(st.clipPlan);
      setAutoClip(clip);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, loading]);

  // "이 슬라이드부터 발표"로 시작한 수업을 마치면 편집 화면으로 돌아온다 — 마지막으로 보던 슬라이드를
  // 고른 채로 다시 연다(LessonRunnerContext.exit 가 state 로 넘겨줌).
  const reopenHandled = useRef<string | null>(null);
  useEffect(() => {
    const st = location.state as { reopenLessonId?: string; reopenSlideId?: string; addedActivity?: boolean } | null;
    if (!st?.reopenLessonId || loading || reopenHandled.current === location.key) return;
    const lesson = lessons.find((l) => l.id === st.reopenLessonId);
    if (!lesson) return;
    reopenHandled.current = location.key;
    openEditForm(lesson);
    setReopenSlideId(st.reopenSlideId ?? null);
    if(st.addedActivity)notify(t('launchUx.lessonAdded',{name:lesson.name}));
    navigate('/curriculum', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, loading, lessons]);

  /** 낱말 묶음을 이 반의 "내 단어장"으로 저장하고 수업 단어장으로 지정한다. 영상 수업의 단어 슬라이드는 낱말을 슬라이드 안에만
   * 갖고 있어서, 이렇게 저장해 둬야 게임 슬라이드를 더하거나 바꿀 때 같은 낱말이 들어가고 내 단어장에서도 쓸 수 있다. */
  async function saveWordsAsList(words: FullCardItem[], listName: string, announce: boolean): Promise<boolean> {
    if (!academy?.id || !profile) return false;
    try {
      const list = await createWordList({
        academyId: academy.id,
        classId: formClassId,
        name: listName,
        items: words.map((w) => ({
          id: uid(),
          word: w.word,
          meaning: w.meaning,
          image_url: w.imageUrl,
          category: w.category ?? null,
          partOfSpeech: w.partOfSpeech ?? null,
          patternMarked: w.patternMarked ?? null,
        })),
        teacherId: profile.id,
      });
      setWordLists((prev) => [list, ...prev]);
      setWordListId(list.id);
      notify(t(announce ? 'recipes.videoWordListMade' : 'recipes.wordListSaved', { count: words.length, name: listName }));
      return true;
    } catch {
      notify(t('recipes.wordListSaveFailed'), 'error');
      return false;
    }
  }

  /** 게임 슬라이드 중 아직 내용(템플릿)을 안 고른 것은 수업 단어장으로 게임 템플릿을 만들어 붙인다 —
   * "준비는 편집 화면에서 끝내고 발표 중엔 고르지 않는다"(2026-09-25). 저장할 때만 만들어서 편집을
   * 취소하면 아무것도 안 생긴다. 호환 자료가 없는 게임에는 템플릿을 붙이지 않는다. */
  async function attachGameContent(slides: LessonSlide[]): Promise<LessonSlide[]> {
    if (!academy?.id || !profile) return slides;
    const wordList = wordLists.find((wl) => wl.id === wordListId) ?? null;
    // 단어장에는 예문이 저장돼 있지 않아서, 사전에서 같은 낱말의 예문·품사를 보충해야 "문장 배열하기" 같은 게임도 만들어진다
    // 수업 단어장을 안 골랐으면 단어 슬라이드(영상 수업 등)에 들어 있는 낱말로 게임 내용을 만든다
    const listCards = wordListToCards(wordList);
    const base = listCards.length ? listCards : lessonSlideWords(slides);
    const cards = base.length ? enrichCards(base, await loadWordBank()) : [];
    const source = lessonGameSources(slides, wordList, cards);
    const out: LessonSlide[] = [];
    for (const slide of slides) {
      if (slide.kind !== 'game' || (slide.templateId && (!slide.autoWordListId || slide.autoWordListId === wordListId))) {
        out.push(slide);
        continue;
      }
      const { content, kind } = resolveLessonGame(slide, slides, source);
      if (!content || kind === 'grammar' || kind === 'builtin') {
        out.push({ ...slide, templateId: undefined, autoWordListId: undefined });
        continue;
      }
      const tpl = await (prepared?.writes.game ?? createGameTemplate)({
        academyId: academy.id,
        classId: formClassId,
        gameType: slide.gameType,
        name: lessonGameTemplateName(name.trim(), wordList?.name),
        items: content.items,
        config: {...content.config,lessonSnapshot:true},
        teacherId: profile.id,
      });
      out.push({ ...slide, templateId: tpl.id, autoWordListId: content.config?.classroomSource?.id === wordList?.id ? wordList?.id : undefined });
    }
    return out;
  }

  /** 저장만 하고 폼은 그대로 둔다 — 저장된 레슨을 돌려준다(실패하면 null). */
  async function saveLesson(): Promise<CurriculumLesson | null> {
    if (!academy?.id || !profile || saveLock.current || assembling) return null;
    if (!name.trim()) {
      notify(t('curriculum.nameRequiredError'), 'error');
      return null;
    }
    saveLock.current = true;
    setSubmitting(true);
    let saved: CurriculumLesson | null = null;
    const ok = await run(async () => {
      const finalPlaylist = await attachGameContent(playlist);
      setPlaylist(finalPlaylist);
      if (editingId) {
        const patch = {
          name: name.trim(),
          word_list_id: wordListId || null,
          level: level.trim() || null,
          playlist: finalPlaylist,
        };
        await updateCurriculumLesson(editingId, patch);
        const base = lessons.find((l) => l.id === editingId);
        if (base) saved = { ...base, ...patch, updated_at: new Date().toISOString() };
        setLessons((prev) =>
          prev.map((l) => (l.id === editingId ? { ...l, ...patch, updated_at: new Date().toISOString() } : l)),
        );
      } else {
        const input = {
          academyId: academy.id,
          classId: formClassId,
          name: name.trim(),
          wordListId: wordListId || null,
          // video_url 은 옛 컬럼 — 영상은 이제 playlist 안 슬라이드로 들어간다. 새 레슨은 항상 null.
          videoUrl: null,
          level: level.trim() || null,
          playlist: finalPlaylist,
          teacherId: profile.id,
        };
        const result = prepared ? await prepared.writes.commit(input) : null;
        const lesson = result?.lesson ?? await createCurriculumLesson(input);
        if (result) {
          setPrepared(null);
          setQuickOpen(false);
          setPlaylist(effectiveSlides(lesson));
          setWordListId(lesson.word_list_id ?? '');
          setWordLists(prev => [...result.lists, ...prev]);
          setSavedSnapshot(JSON.stringify({ name, wordListId: lesson.word_list_id ?? '', level, playlist: lesson.playlist }));
        }
        setLessons((prev) => [...prev, lesson]);
        setFormTarget({id:lesson.class_id});
        setEditingId(lesson.id);
        saved = lesson;
      }
      if (!prepared) {
        setSavedSnapshot(JSON.stringify({ name, wordListId, level, playlist: finalPlaylist }));
        clearDraft();
      }
    }, t('lessonUx.saved'));
    saveLock.current = false;
    setSubmitting(false);
    if (!ok && prepared) setPrepareFailed(true);
    return ok ? saved : null;
  }

  async function handleSave() {
    const saved = await saveLesson();
    if (!saved) return;
    setLessonQuery('');
    editReturn.current = null;
    setHighlightedLesson(saved.id);
    resetForm();
  }

  /** 편집 화면의 "이 슬라이드부터 발표" — 저장하고 그 슬라이드부터 수업을 시작한다. 수업을 마치면
   * 편집 화면으로 돌아온다. */
  async function handlePresentFrom(slideId: string) {
    const saved = await saveLesson();
    if (!saved) return;
    const wordList = prepared?.writes.savedList(wordListId) ?? wordLists.find((wl) => wl.id === saved.word_list_id) ?? null;
    start(saved, wordList, saved.class_id ?? staffClassId ?? null, { startSlideId: slideId, returnToEdit: true });
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // 저장을 기다린 뒤라 브라우저가 전체화면을 막을 수 있다 — 진행바의 전체화면 버튼으로 켜면 된다.
    }
  }

  // "다른 반으로 복사" — 고른 반마다 수업을 복사한다(A반 전용 게임 내용·단어장도 같이 복사, lib/copyLesson.ts).
  const [copyLesson, setCopyLesson] = useState<CurriculumLesson | null>(null);
  const [shareLesson, setShareLesson] = useState<CurriculumLesson | null>(null);
  // 공유받은 수업을 가져온 뒤 알림(SharedLessonPage → navigate state)
  useEffect(() => {
    const st = location.state as { importedToast?: string } | null;
    if (st?.importedToast) {
      notify(t('lessonShare.importedToast', { name: st.importedToast }));
      navigate('/curriculum', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
  const [copyTargets, setCopyTargets] = useState<string[]>([]);
  const [copying, setCopying] = useState(false);

  async function handleCopy() {
    if (!copyLesson || !academy?.id || !profile || copyTargets.length === 0) return;
    setCopying(true);
    const ok = await run(async () => {
      for (const classId of copyTargets) {
        await copyLessonToClass({ lesson: copyLesson, targetClassId: classId, academyId: academy.id, teacherId: profile.id, wordLists });
      }
    }, t('curriculum.copy.done', { count: copyTargets.length }));
    setCopying(false);
    if (ok) {
      setCopyLesson(null);
      setCopyTargets([]);
    }
  }

  async function handleDelete(lesson: CurriculumLesson) {
    if (!confirm(t('curriculum.deleteConfirm', { name: lesson.name }))) return;
    const version = reloadVersion.current;
    const ok = await run(() => deleteCurriculumLesson(lesson.id), t('curriculum.deletedToast'));
    if (ok) {
      setLessons((prev) => prev.filter((l) => l.id !== lesson.id));
      if (academy?.id && (staffClassId || allClasses)) {
        try {
          const deleted = await fetchDeletedLessons(academy.id, allClasses ? null : staffClassId);
          if (version === reloadVersion.current) setDeletedLessons(deleted);
        } catch {
          /* 034 미적용이면 목록만 비움 */
        }
      }
    }
  }

  /** "발표하기" — 캔바의 "발표하기"처럼 슬라이드쇼 시작과 동시에 풀스크린으로 들어간다.
   * requestFullscreen 은 클릭 이벤트 핸들러 안에서(비동기 대기 없이) 바로 불러야 사용자 제스처로
   * 인정된다 — start() 가 내부에서 navigate 를 하지만 동기 호출이라 문제없다. */
  // 시작 전 점검 — "다음부터 건너뛰기"를 켰으면 바로 시작한다.
  const [checkLesson, setCheckLesson] = useState<CurriculumLesson | null>(null);
  function requestStart(lesson: CurriculumLesson) {
    if (startCheckSkipped()) void handleStart(lesson);
    else setCheckLesson(lesson);
  }

  async function handleStart(lesson: CurriculumLesson, startSlideId?: string) {
    const wordList = wordLists.find((wl) => wl.id === lesson.word_list_id) ?? null;
    start(lesson, wordList, lesson.class_id ?? staffClassId ?? null, startSlideId ? { startSlideId } : undefined);
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // 권한이 없거나(보안 컨텍스트 아님 등) 실패해도 슬라이드쇼 진행 자체는 막지 않는다.
    }
  }

  // 오늘 화면의 "수업 만들기" 카드: 반이 정해지면 빠른 만들기 창을 연다.
  const wantQuick = useRef(false);
  useEffect(() => {
    const st = location.state as { openQuick?: boolean } | null;
    if (st?.openQuick) {
      wantQuick.current = true;
      navigate('/curriculum', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
  useEffect(() => {
    if (wantQuick.current && staffClassId) {
      wantQuick.current = false;
      setQuickOpen(true);
    }
  }, [staffClassId, location.key]);

  // 오늘 화면 카드에서 넘어온 경우: 그 반을 고르고, 수업이 있으면 바로 시작하거나 새 수업 만들기를 연다.
  const pendingFocus = useRef<{ focusClassId?: string | null; startLessonId?: string } | null>(null);
  useEffect(() => {
    const st = location.state as { focusClassId?: string | null; startLessonId?: string; reopenLessonId?: string } | null;
    if (st?.focusClassId || st?.startLessonId) {
      if (st.startLessonId) pendingFocus.current = { ...st, focusClassId: st.focusClassId || staffClassId };
      if (st.focusClassId) selectClass(st.focusClassId);
      navigate('/curriculum', { replace: true, state: st.reopenLessonId ? { ...location.state, focusClassId:undefined, reopenLessonId: st.reopenLessonId } : undefined });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
  useEffect(() => {
    const p = pendingFocus.current;
    if (!p || loading || staffClassId !== p.focusClassId) return;
    const lesson = p.startLessonId ? lessons.find((l) => l.id === p.startLessonId) : null;
    // 수업 목록이 아직 안 불러와졌으면(반을 막 골라서) 그 수업이 나타날 때까지 기다린다.
    if (p.startLessonId && !lesson) return;
    pendingFocus.current = null;
    if (lesson) requestStart(lesson);
    else openCreateForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, staffClassId, lessons]);

  // 수업을 마치고 돌아오면 마무리 화면
  const [wrapUp, setWrapUp] = useState<WrapUpInfo | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  useEffect(() => {
    const st = location.state as { wrapUp?: WrapUpInfo } | null;
    if (st?.wrapUp) {
      setWrapUp(st.wrapUp);
      navigate('/curriculum', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  const sortedLessons = (() => {
    const q = lessonQuery.trim().toLowerCase();
    const list = q ? lessons.filter((l) => l.name.toLowerCase().includes(q)) : [...lessons];
    const time = (v: string) => new Date(v).getTime() || 0;
    const sign = lessonSort.dir === 'asc' ? 1 : -1;
    if (lessonSort.key === 'name') list.sort((a, b) => sign * a.name.localeCompare(b.name, 'ko', { numeric: true }));
    else {
      const field = lessonSort.key === 'updated' ? 'updated_at' : 'created_at';
      list.sort((a, b) => sign * (time(a[field]) - time(b[field])));
    }
    return list;
  })();

  return (
    <div className="space-y-6">
      {checkLesson && (
        <StartCheck
          lessonName={checkLesson.name}
          onClose={() => setCheckLesson(null)}
          onStart={() => {
            const l = checkLesson;
            setCheckLesson(null);
            void handleStart(l);
          }}
        />
      )}
      {quickOpen && academy?.id && profile && (
        <QuickLessonWizard
          preparing={!!prepared}
          onPrepare={prepareLesson}
          academyId={academy.id}
          teacherId={profile.id}
          classes={classes}
          defaultClassId={staffClassId ?? null}
          wordLists={wordLists}
          onClose={() => setQuickOpen(false)}
          onDone={(lesson, lists, action) => {
            setQuickOpen(false);
            if (lists.length > 0) setWordLists((prev) => [...[...lists].reverse(), ...prev]);
            if (lesson.class_id && lesson.class_id !== staffClassId) selectClass(lesson.class_id);
            else setLessons((prev) => [lesson, ...prev]);
            if (action === 'start') pendingFocus.current = { focusClassId: lesson.class_id ?? undefined, startLessonId: lesson.id };
            else if (action === 'edit') openEditForm(lesson);
            else notify(t('quickLesson.saved'));
          }}
        />
      )}
      {wrapUp && <LessonWrapUp info={{ ...wrapUp, className: classes.find((c) => c.id === wrapUp.classId)?.name }} onClose={() => setWrapUp(null)} />}
      {styleSaveLesson && academy?.id && <SaveStyleModal academyId={academy.id} lesson={styleSaveLesson} onClose={() => setStyleSaveLesson(null)} />}
      {styleStartOpen && academy?.id && profile && (
        <StartFromStyleModal
          academyId={academy.id}
          teacherId={profile.id}
          classes={classes}
          defaultClassId={staffClassId ?? null}
          wordLists={wordLists}
          onClose={() => setStyleStartOpen(false)}
          onCreated={(lesson) => {
            if (lesson.class_id === staffClassId) setLessons((prev) => [lesson, ...prev]);
          }}
          onEdit={(lesson) => {
            setStyleStartOpen(false);
            if (lesson.class_id && lesson.class_id !== staffClassId) selectClass(lesson.class_id);
            openEditForm(lesson);
          }}
          onStart={(lesson) => {
            setStyleStartOpen(false);
            void handleStart(lesson);
          }}
        />
      )}
      {libraryOpen && academy?.id && profile && (
        <LessonLibraryModal
          academyId={academy.id}
          teacherId={profile.id}
          classes={classes}
          defaultClassId={staffClassId ?? null}
          wordLists={wordLists}
          onClose={() => setLibraryOpen(false)}
          onSaved={(lesson) => {
            if (lesson.class_id === staffClassId) setLessons((prev) => [...prev, lesson]);
          }}
          onEdit={(lesson) => {
            if (lesson.class_id && lesson.class_id !== staffClassId) selectClass(lesson.class_id);
            openEditForm(lesson);
          }}
          onStart={(lesson) => void handleStart(lesson)}
        />
      )}
      <div>
        <h2 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-deep-navy mb-1.5">
          {t('nav.group_lesson')}
        </h2>
        <p className="font-body-md text-body-md text-on-surface-variant">{t('curriculum.v2Subtitle')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {groupView && <button type="button" aria-pressed={allClasses}
          className="min-h-11 rounded-full border border-outline-variant px-4 py-2 font-bold aria-pressed:bg-primary aria-pressed:text-white"
          onClick={() => {
            if (allClasses || saveLock.current) return;
            if (showForm && dirty && !confirm(t('curriculum.discardConfirm'))) return;
            if (showForm) resetForm();
            setShowAllClasses(true);
          }}>{t('curriculum.allClasses')}</button>}
      <ClassChipRow classes={classes} selectedId={allClasses ? null : staffClassId} onSelect={id=>{
        if((id===staffClassId && !allClasses) || saveLock.current)return;
        if(showForm){if(dirty&&!confirm(t('curriculum.discardConfirm')))return;resetForm();}
        setShowAllClasses(false);
        selectClass(id);
      }} onReorder={reorderClasses} />
      </div>

      {!showForm && (mode === 'group' || !soloOpen) && <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold text-deep-navy">{t('lessonUx.create')}</h2><Link to="/videos" className="inline-flex min-h-11 items-center rounded-xl border border-primary px-4 font-bold text-primary">{t('animationSolo.groupTitle')} →</Link></div>}
      {!showForm && (mode === 'group' || !soloOpen) && (
        <div className="lesson-create-actions grid gap-4">
          <button
            type="button"
            data-tour="quick" onClick={() => setQuickOpen(true)}
            disabled={!staffClassId}
            className="relative flex min-h-[132px] items-center gap-5 overflow-hidden rounded-[22px] bg-gradient-to-r from-[#0b6bff] to-[#0a54e6] px-6 py-5 text-left text-white shadow-card transition hover:-translate-y-0.5 disabled:opacity-50"
          >
            <span className="flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full bg-white text-primary">
              <span className="material-symbols-outlined text-[40px]" aria-hidden style={{ fontVariationSettings: "'FILL' 1" }}>play_arrow</span>
            </span>
            <span className="relative z-10 block min-w-0 max-w-[60%]">
              <span className="block font-display-lg text-[clamp(1.35rem,2.2vw,1.9rem)] font-black leading-tight">{t('curriculum.bannerQuick')}</span>
              <span className="mt-1 flex items-center gap-1 font-body-md text-[15px] text-white/90">
                {i18n.language.startsWith('ko') ? '자동 수업 준비 · 활동이 만들어지는 과정을 보고 내 스타일로 바꿔요.' : 'Auto-prepare a lesson, review the activities and save your style.'}
                <span className="material-symbols-outlined text-[20px]" aria-hidden>chevron_right</span>
              </span>
            </span>
            <img src="/ui2/m-paper.webp" alt="" aria-hidden width={760} height={667} draggable={false} className="pointer-events-none absolute -bottom-1 right-3 h-[108%] w-auto max-w-[34%] select-none object-contain object-bottom" />
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            disabled={!staffClassId}
            className="relative flex min-h-[132px] items-center gap-5 overflow-hidden rounded-[22px] bg-[#fff4c2] px-6 py-5 text-left shadow-card transition hover:-translate-y-0.5 disabled:opacity-50"
          >
            <span className="flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full bg-[#ffc531] text-white">
              <span className="material-symbols-outlined text-[40px]" aria-hidden>add</span>
            </span>
            <span className="relative z-10 block min-w-0 max-w-[60%]">
              <span className="block font-display-lg text-[clamp(1.35rem,2.2vw,1.9rem)] font-black leading-tight text-deep-navy">{t('curriculum.bannerCreate')}</span>
              <span className="mt-1 flex items-center gap-1 font-body-md text-[15px] text-deep-navy/75">
                {t('curriculum.bannerCreateDesc')}
                <span className="material-symbols-outlined text-[20px]" aria-hidden>chevron_right</span>
              </span>
            </span>
            <img src="/ui2/m-wave.webp" alt="" aria-hidden loading="lazy" width={683} height={626} draggable={false} className="pointer-events-none absolute -bottom-1 right-3 h-[108%] w-auto max-w-[30%] select-none object-contain object-bottom" />
          </button>
        </div>
      )}



      {!showForm && soloOpen && (
        <div className="flex flex-wrap gap-2" role="tablist">
          {(['group', 'solo'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              data-tour={m === 'group' ? 'group-mode' : undefined} onClick={() => changeMode(m)}
              className={`flex items-center gap-1.5 rounded-full px-5 py-2 font-label-md text-label-md transition-colors ${mode === m ? 'bg-primary text-on-primary shadow-sm' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'}`}
            >
              <span className="material-symbols-outlined text-[18px]">{m === 'group' ? 'co_present' : 'person'}</span>
              {t(`solo.mode_${m}`)}
            </button>
          ))}
        </div>
      )}

      {soloOpen && mode === 'solo' && !showForm && academy?.id && <SoloLessonsPanel academyId={academy.id} classId={staffClassId ?? null} />}

      {(mode === 'group' || showForm || !soloOpen) && (
      <>
      {!showForm && draft && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-warm-yellow bg-warm-yellow/20 px-4 py-3">
          <span className="material-symbols-outlined text-[22px] text-deep-navy">edit_note</span>
          <div className="min-w-0 flex-1">
            <div className="font-label-md text-label-md text-deep-navy">
              {t('curriculum.draft.title', { name: draft.name.trim() || t('curriculum.draft.untitled') })}
            </div>
            <div className="font-caption text-caption text-on-surface-variant">
              {t('curriculum.draft.desc', {
                when: new Date(draft.savedAt).toLocaleString(),
                cls: classes.find((c) => c.id === draft.classId)?.name ?? '',
                count: draft.playlist.length,
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={continueDraft}
            className="flex items-center gap-1 rounded-full bg-primary px-4 py-2 font-label-md text-label-md text-on-primary shadow-sm hover:bg-primary-container"
          >
            <span className="material-symbols-outlined text-[18px]">restore</span>
            {t('curriculum.draft.continue')}
          </button>
          <button
            type="button"
            onClick={discardDraft}
            className="rounded-full border border-outline-variant px-4 py-2 font-label-md text-label-md text-on-surface-variant hover:bg-surface-container-low"
          >
            {t('curriculum.draft.discard')}
          </button>
        </div>
      )}

      {!showForm ? null : (
        <div ref={editForm} data-lesson-edit-form inert={submitting} className="bg-surface-container-lowest rounded-xl p-5 shadow-card space-y-4">
          <div inert={assembling} className="contents">
          <BackButton onClick={handleCancel} to={t('curriculum.backToList')} />
          {homeworkOpen && <button type="button" className="min-h-11 rounded-xl bg-warm-yellow px-4 font-bold text-deep-navy" onClick={async () => { const saved = await saveLesson(); if (saved) navigate('/homework', { state: { fromLessonId: saved.id, fromClassId: saved.class_id ?? staffClassId } }); }}>{t('studentHw.importLesson', { defaultValue: '저장하고 숙제로 가져오기' })}</button>}
          <h3 className="font-title-md text-title-md text-on-surface">
            {t(editingId ? 'curriculum.editFormTitle' : 'curriculum.createFormTitle')}
          </h3>
          <p className="text-sm font-bold text-primary">{t('lessonUx.target',{name:classes.find(c=>c.id===formClassId)?.name??t('lessonUx.shared')})}</p>
          <div>
            <label className="mb-1 block font-caption text-caption text-on-surface-variant">{t('curriculum.nameLabel')}</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('curriculum.namePlaceholder') ?? ''}
              className="w-full max-w-sm rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <div>
              <label className="mb-1 block font-caption text-caption text-on-surface-variant">
                {t('curriculum.wordListLabel')}
              </label>
              <select
                value={wordListId}
                onChange={(e) => chooseEditorList(e.target.value)}
                className="w-56 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="">{t('curriculum.wordListPlaceholder')}</option>
                {classWordLists.filter(wl => wl.kind !== 'sentence' || wl.id === wordListId).map((wl) => (
                  <option key={wl.id} value={wl.id}>
                    {wl.name} ({wl.items.length})
                  </option>
                ))}
              </select>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => openWordListModal('new')}
                  className="flex items-center gap-1 rounded-full border border-primary px-3 py-1 font-label-md text-label-md text-primary hover:bg-primary-fixed"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  {t('curriculum.wordListTools.newButton')}
                </button>
                <button
                  type="button"
                  disabled={!wordListId || pendingList}
                  onClick={() => void handleEditWordList()}
                  className="flex items-center gap-1 rounded-full border border-outline-variant px-3 py-1 font-label-md text-label-md text-on-surface-variant hover:border-primary hover:text-primary disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                  {t('curriculum.wordListTools.editButton')}
                </button>
              {(() => {
                const wl = wordLists.find((w) => w.id === wordListId);
                if (!wl) return null;
                const others = lessons.filter((l) => l.word_list_id === wl.id && l.id !== editingId).length;
                if (wl.class_id != null && others === 0) return null;
                return (
                  <p className="self-center font-caption text-caption text-on-surface-variant">
                    {t('curriculum.wordListTools.sharedHint', { count: others + 1 })}
                  </p>
                );
              })()}

              </div>
            </div>

            <div>
              <label htmlFor="lesson-sentence-list" className="mb-1 block font-caption text-caption text-on-surface-variant">{t('curriculum.canvas.sentenceList')}</label>
              <select id="lesson-sentence-list" value={sentenceListId} onChange={event => setSentenceListId(event.target.value)}
                className="w-56 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary">
                <option value="">{t('curriculum.canvas.chooseSentenceList')}</option>
                {sentenceLists.map(list => <option key={list.id} value={list.id}>{list.name} ({list.items.length})</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-caption text-caption text-on-surface-variant">{t('curriculum.levelLabel')}</label>
              <input
                type="text"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                placeholder={t('curriculum.levelPlaceholder') ?? ''}
                className="w-32 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          {SHOW_VIDEO_WORD_EXTRACT && (
          <div>
            <label className="mb-1 block font-caption text-caption text-on-surface-variant">{t('curriculum.videoUrlLabel')}</label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder={t('curriculum.videoUrlPlaceholder') ?? ''}
                className="w-full max-w-md rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
              {aiEnabled && videoUrl.trim() && (
                <button
                  type="button"
                  disabled={extracting}
                  onClick={handleExtractFromVideo}
                  className="whitespace-nowrap rounded-full border-2 border-secondary px-4 py-2 font-label-md text-label-md text-secondary transition-colors hover:bg-secondary-container/40 disabled:opacity-50"
                >
                  {extracting ? t('curriculum.aiExtracting') : `✨ ${t('curriculum.aiExtractButton')}`}
                </button>
              )}
            </div>
          </div>
          )}

          </div>
          <div>
            {!editingId && !prepared && playlist.length === 0 && academy?.id && profile && (
              <div className="mb-4">
                <LessonRecipePicker
                  autoClip={autoClip}
                  autoClipActivities={autoClipActivities}
                  autoClipPlan={autoClipPlan}
                  autoSample={autoSample}
                  hasWords={(wordLists.find((wl) => wl.id === wordListId)?.items.length ?? 0) > 0}
                  wordListName={wordLists.find((wl) => wl.id === wordListId)?.name}
                  onManageWordList={openWordListModal}
                  makeUnscramble={(gid) =>
                    makeUnscrambleTemplate({
                      grammarId: gid,
                      academyId: academy.id,
                      classId: formClassId,
                      teacherId: profile.id,
                      name: (pointName) => t('grammar.gameTemplateName', { name: pointName }),
                    })
                  }
                  makeGrammarGames={(gid) =>
                    makeGrammarGameTemplates({
                      grammarId: gid,
                      academyId: academy.id,
                      classId: formClassId,
                      teacherId: profile.id,
                      name: (pointName) => t('grammarLesson.gameTemplateName', { name: pointName }),
                      teamName: (pointName) => t('grammarLesson.teamQuizName', { name: pointName }),
                      focusName: (gameType, pointName) => t('grammarLesson.focusName', { game: t(`gamesList.${gameType}Name`), name: pointName }),
                    })
                  }
                  makeWordList={(words, listName) => saveWordsAsList(words, listName, true)}
                  makeBulkLists={async (lists, group) => {
                    // 번호가 작은 것이 맨 위에 오도록(최신순 목록) 뒤에서부터 만든다
                    const made: WordList[] = [];
                    for (const l of [...lists].reverse()) {
                      made.push(
                        await createWordList({
                          academyId: academy.id,
                          classId: formClassId,
                          name: l.name,
                          groupName: group,
                          items: setToCards(l.entries).map((w) => ({ id: uid(), word: w.word, meaning: w.meaning, image_url: w.imageUrl, category: w.category ?? null, partOfSpeech: w.partOfSpeech ?? null })),
                          teacherId: profile.id,
                        }),
                      );
                    }
                    setWordLists((prev) => [...[...made].reverse(), ...prev]);
                    return made.length;
                  }}
                  makeGameFromWords={async (gameType, words, listName) => {
                    const content = buildGameContent(gameType, words);
                    if (!content) return null;
                    try {
                      const tpl = await createGameTemplate({
                        academyId: academy.id,
                        classId: formClassId,
                        gameType,
                        name: listName,
                        items: content.items,
                        config: {...content.config,lessonSnapshot:true},
                        teacherId: profile.id,
                      });
                      return tpl.id;
                    } catch {
                      return null;
                    }
                  }}
                  makeUnscrambleFromSentences={async (sentences, listName) => {
                    try {
                      const tpl = await createGameTemplate({
                        academyId: academy.id,
                        classId: formClassId,
                        gameType: 'unscramble',
                        name: listName,
                        items: sentences.map((label) => ({ id: uid(), label })),
                        teacherId: profile.id,
                      });
                      return tpl.id;
                    } catch {
                      return null;
                    }
                  }}
                  onApply={(slides, suggested) => {
                    setPlaylist(slides);
                    if (!name.trim()) setName(suggested);
                  }}
                />
              </div>
            )}
            {prepared && (
              <div data-preparation tabIndex={-1} className="mb-3 scroll-mt-24 space-y-2 outline-none">
                <div className="flex flex-wrap items-center gap-2">
                  <strong role="status" className="mr-auto text-sm text-primary">
                    {name && <span className="mr-2 inline-block max-w-48 truncate align-middle text-deep-navy">{name}</span>}
                    {assembling ? (ko ? '슬라이드를 만들고 있어요' : 'Building slides') : (ko ? '수업 초안' : 'Lesson draft')}
                    {' · '}{playlist.length}{assembling ? ' / ' + prepared.slides.length : ko ? '장' : ' slides'}
                    {prepared.minutes && ' · ' + (ko ? '목표 ' : 'Target ') + prepared.minutes + t('quickLesson.min')}
                  </strong>
                  <button type="button" className="min-h-11 rounded-full border border-outline-variant px-4 text-sm font-bold" onClick={() => {
                    if (!assembling && (playlist !== prepared.slides || name !== prepared.name || wordListId !== (prepared.list?.id ?? '') || level || sentenceListId)
                      && !confirm(t('curriculum.discardConfirm'))) return;
                    resetForm();
                    setQuickOpen(true);
                  }}>{ko ? '설정으로' : 'Back to setup'}</button>
                  {assembling ? <button type="button" className="min-h-11 rounded-full bg-primary px-4 text-sm font-bold text-on-primary" onClick={finishPreparation}>
                    {ko ? '결과 바로 보기' : 'Skip to draft'}
                  </button> : <>
                    <button type="button" disabled={!playlist.length} className="min-h-11 rounded-full border border-primary px-4 text-sm font-bold text-primary" onClick={() => void handlePresentFrom(playlist[0].id)}>
                      {t('quickLesson.startNow')}
                    </button>
                    <button type="button" disabled={!playlist.length} className="min-h-11 rounded-full bg-primary px-4 text-sm font-bold text-on-primary" onClick={handleSave}>
                      {t('quickLesson.saveOnly')}
                    </button>
                  </>}
                </div>
                {assembling ? <progress className="block h-1.5 w-full accent-primary" aria-label={ko ? '슬라이드 구성' : 'Building slides'} max={prepared.slides.length} value={playlist.length} /> :
                  <p className="text-sm text-on-surface-variant">{ko ? '슬라이드를 끌어 순서를 바꾸거나 내용을 바로 수정하세요. 저장하거나 발표하기 전에는 이 탭에만 남아요.' : 'Drag slides to reorder or edit in place. This draft stays in this tab until you save or present.'}</p>}
                {prepareFailed && <p role="alert">{ko ? '일부 자료가 저장됐을 수 있어요. 여기서 다시 시도하면 저장된 자료를 재사용해요.' : 'Some resources may be saved. Retry here to reuse them.'}</p>}
                {!!prepared.skipped.length && <p className="text-sm text-amber-800">{ko ? '자료가 부족해 제외한 게임' : 'Skipped due to insufficient data'} · {prepared.skipped.join(', ')}</p>}
                {practice && <details className="text-sm">
                  <summary className="font-bold text-primary">{ko ? '복습 숙제 제안 보기 · 배정되지 않아요' : 'Review suggestion · not assigned'}</summary>
                  <p className="mt-2">{practice}</p>
                </details>}
              </div>
            )}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-caption text-caption text-on-surface-variant">
              {t('curriculum.playlistLabel')}
              {!assembling && academy?.id && profile && <SaveWordStyle scope={personalStyleKey(academy.id, profile.id)} slides={playlist} minutes={prepared?.minutes} />}
            </div>
            {academy?.id && (
              <LessonSlideSorter
                assembling={assembling}
                preparation={prepared?.writes}
                academyId={academy.id}
                classId={formClassId}
                lessonName={name}
                slides={playlist}
                onChange={setPlaylist}
                sentenceList={sentenceLists.find(list => list.id === sentenceListId)}
                wordListId={wordListId}
                wordLists={classWordLists}
                onSaveWordsAsList={(words, listName) => saveWordsAsList(words, listName, false)}
                initialSelectedId={reopenSlideId}
                onPresentFrom={(id) => void handlePresentFrom(id)}
              />
            )}
            {wordListModal && academy?.id && profile && (
              <LessonWordListModal
                academyId={academy.id}
                classId={formClassId}
                teacherId={profile.id}
                list={wordLists.find((wl) => wl.id === wordListModal.listId) ?? null}
                defaultName={t('curriculum.wordListTools.defaultName', { name: name.trim() || t('curriculum.wordListTools.untitled') })}
                onClose={() => setWordListModal(null)}
                onCreated={(list) => {
                  setWordLists((prev) => [list, ...prev]);
                  setWordListId(list.id);
                  setWordListModal({ listId: list.id });
                }}
                onItemsChange={(listId, items) =>
                  setWordLists((prev) => prev.map((wl) => (wl.id === listId ? { ...wl, items } : wl)))
                }
              />
            )}
          </div>

          {dirty && !assembling && <p role="status" className="text-sm font-bold text-primary">{t('lessonUx.unsaved')}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={submitting || assembling || (!!prepared && !playlist.length)}
              onClick={handleSave}
              className="px-5 py-2.5 rounded-full bg-primary text-on-primary hover:bg-primary-container font-label-md text-label-md shadow-sm transition-colors disabled:opacity-50"
            >
              {submitting ? t('curriculum.saving') : t('curriculum.saveSubmit')}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="px-5 py-2.5 rounded-full border border-outline-variant text-on-surface-variant font-label-md text-label-md transition-colors hover:bg-surface-container-low"
            >
              {t('curriculum.cancel')}
            </button>
          </div>
        </div>
      )}

      {shareLesson && academy?.id && (
        <ShareLessonModal
          lesson={shareLesson}
          wordList={wordLists.find((wl) => wl.id === shareLesson.word_list_id) ?? null}
          academyId={academy.id}
          onClose={() => setShareLesson(null)}
        />
      )}
      {copyLesson && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !copying && setCopyLesson(null)}>
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-surface-container-lowest p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="font-title-md text-title-md font-bold text-on-surface">{t('curriculum.copy.title', { name: copyLesson.name })}</h3>
              <p className="mt-1 font-body-md text-body-md text-on-surface-variant">{t('curriculum.copy.desc')}</p>
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {classes.filter((c) => c.id !== (copyLesson.class_id ?? staffClassId)).map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-outline-variant/60 px-3 py-2.5 hover:border-primary">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={copyTargets.includes(c.id)}
                    onChange={(e) => setCopyTargets((prev) => (e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)))}
                  />
                  <span className="font-label-md text-label-md text-on-surface">{c.name}</span>
                </label>
              ))}
              {classes.length <= 1 && <p className="font-caption text-caption text-on-surface-variant">{t('curriculum.copy.noOtherClass')}</p>}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={copying}
                onClick={() => setCopyLesson(null)}
                className="rounded-full border border-outline-variant px-5 py-2.5 font-label-md text-label-md text-on-surface-variant hover:bg-surface-container-low"
              >
                {t('curriculum.cancel')}
              </button>
              <button
                type="button"
                disabled={copying || copyTargets.length === 0}
                onClick={() => void handleCopy()}
                className="flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 font-label-md text-label-md text-on-primary shadow-sm hover:bg-primary-container disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">content_copy</span>
                {copying ? t('curriculum.copy.copying') : t('curriculum.copy.confirm', { count: copyTargets.length })}
              </button>
            </div>
          </div>
        </div>
      )}

      {!loading && lessons.length === 0 && (
        <div className="font-body-md text-body-md text-on-surface-variant">{t('curriculum.noLessons')}</div>
      )}

      {!showForm && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display-lg text-[clamp(1.4rem,2.4vw,1.8rem)] font-black text-deep-navy">{t('curriculum.mineTitle')}</h2>
          <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStyleStartOpen(true)}
            disabled={!staffClassId}
            className="flex min-h-11 items-center gap-2 rounded-full border border-primary px-5 font-label-md text-[15px] font-bold text-primary transition-colors hover:bg-primary-fixed disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden>dashboard_customize</span>
            {t('lessonStyle.startButton')}
          </button>
          <button
            type="button"
            onClick={() => setLibraryOpen(true)}
            disabled={!staffClassId}
            className="flex min-h-11 items-center gap-2 rounded-full bg-primary-fixed px-5 font-label-md text-[15px] font-bold text-primary transition-colors hover:bg-primary-fixed-dim disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden>local_library</span>
            {t('curriculum.browseLibrary')}
            <span className="material-symbols-outlined text-[20px]" aria-hidden>chevron_right</span>
          </button>
          </div>
        </div>
      )}

      {lessons.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <span className="sr-only">{t('curriculum.sort.search')}</span>
            <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-on-surface-variant">search</span>
            <input
              value={lessonQuery}
              onChange={(e) => setLessonQuery(e.target.value)}
              placeholder={t('curriculum.sort.search')}
              className="min-h-11 w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-base outline-none focus:border-primary"
            />
          </label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('curriculum.sort.label')}>
            {LESSON_SORT_KEYS.map((k) => {
              const on = lessonSort.key === k;
              const dir = on ? lessonSort.dir : firstDir(k);
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  aria-label={t('curriculum.sort.aria', { label: t(`curriculum.sort.${k}`), dir: t(`curriculum.sort.${k}_${dir}`) })}
                  onClick={() => {
                    // 같은 버튼을 다시 누르면 방향만 바꾼다
                    const next: LessonSort = on ? { key: k, dir: lessonSort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: firstDir(k) };
                    setLessonSort(next);
                    try {
                      localStorage.setItem(LESSON_SORT_KEY, JSON.stringify(next));
                    } catch {
                      /* 기억 못 해도 정렬은 된다 */
                    }
                  }}
                  className={`flex min-h-11 items-center gap-0.5 rounded-full pl-4 pr-3 font-label-md text-label-md transition-colors ${
                    on ? 'bg-primary-fixed text-primary' : 'border border-outline-variant/60 bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  {t(`curriculum.sort.${k}`)}
                  <span className={`material-symbols-outlined text-[18px] ${on ? '' : 'opacity-30'}`} aria-hidden="true">
                    {dir === 'desc' ? 'arrow_downward' : 'arrow_upward'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {lessons.length > 1 && sortedLessons.length === 0 && (
        <div className="font-body-md text-body-md text-on-surface-variant">{t('curriculum.sort.noMatch')}</div>
      )}

      <div className="lesson-card-grid grid gap-5">
        {sortedLessons.map((lesson) => {
          const wl = wordLists.find((w) => w.id === lesson.word_list_id);
          const classBadge = lesson.class_id
            ? (allClasses ? classes.find(row => row.id === lesson.class_id)?.name : null)
            : t('curriculum.sharedLessonBadge');
          return (
            <div
              key={lesson.id}
              id={`lesson-card-${lesson.id}`}
              tabIndex={highlightedLesson === lesson.id ? -1 : undefined}
              className={`flex flex-col overflow-hidden rounded-[20px] border border-outline-variant bg-white shadow-card ${highlightedLesson === lesson.id ? 'lesson-card-highlight' : ''}`}
            >
              {(() => {
                const cover = lessonCover(lesson);
                return (
                  <div className={`relative flex h-[150px] items-center justify-center overflow-hidden ${cover.tone}`}>
                    {cover.image ? (
                      <img src={cover.image} alt="" aria-hidden loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="material-symbols-outlined text-deep-navy/35" aria-hidden style={{ fontSize: 76, fontVariationSettings: "'FILL' 1" }}>
                        {cover.icon}
                      </span>
                    )}
                    {classBadge && (
                      <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 font-caption text-caption font-bold text-deep-navy">
                        {classBadge}
                      </span>
                    )}
                  </div>
                );
              })()}
              <div className="flex flex-1 flex-col gap-2.5 p-4">
                <div>
                  <h3 className="font-title-md text-[18px] font-extrabold leading-snug text-deep-navy">{lesson.name}</h3>
                  <p className="mt-0.5 font-body-md text-[13px] text-on-surface-variant">
                    {lessonCover(lesson)
                      .tags.slice(0, 3)
                      .map((k) => t(`curriculum.kindTag_${k}`))
                      .join(' · ')}
                    {lesson.level && ` · ${lesson.level}`}
                  </p>
                  {wl && (
                    <p className="mt-0.5 truncate font-body-md text-[13px] text-on-surface-variant">
                      {t('curriculum.wordListLabel')}: {wl.name} ({wl.items.length})
                    </p>
                  )}
                </div>
                {/* 슬라이드 아이콘 줄은 화면만 차지해서(2026-10-05 사용자 피드백) 장 수만 보여 준다.
                    특정 슬라이드부터 발표는 편집 화면의 "이 슬라이드부터 발표"로 한다. */}
                <div className="flex items-center gap-1.5 font-body-md text-[14px] font-semibold text-on-surface-variant">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden>deployed_code</span>
                  {t('curriculum.slideCount', { count: effectiveSlides(lesson).length })}
                </div>
                <div className="lesson-card-actions mt-auto grid grid-cols-[1fr_1fr_48px] gap-2 pt-1">
                  <button
                    type="button"
                    data-tour="present" data-lesson={lesson.id} onClick={() => requestStart(lesson)}
                    className="col-span-3 flex min-h-12 w-full whitespace-nowrap items-center justify-center gap-1.5 rounded-[10px] bg-primary px-3 font-label-md text-[15px] font-bold text-on-primary transition-colors hover:bg-primary-container"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden style={{ fontVariationSettings: "'FILL' 1" }}>play_arrow</span>
                    {t('curriculum.startButton')}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(lesson)}
                    className="flex min-h-12 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-outline-variant px-3 font-label-md text-[15px] font-bold text-primary transition-colors hover:bg-primary-fixed"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden>edit</span>
                    {t('lessonUx.edit')}
                  </button>
                  {homeworkOpen&&<button type="button" onClick={()=>navigate('/homework',{state:{fromLessonId:lesson.id,fromClassId:lesson.class_id??staffClassId}})} className="flex min-h-12 min-w-0 items-center justify-center whitespace-nowrap rounded-[10px] border border-outline-variant bg-white px-2 text-[15px] font-bold text-primary">{t('lessonUx.homework')}</button>}
                  <MoreMenu
                    className="lesson-card-more"
                    triggerLabel={t('lessonUx.more')}
                    items={[
                      { key: 'style', label: t('lessonStyle.saveButton'), icon: 'dashboard_customize', onSelect: () => setStyleSaveLesson(lesson) },
                      { key: 'share', label: t('lessonShare.button'), icon: 'share', onSelect: () => setShareLesson(lesson) },
                      { key: 'copy', label: t('curriculum.copy.button'), icon: 'content_copy', onSelect: () => setCopyLesson(lesson) },
                      { key: 'history', label: t('curriculum.history.button'), icon: 'history', onSelect: () => setHistoryLesson(lesson) },
                      { key: 'delete', label: t('common.delete'), icon: 'delete', danger: true, onSelect: () => void handleDelete(lesson) },
                    ]}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {deletedLessons.length > 0 && (
        <div className="rounded-xl border border-outline-variant/70 bg-surface-container-low/60 px-4 py-3">
          <div className="mb-2 font-label-md text-label-md text-on-surface">{t('curriculum.history.deletedTitle')}</div>
          <ul className="space-y-1.5">
            {deletedLessons.map((rev) => (
              <li key={rev.id} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 font-body-sm text-body-sm text-on-surface">
                  {rev.name || t('curriculum.draft.untitled')}
                  <span className="ml-2 text-on-surface-variant">{new Date(rev.created_at).toLocaleString()}</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void run(async () => {
                      await restoreDeletedLesson(rev);
                      await reload();
                    }, t('curriculum.history.undeleted'))
                  }
                  className="rounded-full border border-primary px-3 py-1 font-label-md text-label-md text-primary"
                >
                  {t('curriculum.history.undelete')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      </>
      )}

      {historyLesson && (
        <LessonHistoryModal
          lesson={historyLesson}
          onClose={() => setHistoryLesson(null)}
          onRestored={() => {
            setHistoryLesson(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}
