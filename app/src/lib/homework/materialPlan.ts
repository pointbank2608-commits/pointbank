import type { FullCardItem } from '../types';
import { newBlock, syncWatchItem, type BlockType } from './blocks';
import { meaningQ, shuffleWith, SKILL } from './build';
import { isMeaning } from './quality';
import type { HwItemDraft, HwQuestion, HwShadowLine } from './types';

export const labels = {
  learn: '단어 익히기', choice: '뜻 고르기', say: '뜻 보고 영어로 말하기', spell: '가리고 쓰기 · 스펠링',
  listen: '문장 보고 듣기', repeat: '듣고 따라 말하기', hide: '읽고 가리고 말하기', order: '문장 순서 맞추기', write: '문장 쓰기',
  sceneWords: '장면 속 단어 익히기', watch: '장면 보고 듣기', echo: '대사 듣고 따라 말하기', shadow: '섀도잉', dub: '역할 더빙하기',
};
export type Activity = keyof typeof labels;
export type Material = {
  id: string; name: string; kind: 'word' | 'sentence' | 'scene' | 'frequent'; cards: FullCardItem[];
  scene?: { videoUrl: string; start: number; end: number; lines: HwShadowLine[] };
  youtubeVideos?: string[];
};
export type Settings = {
  listenCount?:1|2|3;
  recordSpeech?:boolean;
  autoSpeech?:boolean;
  showSpeech?:boolean;
  speechAnswers?:Record<string,string>;
  watchTarget?: number;
  watchDailyMax?: number;
  quantities?: Partial<Record<Activity, number>>;
  activities: Activity[]; spelling?: 'first' | 'one' | 'all'; mask?: 1 | 3 | 'all'; writing?: 'blank' | 'full'; role?: string;
};
export const activitiesByKind: Record<Material['kind'], Activity[]> = {
  word: ['learn','choice','say','spell'], sentence: ['listen','repeat','hide','order','write'],
  scene: ['sceneWords','watch','echo','shadow','dub'], frequent: ['learn','choice','say','spell'],
};
const materialVersion = 'homework-material-v1';

export function spellingExercise(word: string, mode: Settings['spelling'] = 'first') {
  const letters = Array.from(word);
  const indices = letters.flatMap((letter,i) => /[a-z]/i.test(letter) ? [i] : []);
  const index = indices[mode === 'one' ? Math.floor(indices.length / 2) : 0];
  const hidden = new Set(mode === 'all' ? indices : [index]);
  return { prompt: letters.map((c,i) => hidden.has(i) ? '□' : c).join(''), answer: indices.length ? (mode === 'all' ? word : letters[index]) : '' };
}

type LevelCard = FullCardItem & {level?:number | null};
const headword = (word:string) => word.normalize('NFKC').trim().toLowerCase();
function senses(meaning:string) {
  return meaning.normalize('NFKC').toLowerCase().split(/[,，;/·、]|또는/).flatMap(part => {
    const full = part.replace(/[\s\p{P}~～]/gu,'');
    const basic = part.replace(/\([^)]*\)/g,'').replace(/[\s\p{P}~～]/gu,'');
    return [full,basic].filter(Boolean);
  });
}

type ChoiceContext = {assigned:FullCardItem[];chapter?:FullCardItem[];previous?:FullCardItem[];use?:Map<string,number>;positions?:Map<number,number[]>};

export function assignedVocabulary(material:Material, settings:Settings) {
  if(material.kind==='sentence') return [];
  return settings.activities.filter(a=>['choice','say','learn','sceneWords','spell'].includes(a)).flatMap(activity=>{
    const cards=material.cards.filter(card=>usableCard(card,activity,settings,material.kind));
    return cards.slice(0,activityQuantity(settings,activity,cards.length));
  });
}

function quizChoices(quiz:FullCardItem[], bank:LevelCard[], source:FullCardItem[], context:ChoiceContext) {
  const use=context.use ?? new Map<string,number>();
  const byWord = new Map<string,LevelCard[]>();
  const byLevel = new Map<number,LevelCard[]>();
  for (const entry of [...bank,...source,...context.assigned,...(context.chapter??[]),...(context.previous??[])]) {
    const word = headword(entry.word);
    const entries = byWord.get(word);
    if (entries) entries.push(entry); else byWord.set(word,[entry]);
  }
  for (const entry of bank) if (entry.level != null && isMeaning(entry.meaning)) {
    const entries = byLevel.get(entry.level);
    if (entries) entries.push(entry); else byLevel.set(entry.level,[entry]);
  }
  return (card:FullCardItem) => {
    const word = headword(card.word);
    const entries = byWord.get(word) ?? [];
    const excluded = new Set(entries.flatMap(entry=>senses(entry.meaning)));
    const pos=(c:FullCardItem)=>c.partOfSpeech?.trim().toLowerCase();
    const same=pos(card);
    function eligible(candidates:FullCardItem[]) {
      const seen = new Set<string>();
      return shuffleWith(candidates,Math.random).flatMap(candidate => {
        if (headword(candidate.word) === word || !isMeaning(candidate.meaning)) return [];
        const keys = [...new Set(senses(candidate.meaning))].sort();
        keys.push('en:'+headword(candidate.word));
        const id = JSON.stringify(keys);
        if (keys.length<2 || keys.some(key=>excluded.has(key)) || seen.has(id)) return [];
        seen.add(id);
        return [{card:candidate,keys}];
      }).sort((a,b)=>Number(!!same && pos(b.card)===same)-Number(!!same && pos(a.card)===same)
        || (use.get(headword(a.card.word))??0)-(use.get(headword(b.card.word))??0));
    }
    // A broad gloss can overlap two narrower ones. Try another combination before leaving the quiz.
    const local = eligible([...quiz,...context.assigned]);
    type Candidate = (typeof local)[number];
    function choose(candidates:Candidate[], count:number, used:Set<string>, start=0,
      finish:(used:Set<string>)=>Candidate[] | null = () => []):Candidate[] | null {
      if (!count) return finish(used);
      for (let i=start;i<=candidates.length-count;i++) {
        const option = candidates[i];
        if (option.keys.some(key=>used.has(key))) continue;
        const rest = choose(candidates,count-1,new Set([...used,...option.keys]),i+1,finish);
        if (rest) return [option,...rest];
      }
      return null;
    }
    const take=(options:Candidate[])=>options.map(({card})=>{
      const key=headword(card.word);
      use.set(key,(use.get(key)??0)+1);
      return card;
    });
    const localOnly = choose(local,3,excluded);
    if (localOnly) return take(localOnly);
    const own = senses(card.meaning);
    const levels = new Set(entries.filter(entry=>entry.level != null && senses(entry.meaning).some(key=>own.includes(key))).map(entry=>entry.level!));
    const extra = [...eligible(context.chapter??[]),...eligible(context.previous??[]),
      ...eligible(levels.size===1 ? byLevel.get([...levels][0])??[] : [])];
    for(let size=3;size>=1;size--) {
      for (let count=Math.min(local.length,size); count>=0; count--) {
        const options = choose(local,count,excluded,0, used => choose(extra,size-count,used));
        if (options) return take(options);
      }
    }
    return [];
  };
}

function gradedQuestion(card: FullCardItem, activity: Activity, settings: Settings, pool: FullCardItem[]): HwQuestion | null {
  const {word,meaning} = card;
  const needsMeaning = activity !== 'write' || settings.writing === 'full';
  if (!word.trim() || (needsMeaning && !meaning.trim()) || word.includes('/')) return null;
  if (activity === 'choice') {
    const q = meaningQ(card, pool, Math.random);
    return q?.choices && q.choices.length >= 2 ? {...q, contentId:card.id, gen:materialVersion} : null;
  }
  const base = {id:crypto.randomUUID(), word, card:{word,meaning}, contentId:card.id, gen:materialVersion};
  const tokens = word.trim().split(/\s+/);
  if (activity === 'order') {
    if (tokens.length < 2 || new Set(tokens).size < 2) return null;
    const shuffled = shuffleWith(tokens, Math.random);
    if (shuffled.join(' ') === tokens.join(' ')) shuffled.push(shuffled.shift()!);
    return {...base, skill:SKILL.sentence, qtype:'order', style:'sentence', prompt:meaning, tokens:shuffled, correct:tokens, joiner:' '};
  }
  if (activity === 'spell') {
    const exercise = spellingExercise(word,settings.spelling);
    return exercise.answer ? {...base,skill:SKILL.spelling,qtype:'text',style:'hint',prompt:exercise.prompt,sub:meaning,correct:exercise.answer,missingLetter:settings.spelling !== 'all'} : null;
  }
  const writing = {...base,skill:'writing.sentence',qtype:'text',style:'content'} as const;
  if (settings.writing === 'full') return {...writing,prompt:meaning,correct:word};
  const match = /[a-zA-Z]+(?:['’-][a-zA-Z]+)*(?=[^a-zA-Z]*$)/.exec(word);
  if (!match) return null;
  const prompt = word.slice(0,match.index)+'____'+word.slice(match.index+match[0].length);
  return {...writing,prompt,sub:meaning,correct:match[0]};
}

function timedLines(scene: NonNullable<Material['scene']>) {
  return scene.lines.filter(line => line.en.trim() && line.s >= scene.start && line.e <= scene.end && line.e > line.s);
}

function usableCard(card: FullCardItem, activity: Activity, settings: Settings, kind: Material['kind']) {
  const word = card.word.trim();
  if (!word || (!card.meaning.trim() && (kind !== 'sentence' || activity === 'order' || (activity === 'write' && settings.writing === 'full')))) return false;
  if (['choice','order','spell','write'].includes(activity) && word.includes('/')) return false;
  if (activity === 'choice') return isMeaning(card.meaning);
  if (activity === 'order') {
    const tokens = word.split(/\s+/);
    return new Set(tokens).size >= 2 && JSON.stringify(tokens).length <= 300;
  }
  if (activity === 'write' && settings.writing === 'full') return card.word.length <= 300;
  if (activity === 'spell' && settings.spelling === 'all' && card.word.length > 300) return false;
  if (activity === 'spell' || (activity === 'write' && settings.writing !== 'full')) return /[a-z]/i.test(word);
  return true;
}

export function activityCapacity(material: Material, activity: Activity, settings: Settings, _pool?: FullCardItem[]) {
  if (material.youtubeVideos) return activity === 'watch' ? material.youtubeVideos.length : 0;
  if (material.scene && ['watch','echo','shadow','dub'].includes(activity)) {
    if (!material.scene.videoUrl || material.scene.end <= material.scene.start) return 0;
    const lines = timedLines(material.scene);
    if (activity === 'echo') return lines.length;
    if (activity === 'dub') return Number(lines.some(line => line.speaker && (!settings.role || line.speaker === settings.role)));
    return Number(activity === 'watch' || lines.length > 0);
  }
  return material.cards.filter(card => usableCard(card,activity,settings,material.kind)).length;
}

export function activityQuantity(settings: Settings, activity: Activity, maximum: number) {
  if (!settings.activities.includes(activity) || !maximum) return 0;
  const requested = settings.quantities?.[activity];
  return Number.isSafeInteger(requested) ? Math.min(maximum, Math.max(1, requested!)) : maximum;
}

export function buildMaterialPlan(material: Material, settings: Settings, pool: LevelCard[], context:ChoiceContext={assigned:assignedVocabulary(material,settings)}) {
  const items: HwItemDraft[] = [], issues: string[] = [];
  if (material.youtubeVideos) {
    if (!settings.activities.includes('watch')) return { items, issues };
    const videos = material.youtubeVideos.slice(0, activityQuantity(settings, 'watch', material.youtubeVideos.length));
    for (const [index, videoUrl] of videos.entries()) {
      const item = newBlock('watch');
      item.title = `${material.name} · ${index + 1}/${videos.length}`;
      const views = settings.watchTarget ?? 1;
      Object.assign(item.config.block!, { videoUrl, views, method: 'material:watch', materialName: material.name,
        groupKey: JSON.stringify(['scene',material.id,'watch',null]) });
      Object.assign(item.config, { youtubePlaylist: true, watchAutoplay: index > 0,
        watchDailyMax: Math.min(views, settings.watchDailyMax ?? 1) });
      items.push(syncWatchItem(item));
    }
    return { items, issues };
  }
  const scene = material.scene;
  if (material.kind === 'scene' && (!scene || !scene.videoUrl || scene.end <= scene.start)) {
    return {items,issues:[material.name+'의 영상 구간을 확인해 주세요.']};
  }
  for (const activity of activitiesByKind[material.kind].filter(a => settings.activities.includes(a))) {
    // New assignments use the same source order as the original portion selector.
    const candidates = settings.quantities ? material.cards.filter(card => usableCard(card,activity,settings,material.kind)) : material.cards;
    const cards = settings.quantities ? candidates.slice(0,activityQuantity(settings, activity, candidates.length)) : candidates;
    const startCount = items.length;
    const issueCount = issues.length;
    const groupKey = JSON.stringify([material.kind,material.id,activity,activity === 'dub' ? settings.role : activity === 'spell' ? settings.spelling : activity === 'hide' ? settings.mask : activity === 'write' ? settings.writing : null]);
    const make = (type:BlockType) => {
      const listening=activity==='learn'||activity==='sceneWords';
      const item = newBlock(type==='speak' && (listening||settings.recordSpeech===false) ? 'study' : type);
      if(listening) item.config.block!.listenCount=settings.listenCount??2;
      if(item.config.block!.type==='speak') {
        const autoSpeech=settings.autoSpeech!==false && !['shadow','dub'].includes(activity);
        Object.assign(item.config.block!, {autoSpeech,showSpeech:autoSpeech&&settings.showSpeech!==false});
      }
      item.title = labels[activity];
      Object.assign(item.config.block!, {method:'material:'+activity,groupKey,materialName:material.name,guidedPractice:true});
      return item;
    };
    if (['choice','spell','order','write'].includes(activity)) {
      const choicesFor = activity === 'choice' ? quizChoices(cards,pool,material.cards,context) : undefined;
      const questions = cards.map(c=>gradedQuestion(c,activity,settings,choicesFor?.(c) ?? []));
      const invalid = cards.filter((_,index)=>!questions[index]);
      if (invalid.length && material.kind==='sentence') {
        const needsMeaning = activity==='order' || settings.writing==='full';
        const untranslated = invalid.filter(c=>needsMeaning && !c.meaning.trim());
        if (untranslated.length) issues.push('한글 뜻 입력이 필요한 문장 · '+untranslated.map(c=>c.word).join(' / '));
        const unusable = invalid.filter(c=>!untranslated.includes(c));
        if (unusable.length) issues.push(labels[activity]+'에 쓸 영어 문장을 확인해 주세요 · '+unusable.map(c=>c.word).join(' / '));
      } else if (invalid.length && activity === 'choice') {
        issues.push('뜻 고르기 · ' + invalid.map(c=>c.word).join(', ') + '의 겹치지 않는 오답 보기가 없어요. 같은 레벨의 보기가 부족하거나 레벨이 확인되지 않았어요. 이번 활동의 서로 다른 단어 수를 늘려 주세요. / Not enough distinct meanings in the quiz or its verified level.');
      } else if (invalid.length) issues.push(material.name+' · '+labels[activity]+'에 필요한 뜻, 보기 또는 영어 문장을 확인해 주세요.');
      const valid = questions.filter((q):q is HwQuestion=>!!q);
      const positions=context.positions??new Map<number,number[]>();
      for(const question of valid) {
        const {choices,correct}=question;
        if(!choices || typeof correct!=='number') continue;
        let deck=positions.get(choices.length);
        if(!deck?.length) {
          deck=shuffleWith(choices.map((_,i)=>i),Math.random);
          positions.set(choices.length,deck);
        }
        const index=deck.pop()!;
        [choices[index],choices[correct]]=[choices[correct],choices[index]];
        question.correct=index;
      }
      for (let p=0;p<valid.length;p+=100) {
        const item = make('recall');
        item.content.questions = valid.slice(p,p+100);
        items.push(item);
      }
    } else if (scene && ['watch','shadow','dub','echo'].includes(activity)) {
      const available = timedLines(scene);
      const lines = activity === 'echo' ? available.slice(0, activityQuantity(settings, activity, available.length)) : available;
      if (activity === 'dub' && (!settings.role || !lines.some(line=>line.speaker===settings.role))) {
        issues.push(material.name+'에서 대사가 있는 역할을 지정해 주세요.');
        continue;
      }
      if (activity === 'echo') {
        for (const line of lines) {
          const item = make('speak');
          Object.assign(item.config.block!,{videoUrl:scene.videoUrl,start:line.s,end:line.e,text:line.en,translation:line.ko||'',stages:['model']});
          item.content.lines=[line]; items.push(item);
        }
      } else if (activity==='watch'||lines.length) {
        const item=make(activity==='watch'?'video':'speak');
        Object.assign(item.config.block!,{videoUrl:scene.videoUrl,start:scene.start,end:scene.end,text:material.name,role:activity==='dub'?settings.role:undefined,stages:['model']});
        item.content.lines=lines; items.push(item);
      }
    } else {
      for (const card of cards) {
        if (!card.word.trim() || (material.kind!=='sentence' && !card.meaning.trim())) {
          issues.push(material.name+' · '+(card.word||labels[activity])+'의 영어와 한글 뜻이 필요해요.');
          continue;
        }
        const item=make(activity==='listen'?'study':'speak');
        const words=card.word.trim().split(/\s+/);
        const n=settings.mask==='all'?words.length:Math.min(words.length,settings.mask??1);
        Object.assign(item.config.block!,{text:card.word,translation:card.meaning,imageUrl:card.imageUrl || '',materialEntryId:card.id,stages:activity==='hide'?['model','hidden']:['model'],
          hiddenWords:activity==='hide'?Array.from({length:n},(_,i)=>words.length-n+i):[]});
        items.push(item);
      }
    }
    if (items.length===startCount && issues.length===issueCount) issues.push(material.name+' · '+labels[activity]+'에 사용할 자료가 없어요.');
  }
  if (settings.speechAnswers) {
    for (const item of items) {
      const block=item.config.block;
      if (block?.type!=='speak' || !block.autoSpeech) continue;
      const key=block.materialEntryId ?? `line:${block.start}:${block.end}`;
      const answers=settings.speechAnswers[key]?.split('\n').map(answer=>answer.trim()).filter(Boolean);
      if (answers?.length) block.acceptedSpeech=[...new Set(answers)];
    }
  }
  return {items,issues:[...new Set(issues)]};
}
