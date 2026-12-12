import { SCHOOL_WORD_BOOK_IDS } from '../data/schoolWordBookIds';
import type { WordBankEntry } from './types';
import type { WordSchoolId } from './curriculumWords';

export interface SchoolWordBook {id:string;school:WordSchoolId;title:string;coreCount:number;extensionCount:number;entries:WordBankEntry[];missing:number;description:string}
export const SCHOOL_VOCABULARY_SOURCE='https://www.epik.go.kr/web/epik/epk/resources/848';
export function buildSchoolWordBooks(bank:readonly WordBankEntry[]):SchoolWordBook[]{
 const byId=new Map(bank.map(e=>[e.id,e]));
 const ids=SCHOOL_WORD_BOOK_IDS;
 const lower=new Set([...ids.elementary,...ids.middle]);
 const high=[...new Set([...ids.high,...ids.ttukttak.filter(id=>!lower.has(id))])];
 const groups:[WordSchoolId,string,readonly string[],number,string][]=[
  ['elementary','초등 필수 800',ids.elementary,800,'2022 교육과정 초등학교 사용 권장 800개 단어군'],
  ['middle','중등 필수 1,200',ids.middle,1200,'2022 교육과정 중학교·고교 공통과목 사용 권장 1,200개 단어군'],
  ['high','고등 필수·확장',high,1000,'교육과정의 나머지 1,000개 + 초등·중등 목록을 제외한 뚝딱 보카 확장 어휘'],
 ];
 return groups.map(([school,title,list,coreCount,description])=>({id:`essential:${school}:2022-v1`,school,title,coreCount,
  extensionCount:school==='high'?list.length-coreCount:0,entries:list.flatMap(id=>byId.has(id)?[byId.get(id)!]:[]),missing:list.filter(id=>!byId.has(id)).length,description}));
}
