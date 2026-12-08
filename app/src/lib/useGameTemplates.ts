import {flushGameTemplateWrites} from './gameTemplateWrites';
import { activityName } from './activityNames';
import { hasAdventureRoundSettings } from './adventureGames';
import { GAME_CATALOG } from './gameCatalog';
import { gamePreparation, isNativeGameReady } from './gamePreparation';
import { guideSample, guideProblem, preparePlayableList } from './gameGuide';
import { DRAFT_EVENT, draftId, isActivityDraft, readActivityDraft, writeActivityDraft, sampleActivityCards, readComposition, legacyActivityInput, rememberSourceUse, ownedQuickSource, type QuickActivitySource } from './quickActivity';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useGameEmbed } from '../context/GameEmbedContext';
import { useGameWorkspace } from '../context/GameWorkspaceContext';
import { isSentenceList, prepareClassroomGame } from './gameWorkspace';
import { wordListToCards } from './gameFromWords';
import { useLessonRunner, usePresenting } from '../context/LessonRunnerContext';
import { useToast } from '../context/ToastContext';
import {
  createGameTemplate,
  createWordList,
  deleteGameTemplate,
  fetchGameTemplateById,
  fetchGameTemplates,
  fetchImportCandidates,
  fetchMyStudentRow,
  fetchStudentsOfAcademy,
  fetchStudentsOfClass,
  fetchWordLists,
  fetchAllWordLists,
  renameGameTemplate,
  updateGameTemplate,
  type ImportCandidate,
} from './api';
import { useClasses } from './useClasses';
import type { FullCardItem, GameItem, GameTemplate, GameTemplateConfig, GameType, WordList } from './types';

export type RosterScope = 'class' | 'academy';

interface OpenState {
  lessonGameContent?: import('./gameFromWords').GameContent | null;
  materialsWords?: FullCardItem[];
  openTemplateId?: string;
  openClassId?: string;
  quickSource?: QuickActivitySource;
}

/**
 * 게임 템플릿(반/학원 공용 목록 + 만들기/이름변경/삭제) 공통 로직.
 * 돌림판·사다리·순서정하기 모두 이 훅으로 반 선택 + 템플릿 CRUD 를 처리하고,
 * 게임 종류별로 다른 부분(초기 항목, config)만 파라미터로 받는다.
 */
export function useGameTemplates(params: {
  gameType: GameType;
  defaultItems: () => GameItem[];
  defaultConfig?: () => GameTemplateConfig;
  /** Optional game-specific demo source; never writes a saved game by itself. */
  sampleCards?: () => FullCardItem[];
  /** 불러올 목록 종류 — 문장 게임은 'sentence'(문장 목록, 066), 나머지는 단어장 */
  listKind?: 'word' | 'sentence' | 'all';
  /** Read after rendering so dedicated editors can report their unapplied local changes. */
  hasPendingSettings?: () => boolean;
}) {
  const { gameType, defaultItems, defaultConfig, listKind = 'word' } = params;
  const { academy, profile, isStaff, session } = useAuth();
  const { notify, run } = useToast();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const presenting = usePresenting();
  const lessonRunner = useLessonRunner();
  /** 커리큘럼 편집 화면 안에 띄워진 경우(게임 슬라이드 상세) — 반·처음 템플릿이 슬라이드에서 온다. */
  const embed = useGameEmbed();
  const preview = embed?.preview;
  const workspace = useGameWorkspace();
  const lessonSlot = workspace && !preview ? embed?.slideId : undefined;
  const embedRef = useRef(embed);
  embedRef.current = embed;
  /** "다른 게임으로 열기"·워크시트 다리·커리큘럼 발표에서 넘어온 템플릿 — 이게 있으면 이전 선택보다
   * 우선해서 연다. */
  const openTemplateIdRef = useRef(embed ? embed.templateId : (location.state as OpenState | null)?.openTemplateId);

  const {
    classes,
    selectedId: staffClassId,
    select: selectClass,
    reorder: reorderClasses,
    loading: classesLoading,
    error: classesError,
    reload: reloadClasses,
  } = useClasses(preview ? undefined : academy?.id);
  // 반 목록을 못 불러왔으면(잠깐 끊김) 한 번 더 — 그대로 두면 "등록된 반이 없습니다"로 잘못 보인다.
  const classesRetried = useRef(false);
  useEffect(() => {
    if (classesError && !classesRetried.current) {
      classesRetried.current = true;
      const id = window.setTimeout(() => void reloadClasses(), 1500);
      return () => window.clearTimeout(id);
    }
  }, [classesError, reloadClasses]);
  /** 정말로 반이 하나도 없을 때만 true — 불러오는 중이거나, 수업 편집 화면(반이 레슨 반으로 정해짐)에선 false. */
  const noClasses = !workspace && !embed && !presenting && isStaff && !classesLoading && !classesError && classes.length === 0;
  const [studentClassId, setStudentClassId] = useState<string | null>(null);
  const [studentClassName, setStudentClassName] = useState('');

  useEffect(() => {
    if (preview || isStaff || !session?.user.id) return;
    fetchMyStudentRow(session.user.id)
      .then((s) => setStudentClassId(s?.class_id ?? null))
      .catch((err) => notify(err instanceof Error ? err.message : String(err), 'error'));
  }, [preview, isStaff, session?.user.id, notify]);

  useEffect(() => {
    if (isStaff) return;
    const cls = classes.find((c) => c.id === studentClassId);
    setStudentClassName(cls?.name ?? '');
  }, [isStaff, classes, studentClassId]);

  const [withoutClass, setWithoutClass] = useState(true);
  const [lessonClass, setLessonClass] = useState<string | null | undefined>(undefined);
  const chooseClass = (id: string) => {
    if (lessonSlot) { setLessonClass(id || null); return; }
    setWithoutClass(!id);
    if (id) selectClass(id);
  };
  const classId = preview ? null : lessonSlot ? (lessonClass === undefined ? embed?.classId ?? null : lessonClass) : embed ? (embed.classId ?? staffClassId)
    : presenting && isStaff ? (location.state as OpenState | null)?.openClassId ?? lessonRunner.runner?.classId ?? null
    : workspace && isStaff && withoutClass ? null : isStaff ? staffClassId : studentClassId;

  // 참가자를 매번 직접 입력하지 않도록, 이 반/학원 전체 학생 명단을 게임 항목 후보로 불러온다.
  const [rosterScope, setRosterScope] = useState<RosterScope>('class');
  const [roster, setRoster] = useState<GameItem[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setRoster([]);
    if (preview || !academy?.id || !classId) {
      setRoster([]);
      return;
    }
    setRosterLoading(true);
    const fetcher = rosterScope === 'academy' ? fetchStudentsOfAcademy(academy.id) : fetchStudentsOfClass(classId);
    fetcher
      .then((students) => { if (active) setRoster(students.map((s) => ({ id: s.id, label: s.name }))); })
      .catch((err) => notify(err instanceof Error ? err.message : String(err), 'error'))
      .finally(() => { if (active) setRosterLoading(false); });
    return () => { active = false; };
  }, [preview, academy?.id, classId, rosterScope, notify]);

  // 선생님이 이 반/학원에 만들어둔 단어장 목록 — WordListPicker 가 그대로 보여준다.
  const [wordLists, setWordLists] = useState<WordList[]>([]);
  const [allWordLists, setAllWordLists] = useState<WordList[]>([]);
  const [wordListsLoading, setWordListsLoading] = useState(false);
  const listSequence = useRef(0);

  const standalone = !!workspace && (!embed || !!lessonSlot) && !presenting;
  const reloadWordLists = useCallback(async () => {
    const sequence = ++listSequence.current;
    setAllWordLists([]); setWordLists([]);
    if (preview || !academy?.id) {
      setWordLists([]);
      return;
    }
    setWordListsLoading(true);
    try {
      const lists = standalone ? await fetchAllWordLists(academy.id, 'all') : await fetchWordLists(academy.id, classId || '', 'all');
      if (sequence !== listSequence.current) return;
      setAllWordLists(lists);
      setWordLists(listKind === 'all' ? lists : lists.filter((list) => (list.kind || 'word') === listKind));
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      if (sequence === listSequence.current) setWordListsLoading(false);
    }
  }, [preview, academy?.id, classId, notify, listKind, standalone]);

  useEffect(() => {
    void reloadWordLists();
  }, [reloadWordLists]);

  const [templates, setTemplates] = useState<GameTemplate[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Saving records a destination; it must not select a new runtime or reset a running game.
  const savedTargets=useRef(new Map<string,string>());
  const [loading, setLoading] = useState(true);
  const [loadedWorkspaceKey, setLoadedWorkspaceKey] = useState('');
  const loadSequence = useRef(0);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newName, setNewName] = useState('');
  const [newScope, setNewScope] = useState<'class' | 'academy'>('class');

  const temporary = isStaff && !!workspace && !embed && !presenting;
  const temporaryId = session?.user.id && academy?.id ? draftId(session.user.id, academy.id, gameType, lessonSlot) : '';
  const lessonDraft = useRef<string | null>(null);
  const lessonSnapshot = useRef<string | null>(null);
  const lessonSaveLock = useRef(false);
  function makeDraft(source?: OpenState['quickSource']): GameTemplate {
    const kind = source?.kind || (listKind === 'sentence' ? 'sentence' : 'word');
    const cards = source?.cards || params.sampleCards?.() || sampleActivityCards(kind);
    const content = !source && gamePreparation(gameType).dedicated ? null : prepareClassroomGame(gameType, cards, kind);
    // Keep an incompatible source intact so preparation can explain what is missing.
    // Never replace it with an unrelated restored draft or sample.
    if (source?.id && session?.user.id && academy?.id) rememberSourceUse(session.user.id, academy.id, source.id);
    const now = new Date().toISOString();
    return { id: `${temporaryId}:${crypto.randomUUID()}`, academy_id: academy!.id, class_id: null, game_type: gameType,
      name: source?.name || t('quick.sampleTitle'), created_by: profile?.id || null, created_at: now, updated_at: now,
      items: content?.items || (source ? cards.map(card=>({id:card.id,label:card.word})) : defaultItems()), config: { ...defaultConfig?.(), ...content?.config,
        ...((content || source) ? { classroomSource: { id: source?.id || 'temporary', name: source?.name || t('quick.sampleTitle'), kind, version: '', cards: structuredClone(cards) } } : {}) } };
  }
  function chooseDraft(draft: GameTemplate) {
    if (lessonSlot) lessonDraft.current = draft.id;
    writeActivityDraft(draft);
    setTemplates(old => [draft, ...old.filter(row => !isActivityDraft(row.id))]);
    setSelectedId(draft.id);
  }
  function selectTemplate(id:string|null){
    const row=templates.find(row=>row.id===id);
    if (lessonSlot && row && !isActivityDraft(row.id)) {
      lessonSnapshot.current = null;
      chooseDraft({...structuredClone(row),id:`${temporaryId}:${crypto.randomUUID()}`,config:{...structuredClone(row.config),editingTemplateId:row.id}});
      embedRef.current?.onSelect(row.id);
    }
    else if(temporary&&row&&!isActivityDraft(row.id))chooseDraft({...structuredClone(row),id:`${temporaryId}:${crypto.randomUUID()}`,config:{...structuredClone(row.config),editingTemplateId:row.id}});
    else setSelectedId(id);
  }
  useEffect(() => {
    const sync = (event: Event) => {
      if ((event as CustomEvent).detail !== temporaryId) return;
      const draft = readActivityDraft(temporaryId);
      if (draft) setTemplates(old => old.map(row => row.id === draft.id ? draft : row));
    };
    window.addEventListener(DRAFT_EVENT, sync);
    return () => window.removeEventListener(DRAFT_EVENT, sync);
  }, [temporaryId]);

  // Factories passed by game pages are often inline. Read their latest values
  // without restarting the network load on every game edit.
  const draftFactory = useRef(makeDraft); draftFactory.current = makeDraft;
  const gameDefaults = useRef(defaultConfig); gameDefaults.current = defaultConfig;
  const routeState = useRef(location.state); routeState.current = location.state;
  const consumedSource = useRef('');
  const lessonDraftId = `activity-draft:lesson:${location.key}`;
  function applyPresentationContent(content: Pick<GameTemplate, 'items' | 'config'>, name?: string) {
    if (!selected || lessonRunner.runner?.view) throw new Error(t('flow.actionFailed'));
    const next = { ...selected, ...structuredClone(content), id: lessonDraftId, name: name || selected.name };
    chooseDraft(next);
    return next;
  }
  const workspaceKey = `${classId}:${gameType}:${presenting ? location.key : ''}`;
  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    if (preview || !academy?.id || (!classId && !temporary && !embedRef.current && !presenting)) {
      setTemplates([]);
      setLoadedWorkspaceKey(workspaceKey);
      setLoading(false);
      return;
    }
    setLoading(true);
    const state = routeState.current as OpenState | null;
    const linkedId = embedRef.current ? embedRef.current.templateId : presenting ? state?.openTemplateId : undefined;
    try {
      let rows = await fetchGameTemplates(academy.id, classId || '', gameType);
      // A lesson's saved game can be outside the class's template list but still in the academy.
      if (isStaff && linkedId && !rows.some(row => row.id === linkedId)) {
        const linked = await fetchGameTemplateById(linkedId);
        if (linked?.academy_id !== academy.id || linked.game_type !== gameType) throw new Error(t('quick.failed'));
        rows = [...rows, linked];
      }
      if (sequence !== loadSequence.current) return;
      const source = ownedQuickSource(state?.quickSource, session?.user.id, academy?.id);
      const hasNewSource = !!source && consumedSource.current !== location.key;
      const openId = openTemplateIdRef.current;
      const opened=rows.find(row=>row.id===openId);
      if (presenting) {
        const content = state?.lessonGameContent;
        const saved = rows.find(row => row.id === state?.openTemplateId);
        const grammarId = content?.config?.grammarId;
        const pinned = saved && (!grammarId || saved.config.grammarId === grammarId) ? saved : null;
        const draft: GameTemplate | null = !pinned && content ? {
          id: lessonDraftId, academy_id: academy.id, class_id: classId, game_type: gameType,
          name: content.config?.classroomSource?.name || content.items[0]?.label || '',
          created_by: null, created_at: '', updated_at: '', items: content.items,
          config: { ...gameDefaults.current?.(), ...content.config },
        } : null;
        if (draft) writeActivityDraft(draft, false);
        setTemplates(draft ? [draft, ...rows] : rows);
        setSelectedId(pinned?.id ?? draft?.id ?? null);
        return;
      }
      if (lessonSlot && temporaryId && embedRef.current) {
        const editing = embedRef.current;
        const linked = rows.find(row => row.id === linkedId);
        const restored = lessonDraft.current ? readActivityDraft(lessonDraft.current) : null;
        const initial = editing.initialContent;
        const draft = restored ?? (linked && !editing.inheritedGrammar
          ? {...structuredClone(linked),id:`${temporaryId}:${crypto.randomUUID()}`,config:{...structuredClone(linked.config),editingTemplateId:linked.id}}
          : {...draftFactory.current(), ...(initial ? {
            name: editing.title || linked?.name || t('quick.sampleTitle'), items: initial.items,
            config: { ...gameDefaults.current?.(), ...linked?.config, ...initial.config },
          } : {})});
        lessonDraft.current = draft.id;
        writeActivityDraft(draft, false);
        setTemplates([draft, ...rows]);
        setSelectedId(draft.id);
        return;
      }
      const draft = temporary && temporaryId ? (opened?{...structuredClone(opened),id:`${temporaryId}:${crypto.randomUUID()}`,config:{...structuredClone(opened.config),editingTemplateId:opened.id}}:hasNewSource ? draftFactory.current(source) : readActivityDraft(temporaryId) || draftFactory.current()) : null;
      consumedSource.current = location.key;
      if (draft) writeActivityDraft(draft);
      setTemplates(draft ? [draft, ...rows] : rows);
      // 한 번 반영한 openTemplateId 는 비워서, 나중에 선생님이 다른 템플릿을 고른 뒤 목록을 다시
      // 불러와도 선택이 도로 튀지 않게 한다.
      const openFound = !!openId && rows.some((r) => r.id === openId);
      if (openFound) openTemplateIdRef.current = undefined;
      setSelectedId((prev) => {
        if (openFound) return draft?.id ?? openId as string;
        if (hasNewSource && draft) return draft.id;
        if (prev && rows.some((r) => r.id === prev)) return prev;
        return draft?.id ?? (embedRef.current ? null : rows[0]?.id ?? null);
      });
    } catch (err) {
      if (sequence !== loadSequence.current) return;
      if (presenting) {
        setTemplates([]);
        setSelectedId(null);
      } else if (linkedId) {
        setTemplates([]);
      }
      if (temporary && temporaryId) chooseDraft(readActivityDraft(temporaryId) || draftFactory.current());
      notify(linkedId ? t('quick.failed') : err instanceof Error ? err.message : String(err), 'error');
    } finally {
      if (sequence === loadSequence.current) { setLoadedWorkspaceKey(workspaceKey); setLoading(false); }
    }
  }, [preview, academy?.id, session?.user.id, classId, gameType, notify, temporary, temporaryId, lessonSlot, location.key, presenting, lessonDraftId, workspaceKey, isStaff, t]);

  useEffect(() => {
    void load();
  }, [load]);

  // 같은 게임이 연속 슬라이드면 페이지가 다시 마운트되지 않아 위 ref 가 첫 값에 머문다 — 이동할
  // 때마다(location.key) 다시 읽고, 그 템플릿이 이미 불러온 목록에 있으면 바로 고른다. 레슨의 반이
  // 지금 보고 있는 반과 다르면 반부터 맞춘다(그러면 load 가 그 반 목록으로 다시 돈다).
  useEffect(() => {
    if (embedRef.current) return; // 편집 화면 안에서는 주소가 커리큘럼 페이지라 읽을 게 없다.
    const state = location.state as OpenState | null;
    openTemplateIdRef.current = state?.openTemplateId;
    if (presenting) return;
    if (isStaff && state?.openClassId) chooseClass(state.openClassId);
    const openId = state?.openTemplateId;
    if (openId && templates.some((r) => r.id === openId)) {
      openTemplateIdRef.current = undefined;
      setSelectedId(openId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // 편집 화면 안: 선생님이 고른(또는 새로 만든) 템플릿을 슬라이드의 "발표 때 열 내용"으로 되돌려 준다.
  const reportedRef = useRef<string | null | undefined>(embed?.templateId);
  const initialSelectionReported=useRef(false);
  useEffect(() => {
    if (!embedRef.current || lessonSlot || preview || loading) return;
    if(!initialSelectionReported.current){initialSelectionReported.current=true;reportedRef.current=selectedId;return;}
    if (selectedId === (reportedRef.current ?? null)) return;
    reportedRef.current = selectedId;
    embedRef.current.onSelect(selectedId);
  }, [lessonSlot, loading, preview, selectedId]);

  const previewFactory = useRef({ defaultItems, defaultConfig });
  previewFactory.current = { defaultItems, defaultConfig };
  const previewTemplate = useMemo<GameTemplate | null>(() => {
    if (!preview) return null;
    const defaults = previewFactory.current;
    const template: GameTemplate = {
      id: 'lesson-activity-preview', academy_id: '', class_id: null, game_type: gameType,
      name: preview.title, created_by: null, created_at: '', updated_at: '',
      items: defaults.defaultItems(), config: defaults.defaultConfig?.() ?? {},
    };
    if (preview.content) return { ...template, items: preview.content.items, config: { ...template.config, ...preview.content.config } };
    return { ...template, ...guideSample(gameType, template) };
  }, [gameType, preview]);
  const selected = previewTemplate ?? templates.find((t) => t.id === selectedId) ?? null;

  async function saveLessonContent(content: {items: GameItem[]; config: GameTemplateConfig}, name?: string) {
    const editing = embedRef.current;
    if (!editing || !lessonSlot || !selected || !academy || !profile || lessonSaveLock.current) throw new Error(t('flow.actionFailed'));
    const config = { ...structuredClone(content.config), lessonSnapshot: true };
    delete config.editingTemplateId;
    const items = structuredClone(content.items);
    const fingerprint = JSON.stringify({items, config});
    if (lessonSnapshot.current === fingerprint) return readActivityDraft(lessonDraft.current ?? selected.id) ?? selected;
    const title = name || selected.name || editing.title || t('flow.defaultActivity');
    lessonSaveLock.current = true;
    try {
      // A saved version may still be used by a duplicated slide or the last saved lesson.
      const saved = await createGameTemplate({academyId: academy.id, classId: editing.classId, gameType, name: title, items, config, teacherId: profile.id});
      if (embedRef.current?.slideId !== editing.slideId) return selected;
      lessonSnapshot.current = fingerprint;
      const next = { ...selected, id: `${temporaryId}:${crypto.randomUUID()}`, name: title, items, config };
      chooseDraft(next);
      const detectiveSource = config.adventure?.detectiveSource;
      const sourceId = gameType === 'ladder' && config.ladderMode === 'study'
        ? config.ladderStudy?.listId
        : config.classroomSource?.id ?? (gameType === 'ladder' ? config.gameMaterialId : undefined) ?? (detectiveSource?.kind !== 'default' ? detectiveSource?.listId : undefined) ?? selected.config.classroomSource?.id;
      const sourceListId = allWordLists.find(list => list.id === sourceId)?.id;
      editing.onSelect(saved.id, { sourceListId });
      return next;
    } finally {
      lessonSaveLock.current = false;
    }
  }

  /** Applying a new lesson game's configuration must also create its saved reference. */
  async function persistConfig(config: GameTemplateConfig, name?: string): Promise<GameTemplate | null> {
    if (lessonSlot && selected) return saveLessonContent({items: selected.items, config}, name);
    if(temporary&&selected){
      const current=isActivityDraft(selected.id)?readActivityDraft(selected.id)||selected:selected;
      const next={...current,id:`${temporaryId}:${crypto.randomUUID()}`,config:{...config,...(isActivityDraft(selected.id)?{editingTemplateId:savedTargets.current.get(selected.id)||current.config.editingTemplateId}:{editingTemplateId:selected.id})}};
      chooseDraft(next);return next;
    }
    if (selected) {
      await updateGameTemplate(selected.id, { config });
      const next = { ...selected, config };
      setTemplates(rows => rows.map(row => row.id === next.id ? next : row));
      return next;
    }
    if (!embed) return null; // Standalone preview stays temporary until explicitly saved.
    if (!academy?.id || !profile) throw new Error(t('flow.actionFailed'));
    const next = await createGameTemplate({
      academyId: academy.id, classId, gameType, teacherId: profile.id,
      name: name || t(GAME_CATALOG.find(game => game.type === gameType)?.nameKey || 'flow.defaultActivity'),
      items: defaultItems(), config,
    });
    setTemplates(rows => [...rows, next]);
    setSelectedId(next.id);
    return next;
  }

  /** explicitName을 주면(인라인 편집 등) prompt() 없이 그 값으로 바로 바꾼다. 안 주면 기존처럼 prompt로 물어본다. */
  async function handleRename(explicitName?: string) {
    if (!selected) return;
    const next = explicitName ?? prompt(t('gameAdmin.renamePrompt'), selected.name);
    if (!next?.trim() || next.trim() === selected.name) return;
    const ok = await run(() => renameGameTemplate(selected.id, next.trim()), t('gameAdmin.renamedToast'));
    if (ok) setTemplates((prev) => prev.map((tpl) => (tpl.id === selected.id ? { ...tpl, name: next.trim() } : tpl)));
  }

  /** 확인은 화면(저장/불러오기 패널)에서 이미 받았으니 바로 지운다 */
  async function removeTemplateNow(id: string) {
    const ok = await run(() => deleteGameTemplate(id), t('gameAdmin.deletedToast'));
    if (ok) {
      setSelectedId((prev) => (prev === id ? null : prev));
      await load();
    }
  }

  /** id 를 안 주면 현재 선택된 템플릿을 지운다 — 목록 칩의 개별 삭제 버튼은 id 를 직접 넘긴다. */
  const deleteArmed = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  async function handleDeleteTemplate(id?: string) {
    const target = id ? templates.find((tpl) => tpl.id === id) : selected;
    if (!target) return;
    if (isActivityDraft(target.id)) { chooseDraft(makeDraft()); return; }
    // window.confirm 은 앱 안 브라우저·태블릿에서 막히거나 뜨지 않아 "눌러도 안 지워진다"가 됐다 — 같은 항목을 4초 안에 한 번 더 누르면 지운다.
    if (deleteArmed.current?.id !== target.id) {
      if (deleteArmed.current) clearTimeout(deleteArmed.current.timer);
      deleteArmed.current = { id: target.id, timer: setTimeout(() => { deleteArmed.current = null; }, 4000) };
      notify(`"${target.name}" — 지우려면 ✕를 한 번 더 눌러 주세요.`);
      return;
    }
    clearTimeout(deleteArmed.current.timer);
    deleteArmed.current = null;
    const ok = await run(() => deleteGameTemplate(target.id), t('gameAdmin.deletedToast'));
    if (ok) {
      setSelectedId((prev) => (prev === target.id ? null : prev));
      await load();
    }
  }

  /** explicitName을 주면(이름 입력 없이 바로 만들기 등) newName 상태와 무관하게 그 이름으로 만든다. */
  const createLock = useRef(false);
  async function handleCreate(explicitName?: string, automaticStarter = false) {
    if (!academy?.id || !profile || createLock.current) return false;
    createLock.current = true;
    const name = activityName(explicitName ?? newName, t(GAME_CATALOG.find(game => game.type === gameType)?.nameKey || 'flow.defaultActivity'), templates.filter(row=>!isActivityDraft(row.id)).map(row=>row.name));
    setSubmitting(true);
    const ok = await run(async () => {
      const tpl = await createGameTemplate({
        academyId: academy.id,
        classId: newScope === 'class' ? classId : null,
        automaticStarter,
        gameType,
        name,
        items: selected && isActivityDraft(selected.id) ? structuredClone(selected.items) : defaultItems(),
        config: selected && isActivityDraft(selected.id) ? {...structuredClone(selected.config),lessonSnapshot:undefined} : defaultConfig?.() ?? {},
        teacherId: profile.id,
      });
      setTemplates((prev) => [...prev, tpl]);
      setSelectedId(tpl.id);
    }, t('gameAdmin.createdToast'));
    createLock.current = false;
    setSubmitting(false);
    if (ok) {
      setNewName('');
      setNewScope('class');
      setShowCreateForm(false);
    }
    return ok;
  }

  const scopeLabel = (tpl: GameTemplate) => (tpl.class_id ? t('gameAdmin.scopeClass') : t('gameAdmin.scopeAcademy'));

  // "다른 반에서 가져오기" 후보 — 같은 게임 종류를 쓰는 다른 반의 템플릿 목록.
  const [importCandidates, setImportCandidates] = useState<ImportCandidate[]>([]);

  useEffect(() => {
    if (!academy?.id || !classId) {
      setImportCandidates([]);
      return;
    }
    fetchImportCandidates(academy.id, gameType, classId)
      .then(setImportCandidates)
      .catch((err) => notify(err instanceof Error ? err.message : String(err), 'error'));
  }, [academy?.id, classId, gameType, notify]);

  /**
   * 다른 반의 템플릿을 지금 반으로 복사해서 새 템플릿을 만든다.
   * mode: 'keep' 이면 항목을 그대로, 'roster' 면 지금 반의 실제 학생 명단으로 바꿔치기한다.
   */
  async function importFromClass(sourceTemplateId: string, mode: 'keep' | 'roster') {
    if (!academy?.id || !profile || !classId) return;
    try {
      const source = await fetchGameTemplateById(sourceTemplateId);
      let items = source.items;
      if (mode === 'roster') {
        const students = await fetchStudentsOfClass(classId);
        items = students.map((s) => ({ id: crypto.randomUUID(), label: s.name }));
      }
      const tpl = await createGameTemplate({
        academyId: academy.id,
        classId,
        gameType,
        name: source.name,
        items,
        config: source.config,
        teacherId: profile.id,
      });
      setTemplates((prev) => [...prev, tpl]);
      setSelectedId(tpl.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  /** 지금 선택된 템플릿의 항목 리스트를 그대로, 다른 게임 종류의 새 템플릿으로 만들고 그 페이지로 이동한다. */
  async function openInOtherGame(targetType: GameType) {
    if (temporary && classroomSource) { await switchClassroomGame(targetType); return; }
    if (!academy?.id || !profile || !selected) return;
    const carried: GameTemplateConfig = {};
    if (selected.config.music) carried.music = selected.config.music;
    if (selected.config.resultSound) carried.resultSound = selected.config.resultSound;
    try {
      const tpl = await createGameTemplate({
        academyId: academy.id,
        classId: selected.class_id,
        gameType: targetType,
        name: selected.name,
        items: selected.items,
        config: carried,
        teacherId: profile.id,
      });
      navigate(`/games/${targetType}`, { state: { openTemplateId: tpl.id } });
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  async function useClassroomList(list: WordList) {
    if (presenting && lessonRunner.runner?.view) throw new Error('stop_shared_view_first');
    const content = preparePlayableList(gameType, list);
    if (!content) throw new Error('incompatible_content');
    const kind = isSentenceList(list) ? 'sentence' : 'word';
    if (lessonSlot || presenting) {
      const config: GameTemplateConfig = {...defaultConfig?.(), ...selected?.config, ...content.config,
        classroomSource:{id:list.id,name:list.name,kind,version:list.updated_at,cards:wordListToCards(list)}};
      if (hasAdventureRoundSettings(gameType) && config.adventure && selected?.config.adventure) {
        config.adventure = { ...config.adventure, count: selected.config.adventure.count };
      }
      const next = presenting ? applyPresentationContent({ items: content.items, config }, list.name)
        : await saveLessonContent({ items: content.items, config }, list.name);
      return next.id;
    }
    if (temporary) {
      const draft = makeDraft({ cards: wordListToCards(list), kind, name: list.name, id: list.id });
      if (gameType === 'wordhoops') draft.config.hoopsMode = selected?.config.hoopsMode ?? draft.config.hoopsMode;
      if (gameType === 'tugofwar') draft.config.tugMode = selected?.config.tugMode ?? draft.config.tugMode;
      if (hasAdventureRoundSettings(gameType) && draft.config.adventure && selected?.config.adventure) {
        draft.config.adventure.count = selected.config.adventure.count;
      }
      if (gameType === 'twodice') {
        draft.config.twoDiceSize = selected?.config.twoDiceSize;
        draft.config.twoDiceTeams = selected?.config.twoDiceTeams;
        draft.config.twoDiceMode = selected?.config.twoDiceMode;
        draft.config.twoDiceRounds = selected?.config.twoDiceRounds;
      }
      if (gameType !== 'twodice' && selected?.config.pictureWordMode) {
        draft.config.pictureWordMode = true;
        draft.config.pictureWordListId = list.id;
      }
      if ((draft.config.pictureWordMode || draft.config.hoopsMode === 'picture' || draft.config.tugMode === 'picture') && !isNativeGameReady(draft)) {
        throw new Error(t('gameWordHoops.pictureNeedsList'));
      }
      chooseDraft(draft);
      return draft.id;
    }
    if (!academy?.id || !profile || !classId) throw new Error('no_class');
    const existing = templates.find((tpl) => tpl.class_id === classId && tpl.config.classroomSource?.id === list.id && tpl.config.classroomSource.version === list.updated_at);
    if (existing) { setSelectedId(existing.id); return existing.id; }
    const tpl = await createGameTemplate({ academyId: academy.id, classId, gameType, name: list.name, teacherId: profile.id,
      items: content.items, config: { ...defaultConfig?.(), ...content.config, classroomSource: { id: list.id, name: list.name, kind, version: list.updated_at, cards: wordListToCards(list) } } });
    // A late response from a previously selected class must not replace the current class's screen.
    if (workspaceClass.current !== classId) return;
    setTemplates((prev) => [...prev, tpl]); setSelectedId(tpl.id);
    return tpl.id;
  }
  const workspaceClass = useRef(classId); workspaceClass.current = classId;
  const lessonCards = (location.state as OpenState | null)?.materialsWords;
  const inferredSource = useMemo(() => {
    if (!selected || selected.config.classroomSource) return undefined;
    const pairs = selected.config.pairs || selected.config.flashcards;
    const cards: FullCardItem[] = pairs ? pairs.map(pair => ({ id: pair.id, word: pair.left, meaning: pair.right, imageUrl: null }))
      : (gameType === 'bomb' ? selected.config.words || [] : selected.items).filter(item => item.label.trim()).map(item => ({ id: item.id, word: item.label, meaning: '', imageUrl: null }));
    return cards.length ? { id: `activity:${selected.id}`, name: selected.name, kind: (gameType === 'unscramble' || gameType === 'sentencesplash' ? 'sentence' : 'word') as 'word' | 'sentence', version: selected.updated_at, cards } : undefined;
  }, [selected, gameType]);
  const classroomSource = selected?.config.classroomSource || (lessonCards?.length ? { id: `lesson:${lessonRunner.runner?.lessonId}`, name: lessonRunner.runner?.lessonName || '수업 자료', kind: (lessonCards.every((c) => c.word.trim().split(/\s+/).length >= 2) ? 'sentence' : 'word') as 'word'|'sentence', version: '', cards: lessonCards } : undefined) || inferredSource;
  const teamKey = ({ fourclues: 'clueTeams', catchsentence: 'catchTeams', lastbox: 'boxTeams', mysterybox: 'boxTeams', treasuredig: 'digTeams', shufflefind:'shuffleTeams',telepathy:'telepathyTeams',saveorgive:'saveOrGiveTeamCount' } as Partial<Record<GameType, 'clueTeams'|'catchTeams'|'boxTeams'|'digTeams'|'shuffleTeams'|'telepathyTeams'|'saveOrGiveTeamCount'>>)[gameType];
  async function configureTeams(count: number) {
    if (presenting && lessonRunner.runner?.view) throw new Error('stop_shared_view_first');
    if (!teamKey || !academy?.id || !profile) return;
    if (presenting && selected) {
      applyPresentationContent({ items: selected.items, config: { ...selected.config, [teamKey]: count } });
      return;
    }
    if (lessonSlot && selected) {
      await saveLessonContent({items: selected.items, config: {...selected.config, [teamKey]: count}});
      return;
    }
    if (temporary && selected && isActivityDraft(selected.id)) { chooseDraft({ ...selected, config: { ...selected.config, [teamKey]: count } }); return; }
    if (!classId) return;
    const config = { ...(selected?.config || defaultConfig?.() || {}), [teamKey]: count };
    if (selected) {
      const { updateGameTemplate } = await import('./api');
      await updateGameTemplate(selected.id, { config });
      setTemplates((old) => old.map((tpl) => tpl.id === selected.id ? { ...tpl, config } : tpl));
    } else {
      const tpl = await createGameTemplate({ academyId:academy.id,classId,gameType,name:'이번 수업',items:defaultItems(),config,teacherId:profile.id });
      setTemplates((old) => [...old,tpl]); setSelectedId(tpl.id);
    }
  }
  async function switchClassroomGame(targetType: GameType) {
    if (presenting && lessonRunner.runner?.view) throw new Error('stop_shared_view_first');
    if (temporary && classroomSource) {
      if (!prepareClassroomGame(targetType, classroomSource.cards, classroomSource.kind)) throw new Error('incompatible_content');
      navigate(`/games/${targetType}`, { state: { quickSource: { ownerId: session?.user.id, academyId: academy?.id, cards: classroomSource.cards, kind: classroomSource.kind, name: classroomSource.name, id: classroomSource.id } } }); return;
    }
    if (!academy?.id || !profile || !classroomSource || !classId) throw new Error('no_source');
    const source = classroomSource;
    const content = prepareClassroomGame(targetType, source.cards, source.kind);
    if (!content) throw new Error('incompatible_content');
    const tpl = await createGameTemplate({ academyId: academy.id, classId, gameType: targetType, name: source.name, teacherId: profile.id, items: content.items, config: { ...content.config, classroomSource: structuredClone(source) } });
    if (workspaceClass.current === classId) {
      const state = { openTemplateId: tpl.id, openClassId: classId, materialsWords: source.cards };
      if (presenting) lessonRunner.replaceGame(targetType, tpl.id, state);
      else navigate(`/games/${targetType}`, { state });
    }
  }
  async function beginMaterial(kind: 'word' | 'sentence') {
    if ((!temporary && !lessonSlot) || !temporaryId) return;
    const recovered = readComposition(temporaryId, kind);
    if (recovered) { chooseDraft(recovered); return; }
    const draft = makeDraft();
    const legacy = session?.user.id && academy?.id ? legacyActivityInput(session.user.id, academy.id, kind) : null;
    const restored = legacy && prepareClassroomGame(gameType, legacy, kind);
    if (legacy && restored) { chooseDraft({ ...draft, items: restored.items, config: { ...defaultConfig?.(), ...restored.config, classroomSource:{ id:'composition', name:t(kind==='sentence'?'flow.newSentences':'flow.newWords'), kind, version:'',cards:legacy } } }); return; }
    chooseDraft({ ...draft, name: t(kind === 'sentence' ? 'flow.newSentences' : 'flow.newWords'), items: [],
      config: { ...defaultConfig?.(), pairs: [], flashcards: [], questions: [], statements: [], groups: [], typeAnswerEntries: [], imageQuizItems: [], liveQuestions: [],
        classroomSource: { id: 'composition', name: t(kind === 'sentence' ? 'flow.newSentences' : 'flow.newWords'), kind, version: '', cards: [] } } });
  }
  const materialSaveLock = useRef(false);
  const activeOwner = useRef(''); activeOwner.current = `${session?.user.id}:${academy?.id}`;
  async function saveMaterial(name: string) {
    if (materialSaveLock.current || !academy || !profile || !selected) throw new Error('invalid_material');
    materialSaveLock.current = true;
    const ownerAtStart = activeOwner.current;
    try {
      const current = isActivityDraft(selected.id) ? readActivityDraft(selected.id) || selected : selected;
      const source = current.config.classroomSource || classroomSource;
      if (!source?.cards.length || !prepareClassroomGame(gameType, source.cards, source.kind)) throw new Error('invalid_content');
      const list = await createWordList({ academyId: academy.id, teacherId: profile.id, classId: null, name: activityName(name,t(source.kind==='sentence'?'flow.defaultSentences':'flow.defaultWords'),allWordLists.map(list=>list.name)), kind: source.kind,
        items: source.cards.map(card => ({ id: card.id, word: card.word, meaning: card.meaning, image_url: card.imageUrl, category: card.category || null, partOfSpeech: card.partOfSpeech, patternMarked: card.patternMarked })) });
      if (activeOwner.current !== ownerAtStart) throw new Error('owner_changed');
      rememberSourceUse(session!.user.id, academy.id, list.id);
      setAllWordLists(old => [list, ...old.filter(row => row.id !== list.id)]);
      if (isActivityDraft(current.id)) chooseDraft({ ...current, config: { ...current.config, classroomSource: { ...source, id: list.id, name: list.name, version: list.updated_at } } });
    } finally { materialSaveLock.current = false; }
  }
  // Refresh action closures each render. publish compares data identities before updating its state.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (preview || !workspace || !isStaff) return;
    workspace.publish({ settingsPending:!!params.hasPendingSettings?.(), gameType, classId, sharedView:presenting && !!lessonRunner.runner?.view, academyId: academy?.id || '', classes, roster, lists: allWordLists, templates, selected, loading: loading || loadedWorkspaceKey !== workspaceKey,
      applyGuide: async (content) => {
        if (presenting) return applyPresentationContent(content).id;
        if (lessonSlot) return (await saveLessonContent(content)).id;
        if (!temporary || !selected) throw new Error('guide_not_available');
        const draft = isActivityDraft(selected.id) ? readActivityDraft(selected.id)||selected : {...makeDraft(),name:selected.name,class_id:selected.class_id};
        // Native editors synchronize their local question state on selection changes.
        // A fresh revision ID applies guided content without remounting the workspace.
        const next = { ...draft, id:`${temporaryId}:${crypto.randomUUID()}`, items: structuredClone(content.items), config: {...structuredClone(content.config),editingTemplateId:!isActivityDraft(selected.id)?selected.id:savedTargets.current.get(selected.id)||selected.config.editingTemplateId} };
        chooseDraft(next);
        return next.id;
      },
      sampleGuide: async () => {
        if (!temporary && !lessonSlot) throw new Error('guide_not_available');
        const draft=makeDraft();const content=guideSample(gameType,draft);chooseDraft({...draft,...content});
      },
      selectClass: chooseClass, selectTemplate, removeTemplate: removeTemplateNow, useList: useClassroomList, switchGame: switchClassroomGame, sourceCards: classroomSource?.cards || null,
      renameActivity: () => handleRename(), beginMaterial, saveMaterial, temporary, useSource: async (source) => { chooseDraft(makeDraft(source)); },
      saveTarget: !lessonSlot && selected?templates.find(row=>row.id===(savedTargets.current.get(selected.id)||selected.config.editingTemplateId||selected.id)&&!isActivityDraft(row.id))||null:null,
      commitLessonSettings: lessonSlot && selected ? async () => {
        const draftId = lessonDraft.current ?? selected.id;
        await flushGameTemplateWrites(draftId);
        const current = readActivityDraft(draftId) ?? selected;
        await saveLessonContent(current);
      } : undefined,
      saveSettings: async (name,copy=false) => {
        if (!selected) throw new Error('no_activity');
        if (params.hasPendingSettings?.()) throw new Error(t('settingsSave.pendingHint'));
        const draftId = lessonSlot ? lessonDraft.current ?? selected.id : selected.id;
        await flushGameTemplateWrites(draftId);
        const snapshot = structuredClone(isActivityDraft(draftId) ? readActivityDraft(draftId) ?? selected : selected);
        if (!isNativeGameReady(snapshot) || guideProblem(snapshot)) throw new Error(t('flow.actionFailed'));
        if (lessonSlot && !copy) {
          await saveLessonContent(snapshot);
          return;
        }
        delete snapshot.config.lessonSnapshot;
        const targetId=savedTargets.current.get(snapshot.id)||snapshot.config.editingTemplateId;
        if (!copy&&isActivityDraft(snapshot.id)&&targetId) {
          const original=templates.find(row=>row.id===targetId&&!isActivityDraft(row.id));
          if(!original)throw new Error('missing_saved_game');
          const config={...snapshot.config};delete config.editingTemplateId;
          await updateGameTemplate(original.id,{items:snapshot.items,config});
          const title=name?.trim()||snapshot.name;
          if(title!==original.name)await renameGameTemplate(original.id,title);
          writeActivityDraft({...snapshot,name:title,config:{...snapshot.config,editingTemplateId:original.id}},false);
          setTemplates(rows=>rows.map(row=>row.id===original.id?{...row,name:title,items:snapshot.items,config}:row));
        } else if (isActivityDraft(snapshot.id)||copy) {
          if(!academy||!profile)throw new Error('no_owner');
          const config={...snapshot.config};delete config.editingTemplateId;
          const original=templates.find(row=>row.id===targetId);
          const saved=await createGameTemplate({academyId:academy.id,classId:original?original.class_id:!isActivityDraft(snapshot.id)?snapshot.class_id:(newScope==='class'?classId:null),teacherId:profile.id,gameType,name:activityName(name||snapshot.name,t(GAME_CATALOG.find(game=>game.type===gameType)?.nameKey||'flow.defaultActivity'),templates.filter(row=>!isActivityDraft(row.id)).map(row=>row.name)),items:snapshot.items,config});
          savedTargets.current.set(snapshot.id,saved.id);
          if(isActivityDraft(snapshot.id))writeActivityDraft({...snapshot,name:saved.name,config:{...snapshot.config,editingTemplateId:saved.id}},false);
          setTemplates(rows=>[...rows,saved]);
        } else {
          await updateGameTemplate(snapshot.id, { items: snapshot.items, config: snapshot.config });
          if(name?.trim()&&name.trim()!==snapshot.name){await renameGameTemplate(snapshot.id,name.trim());setTemplates(rows=>rows.map(row=>row.id===snapshot.id?{...row,name:name.trim()}:row));}
          // The current data is already in memory. Replacing item/config references here
          // would reset engines even though saving did not change gameplay content.
        }
      },
      saveActivity: async (name) => { if (!await handleCreate(name)) throw new Error('save_failed'); },
      teamCount: teamKey ? (selected?.config[teamKey] || defaultConfig?.()[teamKey] || 2) : undefined, configureTeams });
  });

  return {
    /** 커리큘럼 "발표하기" 중 — 페이지는 편집 UI(EditOnly)를 숨기고 재생 영역만 보여준다. */
    presenting: presenting || !!preview,
    // 게임 페이지에서 isStaff 는 전부 "편집 UI를 보여줄지"(편집 패널·새로 만들기·삭제·게임판 안
    // 편집·퀴즈 편집 모드·돌림판 자동 생성)에만 쓰인다 — 발표 중엔 false 로 돌려줘서 35개 페이지를
    // 하나하나 고치지 않고도 편집이 전부 사라지게 한다. 데이터 로딩(classId 등)은 위에서 진짜
    // isStaff 로 이미 계산했으니 영향 없다.
    isStaff: !preview && isStaff && (!presenting || !!workspace),
    academy,
    classes,
    noClasses,
    staffClassId,
    selectClass: chooseClass,
    reorderClasses,
    studentClassName,
    // A preview is already loaded. The legacy player gates use classId to
    // distinguish a ready player from a student whose class is still loading.
    // Keep the local preview ID separate from the class used by data requests.
    classId: previewTemplate?.id ?? classId,
    roster,
    rosterScope,
    setRosterScope,
    rosterLoading,
    wordLists,
    wordListsLoading,
    templates,
    setTemplates,
    selected,
    selectedId,
    setSelectedId:selectTemplate,
    persistConfig,
    loading: !preview && (loading || classesLoading || ((!!classId || presenting) && loadedWorkspaceKey !== workspaceKey)),
    showCreateForm,
    setShowCreateForm,
    submitting,
    newName,
    setNewName,
    newScope,
    setNewScope,
    handleCreate,
    handleRename,
    handleDeleteTemplate,
    scopeLabel,
    openInOtherGame,
    importCandidates,
    importFromClass,
    reload: load,
  };
}
