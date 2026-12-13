import type { ReactNode } from 'react';
import type { WordSchoolId } from '../../../lib/curriculumWords';
import type { CatalogueMaterial } from '../../../lib/homework/materialSources';
import { SCHOOL_VOCABULARY_SOURCE } from '../../../lib/schoolWordBooks';

export type FrequentWordView = {school: WordSchoolId; band: string};
const schools = [
  {id:'elementary', ko:'초등', en:'Elementary'},
  {id:'middle', ko:'중등', en:'Middle school'},
  {id:'high', ko:'고등', en:'High school'},
] as const;
const elementaryBands = ['lv1','lv2','lv3','lv4','lv5'];
const groups = [
  {ko:'나와 생활', en:'Daily life', topics:['사람/가족','몸','음식','감정','외모','옷','성격','일상생활','건강/질병','맛/질감','취미/오락','스포츠','음악','동작','상태','인사/표현']},
  {ko:'학교와 주변', en:'School and surroundings', topics:['사물','학교/문구','장소','집/가구','색깔','숫자/시간','요일/달력','행사/활동','휴일/기념일','장난감','직업','쇼핑','돈','교실 영어','독해/이야기','기능어','의문사','생각/소통','사회/제도','일/경제','학문/지식']},
  {ko:'자연과 이동', en:'Nature and travel', topics:['동물','자연/날씨','교통','나라/세계','위치/방향','환경','우주','과학','과학기술','재료','모양','크기']},
];

export default function FrequentWordPanel({rows,view,onView,en,match,list,searching}:{
  rows:CatalogueMaterial[]; view:FrequentWordView; onView:(v:FrequentWordView)=>void; en:boolean;
  match:(row:CatalogueMaterial)=>boolean;list:(rows:CatalogueMaterial[])=>ReactNode;searching:boolean;
}) {
  const schoolRows=rows.filter(r=>r.school?.id===view.school);
  const ids=schoolRows.flatMap(r=>r.band&&!r.essential?[r.band.id]:[]);
  const levels=[...new Set([...(view.school==='elementary'?elementaryBands:[]),...ids])];
  const band=ids.includes(view.band)?view.band:ids[0];
  const visible=searching?rows.filter(match):schoolRows.filter(r=>r.essential||r.band?.id===band);
  const rest=visible.filter(r=>!r.essential&&!groups.some(g=>g.topics.includes(r.topic??'')));
  const soon=en?'Coming soon':'준비 중';
  return <>
    {!searching&&<div className="hw-band-filter">
      <div>{schools.map(s=><button type="button" key={s.id} aria-pressed={view.school===s.id}
        disabled={!rows.some(r=>r.school?.id===s.id)} onClick={()=>onView({school:s.id,band:'lv1'})}>
        {en?s.en:s.ko} {!rows.some(r=>r.school?.id===s.id)&&soon}</button>)}</div>
      <div>{levels.map(id=><button type="button" key={id} disabled={!ids.includes(id)} aria-pressed={band===id}
        onClick={()=>onView({...view,band:id})}>{id.startsWith('lv')?(en?'Level ':'레벨 ')+id.slice(2):schoolRows.find(r=>r.band?.id===id)?.band?.name}
        {!ids.includes(id)&&' '+soon}</button>)}</div>
    </div>}
    {visible.filter(r=>r.essential).map(r=><section key={r.id}>
      {list([r])}
      <small className="block px-4 py-2">{en?'Core':'교육과정 핵심'} {r.essential?.coreCount} · {en?'Extension':'확장'} {r.essential?.extensionCount}
        {' · '}<a target="_blank" rel="noreferrer" href={SCHOOL_VOCABULARY_SOURCE}>{en?'Curriculum source':'교육과정 어휘 출처'}</a>
        {!!r.essential?.missing&&(en?' · Some entries unavailable':' · 일부 항목을 불러오지 못했어요.')}</small>
    </section>)}
    {searching?list(visible.filter(r=>!r.essential).map(r=>({...r,topic:r.name}))):<>
      {groups.map(g=>{
        const entries=g.topics.flatMap(topic=>visible.filter(r=>!r.essential&&r.topic===topic));
        return entries.length?<section key={g.ko}><h3 className="p-3 font-bold">{en?g.en:g.ko}</h3>{list(entries)}</section>:null;
      })}
      {list(rest)}
    </>}
    {!visible.length&&<p>{en?'No results.':'검색 결과가 없어요.'}</p>}
  </>;
}
