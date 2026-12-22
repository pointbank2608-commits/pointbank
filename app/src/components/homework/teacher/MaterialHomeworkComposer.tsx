import FixedWordPlan from './FixedWordPlan';
import {wordSchedule,type WordOptions} from '../../../lib/homework/wordSchedule';
import { dueInDays } from '../../../lib/homework/pacedHomework';
import { issueSettings, week, type IssueSettings } from '../../../lib/homework/issueSchedule';
import { guidedDeadline } from '../../../lib/homework/deadline';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchStudentsOfClass, fetchWordBank, fetchWordLists } from '../../../lib/api';
import type { ClassRow, Student } from '../../../lib/types';
import { fetchVideoClips } from '../../../lib/videoClips';
import { activitiesByKind, activityCapacity, activityQuantity, buildMaterialPlan, type Activity, type Material, type Settings } from '../../../lib/homework/materialPlan';
import { wordPosLookup, frequentMaterials, savedMaterials, homeworkEpisodes, type CatalogueMaterial, type HomeworkEpisode } from '../../../lib/homework/materialSources';
import { dispatchMaterials, type DispatchResult, type MaterialDispatch } from '../../../lib/homework/materialDispatch';
import HomeworkRoster, {RosterNotice,useHomeworkRoster} from '../../HomeworkRoster';
import { useHomeworkSeatSend } from './HomeworkSeatSend';
import { activityCountLabel, activityGroups } from '../../../lib/homework/activityGroups';
import { isViewing, withViewGoal, newDraft, validateItems } from '../../../lib/homework/blocks';
import { firstDayItems, pacedItems, pacedSchedule, validGoal } from '../../../lib/homework/pacedHomework';
import PacedHomework from './PacedHomework';
import { estimateMinutes } from '../../../lib/homework/build';
import { MAX_YOUTUBE_WATCH_VIEWS, type HwItemDraft } from '../../../lib/homework/types';
import AccessibleDialog from '../../AccessibleDialog';
import HomeworkPreview from './HomeworkPreview';
import HomeworkDeadlinePicker from './HomeworkDeadlinePicker';
import { masteryChecks } from '../../../lib/homework/dailySchedule';
import { vocabularyItems, vocabularyDays, vocabularyNewQuota, vocabularyReviewGames } from '../../../lib/homework/vocabularySchedule';
import { indexedReceipt, readDispatchReceipt, saveDispatchReceipt, clearDispatchReceipt } from '../../../lib/homework/dispatchReceipt';
import { formatHomeworkDeadline } from '../../../lib/homework/deadline';
import HomeworkMaterialSelection, { selectHomeworkMaterial, type ContentSelection } from './HomeworkMaterialSelection';
import type { FrequentWordView } from './FrequentWordPanel';
import MaterialReviewGames from './MaterialReviewGames';
import { buildReviewGames, reviewGameSource, type ReviewGame } from '../../../lib/homework/materialReviewGames';
import '../../../styles/homework-composer.css';
import '../../../i18n/materialHomeworkLocales';
import type { TFunction } from 'i18next';

type Kind = Material['kind'];
const kinds: Kind[] = ['word', 'sentence', 'scene', 'frequent'];
const categoryLabels = { word: 'categoryWord', sentence: 'categorySentence', scene: 'categoryScene', frequent: 'categoryFrequent' } as const;
const defaults: Settings = { activities: [], quantities: {}, spelling: 'first', mask: 1, writing: 'blank', role: '' };
type Form = IssueSettings & WordOptions & {
  request: string; step: number; categories: Kind[]; selected: Record<string, Settings & ContentSelection>; titleEdited?:boolean; gameEnabled:boolean; games:ReviewGame[];
  recipientClass?: string; editedRecipients?:boolean; students: string[]; title: string; due: string;
  youtubeSources?: Material[]; schedule?: 'once' | 'deadline' | 'mastery' | 'target'; dailyLimit?: number; frequentLimit?:boolean; paced?: boolean; pacedDue?:string; minutes?: number;
};
const fresh = (): Form => ({ request: crypto.randomUUID(), step: 0, categories: [], selected: {}, students: [],
  title: '', gameEnabled:false, games:[], due: '', frequentLimit:false });
function initialSettings(kind:Kind): Settings {
  return {...defaults,activities:kind==='word'||kind==='sentence'?activitiesByKind[kind]:[]};
}
function restore(key: string): Form {
  try {
    const form: Form = JSON.parse(localStorage.getItem(key) || 'null');
    if (form && typeof form.request === 'string' && Array.isArray(form.categories) && Array.isArray(form.students) &&
        form.selected && Object.values(form.selected).every(v => v && Array.isArray(v.activities))) {
      // Previously, every saved frequent-word draft used a daily new-word limit.
      const frequentLimit=Object.keys(form.selected).some(key=>key.startsWith('frequent/'));
      return { ...fresh(), frequentLimit, ...form };
    }
  } catch { /* older or damaged browser drafts do not change issued homework */ }
  return fresh();
}
const toggle = <T,>(items: T[], id: T) => items.includes(id) ? items.filter(item => item !== id) : [...items, id];
const keyOf = (source: Material) => `${source.kind}/${source.id}`;
function counts(materials: Material[], t: TFunction<'materialHomework'>) {
  const words = materials.filter(m => m.kind !== 'sentence').reduce((n, m) => n + m.cards.length, 0);
  const sentences = materials.reduce((n, m) => n + (m.kind === 'sentence' ? m.cards.length : m.scene?.lines.length ?? 0), 0);
  return [words > 0 && t('wordCount',{n:words}), sentences > 0 && t('sentenceCount',{n:sentences})].filter(Boolean).join(' · ');
}

type Catalogue = Partial<Record<Kind, CatalogueMaterial[]>>;
export default function MaterialHomeworkComposer({ initialDue, initialWordListId, academyId, classId, classes, ownerId, students, onCreated, onClose }: {
  initialDue?:string; initialWordListId?: string; academyId: string; classId: string; classes: ClassRow[]; ownerId: string; students: Student[];
  onCreated: (result: DispatchResult, targetClass:string) => void; onClose: () => void;
}) {
  const { t, i18n } = useTranslation('materialHomework');
  const en = i18n.language.startsWith('en');
  const cache = `classbank.hw.materials.v1.${ownerId}.${academyId}.${classId}`;
  const [form, setForm] = useState<Form>(()=> initialWordListId ? {
    ...fresh(), step:1, categories:['word'], selected:{['word/'+initialWordListId]:initialSettings('word')},
  } : {...fresh(),due:initialDue??''});
  const targetClass = form.recipientClass || classId;
  const receiptKey = cache + '.sending';
  const assign = useHomeworkSeatSend();
  const [pending, setPending] = useState<MaterialDispatch | null>(null);
  const [receipt,setReceipt] = useState<MaterialDispatch | null>(() => {
    try {
      const saved: MaterialDispatch | null = JSON.parse(localStorage.getItem(receiptKey) || 'null');
      return saved?.request && Array.isArray(saved.studentIds) && saved.studentIds.length > 0 ? saved : null;
    } catch { return null; }
  });
  const [notice, setNotice] = useState('');
  const [receiptLoading,setReceiptLoading] = useState(()=>indexedReceipt(receiptKey));
  const [receiptRetry,setReceiptRetry] = useState(0);
  const [lookupPos,setLookupPos]=useState<ReturnType<typeof wordPosLookup>>();
  const [catalogue, setCatalogue] = useState<Catalogue>({});
  const [episodes,setEpisodes] = useState<HomeworkEpisode[]>([]);
  const [episodeView,setEpisodeView] = useState({id:'',series:'',query:''});
  const [youtubeOpen,setYoutubeOpen] = useState(false);
  const [frequentView,setFrequentView] = useState<FrequentWordView>({school:'elementary',band:''});
  const [failed, setFailed] = useState<Kind[]>([]);
  const [revision, setRevision] = useState(0);
  const [roster, setRoster] = useState<{classId:string;students:Student[];error?:boolean}|null>(null);
  useEffect(() => {
    if (targetClass === classId) return;
    let live = true;
    setRoster(null);
    fetchStudentsOfClass(targetClass).then(students => { if (live) setRoster({classId:targetClass,students}); })
      .catch(() => { if (live) setRoster({classId:targetClass,students:[],error:true}); });
    return () => { live = false; };
  }, [classId, targetClass, revision]);
  const classStudents = targetClass === classId ? students : roster?.classId === targetClass ? roster.students : [];
  const [preview, setPreview] = useState<HwItemDraft[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(()=>{
    if(!indexedReceipt(receiptKey)) return;
    let live=true;
    setReceiptLoading(true);
    void readDispatchReceipt(receiptKey).then(saved=>{if(live){setReceipt(saved);setReceiptLoading(false);}})
      .catch(()=>{if(live)setError(en?'Could not restore the saved dispatch. Retry before sending new homework.':'보관한 발송 요청을 불러오지 못했어요. 다시 불러온 뒤 진행해 주세요.');});
    return ()=>{live=false;};
  },[receiptKey,receiptRetry,en]);
  const lock = useRef(false);
  useEffect(() => {
    // Unsent drafts from older versions are no longer restored. Keep attempted dispatches for idempotent retries.
    try { if (!localStorage.getItem(receiptKey)) localStorage.removeItem(cache); } catch { /* The new draft lives in memory. */ }
  }, [cache, receiptKey]);
  useEffect(() => {
    let active = true;
    setFailed([]);
    function failedKinds(...keys: Kind[]) {
      if (active) setFailed(previous => [...previous, ...keys]);
    }
    setCatalogue({});
    for (const kind of ['word', 'sentence'] as const) {
      void fetchWordLists(academyId, classId, kind, 'includeShared').then(rows => {
        if (active) setCatalogue(old => ({ ...old, [kind]: savedMaterials(rows) }));
      }).catch(() => failedKinds(kind));
    }
    void fetchVideoClips().then(rows => {
      if (active) {
        const available = homeworkEpisodes(rows);
        setEpisodes(available);
        setCatalogue(old => ({ ...old, scene: available.flatMap(episode=>episode.materials) }));
      }
    }).catch(() => failedKinds('scene'));
    void fetchWordBank().then(rows => {
      if (!active) return;
      setLookupPos(()=>wordPosLookup(rows));
      setCatalogue(old => ({ ...old, frequent: frequentMaterials(rows) }));
    }).catch(() => failedKinds('frequent'));
    return () => { active = false; };
  }, [academyId, classId, revision]);
  function edit(patch: Partial<Form>) {
    setError('');
    setForm(old => ({ ...old, ...patch }));
  }
  const materials = useMemo<CatalogueMaterial[]>(() => [...kinds.flatMap(kind => catalogue[kind] ?? []), ...(form.youtubeSources ?? [])], [catalogue, form.youtubeSources]);
  const selected = useMemo(() => materials.filter(m => form.selected[keyOf(m)]).map(m => selectHomeworkMaterial(m, form.selected[keyOf(m)])), [materials, form.selected]);
  const videoCount=selected.reduce((n,s)=>n+(s.youtubeVideos?.length??0),0);
  const counts = Object.fromEntries(kinds.map(kind=>[kind,new Set(selected.filter(m=>m.kind===kind&&!m.youtubeVideos).map(m=>m.episode?.id ?? m.id)).size])) as Record<Kind,number>;
  counts.frequent=selected.filter(m=>m.kind==='frequent').reduce((n,m)=>n+m.cards.length,0);
  function setWords(ids:Set<string>){
    const selected={...form.selected};
    for(const key of Object.keys(selected))if(key.startsWith('frequent/'))delete selected[key];
    const remaining=new Set(ids);
    // Keep unchanged selections on their original source, including shared school vocabulary.
    for(const source of catalogue.frequent??[]){
      const key=keyOf(source),old=form.selected[key];
      if(!old||source.school?.id===frequentView.school)continue;
      const cardIds=(old.cardIds??source.cards.map(c=>c.id)).filter(id=>remaining.delete(id));
      if(cardIds.length)selected[key]={...old,cardIds};
    }
    const priority=(m:CatalogueMaterial)=>Number(m.school?.id===frequentView.school)*2+Number(!!m.essential);
    const sources=[...(catalogue.frequent??[])].sort((a,b)=>priority(b)-priority(a));
    for(const source of sources){
      const cardIds=source.cards.map(c=>c.id).filter(id=>remaining.delete(id));
      if(!cardIds.length)continue;
      const key=keyOf(source);
      if(selected[key])cardIds.push(...selected[key].cardIds??[]);
      selected[key]={...(form.selected[key]??initialSettings('frequent')),cardIds};
    }
    edit({selected});
  }
  const totalSelected = kinds.reduce((n,k)=>n+counts[k],videoCount);
  const selectedLabels = kinds.filter(k=>counts[k]).map(k=>en ? t(categoryLabels[k])+' '+counts[k] :
    ({word:'단어장',sentence:'문장',scene:'애니메이션',frequent:'빈출 단어'})[k]+' '+counts[k]+'개');
  if(videoCount)selectedLabels.splice(selectedLabels.length-Number(!!counts.frequent),0,(en?'YouTube ':'유튜브 영상 ')+videoCount+(en?'':'개'));
  const selectedKeys = Object.keys(form.selected);
  const missing = selectedKeys.filter(key => !selected.some(m => keyOf(m) === key));
  const wordOnly = selected.length>0 && selected.every(m=>m.kind==='word'||m.kind==='frequent');
  const hasFrequent=wordOnly && selected.some(m=>m.kind==='frequent');
  const fixed = wordOnly && !!form.paced && !!form.fixed;
  const paced = wordOnly && !!form.paced && !fixed;
  const minutes = form.minutes ?? 20;
  const vocabulary = fixed || paced || (hasFrequent && !!form.frequentLimit);
  const plans = useMemo(() => {
    if(form.step===0)return [];
    const positions = new Map<number,number[]>();
    return selected.map(material => {
      const settings = form.selected[keyOf(material)];
      const capacities = Object.fromEntries(activitiesByKind[material.kind].map(activity =>
        [activity, activityCapacity(material, activity, settings)]));
      // Keep the teacher's choices intact when a temporarily smaller selection is ineligible.
      const activities = settings.activities.filter(activity => capacities[activity] > 0);
      return { material, capacities, activities, ...buildMaterialPlan(material, {...settings, activities}, [], {positions,lookupPos}) };
    });
  }, [selected, form.selected, lookupPos, form.step===0]);
  const wordChecks=useMemo(()=>masteryChecks(plans,[],en),[plans,en]);
  const gamePlan=useMemo(()=>vocabulary ? vocabularyReviewGames(selected,form.gameEnabled?form.games:[],wordChecks,en) : buildReviewGames(selected,form.gameEnabled?form.games:[],en),[vocabulary,selected,form.gameEnabled,form.games,wordChecks,en]);
  const emptySources = selected.filter(m => m.kind !== 'scene' && !m.cards.length);
  const items = useMemo(() => [...plans.flatMap(plan => plan.items), ...gamePlan.items], [plans, gamePlan]);
  const checks = useMemo(() => vocabulary ? wordChecks : masteryChecks(plans, gamePlan.items, en), [vocabulary,wordChecks,plans,gamePlan,en]);
  const schedule = fixed || paced ? 'deadline' : vocabulary ? (form.schedule === 'deadline' || form.schedule === 'target' ? form.schedule : 'mastery') : form.schedule === 'deadline' ? 'deadline' : wordOnly && form.schedule==='mastery' ? 'mastery' : 'once';
  const dailyLimit = fixed ? form.fixedCount??10 : form.dailyLimit ?? 10;
  const vocabularyPlan = useMemo(() => vocabularyItems(items.filter(item=>item.kind!=='game'), checks), [items, checks]);
  const custom = useMemo(()=>paced ? pacedItems(vocabularyPlan.items,checks,gamePlan.items,en) : null,[paced,vocabularyPlan,checks,gamePlan.items,en]);
  const repeating = schedule==='deadline' && !vocabulary;
  const today=dueInDays(1).slice(0,10);
  const videos=items.filter(isViewing).length;
  const fixedPlan=wordSchedule(form,checks.length,today,en);
  const due = fixed ? (fixedPlan.spec.end?guidedDeadline(fixedPlan.spec.end):'') : schedule==='mastery' ? '' : paced ? form.pacedDue ?? '' : repeating ? form.end ?? '' : form.due;
  const options=issueSettings(form,repeating,due,today,videos,en);
  const {spec,goal,cap}=options;
  const scheduledItems = custom ? custom.items : vocabulary ? [...vocabularyPlan.items,...gamePlan.items] :
    schedule==='mastery' ? [...items,...checks] : items.map(item=>withViewGoal(item,goal,cap));
  const amount=(kind:'word'|'sentence')=>plans.reduce((n,p)=>{
    if(kind==='sentence'?p.material.kind!=='sentence':!['word','frequent'].includes(p.material.kind))return n;
    const settings=form.selected[keyOf(p.material)];
    return n+Math.max(0,...p.activities.map(a=>activityQuantity(settings,a,p.capacities[a])));
  },0);
  const words=amount('word'), sentences=amount('sentence');
  const study=[words&&t('wordCount',{n:words}),sentences&&t('sentenceCount',{n:sentences})].filter(Boolean).join(' · ');
  const weekdayNames=en?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:[...'월화수목금토일'];
  const modeNames=en?['Once','Repeat on selected days','Personalized daily plan']:['한 번만 발행','매일 자동 발행','학생별 자동 분할 학습'];
  const mode=paced||vocabulary||schedule==='mastery'?2:repeating?1:0;
  const modeLabel=modeNames[mode];
  const daysLeft = vocabularyDays(due);
  const newQuota = vocabularyNewQuota(checks.length, daysLeft);
  const saved=useHomeworkRoster();
  const recipients=form.editedRecipients || form.students.length ? form.students : saved.snapshot?.ids??[];
  const targets = classStudents.filter(s => recipients.includes(s.id)).map(s => s.id).sort();
  const issues: string[] = [...gamePlan.issues];
  if (emptySources.length) issues.push(t('emptySelection'));
  const configured = plans.every(plan => plan.activities.length > 0 || (!vocabulary &&
    (gamePlan.items.length > 0 && form.games.some(game => reviewGameSource([plan.material], game, en).cards.length > 0))));
  for (const plan of plans) if (plan.material.kind !== 'sentence') issues.push(...plan.issues);
  if (items.length) {
    if (form.step===2 && !vocabulary && (new Set(items.map(item => item.config.block?.groupKey)).size > 60 ||
        new TextEncoder().encode(JSON.stringify(items)).byteLength > 1000000)) issues.push(wordOnly?(en?'Select a personalized daily plan for large word lists.':'단어가 많아요. 학생별 자동 분할 학습을 선택해 주세요.'):t('large'));
    for (let i = 0; i < items.length; i += 60) issues.push(...validateItems(items.slice(i, i + 60)));
  }
  const invalidDue = schedule!=='mastery' && items.length > 0 && !!due && !(Date.parse(due) > Date.now());
  const sources = new Map<string,string>();
  for (const m of selected) sources.set(m.episode ? 'episode/' + m.episode.id : keyOf(m), m.episode?.name ?? m.name);
  const [creationDate] = useState(() => new Date());
  const date = creationDate.toLocaleDateString(en ? 'en-US' : 'ko-KR', { timeZone:'Asia/Seoul', month:'long', day:'numeric' });
  const generatedTitle = sources.size === 1 ? [...sources.values()][0] : date + (en ? ' English homework' : ' 영어 숙제');
  const title = pending?.draft?.title ?? (form.titleEdited || form.title ? form.title : generatedTitle);
  const assignmentTitle = title.trim();
  const configValid = !missing.length && !issues.length && plans.every(plan=>!plan.issues.length) && configured && items.length > 0;
  const scheduleIssue = mode!==2 ? options.issue : fixed && fixedPlan.issue ? fixedPlan.issue : paced && (!custom?.valid || vocabularyPlan.unsupported)
    ? (en?'Select word activities with distinct meanings for the initial quiz.':'뜻 진단을 만들 수 있도록 뜻이 서로 다른 단어 두 개 이상과 단어 활동을 골라 주세요.')
    : paced && !validGoal(minutes) ? (en?'Choose 1–180 minutes.':'하루 목표 시간은 1~180분으로 입력해 주세요.')
    : paced && (invalidDue || daysLeft < 2) ? (en?'Allow at least two days including today.':'오늘을 포함해 2일 이상으로 정해 주세요. 하루 숙제는 한 번만 발행을 선택하세요.')
    : vocabulary && (!checks.length || vocabularyPlan.unsupported || selected.some(m => m.kind !== 'frequent' && m.kind !== 'word'))
    ? (en?'Use word materials and word activities for a vocabulary plan. Assign sentences and videos separately.':'빈출 단어는 단어 활동으로 구성해 주세요. 문장·영상은 별도 숙제로 보내 주세요.')
    : vocabulary && !paced && (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 100) ? (en?'Choose 1–100 new words per day.':'하루 새 단어는 1~100개로 정해 주세요.')
    : vocabulary && (scheduledItems.length > 25000 || new TextEncoder().encode(JSON.stringify(scheduledItems)).length > 10000000) ? t('large')
    : (schedule === 'deadline' || schedule === 'target') && !due ? (en?'Choose the last practice day.':'매일 연습할 마지막 날짜를 골라 주세요.')
    : schedule === 'mastery' && !checks.length ? (en?'Choose word materials for mastery checks.':'단어별 확인이 가능한 단어 자료를 골라 주세요.')
    : !vocabulary && schedule === 'mastery' && (new TextEncoder().encode(JSON.stringify(scheduledItems)).length > 1000000 ||
        new Set(scheduledItems.map(i=>i.config.block?.groupKey)).size > 60) ? t('large')
    : vocabulary && schedule === 'target' && (daysLeft < 3 || newQuota > dailyLimit)
      ? (en?`Allow at least ${Math.ceil(checks.length / dailyLimit) + 2} days, including two later recall days, or adjust the range/daily limit.`:`이 범위는 이후 두 날의 확인을 포함해 최소 ${Math.ceil(checks.length / dailyLimit) + 2}일이 필요해요. 마감일·범위·하루 새 단어 상한을 조정해 주세요.`) : '';
  const ready = !receiptLoading && configValid && !!assignmentTitle && !invalidDue && !scheduleIssue && targets.length > 0;
  const step = pending ? 2 : form.step;
  const heading = t(step === 0 ? 'choose' : step === 1 ? 'configure' : 'sendHeading');
  const sourceValid = selected.some(m=>m.kind!=='scene' || m.youtubeVideos?.length || m.cards.length || m.scene?.lines.length || (!form.selected[keyOf(m)].cardIds && !form.selected[keyOf(m)].lineIds))
    && !missing.length && !emptySources.length;
  const dismissal = () => {
    if (!busy) onClose();
  };

  function choose(m: Material) { chooseMany([m], !form.selected[keyOf(m)]); }
  function chooseMany(sources: Material[], include: boolean) {
    const next = {...form.selected};
    for(const m of sources) {
      const key = keyOf(m);
      if (!include) delete next[key];
      else if (!next[key]) next[key] = initialSettings(m.kind);
    }
    edit({ selected: next });
  }
  function setVideos(youtubeSources:Material[]) {
    const selected={...form.selected};
    for(const m of form.youtubeSources??[])delete selected[keyOf(m)];
    for(const m of youtubeSources)selected[keyOf(m)]=form.selected[keyOf(m)]??{...defaults,activities:['watch']};
    edit({youtubeSources,selected});
  }
  function category(kind: Kind) {
    if (form.categories[0] !== kind) edit({ categories: [kind] });
  }
  function configure(m: Material, patch: Partial<Settings> & ContentSelection) {
    const key = keyOf(m);
    if (!m.scene && patch.cardIds?.length===0) return chooseMany([m],false);
    if (!form.selected[key] && !patch.cardIds?.length) return;
    const initial= form.selected[key] ?? initialSettings(m.kind);
    const next = {...initial,...patch};
    if (m.scene && (patch.cardIds || patch.lineIds)) {
      const filtered = selectHomeworkMaterial(m,next);
      const lines = filtered.scene?.lines ?? [];
      next.activities = next.activities.filter(activity=>{
        if(activity==='sceneWords') return filtered.cards.length>0;
        if(activity==='echo'||activity==='shadow') return lines.length>0;
        return activity!=='dub'||lines.some(line=>line.speaker);
      });
      if(next.role && !lines.some(line=>line.speaker===next.role)) next.role='';
      if(next.activities.length!==form.selected[key].activities.length || next.role!==form.selected[key].role) setNotice(t('removedOptions'));
    }
    if (patch.cardIds || patch.lineIds || patch.meanings || patch.writing || patch.spelling || patch.role) {
      const filtered = selectHomeworkMaterial(m, next);
      const quantities = { ...next.quantities };
      // An unset quantity follows the full selection. Only clamp explicit counts, even if unchecked.
      for (const activity of activitiesByKind[m.kind]) {
        const count = quantities[activity];
        if (count === undefined) continue;
        const maximum = activityCapacity(filtered, activity, next);
        if (maximum && count > maximum) quantities[activity] = maximum;
      }
      next.quantities = quantities;
    }
    edit({ selected:{...form.selected,[key]:next} });
  }

  async function send() {
    if (lock.current || step !== 2 || (!pending && !ready)) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      let payload = pending;
      if (!payload) {
        payload = { classId:targetClass, request: form.request, studentIds: targets, due: schedule === 'mastery' ? '' : due, project: null,
          draft: { ...newDraft(), title: assignmentTitle, items:scheduledItems, ...(fixed ? {issueDays:fixedPlan.spec} : repeating && {issueDays:spec}), ...(schedule !== 'once' && {dailySchedule:schedule}),
            vocabulary:custom ? {version:2,minutes,secondsPerWord:custom.seconds}
              : vocabulary ? {version:1,dailyLimit} : undefined } };
        // Preserve the exact randomized questions and request across a lost response or reload.
        const previous = localStorage.getItem(receiptKey);
        if (previous && JSON.parse(previous).request !== payload.request) throw Error(t('pending'));
        try { localStorage.setItem(cache,JSON.stringify(form)); await saveDispatchReceipt(receiptKey,payload); }
        catch { throw Error(t('retryNote')); }
        setPending(payload);
      }
      const result = payload.draft && !payload.project
        ? {assignment:await assign(payload.classId,payload.draft,payload.studentIds,payload.due,payload.request,payload.studentIds),project:null}
        : await dispatchMaterials(payload);
      if (!result.assignment && !result.project) return;
      localStorage.removeItem(cache);
      await clearDispatchReceipt(receiptKey);
      onCreated(result, payload.classId);
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : (cause as {message?:string})?.message;
      // A database rejection rolls back the operation. Transport failure leaves
      // the commit status unknown; retry that exact payload before editing it.
      if (/^[0-9A-Z]{5}$/.test((cause as {code?:string})?.code ?? '')) {
        await clearDispatchReceipt(receiptKey);
        localStorage.removeItem(cache);
        setReceipt(null);
        setPending(null);
      }
      setError(`${t('sendError')}${detail ? ' (' + detail + ')' : ''}`);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const sendItems = (pending?.draft?.items ?? scheduledItems).map((item, index) => ({ ...item, id: String(index) }));
  const summaryTypes = new Set<string>();
  const summarySources = new Map<string, {name:string; rows:{name:string; count:string}[]}>();
  for (const group of activityGroups(sendItems)) {
    const item = sendItems[group.indices[0]];
    const game = item.kind === 'game';
    // Material plans encode [kind, source ID, activity, options] in the published group key.
    const [kind,id] = game || !group.key.startsWith('[') ? [] : JSON.parse(group.key);
    const typeName = item.config.youtubePlaylist ? (en?'YouTube':'유튜브 영상') : game ? (en ? 'Review games' : '복습 게임') : kinds.includes(kind) ? t(categoryLabels[kind as Kind]) : '';

    if (typeName) summaryTypes.add(typeName);
    const key = game ? 'game' : id ? JSON.stringify([kind,id]) : group.materialName ?? group.key;
    const section = summarySources.get(key) ?? {name:group.materialName || typeName, rows:[]};
    section.rows.push({name:group.title, count:activityCountLabel(item,group.count,en)});
    summarySources.set(key,section);
  }
  const textSources = plans.filter(p=>p.material.kind!=='scene');
  const summaryStudy = textSources.length===1 && textSources[0].material.kind==='frequent' && textSources[0].material.name.endsWith(' '+words) ? textSources[0].material.name+(en?' words':'단어') : study && textSources.length===1 ? textSources[0].material.name+' '+study : study;
  const nextButton = <button data-tour={step===0?'configure':'recipients'} type="button" className="hw-forward" disabled={step===0 ? !sourceValid : !configValid}
    onClick={()=>{setNotice('');edit({step:step+1});}}>{t(step===0 ? 'toConfigure' : 'toStudents')} <span aria-hidden>→</span></button>;
  return <section className="hw-studio" aria-label={heading}>
    <nav className="hw-breadcrumb" aria-label={t('path')}><span>{t('ourClass')}</span><span aria-hidden>›</span>
      <button type="button" onClick={dismissal} disabled={busy}>{t('homework')}</button><span aria-hidden>›</span><span>{t('newHomework')}</span></nav>
    <h1>{heading}</h1>
    {step === 0 && <p className="hw-intro">{t('chooseHelp')}</p>}
    {receipt && !pending && <button type="button" onClick={()=>{
      setForm({...restore(cache),recipientClass:receipt.classId,students:receipt.studentIds,step:2});
      setPending(receipt);
    }}>{en?'Review previous dispatch attempt':'이전 발송 요청 확인'}</button>}
    {pending && !busy && <p role="status">{t('pending')}</p>}
    {notice && <p role="status">{notice}</p>}
    {receiptLoading && <p role="status">{en?'Restoring saved dispatch…':'보관한 발송 요청을 불러오는 중…'} <button type="button" onClick={()=>setReceiptRetry(n=>n+1)}>{en?'Retry':'다시 불러오기'}</button></p>}
    <fieldset className="hw-studio-body" disabled={busy || !!pending || receiptLoading}>
      {step === 0 && <>
        <HomeworkMaterialSelection catalogue={catalogue} categories={form.categories} selected={form.selected}
          youtubeOpen={youtubeOpen} onYoutube={setYoutubeOpen} youtubeSources={form.youtubeSources ?? []} onVideos={setVideos} onWords={setWords}
          episodes={episodes} episodeView={episodeView} onEpisodeView={setEpisodeView}
          frequentView={frequentView} onFrequentView={setFrequentView}
          failed={failed} counts={{...counts,youtube:videoCount}} onCategory={category} onChoose={choose} onChooseMany={chooseMany} onConfigure={configure}
          onRetry={()=>setRevision(n=>n+1)}/>
        {!!missing.length && <p role="status">{t('missing')}</p>}
        {!!emptySources.length && <p role="status">{t('emptySelection')}</p>}
      </>}
      {step === 1 && <>
        {!!missing.length && (failed.includes('word') ?
          <p role="alert">{en?'Could not load this word list.':'단어장을 불러오지 못했어요.'} <button type="button" className="hw-back" onClick={()=>setRevision(n=>n+1)}>{en?'Retry':'다시 시도'}</button></p> :
          catalogue.word ? <p role="alert">{t('missing')} <button type="button" className="hw-back" onClick={()=>edit({step:0,selected:Object.fromEntries(Object.entries(form.selected).filter(([k])=>!missing.includes(k)))})}>{en?'Choose materials':'자료 다시 선택'}</button></p> :
          <p role="status">{en?'Loading word list…':'단어장을 불러오고 있어요.'}</p>)}
        {plans.map(plan => <div key={keyOf(plan.material)}><MaterialOptions material={plan.material} settings={form.selected[keyOf(plan.material)]}
          minutes={plan.items.length && (plan.material.kind === 'word' || plan.material.kind === 'frequent') ? estimateMinutes(plan.items) : undefined}
          activities={plan.activities} capacities={plan.capacities} onChange={patch => configure(plan.material,patch)}/>
          {plan.material.kind==='sentence' && !!plan.issues.length && <div role="status" className="hw-studio-issue">
            {plan.issues.map(issue=><p key={issue}>{issue}</p>)}
            <button type="button" onClick={()=>edit({step:0})}>{en?'Edit selected sentences':'선택한 문장 보완하기'}</button>
          </div>}</div>)}
        {vocabulary && <p className="text-sm text-slate-600">{en?'Choose word activities, then add review games. Games use today’s words and familiar partners; boards needing more words appear when ready. Game scores do not count as independent recall.':'단어 활동에 복습 게임을 함께 넣을 수 있어요. 오늘 단어와 이미 익힌 짝으로 진행하며, 필요한 단어 수가 모인 날에 나와요. 게임 정답은 혼자 확인한 근거와 구분해요.'}</p>}
        {!missing.length && <MaterialReviewGames materials={selected} games={form.games} en={en}
          onGames={games=>edit({games,gameEnabled:games.length>0})}/>}
        <button type="button" className="hw-assignment-preview" disabled={!items.length || plans.some(plan => plan.issues.length > 0) || !!issues.length || ((fixed||paced) && !!scheduleIssue)}
          onClick={()=>setPreview(custom ? firstDayItems(custom.items,pacedSchedule(checks.length,daysLeft,minutes,custom.seconds)[0].fresh) : fixed ? scheduledItems.filter(i=>{const b=i.config.block;return (b?.vocabularyKeys??[b?.vocabularyKey]).every(k=>k && Number(k.slice(3))<dailyLimit)}) : scheduledItems)}>{t('preview')}{(fixed||paced) && (en?' · Day 1':' · 1일차')}</button>
        {!configured && !missing.length && <p className="hw-issue-error">{en?"Choose at least one activity.":"학습 활동을 한 개 이상 선택해 주세요."}</p>}
        {!!issues.length && <div role="status" className="hw-studio-issue">{[...new Set(issues)].map(issue=><p key={issue}>{issue.split(' / ')[en?1:0] || issue}</p>)}</div>}
      </>}
      {step === 2 && <>
        <label className="hw-form-row"><b>{t('title')}</b><input value={title} maxLength={120} onChange={e=>edit({title:e.target.value,titleEdited:true})}/></label>
        {!assignmentTitle && <p role="alert" className="hw-issue-error">{t('emptyTitle')}</p>}
        <label className="hw-form-row"><b>{t('sendClass')}</b><select value={targetClass} onChange={e=>edit({recipientClass:e.target.value,students:[],editedRecipients:false})}>
          {classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="hw-form-row"><b id="hw-recipients">{t('sendStudents')}</b><div role="group" aria-labelledby="hw-recipients">
          {roster?.error && roster.classId === targetClass && <p role="alert">{t('rosterError')} <button type="button" onClick={()=>setRevision(n=>n+1)}>{t('reload')}</button></p>}
          <RosterNotice/>
          <HomeworkRoster {...saved} classId={targetClass} onSaved={()=>edit({students:[],editedRecipients:false})}/>
          <button type="button" className="text-sm font-bold text-primary underline" disabled={!saved.snapshot} onClick={()=>edit({students:[],editedRecipients:false})}>숙제 학생부 다시 선택</button>
          <div className="hw-student-chips">{classStudents.map(s=><label key={s.id}><input type="checkbox" checked={targets.includes(s.id)} onChange={()=>edit({editedRecipients:true,students:toggle(targets,s.id)})}/>{s.name}</label>)}</div>
          <div className="hw-recipient-count"><button type="button" disabled={!classStudents.length} onClick={()=>edit({editedRecipients:true,students:targets.length===classStudents.length ? [] : classStudents.map(s=>s.id)})}>
            {t(targets.length && targets.length===classStudents.length ? 'clearAll' : 'selectAll')}</button> · {t('selectedCount',{total:classStudents.length,n:targets.length})}</div>
          {!targets.length && <p className="hw-issue-error" role="alert">{en?'Select recipients.':'숙제를 받을 학생을 선택해 주세요.'}</p>}
        </div></div>
        <div className="hw-form-row"><b id="hw-schedule">{en?'Study mode':'학습 방식'}</b>
          <div>
            <div className="hw-student-chips hw-issue-modes" role="radiogroup" aria-labelledby="hw-schedule">
              {modeNames.map((name,i)=><label key={name}>
                <input type="radio" name="hw-frequency" checked={mode===i} disabled={i===2&&!wordOnly}
                  onChange={()=>edit(i===2?{paced:true,pacedDue:form.pacedDue??dueInDays(5),frequentLimit:false,schedule:'once'}:
                    {paced:false,frequentLimit:false,schedule:i===1?'deadline':'once',start:form.start??guidedDeadline(today)})}/>{name}
              </label>)}
            </div>
            {!wordOnly && <p className="hw-muted">{en?'Personalized plans require word materials only.':'학생별 자동 분할 학습은 단어 숙제만 선택했을 때 사용할 수 있어요.'}</p>}
          </div>
        </div>
        {mode===2 && wordOnly && <>
          <div className="hw-form-row"><b>{en?'Split by':'분할 기준'}</b><div className="hw-student-chips">
            {[true,false].map(byCount=><label key={String(byCount)}><input type="radio" name="splitBasis" checked={byCount?fixed:paced} onChange={()=>edit({fixed:byCount,paced:true,frequentLimit:false,schedule:'once',pacedDue:form.pacedDue??dueInDays(5)})}/>
              {byCount?(en?'Daily word count':'하루 단어 수'):(en?'Daily time goal':'하루 목표 시간')}</label>)}
          </div></div>
          {fixed&&<FixedWordPlan plan={fixedPlan} today={today} custom={form.customWeek} en={en} words={checks.map(c=>c.content.questions[0].word??'')} edit={edit}/>}
          <details open={!paced&&!fixed||undefined}><summary className="text-sm cursor-pointer text-slate-600">{en?'Advanced options':'상세 학습 설정'}</summary>
          <div className="hw-form-row"><b>{en?'Word practice':'단어 학습'}</b>
          <select aria-label={en?'Word practice':'단어 학습'} value={fixed?'fixed':paced?'paced':vocabulary?'limited':'mastery'}
            onChange={e=>edit({fixed:e.target.value==='fixed',paced:['fixed','paced'].includes(e.target.value),frequentLimit:e.target.value==='limited',schedule:e.target.value==='paced'?'once':'mastery'})}>
            <option value="fixed">{en?'Fixed count':'하루 새 단어 고정 분량'}</option>
            <option value="paced">{en?'By time and deadline':'하루 목표 시간에 맞춰 나누기'}</option>
            {!!checks.length && <option value="mastery">{en?'Until recalled':'다 외울 때까지'}</option>}
            {hasFrequent && <option value="limited">{en?'Set new word limit':'하루 새 단어 수를 정해서 나누기'}</option>}
          </select></div></details></>}
        {repeating && <>
          <div className="hw-form-row"><b>{en?'Issue period':'발행 기간'}</b>
            <div><div className="hw-issue-range">
              <HomeworkDeadlinePicker en={en} compactLabel={en?'Start date':'시작일'} minDay={today} value={guidedDeadline(spec.start)} onChange={start=>edit({start})}/>
              <span>~</span>
              <HomeworkDeadlinePicker en={en} compactLabel={en?'End date':'종료일'} minDay={spec.start||today} value={due} onChange={end=>edit({end})}/>
            </div>{options.dateError && <p className="hw-issue-error" role="alert">{options.dateError}</p>}</div>
          </div>
          <div className="hw-form-row"><b id="hw-weekdays">{en?'Issue days':'발행 요일'}</b>
            <div><div role="group" aria-labelledby="hw-weekdays" className="hw-issue-week">
              {week.map(d=><button type="button" key={d} aria-pressed={spec.weekdays.includes(d)}
                onClick={()=>edit({weekdays:toggle(spec.weekdays,d).sort()})}>{weekdayNames[d-1]}</button>)}
            </div>{options.dayError && <p className="hw-issue-error" role="alert">{options.dayError}</p>}</div>
          </div>
        </>}
        {custom && <PacedHomework due={form.pacedDue??''} minutes={minutes} total={checks.length}
          seconds={custom.seconds} en={en} issue={scheduleIssue} edit={edit}/>}
        {vocabulary && !paced && !fixed && <>
          <div className="hw-form-row"><b id="hw-vocabulary-mode">{en?'Vocabulary goal':'빈출 단어 학습 방식'}</b>
            <div className="hw-student-chips" role="group" aria-labelledby="hw-vocabulary-mode">
              {([['mastery','외울 때까지','Until memorized'],['deadline','마감일까지','Until the deadline'],['target','마감일까지 외우도록','Plan to memorize by the deadline']] as const).map(([mode,ko,label]) =>
                <label key={mode}><input type="radio" name="hw-vocabulary-mode" checked={schedule===mode} onChange={()=>edit({schedule:mode,...(mode==='mastery'?{due:''}:{})})}/>{en?label:ko}</label>)}
            </div></div>
          <label className="hw-form-row"><b>{en?'Daily new-word limit':'하루 새 단어 상한'}</b><input type="number" min={1} max={100} value={dailyLimit} onChange={e=>edit({dailyLimit:Number(e.target.value)})}/></label>
          <p className="text-sm text-slate-600">{en?`Up to ${dailyLimit * 2} review words each day. Recall checks begin on a later day; two correct first answers on separate later days confirm a word.`:`복습은 하루 최대 ${dailyLimit * 2}개예요. 익힌 다음 날부터, 서로 다른 두 날에 힌트 없이 첫 답을 맞히면 확인 완료로 표시해요.`}</p>
        </>}
        {!paced && !fixed && vocabulary && schedule!=='mastery' && <div className="hw-date-row"><HomeworkDeadlinePicker value={form.due} required={schedule==='deadline'||schedule==='target'} onChange={due=>edit({due})} en={en}/></div>}
        {!paced && mode===2 && scheduleIssue && <p className="hw-issue-error" role="alert">{scheduleIssue}</p>}
        {vocabulary && !paced && !fixed && !scheduleIssue && <p role="status" className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-blue-950">
          {schedule==='mastery' ? (en?`Study ${checks.length} words with no deadline until all are confirmed.`:`단어 ${checks.length}개를 마감일 없이, 모두 확인할 때까지 나눠 학습해요.`)
            : schedule==='deadline' ? (en?`Study through ${formatHomeworkDeadline(form.due,'en')}. Confirmed words return for weekly review; the deadline does not mean every word is memorized.`:`${formatHomeworkDeadline(form.due,'ko')}까지 나눠 학습해요. 확인한 단어도 주간 복습하고, 기간 종료와 암기 완료는 구분해요.`)
            : (en?`Plan about ${newQuota} new words per day, with later recall days, through ${formatHomeworkDeadline(form.due,'en')}. The plan adapts within your limit; missed days or incorrect answers may require more time.`:`${formatHomeworkDeadline(form.due,'ko')}까지 하루 새 단어 약 ${newQuota}개와 이후 확인을 계획해요. 남은 범위·기간에 따라 승인한 상한 안에서 조절하고, 결석·오답으로 목표가 어려워지면 알려줘요.`)}
        </p>}
        {mode===0 && <>
          <div className="hw-date-row"><HomeworkDeadlinePicker required en={en} value={due} onChange={due=>edit({due})}/></div>
          {options.dateError && <p role="alert" className="hw-issue-error">{options.dateError}</p>}
        </>}
        {!!videos && mode!==2 && <>
          {repeating ? <WatchCountInput label={en?'Daily views per video':'하루 영상 시청 횟수'} daily en={en} value={goal} max={MAX_YOUTUBE_WATCH_VIEWS} onChange={dailyViews=>edit({dailyViews})}/> : <>
            <WatchCountInput label={en?'Total views per video':'영상 한 편당 총 시청 횟수'} en={en} value={goal} max={MAX_YOUTUBE_WATCH_VIEWS}
              onChange={totalViews=>edit({totalViews,dailyCap:Math.min(cap,totalViews||cap)})}/>
            <WatchCountInput label={en?'Daily maximum':'하루 최대 시청 횟수'} en={en} value={cap} max={goal} onChange={dailyCap=>edit({dailyCap})}/>
          </>}
          {options.videoError && <p className="hw-issue-error" role="alert">{options.videoError}</p>}
        </>}
        {mode!==2 && !options.issue && <p role="status" className="hw-issue-guide">{options.guide(study)}</p>}
        {mode===2 && !vocabulary && !scheduleIssue && <p className="hw-issue-guide">{en?'Repeat until every word is recalled.':'서로 다른 두 날에 힌트 없이 맞힌 단어는 빠져요.'}</p>}
        <details className="hw-dispatch-summary">
          <summary><b>{t('summary')}</b><span>{[summaryStudy,(videos>videoCount)&&(en?(videos-videoCount)+' scenes':'애니메이션 '+(videos-videoCount)+'편'),videoCount&&(en?'YouTube '+videoCount:'유튜브 영상 '+videoCount+'개')].filter(Boolean).join(' · ')||[...summaryTypes].join(' · ')}</span><span className="hw-summary-toggle">{en ? 'Details' : '상세 보기'}</span></summary>
          <section><strong>{modeLabel}</strong>
            {fixed && <p>{fixedPlan.spec.start} ~ {fixedPlan.spec.end} · {fixedPlan.spec.weekdays.map(n=>weekdayNames[n-1]).join(' ')} · {en?'New words daily ':'하루 새 단어 '}{dailyLimit} · {fixedPlan.dates.length}{en?' days · Review ':'일 · 학생별 오답 자동 복습 '}{fixedPlan.spec.review?'ON':'OFF'}</p>}
            {custom && <p>{en?minutes+' min per day':'하루 목표 시간 '+minutes+'분'}</p>}
            {repeating ? <p>{spec.start} ~ {spec.end} · {spec.weekdays.map(n=>weekdayNames[n-1]).join(' ')} · {en?options.count+' times':'총 '+options.count+'회 발행'}</p>
              : schedule!=='mastery' && due && <p>{formatHomeworkDeadline(due,en?'en':'ko')} {en?'deadline':'마감'}</p>}
            {!!videos && <p>{en?videos+' videos':'영상 '+videos+'편'} · {repeating?(en?'Daily ':'하루 '):(en?'Total ':'총 ')}{goal}{en?' views per video':'회씩'}{!repeating && (en?' · daily limit '+cap:' · 하루 최대 '+cap+'회')}</p>}
            {plans.filter(p=>p.activities.includes('choice')).map(p=><p key={keyOf(p.material)}>
              {p.material.name} · {en?'Review missed words':'틀린 단어 자동 복습'} {form.selected[keyOf(p.material)].autoReview!==false?'ON':'OFF'}
            </p>)}
          </section>
          {[...summarySources].map(([key,source]) => <section key={key}><strong>{source.name}</strong>
            <ul>{source.rows.map(row => <li key={row.name}>{row.name} · {row.count}</li>)}</ul></section>)}
        </details>
        {!configValid && <p role="alert" className="hw-issue-error">{issues[0]||t('reviewConfig')}</p>}
      </>}
    </fieldset>
    {error && <p role="alert" className="hw-studio-issue">{error}</p>}
    <footer className={'hw-studio-footer' + (step === 0 ? ' hw-source-footer' : '')}>
      <button type="button" className="hw-back" disabled={busy || !!pending} onClick={()=>step ? edit({step:step-1}) : dismissal()}>{step ? t('back') : t('close')}</button>
      {step === 0 && <strong aria-live="polite">{counts.frequent && !en && selected.length===1 && selected[0].name.endsWith(' '+counts.frequent)?selected[0].name+'단어 선택':counts.frequent?selectedLabels.join(' · ')+(en?' selected':' 선택'):<>{en ? totalSelected+' materials selected' : '자료 '+totalSelected+'개 선택'}{totalSelected>0 && ' ('+selectedLabels.join(' · ')+')'}</>}</strong>}
      {step < 2 ? nextButton :
        <button type="button" className="hw-forward" disabled={busy || (!pending&&!ready)} data-tour="send" onClick={()=>void send()}><span className="material-symbols-outlined" aria-hidden>send</span>{t(busy?'sending':'sendButton')}</button>}
    </footer>
    {preview && <AccessibleDialog label={t('preview')} onClose={() => setPreview(null)}><div className="hw-preview-dialog"><header><h3>{t('preview')}</h3><button type="button" onClick={() => setPreview(null)}>{t('close')}</button></header>
      <HomeworkPreview className={classes.find(c=>c.id===targetClass)?.name} title={assignmentTitle} items={preview}/></div></AccessibleDialog>}
  </section>;
}

const materialHeaders = {
  word: { icon: 'menu_book', label: 'wordLists' },
  sentence: { icon: 'chat', label: 'sentenceLists' },
  scene: { icon: 'smart_display', label: 'categoryScene' },
  frequent: { icon: 'style', label: 'categoryFrequent' },
} as const;

function WatchCountInput({ label, value, max, en, onChange, daily }: {
  label:string; value:number; max:number; en:boolean; onChange:(n:number)=>void; daily?:boolean;
}) {
  const id=useId();
  return <div className="hw-form-row"><b><label htmlFor={id}>{label}</label></b>
    <div className="hw-watch-count">
      {daily&&!en && <span>영상 한 편당</span>}
      <div className="hw-watch-stepper">
        <button type="button" aria-label={label+(en?' decrease':' 줄이기')} disabled={value<=1} onClick={()=>onChange(value-1)}>−</button>
        <input id={id} type="number" inputMode="numeric" min={1} max={max} step={1} value={value||''}
          onFocus={e=>e.currentTarget.select()} onChange={e=>onChange(Number(e.target.value))}/>
        {!en && <span aria-hidden>회</span>}
        <button type="button" aria-label={label+(en?' increase':' 늘리기')} disabled={value>=max} onClick={()=>onChange(value+1)}>+</button>
      </div>
    </div>
  </div>;
}

function MaterialOptions({ material, activities, settings, capacities, minutes, onChange }: {
  minutes?: number;
  activities: Activity[];
  material: Material; settings: Settings; capacities: Partial<Record<Activity,number>>; onChange: (patch: Partial<Settings>) => void;
}) {
  const { t, i18n } = useTranslation('materialHomework');
  const en = i18n.language.startsWith('en');
  const header = materialHeaders[material.kind];
  const roles = [...new Set(material.scene?.lines.flatMap(line => line.speaker ? [line.speaker] : []) ?? [])];
  return <section className="hw-plan-row hw-material-activities" aria-label={material.name}>
    <header className="hw-material-heading">
      <strong className="hw-material-type"><span className="material-symbols-outlined" aria-hidden="true">{header.icon}</span>{material.youtubeVideos?(en?'YouTube':'유튜브 영상'):t(header.label)}</strong>
      <h2>{material.name}</h2>
      <span className="hw-material-count">{material.youtubeVideos ? `${material.youtubeVideos.length}${en ? ' videos' : '개 영상'}` : counts([material],t)}</span>
      {minutes != null && <span className="inline-flex items-center gap-1 whitespace-nowrap font-bold text-blue-800" aria-live="polite"
        title={en ? 'One pass through the selected activities in this list. Extra review and games are excluded.' : '이 단어장에서 선택한 활동을 한 번씩 하는 기준이에요. 오답 복습과 게임 시간은 제외해요.'}>
        <span aria-hidden="true" className="material-symbols-outlined text-[1.2em]">schedule</span>
        {en ? `Est. ${minutes} min per round` : `1회 예상 ${minutes}분`}
      </span>}
    </header>
    <div className="hw-activity-grid">{(material.youtubeVideos ? ['watch'] as const : activitiesByKind[material.kind]).map(activity => {
      const maximum = capacities[activity] ?? 0;
      const checked = activities.includes(activity);
      const quantity = activityQuantity(settings, activity, maximum);
      const label = t(`activity.${activity}`);
      const setCount = (n:number) => onChange({ quantities:{...settings.quantities,[activity]:n} });
      return <div className="hw-activity-quantity" key={activity}>
        <label><input type="checkbox" checked={checked} disabled={!maximum} onChange={() => onChange({activities:toggle(settings.activities,activity)})}/>{label}</label>
        <div role="group" aria-label={label}>
          <button type="button" disabled={!checked || quantity <= 1} aria-label={t('decrease',{activity:label})} onClick={()=>setCount(quantity-1)}>−</button>
          <output>{t('nItems',{n:quantity})}</output>
          <button type="button" disabled={!checked || quantity >= maximum} aria-label={t('increase',{activity:label})} onClick={()=>setCount(quantity+1)}>+</button>
        </div>
        {!maximum && <small>{activity==='choice' ? (en?'Choose at least two different meanings.':'뜻 고르기는 서로 다른 뜻이 2개 이상 필요해요.') : t(activity==='dub'?'noRoles':activity==='shadow'||activity==='echo'?'noTiming':activity==='sceneWords'?'noWords':'noEligible')}</small>}
      </div>;
    })}</div>
    <div className={material.kind === 'word' || material.kind === 'frequent' ? 'hw-activity-settings hw-word-settings' : 'hw-activity-settings'}>
    {activities.some(a=>a==='learn'||a==='sceneWords'||a==='choice') && <label>{en?'Word audio':'단어 음원 반복'}
      <select value={settings.listenCount??2} onChange={e=>onChange({listenCount:Number(e.target.value) as 1|2|3})}>
        {[1,2,3].map(n=><option key={n} value={n}>{n}{en?'×':'회'}</option>)}
      </select></label>}
    {activities.includes('watch') && <small>{en?'Set viewing counts in the next step.':'영상 시청 횟수는 다음 단계에서 설정할 수 있어요.'}</small>}
    {activities.includes('spell') && <label>{t('spelling')}<select value={settings.spelling || 'first'} onChange={e => onChange({ spelling: e.target.value as Settings['spelling'] })}>
      <option value="first">{t('first')}</option><option value="one">{t('one')}</option><option value="all">{t('allLetters')}</option></select></label>}
    {activities.includes('choice') && !!capacities.choice && <ReviewSetting en={en} enabled={settings.autoReview!==false} change={autoReview=>onChange({autoReview})}/>}
    {activities.includes('hide') && <label>{t('hide')}<select value={settings.mask ?? 1} onChange={e => onChange({ mask: e.target.value === 'all' ? 'all' : e.target.value === '3' ? 3 : 1 })}>
      <option value="1">{t('oneWord')}</option><option value="3">{t('threeWords')}</option><option value="all">{t('wholeSentence')}</option></select></label>}
    {activities.includes('write') && <label>{t('writing')}<select value={settings.writing || 'blank'} onChange={e => onChange({ writing: e.target.value as Settings['writing'] })}>
      <option value="blank">{t('blank')}</option><option value="full">{t('writeFull')}</option></select></label>}
    {activities.includes('dub') && <label>{t('role')}<select value={settings.role || ''} onChange={e => onChange({ role: e.target.value })}>
      <option value="">{t('pickRole')}</option>{roles.map(role => <option key={role}>{role}</option>)}</select></label>}
    </div>
  </section>;
}

function ReviewSetting({en,enabled,change}:{en:boolean;enabled:boolean;change:(on:boolean)=>void}) {
  const label=en?'Review missed words':'틀린 단어 자동 복습';
  const [show,setShow]=useState(false);
  const hint=useRef<HTMLDivElement>(null);
  const id=useId();
  useEffect(()=>{
    if(!show) return;
    function close(e:PointerEvent){ if(!hint.current?.contains(e.target as Node))setShow(false); }
    document.addEventListener('pointerdown',close);
    return ()=>document.removeEventListener('pointerdown',close);
  },[show]);
  return <div className="hw-review-setting">
    <div ref={hint} onKeyDown={e=>{if(e.key==='Escape')setShow(false);}}>
      {label}
      <button type="button" className="text-primary min-h-9 min-w-8" aria-label={en?'Review help':'자동 복습 도움말'} aria-expanded={show} aria-describedby={show?id:undefined}
        onPointerEnter={e=>{if(e.pointerType==='mouse')setShow(true);}} onPointerLeave={e=>{if(e.pointerType==='mouse')setShow(false);}}
        onClick={()=>setShow(true)} onBlur={()=>setShow(false)}>ⓘ</button>
      {show && <span role="tooltip" id={id}>{en?'Listen to missed words and learn them again before one more try.':'틀린 단어를 다시 듣고 익힌 후 한 번 더 문제를 풀어요.'}</span>}
    </div>
    <button type="button" role="switch" aria-label={label} aria-checked={enabled} onClick={()=>change(!enabled)}>
      <span aria-hidden="true"/>{enabled?'ON':'OFF'}
    </button>
  </div>;
}
