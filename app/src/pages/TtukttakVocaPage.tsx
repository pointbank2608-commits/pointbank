import { useEffect,useMemo,useRef,useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { loadVocaBook,vocaAct,vocaExpose,vocaStart,vocaState,vocaSummary,VOCA_BANDS,VOCA_SKILLS,type VocaBand,type VocaBook,type VocaCard,type VocaState,type VocaSummary } from '../lib/ttukttakVoca';
import { useLearningActivity } from '../lib/learningSensors/useLearningActivity';
import { speak } from '../lib/speech';
import VocaWordDetails from '../components/voca/VocaWordDetails';
import WordMemoryAssignModal from '../components/wordMemory/WordMemoryAssignModal';
import '../styles/ttukttak-voca.css';
const stopSpeaking=()=>{if('speechSynthesis' in window)window.speechSynthesis.cancel();};

export default function TtukttakVocaPage(){
 const {session,isAdmin,isStaff}=useAuth();
 const actor=session?.user.id;
 const [book,setBook]=useState<VocaBook|null>(null),[summary,setSummary]=useState<VocaSummary|null>(null);
 const [state,setState]=useState<VocaState|null>(null),[view,setView]=useState<'home'|'study'|'browse'>('home');
 const [band,setBand]=useState<VocaBand>('all'),[newLimit,setNewLimit]=useState(10),[search,setSearch]=useState('');
 const [selected,setSelected]=useState<VocaCard|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [answer,setAnswer]=useState(''),[assign,setAssign]=useState<VocaCard[]|null>(null),[section,setSection]=useState(0);
 const pending=useRef<{key:string;id:string;value:string|null;action:'answer'|'unknown'|'hint'|'continue'}|null>(null);
 const actorRef=useRef(actor);actorRef.current=actor;
 useEffect(()=>{
  let live=true;setState(null);setSummary(null);setSelected(null);setBusy(false);setError('');setView('home');pending.current=null;
  void loadVocaBook().then(b=>{if(live)setBook(b);}).catch(e=>{if(live)setError(e.message);});
  if(actor)void vocaSummary().then(s=>{if(live)setSummary(s);}).catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;stopSpeaking();};
 },[actor]);
 useEffect(()=>{setAnswer('');},[state?.run,state?.revision]);
 const sensor=useLearningActivity(view==='study'&&state&&state.phase!=='done'?{source:'personal_voca',credential:'',resource:state.run,runId:state.run}:undefined,state?.phase!=='done'?state?.position??null:null,state?.revision??null);
 const filtered=useMemo(()=>book?.items.filter(c=>(band==='all'||c.band===band)&&`${c.word} ${c.meaning}`.toLowerCase().includes(search.toLowerCase()))??[],[book,band,search]);
 const page=filtered.slice(section*50,section*50+50);
 async function start(){
  if(busy)return;const owner=actor;setBusy(true);setError('');
  try{const s=summary?.today_run?await vocaState(summary.today_run):await vocaStart(band,newLimit);if(actorRef.current===owner){setState(s);setView('study');pending.current=null;}}
  catch(e){if(actorRef.current===owner)setError((e as Error).message);}finally{if(actorRef.current===owner)setBusy(false);}
 }
 async function act(action:'answer'|'unknown'|'hint'|'continue',value:string|null=null){
  if(!state||busy)return;const owner=actor;const key=`${state.run}:${state.revision}:${action}`;
  if(!pending.current||pending.current.key!==key)pending.current={key,id:crypto.randomUUID(),action,value};
  const request=pending.current;setBusy(true);setError('');
  sensor(action==='hint'?'hint':action==='continue'?'revealed':'submitted');
  try{const next=await vocaAct(state,request.id,request.action,request.value);if(actorRef.current===owner){setState(next);pending.current=null;if(next.phase==='done'){const latest=await vocaSummary();if(actorRef.current===owner)setSummary(latest);}}}
  catch(e){if(actorRef.current===owner)setError((e as Error).message);}finally{if(actorRef.current===owner)setBusy(false);}
 }
 async function openCard(c:VocaCard){
  if(busy||!book)return;const owner=actor;setBusy(true);setError('');
  try{await vocaExpose(book.version,c.no);if(actorRef.current===owner)setSelected(c);}catch(e){if(actorRef.current===owner)setError((e as Error).message);}finally{if(actorRef.current===owner)setBusy(false);}
 }
 const back=()=>{stopSpeaking();setView('home');setSelected(null);};
 return <div className="voca-page">
  <header className="voca-header"><div><p className="voca-eyebrow">단어를 알고, 문장에 쓰기까지</p><h2>뚝딱 보카</h2><p>4,110개 단어·표현 · 품사 · 예문 · 발음 · 뜻별 유의어·반의어</p></div>{view!=='home'&&<button type="button" onClick={back}>단어장 홈</button>}</header>
  {error&&<div className="voca-error" role="alert">{error}<button type="button" onClick={()=>{if(view==='study')void start();else if(actor)void vocaSummary().then(setSummary).then(()=>setError('')).catch(e=>setError(e.message));}}>이어서 불러오기</button></div>}
  {!book?<p role="status">단어장을 불러오는 중이에요.</p>:view==='home'?<>
   <section className="voca-hero"><div><h3>오늘도 조금씩, 오래 기억하게</h3><p>복습할 단어를 먼저 만나고 새 단어를 익혀요. 가리고 답한 뒤 품사·예문과 소리·의미 관계를 함께 확인해요.</p></div><button type="button" className="voca-primary" disabled={busy||!summary} onClick={()=>void start()}>{busy?'불러오는 중…':summary?.today_run?'오늘 학습 이어서':'오늘 학습 시작'}</button></section>
   <div className="voca-stats"><div><strong>{summary?.met??'—'}</strong><span>학습에서 만난 단어</span></div><div><strong>{summary?.due??'—'}</strong><span>복습 예정·대기 단어</span></div><div><strong>4,110</strong><span>전체 단어·표현</span></div></div>
   <section className="voca-panel"><h3>내 학습 설정</h3><div className="voca-actions"><label>새 단어 범위 <select value={band} onChange={e=>{setBand(e.target.value as VocaBand);setSection(0);}}>{Object.entries(VOCA_BANDS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>하루 새 단어 최대 <select value={newLimit} disabled={!!summary?.today_run} onChange={e=>setNewLimit(Number(e.target.value))}>{[5,10,15,20].map(n=><option key={n} value={n}>{n}개</option>)}</select></label></div>
    <p className="voca-note">복습 최대 20개를 먼저, 새 단어를 포함해 하루 최대 30개를 확인해요. 시작한 오늘 분량은 유지하고, 내일 새로 시작할 때 선택한 설정을 사용해요. 알파벳 순보다 확인된 기초·중학·고교 어휘를 먼저 만나도록 구성했어요.</p>
   </section>
   <section className="voca-panel"><h3>시간이 지난 뒤 도움 없이 맞힌 단어</h3><p className="voca-note">같은 영역의 이전 확인과 마지막 단어 열람에서 24시간 이상 지난 응답만 세요. 모든 뜻과 발음을 익혔다는 판정은 아니에요.</p><div className="voca-skill-stats">{Object.entries(VOCA_SKILLS).map(([k,v])=><div key={k}><span>{v}</span><strong>{summary?.delayed_by_skill[k]??0}</strong></div>)}</div></section>
   <section className="voca-panel"><h3>찾아보고, 학생 숙제로 활용하기</h3><p>단어를 검색하거나 50개 구간으로 살펴볼 수 있어요. 학생에게 내기 전에는 범위와 분량을 직접 확인해요.</p><button type="button" onClick={()=>{setView('browse');setSelected(null);}}>전체 단어장 둘러보기</button></section>
   <details className="voca-panel"><summary>구성과 출처</summary>{book.notes.map(n=><p key={n}>{n}</p>)}{book.sources.map(s=><p key={s.name}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a> · {s.use}</p>)}<a href="/voca/LICENSES.txt">사전 데이터 이용 안내</a></details>
  </>:view==='browse'?<>
   <div className="voca-toolbar"><label>검색 <input value={search} placeholder="영어 또는 한국어 뜻" onChange={e=>{setSearch(e.target.value);setSection(0);setSelected(null);}}/></label><select aria-label="학습 범위" value={band} onChange={e=>{setBand(e.target.value as VocaBand);setSection(0);setSelected(null);}}>{Object.entries(VOCA_BANDS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><label>구간 <select value={section} onChange={e=>{setSection(Number(e.target.value));setSelected(null);}}>{Array.from({length:Math.max(1,Math.ceil(filtered.length/50))},(_,i)=><option key={i} value={i}>{i*50+1}~{Math.min((i+1)*50,filtered.length)}</option>)}</select></label></div>
   <p>{filtered.length.toLocaleString()}개 중 {page.length}개</p>
   {!isAdmin&&isStaff&&page.length>=4&&<button type="button" className="voca-primary" onClick={()=>setAssign(page)}>이 구간 {page.length}개를 학생 숙제로 내기</button>}
   <div className="voca-browser"><div className="voca-word-list">{page.map(c=><button type="button" disabled={busy} aria-pressed={selected?.no===c.no} key={c.no} onClick={()=>void openCard(c)}><span className="voca-no">{c.no}</span><span><strong lang="en">{c.word}</strong><small>{c.pos} · {c.meaning}</small></span></button>)}{!page.length&&<p>찾는 단어가 없어요.</p>}</div><div className="voca-panel">{selected?<VocaWordDetails key={selected.no} card={selected}/>:<p>단어를 선택하면 발음·예문·유의어·반의어를 함께 볼 수 있어요.</p>}</div></div>
  </>:state?<section className="voca-run" aria-live="polite">
   <p className="voca-eyebrow">오늘 {Math.min(state.position,state.total)} / {state.total}</p>
   {state.phase==='done'?<><h3>오늘 분량을 마쳤어요.</h3><p>다음 확인은 응답에 따라 1·3·7·14·30일 뒤 예정돼요. 이 간격이 모든 사람에게 최적이라는 뜻은 아니에요.</p><button type="button" onClick={back}>학습 현황 보기</button></>:state.phase==='feedback'&&state.card?<>
    <div className="voca-feedback"><h3>{state.feedback?.correct?'맞았어요.':'함께 확인해요.'}</h3><p>{state.feedback?.helped?'힌트를 본 응답으로 기록했어요.':state.feedback?.delayed?'시간이 지난 뒤 확인한 응답이에요.':'이번 응답을 기록했어요. 며칠 뒤에도 다시 확인해요.'}</p></div>
    <VocaWordDetails key={state.card.no} card={state.card} onAudio={()=>sensor('audio')}/><button type="button" className="voca-primary" disabled={busy} onClick={()=>void act('continue')}>확인했어요 · 다음</button>
   </>:state.question?<><h3>{VOCA_SKILLS[state.question.mode]}</h3>{state.question.word&&<p lang="en">{state.question.word}</p>}<p className="voca-prompt" lang={['meaning','pos','usage','synonym','antonym'].includes(state.question.mode)?'en':undefined}>{state.question.prompt}</p>{state.question.pos&&<p>{state.question.pos}</p>}{state.question.definition&&<p lang="en">{state.question.sense_pos} · {state.question.definition}</p>}{state.question.meaning&&<p>{state.question.meaning}</p>}
    {state.question.audio&&<button type="button" onClick={()=>{if(!('speechSynthesis' in window)){setError('이 기기에서 소리를 재생할 수 없어요. 모름으로 넘기면 결과에 남으므로 소리가 가능한 기기에서 이어서 해 주세요.');return;}sensor('audio');speak(state.question!.audio!);}}>발음 듣기</button>}
    {state.question.choices?<div className="voca-choices">{state.question.choices.map(c=><button type="button" disabled={busy} key={c} onClick={()=>void act('answer',c)}>{c}</button>)}</div>:<form onSubmit={e=>{e.preventDefault();if(answer.trim())void act('answer',answer);}}><label>영어 답 <input key={`${state.run}:${state.position}`} value={answer} disabled={busy} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={e=>setAnswer(e.target.value)} /></label><button type="submit" className="voca-primary" disabled={busy||!answer.trim()}>답 확인</button></form>}
    {state.hint&&<p>첫 글자: <strong lang="en">{state.hint}</strong></p>}<div className="voca-actions"><button type="button" disabled={busy||state.helped} onClick={()=>void act('hint')}>힌트 보기</button><button type="button" disabled={busy} onClick={()=>void act('unknown')}>모르겠어요 · 배우기</button></div>
   </>:null}
  </section>:null}
  {assign&&<WordMemoryAssignModal source={{type:'dictionary',id:'ttukttak-voca',name:`뚝딱 보카 · ${VOCA_BANDS[band]} ${section+1}구간`}} cards={assign.map(c=>({id:c.id,word:c.word,meaning:c.meaning,partOfSpeech:c.pos,imageUrl:c.imageUrl,example:c.example}))} onClose={()=>setAssign(null)}/>}
 </div>;
}
