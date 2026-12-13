import { hwNorm } from '../../lib/homework/grade';
import { shuffleWith } from '../../lib/homework/build';
import type { HwItem } from '../../lib/homework/types';
import { answerKey, type AnswerResult } from './runnerTypes';

// Retry the original question using a display-only permutation. The server still
// receives the original choice index and records a retry, not another first answer.
export function meaningReview(items:HwItem[], completed:Set<string>, answers:Map<string,AnswerResult>, reviewed:Set<string>) {
  const groups = new Map<string,HwItem[]>();
  for (const item of items) {
    const block = item.config.block;
    if (block?.method !== 'material:choice' || block.autoReview!==undefined) continue;
    const group = block.groupKey ?? item.id;
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group)!.push(item);
  }
  for (const group of groups.values()) {
    if (!group.every(item=>completed.has(item.id))) continue;
    const seen = new Set<string>();
    const wrong = group.flatMap(item=>item.content.questions.flatMap((q,index)=>{
      const key = answerKey(item.id,index);
      const grade = answers.get(key);
      if (grade?.correct !== false || !q.choices || q.choices.length < 2) return [];
      const identity = JSON.stringify([hwNorm(q.word || q.prompt),grade.answer]);
      if (seen.has(identity)) return [];
      seen.add(identity);
      return [{key,q}];
    }));
    const remaining = wrong.filter(({key})=>!reviewed.has(key));
    if (!remaining.length) continue;
    const order = remaining.map(({q})=>{
      const indices = shuffleWith(q.choices!.map((_,i)=>i),Math.random);
      if (indices.every((value,i)=>value===i)) indices.push(indices.shift()!);
      return indices;
    });
    return {keys:remaining.map(({key})=>key),order,offset:wrong.length-remaining.length};
  }
}
