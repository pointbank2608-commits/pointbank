import type {WordBankEntry} from './types';

export const WORLD_SIZE=6;
export const WORLD_VERSION='word-world-v1';
// Atlas order is part of the asset contract. Slots run left to right, top to bottom.
const worlds=[
  ["동물","동물원 초원","Zoo meadow","jump","orb"],
  ["음식","맛있는 시장","Farmers’ market","serve","plate"],
  ["자연/날씨","날씨 관측소","Weather station","breeze","orb"],
  ["우주","별빛 우주 기지","Space base","orbit","window"],
  ["사람/가족","우리 가족의 정원","Family garden","wave","mirror"],
  ["몸","어린이 진료실","Children’s clinic","pulse","mirror"],
  ["옷","옷 가게","Boutique","sway","mirror"],
  ["외모","거울 미용실","Beauty salon","sway","mirror"],
  ["교통","교통 공원","Traffic park","drive","sign"],
  ["장소","우리 동네","Our town","rise","sign"],
  ["나라/세계","세계 여행관","World travel hall","orbit","window"],
  ["위치/방향","길 찾기 공원","Wayfinding park","drive","sign"],
  ["학교/문구","우리 반 교실","Schoolroom","write","book"],
  ["교실 영어","영어 교실","English classroom","write","speech"],
  ["사물","장인의 작업대","Workshop","rise","window"],
  ["집/가구","햇살 거실","Sunny living room","rise","mirror"],
  ["색깔","무지개 화실","Rainbow studio","paint","paint"],
  ["모양","도형 놀이터","Shape playground","spin","orb"],
  ["크기","크기 비교관","Size lab","grow","window"],
  ["재료","재료 공방","Materials workshop","pulse","window"],
  ["숫자/시간","시계탑 안쪽","Clock tower","spin","clock"],
  ["요일/달력","달력 공방","Calendar studio","write","book"],
  ["행사/활동","축제 광장","Festival square","party","orb"],
  ["휴일/기념일","기념일 파티","Celebration hall","party","orb"],
  ["감정","마음 극장","Feelings theatre","pulse","speech"],
  ["성격","마음의 숲","Personality forest","pulse","speech"],
  ["동작","움직임 체육관","Movement gym","jump","orb"],
  ["상태","변화 관찰실","Observation room","grow","orb"],
  ["기능어","문장 조립소","Sentence workshop","link","puzzle"],
  ["인사/표현","만남의 카페","Conversation café","wave","speech"],
  ["의문사","탐정 사무실","Detective office","write","window"],
  ["생각/소통","방송 스튜디오","Radio studio","music","window"],
  ["취미/오락","놀이 동아리방","Hobby club","spin","puzzle"],
  ["스포츠","푸른 경기장","Sports stadium","jump","orb"],
  ["음악","별빛 연주회","Concert stage","music","window"],
  ["장난감","장난감 마을","Toy village","jump","puzzle"],
  ["건강/질병","보건실","School infirmary","pulse","window"],
  ["직업","직업 체험관","Career centre","wave","mirror"],
  ["쇼핑","쇼핑 거리","Shopping street","serve","sign"],
  ["돈","동전 은행","Coin bank","spin","clock"],
  ["과학기술","로봇 연구소","Robotics lab","link","window"],
  ["환경","지구 지킴이 숲","Eco forest","breeze","orb"],
  ["일상생활","우리 집 아침","Morning at home","rise","mirror"],
  ["독해/이야기","이야기 도서관","Story library","write","book"],
  ["사회/제도","시민 광장","Civic square","rise","sign"],
  ["일/경제","도시 사무실","City office","link","window"],
  ["학문/지식","대학 연구실","University study","write","book"],
  ["과학","과학 전시관","Science museum","orbit","window"],
  ["맛/질감","오감 요리 교실","Tasting kitchen","serve","plate"],
] as const;

const sceneRoot='/dictionary-scenes/';
export function worldFor(category:string){
 const found=worlds.findIndex(row=>row[0]===category);
 const index=found<0?worlds.findIndex(row=>row[0]==='독해/이야기'):found;
 const [,ko,en,motion,motif]=worlds[index];
 const standalone=index===48;
 return {category,ko,en,motion,motif,background:{
  backgroundImage:'url("'+sceneRoot+'world-'+Math.floor(index/4)+'.webp")',
  backgroundSize:standalone?'100% 100%':'202% 202%',
  backgroundPosition:(index%2?99.5:.5)+'% '+(index%4>=2?99.5:.5)+'%',
 }};
}
export type World=ReturnType<typeof worldFor>;

// These pieces depict only the first noun senses from the original dictionary.
const pieces=[
  ["animal","bear","bird","cat","chicken","cow","dog","dolphin","duck","fish","hen","horse","lion","monkey","pig","sheep"],
  ["apple","banana","bread","breakfast","butter","cake","candy","cheese","coffee","cream","dinner","egg","food","fruit","grape","hamburger"],
  ["bell","drum","guitar","music","piano","song","violin","instrument","earth","moon","rocket","sky","space","star","sun","universe"],
  ["ball","balloon","bicycle","car","card","doll","robot","toy","train","puzzle","board-game","teddy-bear","stuffed-animal","puppet","toy-car","airplane"],
].flat();
export function pieceFor(entry:WordBankEntry){
 const i=pieces.indexOf(entry.id);
 if(i<0||entry.sense_number!==1||entry.part_of_speech!=='명사'||entry.id.replaceAll('-',' ')!==entry.word)return null;
 return {backgroundImage:'url("'+sceneRoot+'pieces-'+Math.floor(i/16)+'.webp")',
  backgroundPosition:(i%4*100/3)+'% '+(Math.floor(i/4)%4*100/3)+'%'};
}

export function motionFor(word:string,motion:World['motion']){
 if(/^(bird|butterfly|bee|airplane|rocket|balloon|wing|fly|eagle|owl|kite)$/.test(word))return 'fly';
 if(/^(fish|dolphin|whale|swim|wave|boat|ship)$/.test(word))return 'swim';
 if(/^(car|train|toy car|bus|bicycle|motorcycle|truck|drive|taxi)$/.test(word))return 'drive';
 if(/^(jump|ball|frog|rabbit|bounce|kick)$/.test(word))return 'jump';
 if(/^(clock|spin|wheel|turn|round)$/.test(word))return 'spin';
 return motion;
}
