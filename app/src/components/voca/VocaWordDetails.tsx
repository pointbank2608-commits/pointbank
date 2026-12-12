import { useEffect,useState } from 'react';
import { speak } from '../../lib/speech';
import { loadVocaBook,type VocaCard } from '../../lib/ttukttakVoca';

const posNames:Record<string,string>={n:'명사',v:'동사',a:'형용사',r:'부사'};
export default function VocaWordDetails({card,onAudio}: {card:VocaCard;onAudio?:()=>void}) {
 const [audioError,setAudioError]=useState(false);
 useEffect(()=>()=>{if('speechSynthesis' in window)window.speechSynthesis.cancel();},[]);
 function play(text:string,rate=0.85) {
  if(!('speechSynthesis' in window)){setAudioError(true);return;}
  onAudio?.();speak(text,rate);
 }
 return <article className="voca-details">
  <div className="voca-word-heading">{card.imageUrl&&<img src={card.imageUrl} alt="" loading="lazy"/>}<div><p className="voca-eyebrow">{card.pos}</p><h3 lang="en">{card.word}</h3><p className="voca-meaning">{card.meaning}</p></div></div>
  <section aria-label="발음"><h4>미국식 발음</h4><p lang="en" className="voca-ipa">{card.pronunciations.map(p=>`${p.text} ${p.ipa??'(발음 기호 미수록)'}`).join(' · ')}</p>
   {card.pronunciationKind==='components'&&<p className="voca-note">낱말별 발음 기호예요. 표현 전체의 강세와 연음은 소리로 함께 확인하세요.</p>}
   <div className="voca-actions"><button type="button" onClick={()=>play(card.word)}>단어 듣기</button><button type="button" onClick={()=>play(card.word,0.65)}>천천히 듣기</button></div>
   <p className="voca-note">기기 합성 음성이에요. 기기의 영어 음성에 따라 억양이 달라질 수 있어요. 듣기는 발음 정확도를 평가하지 않아요.</p>{audioError&&<p role="status">이 기기에서는 음성 재생을 지원하지 않아요.</p>}
  </section>
  <section><h4>예문</h4><p lang="en" className="voca-example">{card.example}</p><button type="button" onClick={()=>play(card.example)}>예문 듣기</button></section>
  <section><h4>뜻별 유의어·반의어</h4>
   <p className="voca-note">같은 철자라도 뜻과 품사가 다르면 바꿔 쓸 수 없어요. 아래 영어 풀이에 해당하는 관계예요.</p>
   {card.senses.length?<div className="voca-senses">{card.senses.map((s,i)=><details key={s.id} open={i===0}><summary>{posNames[s.pos]??s.pos} · <span lang={s.source==='classbank'?'ko':'en'}>{s.definition}</span></summary>
    <div className="voca-relation"><strong>{s.source==='classbank'?'유의어·가까운 표현':'유의어'}</strong>{s.synonyms.length?s.synonyms.map(w=><button type="button" key={w} lang="en" onClick={()=>play(w)}>{w} <span aria-hidden>♪</span></button>):<span>이 뜻에서 사전에 함께 수록된 유의어가 없어요.</span>}</div>
    <div className="voca-relation"><strong>{s.source==='classbank'?'반의어·반대 표현':'반의어'}</strong>{s.antonyms.length?s.antonyms.map(w=><button type="button" key={w} lang="en" onClick={()=>play(w)}>{w} <span aria-hidden>♪</span></button>):<span>이 뜻에서 확인된 직접 반의어가 없어요.</span>}</div>
   </details>)}</div>:<p>이 표현의 뜻별 유의어·반의어는 현재 참고 사전에 수록되어 있지 않아요.</p>}
  </section>
 </article>;
}

/** Only mount after the existing runner has revealed the study card/answer. */
export function VocaStudyReference({word,meaning,onAudio,onReveal}:{word:string;meaning:string;onAudio?:()=>void;onReveal?:()=>void}) {
 const [card,setCard]=useState<VocaCard|null>(null);
 const [open,setOpen]=useState(false),[loaded,setLoaded]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{let live=true;if(!open)return;setLoaded(false);setFailed(false);setCard(null);void loadVocaBook().then(b=>{if(live){setCard(b.items.find(c=>c.word.toLowerCase()===word.toLowerCase()&&c.meaning===meaning)??null);setLoaded(true);}}).catch(()=>{if(live)setFailed(true);});return()=>{live=false;};},[word,meaning,open]);
 return <details className="voca-reference" data-voca-version="2026-12-12-v1" open={open} onToggle={e=>{setOpen(e.currentTarget.open);if(e.currentTarget.open)onReveal?.();}}><summary>발음·유의어·반의어 더 보기</summary>{open&&(card?<VocaWordDetails card={card} onAudio={onAudio}/>:<p>{failed?'추가 자료를 불러오지 못했어요. 닫았다 다시 열어 주세요.':loaded?'이 단어와 뜻에 연결된 추가 자료가 아직 없어요.':'추가 자료를 불러오는 중이에요.'}</p>)}</details>;
}
