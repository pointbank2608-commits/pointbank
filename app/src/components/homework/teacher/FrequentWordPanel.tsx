import { useId, useState, type ReactNode } from 'react';
import type { WordSchoolId } from '../../../lib/curriculumWords';
import type { CatalogueMaterial } from '../../../lib/homework/materialSources';
import type { ContentSelection } from '../../../lib/homework/materialSelection';
import './frequent-word-panel.css';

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

function Topic({row, selected, choose, en}:{row:CatalogueMaterial;selected:boolean;choose:()=>void;en:boolean}) {
  const [open,setOpen]=useState(false);
  const wordsId=useId();
  return <li>
    <div className="hw-frequent-topic">
      <label><input type="checkbox" checked={selected} onChange={choose}/>{row.topic}</label>
      <button type="button" aria-label={row.topic+(en?' word preview':' 단어 미리보기')} aria-expanded={open}
        aria-controls={open ? wordsId : undefined} onClick={()=>setOpen(!open)}>
        <span className="material-symbols-outlined" aria-hidden="true">{open?'expand_more':'chevron_right'}</span>
      </button>
    </div>
    {open && <ul id={wordsId} className="hw-frequent-words">{row.cards.map(card=>
      <li key={card.id}><b lang="en">{card.word}</b><span>{card.meaning}</span></li>
    )}</ul>}
  </li>;
}

export default function FrequentWordPanel({rows,view,onView,selected,onChoose,next,status,en}:{
  rows:CatalogueMaterial[];view:FrequentWordView;onView:(view:FrequentWordView)=>void;
  selected:Record<string,ContentSelection>;onChoose:(source:CatalogueMaterial)=>void;
  next:ReactNode;status:ReactNode;en:boolean;
}) {
  const title=useId();
  const availableSchools=new Set(rows.map(row=>row.school?.id));
  const school=availableSchools.has(view.school) ? view.school : schools.find(s=>availableSchools.has(s.id))?.id ?? 'elementary';
  const schoolRows=rows.filter(row=>row.school?.id===school);
  const availableBands=new Set(schoolRows.flatMap(row=>row.band ? [row.band.id] : []));
  const bands=school==='elementary' ? [...new Set([...elementaryBands,...availableBands])] : [...availableBands];
  const band=availableBands.has(view.band) ? view.band : bands.find(id=>availableBands.has(id));
  const activeRows=schoolRows.filter(row=>row.band?.id===band);
  const grouped=groups.map(group=>({...group,rows:group.topics.flatMap(topic=>activeRows.filter(row=>row.topic===topic))}));
  const rest=activeRows.filter(row=>!groups.some(group=>group.topics.includes(row.topic ?? '')));
  if(rest.length) grouped.push({ko:'그 밖의 주제',en:'Other topics',topics:[],rows:rest});
  const count=rows.filter(row=>selected['frequent/'+row.id]).length;
  const soon=en?'Coming soon':'준비 중';
  return <section className="hw-frequent-panel" aria-labelledby={title}>
    <h2 id={title}>{en?'Choose frequent words':'빈출 단어 선택'}</h2>
    <div className="hw-frequent-row"><strong>{en?'School':'학교급'}</strong>
      <div className="hw-frequent-schools" role="group" aria-label={en?'School':'학교급'}>{schools.map(s=>
        <button key={s.id} type="button" disabled={!availableSchools.has(s.id)} aria-pressed={school===s.id && availableSchools.has(s.id)}
          onClick={()=>onView({school:s.id,band:s.id===school && band ? band : ''})}>
          {en?s.en:s.ko}{!availableSchools.has(s.id) && !status && <small>{soon}</small>}
        </button>)}</div>
    </div>
    <div className="hw-frequent-row"><strong>{en?'Level':'레벨'}</strong>
      <div className="hw-frequent-bands" role="group" aria-label={en?'Level':'레벨'}>{bands.map(id=>
        <button key={id} type="button" aria-pressed={id===band} disabled={!availableBands.has(id)} onClick={()=>onView({school,band:id})}>
          {id.startsWith('lv')?(en?'Level ':'레벨 ')+id.slice(2):schoolRows.find(row=>row.band?.id===id)?.band?.name}
          {!availableBands.has(id) && !status && <small>{soon}</small>}
        </button>)}</div>
    </div>
    <div className="hw-frequent-row"><strong>{en?'Topics':'주제 선택'}</strong>
      <div className="hw-frequent-groups">{status || (!activeRows.length && <p>{en?'No topics available.':'등록된 주제가 없어요.'}</p>)}
        {grouped.filter(group=>group.rows.length).map(group=><section className="hw-frequent-group" key={group.ko}>
          <h3>{en?group.en:group.ko}</h3>
          <ul>{group.rows.map(row=><Topic key={row.id} row={row} en={en} selected={!!selected['frequent/'+row.id]} choose={()=>onChoose(row)}/>)}</ul>
        </section>)}
      </div>
    </div>
    <div className="hw-frequent-footer"><strong aria-live="polite">{en?`${count} topics selected`:`선택한 주제 ${count}개`}</strong>{next}</div>
  </section>;
}
