import AnimationQuestionEditor from './AnimationQuestionEditor';
import AnimationPreparation from './AnimationPreparation';
import TimedVideoLesson from './TimedVideoLesson';
import { useAuth } from '../context/AuthContext';
import { fetchAllCurriculumLessons } from '../lib/api';
import { findVideoQuestionLesson } from '../lib/videoQuestionLessons';
import type { VideoSlide } from '../lib/types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseShadowText } from '../lib/shadowLines';
import { clipLength, clipThumb, formatClipTime, useVideoClips, type VideoClip } from '../lib/videoClips';
import ShadowBoard from './ShadowBoard';
import PlainTeachingVideo from './PlainTeachingVideo';
import AccessibleDialog from './AccessibleDialog';
import ClipThumbnail from './ClipThumbnail';
import AnimationRecordingHomework from './AnimationRecordingHomework';
import {clipActivities,clipSearchText,clipTopics,estimateClipMinutes,type ClipActivity} from '../lib/clipActivities';
import {Link} from 'react-router-dom';
import { animationLessonSteps, animationLessonTiming, animationTimedSource, learningRange, sceneLesson, sceneTeaching, type AnimationLessonPlan } from '../lib/animationScene';
import '../styles/video-library-v2.css';

/**
 * 영상 라이브러리 고르기(2026-10-03) — 쉐도잉 슬라이드 추가 패널·"영상 하나로 수업" 레시피에서 쓴다.
 * 시리즈·레벨·검색으로 거르고, 장면을 누르면 위에 미리보기(쉐도잉 칠판)와 "이 장면 넣기" 버튼이 뜬다.
 */
export default function VideoClipLibrary({ onPick, pickLabel, tall = false }: { onPick: (clip: VideoClip, activities?:ClipActivity[], plan?:AnimationLessonPlan) => void; pickLabel?: string; /** 메뉴 페이지: 목록을 화면 높이만큼 */ tall?: boolean }) {
  const { t } = useTranslation();
  const { clips: allClips, error } = useVideoClips();
  const clips=useMemo(()=>allClips?.filter(c=>!c.pack?.phonicsSong)??null,[allClips]);
  const [topic,setTopic]=useState('');
  const [series, setSeries] = useState<string>('');
  const [level, setLevel] = useState<number>(0);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const seriesList = useMemo(() => [...new Set((clips ?? []).map((c) => c.series))], [clips]);
  const levels = useMemo(() => [...new Set((clips ?? []).map((c) => c.level))].sort((a, b) => a - b), [clips]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (clips ?? []).filter(
      (c) =>
        (!series || c.series === series) && (!topic||c.tags.includes(topic)) &&
        (!level || c.level === level) &&
        (!q || clipSearchText(c).includes(q)),
    );
  }, [clips, series, level, query,topic]);
  const selected = (clips ?? []).find((c) => c.id === selectedId) ?? null;

  if (clips === null) return <div className="py-6 text-center font-caption text-caption text-on-surface-variant">{t('common.loading')}</div>;
  if (clips.length === 0) {
    return <div className="rounded-xl bg-surface-container-low p-6 text-center font-body-md text-body-md text-on-surface-variant">{t(error ? 'videoLibrary.notReady' : 'videoLibrary.empty')}</div>;
  }

  const chip = (on: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 font-label-md text-label-md transition-colors ${on ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface-variant hover:bg-secondary-container/40'}`;

  return (
    <div className="space-y-3">


      <div className="flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('readyMedia.videoSearch')}
          className="min-w-[180px] flex-1 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-1.5 text-sm outline-none focus:border-primary"
        />
        {levels.length > 1 && (
          <div className="flex gap-1">
            <button type="button" className={chip(level === 0)} onClick={() => setLevel(0)}>
              {t('videoLibrary.allLevels')}
            </button>
            {levels.map((l) => (
              <button key={l} type="button" className={chip(level === l)} onClick={() => setLevel(l)}>
                Lv.{l}
              </button>
            ))}
          </div>
        )}
      </div>
      <label>{t('readyMedia.topics')} <select value={topic} onChange={e=>setTopic(e.target.value)} className="rounded-lg border bg-white p-2"><option value="">{t('readyMedia.allTopics')}</option>{clipTopics(clips).map(tag=><option key={tag}>{tag}</option>)}</select></label>
      {selected && <ClipPreview chapters={clips.filter(c=>c.youtube_id===selected.youtube_id)} clip={selected} planned={tall} onPick={(activities,plan)=>onPick(selected,activities,plan)} onClose={() => setSelectedId(null)} pickLabel={pickLabel} />}
      {/* 좁은 화면: 시리즈 칩 한 줄 */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 md:hidden">
        <button type="button" className={chip(!series)} onClick={() => setSeries('')}>
          {t('videoLibrary.allSeries', { count: clips.length })}
        </button>
        {seriesList.map((s) => (
          <button key={s} type="button" className={chip(series === s)} onClick={() => setSeries(s)}>
            {s}
          </button>
        ))}
      </div>

      <div className="md:grid md:grid-cols-[200px_minmax(0,1fr)] md:items-start md:gap-4">
        {/* 넓은 화면: 왼쪽 시리즈 목록(2026-10-03 사용자 요청) */}
        <nav className="hidden max-h-[calc(100vh-260px)] flex-col gap-1 overflow-y-auto rounded-xl bg-surface-container-low p-2 md:flex" aria-label={t('videoLibrary.seriesNav')}>
          <div className="px-2 pb-1 pt-1 font-label-md text-label-md text-on-surface-variant">{t('videoLibrary.seriesNav')}</div>
          {[{ key: '', name: t('videoLibrary.allSeriesShort'), count: clips.length, thumb: null as string | null }, ...seriesList.map((s) => {
            const first = clips.find((c) => c.series === s);
            return { key: s, name: s, count: clips.filter((c) => c.series === s).length, thumb: first ? clipThumb(first.youtube_id) : null };
          })].map((it) => {
            const on = series === it.key;
            return (
              <button
                key={it.key || 'all'}
                type="button"
                onClick={() => setSeries(it.key)}
                className={`flex items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors ${on ? 'bg-primary text-on-primary' : 'text-on-surface hover:bg-secondary-container/40'}`}
              >
                {it.thumb ? (
                  <ClipThumbnail id={clips.find(c=>c.series===it.key)?.youtube_id??''} className="h-8 w-8 shrink-0 rounded-md object-cover"/>
                ) : (
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${on ? 'bg-on-primary/20' : 'bg-surface-container-high'}`}>
                    <span className="material-symbols-outlined text-[18px]">video_library</span>
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate font-label-md text-label-md">{it.name}</span>
                <span className={`shrink-0 rounded-full px-1.5 text-xs tabular-nums ${on ? 'bg-on-primary/20' : 'bg-surface-container-high text-on-surface-variant'}`}>{it.count}</span>
              </button>
            );
          })}
        </nav>

        <div className={`grid ${tall ? 'max-h-[calc(100vh-260px)] min-h-[420px]' : 'max-h-[560px]'} min-w-0 auto-rows-max grid-cols-2 content-start gap-3 overflow-y-auto pr-1 sm:grid-cols-3 xl:grid-cols-4`}>
          {shown.map((c) => {
            const range = learningRange(c);
            const duration = range ? formatClipTime(range.end-range.start) : null;
            const on = c.id === selectedId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`overflow-hidden rounded-xl border-2 bg-surface-container-lowest text-left shadow-sm transition-colors ${on ? 'border-primary' : 'border-transparent hover:border-primary/40'}`}
              >
                <div className="relative aspect-video bg-surface-container-high">
                  {sceneTeaching(c).image ? <img src={sceneTeaching(c).image} className="h-full w-full object-cover" alt=""/> : <ClipThumbnail id={c.youtube_id} className="h-full w-full object-cover"/>}
                  {duration&&<span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">{duration}</span>}
                  <span className="absolute left-1 top-1 rounded bg-white/90 px-1.5 py-0.5 text-[11px] font-bold text-deep-navy">Lv.{c.level}</span>
                </div>
                <div className="space-y-0.5 p-2">
                  <div className="truncate font-caption text-caption text-on-surface-variant">{c.series}</div>
                  <div className="line-clamp-2 font-label-md text-label-md text-on-surface">{c.title}</div>
                  <p className="text-sm text-on-surface-variant">{c.summary}</p>
                  <div className="font-caption text-caption text-on-surface-variant">{duration ? '학습 구간 '+duration : '원본 영상'}</div>
                </div>
              </button>
            );
          })}
          {shown.length === 0 && <div className="col-span-full py-6 text-center font-caption text-caption text-on-surface-variant">{t('videoLibrary.noMatch')}</div>}
        </div>
      </div>
      <p className="font-caption text-caption text-on-surface-variant">{t('videoLibrary.note')}</p>
    </div>
  );
}

function ClipPreview({clip,chapters,onPick,onClose,pickLabel,planned}:{chapters:VideoClip[];clip:VideoClip;planned:boolean;onPick:(activities:ClipActivity[],plan?:AnimationLessonPlan)=>void;onClose:()=>void;pickLabel?:string}){
 const {t}=useTranslation();const choices=useMemo(()=>clipActivities(planned?{...clip,script:animationTimedSource(clip)}:clip),[clip,planned]);const defaults=useMemo(()=>planned?[]:choices.filter(x=>['words','shadow','questions','cloze','reading'].includes(x)),[choices,planned]);const [activities,setActivities]=useState<ClipActivity[]>(defaults);const [learning,setLearning]=useState(false),[playerOpen,setPlayerOpen]=useState(false);
 useEffect(()=>{setLearning(false);setPlayerOpen(false);setActivities(defaults);},[clip.id,defaults]);
 const [questionsOpen,setQuestionsOpen]=useState(false),[preparing,setPreparing]=useState<VideoSlide|null>(null),[preparingBusy,setPreparingBusy]=useState(false);
 const timedSource=animationTimedSource(clip);
 const lines=parseShadowText(planned?timedSource:clip.script);const expressions=clip.pack?.grammar?.sentence?[{en:clip.pack.grammar.sentence,ko:clip.pack.grammar.sentenceKo}]:lines.slice(0,2).map(l=>({en:l.en.replace(/\*\*/g,''),ko:l.ko}));
 const words=clip.pack.words??[];
 const scene=sceneLesson(clip), range=scene.range;
 const [plan,setPlan]=useState<AnimationLessonPlan>({minutes:30});
 const extraSteps = activities.filter(x=>!["words","questions"].includes(x)).filter(x=>x!=="reading"||!activities.includes("cloze"));
 const {academy,profile}=useAuth();
 const [playbackSlide,setPlaybackSlide]=useState<VideoSlide|null>(null),[playbackError,setPlaybackError]=useState('');
 const playbackRequest=useRef(0);
 const openPlayer=async()=>{
  const request=++playbackRequest.current;setPlayerOpen(true);setPlaybackSlide(null);setPlaybackError('');
  if(!planned)return;
  try{
   const found=academy&&profile?findVideoQuestionLesson(await fetchAllCurriculumLessons(academy.id),clip.id,profile.id):null;
   if(request!==playbackRequest.current)return;
   setPlaybackSlide(found?.slide??{id:`clip:${clip.id}`,kind:'video',clipId:clip.id,title:clip.title,videoUrl:`https://www.youtube.com/watch?v=${clip.youtube_id}`,startSec:range?.start??(Number(clip.start_sec)||0),endSec:range?.end??(Number(clip.end_sec)||undefined),timedQuestions:[]});
  }catch{if(request===playbackRequest.current)setPlaybackError('저장한 질문을 불러오지 못했어요. 다시 시도해 주세요.');}
 };
 const prepareLesson=async()=>{
  if(preparingBusy)return;setPreparingBusy(true);setPlaybackError('');
  try{const found=academy&&profile?findVideoQuestionLesson(await fetchAllCurriculumLessons(academy.id),clip.id,profile.id):null;
   setPreparing({...found?.slide,id:crypto.randomUUID(),kind:'video',clipId:clip.id,title:clip.title,videoUrl:`https://www.youtube.com/watch?v=${clip.youtube_id}`,startSec:range?.start??clip.start_sec,endSec:range?.end??clip.end_sec,questionLesson:false});
  }catch{setPlaybackError('저장한 질문을 불러오지 못했어요. 다시 시도해 주세요.');}finally{setPreparingBusy(false);}
 };
 const closePlayer=()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});playbackRequest.current++;setPlayerOpen(false);};
 return <article className="vl-detail" data-video-preparation><header className="vl-detail-heading"><div><div className="vl-badges"><span>{clip.series}</span><span>Lv.{clip.level}</span>{clip.tags.filter(x=>!x.startsWith('classbank:')).slice(0,2).map(tag=><span key={tag}>{tag}</span>)}</div><h2>{clip.title}</h2><p>{clip.summary}</p></div><button type="button" aria-label={t('mediaV2.close')} onClick={onClose}>×</button></header>
  <div className="vl-meta"><span>{t('readyMedia.time',{time:formatClipTime(clipLength(clip))})}</span><span>{t('readyMedia.estimate',estimateClipMinutes(clip,activities))}</span></div>
  <div className="vl-detail-grid"><div><button type="button" className="vl-thumbnail" aria-label={t('readyMedia.watch')} onClick={()=>void openPlayer()}>{sceneTeaching(clip).image ? <img src={sceneTeaching(clip).image} alt=""/> : <ClipThumbnail id={clip.youtube_id}/>}<span className="vl-thumbnail-play" aria-hidden>▶</span></button><p className="vl-preview-hint">{t('videoUi.previewHint')}</p></div><aside className="vl-learning-card">{expressions.length>0&&<section><h3>{t('videoUi.expressions')}</h3><p className="vl-expression-hint">{t('videoUi.expressionHint')}</p><div className="vl-expression-list">{expressions.map((line,i)=><div key={i}><strong>{line.en}</strong>{line.ko&&<span>{line.ko}</span>}</div>)}</div></section>}{words.length>0&&<section><h3>{t('videoUi.coreWords')}</h3><div className="vl-core-words">{words.slice(0,4).map(w=><div key={w.word}>{w.imageUrl&&<img src={w.imageUrl} alt="" onError={e=>{e.currentTarget.hidden=true;}}/>}<strong>{w.word}</strong><span>{w.meaning}</span></div>)}</div></section>}<button type="button" aria-expanded={learning} onClick={()=>setLearning(v=>!v)}>{t(learning?'mediaV2.hidePreview':'mediaV2.preview')} →</button></aside></div>
  {learning&&<section className="vl-full-learning" data-learning-preview><h3>{t('mediaV2.preview')}</h3><p>{words.length?words.map(w=>w.word+' — '+w.meaning).join(' · '):clip.words.join(' · ')}</p>{clip.pack.questions?.map((q,i)=><p key={i}>{i+1}. {q.q}</p>)}</section>}
  {planned&&<fieldset className="vl-activity-order"><legend>수업 시간</legend>{([30,40] as const).map(minutes=><label key={minutes}><input type="radio" name="animation-lesson-duration" checked={plan.minutes===minutes} onChange={()=>setPlan({...plan,minutes})}/>{minutes}분</label>)}</fieldset>}
  {planned&&<ol className="grid gap-2 rounded-xl bg-sky-50 p-4 sm:grid-cols-2">{[0,1,2,3,4,5,...(plan.gameLast?[7,6]:[6,7])].flatMap(i=>[<li key={i}><strong>{animationLessonSteps[i]}</strong> · {animationLessonTiming(plan.minutes,extraSteps.length)[i]}분</li>,...(i===3?choices.filter(x=>extraSteps.includes(x)).map(x=><li key={x}>{t("readyMedia."+x)} · 2분</li>):[])])}</ol>}
  <details open={!planned||undefined}><summary>활동 바꾸기</summary><fieldset className="vl-activity-order"><legend>{planned?'추가할 활동':t('readyMedia.recommend')}</legend>{choices.filter(activity=>!planned||!['words','questions'].includes(activity)).map((activity,i)=><label key={activity} className={activities.includes(activity)?'is-selected':''}><input type="checkbox" checked={activities.includes(activity)} onChange={e=>setActivities(prev=>e.target.checked?[...prev,activity]:prev.filter(x=>x!==activity))}/><b>{i+1}</b><span>{t('readyMedia.'+activity)}</span></label>)}</fieldset></details>
  {planned&&<label><input type="checkbox" checked={!!plan.gameLast} onChange={event=>setPlan({...plan,gameLast:event.target.checked})}/> 게임을 마지막에 배치</label>}
{planned&&scene.missing.length>0&&<p role="status">수업 생성에 필요한 자료 · {scene.missing.join(" · ")}</p>}
<div className="vl-action-bar">{planned&&<button type="button" onClick={()=>setQuestionsOpen(true)}>질문 넣기</button>}{!planned&&<button type="button" onClick={()=>void openPlayer()}>{t('readyMedia.watch')}</button>}<Link to={`/materials/video-worksheet?clip=${clip.id}`}>워크시트</Link><button type="button" className="is-primary" disabled={preparingBusy||(!planned&&!activities.length)} aria-label={pickLabel??t('readyMedia.makeLesson')} onClick={()=>planned?void prepareLesson():onPick(choices.filter(x=>activities.includes(x)),undefined)}>{pickLabel??t('readyMedia.makeLesson')}</button></div><p className="vl-time-note">{t('videoUi.selectionHint')}</p>
  {planned&&<AnimationRecordingHomework key={clip.id} clip={clip}/>}
  {!playerOpen&&playbackError&&<p role="alert">{playbackError}</p>}{preparing&&<AnimationPreparation clip={clip} chapters={chapters} initialSlide={preparing} startPreparing={false} onClose={()=>setPreparing(null)}/>}
  {questionsOpen&&<AnimationQuestionEditor clip={clip} onClose={()=>setQuestionsOpen(false)}/>}
  {playerOpen&&<AccessibleDialog label={t('videoUi.player')} onClose={closePlayer}><div className="vl-player-surface"><header><strong>{clip.title}</strong><button type="button" onClick={closePlayer}>{t('videoUi.back')}</button></header><div className="vl-player-content">{planned?(playbackError?<div role="alert"><p>{playbackError}</p><button onClick={()=>void openPlayer()}>다시 시도</button></div>:playbackSlide?<TimedVideoLesson slide={playbackSlide} source={clip.script} autoPlay/>:<p role="status">영상과 저장한 질문을 불러오고 있어요.</p>):lines.length?<ShadowBoard key={clip.id} flow="video" rememberKey={`clip:${clip.id}`} source={clip.script} title={clip.title} videoUrl={`https://www.youtube.com/watch?v=${clip.youtube_id}`} expanded/>:<PlainTeachingVideo videoUrl={`https://www.youtube.com/watch?v=${clip.youtube_id}`} title={clip.title} start={Number(clip.start_sec)} end={Number(clip.end_sec)} rememberKey={`clip:${clip.id}`}/>}</div></div></AccessibleDialog>}
 </article>;
}
