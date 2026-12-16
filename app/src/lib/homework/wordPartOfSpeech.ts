// Legacy homework has only English and a Korean gloss. Resolve it on the device,
// without fetching a teacher's word bank or rewriting a submitted assignment.
const labels:Record<string,string>={
  n:'명사',noun:'명사',v:'동사',verb:'동사',vi:'자동사',vt:'타동사',a:'형용사',adj:'형용사',adjective:'형용사',
  r:'부사',adv:'부사',adverb:'부사',prep:'전치사',preposition:'전치사',pron:'대명사',pronoun:'대명사',
  conj:'접속사',conjunction:'접속사',interj:'감탄사',interjection:'감탄사',det:'한정사',determiner:'한정사',
  aux:'조동사',article:'관사',num:'수사',
};
const special=new Map<string,string>();
for (const [label,words] of Object.entries({
  관사:'a an the',
  대명사:'i you he she it we they me him her us them myself yourself himself herself itself ourselves yourselves themselves someone somebody something anyone anybody anything everyone everybody everything nobody nothing who whom whose mine yours hers ours theirs this that these those what which',
  한정사:'my your his its our their each every either neither any some many much several',
  접속사:'and but or nor yet if because although though unless whether while whereas',
  부사:'why how when where not very too',
  전치사:'of in on at by with without to for from into onto under during between among against through despite',
  조동사:'can could shall should will would may might must',
  동사:'be am is are was were been being do does did done have has had plog',
  명사:'plogging storytelling',
  형용사:'single-use',
  감탄사:'hi hello wow oops ouch hey',
  수사:'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty',
})) for (const word of words.split(' ')) special.set(word,label);

const indexes=new Map<number,Promise<Map<string,string>>>();
function indexFor(word:string) {
  const group=Math.floor((word.charCodeAt(0)-97)/4);
  let request=indexes.get(group);
  if (!request) {
    request=import(`../../data/homeworkPos/${group}.json`).then(module=>{
      const index=new Map<string,string>();
      for (const [pos,words] of Object.entries(module.default.entries as Record<string,string>))
        for (const w of words.split(' ')) index.set(w,pos);
      return index;
    }).catch(()=>{
      indexes.delete(group);
      return new Map<string,string>();
    });
    indexes.set(group,request);
  }
  return request;
}

function glossType(meaning:string) {
  const gloss=meaning.trim().replace(/[.!?]+$/,'');
  if (/(?:하게|히|하게끔|스럽게|로서|으로써)$/.test(gloss)) return 'r';
  if (/(?:의|스러운|적인|한|된|운|하는|있는|없는|같은|로운|스런|은|잊는)$/.test(gloss)) return 'a';
  if (/[가-힣]다$/.test(gloss)) return 'v';
  return /[가-힣]$/.test(gloss) ? 'n' : '';
}

export function singleWord(text='') {
  const word=text.trim().toLowerCase().replaceAll('’',"'");
  return /^[a-z]+(?:[-'][a-z]+)*$/.test(word) ? word : '';
}

export function savedWordPos(text:string,tag?:string|null) {
  if (!singleWord(text)) return '';
  const pos=tag?.trim();
  if (!pos || /^(?:숙어|표현|기타|미정|unknown|phrase|idiom|-)$/i.test(pos)) return '';
  const key=pos.toLowerCase().replace(/\.$/,'');
  return Object.hasOwn(labels,key) ? labels[key] : pos;
}

export async function lookupWordPos(text:string,meaning='') {
  const word=singleWord(text);
  if (!word) return '';
  const glosses=(meaning ?? '').replace(/\([^)]*\)/g,'').split(/[,;/·，]/);
  const hint=glossType(glosses[0]);
  // A function word can have a different lexical use (a can, May, to will).
  if (word==='that' && /~?라는 것|것을|라고/.test(meaning)) return '접속사';
  if (word==='can' && /깡통|캔/.test(meaning)) return '명사';
  if (word==='may' && /5월|오월/.test(meaning)) return '명사';
  if (word==='will' && /의지|유언/.test(meaning)) return '명사';
  if (word==='own' && hint==='a') return '형용사';
  const fixed=special.get(word);
  if (fixed) return fixed;
  const index=await indexFor(word);
  let options=index.get(word);
  if (!options) {
    // Inflections often have no separate dictionary entry.
    const stems=word.endsWith('ies') ? [word.slice(0,-3)+'y'] :
      word.endsWith('ing') || word.endsWith('ed') ? [word.replace(/(ing|ed)$/,''),word.replace(/(ing|ed)$/,'e'),word.replace(/(.)\1(ing|ed)$/,'$1')] :
      word.endsWith('s') ? [word.slice(0,-1),word.slice(0,-2)] : [];
    options=stems.map(stem=>index.get(stem)).find(Boolean);
  }
  if (options) {
    if (options.length===1) return labels[options];
    const matches=new Set<string>();
    for (const gloss of glosses) {
      const type=glossType(gloss);
      if (type && options.includes(type)) matches.add(labels[type]);
      else if (type==='a' && options.includes('n') && gloss.trim().endsWith('의')) matches.add('명사');
    }
    return matches.size ? [...matches].join('·') : [...options].map(k=>labels[k]).join('·');
  }
  // Keep a visible distinction between a dictionary result and an estimate.
  const guess=hint || (/ly$/.test(word)?'r':/(?:able|ible|ful|less|ous|ive|ish)$/.test(word)?'a':'n');
  return labels[guess]+' (추정)';
}
