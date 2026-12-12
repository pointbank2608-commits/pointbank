import { type CSSProperties, useId, useLayoutEffect, useRef, useState } from 'react';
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
          placeholder={en?'Enter Korean meaning':'한글 뜻 입력'} value={meaning}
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
    const key = sourceKey(source);
    const otherExpanded = expanded.filter(value=>value!==key);
    setExpanded(props.selected[key] ? otherExpanded : [...otherExpanded,key]);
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
      const name=kind === 'word' || kind === 'sentence' ? source.name : label+' · '+source.name;
      const scopeLabel=source.academyShared ? (en?'Academy-wide':'학원 전체') : '';
      function toggleOpen() {
        setExpanded(open?expanded.filter(k=>k!==key):[...expanded.filter(k=>k!==key),key]);
      }
      return <div className="hw-source-accordion" key={key}>
        <div className={'hw-source-head'+(settings?' is-selected':'')}>
          <button type="button" disabled={!sourceTotal && !source.scene} aria-expanded={open} onClick={toggleOpen}>
            <span className="material-symbols-outlined" aria-hidden>{open?'expand_less':'expand_more'}</span>
            <strong>{name}</strong>{scopeLabel && <small>{scopeLabel}</small>}
            {chosen && <small>{count}/{sourceTotal}{en?' selected':'개 선택'}</small>}</button>
          <input aria-label={[name,scopeLabel,en?'selected':'선택'].filter(Boolean).join(' ')} value={source.id} type="checkbox" checked={!!settings} disabled={!sourceTotal && !source.scene}
            onChange={()=>toggleSource(source)}/>
        </div>
        {open && <fieldset disabled={!settings} className="min-w-0"><Contents source={source} settings={settings ?? {cardIds:[],lineIds:[]}} en={en} onConfigure={props.onConfigure} onChangeVideos={props.onChangeVideos}/></fieldset>}
      </div>;
    })}
  </div>;
}

export default function HomeworkMaterialSelection(props: Props) {
  const {t,i18n}=useTranslation('materialHomework');
  const en=i18n.language.startsWith('en');
  const [expanded,setExpanded]=useState<string[]>(()=>Object.keys(props.selected));
  const id = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const requestedSection = useRef<Kind | null>(null);
  function toggleSection(kind: Kind) {
    requestedSection.current = props.categories.includes(kind) ? null : kind;
    props.onCategory(kind);
  }
  useLayoutEffect(() => {
    const kind = requestedSection.current;
    requestedSection.current = null;
    const area = scroller.current;
    const section = area?.querySelector<HTMLElement>(`[data-kind="${kind}"]`);
    if (!area || !section) return;
    // Bring the headers clear of the sticky footer on short phone screens.
    area.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const viewport = area.getBoundingClientRect();
    const bounds = section.getBoundingClientRect();
    if (bounds.top < viewport.top) area.scrollTop += bounds.top - viewport.top;
    else if (bounds.bottom > viewport.bottom) area.scrollTop += bounds.bottom - viewport.bottom;
  }, [props.categories]);
  const labels = {word:t('wordLists'),sentence:t('sentenceLists'),scene:t(category.scene),frequent:t(category.frequent)};
  function contents(kind: Kind) {
    const rows = props.catalogue[kind];
    const failure = props.failed.includes(kind);
    const status = failure ? <p role="alert">{t('loadFailed')} <button type="button" onClick={props.onRetry}>{t('reload')}</button></p>
      : !rows ? <p role="status">{t('loading')}</p> : null;
    if (kind === 'frequent') return <FrequentWordPanel rows={rows ?? []} view={props.frequentView} onView={props.onFrequentView}
      selected={props.selected} onChoose={props.onChoose} en={en} next={null} status={status}/>;
    if (kind === 'scene') return <>
      <YoutubeHomeworkSource en={en} onAdd={source=>{
        props.onAddYoutube(source);
        setExpanded(previous=>[...previous,sourceKey(source)]);
      }}/>
      {!!props.youtubeSources.length && <SourceGroup kind="scene" rows={props.youtubeSources} en={en} expanded={expanded} setExpanded={setExpanded}
        selected={props.selected} onChoose={props.onChoose} onConfigure={props.onConfigure} onChangeVideos={props.onChangeVideos}/>}
      {status ?? <HomeworkEpisodeBrowser episodes={props.episodes} view={props.episodeView} onView={props.onEpisodeView} next={null} en={en}
        selected={chapter=>!!props.selected[sourceKey(chapter)]} onChoose={props.onChoose}/>}
      {props.episodes.some(e=>e.materials.some(c=>props.selected[sourceKey(c)])) && <SourceGroup kind="scene" rows={rows ?? []} en={en}
        expanded={expanded} setExpanded={setExpanded} selected={props.selected} onChoose={props.onChoose} onConfigure={props.onConfigure}/>}
    </>;
    if (status) return status;
    return rows?.length ? <SourceGroup kind={kind} rows={rows} en={en} expanded={expanded} setExpanded={setExpanded}
      selected={props.selected} onChoose={props.onChoose} onConfigure={props.onConfigure}/> : <p>{t(emptyMessage[kind])}</p>;
  }
  return <div className="hw-source-studio">
    <div className="hw-category-grid">{kinds.map(kind=><label key={kind} className={'hw-category'+(props.categories.includes(kind)?' is-selected':'')}>
      <input type="checkbox" checked={props.categories.includes(kind)} aria-controls={id+kind} onChange={()=>toggleSection(kind)}/>
      <CategoryArt kind={kind}/><strong>{t(category[kind])}</strong></label>)}</div>
    <div ref={scroller} className="hw-source-scroll" style={{'--open-count': Math.max(1, props.categories.length)} as CSSProperties}
      role="region" aria-label={t('choose')} tabIndex={0}>
      {kinds.map(kind=>{
        const open=props.categories.includes(kind);
        const count=kind==='scene' ? props.episodes.length : props.catalogue[kind]?.length;
        return <section key={kind} data-kind={kind}>
          <button className="hw-source-heading" type="button" aria-expanded={open} aria-controls={id+kind} onClick={()=>toggleSection(kind)}>
            <span className="material-symbols-outlined" aria-hidden>{open?'expand_more':'chevron_right'}</span>
            <strong>{labels[kind]}</strong>
            {open && props.catalogue[kind] && !props.failed.includes(kind) && <small>{count}{en?'':'개'}</small>}
          </button>
          <div id={id+kind} hidden={!open} className="hw-source-section-body" role="region" aria-label={labels[kind]} tabIndex={0}>{open && contents(kind)}</div>
        </section>;
      })}
    </div>
  </div>;
}
