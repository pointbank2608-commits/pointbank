import { useCallback, useEffect, useRef, useState } from 'react';
import { loadYoutubeIframeApi, type YoutubePlayer } from './youtube';
import { watchCaptions, type WatchCaption } from './homework/watchCaptions';

/** 시청 기록을 서버에 알리는 간격(초) */
const TICK_SECONDS = 5;
type PlaybackPosition = { time: number; playing: boolean };

/**
 * 유튜브 영상 하나를 처음부터 끝까지 보는 훅(2026-10-13, 유치원 영상 보기 숙제).
 * - 내 컨트롤만 쓰려고 유튜브 컨트롤은 끄고(controls 0), 영상이 끝났을 때(ENDED) onEnded 를 한 번 부른다.
 * - youtube-nocookie 주소로 불러 추적 쿠키를 줄인다. 광고는 유튜브가 영상·채널마다 정하므로 앱이 없앨 수 없다.
 * - 못 불러오면 failed.
 * - 실제로 본 구간(2026-10-30): 재생 중이고 시간이 자연스럽게 흘러간 초만 센다(건너뛰기·되감기는 세지 않는다).
 *   onTick(본 초, 영상 길이)를 재생 중 5초마다 부르고, replay() 로 같은 영상을 한 번 더 볼 때 새로 센다.
 */
export function useYoutubeWatch(
  videoId: string | null | undefined,
  onEnded: () => void,
  onTick?: (watchedSec: number, durationSec: number) => void,
  segment?: {start:number;end:number},
) {
  const from=segment?.start??0;
  const until=segment?.end;
  const length=useCallback((seconds:number)=>until===undefined?seconds:Math.round(until-from),[from,until]);
  const [elementId] = useState(() => `hw-watch-${crypto.randomUUID()}`);
  const playerRef = useRef<YoutubePlayer | null>(null);
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;
  const tickRef = useRef(onTick);
  tickRef.current = onTick;
  const firedRef = useRef(false);
  const secondsRef = useRef(new Set<number>());
  const lastRef = useRef<{ t: number; at: number } | null>(null);
  const sinceTickRef = useRef(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const captions = useRef<ReturnType<typeof watchCaptions> | null>(null);
  const [caption, setCaption] = useState<WatchCaption>('off');
  const [missingCaption, setMissingCaption] = useState<WatchCaption | null>(null);
  const resume = useRef<PlaybackPosition | null>(null);
  const changeLanguage = useCallback((language: WatchCaption, position?: PlaybackPosition | null) => {
    const player = playerRef.current;
    resume.current = position ?? (player ? { time: player.getCurrentTime(), playing: player.getPlayerState?.() === window.YT?.PlayerState.PLAYING } : null);
    setCaption(language);
  }, []);
  function chooseCaption(language: WatchCaption) {
    setMissingCaption(null);
    if (language !== caption) changeLanguage(language);
  }

  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    const bookmark = resume.current;
    lastRef.current = null;
    const timeout = window.setTimeout(() => !cancelled && setFailed((f) => f || !playerRef.current), 12000);
    loadYoutubeIframeApi()
      .then(() => {
        if (cancelled || !window.YT) return;
        const container = document.getElementById(elementId);
        if (!container) return;
        const mount = document.createElement('div');
        mount.id = `${elementId}-iframe`;
        container.replaceChildren(mount);
        playerRef.current = new window.YT.Player(mount.id, {
          videoId,
          width: '100%', height: '100%',
          host: 'https://www.youtube-nocookie.com',
          playerVars: { rel: 0, modestbranding: 1, playsinline: 1, controls: 0, disablekb: 1, iv_load_policy: 3, fs: 0,
            start: Math.floor(bookmark?.time ?? from), cc_lang_pref: caption === 'off' ? 'en' : caption,
            ...(caption === 'off' ? {} : {cc_load_policy: 1}) },
          events: {
            onReady: ({target}: {target: YoutubePlayer}) => {
              if (cancelled) return;
              resume.current = null;
              if (bookmark?.time || from) target.seekTo(bookmark?.time??from, true);
              if (bookmark?.playing) target.playVideo();
              else if (bookmark) target.pauseVideo();
              let startingPosition = bookmark;
              captions.current = watchCaptions(target, language => {
                setMissingCaption(language);
                changeLanguage('off', startingPosition);
              });
              captions.current.choose(caption);
              startingPosition = null;
              setReady(true);
            },
            onApiChange: () => { if (!cancelled) captions.current?.moduleChanged(); },
            onError: () => { if (!cancelled) setFailed(true); },
            onStateChange: (e: { data: number }) => {
              const YT = window.YT;
              if (!YT || cancelled) return;
              if (e.data === YT.PlayerState.PLAYING) {
                captions.current?.sync(true);
                const duration = playerRef.current?.getDuration?.() ?? 0;
                // Start the server's elapsed-time clock before the first five-second report.
                if (duration > 0) tickRef.current?.(secondsRef.current.size, length(duration));
              }
              setPlaying(e.data === YT.PlayerState.PLAYING);
              if (e.data !== YT.PlayerState.PLAYING) lastRef.current = null;
              if (e.data === YT.PlayerState.ENDED && !firedRef.current) {
                firedRef.current = true;
                setProgress(1);
                endedRef.current();
              }
            },
          },
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      playerRef.current?.destroy();
      playerRef.current = null;
      captions.current = null;
      setReady(false);
      setPlaying(false);
    };
  }, [videoId, elementId, caption, changeLanguage, from, length]);

  // 진행 막대(0~1)와 본 초 세기 — 0.5초마다 읽는다
  useEffect(() => {
    if (!ready) return;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      captions.current?.sync();
      const d = length(p?.getDuration?.() ?? 0);
      if (!p || d <= 0) return;
      const now = p.getCurrentTime();
      if(until!==undefined && now>=until && !firedRef.current && p.getPlayerState?.()===window.YT?.PlayerState.PLAYING) {
        firedRef.current=true;
        p.pauseVideo();
        setProgress(1);
        endedRef.current();
        return;
      }
      setProgress(Math.min(1, Math.max(0,now-from) / d));
      if (p.getPlayerState?.() !== window.YT?.PlayerState.PLAYING) return;
      const at = performance.now();
      const last = lastRef.current;
      // 지난 확인 이후 영상이 앞으로, 흐른 시간보다 크게 건너뛰지 않고 갔을 때만 "자연스럽게 본 것"으로 센다
      // (버퍼링으로 덜 간 것은 괜찮고, 앞으로 건너뛰거나 뒤로 감은 구간은 세지 않는다)
      const dt = last ? (at - last.at) / 1000 : 0;
      const dp = last ? now - last.t : 0;
      if (last && now>=from && dp >= 0 && dp <= dt + 1.5) {
        secondsRef.current.add(Math.floor(now));
        sinceTickRef.current += dt;
        if (sinceTickRef.current >= TICK_SECONDS) {
          sinceTickRef.current = 0;
          tickRef.current?.(secondsRef.current.size, d);
        }
      }
      lastRef.current = { t: now, at };
    }, 500);
    return () => window.clearInterval(id);
  }, [ready,from,until,length]);

  const play = useCallback(() => playerRef.current?.playVideo(), []);
  const pause = useCallback(() => playerRef.current?.pauseVideo(), []);
  /** 지금까지 본 초와 영상 길이(끝났을 때 마지막으로 알릴 때 쓴다) */
  const snapshot = useCallback(() => ({ watchedSec: secondsRef.current.size, durationSec: Math.round(length(playerRef.current?.getDuration?.() ?? 0)) }), [length]);
  /** 같은 영상을 처음부터 한 번 더 — 본 초 세기를 새로 시작한다 */
  const replay = useCallback(() => {
    firedRef.current = false;
    secondsRef.current = new Set();
    lastRef.current = null;
    sinceTickRef.current = 0;
    setProgress(0);
    playerRef.current?.seekTo(from, true);
    playerRef.current?.playVideo();
  }, [from]);
  return { elementId, ready, failed, playing, progress, play, pause, snapshot, replay, caption, chooseCaption, missingCaption };
}
