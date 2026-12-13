import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import React, { act } from 'react';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { createServer } from 'vite';

const app=fileURLToPath(new URL('../../',import.meta.url));
const tools=process.env.HOMEWORK_AUDIO_TOOLS || resolve(app,'node_modules/homework-test-tools');
const {Window}=await import(pathToFileURL(resolve(tools,'node_modules/happy-dom/lib/index.js')));
const dom=new Window();
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.navigator});
Object.assign(globalThis,{window:dom,document:dom.document,IS_REACT_ACT_ENVIRONMENT:true});
const {createRoot}=await import('react-dom/client');

const observed=(heard,state='result')=>({heard,state,confidence:0.98});
const rows=['I see the dog.', 'bridge','train','home'].map((word,index)=>({
  attempt_id:'adult',item_id:'item-'+index,finished:true,title:'말하기',meta:{
    recording:'audio-'+index,speech:{expected:word,accepted:[],tries:2,
      ...[observed('I see a dog.'), observed('Bridge!'), observed('','error'), observed('','off')][index]},
  },
}));
rows.push({attempt_id:'adult',item_id:'legacy',finished:true,title:'기존 녹음',meta:{recording:'audio-old'}});
rows.push({attempt_id:'adult',item_id:'movie',finished:true,title:'영상',meta:{recording:'audio-video'}});
const notes=[];
let plays=0;
let pauses=0;
globalThis.testSpeech={
  recordingUrl:async path=>'https://example.invalid/'+path,
  reviewSpeech:async (attempt,item,manual)=>{
    assert.equal(attempt,'adult');
    const target=rows.find(row=>row.item_id===item);
    target.meta.speech??={expected:'older',accepted:[],state:'off',heard:'',tries:null};
    target.meta.speech.manual=manual;
  },
  saveSpeechNote:async (attempt,text,share)=>{
    notes.push({attempt,text,share});
    rows[0].speech_note=text;
  },
};
const server=await createServer({root:app,configFile:false,appType:'custom',logLevel:'error',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null},
  esbuild:{jsx:'automatic'},oxc:{jsx:{runtime:'automatic'}},
  plugins:[{name:'test-speech',enforce:'pre',load(id) {
    const file=id.replaceAll('\\','/');
    if (file.endsWith('/lib/supabase.ts')) return 'export const supabase=globalThis.testSpeech;';
    if (file.endsWith('/lib/homework/blockApi.ts')) return 'export const {recordingUrl,reviewBlock,reviewSpeech,saveSpeechNote}=globalThis.testSpeech;';
    if (file.endsWith('/components/PlainTeachingVideo.tsx')) return 'export default function MockVideo(){return null;}';
  }}]});
const container=dom.document.createElement('main');
dom.document.body.appendChild(container);
const root=createRoot(container);
const click=async label=>{
  const button=[...container.querySelectorAll('button')].find(b=>(b.ariaLabel||b.getAttribute('aria-label')||b.textContent)===label);
  assert(button && !button.disabled,label);
  await act(async()=>button.click());
};

try {
  const {SpeechResults,useSpeechPlayback}=await server.ssrLoadModule('/src/components/homework/teacher/SpeechResults.tsx');
  const {judgeSpeech,autoVerdict,speechTotals,speechSummary}=await server.ssrLoadModule('/src/lib/homework/speechAssessment.ts');
  for (const [target,heard] of [["We're ready!",'we are ready'],["'You are ready!'",'you are ready'],["I can't go","I cannot go"],["He's arrived","He's arrived!"]]) {
    assert.equal(judgeSpeech(target,[],observed(heard)),'correct');
  }
  for (const [target,heard] of [["We're ready!",'were ready'],['they go','they went'],['dogs','dog'],["don't go",'do go']]) {
    assert.notEqual(judgeSpeech(target,[],observed(heard)),'correct');
  }
  assert.equal(judgeSpeech('uncle',[],observed('ankle')),'review');
  assert.equal(judgeSpeech("they're",[],observed('their')),'review');
  assert.equal(judgeSpeech("mother",[],observed('father')),'wrong');
  assert.equal(autoVerdict({expected:'uncle',accepted:[],rule:1,...observed('ankle')}),'wrong');
  assert.equal(speechTotals(rows.slice(2,4).map(r=>r.meta.speech)).rate,'—');
  assert(!speechSummary([rows[3].meta.speech]).includes('정확'));
  for (const [expected,heard,verdict] of [
    ['apple','apple','correct'], ['apple','Apple.','correct'], ['apple','apple apple','correct'],
    ['apple','orange','wrong'], ['apple','','review'], ['apple','  ','review'],
    ['I have an apple.','I have an apple','correct'],
    ['I have an apple.','I have an apple I have an apple','correct'],
    ['I have an apple.',' I have an apple. I have an apple! I have an apple? ','correct'],
    ['I have an apple.','I have an orange','wrong'],
    ['I have an apple.','I have an apple I have an orange','wrong'],
    ['I have an apple.','apple','wrong'], ['I have an apple.','I have apple','wrong'],
    ['I really really like it.','I really like it.','wrong'],
    ['I really really like it.','I really really like it I really really like it','correct'],
  ]) assert.equal(judgeSpeech(expected,[],observed(heard)),verdict,heard);
  assert.equal(judgeSpeech('I have an apple.',['I have apple'],observed('I have apple I have apple')),'correct');
  assert.equal(judgeSpeech('apple',[],observed('apple','error')),'review');
  assert.equal(judgeSpeech('apple',[],observed('','off')),'ungraded');
  const repeated='I have an apple. I have an apple.';
  for(const [expected,heard] of [
    ['apple','apple apple'],['apple','APPLE, apple apple!'],['I have an apple.',repeated],
    ['I like it very very much.','I like it very very much.'],['very very','very very very very'],
  ]) assert.equal(judgeSpeech(expected,[],observed(heard)),'correct');
  for(const heard of ['I have an orange.','I have an apple I have an orange.', 'I have an apple apple'])
    assert.notEqual(judgeSpeech('I have an apple.',[],observed(heard)),'correct');
  assert.notEqual(judgeSpeech('very very',[],observed('very')),'correct');
  assert.equal(judgeSpeech('apple',[],observed('apple apple'),2),'wrong');
  assert.equal(judgeSpeech('apple',[],{...observed('orange'),confidence:0.4}),'review');
  const model={expected:'apple',accepted:[],rule:3,tries:1,misses:0,...observed('apple apple')};
  assert.equal(speechTotals([{...model,manual:'wrong'}]).rate,'0%');
  assert.match(speechSummary([model]),/모두/);
  assert.match(speechSummary([{...model,tries:2,misses:1}]),/연습/);
  const mixed=[model,{...model,expected:'I eat fish.',manual:'wrong'},{...model,expected:'bus',state:'silent',heard:''}];
  assert.equal(speechTotals(mixed).rate,'50%');
  assert.match(speechSummary(mixed),/3개 문항 중 1개.*I eat fish.*bus/);
  assert.match(speechSummary(['one','two','three','four'].map(expected=>({...model,expected,manual:'wrong'}))),/외 1개/);
  assert.equal(speechTotals([...Array(8).fill(model),...Array(2).fill(mixed[1]),mixed[2]]).rate,'80%');
  assert.equal(speechTotals([model,mixed[2],{...model,state:'off'}]).rate,'100%');
  const {listenForSpeech}=await server.ssrLoadModule('/src/lib/homework/localUtterance.ts');
  let engine;
  dom.SpeechRecognition=class {constructor(){engine=this;}start(){}abort(){}stop(){}};
  const seen=[];
  const segment=(transcript,isFinal=true)=>Object.assign([{transcript,confidence:.99}],{isFinal});
  const take=listenForSpeech(e=>seen.push(e.heard));
  const before=engine;
  before.onresult({results:[segment('new',false)]});
  before.onresult({results:[segment('apple')]});
  before.onresult({results:[segment('apple')]});
  before.onresult({resultIndex:1,results:[segment('apple'),segment('app',false)]});
  before.onresult({resultIndex:1,results:[segment('apple'),segment('apple')]});
  const oldResult=before.onresult;
  take.abort();await take.finished;
  assert.equal(before.onresult,null);
  const next=listenForSpeech(e=>seen.push(e.heard));
  oldResult({results:[segment('late')]});
  engine.onresult({results:[segment('bus')]});
  const late=engine.onresult;
  next.stop();
  engine.onresult({resultIndex:1,results:[segment('bus'),segment('ride')]});
  engine.onend();await next.finished;
  late({results:[segment('stale')]});
  assert.deepEqual(seen,['apple','apple apple','bus','bus ride']);
  console.log('PASS whole repeats, mixed utterances, v2 preservation, manual overrides, summary cases and final/interim/retake isolation');
  const i18n=createInstance();
  await i18n.use(initReactI18next).init({lng:'ko',resources:{ko:{translation:{}},en:{translation:{}}}});
  const {SpeechPreference}=await server.ssrLoadModule('/src/components/homework/SpeechPreference.tsx');
  const {useSpeechChoice}=await server.ssrLoadModule('/src/components/homework/useSpeechChoice.tsx');
  const starts=[], firstSession={}, calls=[], records=new Map();
  let failed=false;
  globalThis.testSpeech.rpc=(fn,args)=>({abortSignal:async()=>{
    calls.push({fn,args});
    if(failed) return {error:'offline'};
    const parent=fn==='parent_speech_preference', id=parent?'A':args.p_token;
    const row=records.get(id)??{choice:'unset',guardian_allowed:false};
    if(args.p_choice) {
      row.choice=args.p_choice;
      row.setup_seen=true;
      if(parent)row.guardian_allowed=row.choice==='enabled';
      records.set(id,row);
    }
    return {data:{...row}};
  }});
  function Mic({api}) {
    const consent=useSpeechChoice(api,true,async allow=>starts.push((typeof allow==='function'?await allow():allow)===true));
    return React.createElement('div',null,React.createElement('button',{onClick:consent.start},'말하기'),consent.settings);
  }
  const openMic=async(key,api)=>act(async()=>root.render(React.createElement(Mic,{key,api})));
  await openMic('first',firstSession);await click('말하기');
  assert.deepEqual(starts,[false]);
  await click('음성 인식 설정');await click('녹음하고 자동 채점하기');await openMic('second',firstSession);await click('말하기');
  await openMic('other',{});await click('말하기');
  assert.deepEqual(starts,[false,true,false]);assert.equal(calls.length,0);
  const show=async(token,homework,parent=false)=>act(async()=>root.render(React.createElement(SpeechPreference,
    {key:homework||token,token,homework,parent},homework?React.createElement(Mic,{api:{}}):null)));
  const dialog=()=>container.querySelector('dialog[open]');
  await act(async()=>root.render(React.createElement(SpeechPreference,{token:'A',beforeRedirect:true},'redirect')));
  assert(!container.textContent.includes('redirect'));assert(dialog());assert(container.textContent.includes('말하기 숙제 자동 채점 안내'));
  await click('보호자 확인 후 자동 채점 사용하기');
  assert.equal(container.querySelectorAll('input[type=password]').length,2);
  failed=true;await click('녹음만 하기');assert(dialog());assert(container.querySelector('[role=alert]'));
  failed=false;await click('녹음만 하기');assert(!dialog());assert.equal(container.textContent,'redirect');
  await show('A','word');await click('말하기');assert(!dialog());assert.equal(starts.at(-1),false);
  await show('parent',undefined,true);await act(async()=>container.querySelector('button').click());
  await click('녹음하고 자동 채점하기');assert(!dialog());
  await show('A','sentence');await click('말하기');await click('말하기');
  assert.deepEqual(starts.slice(-2),[true,true]);assert(!dialog());
  assert.equal(calls.at(-1).args.p_homework,'sentence');
  records.get('A').guardian_allowed=false;await click('말하기');assert.equal(starts.at(-1),false);
  records.get('A').guardian_allowed=true;
  failed=true;await click('말하기');assert.equal(starts.at(-1),false);
  await show('B');assert(!dialog());assert(!container.textContent.includes('자동 채점'));
  failed=false;await show('A');assert(!dialog());await show('B');assert(dialog());await click('닫기');
  await show('B','word');await click('말하기');assert.equal(starts.at(-1),false);
  await show('B');assert(!dialog());
  await show('A','word');await click('음성 인식 설정');await click('녹음만 하기');
  await show('A','next');await click('말하기');assert(!dialog());assert.equal(starts.at(-1),false);
  await act(async()=>{await i18n.changeLanguage('en');});
  await click('Speech recognition settings');
  assert(container.textContent.includes('Automatically grade speaking homework?'));
  await click('Record only');
  await act(async()=>{await i18n.changeLanguage('ko');});
  console.log('PASS preview isolation, first setup, persistence, dismissal, failures, guardian gating, revocation, device and account changes');
  function App() {
    const playback=useSpeechPlayback();
    const [,update]=React.useState(0);
    return React.createElement('div',null,playback.player,React.createElement(SpeechResults,{
      playback,rows,name:'테스트',reload:async()=>update(count=>count+1), originals:{legacy:{text:'older'}},originalsFailed:false,
    }));
  }
  await act(async()=>root.render(React.createElement(App)));
  const audio=container.querySelector('audio');
  let paused=true;
  Object.defineProperty(audio,'paused',{get:()=>paused});
  audio.play=async()=>{plays++;paused=false;};
  audio.pause=()=>{if(!paused) pauses++;paused=true;};
  assert(container.textContent.includes('정답률 50%'));
  await click('테스트 말하기 펼치기');
  const old=container.querySelector('select[aria-label="older 판정"]');
  assert.equal(old.value,'ungraded');
  assert(!container.querySelector('select[aria-label="영상 판정"]'));
  assert.equal(container.querySelector('mark').textContent.trim(),'a');
  assert.equal(container.querySelector('del'),null);
  assert(!container.textContent.includes('같은 판정으로 확인'));
  await click('I see the dog. 녹음 재생');
  assert.equal(plays,1);
  await click('I see the dog. 녹음 일시정지');
  assert.equal(pauses,1);
  await click('I see the dog. 녹음 재생');
  await click('bridge 녹음 재생');
  assert.equal(pauses,2);
  assert(audio.src.endsWith('audio-1'));
  await click('테스트 말하기 접기');
  assert.equal(pauses,3);
  assert.equal(container.querySelector('table'),null);
  await click('테스트 말하기 펼치기');
  const legacyAgain=container.querySelector('select[aria-label="older 판정"]');
  const change=async verdict=>act(async()=>{
    const select=container.querySelector('select');
    select.value=verdict;
    select.dispatchEvent(new dom.Event('change',{bubbles:true}));
  });
  await change('correct');
  assert(container.textContent.includes('정답률 100%'));
  await click('수정하기');
  const textarea=container.querySelector('textarea');
  await act(async()=>{
    Object.getOwnPropertyDescriptor(dom.HTMLTextAreaElement.prototype,'value').set.call(textarea,'확인한 문장입니다.');
    textarea.dispatchEvent(new dom.Event('input',{bubbles:true}));
  });
  await click('요약 저장');
  await change('wrong');
  assert(container.textContent.includes('정답률 50%'));
  await click('학부모에게 공유');
  assert(container.querySelector('dialog').textContent.includes('테스트 학생'));
  assert(container.querySelector('dialog').textContent.includes('확인한 문장입니다.'));
  await click('취소');
  assert.deepEqual(notes,[{attempt:'adult',text:'확인한 문장입니다.',share:false}]);
  await click('학부모에게 공유');
  await click('공유하기');
  assert.deepEqual(notes.at(-1),{attempt:'adult',text:'확인한 문장입니다.',share:true});
  await act(async()=>{
    legacyAgain.value='correct';
    legacyAgain.dispatchEvent(new dom.Event('change',{bubbles:true}));
  });
  assert(container.textContent.includes('정답률 67%'));
  console.log('PASS speech review UI with mock audio and RPCs: playback, pause, switching, diff, 50%→100%→50%, draft retained, explicit share only, old/new rules.');
} finally {
  await act(async()=>root.unmount());
  await server.close();
  await dom.happyDOM.close();
}
