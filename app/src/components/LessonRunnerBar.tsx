import LessonVideoActivityNav from './LessonVideoActivityNav';
import { useEffect, useState } from 'react';
import OnlineClassPanel from './OnlineClassPanel';
import { RemoteBridge, RemotePanel } from './RemoteControl';
import type { RemotePairing } from '../lib/remote';
import { useTranslation } from 'react-i18next';
import { PRESENT_ZOOM_IDENTITY, PRESENT_ZOOM_MAX, PRESENT_ZOOM_MIN, useLessonRunner } from '../context/LessonRunnerContext';
import LessonPointsPanel from './LessonPointsPanel';
import LessonAnnotationLayer from './LessonAnnotationLayer';
import SlideHelpersLayer from './SlideHelpersLayer';
import { PRESENT_FIT_EVENT, zoomAt } from './PresentZoomArea';

/**
 * "슬라이드 쇼 진행바" — 레슨 러너가 켜져 있는 동안 AppLayout 안에서 화면이 어디로 이동하든
 * (게임 페이지, 워크시트 페이지, 영상 페이지 전부) 계속 떠 있는 상시 바. PPT의 슬라이드 쇼
 * 하단 컨트롤과 같은 역할 — ◀ ▶ 로 다음/이전 실제 화면으로 이동만 시키고, 그 화면 자체는
 * 평소와 똑같이(단어장 담기 포함) 그대로 쓰면 된다.
 *
 * 풀스크린 토글은 슬라이드쇼 전체에 딱 하나만 여기 둔다(게임 슬라이드마다 GameThemeFrame이
 * 갖고 있는 개별 풀스크린 버튼과는 별개) — document.documentElement 를 풀스크린으로 올리므로
 * 슬라이드가 이미지든 영상이든 게임 라우트로 넘어가든 브라우저 레벨 상태라 그대로 유지된다.
 * 매 슬라이드마다 다시 눌러야 하면 캔바 발표 모드의 매끄러운 느낌과 어긋난다.
 */
/** "?" 단축키 안내 — 발표 중에 쓸 수 있는 키·마우스·터치 조작(PresentZoomArea·LessonRunnerContext 동작과 같게 유지). */
const KEY_ROWS = {
  move: ['next', 'prev', 'clicker', 'click'],
  screen: ['pan', 'wheelPan', 'zoom', 'dbl', 'fit'],
} as const;

export default function LessonRunnerBar() {
  const { t } = useTranslation();
  const { runner, next, prev, exit, isFullscreen, toggleFullscreen, zoom, setZoom } = useLessonRunner();

  // 버튼 확대·축소는 화면 가운데를 기준으로.
  function zoomBy(factor: number) {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    setZoom((z) => zoomAt(z, z.scale * factor, cx, cy));
  }
  const [pointsOpen, setPointsOpen] = useState(false);
  const [annotationOpen, setAnnotationOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const [remotePair, setRemotePair] = useState<RemotePairing | null>(null);

  useEffect(() => {
    setAnnotationOpen(false);
  }, [runner?.stepIndex]);

  if (!runner) return null;

  const current = runner.steps[runner.stepIndex];
  // 판서는 게임을 뺀 모든 슬라이드에서(2026-09-27 사용자 결정) — 예전엔 그림·직접 만들기·문법·노래·웹·일반 워크시트만
  // 돼서 파닉스 워크시트·빙고·카드·단어 소개·출석 위에는 쓸 수 없었다. 게임은 화면을 눌러 조작하고 그 자체로 진행되는
  // 화면이라 판서 층이 방해가 돼서 뺀다. 새 슬라이드 종류도 자동으로 판서가 된다.
  const canAnnotate = current.kind !== 'game';

  return (
    <>
    <div data-lesson-runner-bar className="no-print sticky top-0 z-30 flex items-center gap-3 bg-deep-navy px-4 py-2.5 text-white shadow-md md:pl-[calc(1rem)]">
      <span className="material-symbols-outlined text-[20px] shrink-0">{current.icon}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-label-md text-label-md font-bold">{runner.lessonName}</div>
        <div className="truncate font-caption text-caption text-white/75">{current.activityTitle || current.label}</div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={runner.stepIndex === 0}
          onClick={prev}
          className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:opacity-30"
          aria-label={t('curriculum.play.prev')}
        >
          <span className="material-symbols-outlined text-[20px]">chevron_left</span>
        </button>
        <span className="font-caption text-caption tabular-nums text-white/90">
          {runner.stepIndex + 1} / {runner.steps.length}
        </span>
        <button
          type="button"
          disabled={runner.stepIndex === runner.steps.length - 1}
          data-tour="next-slide" onClick={next}
          className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:opacity-30"
          aria-label={t('curriculum.play.next')}
        >
          <span className="material-symbols-outlined text-[20px]">chevron_right</span>
        </button>
      </div>
      {runner.classId && (
        <button
          type="button"
          onClick={() => setPointsOpen(true)}
          className="flex shrink-0 items-center gap-1 rounded-full bg-warm-yellow px-3 py-1.5 font-label-md text-label-md text-deep-navy transition-opacity hover:opacity-90"
        >
          <span className="material-symbols-outlined text-[18px]">payments</span>
          <span className="hidden sm:inline">{t('curriculum.play.pointsButton')}</span>
        </button>
      )}
      {canAnnotate && (
        <button
          type="button"
          onClick={() => setAnnotationOpen((open) => !open)}
          className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 transition-colors ${annotationOpen ? 'bg-white text-deep-navy' : 'hover:bg-white/15'}`}
          aria-label={t('curriculum.play.annotation')}
          aria-pressed={annotationOpen}
        >
          <span className="material-symbols-outlined text-[20px]">draw</span>
          <span className="hidden sm:inline font-label-md text-label-md">{t('curriculum.play.annotation')}</span>
        </button>
      )}
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={moreOpen}
          className={`flex h-8 items-center gap-1 rounded-full px-2.5 transition-colors ${moreOpen ? 'bg-white text-deep-navy' : 'hover:bg-white/15'}`}
          aria-label={t('curriculum.play.more')}
          title={t('curriculum.play.more')}
        >
          <span className="material-symbols-outlined text-[20px]">more_horiz</span>
          <span className="hidden font-label-md text-label-md sm:inline">{t('curriculum.play.more')}</span>
        </button>
        {moreOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setMoreOpen(false)} aria-hidden />
            <div role="menu" className="absolute right-0 top-full z-40 mt-2 flex w-max max-w-[90vw] flex-col items-start gap-2 rounded-2xl bg-deep-navy p-3 text-white shadow-xl ring-1 ring-white/20">
      <div className="flex shrink-0 items-center rounded-full bg-white/10">
        <button
          type="button"
          disabled={zoom.scale <= PRESENT_ZOOM_MIN}
          onClick={() => zoomBy(1 / 1.25)}
          className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:opacity-30"
          aria-label={t('curriculum.play.zoomOut')}
          title={t('curriculum.play.zoomOut')}
        >
          <span className="material-symbols-outlined text-[20px]">zoom_out</span>
        </button>
        <button
          type="button"
          onClick={() => setZoom(PRESENT_ZOOM_IDENTITY)}
          className="min-w-[3rem] rounded-full px-1 font-caption text-caption tabular-nums text-white/90 hover:bg-white/15"
          aria-label={t('curriculum.play.zoomReset')}
          title={t('curriculum.play.zoomHint')}
        >
          {Math.round(zoom.scale * 100)}%
        </button>
        <button
          type="button"
          disabled={zoom.scale >= PRESENT_ZOOM_MAX}
          onClick={() => zoomBy(1.25)}
          className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:opacity-30"
          aria-label={t('curriculum.play.zoomIn')}
          title={t('curriculum.play.zoomIn')}
        >
          <span className="material-symbols-outlined text-[20px]">zoom_in</span>
        </button>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(PRESENT_FIT_EVENT))}
          className="flex h-8 items-center gap-1 rounded-full px-2 transition-colors hover:bg-white/15"
          aria-label={t('curriculum.play.fitScreen')}
          title={t('curriculum.play.fitScreenHint')}
        >
          <span className="material-symbols-outlined text-[20px]">fit_screen</span>
          <span className="font-caption text-caption">{t('curriculum.play.fitScreen')}</span>
        </button>
      </div>
      <button
        type="button"
        onClick={() => setRemoteOpen((v) => !v)}
        className={`relative flex h-8 shrink-0 items-center gap-1 rounded-full px-2 transition-colors ${remoteOpen ? 'bg-white/25' : 'hover:bg-white/15'}`}
        aria-label={t('remote.title')}
        title={t('remote.title')}
      >
        <span className="material-symbols-outlined text-[20px]">phone_iphone</span>
        <span className="font-caption text-caption">{t('remote.button')}</span>
        {remotePair && <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-[#2e9e5b] ring-2 ring-deep-navy" />}
      </button>
      <button
        type="button"
        onClick={() => setOnlineOpen((v) => !v)}
        className={`relative flex h-8 shrink-0 items-center gap-1 rounded-full px-2 transition-colors ${onlineOpen ? 'bg-white/25' : 'hover:bg-white/15'}`}
        aria-label={t('online.title')}
        title={t('online.title')}
      >
        <span className="material-symbols-outlined text-[20px]">cast_for_education</span>
        <span className="font-caption text-caption">{t('online.button')}</span>
        {runner.view && <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-[#2e9e5b] ring-2 ring-deep-navy" />}
      </button>
      <button
        type="button"
        onClick={() => setKeysOpen((v) => !v)}
        className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-2 transition-colors ${keysOpen ? 'bg-white/25' : 'hover:bg-white/15'}`}
        aria-label={t('curriculum.play.keysTitle')}
        title={t('curriculum.play.keysTitle')}
      >
        <span className="material-symbols-outlined text-[20px]">help</span>
        <span className="font-caption text-caption">{t('curriculum.play.keysTitle')}</span>
      </button>
      <button
        type="button"
        onClick={toggleFullscreen}
        className="flex h-8 shrink-0 items-center gap-1 rounded-full px-2 transition-colors hover:bg-white/15"
        aria-label={t(isFullscreen ? 'curriculum.play.exitFullscreen' : 'curriculum.play.enterFullscreen')}
      >
        <span className="material-symbols-outlined text-[20px]">{isFullscreen ? 'fullscreen_exit' : 'fullscreen'}</span>
        <span className="font-caption text-caption">{t(isFullscreen ? 'curriculum.play.exitFullscreen' : 'curriculum.play.enterFullscreen')}</span>
      </button>
            </div>
          </>
        )}
      </div>
      <button
        type="button"
        data-tour="end-lesson" onClick={exit}
        className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 font-label-md text-label-md transition-colors hover:bg-white/20"
      >
        {t('curriculum.play.finish')}
      </button>
    </div>
    {onlineOpen && <OnlineClassPanel onClose={() => setOnlineOpen(false)} />}
    {remotePair && <RemoteBridge key={remotePair.id} id={remotePair.id} />}
    {remoteOpen && <RemotePanel pair={remotePair} classId={runner.classId} onChange={setRemotePair} onClose={() => setRemoteOpen(false)} />}
    {keysOpen && (
      <div className="no-print fixed inset-0 z-40 flex items-start justify-end p-4 pt-16" onClick={() => setKeysOpen(false)}>
        <div
          className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl bg-surface-container-lowest p-5 text-on-surface shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3 flex items-center gap-2">
            <span className="material-symbols-outlined text-[22px] text-primary">keyboard</span>
            <h2 className="font-title-md text-title-md text-deep-navy">{t('curriculum.play.keysTitle')}</h2>
            <button type="button" onClick={() => setKeysOpen(false)} className="ml-auto rounded-full p-1 hover:bg-surface-container" aria-label={t('curriculum.play.keysClose')}>
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
          {(['move', 'screen'] as const).map((group) => (
            <div key={group} className="mb-4 last:mb-0">
              <div className="mb-1.5 font-label-md text-label-md text-primary">{t(`curriculum.play.keys_${group}`)}</div>
              <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1.5">
                {KEY_ROWS[group].map((row) => (
                  <div key={row} className="contents">
                    <dt className="whitespace-nowrap">
                      <kbd className="rounded-md border border-outline-variant bg-surface-container-low px-1.5 py-0.5 font-caption text-caption">
                        {t(`curriculum.play.key_${row}`)}
                      </kbd>
                    </dt>
                    <dd className="font-body-sm text-body-sm text-on-surface-variant">{t(`curriculum.play.key_${row}_desc`)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </div>
    )}
    {pointsOpen && runner.classId && (
      <LessonPointsPanel classId={runner.classId} onClose={() => setPointsOpen(false)} />
    )}
    {current.helpers && current.helpers.length > 0 && <SlideHelpersLayer key={`${runner.lessonId}:${runner.stepIndex}`} helpers={current.helpers} />}
    {annotationOpen && canAnnotate && (
      <LessonAnnotationLayer key={`${runner.lessonId}:${runner.stepIndex}`} onClose={() => setAnnotationOpen(false)} />
    )}
    <LessonVideoActivityNav/>
    </>
  );
}
