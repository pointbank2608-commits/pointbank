export const voiceTiming = {
  word: { wait:5000, quiet:1000, max:8000 },
  sentence: { wait:7000, quiet:2000, max:20000 },
};
export type VoiceMode = keyof typeof voiceTiming;

// A quiet vowel can last only a few frames. Require sustained energy and
// some variation, rather than accepting one loud tap or a steady noise floor.
export function voiceDetector(mode: VoiceMode) {
  const {wait, quiet, max} = voiceTiming[mode];
  let floor = .0015;
  let lastVoice = -1;
  let first = -1;
  let last = -1;
  let low = Infinity, high = 0;
  return (rms: number, elapsed: number) => {
    const threshold = Math.max(mode === 'word' ? .0022 : .0026, floor * 1.85);
    if (rms >= threshold) {
      if (first < 0 || elapsed - last > 60) {
        first = elapsed;
        low = high = rms;
      }
      last = elapsed;
      low = Math.min(low, rms);
      high = Math.max(high, rms);
      const sustained = elapsed - first >= (mode === 'word' ? 40 : 60);
      if (sustained && high > low * 1.18) lastVoice = elapsed;
      // Track stationary background noise, including a loud room at start.
      if (elapsed - first >= 180 && high <= low * 1.18) floor = low;
    } else {
      first = -1;
      floor += .12 * (rms - floor);
    }
    if (lastVoice < 0) return elapsed >= wait && (first < 0 || elapsed-first >= 180) ? 'silent' : 'waiting';
    return elapsed >= max || (first < 0 && elapsed - lastVoice >= quiet) ? 'done' : 'speaking';
  };
}

function energy(samples: Float32Array) {
  let power = 0;
  for (const sample of samples) power += sample * sample;
  return Math.sqrt(power / samples.length);
}

export function listenForSilence(context: AudioContext, stream: MediaStream, mode: VoiceMode,
  onLevel: (level:number)=>void, onStop: ()=>void) {
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const detector = voiceDetector(mode);
  const began = performance.now();
  let voiced = false;
  let frames = 0;
  let failed = false;
  const interval = window.setInterval(() => {
    if (context.state !== 'running') return;
    try { analyser.getFloatTimeDomainData(samples); }
    catch { failed = true; window.clearInterval(interval); return; }
    const rms = energy(samples);
    if (++frames % 4 === 0) onLevel(Math.min(1, rms * 8));
    const status = detector(rms, performance.now() - began);
    if (status === 'speaking' || status === 'done') voiced = true;
    if (status === 'silent' || status === 'done') onStop();
  }, 20);
  return {
    result: () => voiced ? 'voice' as const : failed || frames < 10 || context.state !== 'running' ? 'unknown' as const : 'quiet' as const,
    disconnect() {
      window.clearInterval(interval);
      source.disconnect();
      analyser.disconnect();
    },
  };
}

// Retry analysis on the actual encoded take. Timer samples may miss a short
// word on a busy phone or when the live Web Audio graph was suspended.
export function recordedVoice(buffer: AudioBuffer, mode: VoiceMode) {
  const data = buffer.getChannelData(0);
  const frame = Math.max(1, Math.round(buffer.sampleRate / 100));
  const detect = voiceDetector(mode);
  let nonzero = false;
  for (let i=0; i+frame<=data.length; i+=frame) {
    const rms = energy(data.subarray(i,i+frame));
    if (rms > .00001) nonzero = true;
    const state = detect(rms, i*1000/buffer.sampleRate);
    if (state === 'speaking' || state === 'done') return 'voice';
  }
  return nonzero ? 'quiet' : 'empty';
}
