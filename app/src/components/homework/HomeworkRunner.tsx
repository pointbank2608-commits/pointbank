import type { HwStudentState, WatchReward } from '../../lib/homework/types';
import { speakVerified } from '../../lib/speech';
import BrandLogo from '../BrandLogo';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { playSfx } from '../../lib/gameSfx';
import { pendingPractice, readPractice } from './submissionReview';
import ChoiceReview from './ChoiceReview';
import {choicePlan} from './choicePlan';
import {SubmissionCard,PracticePicker} from './HomeworkMilestones';
import { WordReview, practiceItems, type StudyMeta, type ReviewWord } from './WordReview';
import { gradeLocal, answerTextLocal } from '../../lib/homework/grade';
import type { HwItem, HwServerItemAttempt } from '../../lib/homework/types';
import FlipDeck from './FlipDeck';
import { useLearningActivity } from '../../lib/learningSensors/useLearningActivity';
import MatchupGame from './MatchupGame';
import ReviewWordTargets from './ReviewWordTargets';
import HomeworkWordHoops from './HomeworkWordHoops';
import { reviewGameKey } from '../../lib/homework/materialReviewGames';
import QuestionCard, { isStudioQuestion } from './QuestionCard';
import { StudioCard, StudioShell, StudioTopBar } from '../studio/StudioKit';
import { GUIDED_FINAL } from '../../lib/homework/guided';
import { activityCardCount, activityCountLabel, activityGroups, studentMaterialLabels, nextActivityCard } from '../../lib/homework/activityGroups';
import { answerKey, type AnswerResult, type RunnerApi, type RedoPart, type SaveState } from './runnerTypes';
import ShadowingActivity from './ShadowingActivity';
import BlockActivity from './BlockActivity';
import KidsShadowing, { KidsFrame, KidsIntro, KidsWatch, StarFriend } from './KidsHomework';
import {prepareCards, prepareListening} from './listeningAudio';
import {createMicrophoneSession, MicrophoneSession} from './homeworkMicrophoneSession';
import { StampCelebration } from './HomeworkStamp';
import StudentStampCalendar from './StudentStampCalendar';
import ScheduledYoutubeWatch from './ScheduledYoutubeWatch';
import { savedToken } from '../../lib/studentPortal';

const HomeworkReviewBoard=lazy(()=>import('./HomeworkReviewBoard'));

const SFX_CORRECT = 4015;
const SFX_WRONG = 4025;
const SFX_FINISH = 5037;

type Phase = {k:'choiceReview';plan:NonNullable<ReturnType<typeof choicePlan>>;following:number} | {k:'picker'} | { k:'review'; words:ReviewWord[]; following:number; offset:number } | { k:'summary' } | { k:'practice'; items:HwItem[] } | { k: 'intro' } | { k: 'item'; i: number; sub: 'lines' | 'questions' } | { k: 'finishing'; error?: boolean } | { k: 'done'; score: number; total: number; reward?:WatchReward } | { k: 'retry'; keys: string[]; pos: number; meaning?: {order:number[][]; offset:number; following:number} };

/** Student attempts and isolated teacher previews share this activity sequence. */
export default function HomeworkRunner(props: RunnerProps) {
  return <RunnerSession key={props.api.cacheScope} {...props}/>;
}

type RunnerProps = Omit<Parameters<typeof Runner>[0], 'microphone'>;

function RunnerSession(props: RunnerProps) {
  const [session] = useState(createMicrophoneSession);
  useEffect(() => {
    const hide = () => { if (document.hidden) session.close(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', session.close);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', session.close);
      session.close();
      prepareCards();
    };
  }, [session]);
  return <MicrophoneSession.Provider value={session}><Runner {...props} microphone={session}/></MicrophoneSession.Provider>;
}

function Runner({
  microphone,
  title,
  studentName,
  items,
  initialAnswers,
  initialMeta=[],
  reviewRound='1',
  finishedItems,
  watchDay,
  shadowLinesDone,
  alreadyFinished,
  api,
  saveState,
  preview = false,
  embeddedGame = false,
  practice = false,
  startImmediately = false,
  previewStart = 0,
  previewHidden = false,
  onPreviewDone,
  onHome,
}: {
  microphone: ReturnType<typeof createMicrophoneSession>;
  title: string;
  studentName?: string;
  items: HwItem[];
  initialMeta?:HwServerItemAttempt[];
  reviewRound?:string;
  initialAnswers: Map<string, AnswerResult>;
  finishedItems: Set<string>;
  watchDay?: HwStudentState['watchDay'];
  shadowLinesDone: Map<string, number>;
  alreadyFinished: boolean;
  api: RunnerApi;
  saveState: SaveState;
  preview?: boolean;
  embeddedGame?: boolean;
  practice?:boolean;
  startImmediately?: boolean;
  /** 미리보기에서 처음 열 활동 번호(교사용 예시) */
  previewStart?: number;
  /** 미리보기에서 말하기 활동을 가리고 말하기 단계부터 열기 */
  previewHidden?: boolean;
  /** 끝 화면의 "홈으로" 버튼(없으면 버튼을 숨긴다) */
  onPreviewDone?:(answers:Map<string,AnswerResult>)=>void;
  onHome?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  useEffect(()=>{
    if(items.some(i=>i.config.block?.autoReview)) new Image().src='/homework-art/book-review.png';
  },[items]);
  const [showWrong, setShowWrong] = useState(false);
  const [answers, setAnswers] = useState(initialAnswers);
  const [doneItems, setDoneItems] = useState(finishedItems);
  const first = preview ? Math.max(0,Math.min(previewStart,items.length-1)) : 0;
  const positionKey = !preview && api.cacheScope ? 'classbank.hw.position.' + api.cacheScope : '';
  const metadata=useRef<StudyMeta>(new Map(initialMeta.map(a=>[a.item_id,a.meta])));
  const reviewKey=positionKey && positionKey+'.practice.'+reviewRound;
  const meaningKey=reviewKey && reviewKey+'.meaning';
  const reviewedChoices=useRef(new Set<string>());
  const reviewLog=useRef<{sources:string[];right:boolean|null}[]>([]);
  const directFinish=practice || embeddedGame || (!watchDay && !(preview && items.some(it=>it.config.watch)) && items.every(it=>it.config.watch || (it.config.kids && it.kind==='shadowing')));
  function nextPhase(completed:Set<string>,following:number,results=answers):Phase|null {
    if(watchDay?.regularDone) return following<0?{k:'summary'}:null;
    // Continue studying offline, but wait for the first-attempt grades before building the review.
    if(api.syncAnswers && [...results.values()].some(a=>a.correct===null)) return following<0?{k:'summary'}:null;
    const plan=choicePlan(items,completed,results,metadata.current,reviewRound);
    if(plan)return {k:'choiceReview',plan,following};
    if (!directFinish) {
      const offset=reviewLog.current.length;
      const pending=pendingPractice(items,completed,results,metadata.current,reviewedChoices.current,offset);
      if(pending?.kind==='meaning') {
        const {keys,order,offset:meaningOffset}=pending.retry;
        return {k:'retry',keys,pos:0,meaning:{order,offset:meaningOffset,following}};
      }
      if(pending?.kind==='words') return {k:'review',words:pending.words,following,offset};
    }
    return following<0&&!directFinish?{k:'summary'}:null;
  }
  const [phase, setPhase] = useState<Phase>(() => {
    if (watchDay?.receipt) return {k:'done', ...watchDay.receipt};
    if (alreadyFinished) return { k: 'done', score: [...initialAnswers.values()].filter(a => a.correct).length, total: initialAnswers.size };
    if(reviewKey && finishedItems.size) {
      const saved=readPractice(reviewKey,initialAnswers);
      reviewedChoices.current=saved.choices;
      reviewLog.current=saved.log;
    }
    let index = startImmediately && !preview ? items.findIndex(item => !finishedItems.has(item.id)) : startImmediately ? first : -1;
    if (positionKey) {
      let lastId: string | null = null;
      try { lastId = localStorage.getItem(positionKey); } catch { /* Server progress remains available. */ }
      const last = items.findIndex(item => item.id === lastId);
      if (last >= 0 && !finishedItems.has(items[last].id)) index = last;
      else if (last >= 0 && items.every(item => item.content?.questions)) {
        const next = nextActivityCard(items, activityGroups(items), finishedItems, last);
        if (next) index = next.index;
      } else if (initialAnswers.size || finishedItems.size || [...shadowLinesDone.values()].some(count => count > 0)) {
        index = items.findIndex(item => !finishedItems.has(item.id) && (
          (shadowLinesDone.get(item.id) ?? 0) > 0 || item.content?.questions?.some((_, qi) => initialAnswers.has(answerKey(item.id, qi)))
        ));
        if (index < 0) index = items.findIndex(item => !finishedItems.has(item.id));
      }
    }
    if(finishedItems.size && items.every(i=>i.content?.questions)) {
      const resumed=nextPhase(finishedItems,index>=0?index:items.findIndex(i=>!finishedItems.has(i.id)));
      if(resumed) return resumed;
    }
    const item = items[index];
    if (!item) return { k: 'intro' };
    const linesLeft = item.kind === 'shadowing' && (shadowLinesDone.get(item.id) ?? 0) < (item.content?.lines?.length ?? 0);
    return { k: 'item', i: index, sub: linesLeft ? 'lines' : 'questions' };
  });
  // Browsing earlier words leaves the active item's bookmark, take and retry count intact.
  const [reviewIndex,setReviewIndex]=useState<number>();
  const currentIndex = phase.k === 'item' ? reviewIndex ?? phase.i : -1;
  const activeBlock = items[currentIndex]?.config.block;
  const upcoming = currentIndex >= 0 ? items[currentIndex+1]?.config.block : undefined;
  useEffect(() => { prepareCards(activeBlock, upcoming); }, [activeBlock, upcoming]);
  useEffect(() => {
    if (phase.k === 'summary' || phase.k === 'finishing' || phase.k === 'done' || phase.k === 'picker') microphone.close();
  }, [phase.k, microphone]);
  const [feedback, setFeedback] = useState<(AnswerResult & { key: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const savingItem = useRef(false);
  const finishing = useRef(false);
  const shownAt = useRef(performance.now());
  const [questionVersion,setQuestionVersion]=useState(0);
  const pendingAnswer = useRef(false);
  const sensorItem = phase.k === 'item' ? items[currentIndex] : phase.k === 'retry' ? items.find(it => it.id === phase.keys[phase.pos]?.split(':')[0]) : undefined;
  const rawQuestion = phase.k === 'retry' ? Number(phase.keys[phase.pos]?.split(':')[1])
    : feedback ? Number(feedback.key.split(':')[1])
    : phase.k === 'item' && phase.sub === 'questions' && !sensorItem?.config.game ? sensorItem?.content?.questions?.findIndex((_, qi) => !answers.has(answerKey(sensorItem.id, qi))) : undefined;
  const sensorQuestion = rawQuestion !== undefined && Number.isInteger(rawQuestion) && rawQuestion >= 0 ? rawQuestion : null;
  const sensor = useLearningActivity(!preview && api.sensor && sensorItem && sensorItem.kind!=='game' ? { ...api.sensor, resource: sensorItem.id, runId: api.sensor.runs?.[sensorItem.id] } : undefined, sensorItem ? 0 : null, sensorQuestion);
  // 유치원 친구용: 활동이 모두 쉐도잉이고 kids 표시가 있을 때
  const kids = items.length > 0 && items.every((it) => it.config.kids && it.kind === 'shadowing');

  const damaged = items.some((it) => !it.content || !Array.isArray(it.content.questions) || (it.config.block && (it.config.block.schemaVersion !== 1 || !['study','recall','speak','sentence','video','watch'].includes(it.config.block.type))));
  const total = useMemo(() => items.reduce((n, it) => n + (it.content?.questions?.length ?? 0), 0), [items]);
  const answeredCount = useMemo(() => items.reduce((n, it) => n + (it.content?.questions ?? []).filter((_, qi) => answers.has(answerKey(it.id, qi))).length, 0), [items, answers]);
  const progressTotal = total + items.filter((it) => !it.content?.questions?.length).length;
  const progressCount = answeredCount + items.filter((it) => !it.content?.questions?.length && doneItems.has(it.id)).length;

  const groups = useMemo(() => damaged ? [] : activityGroups(items), [items, damaged]);
  const currentGroup = phase.k === 'item' ? groups.find(group => group.indices.includes(phase.i)) : undefined;
  let displayCount = progressCount;
  let displayTotal = progressTotal;
  if (phase.k === 'item' && currentGroup && items[phase.i].config.block?.groupKey) {
    const earlier = currentGroup.indices.slice(0, currentGroup.indices.indexOf(currentIndex));
    const offset = earlier.reduce((count, index) => count + activityCardCount(items[index]), 0);
    const questions = items[phase.i].content.questions;
    const nextQuestion = questions.findIndex((_, qi) => !answers.has(answerKey(items[phase.i].id, qi)));
    const questionIndex = feedback ? Number(feedback.key.split(':')[1]) : nextQuestion >= 0 ? nextQuestion : Math.max(0, questions.length - 1);
    displayCount = Math.min(currentGroup.count, offset + questionIndex + 1);
    displayTotal = currentGroup.count;
  }
  const firstOpenItem = () => items.findIndex((it) => !doneItems.has(it.id));

  function openItem(i: number) {
    if (i < 0 || i >= items.length) {
      void doFinish();
      return;
    }
    const it = items[i];
    prepareCards(it.config.block, items[i+1]?.config.block);
    if (positionKey) { try { localStorage.setItem(positionKey, it.id); } catch { /* Optional device bookmark. */ } }
    const linesLeft = it.kind === 'shadowing' && (shadowLinesDone.get(it.id) ?? 0) < (it.content.lines?.length ?? 0);
    setPhase({ k: 'item', i, sub: linesLeft ? 'lines' : 'questions' });
    shownAt.current = performance.now();
  }

  async function completeItem(i: number, meta: Record<string, unknown> = {}, reportToCard = false) {
    if (savingItem.current || alreadyFinished) return;
    savingItem.current = true;
    const it = items[i];
    setBusy(true);
    try {
      await api.progress(it.id, 'item_complete', meta);
    } catch (e) {
      if (reportToCard) throw e;
      return;
    } finally {
      savingItem.current = false;
      setBusy(false);
    }
    metadata.current.set(it.id,meta);
    advanceItem(i);
  }

  function advanceItem(i:number) {
    const it = items[i];
    const next = new Set(doneItems).add(it.id);
    setDoneItems(next);
    const following = nextActivityCard(items, groups, next, i);
    const transition=nextPhase(next,following?.index??-1);
    if(transition) setPhase(transition);
    else if (!following) void doFinish();
    else openItem(following.index);
  }

  async function doFinish() {
    if (finishing.current || alreadyFinished) return;
    finishing.current = true;
    setPhase({ k: 'finishing' });
    try {
      const r = await api.finish();
      if (positionKey) { try { localStorage.removeItem(positionKey); if(reviewKey)localStorage.removeItem(reviewKey); if(meaningKey)localStorage.removeItem(meaningKey); } catch { /* Server completion takes precedence. */ } }
      if ('nextRound' in r) return;
      if (r.answers) setAnswers(r.answers);
      const score=preview && answers.size===total ? [...answers.values()].filter(a=>a.correct).length : r.score;
      if(preview)onPreviewDone?.(new Map(answers));
      playSfx(SFX_FINISH);
      setPhase({ k: 'done', score, total: r.total, reward:r.reward });
    } catch {
      setPhase({ k: 'finishing', error: true });
    } finally {
      finishing.current = false;
    }
  }

  async function answer(itemId: string, qi: number, response: string) {
    if (busy || pendingAnswer.current || feedback) return;
    pendingAnswer.current = true;
    setBusy(true);
    sensor('submitted');
    const ms = performance.now() - shownAt.current;
    try {
      const res = await api.submit(itemId, qi, response, ms);
      const key = answerKey(itemId, qi);
      if (phase.k !== 'retry') setAnswers((m) => new Map(m).set(key, m.get(key) ?? res));
      if (phase.k==='retry' && phase.meaning) {
        reviewedChoices.current.add(key);
        if (meaningKey) try { localStorage.setItem(meaningKey,JSON.stringify([...reviewedChoices.current])); } catch { /* Device bookmarks are optional. */ }
      }
      setFeedback({ ...res, key });
      if (!embeddedGame && sensorItem?.kind!=='game' && res.correct !== null) playSfx(res.correct ? SFX_CORRECT : SFX_WRONG);
      if (res.answer) sensor('revealed');
    } catch {
      setQuestionVersion(v=>v+1);
    } finally {
      pendingAnswer.current = false;
      setBusy(false);
    }
  }

  function afterFeedback() {
    setFeedback(null);
    shownAt.current = performance.now();
    if (phase.k === 'retry') {
      if (phase.pos + 1 < phase.keys.length) setPhase({ ...phase, pos: phase.pos + 1 });
      else if (phase.meaning) {
        const {following}=phase.meaning;
        const next=nextPhase(doneItems,following);
        if (next) setPhase(next);
        else openItem(following);
      } else void doFinish();
      return;
    }
    // SaveActivity owns the single save when the last question disappears, including on resume.
  }

  // Keep the current question mounted until the hint and any game audio finish.
  useEffect(() => {
    if (!feedback) return;
    const controller = new AbortController();
    const question = sensorQuestion === null ? undefined : sensorItem?.content.questions[sensorQuestion];
    const game = embeddedGame || sensorItem?.kind === 'game';
    const delay = feedback.correct ? 950 : 1800;
    const timer = window.setTimeout(() => {
      void playback.then(() => { if (!controller.signal.aborted) afterFeedback(); });
    }, delay);
    const playback = game && question?.word
      ? speakVerified(question.word, controller.signal)
      : Promise.resolve();
    return () => { window.clearTimeout(timer); controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback]);

  const header = (
    <div className="sticky top-0 z-10 bg-white/95 px-4 pb-2 pt-3 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-sky-100" role="progressbar" aria-valuenow={displayCount} aria-valuemin={0} aria-valuemax={displayTotal}>
          <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${displayTotal ? (displayCount / displayTotal) * 100 : 0}%` }} />
        </div>
        <span className="text-base font-bold tabular-nums">
          {displayCount} / {displayTotal}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between text-sm text-[#5b6580]">
        <span className="truncate">{phase.k === 'item' ? itemLabel(items[phase.i]) : title}</span>
        {practice ? <span>다시하기</span> : <SaveBadge state={preview ? 'saved' : saveState} preview={preview} />}
      </div>
    </div>
  );

  function itemLabel(it: HwItem) {
    return it.title || t(`studentHw.kind_${it.kind}`);
  }

  // ---------- 화면 ----------
  if (damaged) return <p role="alert" className="p-6 text-lg">지원하지 않는 블록 버전 또는 손상된 자료입니다. 선생님에게 알려 주세요. / Unsupported or damaged activity. Please contact your teacher.</p>;
  if(phase.k==='choiceReview') return <ChoiceReview plan={phase.plan} api={api} meta={metadata.current} onDone={()=>{
    const updated=new Map(answers);
    for(const miss of phase.plan.study) {
      const data=metadata.current.get(miss.item.id) as HwServerItemAttempt['meta'];
      updated.set(miss.key,{correct:data.choiceReview?.[miss.index]?.correct===true,answer:miss.meaning});
    }
    setAnswers(updated);
    const transition=nextPhase(doneItems,phase.following,updated);
    if(transition)setPhase(transition);
    else openItem(phase.following);
  }}/>;
  if(phase.k==='review') return <WordReview api={preview?{...api,sensor:undefined}:api} words={phase.words}
    onResult={(index,right)=>{
      reviewLog.current[phase.offset+index]={sources:phase.words[index].sources,right};
      if(reviewKey) try { localStorage.setItem(reviewKey,JSON.stringify(reviewLog.current)); } catch { /* optional */ }
    }}
    onDone={()=>phase.following>=0?openItem(phase.following):setPhase({k:'summary'})}/>;
  if(phase.k==='summary' && api.syncAnswers && [...answers.values()].some(a=>a.correct===null)) {
    return <SaveActivity onSave={async()=>{
      const grades=await api.syncAnswers!();
      if([...answers.keys()].some(key=>grades.get(key)?.correct==null)) throw Error('pending_answers');
      setAnswers(grades);
      setPhase(nextPhase(doneItems,-1,grades)??{k:'summary'});
    }}/>;
  }
  if(phase.k==='summary') return <SubmissionCard onSubmit={()=>void doFinish()} onRetry={()=>setPhase({k:'picker'})}/>;
  if(phase.k==='picker')return <PracticePicker groups={groups} onSubmit={()=>void doFinish()} onRetry={()=>setPhase({k:'summary'})}
    onPick={i=>setPhase({k:'practice',items:practiceItems(groups[i].indices.map(index=>items[index]),answers)})}/>;
  if(phase.k==='practice') return <RedoActivity title={title} preview={preview} items={phase.items} originals={items} parent={watchDay ? {...api,redo:undefined} : api}
    meta={watchDay ? new Map(metadata.current) : metadata.current} onCancel={()=>setPhase({k:'picker'})} onComplete={grades=>{
      if (!watchDay) setAnswers(old=>new Map([...old,...grades]));
      setPhase({k:'summary'});
    }}/>;
  if (kids && phase.k === 'intro') {
    const started = doneItems.size > 0;
    return (
      <KidsIntro
        title={title || t('studentHw.defaultTitle')}
        studentName={studentName}
        count={items.every((it) => it.config.watch) ? items.length : items.reduce((n, it) => n + (it.content.lines?.length ?? 0), 0)}
        videos={items.every((it) => it.config.watch)}
        resumed={started}
        onStart={() => {prepareListening();openItem(firstOpenItem());}}
      />
    );
  }
  if (phase.k === 'intro') {
    const materials = studentMaterialLabels(groups,en);
    const diagnostic = groups.find(group=>group.key==='paced-diagnosis');
    const needsDiagnosis = diagnostic?.indices.some(i=>!doneItems.has(items[i].id));
    const started = answeredCount > 0 || doneItems.size > 0;
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 bg-white pb-5 text-deep-navy">
        <div className="bg-[#E8F3FF] px-4 py-4 text-center">
          <BrandLogo className="mx-auto h-7 w-auto" />
          <h1 className="mt-2 break-words text-xl font-bold">{title || t('studentHw.defaultTitle')}</h1>
          {started && <div className="mt-2 rounded-full bg-emerald-600/80 px-4 py-1.5 text-base">{t('studentHw.resumeNote')}</div>}
        </div>
        {needsDiagnosis && <p className="px-4 text-center text-sm font-bold">{en?'Start with the meaning check to unlock practice.':'먼저 뜻을 확인하면 오늘 연습이 열려요.'}</p>}
        <ol className="flex flex-col gap-2 px-3">
          {groups.map((group, index) => {
            const next = group.indices.find(i => !doneItems.has(items[i].id));
            return <li key={group.key}>
              <button type="button" disabled={next === undefined || (needsDiagnosis && group!==diagnostic)} onClick={() => next !== undefined && openItem(next)}
                className="grid min-h-16 w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-sky-200 bg-white px-3 py-2 text-left disabled:opacity-65">
                <span className="grid size-8 place-items-center rounded-full bg-sky-100 font-bold">{next === undefined ? '✓' : index + 1}</span>
                <span className="min-w-0 flex-1 break-words text-lg font-bold">{group.title || itemLabel(items[group.indices[0]])}
                  {!materials.singleName && group.materialName && <small className="block font-normal text-[#5b6580]">{materials.labelFor(group)}</small>}
                </span>
                <span className="shrink-0 text-sm text-[#5b6580]">{activityCountLabel(items[group.indices[0]], group.count, en)}</span>
              </button>
            </li>;
          })}
        </ol>
        {groups.length > 0 && groups.every(group => group.indices.every(i => doneItems.has(items[i].id))) &&
          <button type="button" onClick={() => void doFinish()} className="min-h-14 rounded-full bg-[#3b5bdb] text-xl font-bold text-white">{en ? 'Save completion' : '완료 저장'}</button>}
      </div>
    );
  }

  if (kids && phase.k === 'finishing' && !phase.error) {
    return (
      <KidsFrame>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <StarFriend size={120} cheer />
          <p className="text-2xl font-bold">{t('studentHw.finishing')}</p>
        </div>
      </KidsFrame>
    );
  }

  if (phase.k === 'finishing') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        {phase.error ? (
          <>
            <span className="material-symbols-outlined text-[56px] text-[#3b5bdb]">wifi_off</span>
            <p className="text-xl font-bold">{t('studentHw.finishOffline')}</p>
            <button type="button" onClick={() => void doFinish()} className="min-h-14 rounded-full bg-[#3b5bdb] px-8 text-lg font-bold text-white">
              {t('studentHw.tryAgain')}
            </button>
          </>
        ) : (
          <p className="text-lg text-[#5b6580]">{t('studentHw.finishing')}</p>
        )}
      </div>
    );
  }

  const playlistCompletion = !watchDay && items.some(item => item.config.youtubePlaylist) && <>
    <p role="status" className="text-xl font-bold">{i18n.language.startsWith('en') ? 'You watched every video! Homework completed.' : '영상을 모두 봤어요! 숙제를 완료했어요.'}</p>
    {!preview && <a href="/s" className="inline-flex min-h-12 w-full max-w-md items-center justify-center gap-2 rounded-full bg-[#174acb] px-5 text-lg font-bold text-white">
      <span className="material-symbols-outlined" aria-hidden="true">home</span>
      {en ? 'Student home' : '학생 홈으로'}
    </a>}
    {!preview && savedToken() && <StudentStampCalendar token={savedToken()!}/>}
  </>;
  if (kids && phase.k === 'done' && !phase.reward) {
    return (
      <KidsFrame>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <StampCelebration kids />
          {preview && onHome && <button type="button" onClick={onHome}>{t('studentHw.goHome')}</button>}
          {playlistCompletion}
          <div className="mt-2 flex items-center gap-2">
            <StarFriend size={72} cheer />
            <span className="text-xl font-bold">{t('studentHw.kidsSeeYou')}</span>
          </div>
        </div>
      </KidsFrame>
    );
  }

  if (phase.k === 'done') {
    const ratio = phase.total ? phase.score / phase.total : 1;
    const reward=phase.reward;
    const stars = reward ? 3 : ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1;
    const wrongKeys = items.flatMap((it) => it.content.questions.map((_, qi) => answerKey(it.id, qi)).filter((k) => answers.get(k)?.correct === false));
    const allowLegacyRetry = !alreadyFinished && !items.some(item => item.config.block?.groupKey);
    const qOf = (k: string) => {
      const [id, qi] = k.split(':');
      return items.find((x) => x.id === id)?.content.questions[Number(qi)];
    };
    return (
      <div className="flex flex-1 flex-col items-center gap-4 p-5 text-center">
        <StampCelebration />
        {playlistCompletion}
        {(reward || phase.total > 0) && <div className="flex gap-2 pt-2" aria-label={t('studentHw.starsN', { n: stars })}>
          {[1, 2, 3].map((s) => (
            <span key={s} className="material-symbols-outlined text-[52px]" style={{ color: s <= stars ? '#fcd34d' : 'rgba(255,255,255,0.2)', fontVariationSettings: "'FILL' 1" }}>
              star
            </span>
          ))}
        </div>}
        {reward ? <div className="space-y-2 text-xl font-bold tabular-nums">
          <div className="text-2xl">{reward.final ? (en?'All homework done!':'모든 숙제 끝!') : (en?'Done for today!':'오늘 숙제 끝!')}</div>
          <div>{en ? 'Video views' : reward.videos>1?'전체 영상 시청':'영상 시청'} {reward.views} / {reward.goal}{!en && '회'}</div>
          <div>{en?'Stamps today':'오늘 받은 스탬프'} +{reward.stamps}</div>
          {reward.regular && phase.total>0 && <div>{en?'Score':'학습 점수'} {phase.score} / {phase.total}</div>}
        </div> : <div className="text-2xl font-bold">{t('studentHw.doneTitle')}</div>}
        {!reward && phase.total > 0 && (
          <div className="text-5xl font-bold tabular-nums">
            {phase.score} <span className="text-2xl text-[#5b6580]">/ {phase.total}</span>
          </div>
        )}
        {!reward && wrongKeys.length > 0 && (
          <div className="w-full max-w-md space-y-2 rounded-2xl bg-white shadow-sm ring-1 ring-sky-200 p-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="text-lg font-bold">{t('studentHw.wrongCount', { count: wrongKeys.length })}</div>
              <button type="button" onClick={() => setShowWrong((v) => !v)} aria-expanded={showWrong} className="min-h-10 rounded-full bg-sky-50 px-4 text-sm font-bold">
                {showWrong ? t('studentHw.hideDetails') : t('studentHw.showDetails')}
              </button>
            </div>
            {showWrong && (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {wrongKeys.map((k) => {
                  const q = qOf(k);
                  const ans = answers.get(k)?.answer ?? '';
                  const left = q?.word || q?.prompt || '';
                  // 정답이 낱말 그대로면(듣기·철자·글자 순서) 뜻을 대신 보여 준다
                  const right = ans.trim().toLowerCase() === left.trim().toLowerCase() ? (q?.card?.meaning ?? '') : ans;
                  return (
                    <div key={k} className="flex items-center justify-between gap-2 border-t border-sky-200 pt-2 text-base">
                      <span className="truncate">{left}</span>
                      <span className="min-w-0 truncate text-right font-bold text-[#3b5bdb]">{right}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {allowLegacyRetry && <button type="button" onClick={() => setPhase({ k: 'retry', keys: wrongKeys, pos: 0 })} className="mt-1 min-h-12 w-full rounded-full bg-[#3b5bdb] text-lg font-bold text-white">
              {t('studentHw.retryWrong')}
            </button>}
            {allowLegacyRetry && <p className="text-sm text-[#5b6580]">{t('studentHw.retryNote')}</p>}
          </div>
        )}
        {onHome && (!playlistCompletion || preview) && (
          <button type="button" onClick={onHome} className="min-h-12 w-full max-w-md rounded-full border border-[#d9d3c3] text-lg font-bold text-[#1c2742] hover:bg-sky-50">
            {t('studentHw.goHome')}
          </button>
        )}
      </div>
    );
  }

  // 문제 화면(활동 안 · 다시 풀기)
  let content: React.ReactNode = null;
  let studioActive = false;
  let finalCheck = false;
  if (phase.k === 'retry') {
    const [id, qiStr] = phase.keys[phase.pos].split(':');
    const it = items.find((x) => x.id === id)!;
    const qi = Number(qiStr);
    const original = it.content.questions[qi];
    const order = phase.meaning?.order[phase.pos];
    const rq = order ? {...original, choices:order.map(i=>original.choices![i])} : original;
    finalCheck = !!it.config.block?.method?.startsWith(GUIDED_FINAL);
    studioActive = finalCheck || isStudioQuestion(rq);
    content = <QuestionCard homework key={`r-${phase.pos}`} q={rq} onSensor={sensor} disabled={busy || !!feedback} onAnswer={(r) => void answer(it.id, qi, order ? String(order[Number(r)]) : r)} studio={studioActive} finalCheck={finalCheck} result={feedback} nextBusy={busy} />;
  } else if (phase.k === 'item') {
    const it = items[phase.i];
    finalCheck = !!it.config.block?.method?.startsWith(GUIDED_FINAL);
    studioActive = finalCheck;
    // 영상 반복 보기 블록(watch)은 블록 화면이 아니라 시청 기록을 남기는 KidsWatch 가 맡는다
    if (it.config.reviewPlay?.version===1) {
      return <Suspense fallback={<p role="status">{en?'Loading game…':'게임을 여는 중…'}</p>}><HomeworkReviewBoard key={it.id} item={it}
        onDone={(score,mistakes)=>{
          const missedRounds=it.config.reviewPlay!.rounds.flatMap((q,index)=>mistakes.some(m=>m.word===q.word)?[index]:[]);
          return completeItem(phase.i,{confirmed:true,response:'게임 점수 '+score+'점',missedRounds},true);
        }} /></Suspense>;
    } else if (it.config.block?.type === 'study' && it.config.block.method === 'flip') {
      content = <FlipDeck key={it.id} text={it.config.block.text} onListen={()=>sensor('audio')} busy={busy} onDone={() => void completeItem(phase.i, { confirmed: true })} />;
    } else if (it.config.block && it.config.block.type !== 'watch' && it.config.block.completion !== 'answers') {
      const method=it.config.block.method;
      const group=currentGroup?.indices ?? [phase.i];
      const pos=group.indexOf(currentIndex);
      const previous=group[pos-1], next=group[pos+1];
      const navigation=method==='material:learn' || method==='material:say' ? {
        previous:pos>0 && doneItems.has(items[previous].id) && items[previous].config.block?.method===method
          ? ()=>setReviewIndex(previous) : undefined,
        review:reviewIndex!==undefined ? {item:items[reviewIndex],next:()=>setReviewIndex(next===phase.i ? undefined : next)} : undefined,
      } : undefined;
      content = <BlockActivity key={it.id} item={it} navigation={navigation} api={api} preview={preview} previewHidden={previewHidden&&phase.i===first} onSensor={sensor} onDone={(meta) => completeItem(phase.i, meta, true)} />;
      if (finalCheck) content = <StudioCard label={it.title}>{content}</StudioCard>;
    } else if (it.config.youtubePlaylist && it.config.watchDailyMax) {
      content = <ScheduledYoutubeWatch key={it.id} items={items} index={phase.i} doneItems={doneItems} openItem={openItem}
        watchApi={api.watch} onDone={() => completeItem(phase.i, {}, true)} onCapped={() => advanceItem(phase.i)}/>;
    } else if (it.config.watch) {
      content = <KidsWatch key={it.id} item={it} index={phase.i} total={items.length} watchApi={api.watch} onDone={() => completeItem(phase.i, {}, !!it.config.youtubePlaylist)} />;
    } else if (it.kind === 'shadowing' && phase.sub === 'lines') {
      const Shadow = kids ? KidsShadowing : ShadowingActivity;
      content = (
        <Shadow
          item={it}
          startLine={shadowLinesDone.get(it.id) ?? 0}
          onLineDone={(line, listens, repeats) => void api.progress(it.id, 'shadow_line', { line, listens, repeats }).catch(() => undefined)}
          onLinesFinished={() => {
            if (it.content.questions.length === 0) void completeItem(phase.i);
            else setPhase({ ...phase, sub: 'questions' });
          }}
        />
      );
    } else if (it.config.game === 'matchup') {
      const answered = new Map<number, AnswerResult>();
      it.content.questions.forEach((_, qi) => {
        const a = answers.get(answerKey(it.id, qi));
        if (a) answered.set(qi, a);
      });
      content = (
        <MatchupGame
          item={it}
          faceDown={it.config.block?.groupKey===reviewGameKey('memory')}
          answered={answered}
          onSubmit={async (qi, r) => {
            sensor('submitted');
            const res = await api.submit(it.id, qi, r, performance.now() - shownAt.current).catch((): AnswerResult => ({ correct: false, answer: null }));
            const key = answerKey(it.id, qi);
            setAnswers((m) => new Map(m).set(key, m.get(key) ?? res));
            if (res.correct !== null) playSfx(res.correct ? SFX_CORRECT : SFX_WRONG);
            return res;
          }}
          onDone={() => void completeItem(phase.i)}
        />
      );
    } else {
      const qi = it.content.questions.findIndex((_, i) => !answers.has(answerKey(it.id, i)));
      const showQi = feedback ? Number(feedback.key.split(':')[1]) : qi;
      if (showQi < 0) {
        content=<SaveActivity onSave={()=>completeItem(phase.i,{},true)}/>;
      } else {
        const cq = it.content.questions[showQi];
        studioActive = finalCheck || isStudioQuestion(cq);
        if (it.config.block?.groupKey===reviewGameKey('hoops')) {
          studioActive=false;
          const baskets=it.content.questions.filter((_,i)=>answers.get(answerKey(it.id,i))?.correct).length;
          content=<HomeworkWordHoops key={cq.id} question={cq} round={showQi+1} total={it.content.questions.length}
            baskets={baskets} en={en} disabled={busy || !!feedback} result={feedback} onAnswer={r=>void answer(it.id,showQi,r)} />;
        } else if (it.config.block?.groupKey===reviewGameKey('shoot')) {
          studioActive=false;
          content=<ReviewWordTargets key={cq.id} question={cq} disabled={busy || !!feedback} onAnswer={r=>void answer(it.id,showQi,r)}/>;
        } else {
          content = <QuestionCard homework key={`${it.id}-${showQi}-${questionVersion}`} q={cq} guideText={it.config.block?.method === 'material:write' ? (en ? 'Write in English.' : '영어로 써 보세요.') : undefined} spellingHint={cq.guidedSpelling&&api.spellingHint?(level)=>api.spellingHint!(it.id,showQi,level):undefined} onSensor={sensor} disabled={busy || !!feedback} onAnswer={(r) => void answer(it.id, showQi, r)} studio={studioActive} finalCheck={finalCheck} result={feedback} nextBusy={busy} />;
        }
      }
    }
  }

  if (studioActive) {
    const rp = phase.k === 'retry' ? phase : null;
    const offset=rp?.meaning?.offset ?? 0;
    const pos=rp ? offset+rp.pos+1 : displayCount;
    const count=rp ? offset+rp.keys.length : displayTotal;
    return (
      <StudioShell className="bg-white! [&_[data-studio-top-bar]]:bg-sky-50! [&_[role=progressbar]]:bg-sky-100 [&_main>section]:border-sky-200">
        <StudioTopBar
          title={rp?.meaning ? (en ? 'Review missed words' : '틀린 단어 복습') : rp ? t('studentHw.retryWrong') : phase.k === 'item' ? itemLabel(items[phase.i]) : title}
          progressText={`${pos} / ${count}`}
          progress={count ? pos / count : 0}
          right={practice ? <span>다시하기</span> : <SaveBadge state={preview ? 'saved' : saveState} preview={preview} light />}
        />
        {content}
      </StudioShell>
    );
  }
  return (
    <div className="flex flex-1 flex-col">
      {!kids && header}
      {content}
      {feedback && <FeedbackBar result={feedback} question={sensorQuestion===null ? undefined : sensorItem?.content.questions[sensorQuestion]} />}
    </div>
  );
}

function SaveActivity({onSave}:{onSave:()=>Promise<void>}) {
  const [error,setError]=useState(false);
  const save=useRef(onSave);
  useEffect(()=>{
    const retry=()=>setError(false);
    window.addEventListener('online',retry);
    return ()=>window.removeEventListener('online',retry);
  },[]);
  save.current=onSave;
  useEffect(()=>{
    if(!error) void save.current().catch(()=>setError(true));
  },[error]);
  return error?<button className="min-h-14 text-blue-700" onClick={()=>setError(false)}>저장 다시 시도</button>:<p role="status">저장 중…</p>;
}

function SaveBadge({ state, preview, light = false }: { state: SaveState; preview: boolean; light?: boolean }) {
  const { t } = useTranslation();
  if (preview) return <span className={`rounded-full px-2 py-0.5 ${light ? 'bg-sky-100' : 'bg-sky-50'}`}>{t('studentHw.previewBadge')}</span>;
  const map: Record<SaveState, { icon: string; cls: string }> = light ? {
    saved: { icon: 'cloud_done', cls: 'text-emerald-700' },
    saving: { icon: 'cloud_sync', cls: 'text-[#5b6580]' },
    offline: { icon: 'cloud_off', cls: 'text-amber-700' },
    error: { icon: 'error', cls: 'text-rose-700' },
  } : {
    saved: { icon: 'cloud_done', cls: 'text-emerald-300' },
    saving: { icon: 'cloud_sync', cls: 'text-[#5b6580]' },
    offline: { icon: 'cloud_off', cls: 'text-[#3b5bdb]' },
    error: { icon: 'error', cls: 'text-rose-300' },
  };
  return (
    <span className={`flex items-center gap-1 ${map[state].cls}`} aria-live="polite">
      <span className="material-symbols-outlined text-[18px]">{map[state].icon}</span>
      {t(`studentHw.save_${state}`)}
    </span>
  );
}

function FeedbackBar({ result, question }: { result: AnswerResult; question?: HwItem['content']['questions'][number] }) {
  const meaning=question?.card?.meaning || (question?.style==='meaning' ? result.answer : question?.sub || (question?.style==='reverse'?question.prompt:''));
  const { t } = useTranslation();
  const color = result.correct === null ? 'bg-slate-600' : result.correct ? 'bg-emerald-600' : 'bg-rose-600';
  return (
    <div className={`sticky bottom-0 mx-3 mb-3 flex flex-col items-center gap-2 rounded-3xl p-4 text-center text-white shadow-2xl ${color}`} role="status">
      <div className="flex items-center gap-2 text-2xl font-bold">
        <span className="material-symbols-outlined text-[32px]">{result.correct === null ? 'cloud_upload' : result.correct ? 'check_circle' : 'cancel'}</span>
        {result.correct === null ? t('studentHw.savedForLater') : result.correct ? t('studentHw.correct') : t('studentHw.wrong')}
      </div>
      {result.correct === false && result.answer && result.answer!==meaning && (
        <div className="text-lg">
          {t('studentHw.answerIs')} <b className="text-warm-yellow">{result.answer}</b>
        </div>
      )}
      {question?.word && meaning && <p className="text-lg font-bold">{question.word} · {meaning}</p>}
    </div>
  );
}

// Stage the selected activity without replacing the completed attempt until every
// question (and any required automatic review) has been finished.
function RedoActivity({title,preview,items,originals,parent,meta,onCancel,onComplete}:{
  title:string;preview:boolean;items:HwItem[];originals:HwItem[];parent:RunnerApi;meta:StudyMeta;
  onCancel:()=>void;onComplete:(grades:Map<string,AnswerResult>)=>void;
}) {
  const en=useTranslation().i18n.language.startsWith('en');
  const [saving,setSaving]=useState(false);
  const [session]=useState(()=>{
    const revision=crypto.randomUUID();
    const grades=new Map<string,AnswerResult>();
    const parts:RedoPart[]=items.map(item=>({id:item.id,previous:String(meta.get(item.id)?.revision??''),answers:[]}));
    const part=(id:string)=>parts.find(p=>p.id===id)!;
    const grade=(id:string,index:number,response:string,ms:number,retry=false)=>{
      const q=items.find(it=>it.id===id)!.content.questions[index];
      const original=originals.find(it=>it.id===id)!.content.questions[index];
      const raw=q.qtype==='choice'&&q.choices&&original.choices?String(original.choices.indexOf(q.choices[Number(response)])):response;
      if(retry)part(id).answers[index].retry=raw;
      else part(id).answers[index]={response:raw,ms:Math.round(ms)};
      const result={correct:gradeLocal(q,response),answer:answerTextLocal(q)};
      grades.set(answerKey(id,index),result);
      return result;
    };
    const api:RunnerApi={
      cacheScope:parent.cacheScope?parent.cacheScope+'.redo.'+revision:undefined,
      uploadRecording:parent.uploadRecording,
      submit:async(...args)=>grade(...args),
      review:async(id,index,event,response,ms)=>event==='retry'?grade(id,index,response,ms,true):{correct:null,answer:null},
      progress:async(id,event,data)=>{if(event==='item_complete')part(id).meta=data;},
      finish:async()=>{
        setSaving(true);
        try {
          // Replaying scheduled videos is practice only. Never replace view credits or award stamps here.
          if (!items.every(it=>it.config.watch)) {
            if(!preview && parent.redo)await parent.redo(revision,parts);
            for(const p of parts)meta.set(p.id,{...p.meta,revision});
          }
          onComplete(grades);
          return {nextRound:true};
        } catch(e) {setSaving(false);throw e;}
      },
    };
    return {api,revision};
  });
  return <>
    <button type="button" disabled={saving} className="min-h-11 text-blue-700" onClick={onCancel}>{en?'Leave practice':'다시하기 종료'}</button>
    <HomeworkRunner preview={preview} practice startImmediately title={title} items={items.map(it=>it.config.watch?{...it,config:{...it.config,targetViews:1,youtubePlaylist:false}}:it)} initialAnswers={new Map()}
      finishedItems={new Set()} shadowLinesDone={new Map()} alreadyFinished={false} saveState="saved"
      api={session.api} reviewRound={session.revision}/>
  </>;
}
