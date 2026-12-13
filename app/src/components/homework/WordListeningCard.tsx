import { useEffect, useRef, useState } from 'react';
import { speakVerified } from '../../lib/speech';
import type { HomeworkBlock } from '../../lib/homework/blocks';
import type { SensorAction } from '../../lib/learningSensors/core';

async function playWord(block: HomeworkBlock, signal: AbortSignal) {
  if (!block.audioUrl) return speakVerified(block.text, signal);
  const audio = new Audio(block.audioUrl);
  return new Promise<boolean>(resolve => {
    function finish() {
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', finish);
      audio.onended = audio.onerror = audio.onpause = null;
      audio.pause();
      resolve(audio.ended);
    }
    const timeout = window.setTimeout(finish, 15000);
    signal.addEventListener('abort', finish, {once:true});
    audio.onended = audio.onerror = audio.onpause = finish;
    void audio.play().catch(finish);
  });
}

export default function WordListeningCard({block, onSensor, onDone}: {
  block: HomeworkBlock;
  onSensor?: (action: SensorAction) => void;
  onDone: (meta: Record<string,unknown>) => Promise<void>;
}) {
  const repeats = block.listenCount === 1 || block.listenCount === 3 ? block.listenCount : 2;
  const [step,setStep] = useState<'playing'|'pause'|'blocked'|'saving'|'retry'>('playing');
  const [count,setCount] = useState(0);
  const completed = useRef(0);
  const timer = useRef(0);
  const saving = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const callbacks = useRef({onSensor,onDone});
  callbacks.current = {onSensor,onDone};

  async function save() {
    if (saving.current) return;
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
    if (saving.current || controller.current) return;
    window.clearTimeout(timer.current);
    const current = new AbortController();
    controller.current = current;
    setStep('playing');
    callbacks.current.onSensor?.('audio');
    const played = await playWord(block, current.signal).catch(() => false);
    if (current.signal.aborted) return;
    controller.current = null;
    if (!played) {
      window.speechSynthesis?.cancel();
      setStep('blocked');
      return;
    }
    completed.current++;
    setCount(completed.current);
    if (completed.current === 1) callbacks.current.onSensor?.('revealed');
    setStep('pause');
    timer.current = completed.current >= repeats
      ? window.setTimeout(save, 1050)
      : window.setTimeout(listen, 650);
  }

  useEffect(() => {
    timer.current = window.setTimeout(listen, 0);
    return () => {
      window.clearTimeout(timer.current);
      controller.current?.abort();
      controller.current = null;
      window.speechSynthesis?.cancel();
    };
    // The runner keys each card by its immutable assignment item ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <article className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-deep-navy [overflow-wrap:anywhere]">
    {block.imageUrl && <img src={block.imageUrl} alt="" className="max-h-[32dvh] max-w-full rounded-2xl object-contain" />}
    <strong className="text-4xl sm:text-5xl">{block.text}</strong>
    <p className="min-h-9 text-2xl" aria-live="polite">{(block.method==='material:choice' || count>0 || repeats===1 || step==='blocked') && block.translation}</p>
    <button type="button" aria-label="발음 다시 듣기" className="grid size-14 place-items-center rounded-full bg-primary text-white disabled:opacity-60"
      disabled={step==='playing' || step==='saving' || step==='retry'} onClick={listen}>
      <span className="material-symbols-outlined" aria-hidden>volume_up</span>
    </button>
    {step==='blocked' && <div role="alert">소리가 안 들리면 스피커를 눌러 보세요.
      <button type="button" className="block min-h-12 w-full font-bold text-primary" onClick={save}>뜻 확인하고 계속하기</button></div>}
    {step==='retry' && <button type="button" className="min-h-12 font-bold text-primary" onClick={save}>저장 다시 시도</button>}
  </article>;
}
