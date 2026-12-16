// Run with the same HOMEWORK_AUDIO_TOOLS as check-material-cards.mjs.
// Real runner, preview, material builder and controls. No browser, network or learner records.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import React,{act} from 'react';
import {createInstance} from 'i18next';
import {I18nextProvider} from 'react-i18next';
import {createServer} from 'vite';

const app=fileURLToPath(new URL('../../',import.meta.url));
const tools=process.env.HOMEWORK_AUDIO_TOOLS || resolve(app,'node_modules/homework-test-tools');
const {Window}=await import(pathToFileURL(resolve(tools,'node_modules/happy-dom/lib/index.js')));
const dom=new Window();
for(const [key,value] of Object.entries({window:dom,Image:dom.Image,document:dom.document,navigator:dom.navigator,
  localStorage:dom.localStorage,IS_REACT_ACT_ENVIRONMENT:true})) {
  Object.defineProperty(globalThis,key,{value,configurable:true});
}
const {createRoot}=await import('react-dom/client');
const i18n=createInstance();
await i18n.init({lng:'ko',resources:{ko:{translation:{}}}});
const container=dom.document.createElement('div');
dom.document.body.appendChild(container);
const root=createRoot(container);
const heard=[];
let blocked=false;
globalThis.testListen=async word=>{heard.push(word);return !blocked;};
const vite=await createServer({
  root:app,configFile:false,appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},
  esbuild:{jsx:'automatic'},oxc:{jsx:{runtime:'automatic'}},
  plugins:[{name:'offline-choice',enforce:'pre',load(id){
    const file=id.replaceAll('\\','/');
    if(file.endsWith('/lib/supabase.ts'))return 'export const supabase={};';
    if(file.endsWith('/lib/speech.ts'))return 'export const speakVerified=globalThis.testListen, speak=globalThis.testListen;';
    if(file.endsWith('/lib/gameSfx.ts'))return 'export function playSfx(){}';
  }}],
});

// Advance React between timeouts so an autoplay card can schedule its next listen.
const timers=new Map();
let now=0,seq=0;
const schedule=(run,ms=0)=>{timers.set(++seq,{at:now+ms,run});return seq;};
const clear=id=>timers.delete(id);
const clock={setTimeout:schedule,clearTimeout:clear};
const real={setTimeout,clearTimeout};
const tick=async ms=>{
  const end=now+ms;
  for(let n=0;n<100;n++){
    const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
    if(!next || next[1].at>end){now=end;return;}
    const [id,{at,run}]=next;
    timers.delete(id);
    now=at;
    await act(async()=>{run();});
  }
  assert.fail('timer loop');
};
const text=()=>container.textContent;
const buttons=()=>[...container.querySelectorAll('button')];
const labels=node=>{
  const clone=node.cloneNode(true);
  clone.querySelectorAll('[aria-hidden="true"]').forEach(el=>el.remove());
  return clone.textContent.trim();
};
const button=name=>buttons().find(b=>labels(b)===name);
async function click(target){
  const b=typeof target==='string'?button(target):target;
  assert(b && !b.disabled,'Expected enabled '+target+' in '+text());
  await act(async()=>b.click());
}
const options=()=>[...container.querySelectorAll('[data-choice]')];
const prompt=()=>container.querySelector('[data-studio-prompt]')?.textContent;
async function pick(mean,correct){
  await click(options().find(b=>labels(b)===mean));
  assert.match(text(),correct?/studentHw.correct/:/studentHw.wrong/);
  assert(options().every(b=>b.disabled));
  await tick(correct?950:1800);
}
async function intro(count){
  assert.match(text(),/Let's review!/);
  assert(text().includes('오늘 복습할 단어는 '+count+'개예요.'));
  assert.equal(container.querySelector('.hw-milestone button'),null);
  await tick(2499);
  assert.match(text(),/Let's review!/);
  await tick(1);
  assert.match(text(),/단어 다시 익히기/);
}
function summary(){
  assert.match(text(),/Great job!/);
  assert.match(text(),/오늘 숙제를 다 했어요!/);
  assert(button('다시하기') && button('제출하기'));
}
const cards=[['road','길'],['bus','버스'],['map','지도'],['tree','나무']].map(([word,meaning])=>({
  id:word,word,meaning,imageUrl:'/images/'+word+'.png',
}));
try {
  const {default:Runner}=await vite.ssrLoadModule('/src/components/homework/HomeworkRunner.tsx');
  const {default:Preview}=await vite.ssrLoadModule('/src/components/homework/teacher/HomeworkPreview.tsx');
  const {buildMaterialPlan}=await vite.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  const {gradeLocal,answerTextLocal}=await vite.ssrLoadModule('/src/lib/homework/grade.ts');
  Object.assign(dom,clock);
  Object.assign(globalThis,clock);
  const plan=(count,settings={},name='Trip')=>{
    const result=buildMaterialPlan({id:name,name,kind:'word',cards},
      {activities:['choice'],quantities:{choice:count,learn:1},...settings},[]);
    assert.deepEqual(result.issues,[]);
    return result.items.map((item,i)=>({...item,id:name+'-'+i}));
  };
  let mount=0;
  async function render(Component,props){
    await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},
      React.createElement(Component,{key:++mount,title:'Test',startImmediately:true,...props}))));
    await tick(0);
  }

  const {lookupWordPos,savedWordPos}=await vite.ssrLoadModule('/src/lib/homework/wordPartOfSpeech.ts');
  for(const [w,g,p] of [['terribly','지독하게','부사'],['golden','금으로 된','형용사'],
    ['wave','파도','명사'],['wave','손을 흔들다','동사'],['waste','쓰레기','명사'],['bus','버스','명사'],
    ['plant','식물, 심다','명사·동사'],['road','길','명사'],['favor','호의','명사'],['single-use','일회용의','형용사'],['look up','찾아보다','']])
    assert.equal(await lookupWordPos(w,g),p);
  assert.equal(savedWordPos('get up','동사'),'');
  assert.equal(savedWordPos('terribly','adv.'),'부사');
  const legacy=plan(1,{activities:['learn'],listenCount:1});
  Object.assign(legacy[0].config.block,{text:'terribly',translation:'지독하게'});
  await render(Preview,{items:legacy});
  assert.match(text(),/terribly부사지독하게/);
  await tick(1050);
  summary();

  await render(Preview,{startImmediately:false,items:plan(1)});
  assert.match(text(),/오늘의 숙제/);
  assert.equal(options().length,0);
  await click('Test시작하기');
  await pick('길',true);
  summary();
  await click('제출하기');
  await click('studentHw.goHome');
  assert.match(text(),/오늘 할 숙제가 없어요/);
  await click('완료한 숙제');
  assert.match(text(),/Test.*완료/);
  console.log('PASS preview starts at sample home, submits locally and returns to virtual history');
  for(const autoReview of [false,true])for(const right of [false,true]){
    await render(Preview,{items:plan(1,{autoReview})});
    await pick(right?'길':'버스',right);
    if(autoReview && !right){
      heard.length=0;
      await intro(1);
      assert.match(text(),/road명사길/);
      assert.equal(container.querySelector('article img')?.getAttribute('src'),cards[0].imageUrl);
      await tick(1700);
      assert.deepEqual(heard,['road','road']);
      assert.match(text(),/다시 도전!/);
      assert.deepEqual(options().map(labels).sort(),cards.map(c=>c.meaning).sort());
      await pick('버스',false);
    }
    summary();
  }
  await render(Preview,{items:plan(1,{listenCount:1})});
  await pick('버스',false);
  await intro(1);
  await tick(1050);
  await pick('길',true);
  summary();
  await click('제출하기');
  assert.match(text(),/studentHw.doneTitle1 \/ 1/);
  assert.doesNotMatch(text(),/studentHw.wrongCount/);
  await render(Preview,{items:plan(1,{activities:['learn'],listenCount:1})});
  await tick(1050);
  summary();
  console.log('PASS preview ON/OFF × correct/missed, default listens, 4 choices, no third attempt, learn only');

  const {wordPosLookup}=await vite.ssrLoadModule('/src/lib/homework/materialSources.ts');
  const lookupPos=wordPosLookup([{word:'road',meaning:'길',part_of_speech:'명사'},
    {word:'map',meaning:'지도',part_of_speech:'명사'},{word:'map',meaning:'그리다',part_of_speech:'동사'}]);
  assert.equal(lookupPos(cards[2]),'명사');
  assert.equal(lookupPos({...cards[2],meaning:'다른 뜻'}),undefined);
  const steps=buildMaterialPlan({id:'nav',name:'Nav',kind:'word',cards:cards.slice(0,3)},
    {activities:['learn','say'],listenCount:1},[],{lookupPos}).items.map((it,i)=>({...it,id:'nav-'+i}));
  const saves=[];
  await render(Runner,{items:steps,api:{progress:async(id,event,data)=>saves.push([id,data])},
    initialAnswers:new Map(),finishedItems:new Set(),shadowLinesDone:new Map(),saveState:'saved'});
  assert(button('이전').disabled && text().includes('명사'));
  await tick(1050);await click('다음');await click('이전');await click('이전');await tick(4000);
  assert(text().includes('road') && button('이전').disabled);
  assert.equal(saves.length,2);
  await click('다음');await click('다음');await click('다음');
  assert(button('이전').disabled && button('다음').disabled);
  for(let i=0;i<3;i++) {
    for(let j=0;j<3;j++){
      assert(button('다음').disabled);
      const mic=buttons().find(b=>b.getAttribute('aria-label')==='눌러서 말하기');
      await click(mic);
      if(i && j===1) {
        await click('이전');await tick(4000);assert(text().includes(cards[i-1].word));
        await click('다음');
      }
    }
    await click('다음');
    assert.deepEqual(saves.at(-1)[1],{speechSkipped:true,failedCaptures:3});
  }
  assert.deepEqual(saves.map(([id])=>id),steps.map(it=>it.id));
  summary();
  console.log('PASS POS, previous/next, no replay writes, 3 failures per word and final summary');

  // Remount with fresh copies of server state, including after dropping all device storage.
  const items=[...plan(3,{activities:['learn','choice'],listenCount:3}),...plan(1,{autoReview:false},'Places')];
  const [,quiz,other]=items;
  const projected=structuredClone(items);
  for(const item of projected)for(const q of item.content.questions)delete q.correct;
  const first=new Map(),meta=new Map(),done=new Set(),events=[],redos=[];
  let fail='',finishes=0;
  const grade=(id,index,response)=>{
    const q=items.find(it=>it.id===id).content.questions[index];
    return {correct:gradeLocal(q,response),answer:answerTextLocal(q)};
  };
  const api={
    cacheScope:'choice-ui',
    submit:async(id,index,response)=>{
      const result=grade(id,index,response);
      first.set(id+':'+index,result);
      return result;
    },
    progress:async(id,event,data)=>{
      if(event==='item_complete'){done.add(id);meta.set(id,structuredClone(data));}
    },
    review:async(id,index,event,response)=>{
      if(fail===event){fail='';throw Error('offline');}
      events.push([id,index,event]);
      const result=event==='retry'?grade(id,index,response):{correct:null,answer:null};
      const data=meta.get(id);
      data.choiceReview??={};
      data.choiceReview[index]={studied:event!=='intro',correct:result.correct};
      return result;
    },
    redo:async(revision,parts)=>{
      if(fail==='redo'){fail='';throw Error('offline');}
      redos.push(structuredClone({revision,parts}));
    },
    finish:async()=>{
      if(++finishes===1)throw Error('offline');
      return {score:3,total:4};
    },
  };
  const reload=async(alreadyFinished=false)=>{
    localStorage.clear();
    await render(Runner,{items:projected,api,alreadyFinished,initialAnswers:structuredClone(first),finishedItems:new Set(done),
      initialMeta:[...meta].map(([item_id,data])=>({item_id,meta:structuredClone(data)})),
      shadowLinesDone:new Map(),saveState:'saved'});
  };
  await reload();
  await tick(2350);
  assert.equal(prompt(),'road');
  await pick('버스',false);
  await reload();
  assert.equal(prompt(),'bus');
  await pick('길',false);
  await pick('지도',true);
  await tick(800);
  await reload();
  heard.length=0;
  await intro(2);
  assert.match(text(),/1 \/ 2.*road명사길/);
  await tick(2350);
  assert.deepEqual(heard,['road','road','road','bus']);
  assert.match(text(),/2 \/ 2.*bus명사버스/);
  blocked=true;
  await reload();
  assert.match(text(),/2 \/ 2.*bus명사버스/);
  fail='study';
  await click('뜻 확인하고 계속하기');
  await click('저장 다시 시도');
  blocked=false;
  assert.match(text(),/다시 도전!.*1 \/ 2/);
  assert.equal(prompt(),'bus');
  const order=options().map(labels);
  assert.notDeepEqual(order,quiz.content.questions[1].choices);
  await reload();
  assert.deepEqual(options().map(labels),order);
  fail='retry';
  await click(options().find(b=>labels(b)==='버스'));
  assert.match(text(),/연결/);
  await pick('버스',true);
  await reload();
  assert.match(text(),/다시 도전!.*2 \/ 2/);
  assert.equal(prompt(),'road');
  await pick('버스',false);
  assert.equal(prompt(),'road');
  assert.doesNotMatch(text(),/다시 도전!/);
  await pick('버스',false);
  summary();
  assert.deepEqual(events,[[0,'intro'],[0,'study'],[1,'study'],[1,'retry'],[0,'retry']].map(e=>[quiz.id,...e]));
  assert.equal(first.size,4);
  assert.equal(finishes,0);
  await reload();
  summary();
  console.log('PASS learn → choice → timed review, blocked audio, offline retry, stable choices after reload, second material');

  await click('다시하기');
  assert.equal(buttons().filter(b=>labels(b).includes('✓ 완료')).length,3);
  const chooseTrip=()=>click(buttons().find(b=>labels(b).startsWith('뜻 고르기Trip')));
  await chooseTrip();
  await pick('길',true);
  await click('다시하기 종료');
  await click('돌아가기');
  summary();
  assert.equal(redos.length,0);
  await click('다시하기');
  await chooseTrip();
  await pick('길',true);
  await reload();
  summary();
  assert.equal(redos.length,0);
  await click('다시하기');
  await chooseTrip();
  await pick('버스',false);
  await pick('버스',true);
  await pick('지도',true);
  await intro(1);
  await tick(2350);
  assert.equal(redos.length,0);
  fail='redo';
  await pick('길',true);
  assert.equal(redos.length,0);
  assert.match(text(),/studentHw.finishOffline/);
  await click('studentHw.tryAgain');
  summary();
  assert.equal(redos.length,1);
  const [part]=redos[0].parts;
  assert.deepEqual(redos[0].parts.map(p=>p.id),[quiz.id]);
  assert.equal(quiz.content.questions[0].choices[part.answers[0].response],'버스');
  assert.equal(quiz.content.questions[0].choices[part.answers[0].retry],'길');
  assert.equal(meta.get(other.id).choiceReview,undefined);
  assert.equal(finishes,0);
  await click('다시하기');
  const send=button('제출하기');
  await act(async()=>{send.click();send.click();});
  assert.equal(finishes,1);
  assert.match(text(),/studentHw.finishOffline/);
  await click('studentHw.tryAgain');
  assert.equal(finishes,2);
  await reload(true);
  assert.match(text(),/studentHw.doneTitle/);
  assert(!button('다시하기') && !button('제출하기'));
  assert.equal(finishes,2);
  console.log('PASS grouped picker, cancel, selected retry with review, single submission, retry after failure, submitted reload');
} finally {
  await act(async()=>root.unmount());
  Object.assign(globalThis,real);
  await vite.close();
  await dom.happyDOM.close();
}
