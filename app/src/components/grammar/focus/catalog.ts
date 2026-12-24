import {sets, units} from './units'
import {originalTopics} from './sourceMap'
import type {GrammarSlide} from '../../../lib/types'

export const areas:Record<string,string> = {
  A: '비교급·최상급',
  B: '조동사',
  C: 'to부정사',
  D: '명사와 관사',
  E: '대명사와 소유',
  F: '기본 문장과 동사',
  G: '질문과 생활 표현',
  H: '과거와 미래',
  I: '진행과 완료',
  J: '문장 형식과 동사',
  K: '동명사와 분사',
  L: '수동태',
  M: '전치사와 수식어',
  N: '접속사와 절',
  O: '관계사',
  P: '조건과 가정',
  Q: '간접의문문과 화법',
  R: '수 일치와 특수 구문',
  S: '품사 기초',
}
export const types = ['세부','종합','비교','총정리'] as const
export type SceneCard = {
  title:string; scene:string; meaning:string; why:string; image?:string; response?:string
  chunks:[string,string][]; focus:number
}
export type FocusPlan = {
  version:1; topic:string; title:string; pages:string[]; members:string[]
  // A saved collection can span more than one area. Never fill it out with unrelated units.
  collection?:string[]
  cards?:Record<string,SceneCard>
  examples?:[string,string,string?][]
  notes?:[string,string][]
  exercises?:import('../../../lib/grammarPractice').PracticePlan
  grade?:number
}
export function planLabels(plan:FocusPlan):Record<string,string>{
  const labels:Record<string,string> = plan.collection
    ? { ...(plan.members.length>1?{overview:'쓰임 한눈에'}:{}),scene:'그림으로 이해',parts:'문장 구조',examples:'다양한 예문',
       ...(plan.members.every(k=>units[k])?{errors:'자주 하는 실수',quiz:'확인 문제',exam:'내신 연습'}:{}) }
    : pageLabels(plan.topic,plan.members)
  if(plan.notes?.length)labels.notes='더 알아보기'
  if(plan.exercises?.questions.length)labels.exercises='연습 문제'
  return labels
}
export const library = Object.keys({...units,...sets})
  .filter(id=>id[0] in areas)
  .map(id=>({id, area:areas[id[0]], kind:(sets[id]?.kind??'세부') as typeof types[number], title:(sets[id]??units[id]).title,
    ids:sets[id]?.ids??[id], goal:sets[id]?.goal??sentence(id)}))
  .sort((a,b)=>a.id[0].localeCompare(b.id[0])||types.indexOf(a.kind)-types.indexOf(b.kind)||a.id.localeCompare(b.id,'en',{numeric:true}))

const normalized=(s:string)=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/[\s·,()~.?–—-]/g,'')
const aliases=new Map<string,string[]>()
for(const [,grade,,ids] of originalTopics)for(const id of ids) {
  const names=aliases.get(id)??[]
  names.push(grade)
  aliases.set(id,names)
}
const rules:Record<string,string>={
  I15:'-ing 붙이기',
  A02:'-er 붙이기',A03:'more 쓰기',A04:'불규칙 변화',A05:'차이 강조하기',A06:'차이의 크기',A08:'-est 붙이기',A16:'점점 더',
  E07:'누구의 것?',E10:'자기 자신',F05:'줄여 쓰기',F12:'-s와 -es',G11:'시각 읽기',I07:'이미 했나요?',J04:'오감으로 표현하기',K07:'동명사 표현 모음',M09:'얼마나 자주?',
}

const restored:Record<string,[string,string,string][]>={
  E07:[['내 것 / 우리 것','my bag → mine','our bag → ours'],['네 것 / 너희 것','your bag → yours','your bags → yours'],['그의 것 / 그녀의 것','his bag → his','her bag → hers'],['그들의 것','their bag → theirs','This bag is theirs.']],
  E10:[['나 / 우리 자신','myself / ourselves','I saw myself.'],['너 / 너희 자신','yourself / yourselves','Help yourselves!'],['그 / 그녀 자신','himself / herself','She taught herself.'],['그 자체 / 그들 자신','itself / themselves','They saw themselves.']],
  F05:[['나','I am not → I’m not','I’m not hungry.'],['한 사람','is not → isn’t','He isn’t hungry.'],['너, 우리, 그들','are not → aren’t','We aren’t hungry.']],
  F12:[['보통 -s','play → plays','He plays soccer.'],['-ch, -sh, -s, -x 등은 -es','watch → watches','She watches TV.'],['자음 + y는 -ies','study → studies','He studies art.'],['따로 익혀요','have → has / go → goes','She has a dog.']],
  G11:[['7시 정각','It’s seven o’clock.','7시예요.'],['7시 15분','It’s a quarter past seven.','7시에서 15분 지났어요.'],['7시 30분','It’s half past seven.','7시에서 반 시간이 지났어요.'],['7시 45분','It’s a quarter to eight.','8시까지 15분 남았어요.']],
  I07:[['방금 끝냈어요','I’ve just finished.','끝낸 지 얼마 안 됐어요.'],['이미 끝냈어요','I’ve already finished.','예상보다 빨리 끝낸 경우에도 써요.'],['아직 못 끝냈어요','I haven’t finished yet.','부정문 끝의 yet은 ‘아직’이에요.'],['다 끝냈어요?','Have you finished yet?','지금까지 끝냈는지 확인해요.']],
  J04:[['눈으로 봐요','You look happy.','행복해 보여요.'],['귀로 들어요','It sounds strange.','이상하게 들려요.'],['코로 맡아요','It smells sweet.','달콤한 냄새가 나요.'],['맛을 봐요','It tastes salty.','짠맛이 나요.'],['손으로 만져요','It feels soft.','부드럽게 느껴져요.'],['명사 앞에는 like','It looks like a star.','별처럼 보여요.']],
  K07:[['참을 수 없어요','I can’t help laughing.','자꾸 웃음이 나요.'],['시간을 써요','I spend an hour reading.','한 시간 동안 책을 읽어요.'],['하고 싶어요','I feel like dancing.','춤추고 싶어요.'],['반대해요','I object to paying twice.','두 번 내는 것에 반대해요.'],['하느라 바빠요','I’m busy packing.','짐 싸느라 바빠요.']],
  M09:[['항상','I always walk.','늘 걸어요.'],['보통','I usually walk.','대개 걸어요.'],['자주','I often walk.','자주 걸어요.'],['가끔','I sometimes walk.','걸을 때도 있어요.'],['전혀 안 해요','I never walk.','걸어 다니지 않아요.']],
}
const keywords:Record<string,string>={
  BS2:'can you 부탁 요청 수락 거절',B03:'요청',BT:'can may must should will 조동사 종합',
  G27:'부정 의문문 대답', G28:'선택 의문문 대답', M11:'형용사 후치수식 something new', M12:'이어동사', M13:'이어동사',
  M17:'말하는 사람의 태도 필자의 의견 입장 표현', M18:'말하는 사람의 태도 필자의 태도 fortunately',
  MV7:'말하는 사람의 태도 필자의 태도 사실과 의견', N23:'연결어 대조', N24:'연결어 결과', N25:'연결어 추가',
  N26:'접속부사 연결어 대조', K24:'독립 분사구문', B36:'조동사 능력', B39:'선호', I15:'동사 ing 철자 규칙',
}
const legacyNames=new Map<string,string[]>()
for(const [,,title,ids] of originalTopics){
  const key=normalized(title)
  legacyNames.set(key,[...legacyNames.get(key)??[],...ids])
}
const searchable=library.map(item=>{
  const raw=[item.title,item.area,item.goal,item.kind,keywords[item.id]??'',...(restored[item.id]?.flat()??[]),...(aliases.get(item.id)??[])]
  const words=new Set(raw.join(' ').toLowerCase().replace(/[’‘]/g,"'").match(/[a-z]+(?:'[a-z]+)?/g))
  return {item,fields:raw.map(normalized),words}
})

export function findTopics(query:string){
  const terms=query.trim().split(/\s+/).map(normalized).filter(Boolean)
  const full=normalized(query)
  const legacy=legacyNames.get(full)
  const matches=searchable.flatMap(({item,fields,words})=>{
    if(!terms.every(term=>fields.some(field=>field.includes(term))))return legacy?.includes(item.id)?[{item,rank:4}]:[]
    // Keep partial matches as a fallback, e.g. “hers” should find hers before others.
    const partial=terms.some(t=>/^[a-z]+(?:'[a-z]+)?$/.test(t)&&!words.has(t))
    const rank=fields[0]===full?0:partial?5:fields[0].startsWith(full)?1:fields[0].includes(full)?2:terms.every(t=>fields.slice(0,5).some(f=>f.includes(t)))?3:4
    return [{item,rank:legacy?.includes(item.id)?Math.min(4,rank):rank}]
  }).sort((a,b)=>a.rank-b.rank)
  return matches.filter(m=>m.rank<5||matches[0].rank===5).map(r=>r.item)
}

export function sentence(id:string) {return units[id].chunks.map(c=>c[0]).join(' ')}
export function artwork(name:string) {
  if(name==='open-door')return '/grammar-scenes/open-door.jpg'
  return ['height','length','weight'].includes(name)?'/grammar-scenes/'+name+'.svg':'/word-bank-images/'+name+'.webp'
}

const common={scene:'그림으로 이해',parts:'문장 구조',examples:'다양한 예문',errors:'자주 하는 실수',quiz:'확인 문제',exam:'내신 연습'}
export function pageLabels(topic:string,members:string[]) {
  const group=sets[topic]
  const pages:Record<string,string>={}
  if(group)pages.overview=group.kind==='비교'?'나란히 비교':group.kind==='총정리'?'단원 한눈에':'쓰임 한눈에'
  pages.scene=common.scene
  pages.parts=common.parts
  if(group?.kind!=='비교'&&group?.kind!=='총정리')for(const id of members)if(rules[id])pages[id]=rules[id]
  if(members.includes('C17'))pages.verbs='동사별 쓰임'
  Object.assign(pages,{examples:common.examples,errors:common.errors,quiz:common.quiz,exam:common.exam})
  if(group?.kind==='총정리')pages.apply='새 상황에 적용'
  return pages
}
export function createPlan(topic:string):FocusPlan {
  const group=sets[topic], members=topic==='BT'?[...new Set(['B03','B09','B12','B16',...group.ids])]:group?.ids??[topic]
  let pages=Object.keys(pageLabels(topic,members)).filter(k=>!['quiz','exam'].includes(k))
  if(topic==='AS1')pages=['scene','parts','A02','examples','errors']
  if(group?.kind==='비교')pages=['overview']
  if(group?.kind==='총정리')pages=['overview','examples','quiz','apply']
  return {version:1,topic,title:(group??units[topic]).title,members,pages}
}
export function makeSlide(plan:FocusPlan,id:string):GrammarSlide {
  return {id,kind:'grammar',grammarId:'focus-v1-'+plan.topic,focus:plan}
}

export const tables:Record<string,string[][]>={
 ...restored,
 I15:[['보통은 -ing','read → reading','읽고 있어요.'],['끝의 묵음 e를 빼요','make → making','만들고 있어요.'],['짧은 모음 뒤 끝 자음 하나를 한 번 더','run → running','달리고 있어요.'],['-ie는 y로 바꿔요','lie → lying','누워 있어요.']],
 A02:[['보통은 -er','fast → faster','빠른 → 더 빠른'],['e로 끝나면 -r','large → larger','큰 → 더 큰'],['짧은 모음 뒤 끝 자음 하나를 한 번 더','big → bigger','큰 → 더 큰'],['자음 + y는 y를 i로','easy → easier','쉬운 → 더 쉬운']],
 A03:[['더 비싼','more expensive','This watch is more expensive.'],['더 재미있는','more interesting','This book is more interesting.'],['더 편안한','more comfortable','This sofa is more comfortable.']],
 A04:[['좋은','good → better','더 좋은'],['나쁜','bad → worse','더 나쁜'],['많은','many / much → more','더 많은'],['적은 양','little → less','더 적은 양']],
 A05:[['훨씬 더 큰','much bigger','far bigger'],['심지어 더 빠른','even faster','even + 비교급'],['한층 더 어려운','still harder','still + 비교급']],
 A06:[['조금 더 키가 큰','a little taller','차이가 작아요.'],['10cm 더 키가 큰','10 cm taller','얼마나 큰지 정확히 말해요.']],
 A08:[['보통은 -est','fast → fastest','가장 빠른'],['e로 끝나면 -st','large → largest','가장 큰'],['끝 자음을 한 번 더','big → biggest','가장 큰'],['자음 + y는 y를 i로','easy → easiest','가장 쉬운']],
 A16:[['점점 더 추운','colder and colder','같은 비교급을 반복해요.'],['점점 더 재미있는','more and more interesting','more만 반복해요.']],
 verbs:[['하고 싶다','I want to play.','놀고 싶어요.'],['바라다','I hope to win.','이기길 바라요.'],['결정하다','I decided to stay.','남기로 결정했어요.'],['계획하다','We plan to go.','갈 계획이에요.']],
}
export const transfer:Record<string,string[][]>={
  DT:[['마트에서 사과 한 개, 식빵 세 장, 우유 조금을 샀어요. 개수와 양을 넣어 말해 보세요.','I bought an apple, three slices of bread and some milk.','apple은 첫소리가 모음이에요. 빵은 조각을 세고 우유는 양으로 말해요.']],
  ET:[['분실물 상자에 공책 두 권이 있어요. 하나는 내 것, 나머지 하나는 지우 것이라고 말해 보세요.','One notebook is mine. The other is Jiwoo’s.','mine은 내 공책이에요. 두 권이라 남은 한 권은 the other로 정해져요.']],
  FT:[['민서가 “I have a cat. I like music.”이라고 소개했어요. 친구에게 민서의 고양이 얘기를 하고 음악을 좋아하는지도 확인해 보세요.','Minseo has a cat. Does she like music?','민서 한 명이라 has예요. 질문에서는 Does가 그 역할을 맡아서 like는 그대로 둬요.']],
  GT:[['축구부 친구에게 언제, 어디에서, 얼마나 자주 연습하는지 각각 물어보세요.','When do you practice? Where do you practice? How often do you practice?','화요일은 때, 운동장은 장소, 일주일에 두 번은 빈도에 대한 답이에요.']],
  HT:[['어제는 박물관에 갔고 내일은 할머니를 뵙기로 미리 정했어요. 두 일을 말해 보세요.','I went to the museum yesterday. I’m going to visit my grandmother tomorrow.','go의 과거형은 went예요. 미리 정한 계획에는 be going to와 행동을 이어요.']],
  IT:[['오후 3시에 숙제를 마쳤어요. 4시에 친구가 전화했을 때는 간식을 만들고 있었어요. 전화가 왔을 때 이미 끝난 일과 하던 일을 말해 보세요.','When my friend called, I had finished my homework and was making a snack.','전화보다 앞선 완료는 had finished, 그때 진행 중인 행동은 was making이에요.']],
  JT:[['친구가 내게 카드를 줬어요. 그 카드가 나를 행복하게 했어요. 두 문장에서 me 뒤에 각각 무엇이 올까요?','My friend gave me a card. The card made me happy.','받은 물건은 a card이고 나의 기분은 happy예요. 두 번째 문장에서 me와 happy는 같은 사람 이야기예요.']],
  KT:[['유나의 취미는 그림 그리기예요. 지금 그림을 그리고 있어요. 창가에서 그림을 그리는 소녀가 유나라고 소개해 보세요.','Her hobby is drawing. She is drawing now. The girl drawing by the window is Yuna.','첫 drawing은 취미의 이름, 둘째는 진행 중인 행동, 셋째는 어떤 소녀인지 알려 줘요.']],
  LT:[['학교 안내문 세 줄을 쓰세요. 문은 수리 중, 창문은 수리 완료, 자전거는 수리 가능해요.','The door is being repaired. The window has been repaired. The bike can be repaired.','수리를 받는 것은 같아요. being은 진행, has been은 완료, can be는 가능을 알려 줘요.']],
  MT:[['월요일 4시에 학교 정문에서 만나 공원까지 같이 걸어가자고 제안해 보세요.','Let’s meet at the school gate at four on Monday and walk to the park.','정문과 시각은 at, 요일은 on, 향하는 곳은 to로 이어요.']],
  NT:[['비가 와서 집에 머문 일을 이유부터, 결과부터 각각 말해 보세요. 비가 왔는데도 외출한 경우에는 어떻게 바뀔까요?','It rained, so I stayed home. I stayed home because it rained. Although it rained, I went out.','so 뒤는 결과, because 뒤는 이유예요. 예상과 다르게 행동하면 although로 이어요.']],
  OT:[['같은 공원을 ‘지난주에 우리가 방문한 공원’과 ‘처음 만난 공원’으로 각각 소개해 보세요.','This is the park which we visited last week. This is the park where we first met.','visit은 방문한 대상을 받아요. meet는 여기서 만난 장소를 덧붙이니 where가 어울려요.']],
  PT:[['내일 비가 오면 집에 있겠다고 하세요. 지금 날개가 있다면 날아갈 텐데, 어제 일찍 출발했다면 기차를 탔을 텐데도 말해 보세요.','If it rains tomorrow, I’ll stay home. If I had wings, I would fly. If I had left early yesterday, I would have caught the train.','실제 조건은 현재형, 지금의 상상은 과거형, 지나간 일의 가정은 had와 과거분사예요.']],
  QT:[['진이 내게 “Where do you live?”라고 물었고 나는 “I live in Seoul.”이라고 답했어요. 이 대화를 다른 친구에게 전하세요.','Jin asked me where I lived. I told him that I lived in Seoul.','질문을 전할 때는 where 뒤를 I lived 순서로 바꿔요. 대답은 that 뒤에 놓을 수 있어요.']],
  RT:[['The box of pencils와 heavy로 ‘연필이 든 상자는 무겁다’를 말해 보세요. 이어서 ‘모든 연필이 새것인 건 아니다’와 ‘새것이 하나도 없다’를 구별해 보세요.','The box of pencils is heavy. Not all the pencils are new. None of the pencils are new.','주인공은 상자 하나예요. not all은 전부라는 말만 부정하고 none은 하나도 없다는 뜻이에요.']],
  ST:[['불을 켜 달라는 부탁과 가방이 가볍다는 설명을 모두 light를 써서 말해 보세요.','Please turn on the light. My bag is light.','켜는 대상인 light는 명사, 가방의 무게를 알려 주는 light는 형용사예요.']],
  AT:[['키가 148cm, 154cm, 161cm인 유나, 진, 수아가 있어요. 진과 유나를 비교하고 셋 중 1등을 말해 보세요.','Jin is taller than Yuna. Sua is the tallest of the three.','두 명을 비교할 때는 taller than, 셋 중 하나를 고를 때는 the tallest예요.']],
  BT:[['미술실에서 앞치마는 필수예요. 앞치마를 잊은 친구가 선생님께 빌려도 되는지 묻고, 옆 친구에게는 상자를 옮겨 달라고 해요.','You must wear an apron. / May I borrow an apron? / Can you move this box?','규칙은 must, 내가 빌릴 때는 May I, 친구가 움직여 주길 바라면 Can you로 시작해요.']],
  CT:[['독서 동아리에서 하고 싶은 일, 오늘 읽을 책, 도서관에 온 목적을 말해 보세요.','I want to read a novel. / I have a book to read. / I came to the library to study.','원하는 행동, 책을 꾸미는 말, 온 이유가 각각 명사적, 형용사적, 부사적 용법이에요.']],
}
