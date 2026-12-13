import { createContext } from 'react';

// Owned by one mounted runner (never by the signed-in user or a global pool).
export function createMicrophoneSession() {
  let stream: MediaStream | undefined;
  let pending: Promise<MediaStream> | undefined;
  let idle = 0;
  let epoch = 0;
  let leased = false;
  let context: AudioContext | undefined;

  function close() {
    epoch++;
    window.clearTimeout(idle);
    pending = undefined;
    leased = false;
    const previous = stream;
    stream = undefined;
    previous?.getTracks().forEach(t => t.stop());
    if (context && context.state !== 'closed') void context.close().catch(() => {});
    context = undefined;
  }

  function release(used: MediaStream) {
    if (used !== stream) return;
    leased = false;
    used.getTracks().forEach(t => { t.enabled = false; });
    window.clearTimeout(idle);
    idle = window.setTimeout(close, 45000);
  }

  function meter() {
    const Context = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Context) return null;
    if (!context || context.state === 'closed') context = new Context();
    if (context.state !== 'running') void context.resume().catch(() => {});
    return context;
  }

  async function acquire() {
    if (leased || document.hidden) throw Error('busy');
    window.clearTimeout(idle);
    if (stream && !usable(stream)) {
      stream.getTracks().forEach(t => t.stop());
      stream = undefined;
    }
    const request = epoch;
    if (!stream) {
      pending ??= navigator.mediaDevices.getUserMedia({audio:true});
      const result = await pending;
      if (request !== epoch || document.hidden) {
        result.getTracks().forEach(t => t.stop());
        throw Error('cancelled');
      }
      if (leased) throw Error('busy');
      pending = undefined;
      stream = result;
      // Only enable a track when starting a local recording.
      stream.getTracks().forEach(t => { t.enabled = false; });
    }
    if (!usable(stream)) throw Error('microphone');
    if (context && context.state !== 'running') void context.resume().catch(() => {});
    leased = true;
    return stream;
  }
  return {acquire, release, close, meter};
}

export function usable(stream: MediaStream) {
  return stream.active && stream.getAudioTracks().some(t => t.readyState === 'live' && !t.muted);
}

export const MicrophoneSession = createContext<ReturnType<typeof createMicrophoneSession> | null>(null);
