import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Material } from '../../../lib/homework/materialPlan';
import type { CatalogueMaterial, HomeworkEpisode } from '../../../lib/homework/materialSources';
import { dialogueKey, selectHomeworkMaterial, type ContentSelection } from '../../../lib/homework/materialSelection';
import HomeworkEpisodeBrowser, { type EpisodeView } from './HomeworkEpisodeBrowser';
import FrequentWordPanel, { type FrequentWordView } from './FrequentWordPanel';
import YoutubeHomeworkSource, { YoutubeHomeworkVideo } from './YoutubeHomeworkSource';
import './homework-material-selection.css';

export { selectHomeworkMaterial, type ContentSelection };
type Kind = Material['kind'];
const kinds: Kind[] = ['word','sentence','scene','frequent'];
const category = { word:'categoryWord', sentence:'categorySentence', scene:'categoryScene', frequent:'categoryFrequent' };
const emptyMessage = { word:'noClassWordLists', sentence:'noClassSentenceLists', scene:'noMaterials', frequent:'noMaterials' } as const;
const sourceKey = (source: Material) => source.kind + '/' + source.id;
type Props = {
  episodes: HomeworkEpisode[];
  episodeView: EpisodeView;
  frequentView: FrequentWordView;
  onFrequentView: (view:FrequentWordView)=>void;
  onEpisodeView: (view:EpisodeView)=>void;
  youtubeSources: Material[];
  onAddYoutube: (source: Material) => void;
  onChangeVideos: (source: Material, videos: string[]) => void;
  catalogue: Partial<Record<Kind, CatalogueMaterial[]>>;
  categories: Kind[];
  counts: Record<Kind,number>;
  onChooseMany:(sources:Material[],include:boolean)=>void;
  selected: Record<string, ContentSelection>;
  failed: Kind[];
  onCategory: (kind: Kind) => void;
  onChoose: (source: Material) => void;
  onConfigure: (source: Material, change: ContentSelection) => void;
  onRetry: () => void;
};

function CategoryArt({kind}:{kind:Kind}) {
  return <span aria-hidden="true" className={'hw-category-art art-'+kind}>
    {kind==='word' && <><i>A</i><i>🍎</i></>}
    {kind==='sentence' && <i/>}
    {kind==='scene' && <i>▶</i>}
    {kind==='frequent' && <><i>the</i><i>and</i></>}
  </span>;
}

function Contents({source,settings,onConfigure,onChangeVideos,en}:{source:Material;settings:ContentSelection;onConfigure:Props['onConfigure'];onChangeVideos?:Props['onChangeVideos'];en:boolean}) {
  const chosen = selectHomeworkMaterial(source,settings);
  const chosenCards = new Set(chosen.cards.map(c=>c.id));
  const chosenLines = new Set(chosen.scene?.lines.map(dialogueKey));
  const fullCount = source.cards.length + (source.scene?.lines.length ?? 0);
  const selectedCount = chosen.cards.length + (chosen.scene?.lines.length ?? 0);
  function toggleItem(keys:Set<string>,id:string,field:keyof ContentSelection) {
    const next = new Set(keys);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onConfigure(source,{[field]:Array.from(next)});
  }
  const row=(id:string,english:string,korean:string,keys:Set<string>,field:keyof ContentSelection) =>
    <label className="hw-source-entry" key={field+id}><input type="checkbox" checked={keys.has(id)}
      onChange={()=>toggleItem(keys,id,field)}/><span lang="en">{english}</span><span>{korean}</span></label>;
  return <div className="hw-source-contents">
    {source.youtubeVideos && onChangeVideos && <ol className="hw-youtube-list">{source.youtubeVideos.map((url,index,videos)=>
      <YoutubeHomeworkVideo key={index+'-'+url} url={url} number={index+1} name={source.name} en={en}
        onSave={replacement=>onChangeVideos(source,videos.map((original,i)=>i===index ? replacement : original))}
        onRemove={()=>onChangeVideos(source,videos.filter((_,i)=>i!==index))}/>
    )}</ol>}
    {fullCount>0 && <div className="hw-source-bulk"><button type="button" onClick={()=>onConfigure(source,{
      cardIds:source.cards.map(c=>c.id),lineIds:source.scene?.lines.map(dialogueKey),
    })} disabled={selectedCount===fullCount}>{en?'Select all':'전체 선택'}</button>
      <button type="button" onClick={()=>onConfigure(source,{cardIds:[],lineIds:[]})} disabled={!selectedCount}>{en?'Clear all':'전체 해제'}</button></div>}
    {source.scene && <p className="hw-source-section">{en?'Selected scene':'선택한 장면'} · {source.name}</p>}
    {source.cards.map(c=>{
      if (source.kind!=='sentence' || c.meaning?.trim()) return row(c.id,c.word,c.meaning,chosenCards,'cardIds');
      const meaning=settings.meanings?.[c.id] ?? '';
      return <div className="hw-source-entry" key={'cardIds'+c.id}>
        <input type="checkbox" aria-label={c.word} checked={chosenCards.has(c.id)} onChange={()=>toggleItem(chosenCards,c.id,'cardIds')}/>
        <span lang="en">{c.word}</span>
        <div className="hw-sentence-meaning"><input type="text" aria-label={c.word+(en?' · Korean meaning':' · 한글 뜻')}
          disabled={!chosenCards.has(c.id)} placeholder={en?'Enter Korean meaning':'한글 뜻 입력'} value={meaning}
          onChange={event=>onConfigure(source,{meanings:{...settings.meanings,[c.id]:event.target.value}})}/>
          {!meaning.trim() && <small>{en?'Meaning is missing':'뜻이 비어 있어요'}</small>}</div>
      </div>;
    })}
    {!!source.scene?.lines.length && <p className="hw-source-section">{en?'Dialogue':'대사'}</p>}
    {source.scene?.lines.map(line=>row(dialogueKey(line),line.speaker ? line.speaker+' · '+line.en : line.en,line.ko || '',chosenLines,'lineIds'))}
  </div>;
}

function SourceGroup({kind,rows,en,expanded,setExpanded,...props}:Pick<Props,'selected'|'onChoose'|'onConfigure'> & Partial<Pick<Props,'onChangeVideos'>> & {
  kind:Kind;rows:CatalogueMaterial[];en:boolean;expanded:string[];setExpanded:(keys:string[])=>void;
}) {
  const visible=rows.filter(row=>props.selected[sourceKey(row)] || !row.chapter);
  function toggleSource(source:Material) {
    props.onChoose(source);
  }
  const label=en?{word:'Word list',sentence:'Sentence list',scene:'Scene',frequent:'Vocabulary range'}[kind]:
    {word:'단어장',sentence:'문장 모음',scene:'장면',frequent:'빈출 단어'}[kind];
  return <div className="hw-source-group">
    {visible.map(source=>{
      const key=sourceKey(source);
      const settings=props.selected[key];
      const open=expanded.includes(key);
      const sourceTotal=source.youtubeVideos?.length ?? source.cards.length+(source.scene?.lines.length ?? 0);
      const chosen=settings && selectHomeworkMaterial(source,settings);
      const count=chosen ? chosen.youtubeVideos?.length ?? chosen.cards.length+(chosen.scene?.lines.length ?? 0):0;
      const name=kind==='scene' ? label+' · '+source.name : source.topic || source.name;
      const scopeLabel=source.academyShared ? (en?'Academy-wide':'학원 전체') : '';
      function toggleOpen() {
        setExpanded(open?expanded.filter(k=>k!==key):[...expanded.filter(k=>k!==key),key]);
      }
      return <div className="hw-source-accordion" key={key}>
        <div className={'hw-source-head'+(settings?' is-selected':'')}>
          <button type="button" disabled={!sourceTotal && !source.scene} aria-expanded={open} onClick={toggleOpen}>
            <span className="material-symbols-outlined" aria-hidden>{open?'expand_more':'chevron_right'}</span>
            <strong>{name}</strong>{scopeLabel && <small>{scopeLabel}</small>}
            <b className="hw-list-qty">{chosen && count!==sourceTotal ? count+' / ' : ''}{sourceTotal}{en?'':kind==='sentence'?'문장':'개'}</b></button>
          <input aria-label={[name,scopeLabel,en?'selected':'선택'].filter(Boolean).join(' ')} value={source.id} ref={el=>{if(el) el.indeterminate=count>0 && count<sourceTotal;}} type="checkbox" checked={!!settings} disabled={!sourceTotal && !source.scene}
            onChange={()=>toggleSource(source)}/>
        </div>
        {open && <fieldset disabled={!settings && !!source.youtubeVideos} className="min-w-0"><Contents source={source} settings={settings ?? {cardIds:[],lineIds:[]}} en={en} onConfigure={props.onConfigure} onChangeVideos={props.onChangeVideos}/></fieldset>}
      </div>;
    })}
  </div>;
}

export default function HomeworkMaterialSelection(props: Props) {
  const {t,i18n}=useTranslation('materialHomework');
  const en=i18n.language.startsWith('en');
  const [expanded,setExpanded]=useState<string[]>([]);
  const [queries,setQueries]=useState<Partial<Record<Kind,string>>>({});
  const [youtubeOpen,setYoutubeOpen]=useState(false);
  const id=useId();
  const scroller=useRef<HTMLDivElement>(null);
  const positions=useRef<Partial<Record<Kind,number>>>({});
  const kind=props.categories[0] ?? 'word';
  const query=queries[kind] ?? '';
  const filter=query.trim().toLowerCase();
  const rows=props.catalogue[kind];
  const loading=!rows;
  const failed=props.failed.includes(kind);
  const match=(source:CatalogueMaterial)=>!filter || source.name.toLowerCase().includes(filter)
    || source.cards.some(c=>c.word.toLowerCase().includes(filter)||c.meaning?.toLowerCase().includes(filter));
  const heading=en?{word:'Word lists',sentence:'Sentence collections',scene:'Animations',frequent:'Frequent words'}:
    {word:'단어장 목록',sentence:'문장 모음',scene:'애니메이션 목록',frequent:'빈출 단어 목록'};
  const search=en?'Search '+heading[kind]:{word:'단어장 검색',sentence:'문장 검색',scene:'애니메이션 검색',frequent:'빈출 단어 검색'}[kind];
  const count=kind==='scene'?props.episodes.length+props.youtubeSources.length:rows?.length;
  useLayoutEffect(()=>{
    if(scroller.current) scroller.current.scrollTop=positions.current[kind]??0;
  },[kind,loading]);
  useLayoutEffect(()=>{
    const box=scroller.current;
    const footer=box?.closest('.hw-studio')?.querySelector('footer');
    if (!box || !footer || typeof ResizeObserver==='undefined') return;
    const fit=()=>{
      const top=box.getBoundingClientRect().top;
      if(top>=0) box.style.height=Math.max(220,window.innerHeight-top-footer.getBoundingClientRect().height-36)+'px';
    };
    fit();
    const resize=new ResizeObserver(fit);
    resize.observe(footer);
    if(box.previousElementSibling) resize.observe(box.previousElementSibling);
    window.addEventListener('resize',fit);
    return ()=>{resize.disconnect();window.removeEventListener('resize',fit);};
  },[kind]);
  function list(data:CatalogueMaterial[]) {
    return <SourceGroup {...props} kind={kind} rows={data} en={en} expanded={expanded} setExpanded={setExpanded}/>;
  }
  const visible=rows?.filter(match)??[];
  const none=<p className="p-4">{en?'No results.':'검색 결과가 없어요.'}</p>;
  return <div className="hw-source-studio">
    <div className="hw-category-grid" role="tablist" aria-label={t('choose')}>{kinds.map(k=>
      <button key={k} type="button" data-tour={k === 'word' ? 'hw-words' : undefined} role="tab" id={id+k} aria-selected={kind===k} aria-controls={id}
        className={'hw-category'+(kind===k?' is-selected':'')} onClick={()=>{
          positions.current[kind]=scroller.current?.scrollTop??0;
          props.onCategory(k);
        }}>
        <CategoryArt kind={k}/><strong>{t(category[k])}</strong>
        {props.counts[k]>0 && <span className="hw-tab-count">{props.counts[k]}</span>}
      </button>)}</div>
    <div className="hw-list-tools">
      <h2>{heading[kind]} {!loading&&!failed && <>{count}{en?'':'개'}</>}</h2>
      <div className="flex flex-wrap gap-2">
      <input type="search" aria-label={search} placeholder={search} value={query} onChange={e=>{
        setQueries({...queries,[kind]:e.target.value});
        if(scroller.current) scroller.current.scrollTop=0;
      }}/>
      {kind==='scene' && <button type="button" aria-expanded={youtubeOpen}
        className="rounded-lg border border-primary px-3 py-2 font-bold text-primary"
        onClick={()=>{setYoutubeOpen(!youtubeOpen);if(scroller.current)scroller.current.scrollTop=0;}}>
        {youtubeOpen?(en?'Close form':'입력 닫기'):(en?'+ Add YouTube video':'+ 유튜브 영상 추가')}
      </button>}</div>
    </div>
    <div ref={scroller} className="hw-source-scroll" id={id} role="tabpanel" aria-labelledby={id+kind} tabIndex={0}>
      {kind==='scene' && <>
        {youtubeOpen && <YoutubeHomeworkSource en={en} onAdd={source=>{
          props.onAddYoutube(source);
          setExpanded(previous=>[...previous,sourceKey(source)]);
          setQueries({...queries,scene:''});setYoutubeOpen(false);
        }}/> }
        {list(props.youtubeSources.filter(match))}
      </>}
      {failed?<p role="alert">{t('loadFailed')} <button type="button" onClick={props.onRetry}>{t('reload')}</button></p>:
       !rows?<p role="status">{t('loading')}</p>:
       kind==='frequent'?<FrequentWordPanel rows={rows} view={props.frequentView} onView={props.onFrequentView}
        en={en} match={match} list={list} searching={!!filter}/>:
       kind==='scene'?<HomeworkEpisodeBrowser episodes={props.episodes} view={{...props.episodeView,query}} onView={props.onEpisodeView}
        en={en} selected={chapter=>!!props.selected[sourceKey(chapter)]} onChoose={props.onChoose} onChooseMany={props.onChooseMany} list={list}/>:
       !rows.length?<p>{t(emptyMessage[kind])}</p>:visible.length?list(visible):none}
    </div>
  </div>;
}
