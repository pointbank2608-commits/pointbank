import type { YoutubePlayer } from '../youtube';

export type WatchCaption = 'off' | 'en' | 'ko';
const baseLanguage = (code?: string) => code?.toLowerCase().split('-')[0];

/** The iframe can restore the viewer's own caption track after playback begins. */
export function watchCaptions(player: YoutubePlayer, unavailable: (language: WatchCaption) => void) {
  let choice: WatchCaption = 'off';
  let requestedTrack: string | undefined;
  let requestedAt = 0;
  let clearedModule = false;

  function disable() {
    player.setOption?.('captions', 'track', {});
    player.unloadModule?.('captions');
  }

  function sync(forceOff = false, selectTrack = false) {
    const active = player.getOption?.('captions', 'track');
    const activeLanguage = baseLanguage(active?.translationLanguage?.languageCode || active?.languageCode);
    if (choice === 'off') {
      const loaded = player.getOptions?.()?.includes('captions') === true;
      if (forceOff || activeLanguage || (loaded && !clearedModule)) {
        clearedModule = loaded;
        disable();
      } else if (!loaded) clearedModule = false;
      return;
    }
    // YouTube can remember the last language even while captions are hidden.
    if (activeLanguage === choice && !selectTrack) {
      requestedTrack = undefined;
      requestedAt = 0;
      return;
    }
    if (activeLanguage && activeLanguage !== choice) player.setOption?.('captions', 'track', {});
    const tracks = player.getOption?.('captions', 'tracklist');
    const track = Array.isArray(tracks) && tracks.find(t => baseLanguage(t.languageCode) === choice);
    // Some embeds expose only the active track. Always verify the result.
    const wanted = track || {languageCode: choice};
    if (!requestedAt) requestedAt = Date.now();
    if ((Array.isArray(tracks) && tracks.length > 0 && !track) || Date.now() - requestedAt >= 3000) {
      const missing = choice;
      choice = 'off';
      disable();
      unavailable(missing);
    } else if (requestedTrack !== wanted.languageCode) {
      player.setOption?.('captions', 'track', wanted);
      requestedTrack = wanted.languageCode;
    }
  }
  return {
    sync,
    moduleChanged() {
      requestedTrack = undefined;
      sync();
    },
    choose(language: WatchCaption) {
      choice = language;
      clearedModule = false;
      requestedTrack = undefined;
      requestedAt = 0;
      if (language !== 'off') player.loadModule?.('captions');
      sync(true, language !== 'off');
    },
  };
}
