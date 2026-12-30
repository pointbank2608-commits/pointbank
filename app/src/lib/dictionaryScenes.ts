import {WORLD_VERSION} from './wordWorlds';
import {labObjects,labImage,type LabObject} from './scienceLab';
import type { WordBankEntry } from './types';

export type SceneId = 'body' | 'traffic' | 'science' | 'cards';
export type SceneSpot = { id: string; words: string[]; meanings: string[]; x: number; y: number; rx: number; ry: number; lab?: LabObject };
export type DictionaryScene = { id: SceneId; category: string; image: string; version: string; spots: SceneSpot[] };
export type PictureTarget = SceneSpot & { entry: WordBankEntry; kind: 'picture' };
export type SceneTarget = PictureTarget | { kind: 'card'; id:string; entry: WordBankEntry };
const spot=(id:string,words:string[],meanings:string[],x:number,y:number,rx=3,ry=3):SceneSpot=>({id,words,meanings,x,y,rx,ry});
export const DICTIONARY_SCENES: DictionaryScene[] = [
 {id:'body',category:'몸',image:'/dictionary-scenes/body-clinic.webp',version:'body-clinic-v1',spots:[
  spot('hair',['hair'],['머리카락'],48,10,8,6),
  spot('eye',['eye'],['눈'],45,21,2.5,3),
  spot('ear',['ear'],['귀'],39,24,2.4,3.5),
  spot('nose',['nose'],['코'],49.1,23.5,1.8,1.8),
  spot('mouth',['mouth'],['입'],49.2,28,3.4,2),
  spot('neck',['neck'],['목'],49,33.5,2.4,2),
  spot('shoulder',['shoulder'],['어깨'],43,36.5,3.2,3),
  spot('arm',['arm'],['팔'],38.3,46,3.4,5),
  spot('hand',['hand'],['손'],34,54,3.2,3.5),
  spot('finger',['finger'],['손가락'],31.7,58,1.6,2.5),
  spot('knee',['knee'],['무릎'],44,70,2.7,2.5),
  spot('leg',['leg'],['다리'],43,79.5,2.8,6),
  spot('foot',['foot','feet'],['발'],42,90,3.8,3),
  spot('toe',['toe'],['발가락'],40.8,92,2.1,1.3),
 ]},
 {id:'traffic',category:'교통',image:'/dictionary-scenes/traffic-town.webp',version:'traffic-town-v1',spots:[
  spot('traffic-light',['traffic light','traffic lights'],['신호등'],49,23,3.2,8),
  spot('motorcycle',['motorcycle','motorbike','scooter'],['오토바이','스쿠터'],67,26,5.4,5),
  spot('bicycle',['bicycle','bike'],['자전거'],28,44,7.5,5.5),
  spot('bus',['bus'],['버스'],74,43,10,7),
  spot('crosswalk',['crosswalk','pedestrian crossing'],['횡단보도'],50,60,15,4),
  spot('sidewalk',['sidewalk','pavement'],['인도','보도'],12,65,9,2),
  spot('car',['car','automobile'],['자동차','승용차'],30,70,10,7),
  spot('truck',['truck','lorry'],['트럭','화물차'],78,76,11,9),
  spot('road',['road','street'],['도로','길','거리'],49,85,8,5),
 ]},
 {id:'science',category:'과학',image:labImage('thermal'),version:'science-lab-v1',spots:
  labObjects.map(lab=>({...spot(lab.id,[lab.word],[lab.meaning],lab.x,lab.y,4.2,5.2),lab}))},
];
export const dictionaryScene=(category:string)=>DICTIONARY_SCENES.find(scene=>scene.category===category)
 ?? { id:'cards' as const, category, image:'', version:WORLD_VERSION, spots:[] };
/** Match the supplied dictionary sense, never just a homograph or a made-up source ID. */
export function sceneTargets(scene:DictionaryScene,entries:WordBankEntry[]):PictureTarget[]{
 return scene.spots.flatMap(s=>{
  const lab=s.lab;
  const entry=lab?entries.find(e=>e.id===lab.id&&e.word===lab.word&&e.part_of_speech===lab.pos&&e.sense_number===1):s.words.flatMap(word=>entries.filter(e=>e.word.trim().toLowerCase()===word && /명사|noun/i.test(e.part_of_speech) && s.meanings.some(m=>e.meaning.split(/[,;·/]/).some(gloss=>gloss.trim().startsWith(m))))).sort((a,b)=>a.sense_number-b.sense_number)[0];
  // A lab gloss and example belong to this presentation, never to the source word bank.
  const shown=entry&&lab?{...entry,meaning:lab.meaning,example_sentence:lab.example.replace('___',lab.word)}:entry;
  return shown?[{...s,entry:shown,kind:'picture' as const}]:[];
 });
}
/** Keep every dictionary sense, including additional names for an already occupied spot. */
export function categoryTargets(scene:DictionaryScene, entries:WordBankEntry[]):SceneTarget[]{
 const remaining=new Map(entries.map(e=>[e.id,e]));
 const mapped=sceneTargets(scene,[...remaining.values()]).filter(t=>remaining.delete(t.entry.id));
 return [...mapped,...Array.from(remaining.values(),entry=>({id:'card:'+entry.id,entry,kind:'card' as const}))];
}
export const normalizedSceneAnswer=(value:string)=>value.normalize('NFKC').trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
export function sceneAnswerMatches(target:SceneTarget,value:string){
 if(target.kind==='card')return normalizedSceneAnswer(value)===normalizedSceneAnswer(target.entry.word);
 const accepted=[target.entry.word,...target.words];
 if(target.id==='eye')accepted.push('eyes');if(target.id==='ear')accepted.push('ears');
 if(target.id==='hand')accepted.push('hands');if(target.id==='arm')accepted.push('arms');
 if(target.id==='finger')accepted.push('fingers');if(target.id==='toe')accepted.push('toes');
 if(target.id==='knee')accepted.push('knees');if(target.id==='leg')accepted.push('legs');
 return accepted.some(word=>normalizedSceneAnswer(word)===normalizedSceneAnswer(value));
}
export function shuffledScene<T>(values:T[],random= Math.random):T[]{
 const out=[...values];for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;
}
export function sceneChoices(target:SceneTarget,targets:SceneTarget[]){
 // Draw only the current question's distractors, even for categories with thousands of entries.
 const candidates:SceneTarget[]=[target];
 const glosses=new Set(target.entry.meaning.split(/[,;·/]/).map(s=>s.trim()).filter(Boolean));
 for(const t of shuffledScene(targets)){
  if(target.kind==='picture'&&target.lab&&t.kind==='picture'&&t.lab&&
    [['rot','decay'],['power','electricity','energy'],['material','substance']].some(set=>set.includes(t.id)&&set.includes(target.id)))continue;
  if(t.entry.meaning.split(/[,;·/]/).some(s=>glosses.has(s.trim())))continue;
  if(candidates.some(c=>sceneAnswerMatches(c,t.entry.word)||sceneAnswerMatches(t,c.entry.word)))continue;
  candidates.push(t);
  if(candidates.length===4)break;
 }
 return shuffledScene(candidates);
}
