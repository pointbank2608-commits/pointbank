import { useState, type ReactNode } from 'react';
import { sourceTime } from '../../../lib/animationSources';
import type { HomeworkEpisode } from '../../../lib/homework/materialSources';
import './homework-episode-browser.css';

export type EpisodeView = { series: string; query: string; id: string };
type Chapter = HomeworkEpisode['materials'][number];

function EpisodeImage({episode}: {episode:HomeworkEpisode}) {
  const [failed,setFailed] = useState<string[]>([]);
  const src = [episode.thumbnail,episode.videoThumbnail].find(url=>url && !failed.includes(url));
  return <span className="hw-episode-image" aria-hidden="true">{src
    ? <img src={src} loading="lazy" alt="" onError={()=>setFailed(previous=>[...previous,src])}/>
    : <span className="material-symbols-outlined">movie</span>}</span>;
}

export default function HomeworkEpisodeBrowser({episodes,view,onView,selected,onChoose,onChooseMany,list,en}: {
  episodes:HomeworkEpisode[]; view:EpisodeView; onView:(view:EpisodeView)=>void;
  selected:(chapter:Chapter)=>boolean; onChoose:(chapter:Chapter)=>void;
  onChooseMany:(chapters:Chapter[],include:boolean)=>void; list:(chapters:Chapter[])=>ReactNode; en:boolean;
}) {
  const query=view.query.trim().toLocaleLowerCase();
  const visible=episodes.filter(e=>(!view.series||view.series===e.series)
    && [...e.searchTitles,e.series,...e.materials.map(m=>m.chapter.title)].some(title=>title.toLocaleLowerCase().includes(query)));
  return <>
    <label className="hw-source-filter p-2">{en?'Series':'시리즈'}
      <select value={view.series} onChange={e=>onView({...view,series:e.target.value,id:''})}>
        <option value="">{en?'All':'전체'}</option>
        {[...new Set(episodes.map(e=>e.series).filter(Boolean))].map(series=><option key={series}>{series}</option>)}
      </select>
    </label>
    {visible.map(e=>{
      const open=e.id===view.id;
      const picked=e.materials.filter(selected);
      const all=picked.length===e.materials.length && picked.length>0;
      const duration=Math.max(0,...e.materials.map(m=>m.chapter.end-e.start));
      return <div key={e.id} className="hw-source-accordion">
        <div className={'hw-source-head'+(picked.length?' is-selected':'')}>
          <button type="button" aria-expanded={open} onClick={()=>onView({...view,id:open?'':e.id})}>
            <span className="material-symbols-outlined" aria-hidden>{open?'expand_more':'chevron_right'}</span>
            <EpisodeImage episode={e}/><strong>{e.title}</strong>
            <b className="hw-list-qty">{duration?sourceTime(duration):'—'}</b>
          </button>
          <input type="checkbox" checked={all} disabled={!e.materials.length}
            ref={el=>{if(el) el.indeterminate=!!picked.length&&!all;}}
            aria-label={e.title+(en?' all chapters':' 전체 챕터 선택')}
            onChange={()=>onChooseMany(e.materials,!all)}/>
        </div>
        {open&&<div className="hw-episode-chapters">
          {e.materials.map(chapter=><div key={chapter.id}>
            <label data-checked={selected(chapter)}>
              <input type="checkbox" checked={selected(chapter)} aria-label={chapter.chapter.title} onChange={()=>onChoose(chapter)}/>
              <strong>{chapter.chapter.title}</strong>
              <span>{sourceTime(chapter.scene.start-e.start)}–{sourceTime(chapter.scene.end-e.start)}</span>
            </label>
            {selected(chapter)&&list([chapter])}
          </div>)}
          {!e.materials.length && <p>{en?'No chapters registered.':'등록된 챕터가 없어요.'}</p>}
        </div>}
      </div>;
    })}
    {!visible.length && <p>{en?'No results.':'검색 결과가 없어요.'}</p>}
  </>;
}
