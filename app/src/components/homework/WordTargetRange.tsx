import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { playSfx } from '../../lib/gameSfx';
import type { HwQuestion } from '../../lib/homework/types';
import './word-target-range.css';

export default function WordTargetRange({rounds,onFinish}:{rounds:HwQuestion[];onFinish:(points:number)=>void}) {
  const {i18n}=useTranslation(), english=i18n.language.startsWith('en');
  const [index,setIndex]=useState(0),[hits,setHits]=useState(0),[shot,setShot]=useState<number|null>(null);
  const q=rounds[index];
  function fire(option:number) {
    if(shot!==null) return;
    const hit=option===q.correct;
    playSfx(hit?4015:4025); setShot(option);
    if(hit) setHits(h=>h+1);
  }
  const correct = shot === q.correct;
  return <section className="hw-range">
    <header><b>{english?'Word targets':'단어 슈팅'}</b><span>{index+1} / {rounds.length} · {hits}{english?' pts':'점'}</span></header>
    <div className="hw-range-prompt"><h2>{q.prompt}</h2><p>{english?'Tap the matching target.':'뜻에 맞는 단어 과녁을 맞혀요.'}</p></div>
    <div key={q.id} className={'hw-range-lanes'+(shot!==null?' stopped':'')}>
      {q.choices?.map((word,i)=><div className="hw-range-lane" key={i}>
        <button type="button" className={shot===i?(correct?'hit':'miss'):''} disabled={shot!==null} onClick={()=>fire(i)}>
          <span className="hw-range-disc" aria-hidden="true">{shot===i && <i>{correct?'★':'×'}</i>}</span>
          <span className="hw-range-name">{word}</span>
        </button>
      </div>)}
    </div>
    {shot!==null && <footer><strong role="status">{correct?(english?'Hit! +1':'명중! +1점'):(english?'Answer · ':'정답 · ')+q.choices?.[Number(q.correct)]}</strong>
      <button onClick={()=>{if(index+1===rounds.length) onFinish(hits);else {setIndex(index+1);setShot(null);}}}>{english?'Continue':'다음'} →</button></footer>}
  </section>;
}
