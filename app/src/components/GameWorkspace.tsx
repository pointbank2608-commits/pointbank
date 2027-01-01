import RelatedGames from './RelatedGames';
import { historyKey, rememberGame } from '../lib/gameDiscovery';
import {useToast} from '../context/ToastContext';
import GameSetupGuide from './GameSetupGuide';
import '../teacherGames.css';
import { guideProblem, preparePlayableList, NUMBER_GAMES, type GuideKind } from '../lib/gameGuide';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { GameWorkspaceContext, useGameWorkspace, type DetectiveListPicker, type GameWorkspaceBridge, type WorkspacePanel } from '../context/GameWorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { useLessonRunner, usePresenting } from '../context/LessonRunnerContext';
import { useGameEmbed } from '../context/GameEmbedContext';
import { GAME_CATALOG, isFreeTierGame } from '../lib/gameCatalog';
import { activityName as defaultActivityName } from '../lib/activityNames';
import { demoForGame } from '../lib/gameDemos';
import { GameMethodVideo } from './GameInfoPanel';
import { gamePreparation, isNativeGameReady } from '../lib/gamePreparation';
import { prepareClassroomGame, classroomGameRequirement, listsForGame } from '../lib/gameWorkspace';
import { isActivityDraft, ownedQuickSource, sampleActivityCards, type QuickActivitySource } from '../lib/quickActivity';
import { pauseGameClock } from '../lib/gameClock';
import { isShowOrderOn, loadTeamOrder, saveTeamOrder, TEAM_ORDER_EVENT, turnLabels } from '../lib/teamOrder';
import { useFeature } from '../lib/features';
import TeamOrderPanel from './TeamOrderPanel';
import AddActivityToLesson from './AddActivityToLesson';
import { PlaySettings } from './GrammarGames';
import GameToolbar from './GameToolbar';
import { useGamePanelAnchor } from './useGamePanelAnchor';
import GameReportButton from './GameReportButton';
import { ABSENT_EVENT, loadAbsent, saveAbsent } from '../lib/absent';
import { instantStart, isDirectGameEntry } from '../lib/gamePreparation';
import type { WordList } from '../lib/types';
import {GameHistoryProvider,useGameHistory,useGameHistorySnapshot} from '../context/GameHistoryContext';

const EMPTY_ROSTER: import('../lib/types').GameItem[] = [];
const btn = 'min-h-11 rounded-xl border border-outline-variant bg-white px-4 py-2 text-base font-bold text-deep-navy focus-visible:outline-4 focus-visible:outline-primary disabled:opacity-40';
export default function GameWorkspace({ children }: { children: ReactNode }) {
  const { isStaff } = useAuth();
  // Student play retains its existing read-only game route.
  return isStaff ? <GameHistoryProvider><TeacherGameWorkspace>{children}</TeacherGameWorkspace></GameHistoryProvider> : <>{children}</>;
}
function TeacherGameWorkspace({ children }: { children: ReactNode }) {
  const history=useGameHistory();
  const { t, i18n } = useTranslation();
  const {notify}=useToast();
  const { hasFullAccess, session, academy, profile } = useAuth();
  const presenting = usePresenting();
  const lessonEditor = !!useGameEmbed()?.slideId;
  const lesson = useLessonRunner();
  const groupOpen = useFeature('group');
  const navigate = useNavigate();
  const location=useLocation();const editHandled=useRef('');
  const launch = location.state as {gameHub?: boolean; relatedPlay?: boolean; prepareInToolbar?: boolean; quickSource?: QuickActivitySource} | null;
  const toolbarLaunch = !!launch?.prepareInToolbar && !!ownedQuickSource(launch.quickSource, session?.user.id, academy?.id);
  const lessonGameIssue = presenting ? (location.state as { lessonGameIssue?: string } | null)?.lessonGameIssue : undefined;
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [teacherToolsTarget, setTeacherToolsTarget] = useState<HTMLDivElement | null>(null);
  const [info, setInfo] = useState<GameWorkspaceBridge | null>(null);
  const bridge = useRef<GameWorkspaceBridge | null>(null);
  const nativeCommit=useRef<(()=>Promise<boolean>)|null>(null),commitLock=useRef(false);
  const [committing, setCommitting] = useState(false);
  const registerPreparation=useCallback((commit:()=>Promise<boolean>)=>{nativeCommit.current=commit;return()=>{if(nativeCommit.current===commit)nativeCommit.current=null;};},[]);
  const commitPreparation=useCallback(async()=>{
    if(commitLock.current)return false;commitLock.current=true;setCommitting(true);setError('');
    try{
      (document.activeElement as HTMLElement|null)?.blur();
      const commit=nativeCommit.current;
      if(commit&&!await commit())return false;
      // React can publish the applied selection after more than one animation frame.
      // Wait for readiness instead of treating the previous render as the result.
      const ready=()=>{const current=bridge.current;return !!current?.selected&&!current.settingsPending&&isNativeGameReady(current.selected)&&!guideProblem(current.selected);};
      const until=performance.now()+2000;
      do{
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
        if(ready())return true;
      }while(commit&&performance.now()<until);
      if(commit)throw new Error(t('flow.actionFailed'));
      return false;
    }catch(error){setError(error instanceof Error?error.message:t('flow.actionFailed'));return false;}
    finally{commitLock.current=false;setCommitting(false);}
  },[t]);
  const [panel, setPanelName] = useState<WorkspacePanel>(null);
  const [panelAnchor, setPanelAnchor] = useState<HTMLElement | null>(null);
  const setPanel = useCallback((name: WorkspacePanel, anchor?: HTMLElement) => {
    setPanelAnchor(anchor ?? null);
    setPanelName(name);
  }, []);
  const detectiveListPicker = useRef<DetectiveListPicker | null>(null);
  const registerDetectiveListPicker = useCallback((picker: DetectiveListPicker) => {
    detectiveListPicker.current = picker;
    return () => { if (detectiveListPicker.current === picker) detectiveListPicker.current = null; };
  }, []);
  const selectDetectiveList = useCallback<DetectiveListPicker['select']>(async list => detectiveListPicker.current?.select(list) ?? false, []);
  const countDetectiveListQuestions = useCallback((list: WordList) => detectiveListPicker.current?.countQuestions(list), []);
  const [guideNative,setGuideNative]=useState(false);
  const [editRevision,setEditRevision]=useState(0);
  function editContent(){setEditRevision(n=>n+1);setPanel('guide');}
  const completePreparation=useCallback(()=>{setPanel(null);setPlaying(false);setRunning(false);notify(i18n.resolvedLanguage?.startsWith('en')?'Your settings have been applied.':'설정이 적용되었습니다.');},[notify,t]);
  const guideOpened=useRef('');
  const [playing, setPlaying] = useState(false);
  const [fullscreen,setFullscreen]=useState(false);
  const [running, setRunning] = useState(false);
  const [pauseLocked, setPauseLocked] = useState(false);
  const [teams, setTeams] = useState(false);
  const [absent, setAbsentRaw] = useState<string[]>([]);
  const absentClass = info?.classId || '';
  useEffect(() => {
    const read = () => setAbsentRaw(absentClass ? loadAbsent(absentClass) : []);
    read();
    window.addEventListener(ABSENT_EVENT, read);
    return () => window.removeEventListener(ABSENT_EVENT, read);
  }, [absentClass]);
  const setAbsent = (next: string[] | ((old: string[]) => string[])) => {
    const value = typeof next === 'function' ? next(absent) : next;
    setAbsentRaw(value);
    if (absentClass) saveAbsent(absentClass, value);
  };
  const [ordered, setOrdered] = useState(false);
  const [participantText, setParticipantText] = useState('');
  const [revision, setRevision] = useState(0);
  const [hasBoard, setHasBoard] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const [settingsSaved,setSettingsSaved]=useState(false);
  useEffect(()=>{if(panel)setSettingsSaved(false);},[panel]);
  const [addLesson, setAddLesson] = useState(false);
  const [activityName, setActivityName] = useState('');
  const [saveCopy,setSaveCopy]=useState(false);
  const [saveOriginal, setSaveOriginal] = useState(false);
  const [materialName, setMaterialName] = useState('');
  const [sampleRequested,setSampleRequested]=useState(false);
  const sampleFromId=useRef<string|null|undefined>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useGamePanelAnchor(dialog, panelAnchor, 640);
  const owner = useRef(crypto.randomUUID());
  const identity = `${session?.user.id}:${info?.academyId}:${info?.classId}:${info?.gameType}`;
  const participantKey = `classbank:participants:${session?.user.id}:${academy?.id}`;
  const scope = `${session?.user.id}:${academy?.id}`;
  const capabilities = gamePreparation(info?.gameType || 'wheel');
  const isGrammar = !!info && instantStart(info.gameType);
  const source = info?.selected?.config.classroomSource;
  const hasCustomContent=!!info?.selected&&(!isActivityDraft(info.selected.id)||!!info.selected.config.setupKind||!!source&&!['sample','temporary'].includes(source.id));
  const isSample = !presenting && !!info?.temporary && !!info.selected
    && !info.selected.config.editingTemplateId && !hasCustomContent;
  const requestedStart = !!(launch?.gameHub || launch?.relatedPlay) && !!source
    && ownedQuickSource(launch.quickSource, session?.user.id, academy?.id)?.id === source.id;
  const waitingForSampleStart = ((isSample && !requestedStart) || lessonEditor || toolbarLaunch) && !playing;
  const sourceKind = source?.kind || (capabilities.kinds[0] || 'word');
  const reuseLabel = info?.selected?.config.setupKind==='names'||info?.selected?.config.setupKind==='numbers'?'teacherGame.moreContent':source || capabilities.kinds.length
    ? sourceKind === 'sentence' ? 'teacherGame.moreSentences' : 'teacherGame.moreWords'
    : 'teacherGame.moreContent';
  const studyLadder = info?.gameType === 'ladder' && info.selected?.config.ladderMode === 'study';
  const sourceReady = studyLadder || !!info?.selected?.config.pictureWordMode || !source || (!!info && !!prepareClassroomGame(info.gameType, source.cards, source.kind));
  const requirement = source && info && !sourceReady ? classroomGameRequirement(info.gameType, source.kind) : { key:'quick.needFormat', count:0 };
  const canStart = !!info && info.academyId===academy?.id && !info.loading && !info.settingsPending && hasBoard && !!info.selected && isNativeGameReady(info.selected) && !guideProblem(info.selected) && sourceReady;
  const automaticEntry = !presenting && !lessonEditor && !!info?.temporary && isDirectGameEntry(location.state)
    && GAME_CATALOG.some(game => game.type === info.gameType && game.path === location.pathname);
  const entryKey = `${academy?.id}:${location.pathname}:${location.key}`;
  const playScope = `${identity}:${entryKey}`;
  const [pendingPlay, setPendingPlay] = useState<{ scope: string; templateId: string; explicit: boolean } | null>(null);
  const playAppliedTemplate = useCallback((templateId?: string, explicit = false) => {
    if (!presenting && templateId) setPendingPlay({ scope: playScope, templateId, explicit });
  }, [playScope, presenting]);
  const startAppliedGame = useCallback((templateId: string) => {
    completePreparation();
    playAppliedTemplate(templateId, true);
  }, [completePreparation, playAppliedTemplate]);
  const applyListAndPlay = useCallback(async (list: WordList) => {
    playAppliedTemplate(await bridge.current?.useList(list));
  }, [playAppliedTemplate]);
  const applyGuideAndPlay = useCallback(async (content: Parameters<GameWorkspaceBridge['applyGuide']>[0]) => {
    playAppliedTemplate(await bridge.current?.applyGuide(content));
  }, [playAppliedTemplate]);
  const publish = useCallback((next: GameWorkspaceBridge) => {
    bridge.current = next;
    setInfo(old => old && old.gameType === next.gameType && old.settingsPending === next.settingsPending && old.sharedView === next.sharedView && old.classId === next.classId && old.selected === next.selected && old.roster === next.roster && old.lists === next.lists && old.templates === next.templates && old.loading === next.loading && old.classes === next.classes ? old : next);
  }, []);
  useEffect(() => { setRunning(false); setPlaying(false); setPanel(null); setSampleRequested(false); setSettingsSaved(false); }, [identity]);
  useEffect(() => { setRunning(false); setPlaying(false); }, [info?.selected?.id]);
  useEffect(() => {
    if (pendingPlay && pendingPlay.scope !== playScope) {
      setPendingPlay(null);
      return;
    }
    if (!canStart || panel || teams) return;
    const edit = location.state as { editGame?: boolean; openTemplateId?: string } | null;
    if (edit?.editGame && edit.openTemplateId && editHandled.current !== location.key) return;
    if (info?.gameType === 'quizshow' && info.temporary && !presenting && !automaticEntry
      && info.selected && isActivityDraft(info.selected.id) && guideOpened.current !== `${identity}:${location.key}`) return;
    if (pendingPlay) {
      // The applied list publishes its new template after the toolbar action.
      if (info?.selected?.id !== pendingPlay.templateId) return;
      setPendingPlay(null);
    } else if (playing) return;
    if (waitingForSampleStart && !pendingPlay?.explicit) return;
    setPlaying(true);
    setRunning(true);
  }, [automaticEntry, canStart, identity, info, location.key, location.state, panel, pendingPlay, playing, playScope, presenting, teams, waitingForSampleStart]);
  useEffect(() => { setSaveOriginal(false); setMaterialName(''); }, [info?.selected?.id]);
  useEffect(()=>{
    const entry=`${identity}:${location.key}`;
    if(presenting||toolbarLaunch||!info||info.loading||!info.temporary||!info.selected||!isActivityDraft(info.selected.id)||guideOpened.current===entry)return;
    guideOpened.current=entry;
    const supplied=info.selected.config.classroomSource;
    const incoming=(location.state as {quickSource?:{ownerId?:string;academyId?:string;id?:string}}|null)?.quickSource;
    const ready=incoming?.ownerId===session?.user.id&&incoming?.academyId===academy?.id&&incoming?.id===supplied?.id&&!!supplied
      &&(requestedStart || !['sample','temporary'].includes(supplied.id))&&!!prepareClassroomGame(info.gameType,supplied.cards,supplied.kind)
      &&isNativeGameReady(info.selected)&&!guideProblem(info.selected);
    const localContestSample = automaticEntry && info.gameType === 'quizshow' && isNativeGameReady(info.selected);
    setPanel(ready||isGrammar||localContestSample?null:info.gameType==='quizshow'?'settings':'guide');
  },[info,identity,presenting,toolbarLaunch,location.key,location.state,session?.user.id,academy?.id,isGrammar,automaticEntry,requestedStart]);
  useEffect(() => {
    try { setParticipantText(sessionStorage.getItem(participantKey) || ''); } catch { setParticipantText(''); }
    setOrdered(false);
  }, [participantKey]);
  useEffect(() => {
    pauseGameClock(owner.current, !running || !!panel || teams);
  }, [running, panel, teams]);
  useEffect(() => {
    const token = owner.current;
    return () => pauseGameClock(token, false);
  }, []);
  useEffect(() => {
    if (!stage) return;
    const check = () => setHasBoard(!!stage.querySelector('[data-game]'));
    const observer = new MutationObserver(check); observer.observe(stage, { childList: true, subtree: true }); check();
    return () => observer.disconnect();
  }, [stage]);
  useEffect(() => {
    const d = dialog.current; if (!d) return;
    if (panel && !d.open) d.showModal(); else if (!panel && d.open) d.close();
  }, [panel]);
  useEffect(() => {
    const update = () => setRevision(value => value + 1);
    window.addEventListener(TEAM_ORDER_EVENT, update);
    return () => window.removeEventListener(TEAM_ORDER_EVENT, update);
  }, []);
  useEffect(() => {
    if (!playing || presenting || lessonEditor) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; document.documentElement.dataset.gameFocus = 'true';
    const chrome = Array.from(document.querySelectorAll<HTMLElement>('[data-app-chrome]'));
    const previousInert = chrome.map(node => node.inert); chrome.forEach(node => { node.inert = true; });
    return () => { document.body.style.overflow = previousOverflow; delete document.documentElement.dataset.gameFocus; chrome.forEach((node,index) => { node.inert = previousInert[index]; }); };
  }, [playing, presenting, lessonEditor]);
  const teacherPlay = playing && !presenting && !lessonEditor && !info?.sharedView && !info?.loading
    && info?.academyId === academy?.id && GAME_CATALOG.some(g => g.type === info?.gameType && g.path === location.pathname);
  useEffect(() => {
    if (teacherPlay && info?.gameType) rememberGame(historyKey(session?.user.id, academy?.id), info.gameType);
  }, [teacherPlay, info?.gameType, session?.user.id, academy?.id]);
  const allRoster = useMemo(() => participantText.trim() ? participantText.split(/\r?\n/).map(name=>name.trim()).filter(Boolean).map((label,index)=>({id:`temporary:${scope}:${index}`,label})) : info?.roster.length ? info.roster : [t('flow.participant',{n:1}),t('flow.participant',{n:2})].map((label,index)=>({id:`temporary:${scope}:${index}`,label})), [info?.roster, participantText, scope, t]);
  const roster = useMemo(() => allRoster.filter(row => !absent.includes(row.id)), [allRoster, absent]);
  const rosterKey=roster.map(row=>row.id).join(',');
  useEffect(()=>{history?.clear();},[history,rosterKey]);
  const order = useMemo(() => { void revision; return loadTeamOrder(roster, scope); }, [roster, scope, revision]);
  useGameHistorySnapshot('class-turn',()=>({turn:loadTeamOrder(roster,scope).turn}),snapshot=>saveTeamOrder(roster,{...loadTeamOrder(roster,scope),turn:snapshot.turn},scope));
  const turnClick = useRef(0);
  const advance = useCallback(() => {
    const now = Date.now(); if (now - turnClick.current < 250 || order.order.length < 2) return false;
    turnClick.current = now; saveTeamOrder(roster, { ...order, turn:(order.turn + 1) % order.order.length }, scope); return true;
  }, [roster, order, scope]);
  const goto = useCallback((index: number) => { if (order.order.length < 1) return; saveTeamOrder(roster, { ...order, turn: ((index % order.order.length) + order.order.length) % order.order.length }, scope); }, [roster, order, scope]);
  const labels = turnLabels(order, roster, n => t('teamOrder.teamLabel',{n}));
  const sharedOrder = !!info && instantStart(info.gameType) && isShowOrderOn() && info.roster.length > 0;
  const turn = capabilities.manualTurns && (ordered || sharedOrder) && labels ? { ...labels, all: order.order.map((_, i) => turnLabels({ ...order, turn: i }, roster, n => t('teamOrder.teamLabel',{n}))?.current ?? ''), index:order.turn, total:order.order.length, advance, goto } : null;
  async function action(fn: () => Promise<unknown>, close = true) {
    if (lock.current) return false;
    lock.current = true; setBusy(true); setError('');
    try { await fn(); if (close) setPanel(null); return true; }
    catch { setError(t('flow.actionFailed')); return false; }
    finally { lock.current = false; setBusy(false); }
  }
  function start() {
    if (!canStart) { setPanel('settings'); return; }
    setPanel(null); setPlaying(true); setRunning(true);
  }
  useEffect(()=>{if(sampleRequested && canStart && info?.selected?.id!==sampleFromId.current){setSampleRequested(false);completePreparation();}},[sampleRequested,canStart,info?.selected,completePreparation]);
  const exitLesson = lesson.exit;
  const exitPlay = useCallback(() => {
    if (presenting) {
      exitLesson();
      return;
    }
    window.dispatchEvent(new Event('classbank:exit-game-fullscreen'));
    if (lessonEditor) { setPanel(null); setPlaying(false); setRunning(false); return; }
    if (launch?.gameHub && window.history.state?.idx > 0) navigate(-1);
    else navigate('/games');
  }, [exitLesson, lessonEditor, navigate, presenting, launch?.gameHub]);
  async function startFromEditor() {
    if(!await commitPreparation())return;
    const commitLessonSettings = bridge.current?.commitLessonSettings;
    if (commitLessonSettings && !await action(commitLessonSettings, false)) return;
    if (saveOriginal) {
      if (!await action(() => bridge.current!.saveMaterial(materialName.trim()), false)) return;
      setSaveOriginal(false);
    }
    completePreparation();
    if (info && instantStart(info.gameType) && !lessonEditor) playAppliedTemplate(bridge.current?.selected?.id, info.gameType==='grammardetective');
  }
  async function saveSettingsAndClose() {
    if (!bridge.current?.selected || !await commitPreparation()) return;
    const ok = await action(async () => {
      // Commit native editor fields that save on blur before taking their latest snapshot.
      (document.activeElement as HTMLElement | null)?.blur();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (saveOriginal) {
        await bridge.current!.saveMaterial(materialName.trim());
        setSaveOriginal(false);
      }
      await bridge.current!.saveSettings(activityName.trim() || undefined,saveCopy);
    });
    if (ok) {
      setSettingsSaved(true);
      setSaveCopy(false);
      notify(lessonEditor && !saveCopy ? t('curriculum.ownWords.slideOnly') : `${t('launchUx.saved')} · ${t('launchUx.myGames')}`);
    }
  }
  const [guidePreset, setGuidePreset] = useState<GuideKind | null>(null);
  async function begin(kind: 'word' | 'sentence') {
    if (await action(() => bridge.current!.beginMaterial(kind))) setPanel('settings');
  }
  useEffect(()=>{const state=location.state as {editGame?:boolean;openTemplateId?:string}|null;if(state?.editGame&&(info?.selected?.id===state.openTemplateId||info?.selected?.config.editingTemplateId===state.openTemplateId)&&editHandled.current!==location.key){editHandled.current=location.key;editContent();}},[location.key,location.state,info?.selected]);
  const pendingSettingsMessage = info?.gameType==='grammardetective' ? '' : t('settingsSave.pendingHint');
  const validation = info?.loading ? t('common.loading') : info?.settingsPending ? pendingSettingsMessage : info?.selected&&guideProblem(info.selected) ? t(`guide.${guideProblem(info.selected)}`) : !canStart ? t(requirement.key,{count:requirement.count}) : '';
  const game = GAME_CATALOG.find(row => row.type === info?.gameType);
  const demo = game && demoForGame(game.path);
  const defaultMaterialName = defaultActivityName('',t(sourceKind==='sentence'?'flow.defaultSentences':'flow.defaultWords'),info?.lists.map(row=>row.name));
  const defaultGameName = defaultActivityName('',game ? t(game.nameKey) : t('flow.defaultActivity'),info?.templates.filter(row=>!isActivityDraft(row.id)).map(row=>row.name));
  const value = useMemo(() => ({ info, registerPreparation,commitPreparation,registerDetectiveListPicker,selectDetectiveList,countDetectiveListQuestions,fullscreen, setFullscreen, canStart, waitingForSampleStart, validation, stage, running, playing, teacherToolsTarget, hasSource:!!info?.sourceCards, pause:()=>setRunning(false), pauseLocked, setPauseLocked, panel, publish, roster:capabilities.manualTurns ? roster : EMPTY_ROSTER, openTeams:()=>setTeams(true), open:setPanel, start, startAppliedGame, applyListAndPlay, applyGuideAndPlay, exitPlay, turn }), [info, stage, running, playing, pauseLocked, teacherToolsTarget, panel, publish, roster, info?.sourceCards, turn, canStart, waitingForSampleStart, validation, fullscreen, capabilities.manualTurns,registerPreparation,commitPreparation,registerDetectiveListPicker,selectDetectiveList,countDetectiveListQuestions,startAppliedGame,applyListAndPlay,applyGuideAndPlay,exitPlay]); // eslint-disable-line react-hooks/exhaustive-deps
  const contentName = source?.name || info?.selected?.name || t('quick.sampleTitle');
  const materialButtons = (includeLoad = true) => <div className="flex flex-wrap gap-2" data-material-actions>
    {capabilities.kinds.map(kind => <button key={kind} className={btn} disabled={busy || !info?.temporary || !!info.sharedView} onClick={() => void begin(kind)}>{t(kind === 'word' ? 'flow.createWords' : 'flow.createSentences')}</button>)}
    {info && NUMBER_GAMES.has(info.gameType) && <button className={btn} disabled={busy || info.loading || !!info.sharedView} onClick={() => { setGuidePreset('numbers'); setPanel('guide'); }} data-number-start>{t('guide.numbers')}</button>}
    {includeLoad && <button className={btn} disabled={busy || !info || info.loading} onClick={() => setPanel('content')}>{t('flow.loadMaterial')}</button>}
    <button className={btn} disabled={busy || !info || info.loading || !!info.sharedView} onClick={() => {sampleFromId.current=info?.selected?.id;void action(() => bridge.current!.useSource({cards: sampleActivityCards(sourceKind),kind:sourceKind,name:t('quick.sampleTitle')})).then(ok=>{if(ok)setSampleRequested(true);});}}>{t('quick.sample')}</button>
  </div>;
  const reuse = <div className="flex flex-wrap gap-2">
    {!!info?.sourceCards?.length && <><button className={btn} onClick={() => setPanel('games')}>{t('teacherGame.switchGame')}</button><button className={btn} onClick={() => navigate('/materials/worksheet',{state:{materialsOwnerId:session?.user.id,materialsAcademyId:academy?.id,materialsWords:info.sourceCards,materialsKind:sourceKind,materialsTab:'list'}})}>{t('quick.worksheet')}</button></>}
    {!presenting && groupOpen && info?.selected && <button className={btn} onClick={() => { setPanel(null); setAddLesson(true); }}>{t('teacherGame.addToLesson')}</button>}
  </div>;
  const saveOptions=<details data-game-save-options><summary className="cursor-pointer py-2 font-bold">{i18n.resolvedLanguage?.startsWith('en')?'Save options':'저장 옵션'}</summary><p>{info?.saveTarget?`${i18n.resolvedLanguage?.startsWith('en')?'Update saved game':'갱신할 저장 게임'}: ${info.saveTarget.name}`:t('settingsSave.temporaryHint')}</p><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={saveCopy} onChange={e=>setSaveCopy(e.target.checked)}/>{i18n.resolvedLanguage?.startsWith('en')?'Save as a new game':'새 이름으로 저장'}</label><label className="block">{t('quick.activityName')}<input className={btn} value={activityName} placeholder={info?.saveTarget?.name||defaultGameName} onChange={e=>setActivityName(e.target.value)}/></label></details>;
  // 새 도구줄을 쓰는 게임은 들어오면 바로 시작하므로 "게임 준비" 안내 창을 보이지 않는다(시작할 수 없을 때만 보여 준다).
  // 도구줄을 쓰는 게임의 설정 창은 안내 문구·이름 변경·저장 범위를 숨기고 꼭 필요한 입력만 보여 준다.
  const simpleSettings = !!info && instantStart(info.gameType);
  const showPrepHeader = !lessonEditor && !toolbarLaunch && !playing && !presenting && !waitingForSampleStart && (info ? !instantStart(info.gameType) : false);
  // 도구줄 "반 설정"에서 참여 방식(개인/팀)을 이미 정했으면 팀·순서 창도 그 방식으로만 정한다
  const participationFixed = teams && info && instantStart(info.gameType) && isShowOrderOn() && roster.length > 0
    ? (() => { const o = loadTeamOrder(roster, scope); return { mode: o.mode, teams: o.mode === 'team' ? o.teamCount : undefined }; })()
    : null;
  return <GameWorkspaceContext.Provider value={value}>
    <section className={`game-workspace relative space-y-3 ${playing && !presenting && !lessonEditor ? 'game-workspace-focus' : ''}`} aria-label={t('flow.workspace')} data-play-mode={playing ? 'play' : 'prepare'}>
      {showPrepHeader && <header className="space-y-4 rounded-2xl border border-outline-variant bg-white p-4 sm:p-6" data-game-preparation>
        <Link to="/games" className={`${btn} inline-flex items-center`}>{t('gameAdmin.backToList')}</Link>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-bold text-primary">{t('flow.preparation')}</p><h1 className="text-2xl font-black">{game ? t(game.nameKey) : t('nav.gameCenter')}</h1><p className="mt-1 text-on-surface-variant">{contentName}</p></div></div>
        <button className={`${btn} bg-primary! px-6! text-lg! text-white!`} disabled={!info||info.loading||!!info.sharedView} onClick={()=>hasCustomContent?editContent():setPanel('guide')}>{t(hasCustomContent?'launchUx.editContent':'launchUx.otherContent')}</button>
        <details><summary className="cursor-pointer py-2 font-bold text-primary">{t('guide.optional')}</summary><div className="space-y-3">{capabilities.kinds.length ? materialButtons() : <p>{t('flow.noMaterialRequired')}</p>}
        {demo && <button className={btn} onClick={()=>setPanel('video')}>▶ {t('flow.methodVideo')}</button>}
        <div className="flex flex-wrap gap-2"><button className={btn} onClick={() => setPanel('settings')}>{t('flow.nativeEditor')}</button>{capabilities.manualTurns && <button className={btn} onClick={() => setTeams(true)}>{t('flow.participation')}</button>}<button className={btn} onClick={() => setPanel('content')}>{t('flow.savedGames')}</button></div>
        </div></details>
        {info && !canStart && !info.loading && <p role="status" className="text-error">{validation}</p>}
        {info?.selected&&isActivityDraft(info.selected.id) && <p className="text-sm text-on-surface-variant">{t(info.selected.config.editingTemplateId?'launchUx.editingSaved':'quick.temporary')}</p>}
        <details className="game-optional-actions"><summary>{t(reuseLabel)}</summary><div className="mt-3">{reuse}</div></details>
        {settingsSaved&&<p role="status" className="rounded-xl bg-green-50 p-3 font-bold text-green-800">{t('launchUx.saved')} <Link to="/my-games" className="underline">{t('launchUx.myGames')}</Link></p>}
        <p className="text-base text-deep-navy">{t('launchUx.menuHint')}</p>
      </header>}
      <div ref={setStage} className={`game-workspace-stage relative ${!running || panel || teams ? 'game-workspace-paused' : ''}`} style={presenting ? {height:'calc(100dvh - 100px)',minHeight:320}:undefined}>
        {lessonEditor && info && !info.loading && !hasBoard && <GameWorkspaceFrameControls />}
        {lessonGameIssue && <p role="status" className="mx-auto max-w-xl rounded-2xl bg-white p-6 text-center font-bold">{lessonGameIssue}</p>}
      </div>
      <dialog ref={dialog} className="classroom-dialog game-workspace-dialog" aria-label={t(panel === 'teacher' ? 'flow.menuTitle' : 'flow.teacherPreparation')} onCancel={event => {event.preventDefault(); if (!busy && !committing) setPanel(null);}}>
        <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-deep-navy p-4 text-white"><div><h2 className="text-xl font-bold">{t(panel === 'teacher' ? 'flow.menuTitle' : 'flow.teacherPreparation')}</h2><p className="text-sm">{t(capabilities.realtime ? 'flow.onlineContinues' : 'flow.localPaused')}</p></div><button className={btn} disabled={busy || committing} onClick={() => setPanel(null)}>{t('common.close')}</button></header>
        <div className="game-workspace-dialog-body min-h-0 flex-1 overflow-y-auto" inert={busy}>
        {error && <p role="alert" className="bg-error-container p-4 text-on-error-container">{error}</p>}
        {info?.sharedView && <p className="bg-amber-50 p-4">{t('flow.sharedView')}</p>}
        <div hidden={panel !== 'teacher'} className="space-y-4 p-4">
          <button className={`${btn} bg-primary! text-white!`} onClick={() => setPanel(null)}>{t('flow.resume')}</button>
          <p>{t('teacherGame.menuHint')}</p>
          <button className={btn} onClick={editContent}>{t('launchUx.editContent')}</button>
          <button className={btn} onClick={() => setPanel('settings')}>{t('flow.nativeEditor')}</button>
          {panel==='teacher'&&!lessonEditor&&saveOptions}
          <button className={btn} disabled={busy||!!info?.loading} onClick={()=>void saveSettingsAndClose()}>{t('launchUx.saveGame')}</button>
          {capabilities.manualTurns && <button className={btn} onClick={() => {setPanel(null);setTeams(true);}}>{t('flow.participation')}</button>}
          {!presenting && <Link className={`${btn} inline-flex`} to="/games">{t('teacherGame.leave')}</Link>}
          <p className="text-base">{t('teacherGame.navigationHint')}</p>
          <details className="game-optional-actions"><summary>{t('teacherGame.tools')}</summary><div ref={setTeacherToolsTarget} className="mt-3 space-y-2" data-teacher-game-tools /></details>
          <details className="game-optional-actions"><summary>{t(reuseLabel)}</summary><div className="mt-3">{reuse}</div></details>
        </div>
        {panel === 'video' && demo && <div className="p-4"><GameMethodVideo src={demo} /></div>}
        {panel === 'content' && !info?.sharedView && <div className="space-y-4 p-4">
          {!!capabilities.kinds.length && materialButtons(false)}
          <label className="block">{t('quick.optionalClass')}<select className={`${btn} ml-2`} value={info?.classId || ''} disabled={busy} onChange={event => bridge.current?.selectClass(event.target.value)}><option value="">{t('quick.noClassNeeded')}</option>{info?.classes.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
          <p>{t('quick.listHint')}</p>
          <div className="grid gap-2 sm:grid-cols-2">{listsForGame(capabilities.kinds,info?.lists || []).sort((a,b)=>Number(!!preparePlayableList(info!.gameType,b))-Number(!!preparePlayableList(info!.gameType,a))).map(list => {const ready=!!preparePlayableList(info!.gameType,list);const requirement=classroomGameRequirement(info!.gameType,list.kind);return <button key={list.id} className={`${btn} text-left`} disabled={busy || !ready} onClick={()=>void action(()=>applyListAndPlay(list))}>{list.name} · {t(list.kind==='sentence'?'flow.sentences':'flow.words')} · {t('quick.items',{count:list.items.length})}{!ready && <small className="block font-normal">{t(requirement.key,{count:requirement.count})}</small>}</button>;})}</div>
          {!info?.lists.length && <p>{t('quick.emptyLists')}</p>}
          <h3 className="font-bold">{t('flow.savedGames')}</h3>
          {info?.templates.filter(row=>!isActivityDraft(row.id)).map(row=><button key={row.id} className={`${btn} mr-2 mb-2`} onClick={()=>{bridge.current?.selectTemplate(row.id);setPanel(null);}}>{row.name}</button>)}
        </div>}
        {panel === 'games' && !info?.sharedView && <div className="space-y-3 p-4">{GAME_CATALOG.filter(game=>game.type!==info?.gameType && info?.sourceCards && prepareClassroomGame(game.type,info.sourceCards,sourceKind)).map(game=><button key={game.type} className={`${btn} m-1`} disabled={busy || (!hasFullAccess&&!isFreeTierGame(game.type, profile?.free_game_choices))} onClick={()=>void action(()=>bridge.current!.switchGame(game.type))}>{i18n.t(game.nameKey)}</button>)}</div>}
        {info && info.gameType !== 'quizshow' && <GameSetupGuide presetKind={guidePreset} onPresetUsed={() => setGuidePreset(null)} info={info} active={panel==='guide'} canStart={canStart} busy={busy} run={fn=>action(fn,false)} complete={completePreparation} editRevision={editRevision} nativeVisible={setGuideNative} />}
        <div hidden={(panel !== 'settings' && panel !== 'detective-authoring' && !(panel==='guide'&&(guideNative||info?.gameType==='quizshow'))) || !!info?.sharedView} className="p-4" data-game-existing-settings>
          {info?.selected && info.gameType !== 'quizshow' && !simpleSettings && <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl bg-surface-container-low p-3" data-activity-title>
            <span className="font-bold">{info.selected.name}</span><button className={btn} disabled={busy} onClick={()=>void action(()=>bridge.current!.renameActivity(),false)}>{t('wordLists.rename')}</button>
          </div>}
          {info?.gameType !== 'quizshow' && !simpleSettings && <><p className="mb-3 text-sm text-on-surface-variant">{t(info?.selected&&!isActivityDraft(info.selected.id)?'settingsSave.existingEditorHint':'flow.nativeEditorHint')}</p><p className="mb-3 text-sm text-on-surface-variant">{t('flow.editsMayRestart')}</p></>}
          {!lessonGameIssue && children}

        </div>
        </div>
          <div hidden={(panel!=='settings'&&panel!=='detective-authoring')||info?.gameType==='quizshow'||!info?.selected||!!info?.sharedView} className="game-settings-footer z-20 shrink-0 space-y-3 border-t bg-white p-4 shadow-lg" data-preparation-submit>
            {info?.temporary && !!source?.cards.length && !!capabilities.kinds.length && <><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={saveOriginal} onChange={event=>setSaveOriginal(event.target.checked)} />{t(sourceKind==='sentence'?'flow.saveSentences':'flow.saveWords')}</label>{saveOriginal && <p className="text-sm text-on-surface-variant">{t('flow.defaultNameHint',{name:defaultMaterialName})}</p>}{saveOriginal && <label className="block">{t('flow.materialName')}<input placeholder={defaultMaterialName} className={`${btn} ml-2`} value={materialName} onChange={event=>setMaterialName(event.target.value)} /></label>}</>}
            {!simpleSettings && <p className="text-sm font-bold">{t('launchUx.scope')}: {(()=>{const row=info?.selected?.config.editingTemplateId?info.templates.find(r=>r.id===info.selected!.config.editingTemplateId):info?.selected;const id=row&&!isActivityDraft(row.id)?row.class_id:info?.classId;return id?info?.classes.find(c=>c.id===id)?.name||t('gameAdmin.scopeClass'):t('launchUx.academy');})()}</p>}
            {!simpleSettings && <p className="text-sm text-on-surface-variant">{t(lessonEditor?'curriculum.ownWords.localHint':info?.selected?.config.editingTemplateId?'launchUx.editingSaved':info?.selected&&isActivityDraft(info.selected.id)?'settingsSave.temporaryHint':'settingsSave.savedHint')}</p>}
            <button className={`${btn} w-full bg-primary! text-white!`} disabled={busy || committing || !!info?.loading} onClick={()=>void startFromEditor()}>{i18n.resolvedLanguage?.startsWith('en')?'Apply':'적용'}</button>
            {!canStart&&validation&&<p className="text-sm text-error">{validation}</p>}
            {error&&<p role="alert" className="text-error">{error}</p>}
          </div>
      </dialog>
      {addLesson && info?.selected && <AddActivityToLesson activity={info.selected} onClose={()=>setAddLesson(false)} />}
      {teams && <TeamOrderPanel key={`${scope}:${roster.map(row=>row.id).join(',')}`} scope={scope} roster={roster} fixedMode={participationFixed?.mode} fixedTeams={participationFixed?.teams} onClose={async()=>{const next=loadTeamOrder(roster,scope);if(next.mode==='team'&&info?.teamCount!==undefined&&next.teamCount!==info.teamCount){if(!await action(()=>bridge.current!.configureTeams(next.teamCount),false))return;}setTeams(false);history?.clear();}}>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={ordered} onChange={event=>setOrdered(event.target.checked)} />{t('flow.showTurns')}</label>
        {!info?.roster.length && <label className="block">{t('flow.temporaryParticipants')}<textarea className="mt-2 min-h-24 w-full rounded-xl border p-3" value={participantText} onChange={event=>{setParticipantText(event.target.value);setAbsent([]);try{sessionStorage.setItem(participantKey,event.target.value);}catch{/* tab only */}}} /></label>}
        <p>{t('flow.excludeParticipants')}</p>{allRoster.map(row=><label key={row.id} className="mr-3 inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={absent.includes(row.id)} onChange={event=>setAbsent(old=>event.target.checked?[...old,row.id]:old.filter(id=>id!==row.id))}/>{row.label}</label>)}
      </TeamOrderPanel>}
    </section>
    {teacherPlay && !panel && !teams && <RelatedGames key={identity} />}
  </GameWorkspaceContext.Provider>;
}
export function GameWorkspaceFrameControls({ fullscreen=false, onExitFullscreen, onFullscreen, onRestart, presenting=false, participants=false }: {onRestart?:()=>void;fullscreen?:boolean;onExitFullscreen?:()=>void;onFullscreen?:()=>void;presenting?:boolean;participants?:boolean}) {
  const workspace=useGameWorkspace();const {t}=useTranslation();const [playersOpen,setPlayersOpen]=useState(false);const lesson=useLessonRunner();if(!workspace)return null;
  if(workspace.info)return <GameToolbar workspace={workspace} onRestart={onRestart} fullscreen={presenting?lesson.isFullscreen:fullscreen} onFullscreen={presenting?lesson.toggleFullscreen:onFullscreen} onExitFullscreen={presenting?lesson.toggleFullscreen:onExitFullscreen} presenting={presenting} />;
  if(presenting)return null;
  const game = GAME_CATALOG.find(row => row.type === workspace.info?.gameType);
  return <div className="teacher-game-controls relative z-30 shrink-0 bg-white p-2" data-frame-controls data-play-controls>
    <p className="teacher-game-status font-bold text-deep-navy" role="status">{t(workspace.playing ? workspace.running ? 'teacherGame.playing' : 'teacherGame.paused' : 'teacherGame.ready')}</p>
    <div className="teacher-game-actions">
      <button className={btn} onClick={()=>workspace.open('teacher')}>{t('flow.teacherMenu')}</button>
      {participants && !presenting && <button className={btn} aria-expanded={playersOpen} onClick={()=>setPlayersOpen(o=>!o)}>{t('flow.participation')}</button>}
      {workspace.playing && <button type="button" className={`${btn} teacher-game-primary`} disabled={workspace.pauseLocked || (!workspace.running && !workspace.canStart)} onClick={workspace.running ? workspace.pause : workspace.start}>{t(workspace.running ? 'teacherGame.pause' : 'flow.resume')}</button>}
      {workspace.pauseLocked && <span role="status" className="text-sm text-on-surface-variant">{t('teacherGame.livePauseHint')}</span>}
      {workspace.playing && onRestart && <button className={btn} onClick={onRestart} data-frame-restart>{t('gamePlay.restart')}</button>}
      {!presenting && <button className={`${btn} text-error`} onClick={workspace.exitPlay}>{t('teacherGame.leave')}</button>}
      {!presenting && game && <GameReportButton gameName={t(game.nameKey)} className={btn} />}
      {!presenting && <button className={btn} onClick={fullscreen ? onExitFullscreen : onFullscreen}>{t(fullscreen ? 'gamePlay.exitFullscreen' : 'gamePlay.fullscreen')}</button>}
    </div>
    {participants && playersOpen && <div className="absolute right-2 top-full z-40 mt-1 w-[min(28rem,92vw)] rounded-2xl border border-outline-variant bg-white p-4 text-left shadow-xl"><PlaySettings /></div>}
  </div>;
}
export function GameWorkspaceValidation() {
  const workspace = useGameWorkspace();
  const { t } = useTranslation();
  const presenting = usePresenting();
  if (!workspace?.validation || workspace.panel) return null;
  return <div className="relative z-20 flex flex-wrap items-center gap-3 p-3">
    <p className="text-error" role="status">{workspace.validation}</p>
    {presenting && !workspace.info?.loading && <button className={btn} onClick={() => workspace.open('settings')}>{t('flow.nativeEditor')}</button>}
  </div>;
}
