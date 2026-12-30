import {ExplorerPlayer} from './dictionary/LessonExplorer';
import {ArcadePlayer} from './arcade/ArcadePlayer';
import { useOptionalLessonRunner } from '../context/LessonRunnerContext';
import TimedVideoLesson from './TimedVideoLesson';
import AnimationRecordingHomework from './AnimationRecordingHomework';
import { useVideoClips } from '../lib/videoClips';
import { lazy, Suspense, useMemo } from 'react';
import StemFrameView from './stem/StemFrameView';
import { useTranslation } from 'react-i18next';
import { lessonPhonicsTopic, phonicsSlideState } from '../lib/phonicsLessonGame';
import { lessonSlideWords, ownLessonSlideWords } from '../lib/gameFromWords';

import { usePhonicsFilled } from '../lib/phonicsFill';
import { useClipPack, useClipTakenDown, withFreshQuestionTimes } from '../lib/videoClips';
import { extractYoutubeId } from '../lib/youtube';
import type { FullCardItem, LessonSlide } from '../lib/types';
import AttendanceBoard from './AttendanceBoard';
import CanvasSlideView from './CanvasSlideView';
import FlashcardStudy from './FlashcardStudy';
import { resolveFocus } from './grammar/focus/resolve';
import { Practice } from './grammar/practice/Practice';
import { IslandSlide } from './grammar/practice/IslandSlide';
import { FocusBoard } from './grammar/focus/FocusBoard';
import PhonicsMarkedWord from './PhonicsMarkedWord';
import QnaBoard from './QnaBoard';
import DrillBoard from './DrillBoard';
import RainbowSpeaking from './rainbow/RainbowSpeaking';
import RainbowStructure from './rainbow/RainbowStructure';
import { pickSpeaking, pickStructure } from './rainbow/RainbowSlideForm';
import ShadowBoard from './ShadowBoard';
import ReadingBoard from './ReadingBoard';
import WebSlideView from './WebSlideView';
import WordShowBoard from './WordShowBoard';
import YoutubeShadowingPlayer from './YoutubeShadowingPlayer';
import LessonPdfView from './LessonPdfView';

const PhonicsLessonGame = lazy(() => import('../pages/PhonicsGamesPage').then(m => ({ default: m.PhonicsLessonGame })));

/**
 * 슬라이드 한 장의 화면(2026-09-27에 LessonSlideViewerPage 에서 뺌) — 발표 화면과 학생 따라보기(/watch)가
 * 같이 쓴다. 게임·자료실 슬라이드는 여기서 그리지 않는다(발표는 그 페이지로 가고, 학생 화면은 안내 카드).
 */
export default function LessonSlideContent({
  slide,
  words,
  fill,
  lessonName,
  attendance,
  student = false,
  grammarWordObservation,
  lessonSlides = [],
  phonicsObservation,
  onCanvasAudio,
  onGrammarCue,
  preview = false,
  assemblyPreview = false,
}: {
  slide: LessonSlide;
  /** 수업 단어(카드로 외우기·단어 소개·문법 "우리 단어장 예문") */
  words: FullCardItem[];
  /** true: 부모(position:relative)를 꽉 채운다(발표·학생 화면) */
  fill: boolean;
  lessonName: string;
  /** 출석 체크 슬라이드에 필요한 것 — 학생 화면에서는 null(이름을 보여 주지 않는다) */
  attendance: { academyId: string; classId: string | null; teacherId: string | null } | null;
  student?: boolean;
  grammarWordObservation?: { lessonId: string; position: number };
  lessonSlides?: LessonSlide[];
  phonicsObservation?: { lessonId: string; position: number };
  onCanvasAudio?: () => void;
  onGrammarCue?: (action: 'shown' | 'submitted' | 'hint' | 'revealed', stageIndex: number) => void;
  preview?: boolean;
  /** Show the complete first example without starting classroom interactions. */
  assemblyPreview?: boolean;
}) {
  const { t } = useTranslation();
  const runner=useOptionalLessonRunner()?.runner;
  if (slide.kind === 'wordshow' || slide.kind === 'study') words = ownLessonSlideWords(slide) ?? words;
  if (slide.kind === 'grammar') words = slide.words ?? words;
  const studyWords = usePhonicsFilled(words);
  const {clips:videoClips} = useVideoClips(slide.kind === 'video' && !!slide.clipId);
  const animationClip = slide.kind === 'video' ? videoClips?.find(clip=>clip.id===slide.clipId) : undefined;
  const clipPack = useClipPack(slide.kind === 'qna' || slide.kind === 'drill' ? slide.clipId : null);
  const clipDown = useClipTakenDown(slide.kind === 'shadow' || slide.kind === 'qna' || slide.kind === 'drill' || slide.kind === 'video' ? slide.clipId : null);
  // 새 배열을 매 렌더 넘기면 FlashcardStudy 가 처음 카드로 되돌아가므로 단어가 바뀔 때만 만든다.
  const studyCards = useMemo(
    () =>
      studyWords.map((w) => ({
        id: w.id,
        word: w.word,
        back: w.meaning,
        example: w.example ?? null,
        image_url: w.imageUrl,
        front: w.patternMarked ? (
          <PhonicsMarkedWord pattern={w.patternMarked} className="font-title-md text-[clamp(48px,9vw,112px)] font-bold text-deep-navy" />
        ) : undefined,
      })),
    [studyWords],
  );

  const boardBox = fill ? 'absolute inset-0 p-2 md:p-4' : 'h-[75vh]';

  if(slide.kind==='wordExplorer')return <div className={fill?'explorer-screen absolute inset-0 p-2':'explorer-screen w-full'}>
    <ExplorerPlayer key={JSON.stringify([slide.id,slide.explorer])} plan={slide.explorer} liveSlide={!student&&!preview&&fill?slide:undefined}/>
  </div>;
  if(slide.kind==='stem')return <div className={fill?'stem-lesson-content':''}><StemFrameView key={slide.id} frame={slide.frame} meta={slide.stemMeta} interactive={!student}/></div>;

  if (clipDown) {
    return (
      <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: '56px' }}>
          block
        </span>
        <div className="max-w-md font-body-lg text-body-lg text-on-surface-variant">{t('videoLibrary.takenDown')}</div>
      </div>
    );
  }

  if (slide.kind === 'rainbow') {
    return (
      <div className={fill ? 'absolute inset-0 p-2' : 'aspect-video w-full max-w-5xl'}>
        <div className="relative h-full w-full">
          {slide.mode === 'structure' ? (
            <RainbowStructure key={slide.id} items={pickStructure(slide.itemIds)} interactive />
          ) : (
            <RainbowSpeaking key={slide.id} items={pickSpeaking(slide.itemIds)} interactive initialShowKo={!!slide.showKo} />
          )}
        </div>
      </div>
    );
  }

  if (slide.kind === 'drill') {
    return (
      <div className={fill ? 'absolute inset-0 p-2' : 'aspect-video w-full max-w-5xl'}>
        <DrillBoard
          key={slide.id}
          slide={clipPack?.grammar && clipPack.grammar.sentence === slide.sentence ? { ...slide, time: clipPack.grammar.time } : slide}
          interactive={!assemblyPreview}
          videoUrl={student ? undefined : slide.videoUrl}
        />
      </div>
    );
  }

  if (slide.kind === 'qna') {
    return (
      <div className={fill ? 'absolute inset-0 p-2' : 'aspect-video w-full max-w-5xl'}>
        <QnaBoard
          key={slide.id}
          questions={slide.animationGuide ? slide.questions : withFreshQuestionTimes(slide.questions, clipPack)}
          title={slide.title}
          videoUrl={student ? undefined : slide.videoUrl}
          themeId={slide.boardTheme ?? 'green'}
          interactive={!assemblyPreview}
          initialShowKo={!!slide.showKo}
          observation={grammarWordObservation}
        />
      </div>
    );
  }

  if (slide.kind === 'shadow') {
    if (clipDown) {
      return (
        <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
          <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: '56px' }}>
            block
          </span>
          <div className="max-w-md font-body-lg text-body-lg text-on-surface-variant">{t('videoLibrary.takenDown')}</div>
        </div>
      );
    }
    return (
      <div className={fill?boardBox:"h-[560px] w-full max-w-5xl"}>
        <ShadowBoard
          interactive={!assemblyPreview}
          key={slide.id}
          rememberKey={preview ? undefined : `lesson:${slide.id}`}
          source={slide.source}
          title={slide.title}
          videoUrl={student ? undefined : slide.videoUrl}
          flow={slide.flow}
          repeat={slide.repeat}
          speed={slide.speed}
          subtitle={slide.subtitle}
          roleTeams={slide.roleTeams}
        />
      </div>
    );
  }

  if (slide.kind === 'reading') {
    return (
      <div className={boardBox}>
        <ReadingBoard
          interactive={!assemblyPreview}
          key={slide.id}
          source={slide.source}
          title={slide.title}
          videoUrl={student ? undefined : slide.videoUrl}
          mode={slide.mode}
          themeId={slide.boardTheme ?? 'green'}
        />
      </div>
    );
  }

  if(slide.kind==='arcade')return <div className={boardBox} inert={assemblyPreview}><ArcadePlayer key={slide.id} plan={slide.arcade} present={!student&&!preview&&!assemblyPreview} cue={student||preview||assemblyPreview?undefined:onGrammarCue}/></div>;
  if (slide.kind === 'grammar') {
    if(slide.practice?.island && !student) return <div className={boardBox} inert={assemblyPreview}><IslandSlide key={slide.id} plan={slide.practice} onCue={preview||assemblyPreview?undefined:onGrammarCue}/></div>;
    if(slide.practice) return <div className={boardBox}><Practice key={slide.id} plan={slide.practice} present student={student} onCue={student||preview?undefined:onGrammarCue}/></div>;
    const plan=resolveFocus(slide);
    if(!plan)return <p>{t('curriculum.play.notFound')}</p>;
    return <div className={boardBox} inert={assemblyPreview}><FocusBoard key={slide.id} plan={plan} teach student={student} onCue={preview||assemblyPreview?undefined:onGrammarCue}/></div>;
  }

  if (slide.kind === 'wordshow') {
    return (
      <div className={fill ? 'absolute inset-0 p-2' : 'aspect-video w-full max-w-5xl'}>
        <WordShowBoard
          key={slide.id}
          words={words}
          themeId={slide.boardTheme ?? 'green'}
          interactive={!assemblyPreview}
          shuffle={!!slide.shuffle}
          autoSpeak={slide.autoSpeak !== false}
          recall={slide.recall}
          videoUrl={student ? undefined : slide.videoUrl}
        />
      </div>
    );
  }

  if (slide.kind === 'attendance') {
    if (!attendance) {
      return (
        <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
          <span className="material-symbols-outlined text-primary" style={{ fontSize: '64px' }}>
            how_to_reg
          </span>
          <div className="font-title-md text-title-md text-deep-navy">{t('curriculum.attendance.title')}</div>
        </div>
      );
    }
    return (
      <div className={fill ? 'absolute inset-0 p-2' : 'aspect-video w-full max-w-5xl'}>
        <AttendanceBoard
          academyId={attendance.academyId}
          classId={attendance.classId}
          teacherId={attendance.teacherId}
          themeId={slide.boardTheme ?? 'green'}
          interactive
        />
      </div>
    );
  }

  if (slide.kind === 'study') {
    if (studyCards.length === 0) {
      return <div className="font-body-md text-body-md text-on-surface-variant">{t('curriculum.study.noWords')}</div>;
    }
    return (
      <div className={fill ? 'absolute inset-0' : 'relative h-[80vh] overflow-hidden rounded-2xl'}>
        <FlashcardStudy key={slide.id} inline keyboard={!assemblyPreview} startShuffled={!!slide.shuffle} title={t('curriculum.slides.kindStudy')} cards={studyCards} />
      </div>
    );
  }

  if (slide.kind === 'canvas') {
    return (
      <div className={boardBox}>
        <CanvasSlideView key={slide.id} slide={slide} play onAudio={onCanvasAudio} className="[&>div]:rounded-xl" />
      </div>
    );
  }

  if (slide.kind === 'web') {
    return <WebSlideView slide={slide} fill={fill} />;
  }

  if (slide.kind === 'video') {
    if (slide.animationSession || slide.timedQuestions?.length || slide.chapters?.length) return <div className={fill?'absolute inset-0 overflow-auto':''}><TimedVideoLesson key={slide.id} slide={slide} source={slide.source??animationClip?.script} observation={!student&&runner?.steps[runner.stepIndex]?.slideId===slide.id?{lessonId:runner.lessonId,position:runner.stepIndex}:undefined}/></div>;
    if (student) {
      // 학생 화면: 영상은 선생님 화면 공유로 보는 게 기본 — 혼자 다시 볼 수 있게 영상만 끼워 둔다.
      const vid = extractYoutubeId(slide.videoUrl);
      return (
        <div className={fill ? 'absolute inset-0 flex items-center justify-center p-3' : ''}>
          {vid ? (
            <iframe
              title="video"
              src={`https://www.youtube-nocookie.com/embed/${vid}${slide.startSec !== undefined ? `?start=${Math.floor(slide.startSec)}${slide.endSec !== undefined ? `&end=${Math.ceil(slide.endSec)}` : ''}` : ''}`}
              className="aspect-video w-full max-w-5xl rounded-xl"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : null}
        </div>
      );
    }
    if (fill) {
      return (
        <div className="absolute inset-0 p-2 md:p-3">
          <YoutubeShadowingPlayer source={slide.source??animationClip?.script} title={slide.title} rememberKey={`${preview ? 'preview' : 'lesson'}:${slide.id}`} videoUrl={slide.videoUrl} fit start={slide.startSec} end={slide.endSec} />
          {!preview && animationClip&&<div className="absolute right-4 top-16 z-10 rounded-lg bg-white px-3 py-2 text-deep-navy"><AnimationRecordingHomework clip={animationClip} classId={attendance?.classId}/></div>}
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <h2 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-deep-navy">{lessonName}</h2>
        <YoutubeShadowingPlayer source={slide.source??animationClip?.script} title={slide.title} rememberKey={`lesson:${slide.id}`} videoUrl={slide.videoUrl} start={slide.startSec} end={slide.endSec} />
        {animationClip&&<AnimationRecordingHomework clip={animationClip} classId={attendance?.classId}/>}
      </div>
    );
  }

  if (slide.kind === 'pdf') return <LessonPdfView key={slide.pdfPath} slide={slide} fill={fill} />;
  if (slide.kind === 'phonicsGame') {
    const cards = words.length ? words : lessonSlideWords(lessonSlides);
    const result = phonicsSlideState(slide.gameId, slide.unitId, cards, t('lessonUx.language') === 'en', undefined, lessonPhonicsTopic(lessonSlides, slide));
    return <div className={fill ? 'absolute inset-0 overflow-hidden' : 'p-3'}>
      {result.unit && !result.reason
        ? <Suspense fallback={t('common.loading')}><PhonicsLessonGame key={`${slide.id}:${result.unit.id}`}
            gameId={slide.gameId} unitId={result.unit.id} options={slide} autoStart={!!phonicsObservation} observation={phonicsObservation} /></Suspense>
        : <p role="status">{result.reason || t('lessonUx.needPhonicsUnit')}</p>}
    </div>;
  }

  if (slide.kind === 'image') {
    // 발표 중엔 부모 전체를 채우고 이미지는 그 안에서 최대한 크게. 평소엔 부모 높이가 콘텐츠에 따라 달라서 vh 로.
    return (
      <div className={fill ? 'absolute inset-0 flex items-center justify-center p-3 md:p-5' : 'flex min-h-[70vh] items-center justify-center'}>
        <img
          src={slide.imageUrl}
          alt=""
          className={
            fill
              ? 'max-h-full max-w-full rounded-xl object-contain shadow-[0_8px_28px_rgba(0,0,0,0.15)]'
              : 'max-h-[80vh] max-w-full rounded-xl object-contain shadow-[0_8px_28px_rgba(0,0,0,0.15)]'
          }
        />
      </div>
    );
  }

  return null;
}
