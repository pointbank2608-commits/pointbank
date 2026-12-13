import { useCallback, useEffect, useRef, useState } from 'react';
import { recordingCache, type SavedRecording } from '../../lib/homework/recordingCache';
import { listenForSpeech, checkEvidence } from '../../lib/homework/localUtterance';
import type { SpeechEvidence } from '../../lib/homework/speechAssessment';
import { listenForSilence, voiceTiming, type VoiceMode } from './voiceTiming';
import type { RunnerApi } from './runnerTypes';

export type ActiveCapture = { stream: MediaStream; context: AudioContext | null; startedAt: number };

export function useHomeworkRecording(cache: string, expected: string, limit: number, onError: (message: string) => void, onRecorded?: () => void, accepted: string[] = [], mode?: VoiceMode) {
  const detector = useRef<ReturnType<typeof listenForSilence> | null>(null);
  const [levels,setLevels] = useState<number[]>([]);
  const [take, setTake] = useState<SavedRecording>();
  const [url, setUrl] = useState('');
  const [phase, setPhase] = useState<'idle' | 'permission' | 'recording' | 'stopping'>('idle');
  const [capture, setCapture] = useState<ActiveCapture | null>(null);
  const meterContext = useRef<AudioContext | null>(null);
  const current = useRef<SavedRecording | undefined>(undefined);
  const recorder = useRef<MediaRecorder | null>(null);
  const media = useRef<MediaStream | null>(null);
  const recognition = useRef<ReturnType<typeof listenForSpeech>>(null);
  const timer = useRef(0);
  const busy = useRef(false);
  const generation = useRef(0);
  const cacheQueue = useRef(Promise.resolve());
  const report = useRef(onError);
  report.current = onError;
  const closeMeter = useCallback(() => {
    detector.current?.disconnect();
    detector.current = null;
    const context = meterContext.current;
    meterContext.current = null;
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }, []);
  const releaseDevices = useCallback(() => {
    generation.current++;
    window.clearTimeout(timer.current);
    recognition.current?.abort();
    if (recorder.current?.state === 'recording') recorder.current.stop();
    media.current?.getTracks().forEach(track => track.stop());
    closeMeter();
  }, [closeMeter]);

  const persist = useCallback((value: SavedRecording | undefined) => {
    current.current = value;
    setTake(value);
    if (cache) cacheQueue.current = cacheQueue.current
      .then(() => recordingCache(cache, value ?? null)).then(() => {})
      .catch(() => report.current('기기에서 녹음을 복구할 수 없어요. 이 화면에서 제출해 주세요.'));
  }, [cache]);
  useEffect(() => {
    function leave() {
      releaseDevices();
      busy.current = false;
      setCapture(null);
      setPhase('idle');
    }
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, [releaseDevices]);
  useEffect(() => {
    const startGeneration = generation.current;
    if (cache) void recordingCache(cache).then(value => {
      if (generation.current === startGeneration && value?.blob.size) {
        current.current = value;
        setTake(value);
      }
    }).catch(() => report.current('이 기기의 이전 녹음을 불러오지 못했어요.'));
    return releaseDevices;
  }, [cache, releaseDevices]);
  useEffect(() => {
    if (!take?.blob) { setUrl(''); return; }
    const next = URL.createObjectURL(take.blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [take?.blob]);

  function stop() {
    if (recorder.current?.state !== 'recording') return;
    setPhase('stopping');
    recognition.current?.stop();
    recorder.current.stop();
  }

  async function start(onStarted?: () => void, permission: boolean | null | Promise<boolean> = null) {
    if (busy.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      report.current('마이크 녹음이 지원되지 않아요. Safari나 Chrome에서 다시 열어 주세요.');
      return;
    }
    busy.current = true;
    const attempt = ++generation.current;
    recognition.current?.abort();
    setPhase('permission');
    report.current('');
    // Unlock the meter during the original tap. Its source will be the recorder's stream.
    try {
      const Context = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!Context) throw new Error('Web Audio unavailable');
      meterContext.current = new Context();
      void meterContext.current.resume().catch(() => {});
    } catch { /* Recording can still work on browsers without Web Audio. */ }
    try {
      // Request the microphone during the user gesture. Recheck guardian permission
      // before starting recognition, even if another device recently changed it.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation.current !== attempt) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      media.current = stream;
      const allowSpeech = await permission;
      if (generation.current !== attempt) return;
      const mimeType = ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw Error('format');
      const instance = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 });
      recorder.current = instance;
      const chunks: Blob[] = [];
      let began = 0;
      const submission = crypto.randomUUID();
      const previous=current.current?.speech;
      const tries=(previous?.tries ?? 0)+1;
      const previousMisses=previous?.misses ?? 0;
      const ua=navigator.userAgent ?? '';
      let evidence:SpeechEvidence={state:expected && allowSpeech!==false?'error':'off',heard:'',confidence:null,tries,misses:previousMisses,
        device:/Android/.test(ua)?'android':/iPhone|iPad|iPod/.test(ua)?'ios':'other'};
      let captureFailed = false;
      instance.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      instance.onerror = () => {
        captureFailed = true;
        if (instance.state === 'recording') instance.stop();
        stream.getTracks().forEach(track => track.stop());
        if (attempt === generation.current) report.current('녹음이 중단됐어요. 마이크를 확인하고 다시 녹음해 주세요.');
      };
      instance.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (media.current === stream) media.current = null;
        if (recorder.current === instance) recorder.current = null;
        if (attempt !== generation.current) return;
        window.clearTimeout(timer.current);
        const silent = detector.current?.silent();
        closeMeter();
        setCapture(null);
        recognition.current?.stop();
        busy.current = false;
        setPhase('idle');
        if (captureFailed) return;
        if (silent && evidence.state !== 'result') {
          report.current('목소리가 들리지 않았어요. 마이크 가까이에서 다시 말해 주세요.');
          return;
        }
        const blob = new Blob(chunks, { type: mimeType });
        const duration = Math.min(limit, (performance.now() - began) / 1000);
        if (blob.size < 64 || blob.size > 8 * 1024 * 1024 || duration < 0.5) {
          report.current('녹음 파일이 너무 짧거나 커서 저장할 수 없어요. 다시 녹음해 주세요.');
          return;
        }
        persist({ blob, duration, submission, check:checkEvidence(expected,accepted,evidence), speech:evidence });
        onRecorded?.();
      };
      instance.start();
      began = performance.now();
      setLevels([]);
      if (mode && meterContext.current) {
        try {
          detector.current = listenForSilence(meterContext.current,stream,mode,
            level => setLevels(values => [...values.slice(-11),level]), stop);
        } catch { /* Manual stop and the hard time limit remain available. */ }
      }
      setCapture({stream, context: meterContext.current, startedAt: began});
      // Once a new take actually starts, an empty/disconnected capture must not
      // leave the previous answer silently eligible for submission.
      if (current.current) persist(undefined);
      recognition.current = allowSpeech && expected.trim() ? listenForSpeech(value => {
        if (attempt !== generation.current) return;
        evidence={...evidence,...value};
        const check=checkEvidence(expected,accepted,evidence);
        evidence.misses=previousMisses+Number(check==='different');
        if (current.current?.submission === submission) persist({ ...current.current, check, speech:evidence });
      }) : null;
      setPhase('recording');
      timer.current = window.setTimeout(stop, mode ? voiceTiming[mode].max : limit * 1000);
      onStarted?.();
    } catch (err) {
      if (attempt !== generation.current) return;
      releaseDevices();
      setCapture(null);
      busy.current = false;
      setPhase('idle');
      report.current((err as DOMException).name === 'NotAllowedError'
        ? '브라우저의 사이트 설정에서 마이크 권한을 허용한 뒤 다시 눌러 주세요.'
        : '마이크나 녹음 형식을 사용할 수 없어요. 기기를 확인하고 다시 시도해 주세요.');
    }
  }

  async function upload(api: RunnerApi, itemId: string, preview: boolean) {
    const attempt = generation.current;
    const takeId = current.current?.submission;
    if (!takeId || busy.current) throw Error('recording_required');
    await recognition.current?.finished;
    const recording = current.current;
    if (attempt !== generation.current || !recording || recording.submission !== takeId || busy.current) throw Error('take_changed');
    if (preview) return { ...recording, uploadedPath: null };
    if (recording.uploadedPath) return recording;
    if (!api.uploadRecording) throw Error('upload_unavailable');
    const uploadedPath = await api.uploadRecording(itemId, recording.blob, recording.duration);
    const saved = { ...recording, uploadedPath };
    if (current.current?.submission !== recording.submission) throw Error('take_changed');
    persist(saved);
    return saved;
  }

  function clear() {
    generation.current++;
    recognition.current?.abort();
    persist(undefined);
  }
  return { take, phase, capture, levels, url, start, stop, upload, clear };
}
