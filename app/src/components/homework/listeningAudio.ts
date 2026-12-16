import {lookupWordPos} from '../../lib/homework/wordPartOfSpeech';
import { speakVerified } from '../../lib/speech';
import type { HomeworkBlock } from '../../lib/homework/blocks';

// Called inside the existing Start/Continue gesture. Only warm up synthesis;
// no silent playback, microphone request or simulated completion.
export function prepareListening() {
  try {
    const synth = window.speechSynthesis;
    synth?.getVoices?.();
    if (synth?.paused) synth.resume();
  } catch { /* The actual playback attempt will report failure. */ }
}

// Keep the actual players for the current and next clip, including repeats.
let imageUrl: string | undefined;
const players = new Map<string, HTMLAudioElement>();
function player(url: string) {
  let audio = players.get(url);
  if (!audio || audio.error) {
    audio = new Audio();
    audio.preload = 'auto';
    audio.src = url;
    players.set(url, audio);
  }
  return audio;
}

export function prepareCards(current?: HomeworkBlock, next?: HomeworkBlock) {
  const cards = [current, next].filter(b => b?.method && ['material:learn','material:sceneWords','material:listen','material:repeat'].includes(b.method));
  for (const [url, audio] of players) {
    if (cards.some(b => b?.audioUrl === url)) continue;
    players.delete(url);
    audio.pause();
    audio.removeAttribute('src');
  }
  const image = current && cards.includes(current) ? current.imageUrl : undefined;
  if (image && image !== imageUrl && typeof Image !== 'undefined') new Image().src = image;
  imageUrl = image;
  if (!cards.length) return;
  prepareListening();
  for (const card of cards) {
    if (card && !card.partOfSpeech && (card.method==='material:learn'||card.method==='material:sceneWords'))
      void lookupWordPos(card.text,card.translation);
    if (card?.audioUrl && typeof Audio !== 'undefined') player(card.audioUrl);
  }
}

export async function playLessonAudio(text: string, url: string | undefined, signal: AbortSignal, onStarted = () => {}) {
  if (signal.aborted) return false;
  if (!url) {
    const synth = window.speechSynthesis;
    const cold = synth?.getVoices?.().length === 0;
    let started = false;
    if (await speakVerified(text, signal, () => { started = true; onStarted(); })) return !signal.aborted;
    if (signal.aborted || started || !cold || !synth?.addEventListener) return false;
    if (!synth.getVoices().length) await new Promise<void>(resolve => {
      const ready = () => {
        window.clearTimeout(timer);
        synth.removeEventListener('voiceschanged', ready);
        signal.removeEventListener('abort', ready);
        resolve();
      };
      const timer = window.setTimeout(ready, 700);
      synth.addEventListener('voiceschanged', ready);
      signal.addEventListener('abort', ready);
    });
    return !signal.aborted && !!synth.getVoices().length && speakVerified(text, signal, onStarted);
  }
  const key = url;
  const audio = player(key);
  return new Promise<boolean>(resolve => {
    let settled = false;
    let timer: number;
    const fail = () => finish(false);
    function watchdog() {
      // Progress and time updates renew the stall limit during slow loading.
      window.clearTimeout(timer);
      timer = window.setTimeout(fail, 30000);
    }
    function finish(success: boolean) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal.removeEventListener('abort', fail);
      audio.onplaying = audio.onended = audio.onabort = audio.onerror = audio.onpause = audio.onprogress = audio.ontimeupdate = null;
      if (!success) {
        audio.pause();
        if (players.get(key) === audio) players.delete(key);
        audio.removeAttribute('src');
      }
      resolve(success && !signal.aborted);
    }
    signal.addEventListener('abort', fail, {once:true});
    audio.onplaying = () => { watchdog(); onStarted(); };
    audio.onprogress = audio.ontimeupdate = watchdog;
    audio.onended = () => finish(true);
    audio.onerror = fail;
    audio.onabort = fail;
    audio.onpause = () => { if (!audio.ended && audio.paused) fail(); };
    watchdog();
    try { void audio.play().catch(fail); } catch { fail(); }
  });
}
