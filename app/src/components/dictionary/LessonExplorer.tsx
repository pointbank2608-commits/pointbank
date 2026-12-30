import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOptionalLessonRunner } from '../../context/LessonRunnerContext';
import { loadWordBank } from '../../lib/wordBankCache';
import { WORD_BANK_CATEGORIES, isIdiomEntry } from '../../lib/wordBankCategories';
import { explorerPlan, inScope, resolveExplorer, type ExplorerPlan, type ExplorerSlide } from '../../lib/lessonExplorer';
import type { WordBankEntry } from '../../lib/types';
import AccessibleDialog from '../AccessibleDialog';
import DictionarySceneGame from './DictionarySceneGame';
import ExplorerCover from './ExplorerCover';
import './lesson-explorer.css';

function useBank() {
  const [bank,setBank]=useState<WordBankEntry[]>();
  useEffect(()=>{
    if(bank)return;
    let active=true;
    void loadWordBank().then(data=>{if(active)setBank(data);});
    return ()=>{active=false;};
  },[bank]);
  const {t}=useTranslation();
  const status=!bank?<p role="status">{t('common.loading')}</p>:!bank.length?
    <button type="button" onClick={()=>setBank(undefined)}>{t('dictionaryScene.bankRetry')}</button>:null;
  return {bank,status};
}

export function ExplorerSetup({initial,replace=false,onClose,apply}:{
  initial?:ExplorerPlan;replace?:boolean;onClose:()=>void;apply:(p:ExplorerPlan)=>void;
}){
  const {t}=useTranslation();
  const {bank,status}=useBank();
  return <AccessibleDialog label={t('dictionaryScene.setup')} className="explorer-dialog" onClose={onClose}>
    <div className="explorer-setup">
      <header><h2>{t('dictionaryScene.setup')}</h2><button type="button" onClick={onClose}>{t('common.close')}</button></header>
      {status??<ExplorerForm initial={initial} replace={replace} bank={bank!} apply={apply}/>}
    </div>
  </AccessibleDialog>;
}

function ExplorerForm({initial,bank,replace,apply}:{
  initial?:ExplorerPlan;bank:WordBankEntry[];replace:boolean;apply:(p:ExplorerPlan)=>void;
}){
  const {t}=useTranslation();
  const tr=(key:string,args?:Record<string,unknown>)=>t('dictionaryScene.'+key,args);
  const [idioms,setIdioms]=useState(initial?.idioms??false);
  const [mode,setMode]=useState(initial?.mode??'learn');
  const [category,setCategory]=useState(initial?.category??'동물');
  const [selected,setSelected]=useState<Set<string>|null>(()=>initial?new Set(initial.entryIds):null);
  const [query,setQuery]=useState('');
  const [limit,setLimit]=useState(80);
  const [preview,setPreview]=useState(false);
  const categories=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const item of bank){
      if(isIdiomEntry(item)!==idioms)continue;
      for(const c of new Set([item.category,...(item.extra_categories??[])])){
        if(c)counts.set(c,(counts.get(c)??0)+1);
      }
    }
    return [...new Set([...WORD_BANK_CATEGORIES,...counts.keys()])].filter(c=>counts.has(c)).map(c=>({name:c,count:counts.get(c)}));
  },[bank,idioms]);
  const current=categories.find(c=>c.name===category)?.name??categories[0]?.name??'';
  const entries=useMemo(()=>bank.filter(e=>inScope(e,current,idioms)),[bank,current,idioms]);
  const chosen=useMemo(()=>selected?entries.filter(e=>selected.has(e.id)):entries,[entries,selected]);
  const q=query.trim().toLowerCase();
  const results=q?entries.filter(e=>e.word.toLowerCase().includes(q)||e.meaning.includes(q)):entries;
  const plan=useMemo(()=>explorerPlan(current,idioms,mode,chosen),[current,idioms,mode,chosen]);
  function reset(c:string,phrases:boolean){
    setCategory(c);setIdioms(phrases);setSelected(null);setQuery('');setLimit(80);
  }
  function toggle(items:WordBankEntry[],checked:boolean){
    const next=new Set(chosen.map(e=>e.id));
    for(const e of items){if(checked)next.add(e.id);else next.delete(e.id);}
    setSelected(next);
  }
  const checked=selected??new Set(entries.map(e=>e.id));
  if(preview)return <><button type="button" onClick={()=>setPreview(false)}>‹ {tr('backSetup')}</button><ExplorerPlayer plan={plan}/></>;
  return <>
    <div className="explorer-filters">
      <label>{tr('source')}<select value={String(idioms)} onChange={e=>reset('',e.target.value==='true')}>
        <option value="false">{tr('word')}</option><option value="true">{tr('phrases')}</option>
      </select></label>
      <label>{t('dictionary.categoryLabel')}<select value={current} onChange={e=>reset(e.target.value,idioms)}>
        {categories.map(c=><option key={c.name} value={c.name}>{c.name} · {c.count}</option>)}
      </select></label>
      <label>{tr('startMode')}<select value={mode} onChange={e=>setMode(e.target.value==='quiz'?'quiz':'learn')}>
        <option value="learn">{tr('learn')}</option><option value="quiz">{tr('quiz')}</option>
      </select></label>
    </div>
    <p>{tr('scopeNote')}</p>
    {initial&&selected&&selected.size!==chosen.length&&<p role="alert">{tr('changedScope')}</p>}
    <div className="explorer-tools">
      <input type="search" aria-label={tr('filter')} placeholder={tr('filter')} value={query} onChange={e=>{setQuery(e.target.value);setLimit(80);}}/>
      <button type="button" onClick={()=>setSelected(null)}>{tr('all')}</button>
      <button type="button" onClick={()=>setSelected(new Set())}>{tr('none')}</button>
      {q&&<button type="button" disabled={!results.length} onClick={()=>setSelected(new Set(results.map(e=>e.id)))}>{tr('onlyResults')}</button>}
    </div>
    <div className="explorer-list">
      {results.slice(0,limit).map(e=><label key={e.id}>
        <input type="checkbox" checked={checked.has(e.id)} onChange={event=>toggle([e],event.target.checked)}/>
        <span><b lang="en">{e.word}</b><small>{e.part_of_speech} · {e.meaning}</small></span>
      </label>)}
      {!results.length&&<p>{tr('empty')}</p>}
      {results.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+80)}>{tr('more')}</button>}
    </div>
    <footer>
      <strong aria-live="polite">{tr('countSelected',{count:chosen.length,total:entries.length})}</strong>
      <button type="button" disabled={!chosen.length} onClick={()=>setPreview(true)}>{t('lessonUx.preview')}</button>
      <button type="button" className="explorer-save" disabled={!chosen.length} onClick={()=>apply(plan)}>{tr(initial?'apply':replace?'replace':'insert')}</button>
    </footer>
  </>;
}

export function ExplorerDetail({plan,apply}:{plan:ExplorerPlan;apply:(p:ExplorerPlan)=>void}){
  const {t}=useTranslation();
  const [open,setOpen]=useState(false);
  return <div className="explorer-detail">
    <div><ExplorerCover category={plan.category}/></div>
    <p><strong>{plan.category} · {t('dictionaryScene.'+(plan.idioms?'phrases':'word'))}</strong><br/>
      {t('dictionaryScene.planSummary',{count:plan.entryIds.length,mode:t('dictionaryScene.'+plan.mode)})}</p>
    <button type="button" onClick={()=>setOpen(true)}>{t('dictionaryScene.backSetup')}</button>
    {open&&<ExplorerSetup initial={plan} onClose={()=>setOpen(false)} apply={p=>{apply(p);setOpen(false);}}/>}
  </div>;
}

export function ExplorerPlayer({plan,liveSlide}:{plan:ExplorerPlan;liveSlide?:ExplorerSlide}){
  const {t}=useTranslation();
  const {bank,status}=useBank();
  const context=useOptionalLessonRunner();
  const step=context?.runner?.steps[context.runner.stepIndex];
  const emit=liveSlide&&step?.slideId===liveSlide.id&&step.kind==='wordExplorer'?context?.recordExplorerAction:undefined;
  const data=useMemo(()=>bank?resolveExplorer(plan,bank):null,[bank,plan]);
  const observe=useCallback((action:'audio'|'hint'|'submitted'|'revealed'|'shown',id:string)=>{
    const index=plan.entryIds.indexOf(id);
    if(index>=0)emit?.(action,index);
  },[emit,plan]);
  if(status)return status;
  if(!data?.valid)return <p role="alert" className="p-6">{t('dictionaryScene.changedScope')}</p>;
  return <div className="explorer-player">
    <DictionarySceneGame scene={data.scene} targets={data.targets} initialMode={plan.mode} onGroupAction={emit?observe:undefined}/>
  </div>;
}
