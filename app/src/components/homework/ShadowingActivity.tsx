import { useState } from 'react';
import HomeworkMicrophone from './HomeworkMicrophone';
import { useHomeworkRecording } from './useHomeworkRecording';
import { useTranslation } from 'react-i18next';
import type { HwItem } from '../../lib/homework/types';
import { speak } from '../../lib/speech';
import { useYoutubeSegment } from '../../lib/useYoutubeSegment';

/**
 * 영상 쉐도잉 숙제(2026-10-05). 문장마다: 듣기 → 대사 보기 → 다시 듣기 → 따라 읽기 → (원하면) 내 목소리 녹음해 바로 듣기 → "연습했어요".
 * 발음 점수는 만들지 않는다(믿을 만한 채점기가 없어서). 기록은 들은 횟수·녹음 횟수·끝낸 문장만.
 * 녹음은 이 기기 안에서만 재생하고 서버로 보내지 않는다. 마이크가 없거나 거절해도 계속할 수 있다.
 * 영상을 못 틀면 읽어 주기(브라우저 음성)로 대신한다.
 */
export default function ShadowingActivity({
  item,
  startLine,
  onLineDone,
  onLinesFinished,
}: {
  item: HwItem;
  startLine: number;
  onLineDone: (line: number, listens: number, repeats: number) => void;
  onLinesFinished: () => void;
}) {
  const { t } = useTranslation();
  const lines = item.content.lines ?? [];
  const yt = useYoutubeSegment(item.content.videoId);
  const [idx, setIdx] = useState(Math.min(startLine, Math.max(0, lines.length - 1)));
  const [listens, setListens] = useState(0);
  const [repeats, setRepeats] = useState(0);
  const [showKo, setShowKo] = useState(false);
  const [showText, setShowText] = useState(false);
  const line = lines[idx];

  const [micError, setMicError] = useState('');
  const [skipMic, setSkipMic] = useState(false);
  // Optional local rehearsal has no upload or persistent recording cache.
  const rehearsal = useHomeworkRecording('', '', Math.max(4, (line?.e ?? 0) - (line?.s ?? 0) + 4),
    setMicError, () => setRepeats(n => n + 1));

  async function play() {
    if (!line) return;
    setListens((n) => n + 1);
    if (yt.ready && !yt.failed) await yt.playSegment(line.s, line.e);
    else speak(line.en);
    setShowText(true);
  }

  function practiced() {
    onLineDone(idx, listens, repeats);
    setListens(0);
    setRepeats(0);
    setShowText(false);
    setShowKo(false);
    rehearsal.clear();
    setMicError('');
    if (idx + 1 < lines.length) setIdx(idx + 1);
    else onLinesFinished();
  }

  if (!line) return null;
  const big = 'flex min-h-12 items-center justify-center gap-2 rounded-full px-4 text-base font-bold';
  return (
    <div className="flex flex-1 flex-col gap-3 p-4">
      <div className="text-center text-sm text-[#5b6580]">{t('studentHw.shadowLineN', { n: idx + 1, total: lines.length })}</div>
      {item.content.videoId && !yt.failed && (
        <div className="relative mx-auto aspect-video w-full max-w-xl overflow-hidden rounded-2xl bg-black">
          <div id={yt.elementId} className="absolute inset-0 h-full w-full" />
        </div>
      )}
      {yt.failed && <p className="rounded-xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-3 text-center text-sm text-[#5b6580]">{t('studentHw.videoFallback')}</p>}

      <div className="rounded-2xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-4 text-center">
        {showText ? (
          <>
            {line.speaker && <div className="mb-1 text-sm text-[#3b5bdb]">{line.speaker}</div>}
            <div className="text-2xl font-bold leading-snug">{line.en}</div>
            {showKo && line.ko && <div className="mt-2 text-base text-[#5b6580]">{line.ko}</div>}
          </>
        ) : (
          <div className="text-lg text-[#5b6580]">{t('studentHw.shadowListenFirst')}</div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => void play()} disabled={yt.playing || rehearsal.phase !== 'idle'} className={`${big} col-span-2 bg-[#3b5bdb] text-white disabled:opacity-60`}>
          <span className="material-symbols-outlined">{listens ? 'replay' : 'play_arrow'}</span>
          {listens ? t('studentHw.listenAgainN', { n: listens }) : t('studentHw.listen')}
        </button>
        {showText && line.ko && (
          <button type="button" onClick={() => setShowKo((k) => !k)} className={`${big} bg-[#efe8d4] text-[#1c2742]`}>
            <span className="material-symbols-outlined">translate</span>
            {showKo ? t('studentHw.hideKorean') : t('studentHw.showKorean')}
          </button>
        )}
      </div>

      {showText && !skipMic && (
        <div className="space-y-2 rounded-2xl bg-white p-3 text-sm text-[#5b6580] shadow-sm ring-1 ring-sky-200">
          <p>{t('studentHw.micExplain')}</p>
          <HomeworkMicrophone recording={rehearsal} onStart={() => void rehearsal.start()} onStop={rehearsal.stop} />
          {rehearsal.phase === 'idle' && !rehearsal.take && <button type="button" className={big} onClick={() => setSkipMic(true)}>{t('studentHw.micSkip')}</button>}
          {micError && <p role="alert">{micError}</p>}
        </div>
      )}
      {rehearsal.url && rehearsal.phase === 'idle' && (
        <div className="flex flex-col items-center gap-1">
          <span className="text-sm text-[#5b6580]">{t('studentHw.myVoice')}</span>
          <audio src={rehearsal.url} controls className="w-full max-w-sm" />
        </div>
      )}

      <button type="button" disabled={!showText || rehearsal.phase !== 'idle'} onClick={practiced} className={`${big} mt-auto min-h-14 bg-emerald-500 text-lg text-white disabled:opacity-40`}>
        <span className="material-symbols-outlined">check_circle</span>
        {t('studentHw.practiced')}
      </button>
    </div>
  );
}
