export type Verdict = 'correct' | 'wrong' | 'review' | 'ungraded';
export type SpeechEvidence = {
  heard: string; confidence: number | null; state: 'result' | 'silent' | 'error' | 'off';
  device: string; tries: number; misses: number;
};
export type SpeechReview = Omit<SpeechEvidence,'tries'> & { rule?:number; tries:number|null; expected: string; accepted: string[]; takeId: string; manual?: Verdict; display?: boolean };
export const verdictNames: Record<Verdict,string> = { correct:'정답', wrong:'오답', review:'확인 필요', ungraded:'미채점' };
// Only expand forms with one clear reading. Ambiguous 's and 'd can be registered by the teacher.
const contractions = new Map(Object.entries({
  "i'm":"i am", "you're":"you are", "we're":"we are", "they're":"they are",
  "i've":"i have", "we've":"we have", "they've":"they have", "you've":"you have",
  "can't":"can not", cannot:"can not", "won't":"will not", "shan't":"shall not", "let's":"let us",
}));

export function cleanSpeech(text:string) {
  return text.normalize('NFKC').toLowerCase().replace(/[‘’]/g,"'")
    .replace(/(^|[^a-z])'|'(?=[^a-z]|$)/g,'$1')
    .replace(/\b[a-z]+(?:'[a-z]+)?\b/g, word=>contractions.get(word) ??
      word.replace(/^(do|does|did|is|are|was|were|have|has|had|could|should|would|must|need|might)n't$/, '$1 not')
        .replace(/^(i|you|he|she|it|we|they)'ll$/, '$1 will'))
    .replace(/[^a-z0-9']+/g,' ').trim();
}
// Similar-sounding words and close spellings need a human listening decision.
const legacySounds = ['to two too','one won','four for fore','eight ate','see sea','right write rite','here hear','there their theyre','no know','sun son','blue blew','by buy bye','be bee','read red reed','flower flour','night knight','our hour','week weak','pear pair pare','wear where','whole hole','peace piece','meat meet','dear deer','road rode','tail tale','made maid','wait weight','bare bear','eye i','new knew','sale sail','break brake','plain plane','your youre','wood would','which witch','threw through','weather whether','board bored'];
const sounds=[...legacySounds,'your yore','nose knows','hair hare','way weigh','soul sole','thrown throne','scent cent sent','mail male','allowed aloud','leak leek','yolk yoke','great grate','some sum','days daze','sight site','heel heal','knit nit','knock nock','knot not','heard herd','stair stare','steel steal','die dye'];
function soundMap(groups:string[]) {
  return new Map(groups.flatMap(group=>group.split(' ').map(word=>[word,group.split(' ')[0]] as const)));
}
const legacyPhonetic=soundMap(legacySounds);
const phonetic=soundMap(sounds);
function closeSound(word:string, index=phonetic) {
  return (index.get(word) ?? word).replace(/^(kn|gn)/,'n').replace(/^wr/,'r').replace(/ph/g,'f').replace(/igh/g,'i').replace(/ck/g,'k').replace(/(.)\1+/g,'$1').replace(/[aeiouy]/g,'');
}
function maySoundAlike(target:string, heard:string) {
  const words=target.split(' ');
  const other=heard.split(' ');
  if (words.length!==other.length) return false;
  return words.every((word,index)=>{
    const left=closeSound(word), right=closeSound(other[index]);
    if (left===right) return true;
    // Keep near spellings such as uncle / ankle for review. Never score them as correct.
    const normalized=(s:string)=>s.replace(/[ckq]/g,'k').replace(/[sz]/g,'s');
    return normalized(left)===normalized(right);
  });
}
type Observation = Pick<SpeechEvidence,'state'|'heard'|'confidence'>;
function legacyClean(text:string) {
  return text.normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}

export function judgeSpeech(expected:string, accepted:string[], evidence:Observation, rule=2):Verdict {
  const legacy=rule===1;
  if (evidence.state==='off' || (legacy && evidence.state==='error')) return 'ungraded';
  const clean=legacy ? legacyClean : cleanSpeech;
  const heard=clean(evidence.heard);
  const variants=[expected,...accepted].filter((value):value is string=>typeof value==='string');
  const targets=variants.map(clean).filter(Boolean);
  if (!heard || !targets.length || evidence.state!=='result') return 'review';
  if (legacy && evidence.confidence && evidence.confidence<0.65) return 'review';
  if (targets.includes(heard)) return 'correct';
  if (!evidence.confidence || evidence.confidence<0.85) return 'review';
  if (legacy) {
    const key=(s:string)=>s.split(' ').map(word=>closeSound(word,legacyPhonetic)).join(' ');
    return targets.some(t=>key(t)===key(heard)) ? 'review' : 'wrong';
  }
  // Compare the unexpanded forms too, e.g. "they're" / "their". This never grants credit.
  return targets.some(t=>maySoundAlike(t,heard)) || variants.some(t=>maySoundAlike(legacyClean(t),legacyClean(evidence.heard)))
    ? 'review' : 'wrong';
}
export function autoVerdict(r:SpeechReview) {return judgeSpeech(r.expected,r.accepted,r,r.rule);}
export function effectiveVerdict(r:SpeechReview) {return r.manual ?? autoVerdict(r);}
export function speechTotals(items:SpeechReview[]) {
  const counts={correct:0,wrong:0,review:0,ungraded:0};
  for(const item of items) counts[effectiveVerdict(item)]++;
  const graded=counts.correct+counts.wrong;
  return {...counts,rate:graded ? Math.round(100*counts.correct/graded)+'%' : '—'};
}
export function speechSummary(items:SpeechReview[], total=items.length) {
  const {correct, wrong, review, ungraded}=speechTotals(items);
  if (ungraded===items.length) return '제출한 녹음을 듣고 학습 내용을 확인해 주세요.';
  const repeated=items.some(item=>(item.tries ?? 0)>1);
  if (correct===total) {
    return (repeated ? '여러 차례 연습한 뒤 ' : '')+'오늘 학습한 '+correct+'개 문항을 모두 정확히 말했어요.';
  }
  const uncertain=items.filter(item=>effectiveVerdict(item)==='review');
  const unrecognized=uncertain.filter(item=>!item.heard && item.state!=='off');
  if (unrecognized.length && unrecognized.length*3>=total) {
    return '전체 '+total+'개 중 '+unrecognized.length+'개 문항에서 음성을 인식하지 못했어요. 해당 녹음을 확인해 주세요.';
  }
  const first=correct ? (correct*5>=total*4 ? '대부분의 문항을 정확히 말했어요.' : correct+'개 문항을 정확히 말했어요.') : '';
  const example=(verdict:Verdict)=>{
    const words=[...new Set(items.filter(item=>effectiveVerdict(item)===verdict)
      .map(item=>item.expected).filter(word=>word && word.length<=32 && !/[.!?]/.test(word)))];
    return words.length ? '‘'+words.slice(0,2).join('’, ‘')+'’' : '';
  };
  const practice=wrong ? (example('wrong') || '틀린 문항')+(review ? ' 음원을 듣고 따라 말해 보고,' : ' 음원을 듣고 천천히 따라 말해 보세요.') : '';
  const listen=review ? (example('review') || '해당 문항')+' 녹음을 확인해 주세요.' : '';
  return [first,practice,listen].filter(Boolean).join(' ');
}
