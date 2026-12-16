import { useLayoutEffect, useRef, useState } from 'react';
import {useTranslation} from 'react-i18next';
import { prepareListening, playLessonAudio } from './listeningAudio';
import type { HomeworkBlock } from '../../lib/homework/blocks';
import type { SensorAction } from '../../lib/learningSensors/core';
import WordButtons, {type WordNavigation} from './WordNavigation';
import {lookupWordPos, savedWordPos} from '../../lib/homework/wordPartOfSpeech';

export default function WordListeningCard({block, navigation, onSensor, onDone}: {
  navigation?:WordNavigation;
  block: HomeworkBlock;
  onSensor?: (action: SensorAction) => void;
  onDone: (meta: Record<string,unknown>) => Promise<void>;
}) {
  const en=useTranslation().i18n.language?.startsWith('en');
  const reviewing=!!navigation?.review;
  const saved=savedWordPos(block.text,block.partOfSpeech);
  const [resolved,setResolved]=useState('');
  useLayoutEffect(()=>{
    if (saved) return;
    let live=true;
    void lookupWordPos(block.text,block.translation).then(label=>{if(live)setResolved(label);});
    return ()=>{live=false;};
  },[saved,block.text,block.translation]);
  const pos=saved || resolved;
  const repeats = block.listenCount === 1 || block.listenCount === 3 ? block.listenCount : 2;
  const [step,setStep] = useState<'playing'|'pause'|'blocked'|'saving'|'retry'>('playing');
  const [preparing,setPreparing] = useState(false);
  const completed = useRef(0);
  const timer = useRef(0);
  const saving = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const callbacks = useRef({onSensor,onDone});
  callbacks.current = {onSensor,onDone};

  async function save() {
    if (saving.current || reviewing) return;
    window.clearTimeout(timer.current);
    saving.current = true;
    setStep('saving');
    try {
      callbacks.current.onSensor?.('submitted');
      await callbacks.current.onDone({
        confirmed:true, meaningSeen:true, listenCount:Math.min(completed.current,repeats), listens:completed.current,
      });
    } catch {
      saving.current = false;
      setStep('retry');
    }
  }

  async function listen() {
    if (saving.current || controller.current || completed.current >= repeats) return;
    window.clearTimeout(timer.current);
    const current = new AbortController();
    controller.current = current;
    setStep('playing');
    callbacks.current.onSensor?.('audio');
    const loading = window.setTimeout(() => setPreparing(true), 300);
    const ready = () => {
      window.clearTimeout(loading);
      if (!current.signal.aborted) setPreparing(false);
    };
    current.signal.addEventListener('abort', ready, {once:true});
    const played = await playLessonAudio(block.text, block.audioUrl, current.signal, ready).catch(() => false);
    ready();
    current.signal.removeEventListener('abort', ready);
    if (current.signal.aborted) return;
    controller.current = null;
    if (!played) {
      setStep('blocked');
      return;
    }
    if (reviewing) { setStep('pause'); return; }
    completed.current=Math.min(repeats,completed.current+1);

    setStep('pause');
    timer.current = completed.current >= repeats
      ? window.setTimeout(save, 1050)
      : window.setTimeout(listen, 500);
  }

  useLayoutEffect(() => {
    prepareListening();
    // Ignore an unmounted StrictMode probe without deferring playback to a timer.
    let live=true;
    queueMicrotask(()=>{if(live){callbacks.current.onSensor?.('revealed');void listen();}});
    return () => {
      live=false;
      window.clearTimeout(timer.current);
      controller.current?.abort();
      controller.current = null;
    };
    // The runner keys each card by its immutable assignment item ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <article className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-deep-navy [overflow-wrap:anywhere]">
    {block.imageUrl && <img src={block.imageUrl} alt="" className="max-h-[32dvh] max-w-full rounded-2xl object-contain" />}
    <strong className="text-4xl sm:text-5xl">{block.text}</strong>
    <p className="min-h-9 text-2xl" aria-live="polite">
      {pos && <span className="mr-2 inline-block rounded-lg bg-sky-100 px-2 py-1 align-middle text-base font-bold text-sky-800">
        {en && saved ? block.partOfSpeech : pos}
      </span>}{block.translation}</p>
    <button type="button" aria-label={en?'Listen again':'발음 다시 듣기'} className="grid size-14 place-items-center rounded-full bg-primary text-white disabled:opacity-60"
      aria-busy={preparing} disabled={step!=='blocked' && !(reviewing && step==='pause')} onClick={()=>{prepareListening();void listen();}}>
      <span className={'material-symbols-outlined'+(preparing?' motion-safe:animate-spin':'')} aria-hidden>{preparing?'progress_activity':'volume_up'}</span>
    </button>
    {step==='blocked' && <div role="alert">{en?'Tap the speaker to try again.':'소리가 안 들리면 스피커를 눌러 보세요.'}
      {!reviewing && <button type="button" className="block min-h-12 w-full font-bold text-primary" onClick={save}>{en?'Continue with the meaning':'뜻 확인하고 계속하기'}</button>}</div>}
    {step==='retry' && <button type="button" className="min-h-12 font-bold text-primary" onClick={save}>{en?'Retry saving':'저장 다시 시도'}</button>}
    {navigation && <WordButtons navigation={navigation} busy={step==='saving'}
      next={step==='blocked' || step==='retry' || (step==='pause' && completed.current>=repeats) ? save : undefined}/>}
  </article>;
}
