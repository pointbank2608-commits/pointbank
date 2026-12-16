import { useCallback, useEffect, useRef, useState } from 'react';
import PlainTeachingVideo, { type TeachingVideoControl } from '../PlainTeachingVideo';
import { playLessonAudio } from './listeningAudio';
import type { HwItem } from '../../lib/homework/types';
import type { SensorAction } from '../../lib/learningSensors/core';
import type { RunnerApi } from './runnerTypes';
import { useHomeworkRecording } from './useHomeworkRecording';
import HomeworkMicrophone from './HomeworkMicrophone';
import WordButtons, {type WordNavigation} from './WordNavigation';
import WordListeningCard from './WordListeningCard';
import { SpeechFeedback, SpeakingControls } from './SpeechFeedback';
import { useSpeechChoice } from './useSpeechChoice';
import EchoCaption from './EchoCaption';

const button = 'min-h-12 rounded-2xl border border-outline-variant bg-white px-5 py-2 text-lg font-bold text-deep-navy disabled:opacity-40';
const primary = 'min-h-12 rounded-2xl bg-primary px-6 py-2 text-lg font-bold text-white disabled:opacity-40';
type CardProgress = { failedCaptures?:number; meaningSeen?: boolean; hidden?: boolean; listened?: boolean; watched?: boolean; listens?: number; hints?: number };

type Props = {
  navigation?:WordNavigation;
  item: HwItem; api: RunnerApi; preview: boolean;
  onSensor?: (action: SensorAction) => void;
  onDone: (meta: Record<string, unknown>) => Promise<void>;
};

export default function MaterialStudyCard(props: Props) {
  const block = props.item.config.block!;
  if (block.method === 'material:learn' || block.method === 'material:sceneWords') {
    const current=props.navigation?.review?.item ?? props.item;
    return <WordListeningCard key={current.id} block={current.config.block!} navigation={props.navigation} onSensor={props.onSensor} onDone={props.onDone}/>;
  }
  return <PracticeCard {...props}/>;
}

function PracticeCard({ item, api, preview, navigation, onSensor, onDone }: Props) {
  const block = item.config.block!;
  const method = block.method!.slice('material:'.length);
  const continuous = method === 'shadow' || method === 'dub';
  const video = continuous || method === 'watch' || method === 'echo';
  const requiresRecording = block.completion === 'recording';
  const cache = !preview && api.cacheScope ? api.cacheScope + ':' + item.id : '';
  const progressKey = 'classbank.hw.card.' + cache;
  const [progress, setProgress] = useState<CardProgress>(() => {
    try { return cache ? JSON.parse(localStorage.getItem(progressKey) || '{}') ?? {} : {}; } catch { return {}; }
  });
  const [hint, setHint] = useState(false);
  const [captionVisible, setCaptionVisible] = useState(true);
  const [error, setError] = useState('');
  const [time, setTime] = useState(block.start);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [guideRequest, setGuideRequest] = useState(0);
  const guide = useRef<HTMLDivElement>(null);
  useEffect(() => { if (guideRequest) guide.current?.focus(); }, [guideRequest]);
  const locked = useRef(false);
  const recordedAudio = useRef<HTMLAudioElement | null>(null);
  const speech = useRef<AbortController | null>(null);
  const control = useRef<TeachingVideoControl | null>(null);
  const coverage = useRef({ last: block.start, end: block.start });
  const captureScene = useRef(false);
  const savedSubmission = useRef(false);
  const sensor = useRef(onSensor);
  sensor.current = onSensor;
  const lines = item.content.lines ?? [];
  const speakers = [...new Set(lines.flatMap(line => line.speaker ? [line.speaker] : []))];
  const line = lines.find(line => time >= line.s && time < line.e);
  const expected = method === 'dub' ? lines.filter(line => line.speaker === block.role).map(line => line.en).join(' ')
    : method === 'shadow' ? lines.map(line => line.en).join(' ') : block.text;
  const limit = continuous ? Math.min(1205, Math.max(120, Math.ceil(block.end - block.start) + 5)) : 120;
  const canGrade=requiresRecording && !continuous && block.autoSpeech!==false;
  const rec = useHomeworkRecording(cache, canGrade ? expected : '', limit, setError, undefined, block.acceptedSpeech,
    continuous ? undefined : method === 'say' ? 'word' : 'sentence',
    navigation && method==='say' ? ()=>setProgress(p=>({...p,failedCaptures:Math.min(3,(p.failedCaptures??0)+1)})) : undefined);
  const failedCaptures=progress.failedCaptures??0;
  const attempts=failedCaptures+(rec.take?.speech?.tries??0);
  const skip=method==='say' && requiresRecording && !rec.take && attempts>=3;
  const retry=method==='say' && canGrade && block.showSpeech!==false && rec.take?.check!=='matched'
    && (rec.take?.speech?.state==='result' || rec.take?.speech?.state==='silent') && attempts<3;
  const recordingBusy = rec.phase !== 'idle';
  useEffect(() => {
    if (rec.phase === 'idle' && captureScene.current) {
      captureScene.current = false;
      control.current?.pause();
      setError('장면이 끝나기 전에 녹음이 중단됐어요. 다시 녹음해 주세요.');
    }
  }, [rec.phase]);
  useEffect(() => {
    if (cache && !savedSubmission.current) {
      try { localStorage.setItem(progressKey, JSON.stringify(progress)); } catch { /* The card still works in memory. */ }
    }
  }, [cache, progressKey, progress]);
  const stopAudio = useCallback(() => {
    speech.current?.abort();
    speech.current = null;
  }, []);
  const listen = useCallback(async () => {
    if (speech.current || locked.current) return;
    recordedAudio.current?.pause();
    const request = new AbortController();
    speech.current = request;
    setError('');
    setPlaying(true);
    sensor.current?.('audio');
    const played = await playLessonAudio(block.text, block.audioUrl, request.signal).catch(() => false);
    if (request.signal.aborted) return;
    speech.current = null;
    setPlaying(false);
    if (played) setProgress(p => ({ ...p, listened: true, listens: (p.listens ?? 0) + 1 }));
    else setError('소리를 재생하지 못했어요. 스피커를 눌러 다시 들어 보세요.');
  }, [block.text, block.audioUrl]);
  useEffect(() => {
    // A user gesture may be required on mobile. The speaker also invokes listen().
    const autoplay = method === 'listen' || method === 'repeat';
    let live = true;
    if (autoplay) queueMicrotask(() => { if (live) void listen(); });
    return () => { live = false; stopAudio(); };
  }, [method, listen, stopAudio]);

  const visibleEnglish = method === 'hide' && progress.hidden && !hint
    ? block.text.split(/\s+/).map((word, i) => block.hiddenWords.includes(i)
      ? word.replace(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu, '_____') : word).join(' ') : block.text;
  const heard = Boolean(progress.listened);
  const watched = Boolean(progress.watched);
  const canRecord = method === 'repeat' ? heard : method === 'hide' ? !!progress.hidden && !hint
    : method === 'echo' ? watched : continuous ? ready : true;
  const remaining: string[] = [];
  if (playing) remaining.push('지금 나오는 소리를 끝까지 들어 주세요.');
  else if (!heard && (method === 'listen' || (method === 'repeat' && !rec.take))) {
    remaining.push('‘문장 다시 듣기’를 눌러 끝까지 들어 주세요.');
  }
  if (video && !watched && (!continuous || !requiresRecording)) remaining.push('영상을 재생해서 장면을 끝까지 봐 주세요.');
  if (rec.phase === 'permission') remaining.push('마이크 사용을 허용하고 녹음이 시작될 때까지 기다려 주세요.');
  else if (rec.phase === 'stopping') remaining.push('녹음 파일을 준비하고 있어요. 잠시 기다려 주세요.');
  else if (rec.phase === 'recording') remaining.push(continuous ? '장면이 끝날 때까지 녹음을 이어가 주세요. 끝나면 자동으로 멈춰요.' : '다 말했으면 ‘녹음 끝내기’를 눌러 주세요.');
  else if (continuous && requiresRecording && !watched) remaining.push(ready
    ? '녹음 버튼을 누르고 장면이 끝날 때까지 따라 말해 주세요.'
    : '영상이 준비되면 ‘녹음하기’를 누르고 장면 끝까지 따라 말해 주세요.');
  else if (requiresRecording && !rec.take && !skip) {
    if (method === 'hide' && (!progress.hidden || hint)) remaining.push(hint ? '‘힌트 가리기’를 눌러 주세요.' : '‘가리기’를 눌러 영어 단어를 가려 주세요.');
    remaining.push('‘녹음하기’를 눌러 영어로 말한 뒤 ‘녹음 끝내기’를 눌러 주세요.');
  }
  const consent = useSpeechChoice(api,canGrade,allow=>{
    if (!canRecord || locked.current || speech.current || playing) return;
    if (video && !continuous) control.current?.pause();
    setError('');
    stopAudio();
    recordedAudio.current?.pause();
    setPlaying(false);
    void rec.start(() => {
      if (continuous) {
        captureScene.current = true;
        coverage.current = { last: block.start, end: block.start };
        setProgress(p => ({ ...p, watched: false }));
        control.current?.playFrom(block.start);
      } else if (video) control.current?.pause();
    },allow);
  });
  function observe(at: number, running: boolean, ended: boolean) {
    setTime(at);
    if (running && recordedAudio.current && !recordedAudio.current.paused) recordedAudio.current.pause();
    if (!running && !ended) return;
    if (continuous && requiresRecording && !captureScene.current) return;
    const interval = coverage.current;
    const delta = at - interval.last;
    // Only advance through adjacent samples, never by seeking past unheard dialogue.
    if (at <= interval.end + 1.25 && delta >= 0 && delta <= 1.25) interval.end = Math.max(interval.end, at);
    interval.last = at;
    if (interval.end >= block.end || (ended && interval.end >= block.end - .15)) {
      if (!watched) setProgress(p => ({ ...p, watched: true }));
      if (captureScene.current) {
        captureScene.current = false;
        rec.stop();
      }
    }
  }
  function changeHint() {
    if (!hint) {
      sensor.current?.('hint');
      setProgress(p => ({ ...p, hints: (p.hints ?? 0) + 1 }));
    }
    setHint(!hint);
  }
  async function submit() {
    if (locked.current || speech.current || (navigation && retry)) return;
    if (remaining.length) {
      setGuideRequest(n => n + 1);
      return;
    }
    locked.current = true;
    setSubmitting(true);
    setError('');
    try {
      const uploaded = requiresRecording && !skip ? await rec.upload(api, item.id, preview) : null;
      sensor.current?.('submitted');
      await onDone(skip ? {speechSkipped:true,failedCaptures:3} : {
        confirmed: block.completion === 'confirm', watched, meaningSeen: Boolean(progress.meaningSeen),
        recording: uploaded?.uploadedPath, duration: uploaded?.duration,
        speech:uploaded?.speech,
        recordingCheck: uploaded?.check ?? 'unavailable', submission: uploaded?.submission,
        hints: progress.hints ?? 0, listens: progress.listens ?? 0,
      });
      savedSubmission.current = true;
      if (cache) { try { localStorage.removeItem(progressKey); } catch { /* Successful on the server. */ } }
      rec.clear();
    } catch {
      setError('저장하지 못했어요. 이 카드에서 다시 시도해 주세요.');
    } finally {
      locked.current = false;
      setSubmitting(false);
    }
  }
  const compact = requiresRecording && !continuous;
  if (navigation?.review) {
    const prior=navigation.review.item;
    return <WordListeningCard key={prior.id} block={prior.config.block!} navigation={navigation} onSensor={onSensor} onDone={onDone}/>;
  }
  return <article className="mx-auto flex w-full min-w-0 max-w-3xl flex-1 flex-col gap-2 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] text-deep-navy [overflow-wrap:anywhere] sm:gap-4 sm:p-6">
    {video && <div className="min-w-0">
      <div className={method === 'watch' ? 'hw-scene-watch' : undefined} inert={recordingBusy || undefined}>
        <PlainTeachingVideo videoUrl={block.videoUrl} start={block.start} end={block.end} title={item.title}
          simple centerPlay={method === 'watch'} controlRef={control} rememberKey={'hw:' + item.id} onReady={() => setReady(true)} onTime={observe} />
      </div>
      {method === 'dub' && <div className="mt-3 space-y-2"><strong>내 역할 · {block.role}</strong>
        <div className="flex flex-wrap gap-2">{speakers.map(speaker => <span key={speaker} className={'rounded-lg border px-3 py-2 font-bold ' + (line?.speaker === speaker ? 'border-sky-500 bg-sky-200' : 'bg-white')}>
          {line?.speaker === speaker ? '✓ ' : ''}{speaker}</span>)}</div></div>}
      {continuous && <p className="mt-3 text-center text-2xl font-bold">{line?.en}</p>}
      {method === 'echo' && captionVisible && <EchoCaption text={block.text} videoUrl={block.videoUrl} start={block.start} time={time} />}
      {method === 'echo' && <div className="mt-3 flex flex-wrap gap-2">
        <button className={button} disabled={!ready || recordingBusy || submitting} onClick={() => { recordedAudio.current?.pause(); sensor.current?.('audio'); control.current?.playFrom(block.start); }}>다시 듣기</button>
        <button className={button} aria-pressed={captionVisible} onClick={() => {
          if (!captionVisible) {
            sensor.current?.('hint');
            setProgress(p => ({ ...p, hints: (p.hints ?? 0) + 1 }));
          }
          setCaptionVisible(!captionVisible);
        }}>{captionVisible ? '대사 가리기' : '대사 보기'}</button>
      </div>}
    </div>}
    {!video && <section className="grid min-h-[clamp(84px,20dvh,160px)] place-content-center gap-3 rounded-3xl bg-white p-5 text-center ring-1 ring-outline-variant">
      {(method === 'listen' || method === 'say') && block.imageUrl && <img src={block.imageUrl} alt="" className="mx-auto max-h-[16dvh] max-w-full object-contain" />}
      {method !== 'say' && <p className="break-words text-3xl font-bold">{visibleEnglish}</p>}
      <p className={method === 'say' ? 'text-3xl font-bold' : 'text-xl'}>{block.translation}</p>
    </section>}
    {(method === 'listen' || method === 'repeat') && <button type="button" disabled={playing || recordingBusy || submitting} className={button} onClick={() => void listen()}>
      <span aria-hidden>🔊 </span>{playing ? '재생 중' : '문장 다시 듣기'}</button>}
    {method === 'hide' && <button className={button} disabled={recordingBusy || submitting}
      onClick={() => progress.hidden ? changeHint() : setProgress(p => ({ ...p, hidden: true }))}>
      {!progress.hidden ? '가리기' : hint ? '힌트 가리기' : '힌트 보기'}</button>}
    {requiresRecording && <section className="relative flex flex-col gap-2 rounded-2xl bg-white p-3 ring-1 ring-outline-variant">
      {compact ? <SpeakingControls recording={rec} externalNext={!!navigation} failedCaptures={failedCaptures} disabled={submitting || playing || (!recordingBusy && !canRecord)}
        show={canGrade && block.showSpeech!==false}
        autoAdvance={!consent.prompting && !error && !remaining.length}
        onStart={consent.start} onNext={submit} onPlay={()=>{stopAudio();setPlaying(false);control.current?.pause();}}/> : <>
      <HomeworkMicrophone recording={rec} disabled={submitting || (!recordingBusy && !canRecord)}
        onStart={consent.start} onStop={() => {
          if (continuous) {
            captureScene.current = false;
            control.current?.pause();
            setError('장면이 끝나기 전에 멈췄어요. 다시 녹음을 누르고 장면 끝까지 녹음해 주세요.');
          }
          rec.stop();
        }} />
      {rec.take && !recordingBusy && <><SpeechFeedback take={rec.take} show={canGrade && block.showSpeech!==false}/>
        <span className="text-sm">녹음 {rec.take.duration.toFixed(1)}초</span>
        {rec.url && <audio key={rec.url} preload="metadata" ref={recordedAudio} className="w-full" controls src={rec.url} aria-label="내 녹음 듣기" onPlay={() => {
          stopAudio();
          setPlaying(false);
          control.current?.pause();
        }} />}</>}
      </>}
      {!submitting && !recordingBusy && (!rec.take || consent.prompting) && consent.settings}
    </section>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-900">{error}</p>}
    {guideRequest > 0 && !submitting && <div ref={guide} tabIndex={-1} aria-live="polite" aria-atomic="true"
      className="rounded-2xl bg-sky-50 px-4 py-3 text-deep-navy">
      {remaining.length ? <><p className="font-bold">{requiresRecording ? '제출하려면 이렇게 해 주세요' : '다음으로 가려면 이렇게 해 주세요'}</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5">{remaining.map(step => <li key={step}>{step}</li>)}</ol>
      </> : <p className="font-bold">{'준비됐어요. ‘다음’을 눌러 주세요.'}</p>}
    </div>}
    {navigation && <>
      {requiresRecording && !recordingBusy && !submitting && (skip || retry || (failedCaptures>0 && !rec.take)) &&
        <p role="status" className="text-center text-sm font-bold text-deep-navy">
          {skip ? '세 번 시도했어요. 녹음 없이 다음으로 넘어가도 돼요.' : attempts+' / 3회 시도 · 세 번 시도하면 넘어갈 수 있어요.'}
        </p>}
      <WordButtons navigation={navigation} busy={submitting || recordingBusy || consent.prompting}
        next={!remaining.length && !retry ? submit : undefined}/>
    </>}
    {!navigation && !compact && <button type="button" className={primary} disabled={submitting} onClick={() => void submit()}>
      {submitting ? '저장 중…' : '다음'}</button>}
  </article>;
}
