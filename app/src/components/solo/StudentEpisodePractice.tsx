import { useState } from 'react';
import AnimationEpisodeLibrary from '../AnimationEpisodeLibrary';
import PlainTeachingVideo from '../PlainTeachingVideo';
import ShadowBoard from '../ShadowBoard';
import type { EpisodeMaterial } from '../../lib/animationEpisodes';
import { animationSourceText } from '../../lib/animationSession';

function ChapterPractice({ material, back, en }: { material: EpisodeMaterial; back: () => void; en: boolean }) {
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<'scene' | 'manual' | 'video'>('scene');
  const chapter = material.chapters[index];
  const lines = material.lines.filter(line => line.start >= chapter.start && line.end <= chapter.end);
  const url = 'https://www.youtube.com/watch?v=' + material.source.youtubeId;
  const choices = [
    ['scene', en ? 'Listen to the scene' : '장면 듣기'],
    ['manual', en ? 'Listen and repeat' : '대사 따라 말하기'],
    ['video', en ? 'Shadowing' : '섀도잉'],
  ] as const;
  return <div className="min-w-0 space-y-3">
    <button type="button" onClick={back} className="min-h-11 text-sm font-bold text-blue-700">{en ? '← Episodes' : '← 에피소드 목록'}</button>
    <h3 className="text-xl font-bold">{material.episode.title}</h3>
    <label className="block font-bold">{en ? 'Scene' : '장면'}
      <select value={index} onChange={e => { setIndex(Number(e.target.value)); setMode('scene'); }} className="block min-h-11 w-full rounded-xl border border-sky-200 bg-white px-2">
        {material.chapters.map((row, i) => <option key={row.start} value={i}>{row.title}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap gap-2">
      {choices.map(([key,title]) => <button key={key} type="button" aria-pressed={mode === key} disabled={key !== 'scene' && !lines.length}
        onClick={() => setMode(key)} className="min-h-11 rounded-xl border border-sky-200 px-3 font-bold aria-pressed:bg-sky-100 disabled:opacity-45">{title}</button>)}
    </div>
    {!lines.length && <p className="text-sm">{en ? 'No timed dialogue is available for this scene.' : '이 장면에는 시간이 확인된 대사가 없어요.'}</p>}
    {mode === 'scene' ? <PlainTeachingVideo key={chapter.start} videoUrl={url} start={chapter.start} end={chapter.end} title={chapter.title} simple /> :
      <ShadowBoard key={mode + chapter.start} source={animationSourceText(lines)} title={chapter.title} videoUrl={url} flow={mode} />}
  </div>;
}

export default function StudentEpisodePractice({ en }: { en: boolean }) {
  return <AnimationEpisodeLibrary title={en ? 'Choose an episode' : '에피소드 선택'}
    renderDetail={(material, back) => <ChapterPractice key={material.episode.id} material={material} back={back} en={en} />} />;
}
