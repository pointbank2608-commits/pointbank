// Times are milliseconds. Capture begins immediately, before sound classification.
export const voiceTiming = {
  word: { wait:5000, quiet:1000, max:8000 },
  sentence: { wait:7000, quiet:2000, max:20000 },
};
export type VoiceMode = keyof typeof voiceTiming;

export function voiceDetector(mode: VoiceMode) {
  const {wait,quiet,max} = voiceTiming[mode];
  let floor = 0.004;
  let lastVoice = -1;
  let activeFrames = 0;
  return (rms: number, elapsed: number) => {
    const threshold = Math.max(0.009, Math.min(0.065, floor * 2.6));
    if (rms >= threshold) {
      activeFrames++;
      if (activeFrames >= 2) lastVoice = elapsed;
    } else {
      activeFrames = 0;
      // Adapt only on quieter frames so speech cannot raise its own threshold.
      floor += 0.12 * (rms - floor);
    }
    if (lastVoice < 0) return elapsed >= wait && !activeFrames ? 'silent' : 'waiting';
    return elapsed >= max || (!activeFrames && elapsed - lastVoice >= quiet) ? 'done' : 'speaking';
  };
}

export function listenForSilence(context: AudioContext, stream: MediaStream, mode: VoiceMode,
  onLevel: (level:number)=>void, onStop: (silent:boolean)=>void) {
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  const detector = voiceDetector(mode);
  const began = performance.now();
  let voiced = false;
  let frames = 0;
  const interval = window.setInterval(() => {
    if (context.state !== 'running') return;
    analyser.getFloatTimeDomainData(samples);
    let power = 0;
    for (const sample of samples) power += sample * sample;
    const rms = Math.sqrt(power / samples.length);
    if (++frames % 2 === 0) onLevel(Math.min(1, rms * 8));
    const status = detector(rms, performance.now() - began);
    if (status === 'speaking') voiced = true;
    if (status === 'silent' || status === 'done') onStop(status === 'silent');
  }, 40);
  return {
    // When a device cannot sample input, the time limit and manual stop still work.
    silent: () => !voiced && frames >= 10,
    disconnect() {
      window.clearInterval(interval);
      source.disconnect();
      analyser.disconnect();
    },
  };
}
