import {shuffleWith} from '../../lib/homework/build';
import type {HwItem,HwServerItemAttempt} from '../../lib/homework/types';
import {answerKey,type AnswerResult} from './runnerTypes';
import type {StudyMeta} from './WordReview';
type Miss={item:HwItem; index:number; key:string; meaning:string; revision:string; studied:boolean; started:boolean; done:boolean};
export type Plan={study:Miss[]; retry:(Miss & {order:number[]})[]};

// A fixed permutation per run keeps both questions and choices stable across devices.
function permutation<T>(values:T[],seed:string) {
  let state=2166136261;
  for(const c of seed) state=Math.imul(state^c.charCodeAt(0),16777619);
  const out=shuffleWith(values,()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296));
  if(out.length>1 && out.every((x,i)=>x===values[i]))out.push(out.shift()!);
  return out;
}

export function choicePlan(items:HwItem[],completed:Set<string>,results:Map<string,AnswerResult>,meta:StudyMeta,round:string):Plan|undefined {
  const groups=new Map<string,HwItem[]>();
  for(const item of items) {
    const b=item.config.block;
    if(b?.method!=='material:choice'||b.autoReview!==true)continue;
    const key=b.groupKey??item.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(item);
  }
  for(const group of groups.values()) {
    if(!group.every(i=>completed.has(i.id)))continue;
    const missed:Miss[]=[];
    for(const item of group) {
      const data=meta.get(item.id) as HwServerItemAttempt['meta']|undefined;
      item.content.questions.forEach((q,index)=>{
        const key=answerKey(item.id,index);
        const result=results.get(key);
        const entry=data?.choiceReview?.[index];
        if(!q.choices || !result?.answer || (result.correct!==false && !entry))return;
        missed.push({item,index,key,meaning:result.answer,revision:data?.revision??'',started:!!entry,studied:!!entry?.studied,done:entry?.correct!=null});
      });
    }
    if(!missed.some(m=>!m.done))continue;
    const seed=group[0].id+round+missed[0].revision;
    return {study:missed,retry:permutation(missed,seed).map(m=>({...m,order:permutation(
      m.item.content.questions[m.index].choices!.map((_,i)=>i),seed+m.key)}))};
  }
}
