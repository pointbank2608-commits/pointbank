import { hwNorm } from '../../lib/homework/grade';
import type { HwItem } from '../../lib/homework/types';
import { answerKey, type AnswerResult } from './runnerTypes';
import { meaningReview } from './meaningReview';

export type StudyMeta=Map<string,Record<string,unknown>>;
export type ReviewWord={word:string;meaning:string;sources:string[];choices?:string[];origin?:{id:string;question:number|null};speech?:HwItem};
const sentenceGames=['train','rocket','tower','bridge','splash','detective'];
export function wordActivity(item:HwItem) {
  const board=item.config.reviewPlay;
  if(board) return !sentenceGames.includes(board.game);
  const method=item.config.block?.method;
  if(method?.startsWith('material:')) return ['learn','sceneWords','say','spell','choice'].includes(method.slice(9));
  return item.content.questions.some(q=>['meaning','match','spell','letters','hint'].includes(q.style??'') || (item.kind==='game' && q.qtype!=='order'));
}

export function reviewedVocabulary(items:HwItem[],answers:Map<string,AnswerResult>,meta:StudyMeta, skipMeaning=false) {
  const words=new Map<string,ReviewWord>();
  function add(item:HwItem,question:number|null,word:string,meaning:string,source?:string,choices?:string[]) {
    const id=hwNorm(word);
    if(!id) return;
    const entry:ReviewWord=words.get(id)??{word,meaning,sources:[] as string[]};
    if(source && !entry.sources.includes(source)) entry.sources.push(source);
    if(source && !entry.origin) entry.origin={id:item.id,question};
    if(source==='say') entry.speech=item;
    if(source || !entry.meaning) entry.meaning=meaning||entry.meaning;
    if(choices?.includes(entry.meaning)) entry.choices=choices;
    else if(!entry.choices?.includes(entry.meaning)) entry.choices=undefined;
    words.set(id,entry);
  }
  for(const item of items.filter(wordActivity)) {
    const block=item.config.block, data=meta.get(item.id);
    if(block && ['material:learn','material:say','material:sceneWords'].includes(block.method??'')) {
      add(item,null,block.text,block.translation??'',block.method==='material:say' && block.autoSpeech!==false && data?.recordingCheck==='different'?'say':undefined);
    }
    const board=item.config.reviewPlay;
    const missed=Array.isArray(data?.missedRounds)?data.missedRounds:[];
    (board?.rounds??item.content.questions).forEach((q,i)=>{
      const r=answers.get(answerKey(item.id,i));
      const spelling=block?.method==='material:spell'||q.style==='spell'||q.style==='hint';
      const answer=r?.answer??'';
      const word=q.word||q.card?.word||(spelling && answer ? (q.missingLetter?q.prompt.replace('□',answer):answer):'');
      const meaning=q.card?.meaning||(q.style==='meaning'||q.style==='match'?answer:q.sub||(/[가-힣]/.test(q.prompt)?q.prompt:''));
      const wrong=board?missed.includes(i):r?.correct===false && !(skipMeaning && block?.method==='material:choice');
      add(item,board?null:i,word,meaning,wrong?(board?.game??item.config.game??(spelling?'spell':'choice')):undefined,q.choices);
    });
  }
  return [...words.values()];
}

type ReviewResult = { sources: string[]; right: boolean | null };

export function readPractice(key: string, answers: Map<string, AnswerResult>) {
  const choices = new Set<string>();
  let log: ReviewResult[] = [];
  if (key) {
    try {
      const keys = JSON.parse(localStorage.getItem(key+'.meaning') ?? '[]');
      if (Array.isArray(keys)) for (const k of keys) if (answers.get(k)?.correct === false) choices.add(k);
      const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(saved)) log = saved;
    } catch { /* Device bookmarks are optional. */ }
  }
  return {choices, log};
}

// Both the runner and the portal must count the same remaining legacy practice.
export function pendingPractice(items: HwItem[], completed: Set<string>, answers: Map<string, AnswerResult>,
  meta: StudyMeta, choices: Set<string>, offset: number) {
  const retry = meaningReview(items, completed, answers, choices);
  if (retry) return {kind: 'meaning' as const, retry};
  if (items.some(item => !completed.has(item.id) && wordActivity(item))) return;
  const words = reviewedVocabulary(items, answers, meta, true).filter(w => w.sources.length).slice(offset);
  if (words.length) return {kind: 'words' as const, words};
}

export type PracticeSnapshot = {
  scope: string; round: string;
  reviews: {item: HwItem; meta: Record<string, unknown>; misses: {index: number; answer: string}[] | null}[];
};

// Old keys include an attempt credential. Match locally without adding it to the portal response.
async function practiceKey({scope, round}: PracticeSnapshot) {
  try {
    const suffix = '.practice.' + round;
    for (const key of Object.keys(localStorage)) {
      const match = /^classbank\.hw\.position\.([a-f0-9-]{36})\.practice\./i.exec(key);
      if (!match || !key.endsWith(suffix) && !key.endsWith(suffix+'.meaning')) continue;
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(match[1]));
      if (Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('') === scope)
        return 'classbank.hw.position.'+match[1]+suffix;
    }
  } catch { /* No storage available on this device. */ }
  return '';
}

export async function practiceComplete(snapshot: PracticeSnapshot) {
  const answers = new Map<string, AnswerResult>();
  const meta: StudyMeta = new Map();
  const items = snapshot.reviews.map(({item, meta: data, misses}) => {
    meta.set(item.id, data);
    for (const miss of misses ?? []) answers.set(answerKey(item.id, miss.index), {correct:false, answer:miss.answer});
    return item;
  });
  const {choices, log} = readPractice(await practiceKey(snapshot), answers);
  return !pendingPractice(items, new Set(meta.keys()), answers, meta, choices, log.length);
}
