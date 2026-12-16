import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { recordingCache, type SavedRecording } from '../../lib/homework/recordingCache';
import { listenForSpeech, checkEvidence } from '../../lib/homework/localUtterance';
import type { SpeechEvidence, SpeechReason } from '../../lib/homework/speechAssessment';
import { createMicrophoneSession, MicrophoneSession, usable } from './homeworkMicrophoneSession';
import { recordedVoice, listenForSilence, voiceTiming, type VoiceMode } from './voiceTiming';
import type { RunnerApi } from './runnerTypes';

// Awaiting the browser's prompt is separate from starting MediaRecorder.
const microphoneRequestTimeoutMs = 15_000;

export type SpeechPermission = boolean | null | (()=>Promise<true | SpeechReason>);
export type ActiveCapture = { stream: MediaStream; context: AudioContext | null; startedAt: number };

// Some Safari recordings play in <audio> even when decodeAudioData
// cannot decode the fragmented MP4 container.
function playable(blob: Blob) {
  return new Promise<boolean>(resolve => {
    const audio = new Audio();
    const url = URL.createObjectURL(blob);
    const timer = window.setTimeout(() => finish(false), 5000);
    function finish(ok: boolean) {
      window.clearTimeout(timer);
      audio.onloadeddata = audio.onerror = audio.onloadedmetadata = null;
      audio.removeAttribute('src');
      URL.revokeObjectURL(url);
      resolve(ok);
    }
    audio.onloadeddata = () => finish(true);
    audio.onloadedmetadata = () => { if (audio.duration > 0) finish(true); };
    audio.onerror = () => finish(false);
    audio.preload = 'auto';
    audio.src = url;
  });
}

export function useHomeworkRecording(cache: string, expected: string, limit: number, onError: (message: string) => void, onRecorded?: () => void, accepted: string[] = [], mode?: VoiceMode, onCaptureFailure?:()=>void) {
  const shared = useContext(MicrophoneSession);
  const [own] = useState(createMicrophoneSession);
  const session = shared ?? own;
  const detector = useRef<ReturnType<typeof listenForSilence> | null>(null);
  const [levels,setLevels] = useState<number[]>([]);
  const [take, setTake] = useState<SavedRecording>();
  const [url, setUrl] = useState('');
  const [phase, setPhase] = useState<'idle' | 'permission' | 'recording' | 'stopping'>('idle');
  const [capture, setCapture] = useState<ActiveCapture | null>(null);
  const stopping = useRef(false);
  const earliestStop = useRef(0);
  const unwatch = useRef<() => void>(() => {});
  const uploading = useRef<Promise<SavedRecording | (Omit<SavedRecording,'uploadedPath'> & {uploadedPath:null})> | null>(null);
  const current = useRef<SavedRecording | undefined>(undefined);
  const recorder = useRef<MediaRecorder | null>(null);
  const media = useRef<MediaStream | null>(null);
  const recognition = useRef<ReturnType<typeof listenForSpeech>>(null);
  const timer = useRef(0);
  const busy = useRef(false);
  const generation = useRef(0);
  // Record only bounded diagnostic codes. A failed capture is never an answer.
  const issues=useRef(new Set<'permission'|'file'|'silent'>());
  function withIssues(value:SpeechEvidence):SpeechEvidence {
    const captureIssues=[...new Set([...(value.captureIssues??[]),...issues.current])];
    return captureIssues.length?{...value,captureIssues}:value;
  }
  const cacheQueue = useRef(Promise.resolve());
  const report = useRef(onError);
  report.current = onError;
  const releaseDevices = useCallback(() => {
    generation.current++;
    window.clearTimeout(timer.current);
    unwatch.current();
    recognition.current?.abort();
    recognition.current = null;
    detector.current?.disconnect();
    detector.current = null;
    const active = recorder.current;
    recorder.current = null;
    if (active) {
      active.ondataavailable = active.onstop = active.onerror = active.onstart = null;
      if (active.state === 'recording') {
        try { active.stop(); } catch { /* The device may have already disconnected. */ }
      }
    }
    if (media.current || busy.current || !shared || document.hidden) session.close();
    media.current = null;
    busy.current = false;
  }, [session, shared]);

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
    const hidden = () => { if (document.hidden) leave(); };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hidden);
    };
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
    if (stopping.current || recorder.current?.state !== 'recording') return;
    window.clearTimeout(timer.current);
    // The server requires half a second of container time, not half a
    // second of speech. Keep the short utterance if Stop is tapped early.
    const remaining = earliestStop.current - performance.now();
    if (remaining > 0) {
      timer.current = window.setTimeout(stop, Math.ceil(remaining));
      return;
    }
    stopping.current = true;
    setPhase('stopping');
    recognition.current?.stop();
    recorder.current.stop();
    if (media.current) media.current.getTracks().forEach(t => { t.enabled = false; });
    const attempt = generation.current;
    timer.current = window.setTimeout(() => {
      if (generation.current !== attempt || !recorder.current) return;
      releaseDevices();
      setCapture(null);
      setPhase('idle');
      issues.current.add('file');
      onCaptureFailure?.();
      report.current('녹음이 잘되지 않았어요. 다시 말해 볼까요?');
    }, 5000);
  }

  async function start(onStarted?: () => void, permission: SpeechPermission = null) {
    if (busy.current || uploading.current || document.hidden) return;
    stopping.current = false;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      issues.current.add('file');
      onCaptureFailure?.();
      report.current('마이크 녹음이 지원되지 않아요. Safari나 Chrome에서 다시 열어 주세요.');
      return;
    }
    busy.current = true;
    const attempt = ++generation.current;
    recognition.current?.abort();
    setPhase('permission');
    report.current('');
    let context: AudioContext | null = null;
    try { context = session.meter(); } catch { /* Check the completed file below. */ }
    try {
      // getUserMedia may never settle. Closing the session invalidates this
      // request so a late grant only stops its tracks, even during a retry.
      timer.current = window.setTimeout(() => {
        if (generation.current !== attempt) return;
        releaseDevices();
        setPhase('idle');
        onCaptureFailure?.();
        // A missing reply is not a denial in the teacher's results.
        report.current('마이크 응답이 없어요. 마이크 사용을 허용한 뒤 다시 눌러 주세요. 계속되면 Safari나 Chrome에서 열어 주세요.');
      }, microphoneRequestTimeoutMs);
      const stream = await session.acquire();
      if (generation.current !== attempt) return;
      window.clearTimeout(timer.current);
      media.current = stream;
      if (!usable(stream)) throw Error('microphone');
      const mimeType = ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw Error('format');
      stream.getAudioTracks().forEach(t => { t.enabled = true; });
      if (!stream.getAudioTracks().some(t => t.enabled && !t.muted && t.readyState === 'live')) throw Error('microphone');
      const instance = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 });
      recorder.current = instance;
      const chunks: Blob[] = [];
      let began = 0;
      const submission = crypto.randomUUID();
      const previous=current.current?.speech;
      const tries=(previous?.tries ?? 0)+1;
      const previousMisses=previous?.misses ?? 0;
      const ua=navigator.userAgent ?? '';
      let evidence:SpeechEvidence={reason:expected?'setting':undefined,state:'off',heard:'',confidence:null,tries,misses:previousMisses,
        device:/Android/.test(ua)?'android':/iPhone|iPad|iPod/.test(ua)?'ios':'other'};
      const interrupted = () => {
        if (generation.current !== attempt || recorder.current !== instance) return;
        releaseDevices();
        setCapture(null);
        setPhase('idle');
        issues.current.add('file');
        onCaptureFailure?.();
        report.current('녹음이 중단됐어요. 마이크를 확인하고 다시 녹음해 주세요.');
      };
      const tracks = stream.getAudioTracks();
      for (const track of tracks) track.addEventListener('ended', interrupted);
      unwatch.current = () => {
        for (const track of tracks) track.removeEventListener('ended', interrupted);
      };
      instance.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      instance.onerror = interrupted;
      instance.onstop = async () => {
        if (attempt !== generation.current || recorder.current !== instance) return;
        if (!stopping.current || !stream.active || tracks.some(t => t.readyState === 'ended')) return interrupted();
        const duration = Math.min(limit, (performance.now() - began) / 1000);
        const blob = new Blob(chunks, { type: instance.mimeType || chunks[0]?.type || mimeType });
        window.clearTimeout(timer.current);
        unwatch.current();
        const live = detector.current?.result() ?? 'unknown';
        detector.current?.disconnect();
        detector.current = null;
        session.release(stream);
        media.current = null;
        recorder.current = null;
        setCapture(null);
        const engine = recognition.current;
        if (engine) {
          setPhase('stopping');
          engine.stop();
          await engine.finished;
          if (attempt !== generation.current) return;
        }
        const fail = (silent = false, message = '녹음 파일을 확인할 수 없어요. 다시 말해 볼까요?') => {
          busy.current = false;
          setPhase('idle');
          issues.current.add(silent ? 'silent' : 'file');
          onCaptureFailure?.();
          report.current(silent ? '목소리가 들리지 않았어요. 마이크 가까이에서 다시 말해 주세요.'
            : message);
        };
        if (blob.size < 64 || blob.size > 8 * 1024 * 1024 || duration < .5) return fail();
        let sound: ReturnType<typeof recordedVoice> | undefined;
        if (mode) {
          try {
            const decoder = context?.decodeAudioData ? context : new OfflineAudioContext(1, 1, 44100);
            const decoded = await decoder.decodeAudioData(await blob.arrayBuffer());
            sound = recordedVoice(decoded, mode);
          } catch {
            const ok = await playable(blob);
            if (attempt !== generation.current) return;
            if (!ok) return fail();
          }
          if (attempt !== generation.current) return;
          if (sound === 'empty') return fail(live === 'quiet', '마이크 입력이 끊겼어요. 다시 말해 볼까요?');
          if (!sound && live === 'unknown' && evidence.state !== 'result') {
            return fail(false, context ? '소리 크기를 확인할 수 없어요. 다시 말해 볼까요?' : '소리 분석을 시작할 수 없어요. 다시 말해 볼까요?');
          }
          if (live !== 'voice' && sound !== 'voice' && evidence.state !== 'result') {
            return fail(live === 'quiet' || sound === 'quiet');
          }
        }
        const replacement = { blob, duration, submission, check:checkEvidence(expected,accepted,evidence), speech:withIssues({...evidence,captureIssues:previous?.captureIssues}) };
        if (cache && current.current) {
          // A failed IndexedDB replacement must leave the prior take available.
          const write = cacheQueue.current.then(() => recordingCache(cache, replacement));
          cacheQueue.current = write.then(() => {}, () => {});
          try { await write; } catch {
            if (attempt === generation.current) {
              busy.current = false;
              setPhase('idle');
              report.current('새 녹음을 저장하지 못했어요. 이전 녹음은 그대로 있어요.');
            }
            return;
          }
          if (attempt !== generation.current) return;
          current.current = replacement;
          setTake(replacement);
        } else persist(replacement);
        busy.current = false;
        setPhase('idle');
        onRecorded?.();
      };
      instance.onstart = () => {
        if (generation.current !== attempt || stopping.current) return;
        window.clearTimeout(timer.current);
        setLevels([]);
        if (mode && context) {
          try {
            detector.current = listenForSilence(context, stream, mode,
              level => setLevels(values => [...values.slice(-11),level]), stop);
          } catch { /* File analysis and the hard time limit remain available. */ }
        }
        setCapture({stream, context, startedAt: began});
        setPhase('recording');
        timer.current = window.setTimeout(stop, mode ? voiceTiming[mode].max : limit * 1000);
        onStarted?.();
      };
      began = performance.now();
      earliestStop.current = began + (mode ? 510 : 0);
      timer.current = window.setTimeout(interrupted, 5000);
      instance.start();
      // Local recording is also available in recording-only mode. Don't lose
      // the beginning while waiting for the separate recognition authorization.
      const decision = typeof permission === 'function' ? await permission().catch(() => 'setting' as const) : permission;
      if (generation.current !== attempt || recorder.current !== instance || stopping.current) return;
      const allowSpeech = decision === true;
      const reason = typeof decision === 'string' ? decision : decision === null ? 'unsupported' : decision ? 'service' : 'recording_only';
      evidence.reason = expected ? reason : undefined;
      evidence.state = expected && (allowSpeech || reason === 'unsupported') ? 'error' : 'off';
      recognition.current = allowSpeech && expected.trim() ? listenForSpeech(value => {
        if (attempt !== generation.current) return;
        evidence={...evidence,...value,reason:value.reason};
        const check=checkEvidence(expected,accepted,evidence);
        evidence.misses=previousMisses+Number(check==='different');
        if (value.state==='result' && check==='unrecognized') evidence.reason='uncertain';
      }) : null;

    } catch (err) {
      if (attempt !== generation.current) return;
      releaseDevices();
      setCapture(null);
      busy.current = false;
      setPhase('idle');
      issues.current.add((err as DOMException).name==='NotAllowedError'?'permission':'file');
      onCaptureFailure?.();
      report.current((err as DOMException).name === 'NotAllowedError'
        ? '브라우저의 사이트 설정에서 마이크 권한을 허용한 뒤 다시 눌러 주세요.'
        : (err as DOMException).name === 'NotFoundError' || (err as Error).message === 'microphone'
        ? '마이크 연결을 확인하고 다시 눌러 주세요.'
        : (err as Error).message === 'format' ? '이 브라우저에서 녹음 형식을 지원하지 않아요.'
        : '녹음을 시작할 수 없어요. 다시 말해 볼까요?');
    }
  }

  function upload(api: RunnerApi, itemId: string, preview: boolean) {
    uploading.current ??= uploadOnce(api, itemId, preview).finally(() => { uploading.current = null; });
    return uploading.current;
  }

  async function uploadOnce(api: RunnerApi, itemId: string, preview: boolean) {
    const attempt = generation.current;
    const takeId = current.current?.submission;
    if (!takeId || busy.current) throw Error('recording_required');
    await recognition.current?.finished;
    const currentTake = current.current;
    if (attempt !== generation.current || !currentTake || currentTake.submission !== takeId || busy.current) throw Error('take_changed');
    const recording=currentTake.speech ? {...currentTake,speech:withIssues(currentTake.speech)} : currentTake;
    if (preview) return { ...recording, uploadedPath: null };
    if (recording.uploadedPath) return recording;
    if (!api.uploadRecording) throw Error('upload_unavailable');
    const uploadedPath = await api.uploadRecording(itemId, recording.blob, recording.duration);
    const saved = { ...recording, uploadedPath };
    if (generation.current !== attempt || current.current?.submission !== recording.submission) throw Error('take_changed');
    persist(saved);
    return saved;
  }

  function clear() {
    generation.current++;
    recognition.current?.abort();
    issues.current.clear();
    persist(undefined);
  }
  return { take, phase, capture, levels, url, start, stop, upload, clear };
}
