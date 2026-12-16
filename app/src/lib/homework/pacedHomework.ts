import { buildMaterialPlan } from './materialPlan';
import { estimateMinutes } from './build';
import type { HwItemDraft } from './types';
import { guidedDeadline } from './deadline';

export const diagnosisGroup = 'paced-diagnosis';
export const validGoal = (n:number) => Number.isInteger(n) && n >= 1 && n <= 180;
export const dueInDays = (days:number, now=Date.now()) =>
  guidedDeadline(new Date(now + 9*3600000 + (days-1)*86400000).toISOString().slice(0,10));

/** Match the server's first-day estimate. Later plans use actual remaining work and first answers. */
export function pacedSchedule(total:number, days:number, minutes:number, seconds:number) {
  if (!total || days < 1 || !Number.isInteger(days) || !validGoal(minutes)) return [];
  const slots = days >= 3 ? days-1 : days;
  const rows = [];
  let left = total;
  // Show the opening days and final check even for a distant deadline.
  for(let day=1;day<=Math.min(days,7);day++) {
    const fresh = Math.ceil(left/Math.max(1,slots-day+1));
    const diagnosis = day===1 ? total : 0;
    const base = fresh*seconds + diagnosis*6;
    // Keep a short review even when the selected activities already exceed the goal.
    const reviewSeconds = Math.max(minutes*9, minutes*60-base);
    const review = Math.min(total-left, Math.max(1, Math.floor(reviewSeconds/25)));
    rows.push({day,diagnosis,fresh,review,expected:Math.ceil((base+25*review)/60)});
    left -= fresh;
  }
  if (days>7) {
    const review=Math.min(total,Math.max(1,Math.floor(minutes*60/25)));
    rows.push({day:days,diagnosis:0,fresh:0,review,expected:Math.ceil(review*25/60)});
  }
  return rows;
}

export function pacedItems(base:HwItemDraft[], checks:HwItemDraft[], games:HwItemDraft[], en:boolean) {
  const cards=checks.map((c,n)=>({id:`v1-${n}`,word:c.content.questions[0].word!,meaning:c.content.questions[0].prompt,imageUrl:null}));
  // Reuse the meaning generator so synonyms and alternate senses cannot be distractors.
  const quiz=buildMaterialPlan({kind:'word',id:'diagnosis',name:'',cards},{activities:['choice'],autoReview:false},[]);
  const diagnosis=quiz.items.flatMap(item=>item.content.questions.map(q=>{
    const key=q.contentId!;
    const original=checks[Number(key.slice(3))].content.questions[0];
    return {...item,title:en?'Quick meaning check':'먼저 뜻 확인하기',
      config:{...item.config,block:{...item.config.block!,groupKey:diagnosisGroup,materialName:en?'Diagnosis':'시작 진단',
        vocabularyKey:key,materialEntryId:original.contentId,autoReview:false}},
      content:{...item.content,questions:[{...q,contentId:original.contentId}]}};
  }));
  const practice=base.filter(i=>i.config.block?.groupKey!=='daily-word-check');
  const recall=base.filter(i=>i.config.block?.groupKey==='daily-word-check');
  const seconds=Math.max(1,Math.round(estimateMinutes(practice)*60/Math.max(1,cards.length)));
  return {items:[...diagnosis,...recall,...practice,...games],seconds,
    valid:cards.length>0 && cards.length===diagnosis.length};
}

export function firstDayItems(items:HwItemDraft[], fresh:number) {
  const keys=new Set(Array.from({length:fresh},(_,i)=>`v1-${i}`));
  return items.filter(i=>{
    const b=i.config.block;
    if (b?.groupKey===diagnosisGroup) return true;
    if (b?.groupKey==='daily-word-check') return false;
    return b?.vocabularyKeys ? b.vocabularyKeys.every(k=>keys.has(k)) : keys.has(b?.vocabularyKey??'');
  });
}
