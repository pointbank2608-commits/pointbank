import {useMemo,useState} from 'react';
import type { WordSchoolId } from '../../../lib/curriculumWords';
import type { CatalogueMaterial } from '../../../lib/homework/materialSources';
import { SCHOOL_VOCABULARY_SOURCE } from '../../../lib/schoolWordBooks';
import type {ContentSelection} from '../../../lib/homework/materialSelection';
export type FrequentWordView={school:WordSchoolId;band:string};
const schools=[['elementary','초등','Elementary'],['middle','중등','Middle school'],['high','고등','High school']] as const;
export default function FrequentWordPanel({rows,view,onView,en,selected,onWords}:{
  rows:CatalogueMaterial[]; view:FrequentWordView; onView:(view:FrequentWordView)=>void;en:boolean;
  selected:Record<string,ContentSelection>;onWords:(ids:Set<string>)=>void;
}){
  const [search,setSearch]=useState(''),[focus,setFocus]=useState('');
  const l=(ko:string,eng:string)=>en?eng:ko;
  const matching=rows.filter(r=>r.school?.id===view.school);
  const book=matching.find(r=>r.essential);
  const essential=book?.cards??[];
  const topics=matching.filter(r=>!r.essential);
  const bands=new Map(topics.map(r=>[r.band!.id,r.band!.name]));
  const levels=[...new Set([...(view.school==='elementary'?['lv1','lv2','lv3','lv4','lv5']:[]),...bands.keys()])];
  const chosen=useMemo(()=>new Set(rows.flatMap(r=>{
    const s=selected['frequent/'+r.id];return s?s.cardIds??r.cards.map(c=>c.id):[];
  })),[selected,rows]);
  const groups=new Map<string,Map<string,typeof essential[number]>>();
  const seen=new Set<string>();
  function group(name:string,cards:typeof essential,enabled:boolean){
    for(const c of cards){
      seen.add(c.id);
      if(!enabled || !(c.word+' '+c.meaning).toLowerCase().includes(search.trim().toLowerCase()))continue;
      if(!groups.has(name))groups.set(name,new Map());
      groups.get(name)!.set(c.id,c);
    }
  }
  for(const r of topics)group(r.topic||r.name,r.cards,!view.band||view.band===r.band?.id);
  for(const c of essential)if(!seen.has(c.id))group(c.category||l('기타','Other'),[c],!view.band||('level' in c&&view.band==='lv'+c.level));
  const current=groups.has(focus)?focus:[...groups.keys()][0];
  const words=[...(groups.get(current)?.values()??[])];
  const matches=[...groups.values()].flatMap(m=>[...m.values()]);
  const all=(cards:typeof essential)=>cards.length>0&&cards.every(c=>chosen.has(c.id));
  function toggle(cards:typeof essential,include=!all(cards)){
    const next=new Set(chosen);
    for(const c of cards)if(include)next.add(c.id);else next.delete(c.id);
    onWords(next);
  }
  const extra=new Set(topics.flatMap(r=>r.cards.filter(c=>chosen.has(c.id)).map(c=>c.id)));
  for(const c of essential)extra.delete(c.id);
  const n=essential.filter(c=>chosen.has(c.id)).length;
  return <div className="hw-bank">
    <div className="hw-inline-tabs">{schools.map(([id,name,english])=><button type="button" key={id} aria-pressed={view.school===id} onClick={()=>{onView({school:id,band:''});setFocus('');setSearch('')}}>{l(name,english)}</button>)}
      <input type="search" aria-label={l('단어 검색','Word search')} placeholder={l('단어 검색','Word search')} value={search} onChange={e=>setSearch(e.target.value)}/>
    </div>
    {book&&<><label className="hw-essential"><input type="checkbox" disabled={!essential.length} checked={all(essential)} ref={el=>{if(el)el.indeterminate=n>0&&n<essential.length}} onChange={()=>toggle(essential)}/>
      {book.school?.name} {l('필수','essential')} {essential.length}{l('단어 전체 선택',' words · select all')}
      <span>{n} / {essential.length}{l('개 선택',' selected')}</span></label>
      <small>{l('교육과정 핵심','Core')} {book.essential?.coreCount} · {l('확장','Extension')} {book.essential?.extensionCount} · <a target="_blank" rel="noreferrer" className="underline" href={SCHOOL_VOCABULARY_SOURCE}>{l('교육과정 어휘 출처','Curriculum source')}</a>
      {!!extra.size&&l(' · 필수 목록 외 '+extra.size+'개 선택',' · '+extra.size+' extra words selected')}
      {!!book.essential?.missing&&l(' · 일부 항목을 불러오지 못했어요.',' · Some words unavailable.')}</small></>}
    <div className="flex items-center flex-wrap gap-3 my-2"><h2 className="grow font-bold">{l('주제별로 고르기','Choose by topic')}</h2>
      {(search||view.band)&&<button type="button" className="text-primary" disabled={!matches.length} onClick={()=>toggle(matches)}>{l('필터 결과 ','Filtered ')}{all(matches)?l('전체 해제','clear'):l('전체 선택','select all')}</button>}
      <select aria-label={l('레벨','Level')} value={view.band} onChange={e=>onView({...view,band:e.target.value})}><option value="">{l('전체 레벨','All levels')}</option>
      {levels.map(id=><option value={id} disabled={!bands.has(id)} key={id}>{id.startsWith('lv')?l('레벨 ','Level ')+id.slice(2):bands.get(id)}{!bands.has(id)&&l(' 준비 중',' coming soon')}</option>)}</select>
    </div>
    {current?<div className="hw-topic-grid"><nav>{[...groups].map(([name,m])=><button type="button" key={name} aria-pressed={current===name} onClick={()=>setFocus(name)}>{name}<small>{m.size}{!en&&'개'}</small></button>)}</nav>
      <div key={current}><div className="flex justify-between font-bold p-2"><strong>{current} {words.length}{!en&&'개'}</strong><button type="button" className="text-primary" onClick={()=>toggle(words)}>{all(words)?l('전체 해제','Clear all'):l('전체 선택','Select all')}</button></div>
        <div className="hw-topic-words">{words.map(c=><label key={c.id}><input type="checkbox" checked={chosen.has(c.id)} onChange={()=>toggle([c])}/><span><b>{c.word}</b> {c.meaning}</span></label>)}</div></div>
    </div>:<p>{l('검색 결과가 없어요.','No results.')}</p>}
  </div>
}
