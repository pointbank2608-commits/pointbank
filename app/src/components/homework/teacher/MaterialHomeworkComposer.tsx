import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchStudentsOfClass, fetchWordBank, fetchWordLists } from '../../../lib/api';
import type { ClassRow, Student, WordBankEntry } from '../../../lib/types';
import { fetchVideoClips } from '../../../lib/videoClips';
import { supabase } from '../../../lib/supabase';
import { assignedVocabulary, activitiesByKind, activityCapacity, activityQuantity, buildMaterialPlan, type Activity, type Material, type Settings } from '../../../lib/homework/materialPlan';
import { bankCard, frequentMaterials, savedMaterials, homeworkEpisodes, type CatalogueMaterial, type HomeworkEpisode } from '../../../lib/homework/materialSources';
import { dispatchMaterials, type DispatchResult, type MaterialDispatch } from '../../../lib/homework/materialDispatch';
import { useHomeworkSeatSend } from './HomeworkSeatSend';
import { activityCountLabel, activityGroups } from '../../../lib/homework/activityGroups';
import { newDraft, validateItems } from '../../../lib/homework/blocks';
import { MAX_YOUTUBE_WATCH_VIEWS, type HwItemDraft } from '../../../lib/homework/types';
import AccessibleDialog from '../../AccessibleDialog';
import HomeworkPreview from './HomeworkPreview';
import HomeworkDeadlinePicker from './HomeworkDeadlinePicker';
import { masteryChecks } from '../../../lib/homework/dailySchedule';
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
type Form = {
  request: string; step: number; categories: Kind[]; selected: Record<string, Settings & ContentSelection>; titleEdited?:boolean; gameEnabled:boolean; games:ReviewGame[];
  recipientClass?: string; students: string[]; title: string; due: string;
  youtubeSources?: Material[]; schedule?: 'once' | 'deadline' | 'mastery';
};
const fresh = (): Form => ({ request: crypto.randomUUID(), step: 0, categories: [], selected: {}, students: [],
  title: '', gameEnabled:false, games:[], due: '' });
function restore(key: string): Form {
  try {
    const form: Form = JSON.parse(localStorage.getItem(key) || 'null');
    if (form && typeof form.request === 'string' && Array.isArray(form.categories) && Array.isArray(form.students) &&
        form.selected && Object.values(form.selected).every(v => v && Array.isArray(v.activities))) {
      return { ...fresh(), ...form };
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
export default function MaterialHomeworkComposer({ academyId, classId, classes, ownerId, students, onCreated, onClose }: {
  academyId: string; classId: string; classes: ClassRow[]; ownerId: string; students: Student[];
  onCreated: (result: DispatchResult, targetClass:string) => void; onClose: () => void;
}) {
  const { t, i18n } = useTranslation('materialHomework');
  const en = i18n.language.startsWith('en');
  const cache = `classbank.hw.materials.v1.${ownerId}.${academyId}.${classId}`;
  const [form, setForm] = useState<Form>(fresh);
  const targetClass = form.recipientClass || classId;
  const receiptKey = cache + '.sending';
  const assign = useHomeworkSeatSend();
  const [pending, setPending] = useState<MaterialDispatch | null>(null);
  const [receipt,setReceipt] = useState<MaterialDispatch | null>(() => {
    try {
      const saved: MaterialDispatch | null = JSON.parse(localStorage.getItem(receiptKey) || 'null');
      return saved?.request && saved.studentIds.length > 0 ? saved : null;
    } catch { return null; }
  });
  const [notice, setNotice] = useState('');
  const [catalogue, setCatalogue] = useState<Catalogue>({});
  const [episodes,setEpisodes] = useState<HomeworkEpisode[]>([]);
  const [episodeView,setEpisodeView] = useState({id:'',series:'',query:''});
  const [frequentView,setFrequentView] = useState<FrequentWordView>({school:'elementary',band:'lv1'});
  const [bank, setBank] = useState<WordBankEntry[]>([]);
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
      void fetchWordLists(academyId, classId, kind, kind === 'word' ? 'includeShared' : 'classOnly').then(rows => {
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
      if (active) { setBank(rows); setCatalogue(old => ({ ...old, frequent: frequentMaterials(rows) })); }
    }).catch(() => failedKinds('frequent'));
    return () => { active = false; };
  }, [academyId, classId, revision]);
  function edit(patch: Partial<Form>) {
    setError('');
    setForm(old => ({ ...old, ...patch }));
  }
  const materials = useMemo<CatalogueMaterial[]>(() => [...kinds.flatMap(kind => catalogue[kind] ?? []), ...(form.youtubeSources ?? [])], [catalogue, form.youtubeSources]);
  const selected = useMemo(() => materials.filter(m => form.selected[keyOf(m)]).map(m => selectHomeworkMaterial(m, form.selected[keyOf(m)])), [materials, form.selected]);
  const selectedKeys = Object.keys(form.selected);
  const missing = selectedKeys.filter(key => !selected.some(m => keyOf(m) === key));
  const pool = useMemo(() => bank.map(bankCard), [bank]);
  const studentKey=classStudents.filter(s=>!form.students.length || form.students.includes(s.id)).map(s=>s.id).sort().join(',');
  const historyKey=selected.some(m=>form.selected[keyOf(m)].activities.includes('choice')) && studentKey ? targetClass+'/'+studentKey : '';
  const [history,setHistory]=useState<{key:string;cards:Material['cards']}>();
  useEffect(()=>{
    if(!historyKey) return;
    let active=true;
    void supabase.rpc('hw_practiced_words',{p_class:targetClass,p_students:studentKey.split(',')}).then(({data,error})=>{
      if(active) setHistory({key:historyKey,cards:!error && Array.isArray(data)?data:[]});
    },()=>{if(active) setHistory({key:historyKey,cards:[]});});
    return ()=>{active=false;};
  },[historyKey,targetClass,studentKey]);
  const previous=history?.key===historyKey?history.cards:undefined;
  const gamePlan = useMemo(() => buildReviewGames(selected, form.gameEnabled ? form.games : [], en), [selected, form.games, form.gameEnabled, en]);
  const plans = useMemo(() => {
    const assigned=selected.flatMap(m=>assignedVocabulary(m,form.selected[keyOf(m)]));
    for(const item of gamePlan.items) {
      const board=item.config.reviewPlay;
      if(!board || ['train','rocket','tower','bridge','splash','detective'].includes(board.game)) continue;
      for(const q of board.rounds) if(q.card?.meaning) assigned.push({...q.card,id:q.id,imageUrl:q.card.imageUrl??null});
    }
    const use=new Map<string,number>(),positions=new Map<number,number[]>();
    return selected.map(material => {
      const settings = form.selected[keyOf(material)];
      const capacities = Object.fromEntries(activitiesByKind[material.kind].map(activity =>
        [activity, activityCapacity(material, activity, settings, pool)]));
      const chapter=material.kind==='frequent'||material.kind==='scene'?materials.find(m=>keyOf(m)===keyOf(material))?.cards:undefined;
      return { material, capacities, ...buildMaterialPlan(material, settings, pool,{assigned,chapter,previous,use,positions}) };
    });
  }, [selected, form.selected, pool,materials,previous,gamePlan]);
  const emptySources = selected.filter(m => m.kind !== 'scene' && !m.cards.length);
  const items = useMemo(() => [...plans.flatMap(plan => plan.items), ...gamePlan.items], [plans, gamePlan]);
  const checks = useMemo(() => masteryChecks(plans, gamePlan.items, en), [plans, gamePlan, en]);
  const schedule = form.schedule ?? 'once';
  const scheduledItems = schedule === 'mastery' ? [...items, ...checks] : items;
  const targets = classStudents.filter(s => form.students.includes(s.id)).map(s => s.id).sort();
  const issues: string[] = [...gamePlan.issues];
  if (emptySources.length) issues.push(t('emptySelection'));
  const configured = plans.every(plan => form.selected[keyOf(plan.material)].activities.length > 0 ||
    (gamePlan.items.length > 0 && form.games.some(game => reviewGameSource([plan.material], game, en).cards.length > 0)));
  for (const plan of plans) if (plan.material.kind !== 'sentence') issues.push(...plan.issues);
  if (items.length) {
    if (new Set(items.map(item => item.config.block?.groupKey)).size > 60 ||
        new TextEncoder().encode(JSON.stringify(items)).byteLength > 1000000) issues.push(t('large'));
    for (let i = 0; i < items.length; i += 60) issues.push(...validateItems(items.slice(i, i + 60)));
  }
  const invalidDue = items.length > 0 && !!form.due && !(Date.parse(form.due) > Date.now());
  const studyDays = Math.max(1, ...items.map(item => Math.ceil((item.config.targetViews ?? 1) / (item.config.watchDailyMax ?? 10))));
  const kstDay = (ms: number) => Math.floor((ms + 9 * 3600000) / 86400000);
  const tooFewDays = !!form.due && kstDay(Date.parse(form.due)) - kstDay(Date.now()) + 1 < studyDays;
  const sources = new Map<string,string>();
  for (const m of selected) sources.set(m.episode ? 'episode/' + m.episode.id : keyOf(m), m.episode?.name ?? m.name);
  const [creationDate] = useState(() => new Date());
  const date = creationDate.toLocaleDateString(en ? 'en-US' : 'ko-KR', { timeZone:'Asia/Seoul', month:'long', day:'numeric' });
  const generatedTitle = sources.size === 1 ? [...sources.values()][0] : date + (en ? ' English homework' : ' 영어 숙제');
  const title = pending?.draft?.title ?? (form.titleEdited || form.title ? form.title : generatedTitle);
  const assignmentTitle = title.trim();
  const configValid = !missing.length && !issues.length && plans.every(plan=>!plan.issues.length) && configured && items.length > 0;
  const scheduleIssue = schedule === 'deadline' && !form.due ? (en?'Choose the last practice day.':'매일 연습할 마지막 날짜를 골라 주세요.')
    : schedule === 'mastery' && !checks.length ? (en?'Choose word materials for mastery checks.':'단어별 확인이 가능한 단어 자료를 골라 주세요.')
    : schedule === 'deadline' && studyDays > 1 ? (en?'Set the video goal within its daily limit.':'매일 끝낼 수 있도록 영상 총 시청 횟수와 하루 한도를 맞춰 주세요.')
    : schedule === 'mastery' && (new TextEncoder().encode(JSON.stringify(scheduledItems)).length > 1000000 ||
        new Set(scheduledItems.map(i=>i.config.block?.groupKey)).size > 60) ? t('large') : '';
  const ready = (!historyKey || !!previous) && configValid && !!assignmentTitle && !invalidDue && !tooFewDays && !scheduleIssue && targets.length > 0;
  const step = pending ? 2 : form.step;
  const heading = t(step === 0 ? 'choose' : step === 1 ? 'configure' : 'sendHeading');
  const sourceValid = selected.some(m=>m.kind!=='scene' || m.youtubeVideos?.length || m.cards.length || m.scene?.lines.length || (!form.selected[keyOf(m)].cardIds && !form.selected[keyOf(m)].lineIds))
    && !missing.length && !emptySources.length;
  const dismissal = () => {
    if (!busy) onClose();
  };

  function choose(m: Material) {
    const key = keyOf(m);
    const next = { ...form.selected };
    if (next[key]) delete next[key]; else next[key] = { ...defaults };
    edit({ selected: next });
  }
  function addYoutube(material: Material) {
    const previous = form.youtubeSources ?? [];
    edit({ youtubeSources: [...previous.filter(source => source.id !== material.id), material],
      selected: { ...form.selected, [keyOf(material)]: { ...defaults, activities: material.scene?.lines.length ? ['watch','shadow'] : ['watch'] } } });
  }
  function category(kind: Kind) {
    edit({ categories: toggle(form.categories, kind) });
  }
  function changeYoutubeVideos(source: Material, videos: string[]) {
    const key = keyOf(source);
    const selected = { ...form.selected };
    const sources = form.youtubeSources ?? [];
    if (!videos.length) delete selected[key];
    else {
      const settings = selected[key];
      const quantity = settings?.quantities?.watch;
      if (quantity && quantity > videos.length) {
        selected[key] = { ...settings, quantities: { ...settings.quantities, watch: videos.length } };
      }
    }
    edit({ selected, youtubeSources: videos.length
      ? sources.map(material => material.id === source.id ? { ...material, youtubeVideos: videos } : material)
      : sources.filter(material => material.id !== source.id) });
  }
  function configure(m: Material, patch: Partial<Settings> & ContentSelection) {
    const key = keyOf(m);
    const next = {...form.selected[key],...patch};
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
      for (const activity of next.activities) {
        quantities[activity] = activityQuantity(next, activity, activityCapacity(filtered, activity, next, pool));
      }
      next.activities = next.activities.filter(activity => quantities[activity]! > 0);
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
        payload = { classId:targetClass, request: form.request, studentIds: targets, due: form.due, project: null,
          draft: { ...newDraft(), title: assignmentTitle, items:scheduledItems, ...(schedule !== 'once' && {dailySchedule:schedule}) } };
        // Preserve the exact randomized questions and request across a lost response or reload.
        const previous = localStorage.getItem(receiptKey);
        if (previous && JSON.parse(previous).request !== payload.request) throw Error(t('pending'));
        try { localStorage.setItem(cache,JSON.stringify(form)); localStorage.setItem(receiptKey, JSON.stringify(payload)); }
        catch { throw Error(t('retryNote')); }
        setPending(payload);
      }
      const result = payload.draft && !payload.project
        ? {assignment:await assign(payload.classId,payload.draft,payload.studentIds,payload.due,payload.request,payload.studentIds),project:null}
        : await dispatchMaterials(payload);
      if (!result.assignment && !result.project) return;
      localStorage.removeItem(cache);
      localStorage.removeItem(receiptKey);
      onCreated(result, payload.classId);
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : (cause as {message?:string})?.message;
      // A database rejection rolls back the operation. Transport failure leaves
      // the commit status unknown; retry that exact payload before editing it.
      if (/^[0-9A-Z]{5}$/.test((cause as {code?:string})?.code ?? '')) {
        localStorage.removeItem(receiptKey);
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
    const typeName = game ? (en ? 'Review games' : '복습 게임') : kinds.includes(kind) ? t(categoryLabels[kind as Kind]) : '';

    if (typeName) summaryTypes.add(typeName);
    const key = game ? 'game' : id ? JSON.stringify([kind,id]) : group.materialName ?? group.key;
    const section = summarySources.get(key) ?? {name:group.materialName || typeName, rows:[]};
    section.rows.push({name:group.title, count:activityCountLabel(item,group.count,en)});
    summarySources.set(key,section);
  }
  // A lone word may become a valid quiz once the recipients' common history is known.
  const needsRecipients=configured && !missing.length && !!issues.length && issues.every(issue=>issue.startsWith('뜻 고르기 · '));
  const nextButton = <button type="button" className="hw-forward" disabled={step===0 ? !sourceValid : !configValid && !needsRecipients}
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
    <fieldset className="hw-studio-body" disabled={busy || !!pending}>
      {step === 0 && <>
        <HomeworkMaterialSelection catalogue={catalogue} categories={form.categories} selected={form.selected}
          youtubeSources={form.youtubeSources ?? []} onAddYoutube={addYoutube} onChangeVideos={changeYoutubeVideos}
          episodes={episodes} episodeView={episodeView} onEpisodeView={setEpisodeView}
          frequentView={frequentView} onFrequentView={setFrequentView}
          failed={failed} onCategory={category} onChoose={choose} onConfigure={configure}
          onRetry={()=>setRevision(n=>n+1)}/>
        {!!missing.length && <p role="status">{t('missing')}</p>}
        {!!emptySources.length && <p role="status">{t('emptySelection')}</p>}
      </>}
      {step === 1 && <>
        {plans.map(plan => <div key={keyOf(plan.material)}><MaterialOptions material={plan.material} settings={form.selected[keyOf(plan.material)]}
          items={plan.items} capacities={plan.capacities} onChange={patch => configure(plan.material,patch)}/>
          {plan.material.kind==='sentence' && !!plan.issues.length && <div role="status" className="hw-studio-issue">
            {plan.issues.map(issue=><p key={issue}>{issue}</p>)}
            <button type="button" onClick={()=>edit({step:0})}>{en?'Edit selected sentences':'선택한 문장 보완하기'}</button>
          </div>}</div>)}
        {!missing.length && <MaterialReviewGames materials={selected} games={form.games} en={en}
          onGames={games=>edit({games,gameEnabled:games.length>0})}/>}
        <button type="button" className="hw-assignment-preview" disabled={!items.length || plans.some(plan => plan.issues.length > 0) || !!issues.length}
          onClick={()=>setPreview(items)}>{t('preview')}</button>
        {!!issues.length && <div role="status" className="hw-studio-issue">{[...new Set(issues)].map(issue=><p key={issue}>{issue.split(' / ')[en?1:0] || issue}</p>)}</div>}
      </>}
      {step === 2 && <>
        <label className="hw-form-row"><b>{t('title')}</b><input value={title} maxLength={120} onChange={e=>edit({title:e.target.value,titleEdited:true})}/></label>
        <label className="hw-form-row"><b>{t('sendClass')}</b><select value={targetClass} onChange={e=>edit({recipientClass:e.target.value,students:[]})}>
          {classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="hw-form-row"><b id="hw-recipients">{t('sendStudents')}</b><div role="group" aria-labelledby="hw-recipients">
          {roster?.error && roster.classId === targetClass && <p role="alert">{t('rosterError')} <button type="button" onClick={()=>setRevision(n=>n+1)}>{t('reload')}</button></p>}
          <div className="hw-student-chips">{classStudents.map(s=><label key={s.id}><input type="checkbox" checked={targets.includes(s.id)} onChange={()=>edit({students:toggle(targets,s.id)})}/>{s.name}</label>)}</div>
          <div className="hw-recipient-count"><button type="button" disabled={!classStudents.length} onClick={()=>edit({students:targets.length===classStudents.length ? [] : classStudents.map(s=>s.id)})}>
            {t(targets.length && targets.length===classStudents.length ? 'clearAll' : 'selectAll')}</button> · {t('selectedCount',{total:classStudents.length,n:targets.length})}</div>
        </div></div>
        <div className="hw-form-row"><b id="hw-schedule">{en?'Homework schedule':'숙제 일정'}</b>
          <div className="hw-student-chips" role="group" aria-labelledby="hw-schedule">
            <label><input type="radio" name="hw-frequency" checked={schedule==='once'} onChange={()=>edit({schedule:'once'})}/>{en?'Once':'한 번만'}</label>
            <label><input type="radio" name="hw-frequency" checked={schedule!=='once'} onChange={()=>edit({schedule:'deadline'})}/>{en?'Daily':'매일'}</label>
          </div></div>
        {schedule!=='once' && <div className="hw-form-row"><b id="hw-until">{en?'Until when?':'언제까지 할까요?'}</b>
          <div className="hw-student-chips" role="group" aria-labelledby="hw-until">
            <label><input type="radio" name="hw-ending" checked={schedule==='deadline'} onChange={()=>edit({schedule:'deadline'})}/>{en?'Until the deadline':'마감일까지'}</label>
            {(checks.length>0 || schedule==='mastery') && <label><input type="radio" name="hw-ending" checked={schedule==='mastery'} onChange={()=>edit({schedule:'mastery'})}/>{en?'Until all words are recalled':'다 외울 때까지'}</label>}
          </div></div>}
        {!!items.length && <div className="hw-date-row"><HomeworkDeadlinePicker value={form.due} required={schedule==='deadline'} onChange={due=>edit({due})} en={en}/></div>}
        {scheduleIssue && <p role="alert">{scheduleIssue}</p>}
        {schedule!=='once' && !scheduleIssue && <p role="status" className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-blue-950">
          {form.due ? (en?'Daily through ':'')+formatHomeworkDeadline(form.due,en?'en':'ko')+(en?'. ':'까지 매일 연습해요. ') : (en?'Daily with no deadline. ':'마감일 없이 매일 연습해요. ')}
          {schedule==='mastery' ? (en?`Check ${checks.length} words. Words recalled without hints on two different days leave the list. Each student finishes when all words are checked.`:`단어 ${checks.length}개를 확인해요. 서로 다른 두 날에 힌트 없이 맞힌 단어는 빠지고, 모두 확인한 학생은 먼저 끝나요.`) : (en?'Repeat the selected activities each day.':'선택한 활동을 마지막 날까지 반복해요.')}
        </p>}
        {tooFewDays && !invalidDue && <p role="alert">{en ? `Allow at least ${studyDays} days for the video goal, including today.` : `하루 재생 한도로 목표를 채우려면 오늘을 포함해 최소 ${studyDays}일이 필요해요. 마감일이나 시청 횟수를 조정해 주세요.`}</p>}
        <details className="hw-dispatch-summary">
          <summary><b>{t('summary')}</b><span>{[...summaryTypes].join(' · ')}</span><span className="hw-summary-toggle">{en ? 'Details' : '상세 보기'}</span></summary>
          {[...summarySources].map(([key,source]) => <section key={key}><strong>{source.name}</strong>
            <ul>{source.rows.map(row => <li key={row.name}>{row.name} · {row.count}</li>)}</ul></section>)}
        </details>
        {needsRecipients && <p role="status">선택한 학생들이 이전에 학습한 단어에서 보충 보기를 찾아요. 보기가 부족하면 숙제 구성에서 단어를 더 선택해 주세요.</p>}
        {(!assignmentTitle || invalidDue || !configValid) && <p role="alert">{!assignmentTitle ? t('emptyTitle') : invalidDue ? t('deadlineError') : t('reviewConfig')}</p>}
      </>}
    </fieldset>
    {error && <p role="alert" className="hw-studio-issue">{error}</p>}
    <footer className={'hw-studio-footer' + (step === 0 ? ' hw-source-footer' : '')}>
      <button type="button" className="hw-back" disabled={busy || !!pending} onClick={()=>step ? edit({step:step-1}) : dismissal()}>{step ? t('back') : t('close')}</button>
      {step === 0 && <strong aria-live="polite">{en ? `${selected.length} materials selected` : `자료 ${selected.length}개 선택`}</strong>}
      {step < 2 ? nextButton :
        <button type="button" className="hw-forward" disabled={busy || (!pending&&!ready)} onClick={()=>void send()}><span className="material-symbols-outlined" aria-hidden>send</span>{t(busy?'sending':'sendButton')}</button>}
    </footer>
    {preview && <AccessibleDialog label={t('preview')} onClose={() => setPreview(null)}><div className="hw-preview-dialog"><header><h3>{t('preview')}</h3><button type="button" onClick={() => setPreview(null)}>{t('close')}</button></header>
      <HomeworkPreview title={assignmentTitle} items={preview}/></div></AccessibleDialog>}
  </section>;
}

const materialHeaders = {
  word: { icon: 'menu_book', label: 'wordLists' },
  sentence: { icon: 'chat', label: 'sentenceLists' },
  scene: { icon: 'smart_display', label: 'categoryScene' },
  frequent: { icon: 'style', label: 'categoryFrequent' },
} as const;

function WatchCountInput({ label, value, max, en, onChange }: {
  label: string; value: number; max: number; en: boolean; onChange: (count: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return <div className="hw-watch-count">
    <label htmlFor={id}>{label}</label>
    <div className="hw-watch-stepper">
      <input id={id} type="number" inputMode="numeric" min={1} max={max} step={1} value={draft ?? value}
        onFocus={event => event.currentTarget.select()}
        onChange={event => {
          setDraft(event.target.value);
          const n = event.target.valueAsNumber;
          if (Number.isInteger(n) && n >= 1 && n <= max) onChange(n);
        }}
        onBlur={event => {
          const n = event.target.valueAsNumber;
          const count = Number.isFinite(n) ? Math.min(max, Math.max(1, Math.round(n))) : 1;
          if (count !== value) onChange(count);
          setDraft(null);
        }}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
        }}/>
      {!en && <span aria-hidden="true">회</span>}
      <div className="hw-watch-arrows">
        <button type="button" aria-label={label + (en ? ' increase' : ' 늘리기')} disabled={value >= max}
          onClick={() => onChange(value + 1)}><span className="material-symbols-outlined" aria-hidden="true">expand_less</span></button>
        <button type="button" aria-label={label + (en ? ' decrease' : ' 줄이기')} disabled={value <= 1}
          onClick={() => onChange(value - 1)}><span className="material-symbols-outlined" aria-hidden="true">expand_more</span></button>
      </div>
    </div>
  </div>;
}

function MaterialOptions({ material, items, settings, capacities, onChange }: {
  items: HwItemDraft[];
  material: Material; settings: Settings; capacities: Partial<Record<Activity,number>>; onChange: (patch: Partial<Settings>) => void;
}) {
  const { t, i18n } = useTranslation('materialHomework');
  const en = i18n.language.startsWith('en');
  const activities = settings.activities;
  const answerFields = new Map<string,string>();
  for (const item of items) {
    const block=item.config.block;
    if (block?.type==='speak' && block.autoSpeech) answerFields.set(block.materialEntryId ?? `line:${block.start}:${block.end}`,block.text);
  }
  const header = materialHeaders[material.kind];
  const roles = [...new Set(material.scene?.lines.flatMap(line => line.speaker ? [line.speaker] : []) ?? [])];
  return <section className="hw-plan-row hw-material-activities" aria-label={material.name}>
    <header className="hw-material-heading">
      <strong className="hw-material-type"><span className="material-symbols-outlined" aria-hidden="true">{header.icon}</span>{t(header.label)}</strong>
      <h2>{material.name}</h2>
      <span className="hw-material-count">{material.youtubeVideos ? `${material.youtubeVideos.length}${en ? ' videos' : '개 영상'}` : counts([material],t)}</span>
    </header>
    <div className="hw-activity-grid">{(material.youtubeVideos ? ['watch'] as const : activitiesByKind[material.kind]).map(activity => {
      const maximum = capacities[activity] ?? 0;
      const checked = activities.includes(activity);
      const quantity = activityQuantity(settings, activity, maximum);
      const label = t(`activity.${activity}`);
      const setCount = (n:number) => onChange({ quantities:{...settings.quantities,[activity]:n} });
      return <div className="hw-activity-quantity" key={activity}>
        <label><input type="checkbox" checked={checked} disabled={!maximum} onChange={() => onChange({
          activities:toggle(activities,activity), quantities:{...settings.quantities,[activity]:checked ? undefined : maximum},
        })}/>{label}</label>
        <div role="group" aria-label={label}>
          <button type="button" disabled={!checked || quantity <= 1} aria-label={t('decrease',{activity:label})} onClick={()=>setCount(quantity-1)}>−</button>
          <output>{t('nItems',{n:quantity})}</output>
          <button type="button" disabled={!checked || quantity >= maximum} aria-label={t('increase',{activity:label})} onClick={()=>setCount(quantity+1)}>+</button>
        </div>
        {!maximum && <small>{t(activity==='dub'?'noRoles':activity==='shadow'||activity==='echo'?'noTiming':activity==='sceneWords'?'noWords':'noEligible')}</small>}
      </div>;
    })}</div>
    <div className="hw-activity-settings">
    {activities.some(a=>a==='learn'||a==='sceneWords') && <label>{en?'Word audio':'단어 음원 반복'}
      <select value={settings.listenCount??2} onChange={e=>onChange({listenCount:Number(e.target.value) as 1|2|3})}>
        {[1,2,3].map(n=><option key={n} value={n}>{n}{en?'×':'회'}</option>)}
      </select></label>}
    {activities.some(a=>['say','repeat','hide','echo','shadow','dub'].includes(a)) && <fieldset>
      <legend>말하기 숙제 설정</legend>
      <label><input type="checkbox" checked={settings.recordSpeech!==false} onChange={e=>onChange({recordSpeech:e.target.checked})}/> 녹음 제출</label>
      {activities.some(a=>['say','repeat','hide','echo'].includes(a)) && <>
        <label><input type="checkbox" disabled={settings.recordSpeech===false} checked={settings.recordSpeech!==false && settings.autoSpeech!==false} onChange={e=>onChange({autoSpeech:e.target.checked})}/> 자동 채점</label>
        <label><input type="checkbox" disabled={settings.recordSpeech===false || settings.autoSpeech===false} checked={settings.recordSpeech!==false && settings.autoSpeech!==false && settings.showSpeech!==false} onChange={e=>onChange({showSpeech:e.target.checked})}/> 학생에게 결과 표시</label>
        {answerFields.size>0 && <details><summary>허용 답안 설정 (선택)</summary>
          {[...answerFields].map(([key,word])=><label className="block" key={key}>{word} · 허용 답안 (한 줄에 하나)
            <textarea value={settings.speechAnswers?.[key] ?? ''} onChange={e=>onChange({speechAnswers:{...settings.speechAnswers,[key]:e.target.value}})}/>
          </label>)}
        </details>}
      </>}
    </fieldset>}
    {material.youtubeVideos && activities.includes('watch') && <>
      <WatchCountInput label={en ? 'Views per video by the deadline' : '마감일까지 영상 한 편당 총 시청 횟수'}
        en={en} value={settings.watchTarget ?? 1} max={MAX_YOUTUBE_WATCH_VIEWS}
        onChange={watchTarget => onChange({watchTarget, watchDailyMax: Math.min(watchTarget, settings.watchDailyMax ?? 1)})}/>
      <WatchCountInput label={en ? 'Daily maximum per video' : '영상 한 편당 하루 최대 재생 횟수'}
        en={en} value={settings.watchDailyMax ?? 1} max={settings.watchTarget ?? 1}
        onChange={watchDailyMax => onChange({watchDailyMax})}/>
    </>}
    {activities.includes('spell') && <label>{t('spelling')}<select value={settings.spelling || 'first'} onChange={e => onChange({ spelling: e.target.value as Settings['spelling'] })}>
      <option value="first">{t('first')}</option><option value="one">{t('one')}</option><option value="all">{t('allLetters')}</option></select></label>}
    {activities.includes('hide') && <label>{t('hide')}<select value={settings.mask ?? 1} onChange={e => onChange({ mask: e.target.value === 'all' ? 'all' : e.target.value === '3' ? 3 : 1 })}>
      <option value="1">{t('oneWord')}</option><option value="3">{t('threeWords')}</option><option value="all">{t('wholeSentence')}</option></select></label>}
    {activities.includes('write') && <label>{t('writing')}<select value={settings.writing || 'blank'} onChange={e => onChange({ writing: e.target.value as Settings['writing'] })}>
      <option value="blank">{t('blank')}</option><option value="full">{t('writeFull')}</option></select></label>}
    {activities.includes('dub') && <label>{t('role')}<select value={settings.role || ''} onChange={e => onChange({ role: e.target.value })}>
      <option value="">{t('pickRole')}</option>{roles.map(role => <option key={role}>{role}</option>)}</select></label>}
    </div>
  </section>;
}
