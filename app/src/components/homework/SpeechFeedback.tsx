import {useTranslation} from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import type {SavedRecording} from '../../lib/homework/recordingCache';
import type {useHomeworkRecording} from './useHomeworkRecording';

export function SpeechFeedback({take,show,failedCaptures=0}: {take:SavedRecording;show:boolean;failedCaptures?:number}) {
  if (!show || !take.speech || take.speech.state==='off' || take.speech.state==='error') return <p role="status">녹음 완료</p>;
  const retry = take.check !== 'matched' && take.speech.tries + failedCaptures < 3;
  const correct = take.check === 'matched';
  return <p role="status" className="flex items-center justify-center gap-2 text-xl font-bold">
    <span aria-hidden className={'size-4 rounded-full ' + (correct ? 'bg-emerald-500' : retry ? 'bg-orange-500' : 'bg-yellow-400')} />
    {correct ? 'Good!' : retry ? 'Try again' : 'Good effort!'}
  </p>;
}

export function SpeakingControls({recording, disabled, show, autoAdvance, onStart, onNext, onPlay, externalNext=false, failedCaptures=0}: {
  recording: ReturnType<typeof useHomeworkRecording>;
  externalNext?:boolean;
  failedCaptures?:number;
  disabled:boolean;
  show:boolean;
  autoAdvance:boolean;
  onStart:()=>void;
  onNext:()=>Promise<void>;
  onPlay:()=>void;
}) {
  const {phase,levels,take,url} = recording;
  const en=useTranslation().i18n.language?.startsWith('en');
  const [metadata,setMetadata]=useState<{url:string;seconds:number}>();
  function readDuration(audio:HTMLAudioElement) {
    if (Number.isFinite(audio.duration) && audio.duration>0) setMetadata({url,seconds:audio.duration});
  }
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
    const retry = show && (take.speech?.state==='result'||take.speech?.state==='silent') && take.check!=='matched' && (take.speech?.tries ?? 0) + failedCaptures < 3;
    const base='min-h-12 flex-1 rounded-2xl px-2 font-bold disabled:opacity-50 ';
    const primary='bg-primary text-white', secondary='bg-sky-100 text-deep-navy';
    return <div className="space-y-2 text-center">
      <SpeechFeedback take={take} show={show} failedCaptures={failedCaptures}/>
      {url && <audio key={url} preload="metadata" onLoadedMetadata={e=>readDuration(e.currentTarget)} onDurationChange={e=>readDuration(e.currentTarget)} ref={player} controls aria-label="내 녹음 듣기" className="mx-auto w-full" src={url}
        onPlay={()=>{setReplaying(true);onPlay();}} onPause={()=>setReplaying(false)} onEnded={()=>setReplaying(false)}/>}
      <span className="text-sm text-slate-600">{metadata?.url===url?(en?'Length ':'재생 시간 '):(en?'Recorded for ':'녹음 시간 ')}{(metadata?.url===url?metadata.seconds:take.duration).toFixed(1)}{en?'s':'초'}</span>
      <div className="flex gap-2">
        <button type="button" disabled={disabled} onClick={start} className={base+(retry?primary:secondary)}>다시 말하기</button>
        {!externalNext && <button type="button" disabled={disabled} onClick={()=>{player.current?.pause();void next.current();}} className={base+(retry?secondary:primary)}>다음 →</button>}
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
