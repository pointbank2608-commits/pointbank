import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import React, { act } from 'react';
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
  await click('테스트 학생 보기');
  const old=container.querySelector('select[aria-label="older 판정"]');
  assert.equal(old.value,'ungraded');
  assert(!container.querySelector('select[aria-label="영상 판정"]'));
  assert.equal(container.querySelector('mark').textContent.trim(),'a');
  assert.equal(container.querySelector('del').textContent.trim(),'the');
  await click('I see the dog. 녹음 재생');
  assert.equal(plays,1);
  await click('I see the dog. 녹음 일시정지');
  assert.equal(pauses,1);
  await click('I see the dog. 녹음 재생');
  await click('bridge 녹음 재생');
  assert.equal(pauses,2);
  assert(audio.src.endsWith('audio-1'));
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
    old.value='correct';
    old.dispatchEvent(new dom.Event('change',{bubbles:true}));
  });
  assert(container.textContent.includes('정답률 67%'));
  console.log('PASS speech review UI with mock audio and RPCs: playback, pause, switching, diff, 50%→100%→50%, draft retained, explicit share only, old/new rules.');
} finally {
  await act(async()=>root.unmount());
  await server.close();
  await dom.happyDOM.close();
}
