import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import FlipDeck from '../homework/FlipDeck';

type Word = { id: string; word: string; meaning: string };
type WordSet = { id: string; stage: string; level: string; title: string; words: Word[] };
type Catalogue = { reader: string; stages: string[]; sets: WordSet[] };
type Practice = { setId: string; ids: string[]; index: number; seen: number[] };
const button = 'min-h-11 rounded-xl border border-sky-200 bg-white px-4 font-bold aria-pressed:bg-blue-700 aria-pressed:text-white disabled:opacity-40';

function readPractice(key: string, sets: WordSet[]): Practice | null {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? 'null') as Practice | null;
    const set = sets.find(row => row.id === p?.setId);
    if (!p || !set || !Array.isArray(p.ids) || !p.ids.length || p.ids.length > set.words.length ||
      !p.ids.every((id,i) => id === set.words[i].id) || !Number.isInteger(p.index) || p.index < 0 || p.index >= p.ids.length ||
      !Array.isArray(p.seen) || !p.seen.every(i => Number.isInteger(i) && i >= 0 && i < p.ids.length)) return null;
    return p;
  } catch { return null; }
}

function Selector({ data, en }: { data: Catalogue; en: boolean }) {
  const key = 'classbank.self-study.words.' + data.reader;
  const [saved, setSaved] = useState(() => readPractice(key, data.sets));
  const [active, setActive] = useState(false);
  const [notice,setNotice] = useState('');
  const stages = [...new Set([...data.stages, ...data.sets.map(set => set.stage)])];
  const [stage, setStage] = useState(stages[0]);
  const [selected, select] = useState<WordSet | undefined>(() => data.sets.find(set => set.stage === stage));
  const [quantity, setQuantity] = useState(1);
  const previous = data.sets.find(set => set.id === saved?.setId);
  function save(p: Practice | null) {
    setSaved(p);
    try { if (p) localStorage.setItem(key, JSON.stringify(p)); else localStorage.removeItem(key); }
    catch { setNotice(en ? 'Progress is available only while this page is open.' : '이 기기에 저장할 수 없어 화면을 열어 둔 동안만 이어갈 수 있어요.'); }
  }
  function choose(set: WordSet | undefined) { select(set); setQuantity(1); }
  if (active && previous && saved) return <div>
    <button className={button} onClick={() => setActive(false)}>{en ? '← Sets' : '← 세트 선택'}</button>
    <h2 className="mt-3 text-center text-lg font-bold">{previous.stage} · {previous.level} · {previous.title}</h2>
    <FlipDeck entries={previous.words.slice(0,saved.ids.length).map(w => [w.word,w.meaning])}
      initial={saved} busy={false} onProgress={position => save({...saved,...position})}
      onDone={() => { setActive(false); save(null); setNotice(en ? 'Practice complete.' : '단어 연습을 마쳤어요.'); }} />
    {notice && <p role="status">{notice}</p>}
  </div>;
  const stageSets = data.sets.filter(set => set.stage === stage);
  const levelSets = stageSets.filter(set => set.level === selected?.level);
  const sample = (set: WordSet) => set.words.slice(0,3).map(word => word.word).join(' · ');
  return <div className="space-y-4">
    {notice && <p role="status">{notice}</p>}
    {previous && saved && <article className="space-y-2 rounded-2xl bg-sky-100 p-4">
      <strong>{previous.stage} · {previous.level} · {previous.title}</strong>
      <p>{sample(previous)}</p><button className={button} onClick={() => {setNotice(''); setActive(true);}}>
        {en ? 'Continue' : '이어서 하기'} · {saved.index+1} / {saved.ids.length}</button>
    </article>}
    {previous && <h2 className="font-bold">{en ? 'Choose another set' : '다른 세트 고르기'}</h2>}
    <div aria-label={en ? 'Stage' : '단계'} className="flex flex-wrap gap-2">
      {stages.map(value => <button key={value} className={button} aria-pressed={stage === value}
        onClick={() => { setStage(value); choose(data.sets.find(set => set.stage === value)); }}>{value}</button>)}
    </div>
    {!selected ? <p role="status">{en ? 'Word sets are being prepared.' : '단어 세트를 준비하고 있어요.'}</p> : <>
    <div aria-label={en ? 'Level' : '레벨'} className="flex flex-wrap gap-2">
      {[...new Set(stageSets.map(set => set.level))].map(level => <button key={level} className={button} aria-pressed={selected.level === level}
        onClick={() => choose(stageSets.find(set => set.level === level)!)}>{level}</button>)}
    </div>
    <h2 className="font-bold">{en ? 'Choose a word set' : '단어 세트 선택'}</h2>
    <div className="grid gap-2">{levelSets.map(set => <button key={set.id} aria-pressed={set.id === selected.id}
      className="rounded-xl border border-sky-200 p-3 text-left aria-pressed:border-blue-600 aria-pressed:bg-sky-50" onClick={() => choose(set)}>
      <strong className="block">{set.title}</strong>{sample(set)}</button>)}</div>
    <h2 className="font-bold">{en ? 'Words to practise' : '오늘 익힐 단어'}</h2>
    <div className="flex items-center justify-center gap-5">
      <button className={button} aria-label={en ? 'Fewer words' : '단어 수 줄이기'} disabled={quantity <= 1} onClick={() => setQuantity(n => n-1)}>−</button>
      <output>{quantity}{en ? ' words' : '개'}</output>
      <button className={button} aria-label={en ? 'More words' : '단어 수 늘리기'} disabled={quantity >= selected.words.length} onClick={() => setQuantity(n => n+1)}>+</button>
    </div>
    <button className="min-h-12 w-full rounded-xl bg-blue-700 font-bold text-white" onClick={() => {
      setNotice(''); save({setId:selected.id, ids:selected.words.slice(0,quantity).map(w => w.id), index:0, seen:[]}); setActive(true);
    }}>{en ? 'Start practice' : '연습 시작하기'} →</button></>}
  </div>;
}

export default function StudentVocabularyPractice({ token, en }: { token: string; en: boolean }) {
  const [data,setData] = useState<Catalogue | null>(null);
  const [error,setError] = useState(false);
  const [attempt,retry] = useState(0);
  useEffect(() => {
    let current = true;
    setError(false); setData(null);
    void Promise.resolve(supabase.rpc('student_practice_words',{p_token:token})).then(({data,error}) => {
      if (!current) return;
      if (error || !data?.reader || !Array.isArray(data.sets) || !Array.isArray(data.stages)) setError(true);
      else setData(data);
    }, () => { if (current) setError(true); });
    return () => { current = false; };
  },[token,attempt]);
  if (error) return <div role="alert">{en ? 'Could not load the sets.' : '단어 세트를 불러오지 못했어요.'} <button className={button} onClick={() => retry(n=>n+1)}>{en ? 'Retry' : '다시 시도'}</button></div>;
  return data ? <Selector key={data.reader} data={data} en={en} /> : <p role="status">{en ? 'Loading…' : '불러오는 중…'}</p>;
}
