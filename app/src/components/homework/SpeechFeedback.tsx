import { useEffect, useRef, useState } from 'react';
import type {SavedRecording} from '../../lib/homework/recordingCache';
import type {useHomeworkRecording} from './useHomeworkRecording';

export function RecognitionChoice({enabled, change, disabled}: {enabled:boolean; change:(value:boolean)=>void; disabled:boolean}) {
  if (!('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
    return <p className="text-sm">이 브라우저에서는 녹음만 진행해요.</p>;
  }
  return <label className="flex min-h-11 items-center gap-2 text-left text-sm">
    <input className="size-5 shrink-0" type="checkbox" checked={enabled} disabled={disabled} onChange={e=>change(e.target.checked)}/>
    <span>브라우저 음성 인식 사용 · 음성이 제공자 서버로 전송될 수 있어요. 끄면 녹음만 해요.</span>
  </label>;
}

export function SpeechFeedback({take,show}: {take:SavedRecording;show:boolean}) {
  if (!show || !take.speech || take.speech.state!=='result') return <p role="status">녹음 완료</p>;
  const retry = take.check === 'different' && take.speech.tries < 3;
  const correct = take.check === 'matched';
  return <p role="status" className="flex items-center justify-center gap-2 text-xl font-bold">
    <span aria-hidden className={'size-4 rounded-full ' + (correct ? 'bg-emerald-500' : retry ? 'bg-orange-500' : 'bg-yellow-400')} />
    {correct ? 'Good!' : retry ? 'Try again!' : 'Good effort!'}
  </p>;
}

export function SpeakingControls({recording, disabled, show, autoAdvance, onStart, onNext, onPlay}: {
  recording: ReturnType<typeof useHomeworkRecording>;
  disabled:boolean;
  show:boolean;
  autoAdvance:boolean;
  onStart:()=>void;
  onNext:()=>Promise<void>;
  onPlay:()=>void;
}) {
  const {phase,levels,take,url} = recording;
  const active = phase === 'recording';
  const label = active ? '듣고 있어요!' : phase === 'permission' ? '마이크 준비 중…' : phase === 'stopping' ? '녹음 확인 중…' : '눌러서 말하기';
  const player = useRef<HTMLAudioElement>(null);
  const [replaying,setReplaying] = useState(false);
  const next = useRef(onNext);
  next.current = onNext;
  const advance = autoAdvance && !disabled && !replaying && phase==='idle' && take && (!show || take.check==='matched');
  useEffect(()=>{
    if (!advance) return;
    const timer=window.setTimeout(()=>void next.current(),show ? 1000 : 1500);
    return ()=>window.clearTimeout(timer);
  },[advance,show,take?.submission]);

  function start() {
    player.current?.pause();
    setReplaying(false);
    onStart();
  }
  if (take && phase==='idle') {
    const retry = show && take.check === 'different' && (take.speech?.tries ?? 0) < 3;
    const base='min-h-12 flex-1 rounded-2xl px-2 font-bold disabled:opacity-50 ';
    const primary='bg-primary text-white', secondary='bg-sky-100 text-deep-navy';
    return <div className="space-y-2 text-center">
      <SpeechFeedback take={take} show={show}/>
      {url && <audio ref={player} controls aria-label="내 녹음 듣기" className="mx-auto w-full" src={url}
        onPlay={()=>{setReplaying(true);onPlay();}} onPause={()=>setReplaying(false)} onEnded={()=>setReplaying(false)}/>}
      <div className="flex gap-2">
        <button type="button" disabled={disabled} onClick={start} className={base+(retry?primary:secondary)}>다시 말하기</button>
        <button type="button" disabled={disabled} onClick={()=>{player.current?.pause();void next.current();}} className={base+(retry?secondary:primary)}>다음 →</button>
      </div>
    </div>;
  }
  return <div className="flex flex-col items-center gap-1">
    <button type="button" aria-label={active?'녹음 끝내기':label} disabled={disabled || (!active && phase!=='idle')}
      onClick={active ? recording.stop : start}
      className={'grid size-[clamp(76px,14dvh,112px)] place-items-center rounded-full text-white shadow-sm disabled:opacity-50 ' + (active?'bg-red-600':'bg-primary')}>
      <span aria-hidden className="material-symbols-outlined text-[42px]!">mic</span>
    </button>
    <span role="status" className="font-bold">{label}</span>
    <div aria-hidden className="flex h-5 items-center gap-1">
      {active && Array.from({length:12},(_,i)=><span key={i} className="w-1 rounded bg-primary"
        style={{height:3+17*(levels[i-(12-levels.length)] ?? 0)}}/>)}
    </div>
  </div>;
}
