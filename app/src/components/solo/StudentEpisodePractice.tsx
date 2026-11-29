import { useRef, useState } from 'react';
import AnimationEpisodeLibrary from '../AnimationEpisodeLibrary';
import PlainTeachingVideo, { type TeachingVideoControl } from '../PlainTeachingVideo';
import ShadowBoard from '../ShadowBoard';
import HomeworkMicrophone from '../homework/HomeworkMicrophone';
import { useHomeworkRecording } from '../homework/useHomeworkRecording';
import type { EpisodeMaterial } from '../../lib/animationEpisodes';
import { animationSourceText } from '../../lib/animationSession';
import { sourceTime } from '../../lib/animationSources';

const button = 'min-h-11 rounded-xl border border-sky-200 bg-white px-3 py-2 font-bold aria-pressed:bg-sky-100';
type Mode = 'scene' | 'manual' | 'video' | 'dub';

function RolePractice({ role, lines, videoUrl, en }: { role: string; lines: EpisodeMaterial['lines']; videoUrl: string; en: boolean }) {
  const [index, setIndex] = useState(0);
  const own = lines.filter(line => line.speaker === role);
  const line = own[index];
  return <div className="space-y-3">
    <select aria-label={en ? 'Line' : '역할 대사'} className={button + ' w-full'} value={index} onChange={e => setIndex(+e.target.value)}>
      {own.map((l,i) => <option key={l.start} value={i}>{i+1}. {l.en}</option>)}
    </select>
    <PlainTeachingVideo key={line.start} videoUrl={videoUrl} start={line.start} end={line.end} simple title={role} />
    <p className="text-center text-xl font-bold" lang="en">{line.en}</p><p className="text-center">{line.ko}</p>
    <LineRecorder key={line.start} en={en} />
  </div>;
}

function LineRecorder({en}: {en:boolean}) {
  const [error, setError] = useState('');
  const rec = useHomeworkRecording('', '', 60, setError);
  return <div className="space-y-2">
    <HomeworkMicrophone recording={rec} onStart={() => void rec.start()} onStop={rec.stop} />
    {rec.url && <audio controls src={rec.url} aria-label={en ? 'My voice' : '내 더빙 듣기'} className="w-full" />}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function ChapterPractice({ material, back, en }: { material: EpisodeMaterial; back: () => void; en: boolean }) {
  const [index, setIndex] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('scene');
  const [role, setRole] = useState('');
  const control = useRef<TeachingVideoControl | null>(null);
  const chapter = index === null ? undefined : material.chapters[index];
  const lines = chapter ? material.lines.filter(line => line.start >= chapter.start && line.end <= chapter.end && line.end > line.start && line.en.trim()) : [];
  const roles = [...new Set(lines.flatMap(line => line.speaker ? [line.speaker] : []))];
  const url = 'https://www.youtube.com/watch?v=' + material.source.youtubeId;
  const choices: [Mode,string][] = [['scene', en ? 'Watch scene' : '장면 보기']];
  if (lines.length) choices.push(['manual', en ? 'Listen and repeat' : '대사 듣고 따라 말하기'], ['video', en ? 'Shadowing' : '섀도잉']);
  if (roles.length) choices.push(['dub', en ? 'Dub a role' : '역할 더빙하기']);
  return <div className="min-w-0 space-y-3">
    <button type="button" onClick={back} className={button}>{en ? '← Episodes' : '← 에피소드 목록'}</button>
    <h3 className="text-xl font-bold">{material.episode.title}</h3>
    <div className="grid gap-2">{material.chapters.map((row,i) => <button key={row.start} aria-pressed={index === i} className={button + ' text-left'}
      onClick={() => {if (i === index && mode === 'scene') control.current?.playFrom(row.start); setIndex(i); setMode('scene'); setRole('');}}>
      {row.title} <small>{sourceTime(row.start)}–{sourceTime(row.end)}</small></button>)}</div>
    {chapter && <>
      {mode === 'scene' && <PlainTeachingVideo key={chapter.start} videoUrl={url} start={chapter.start} end={chapter.end}
        title={chapter.title} simple scene controlRef={control} />}
      {(mode === 'manual' || mode === 'video') && <ShadowBoard key={mode+chapter.start} source={animationSourceText(lines)} title={chapter.title} videoUrl={url} flow={mode} />}
      {mode === 'dub' && <><div className="flex flex-wrap gap-2">{roles.map(name => <button key={name} className={button} aria-pressed={(role || roles[0]) === name}
        onClick={() => setRole(name)}>{name}</button>)}</div><RolePractice key={role || roles[0]} role={role || roles[0]} lines={lines} videoUrl={url} en={en}/></>}
      <div className="flex flex-wrap gap-2">{choices.map(([key,title]) => <button key={key} type="button" aria-pressed={mode === key}
        onClick={() => setMode(key)} className={button}>{title}</button>)}</div>
    </>}
  </div>;
}

export default function StudentEpisodePractice({ en }: { en: boolean }) {
  return <AnimationEpisodeLibrary student title={en ? 'Choose an episode' : '에피소드 선택'}
    renderDetail={(material, back) => <ChapterPractice key={material.episode.id} material={material} back={back} en={en} />} />;
}
