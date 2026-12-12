export type Verdict = 'correct' | 'wrong' | 'review' | 'ungraded';
export type SpeechEvidence = {
  heard: string; confidence: number | null; state: 'result' | 'silent' | 'error' | 'off';
  device: string; tries: number; misses: number;
};
export type SpeechReview = SpeechEvidence & { expected: string; accepted: string[]; takeId: string; manual?: Verdict; display?: boolean };
export const verdictNames: Record<Verdict,string> = { correct:'정답', wrong:'오답', review:'확인 필요', ungraded:'미채점' };
export function cleanSpeech(text:string) {
  return text.normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}
// Similar-sounding words and close spellings need a human listening decision.
const sounds = ['to two too','one won','four for fore','eight ate','see sea','right write rite','here hear','there their theyre','no know','sun son','blue blew','by buy bye','be bee','read red reed','flower flour','night knight','our hour','week weak','pear pair pare','wear where','whole hole','peace piece','meat meet','dear deer','road rode','tail tale','made maid','wait weight','bare bear','eye i','new knew','sale sail','break brake','plain plane','your youre','wood would','which witch','threw through','weather whether','board bored'];
const phonetic = new Map(sounds.flatMap(group=>group.split(' ').map(word=>[word,group.split(' ')[0]] as const)));
function closeSound(word:string) {
  return (phonetic.get(word) ?? word).replace(/^(kn|gn)/,'n').replace(/^wr/,'r').replace(/ph/g,'f').replace(/igh/g,'i').replace(/ck/g,'k').replace(/(.)\1+/g,'$1').replace(/[aeiouy]/g,'');
}
export function judgeSpeech(expected:string, accepted:string[], evidence: Pick<SpeechEvidence,'state'|'heard'|'confidence'>):Verdict {
  if (evidence.state === 'off' || evidence.state === 'error') return 'ungraded';
  const heard=cleanSpeech(evidence.heard);
  const targets=[expected,...accepted].filter((value):value is string => typeof value === 'string').map(cleanSpeech).filter(Boolean);
  if (!heard || !targets.length || evidence.state !== 'result') return 'review';
  if (evidence.confidence !== null && evidence.confidence > 0 && evidence.confidence < 0.65) return 'review';
  if (targets.includes(heard)) return 'correct';
  if (!evidence.confidence || evidence.confidence < 0.85) return 'review';
  if (targets.some(t=>t.split(' ').map(closeSound).join(' ')===heard.split(' ').map(closeSound).join(' '))) return 'review';
  return 'wrong';
}
export function autoVerdict(r:SpeechReview) {return judgeSpeech(r.expected,r.accepted,r);}
export function effectiveVerdict(r:SpeechReview) {return r.manual ?? autoVerdict(r);}
export function speechTotals(items:SpeechReview[]) {
  const counts={correct:0,wrong:0,review:0,ungraded:0};
  for(const item of items) counts[effectiveVerdict(item)]++;
  const graded=counts.correct+counts.wrong;
  return {...counts,rate:graded ? Math.round(100*counts.correct/graded)+'%' : '—'};
}
export function speechSummary(items:SpeechReview[]) {
  const words=(v:Verdict)=>items.filter(r=>effectiveVerdict(r)===v).slice(0,2).map(r=>r.expected).join(', ');
  const n=speechTotals(items);
  const practice = n.wrong ? words('wrong') + (n.review ? ' 항목을 다시 연습하고,' : ' 항목을 다시 연습해 보세요.') : '';
  const listen = n.review ? words('review') + '의 녹음을 확인해 주세요.' : '';
  return [n.correct ? n.correct+'개 문항을 정확히 말했어요.' : '', practice, listen].filter(Boolean).join(' ') || '제출한 녹음을 듣고 확인해 주세요.';
}
