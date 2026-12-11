import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {useTranslation} from 'react-i18next';
import {extractYoutubeId,loadYoutubeIframeApi,retryYoutubeIframeApi,type YoutubePlayer} from '../lib/youtube';
import TeachingVideoFrame from './TeachingVideoFrame';
import VideoSettingChoices from './VideoSettingChoices';
import { formatQuestionTime, questionNumber } from '../lib/videoQuestions';
import { parseShadowText } from '../lib/shadowLines';
import ChapterTimeline from './ChapterTimeline';
import '../styles/chapter-timeline.css';
import {segmentSeekTime} from '../lib/videoSegmentBounds';
export interface TeachingVideoControl { getTime:()=>number;getDuration:()=>number;setRange:(start:number,end:number)=>void; pause:()=>void; seek:(time:number)=>void; playFrom:(time:number)=>void; }
const saved=new Map<string,{time:number;speed:number;start:number;end:number|'';repeat:number;volume:number}>();
const originalCaptionKey='classbank.animation.youtubeCaptions';

function applyOriginalCaptions(player:YoutubePlayer|null, enabled:boolean, moduleChanged=false) {
 if(!player)return;
 const track=player.getOption?.('captions','track');
 if(enabled){
   if(!moduleChanged)player.loadModule?.('captions');
   if(!track?.languageCode)player.setOption?.('captions','track',{languageCode:'en'});
 }else if(!moduleChanged||track?.languageCode){
   player.setOption?.('captions','track',{});
   player.unloadModule?.('captions');
 }
}
export default function PlainTeachingVideo({videoUrl,title,start,end,rememberKey,simple=false,scene=false,centerPlay=false,source='',onPlayingChange,controlRef,onTime,onReady,onSeek,questionMarkers=[],onQuestionMarker,selectedRange,overlay,practice,tools,mainControls,onResume,activeQuestionId,lockedTime,settingsLabel,compactControls=false,playbackLocked=false,fullscreenDocument=false,chapters,activities,timelineRange,sentence}:{videoUrl:string;title?:string;start?:number;end?:number;rememberKey?:string;simple?:boolean;scene?:boolean;centerPlay?:boolean;source?:string;onPlayingChange?:(playing:boolean)=>void;controlRef?:import('react').RefObject<TeachingVideoControl|null>;onTime?:(time:number,playing:boolean,ended:boolean)=>void;onReady?:()=>void;onSeek?:(time:number)=>void;questionMarkers?:{id:string;at:number}[];onQuestionMarker?:(id:string)=>void;selectedRange?:[number,number];overlay?:ReactNode;practice?:ReactNode;tools?:ReactNode;mainControls?:ReactNode;onResume?:()=>boolean;activeQuestionId?:string;lockedTime?:number;settingsLabel?:string;compactControls?:boolean;playbackLocked?:boolean;fullscreenDocument?:boolean;chapters?:readonly {title:string;start:number;end:number;selected?:boolean}[];sentence?:ReactNode;activities?:ReactNode;timelineRange?:[number,number];onChapterSelect?:(index:number)=>void}){
 const {t}=useTranslation();const videoId=extractYoutubeId(videoUrl);const key=`${rememberKey??'video'}:${videoUrl}:${start??0}:${end??''}`;const memory=useRef(saved.get(key));const [elementId]=useState(()=>`plain-yt-${crypto.randomUUID()}`);const player=useRef<YoutubePlayer|null>(null);const requestTimeout=useRef<number|undefined>(undefined);const wantsPlayback=useRef(false);
 const awaitingStart=useRef(false);
 const [ready,setReady]=useState(false),[playing,setPlaying]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const [now,setNow]=useState(memory.current?.time??start??0),[duration,setDuration]=useState(end??0),[speed,setSpeed]=useState(memory.current?.speed??1),[volume,setVolume]=useState(memory.current?.volume??100),[rates,setRates]=useState([1]);
 const [begin,setBegin]=useState(memory.current?.start??start??0),[finish,setFinish]=useState<number|''>(memory.current?.end??end??''),[repeat,setRepeat]=useState(memory.current?.repeat??1),[rangeError,setRangeError]=useState(false);
 const [applied,setApplied]=useState({begin:memory.current?.start??start??0,finish:memory.current?.end??end??'' as number|''});
 useEffect(()=>{onPlayingChange?.(playing);},[playing,onPlayingChange]);
 const callbacks=useRef({onTime,onReady,onSeek,onResume,playbackLocked});callbacks.current={onTime,onReady,onSeek,onResume,playbackLocked};
 const seeking=useRef<{time:number;requested:number}|null>(null);const seekRetry=useRef<number|undefined>(undefined);
 const track=useRef<HTMLDivElement|null>(null);
 const [trackWidth,setTrackWidth]=useState(300);
 useEffect(()=>{const element=track.current;if(!element)return;const observer=new ResizeObserver(()=>setTrackWidth(element.clientWidth));observer.observe(element);return()=>observer.disconnect();},[]);
 const markerEnds:number[]=[];
 const markerPositions=questionMarkers.map(q=>{
  const percent=Math.max(0,Math.min(100,(q.at-applied.begin)/Math.max(.1,(applied.finish||duration)-applied.begin)*100));
  const x=percent*trackWidth/100;
  let lane=markerEnds.findIndex(end=>x-end>=32);if(lane<0)lane=markerEnds.length;
  markerEnds[lane]=x;return {percent,lane};
 });
 const episodeRange=!!chapters?.length&&!chapters.some(c=>c.selected!==undefined);
 const selectedKey=chapters?.filter(c=>c.selected!==false).map(c=>c.start).join(',');
 const selectionStart=chapters?.some(c=>c.selected!==undefined)?chapters.find(c=>c.selected!==false)?.start:undefined;
 const boundedTime=useCallback((time:number)=>episodeRange&&current.current.finish!==''?segmentSeekTime(time,current.current.begin,current.current.finish):Math.max(current.current.begin,Math.min(time,current.current.finish||Infinity)), [episodeRange]);
 const seekAbsolute=useCallback((time:number)=>{
  const next=boundedTime(time);seeking.current={time:next,requested:Date.now()};setNow(next);clearTimeout(seekRetry.current);
  // Coalesce dragging/keyboard repeats: YouTube may otherwise apply an older seek last.
  const apply=()=>{const pending=seeking.current;if(pending?.time!==next)return;player.current?.seekTo?.(next,true);seekRetry.current=window.setTimeout(()=>{if(seeking.current?.time===next&&Math.abs((player.current?.getCurrentTime?.()??next)-next)>.35&&Date.now()-pending.requested<6000)apply();},300);};
  seekRetry.current=window.setTimeout(apply,80);
 }, [boundedTime]);
 useEffect(()=>{if(selectionStart===undefined)return;wantsPlayback.current=false;player.current?.pauseVideo?.();setPlaying(false);seekAbsolute(selectionStart);},[selectedKey,selectionStart,seekAbsolute]);
 const requestPlay=useCallback((time?:number)=>{awaitingStart.current=true;wantsPlayback.current=true;setPending(true);clearTimeout(requestTimeout.current);requestTimeout.current=window.setTimeout(()=>{if(player.current?.getPlayerState?.()!==1){awaitingStart.current=false;setPending(false);setPlaying(false);setError('PLAYBACK_TIMEOUT');}},12000);if(episodeRange&&videoId&&current.current.finish!==''){const requested=time??player.current?.getCurrentTime?.()??current.current.now;const startSeconds=time===undefined&&(requested>=current.current.finish-.1||requested<current.current.begin)?current.current.begin:boundedTime(requested);seeking.current={time:startSeconds,requested:Date.now()};setNow(startSeconds);player.current?.loadVideoById({videoId,startSeconds,endSeconds:current.current.finish});}else player.current?.playVideo();}, [episodeRange,videoId,boundedTime]);
 useEffect(()=>{if(!controlRef)return;controlRef.current={getDuration:()=>player.current?.getDuration?.()??0,setRange:(begin,finish)=>{current.current={...current.current,begin,finish};setApplied({begin,finish});},getTime:()=>seeking.current?.time??Math.max(current.current.begin,Math.min(player.current?.getCurrentTime?.()??current.current.now,current.current.finish||Infinity)),pause:()=>{wantsPlayback.current=false;clearTimeout(requestTimeout.current);player.current?.pauseVideo?.();setPlaying(false);setPending(false);},seek:time=>{seekAbsolute(time);},playFrom:time=>{if(!player.current)return;wantsPlayback.current=true;if(episodeRange)requestPlay(time);else{seekAbsolute(time);requestPlay();}}};return()=>{controlRef.current=null;};},[controlRef,episodeRange,seekAbsolute,requestPlay]);
 const repetitions=useRef(1);
 const replayOnce=useRef(false);
 const [subtitle,setSubtitle]=useState('none');
 const [originalCaptions,setOriginalCaptions]=useState(()=>{
   try{return !!activities&&localStorage.getItem(originalCaptionKey)==='true';}catch{return false;}
 });
 const captionChoice=useRef<boolean|undefined>(undefined);
 captionChoice.current=activities?originalCaptions:undefined;
 useEffect(()=>{
   if(ready&&captionChoice.current!==undefined)applyOriginalCaptions(player.current,captionChoice.current);
 },[ready,originalCaptions]);
 const lines=useMemo(()=>parseShadowText(source),[source]);
 const line=lines.find(item=>now>=item.start&&now<item.end);
 const shownTime=Math.min(lockedTime??now,applied.finish||Infinity);
 const current=useRef({now,speed,begin:applied.begin,finish:applied.finish,repeat,volume});current.current={now,speed,begin:applied.begin,finish:applied.finish,repeat,volume};
 useEffect(()=>{let live=true;wantsPlayback.current=false;setReady(false);setError('');const loadTimeout=window.setTimeout(()=>{if(live)setError('API_TIMEOUT');},15000);
  void loadYoutubeIframeApi().then(()=>{if(!live||!window.YT)return;player.current=new window.YT.Player(elementId,{videoId,playerVars:{rel:0,playsinline:1,controls:0,cc_load_policy:captionChoice.current?1:0,fs:0,disablekb:1,autoplay:0,start:Math.floor(current.current.now||current.current.begin)},events:{onApiChange:()=>{if(live&&captionChoice.current!==undefined)applyOriginalCaptions(player.current,captionChoice.current,true);},onReady:()=>{if(!live)return;clearTimeout(loadTimeout);setReady(true);setDuration(player.current?.getDuration?.()??end??0);setRates(player.current?.getAvailablePlaybackRates?.()??[1]);player.current?.pauseVideo?.();player.current?.setPlaybackRate(current.current.speed);player.current?.setVolume?.(current.current.volume);seekAbsolute(current.current.now);callbacks.current.onReady?.();if(scene){wantsPlayback.current=true;player.current?.seekTo(current.current.begin,true);player.current?.playVideo();}},onStateChange:(e:{data:number})=>{if(!live)return;if(e.data===1&&captionChoice.current!==undefined)applyOriginalCaptions(player.current,captionChoice.current);if(e.data===1&&!wantsPlayback.current){player.current?.pauseVideo?.();setPlaying(false);setPending(false);return;}setPlaying(e.data===1);setPending(wantsPlayback.current&&e.data===3);if(e.data===1){awaitingStart.current=false;clearTimeout(requestTimeout.current);}if(e.data===0&&!episodeRange&&!replayOnce.current&&repetitions.current<current.current.repeat){repetitions.current++;player.current?.seekTo(current.current.begin,true);player.current?.playVideo();}},onError:(e:{data:number})=>{awaitingStart.current=false;setError(String(e.data));setPlaying(false);setPending(false);}}});}).catch(()=>{if(live)setError('API');});
  const poll=setInterval(()=>{const p=player.current;if(!p)return;const time=p.getCurrentTime?.();if(typeof time!=='number')return;if(seeking.current){if((Math.abs(time-seeking.current.time)>.35&&Date.now()-seeking.current.requested<6500)||(p.getPlayerState?.()===3&&Date.now()-seeking.current.requested<8000))return;seeking.current=null;}setNow(Math.max(current.current.begin,Math.min(time,current.current.finish||Infinity)));callbacks.current.onTime?.(time,p.getPlayerState?.()===1,p.getPlayerState?.()===0);const c=current.current;if(c.finish!==''&&time>=c.finish-(episodeRange?.025:controlRef?0:.08)&&p.getPlayerState?.()===1){if(!replayOnce.current&&repetitions.current<c.repeat){repetitions.current++;p.seekTo(c.begin,true);}else{p.pauseVideo();setPlaying(false);}}},episodeRange?25:controlRef?80:200);
  return()=>{live=false;awaitingStart.current=false;clearTimeout(loadTimeout);clearTimeout(requestTimeout.current);clearTimeout(seekRetry.current);clearInterval(poll);wantsPlayback.current=false;const p=player.current;if(!controlRef)saved.set(key,{time:p?.getCurrentTime?.()??current.current.now,speed:current.current.speed,start:current.current.begin,end:current.current.finish,repeat:current.current.repeat,volume:current.current.volume});p?.pauseVideo?.();p?.destroy?.();player.current=null;};
 },[videoId,elementId,attempt,key,end,simple,scene,controlRef,episodeRange,seekAbsolute]);
 useEffect(()=>{player.current?.setPlaybackRate(speed);},[speed]);
 const play=()=>{
  if (!ready || error || callbacks.current.onResume?.() || callbacks.current.playbackLocked) return;
  const p=player.current;
  if (!p || (centerPlay && awaitingStart.current)) return;
  if (centerPlay ? p.getPlayerState?.()===1 : playing||pending) {
    wantsPlayback.current=false;
    clearTimeout(requestTimeout.current);
    p.pauseVideo();
    if (!centerPlay) setPlaying(false);
    setPending(false);
    return;
  }
  replayOnce.current=false;
  repetitions.current=1;
  if (!episodeRange) {
    const time=seeking.current?.time ?? p.getCurrentTime?.() ?? now;
    if (time<applied.begin || (applied.finish!=='' && time>=applied.finish-.1)) p.seekTo(applied.begin,true);
  }
  requestPlay();
 };
 const seek=(time:number)=>{
  if(callbacks.current.playbackLocked)return;
  const next=Math.max(applied.begin,Math.min(time,applied.finish||duration||applied.begin+1));
  wantsPlayback.current=playing;if(episodeRange&&playing)requestPlay(next);else seekAbsolute(next);callbacks.current.onSeek?.(boundedTime(next));
 };
 const replay=()=>{
  if(!ready||error)return;
  replayOnce.current=true;
  repetitions.current=1;
  const replayStart=chapters?.find(c=>c.selected!==false&&now>=c.start&&now<c.end)?.start??chapters?.find(c=>c.selected!==false)?.start??applied.begin;
  if(episodeRange){requestPlay(replayStart);return;}
  wantsPlayback.current=true;
  seekAbsolute(replayStart);
  player.current?.playVideo();
 };
 const fmt=(n:number)=>`${Math.floor(Math.max(0,n)/60)}:${String(Math.floor(Math.max(0,n)%60)).padStart(2,'0')}`;
 return <TeachingVideoFrame sentence={sentence} activities={activities} overlay={overlay} practice={practice} tools={tools} mainControls={mainControls} compactControls={compactControls} pausedOverlay={centerPlay || !ready} resumeWhileLocked={!!onResume} settingsOnlySpeed settingsLabel={settingsLabel ? (speed===1 ? settingsLabel : `${settingsLabel} · ${speed}배`) : undefined} fullscreenDocument={fullscreenDocument} playbackLocked={playbackLocked} replayLabel={start!==undefined&&end!==undefined?"이 장면 다시 보기":undefined} caption={line&&subtitle!=='none'?<div>{subtitle!=='ko'&&<p>{line.en.replace(/\*\*/g,'')}</p>}{subtitle!=='en'&&<p>{line.ko}</p>}</div>:undefined} subtitles={activities||lines.length?<>
    {activities&&<VideoSettingChoices label={t('videoUi.youtubeCaptions')} values={['off','on']} value={originalCaptions?'on':'off'} onChange={value=>{
      const enabled=value==='on';
      setOriginalCaptions(enabled);
      try{localStorage.setItem(originalCaptionKey,String(enabled));}catch{/* Keep the choice for this player. */}
    }} format={value=>t(value==='on'?'videoUi.captionsOn':'videoUi.captionsOff')}/>}
    {lines.length>0&&<VideoSettingChoices label="수업뚝딱 자막" values={['none','en','ko','both']} value={subtitle} onChange={setSubtitle} format={value=>({none:'숨기기',en:'영어',ko:'한글',both:'영어·한글'}[value]??value)}/>}
    {!activities&&<small>이 설정은 수업뚝딱 자막에 적용돼요. 유튜브 자막은 원본 영상의 CC에서 조정하세요.</small>}
  </>:undefined} onSkip={seconds=>seek(now+seconds)} speedControl={{value:speed,values:rates,onChange:setSpeed}} simple={simple} title={title} playing={playing} ready={ready} pending={pending} error={!videoId?'URL':error} retry={()=>{void retryYoutubeIframeApi();setAttempt(n=>n+1);}} youtube={videoUrl} onPlay={play} onReplay={replay} video={<div key={attempt} className="absolute inset-0"><div id={elementId}/></div>}
  progress={<><span>{questionMarkers.length || onSeek ? formatQuestionTime(shownTime-(timelineRange?.[0]??applied.begin)) : fmt(shownTime-(timelineRange?.[0]??applied.begin))}</span><div className="min-w-0 flex-1">
    <div ref={track} className="tv-seek-track" style={{marginTop:activities?30:questionMarkers.length?30:undefined}}>{chapters?.length?<ChapterTimeline chapters={chapters} start={timelineRange?.[0]??applied.begin} end={timelineRange?.[1]??(applied.finish||duration)} time={shownTime} disabled={playbackLocked||!ready} onSeek={seek}/>:<>{selectedRange&&<span aria-hidden style={{position:'absolute',left:`${(selectedRange[0]-applied.begin)/Math.max(1,(applied.finish||duration)-applied.begin)*100}%`,width:`${(selectedRange[1]-selectedRange[0])/Math.max(1,(applied.finish||duration)-applied.begin)*100}%`,height:12,background:'#0866ff55',pointerEvents:'none'}}/>}<input style={{background:`linear-gradient(to right,#0866ff ${Math.max(0,Math.min(100,(shownTime-applied.begin)/Math.max(.1,(applied.finish||duration)-applied.begin)*100))}%,#dbe5f3 0)`}} aria-label={t('mediaV2.seek')} type="range" disabled={playbackLocked} min={0} max={Math.max(.1,(applied.finish||duration||applied.begin+1)-applied.begin)} step={.01} value={Math.max(0,Math.min(shownTime-applied.begin,(applied.finish||duration||applied.begin+1)-applied.begin))} onChange={e=>seek(Number(e.target.value)+applied.begin)}/></>}{questionMarkers.map((q,i)=><button key={q.id} type="button" className="tv-question-marker" aria-current={q.id===activeQuestionId ? "step" : undefined} style={{left:`calc(${markerPositions[i].percent}% + ${8-16*markerPositions[i].percent/100}px)`,bottom:15}} aria-label={`질문 ${i+1} · ${formatQuestionTime(q.at-applied.begin)}`} title={`${questionNumber(i)} ${formatQuestionTime(q.at-applied.begin)}`} onClick={()=>onQuestionMarker?.(q.id)}>{questionNumber(i)}</button>)}</div></div><span>{fmt(Math.round((timelineRange?.[1]??(applied.finish||duration))-(timelineRange?.[0]??applied.begin)))}</span></>}
  summary={settingsLabel ? undefined : <>{!simple&&t('mediaV2.repeat',{n:repeat})} · {t('mediaV2.speed',{n:speed})}</>}
  settings={(always,setAlways)=><>{simple?<label>{t('mediaV2.speedLabel')}<select aria-label={t('mediaV2.speedLabel')} value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{rates.map(r=><option value={r} key={r}>{r}×</option>)}</select></label>:<VideoSettingChoices label={t('mediaV2.speedLabel')} values={rates} value={speed} onChange={setSpeed} format={n=>`${n}×`}/>}<label>{t('mediaV2.volume')}<input aria-label={t('mediaV2.volume')} type="range" min={0} max={100} value={volume} onChange={e=>{setVolume(Number(e.target.value));player.current?.setVolume?.(Number(e.target.value));}}/></label>{!simple&&<><label>{t('mediaV2.rangeStart')}<input aria-label={t('mediaV2.rangeStart')} type="number" min={0} value={begin} onChange={e=>setBegin(Math.max(0,e.target.valueAsNumber||0))}/></label><label>{t('mediaV2.rangeEnd')}<input type="number" min={0} value={finish} onChange={e=>setFinish(e.target.value===''?'':e.target.valueAsNumber)}/></label><VideoSettingChoices label={t('mediaV2.repeatLabel')} values={[1,2,3,4,5]} value={repeat} onChange={setRepeat} format={n=>t('mediaV2.repeat',{n})}/><button onClick={()=>{const invalid=!Number.isFinite(begin)||begin<0||(duration>0&&begin>=duration)||(finish!==''&&(!Number.isFinite(finish)||finish<=begin||(duration>0&&finish>duration)));setRangeError(invalid);if(!invalid){setApplied({begin,finish});player.current?.seekTo(begin,true);setNow(begin);}}}>{t('mediaV2.rangeApply')}</button>{rangeError&&<p role="alert">{t('mediaV2.rangeError')}</p>}</>}<label>{t('mediaV2.always')}<input type="checkbox" checked={always} onChange={e=>setAlways(e.target.checked)}/></label></>}/>
}
