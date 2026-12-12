import { supabase } from './supabase';

export type VocaBand = 'all' | 'foundation' | 'middle' | 'high' | 'extension';
export const VOCA_BANDS: Record<VocaBand,string> = { all:'전체',foundation:'기초 확인',middle:'중학 핵심',high:'고교 핵심',extension:'심화·확장' };
export const VOCA_SKILLS: Record<string,string> = { spell:'뜻 보고 영어 쓰기',meaning:'영어 보고 뜻 고르기',listen:'듣고 영어 쓰기',usage:'예문 빈칸 채우기',pos:'대표 뜻의 품사',synonym:'뜻별 유의어',antonym:'뜻별 반의어' };
export interface VocaSense { id:string;pos:string;definition:string;synonyms:string[];antonyms:string[];source?:'classbank' }
export interface VocaCard {
 no:number;id:string;word:string;meaning:string;pos:string;example:string;imageUrl:string|null;
 band:Exclude<VocaBand,'all'>;pronunciations:{text:string;ipa:string|null}[];
 pronunciationKind:'entry'|'components';pronunciationStatus:'available'|'partial';
 senses:VocaSense[];lexicalStatus:'available'|'not_in_source';
}
export interface VocaBook { id:string;title:string;version:string;items:VocaCard[];notes:string[];sources:{name:string;url:string;use:string}[] }
let bookPromise:Promise<VocaBook>|undefined;
export function loadVocaBook() {
 return bookPromise??=fetch('/voca/ttukttak-v1.json').then(async r=>{
  if(!r.ok)throw new Error('단어장을 불러오지 못했어요.');
  const book=await r.json() as VocaBook;
  if(book.id!=='ttukttak-voca'||book.items.length!==4110)throw new Error('단어장 구성을 확인하지 못했어요.');
  return book;
 }).catch(e=>{bookPromise=undefined;throw e;});
}
async function rpc<T>(name:string,args:Record<string,unknown>):Promise<T> {
 const {data,error}=await supabase.rpc(name,args);
 if(error)throw new Error(error.code==='PGRST202'||error.code==='42883'?'개인 학습을 준비 중이에요. 단어장 둘러보기는 사용할 수 있어요.':error.message==='stale'?'다른 화면에서 진행됐어요. 이어서 불러와 주세요.':'저장하거나 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
 return data as T;
}
export interface VocaSummary { book:string;version:string;title:string;today_run:string|null;total:number;met:number;due:number;delayed_by_skill:Record<string,number> }
export interface VocaState {
 run:string;version:string;revision:number;position:number;total:number;rule_version:string;
 phase:'question'|'feedback'|'done';helped:boolean;hint?:string;
 question:{mode:string;prompt:string;pos?:string;word?:string;meaning?:string;audio?:string;definition?:string;sense_pos?:string;sense_id?:string;choices?:string[]}|null;
 card:VocaCard|null;feedback:{correct:boolean;helped:boolean;delayed:boolean;skill:string;answer:string}|null;
}
export const vocaSummary=()=>rpc<VocaSummary>('voca_summary',{p_book:'ttukttak-voca'});
export const vocaState=(run:string)=>rpc<VocaState>('voca_state',{p_run:run});
export const vocaStart=(band:VocaBand,newLimit:number)=>rpc<VocaState>('voca_start',{p_book:'ttukttak-voca',p_band:band,p_new_limit:newLimit});
export const vocaAct=(s:VocaState,request:string,action:'answer'|'unknown'|'hint'|'continue',value:string|null=null)=>rpc<VocaState>('voca_act',{p_run:s.run,p_request:request,p_revision:s.revision,p_action:action,p_value:value});
export const vocaExpose=(version:string,no:number)=>rpc<void>('voca_expose',{p_book:'ttukttak-voca',p_version:version,p_no:no});
