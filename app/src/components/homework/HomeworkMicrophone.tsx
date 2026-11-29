import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ActiveCapture, useHomeworkRecording } from './useHomeworkRecording';

const action = 'flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-sky-200 px-4 py-3 text-xl font-bold text-deep-navy disabled:opacity-50';
const panel = 'flex min-h-16 w-full items-center justify-center gap-1 rounded-2xl bg-sky-100 p-3 text-deep-navy';

function CaptureMeter({ capture, en }: { capture: ActiveCapture; en: boolean }) {
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  useEffect(() => {
    let source: MediaStreamAudioSourceNode | undefined;
    let analyser: AnalyserNode | undefined;
    let samples: Uint8Array<ArrayBuffer> | undefined;
    const context = capture.context;
    if (context && context.state !== 'closed') {
      try {
        source = context.createMediaStreamSource(capture.stream);
        analyser = context.createAnalyser();
        analyser.fftSize = 512;
        samples = new Uint8Array(analyser.fftSize);
        source.connect(analyser);
      } catch { /* Keep elapsed time and recording usable without an input meter. */ }
    }
    const interval = window.setInterval(() => {
      setSeconds(Math.floor((performance.now() - capture.startedAt) / 1000));
      if (!analyser || !samples || context?.state !== 'running') return;
      analyser.getByteTimeDomainData(samples);
      let squares = 0;
      for (const sample of samples) squares += ((sample - 128) / 128) ** 2;
      const rms = Math.sqrt(squares / samples.length);
      const level = Math.max(0, Math.min(1, (20 * Math.log10(Math.max(.00001, rms)) + 60) / 60));
      setLevels(last => [...last.slice(-15), level]);
    }, 80);
    return () => { window.clearInterval(interval); source?.disconnect(); analyser?.disconnect(); };
  }, [capture]);
  return <div className={panel + ' flex-col'}>
    <strong role="status" className="flex items-center gap-2 text-lg"><span aria-hidden className="size-3 rounded-full bg-red-600" />{en ? 'Recording' : '녹음 중'}</strong>
    <span className="text-3xl font-bold tabular-nums" role="timer">{String(Math.floor(seconds / 60)).padStart(2,'0')}:{String(seconds % 60).padStart(2,'0')}</span>
    {levels.length > 0 && <span className="flex h-8 items-end justify-center gap-1" aria-hidden>
      {Array.from({length:16}, (_, i) => <span key={i} className="w-1.5 rounded-sm bg-blue-600" style={{height:2 + 28 * (levels[i - (16 - levels.length)] ?? 0)}} />)}
    </span>}
  </div>;
}

export default function HomeworkMicrophone({recording, disabled, onStart, onStop}: {
  recording: Pick<ReturnType<typeof useHomeworkRecording>, 'phase' | 'take' | 'capture'>;
  disabled?: boolean; onStart: () => void; onStop: () => void;
}) {
  const en = Boolean(useTranslation().i18n.language?.startsWith('en'));
  if (recording.phase === 'recording' && recording.capture) return <>
    <CaptureMeter capture={recording.capture} en={en} />
    <button type="button" disabled={disabled} className={action} onClick={onStop}>
      <span aria-hidden className="material-symbols-outlined">stop</span>{en ? 'Stop recording' : '녹음 끝내기'}
    </button>
  </>;
  if (recording.phase !== 'idle') return <div className={panel + ' flex-row font-bold'} role="status">
    <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-sky-300 border-t-blue-700 motion-reduce:animate-none" />
    {recording.phase === 'stopping' ? (en ? 'Checking recording…' : '녹음 확인 중…') : (en ? 'Getting microphone ready…' : '마이크 준비 중…')}
  </div>;
  return <button type="button" disabled={disabled} className={action} onClick={onStart}>
    <span aria-hidden className="material-symbols-outlined">mic</span>
    {recording.take ? (en ? 'Record again' : '다시 녹음') : (en ? 'Record' : '녹음하기')}
  </button>;
}
