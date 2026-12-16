import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import React, { act } from 'react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createServer } from 'vite';

// A component test with synthetic media devices. Does not launch a browser or use a microphone.
const app = fileURLToPath(new URL('../../', import.meta.url));
const toolsDir = resolve(process.env.HOMEWORK_AUDIO_TOOLS || resolve(app,'node_modules/homework-test-tools'));
const { Window } = await import(pathToFileURL(resolve(toolsDir,'node_modules/happy-dom/lib/index.js')));
const dom = new Window();
for (const [name,value] of Object.entries({window:dom, Image:class {set src(_url){this.onerror?.();}}, document:dom.document, navigator:dom.navigator,
  IS_REACT_ACT_ENVIRONMENT:true, localStorage:dom.localStorage})) Object.defineProperty(globalThis,name,{configurable:true,value});
const { createRoot } = await import('react-dom/client');
let engines=0, requests=0, lastTrack;
let deny=false, recordNumber=0, audioCount=0, heard='road', empty=false;
Object.defineProperty(dom.navigator, 'mediaDevices',{value:{getUserMedia:async()=>{
  requests++;
  if (deny) throw new DOMException('test','NotAllowedError');
  const track=Object.assign(new dom.EventTarget(),{enabled:true,muted:false,readyState:'live',stop(){this.readyState='ended';}});
  lastTrack=track;
  return {active:true,getTracks:()=>[track],getAudioTracks:()=>[track]};
}}});
class Recorder {
  static isTypeSupported(){return true;}
  state='inactive';
  start(){this.state='recording';queueMicrotask(()=>this.onstart?.());}
  stop(){
    if(this.state!=='recording')return;
    this.state='inactive';
    this.ondataavailable?.({data:new Blob([new Uint8Array(empty?0:128).fill(++recordNumber)])});
    this.onstop?.();
  }
}
globalThis.Audio=class extends dom.Audio {
  set src(value){if(value.startsWith('blob:'))queueMicrotask(()=>this.onloadeddata?.());else super.src=value;}
};
const defaultMeter=class {
  state='running';
  async close(){this.state='closed';}
  async decodeAudioData(){return {sampleRate:10000,getChannelData(){return Float32Array.from({length:6000},(_,i)=>i<1100?.008*(1+i/1000)*Math.sin(i):0);}};}
};
dom.AudioContext=defaultMeter;
globalThis.MediaRecorder=Recorder;
dom.SpeechRecognition=class {
  constructor(){engines++;}
  start(){assert.equal(this.lang,'en-US');if(heard)this.onresult?.({results:[[{transcript:heard,confidence:0.97}]]});}
  stop(){this.onend?.();} abort(){}
};
dom.speechSynthesis={cancel(){}};
globalThis.testMaterialAudio=async()=>{audioCount++;return true;};
let video;
globalThis.testMaterialVideo=props=>{video=props;return React.createElement('div',null,'테스트 영상');};
const server=await createServer({
  root:app,configFile:false,appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},
  esbuild:{jsx:'automatic'},oxc:{jsx:{runtime:'automatic'}},
  plugins:[{name:'test-media',enforce:'pre',load(id){
    const file=id.replaceAll('\\','/');
    if(file.endsWith('/src/lib/useYoutubeWatch.ts'))return 'export function useYoutubeWatch(id,end){globalThis.watchEnd=end;return {ready:true,play(){},snapshot:()=>({durationSec:100,watchedSec:100})}}';
    if(file.endsWith('/src/lib/supabase.ts'))return 'export const supabase={};';
    if(file.endsWith('/src/lib/speech.ts'))return 'export const speakVerified = (...args) => globalThis.testMaterialAudio(...args);';
    if(file.endsWith('/src/components/PlainTeachingVideo.tsx'))return 'export default function Video(props){return globalThis.testMaterialVideo(props);}';
  }}],
});
const rootElement=dom.document.createElement('div');dom.document.body.appendChild(rootElement);
const root=createRoot(rootElement);
let uploaded=[],submitted=[],rejectUpload=false, rejectCommit=false;
const api={uploadRecording:async(_id,blob)=>{uploaded.push(blob);if(rejectUpload)throw Error('offline');return 'test/path';}};
const complete=async meta=>{if(rejectCommit)throw Error('network');submitted.push(meta);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const button=label=>[...rootElement.querySelectorAll('button')].find(x=>{
  const copy=x.cloneNode(true);
  copy.querySelectorAll('[aria-hidden="true"]').forEach(icon=>icon.remove());
  return (x.getAttribute('aria-label')??copy.textContent.trim())===label;
});
const click=async label=>{
  const target=button(label);assert(target,label);assert(!target.disabled,label);
  await act(async()=>{target.click();});
};
const record=async()=>{
  await click(button('다시 말하기') ? '다시 말하기' : '눌러서 말하기');
  await wait(540);await click('녹음 끝내기');
};
async function checkGuide(action, ...steps) {
  const counts=[uploaded.length,submitted.length];
  await click(action);
  assert.deepEqual([uploaded.length,submitted.length],counts);
  const list=rootElement.querySelector('[aria-live="polite"] ol');
  assert(list,'missing submission guidance');
  assert.equal(list.children.length,steps.length);
  steps.forEach((step,index)=>assert(list.children[index].textContent.includes(step),step));
}
try{
  const {default:Card}=await server.ssrLoadModule('/src/components/homework/MaterialStudyCard.tsx');
  const {SpeechContext}=await server.ssrLoadModule('/src/components/homework/speechPreferenceApi.ts');
  const {playLessonAudio,prepareCards}=await server.ssrLoadModule('/src/components/homework/listeningAudio.ts');
  const NativeAudio=globalThis.Audio;
  const players=[];
  globalThis.Audio=class {
    constructor(){players.push(this);}
    async play(){this.paused=false;}
    pause(){this.paused=true;}
    removeAttribute(){this.src='';}
  };
  try {
    const clip = name=>({method:'material:learn',audioUrl:name+'.wav'});
    prepareCards(clip('apple'),clip('bear'));prepareCards(clip('apple'),clip('bear'));
    assert.deepEqual(players.map(p=>p.src),['apple.wav','bear.wav']);
    const abort=new AbortController();
    for(let i=0;i<2;i++){
      const playing=playLessonAudio('apple','apple.wav',abort.signal);
      players[0].onprogress();players[0].onplaying();players[0].onended();
      assert(await playing);assert.equal(players.length,2);
    }
    prepareCards(clip('bear'),clip('cat'));
    assert.equal(players[0].src,'');assert.equal(players.length,3);
    const missing=playLessonAudio('bear','bear.wav',abort.signal);
    players[1].onerror();assert.equal(await missing,false);
    const retry=playLessonAudio('bear','bear.wav',abort.signal);
    players[3].onended();assert(await retry);
    const cancelled=playLessonAudio('cat','cat.wav',abort.signal);
    abort.abort();assert.equal(await cancelled,false);assert.equal(players[2].onended,null);
    console.log('PASS first + next file preloading, player reuse, download failure, retry and navigation abort');
  } finally {prepareCards();globalThis.Audio=NativeAudio;}
  const {createMicrophoneSession,MicrophoneSession}=await server.ssrLoadModule('/src/components/homework/homeworkMicrophoneSession.ts');
  let session, speechAccess=null;
  async function render(id,method,block={},lines=[],navigation){
    const config={block:{method:'material:'+method,completion:['listen','watch'].includes(method)?'confirm':'recording',
      text:'road',translation:'길',audioUrl:'',start:0,end:1,hiddenWords:[],...block}};
    await act(async()=>{root.render(React.createElement(SpeechContext.Provider,{value:speechAccess},React.createElement(MicrophoneSession.Provider,{value:session},React.createElement(Card,{key:id,item:{id,title:method,config,content:{lines}},
      api,navigation,preview:false,onDone:complete}))));await wait(5);});
  }
  const {judgeSpeech,speechTotals,speechSummary}=await server.ssrLoadModule('/src/lib/homework/speechAssessment.ts');
  const observed=(heard,confidence=.97)=>({state:'result',heard,confidence});
  assert.equal(judgeSpeech('The road!',[],observed('  THE   ROAD.')),'correct');
  assert.equal(judgeSpeech('big',['large'],observed('large')),'correct');
  for(const [expected,heard] of [['cats','cat'],['I do not play','I do play']]) assert.notEqual(judgeSpeech(expected,[],observed(heard)),'correct');
  assert.equal(judgeSpeech('right',[],observed('write')),'review');
  assert.equal(judgeSpeech('dog',[],observed('table',.48)),'review');
  const samples=['correct','wrong','review','ungraded'].map(manual=>({...observed('road'),expected:'road',accepted:[],manual}));
  assert.equal(speechTotals(samples).rate,'50%');assert(speechSummary(samples).split('.').length<=3);
  const countEngines=()=>engines;
  const {recordedVoice,voiceDetector}=await server.ssrLoadModule('/src/components/homework/voiceTiming.ts');
  const pcm = fn => recordedVoice({sampleRate:48000,getChannelData:()=>Float32Array.from({length:48000},(_,i)=>fn(i))},'word');
  assert.equal(pcm(()=>0),'empty');
  assert.equal(pcm(i=>i===200?.9:0),'quiet');
  assert.equal(pcm(i=>.05*Math.sin(i*.04)),'quiet');
  assert.equal(pcm(i=>i<4000?.006*(1+i/3000)*Math.sin(i):0),'voice');
  const detect=voiceDetector('sentence');
  assert.equal(detect(0.002,6360),'waiting');
  detect(.04,6400);detect(.06,6440);assert.equal(detect(.05,6480),'speaking');
  assert.equal(detect(0,8050),'speaking');
  detect(.15,8140);detect(.17,8180);detect(.19,8220);assert.equal(detect(0,10220),'done');
  assert.equal(voiceDetector('word')(0,5010),'silent');
  const tick=async ms=>act(async()=>{await wait(ms);});
  let resolveAudio;
  globalThis.testMaterialAudio=()=>new Promise(resolve=>{audioCount++;resolveAudio=resolve;});
  await render('learn1','learn');await tick(30);
  assert.equal(audioCount,1);assert(!button('눌러서 말하기') && !button('제출하기'));
  assert(rootElement.textContent.includes('길'));await tick(700);assert.equal(audioCount,1);
  const spam=async()=>{const btn=button('발음 다시 듣기');assert(btn.disabled);for(let i=0;i<5;i++)btn.click();};
  await tick(2500);await spam();
  assert.equal(button('발음 다시 듣기').getAttribute('aria-busy'),'true');
  assert(!button('뜻 확인하고 계속하기'));
  await act(async()=>resolveAudio(true));await spam();await tick(690);
  assert.equal(audioCount,2);assert(rootElement.textContent.includes('길'));
  assert.equal(submitted.length,0);
  await spam();await act(async()=>resolveAudio(true));await spam();await tick(1100);
  assert.equal(submitted.length,1);assert.equal(submitted[0].listens,2);assert.equal(submitted[0].meaningSeen,true);
  assert.equal(engines,0);assert.equal(uploaded.length,0);
  await render('scene','sceneWords',{completion:'confirm',listenCount:1});
  await tick(20);await act(async()=>resolveAudio(false));
  assert(button('뜻 확인하고 계속하기'));
  await click('발음 다시 듣기');await act(async()=>resolveAudio(true));await tick(1100);
  assert.equal(submitted.at(-1).listens,1);
  globalThis.testMaterialAudio=async()=>{audioCount++;return true;};
  const beforeThree=audioCount;
  await render('learn3','learn',{listenCount:3});await tick(2200);
  assert.equal(audioCount,beforeThree+3);assert.equal(submitted.at(-1).listens,3);
  submitted.pop();
  console.log('PASS listen twice only after playback end, automatic meaning and advance, no mic, blocked audio recovery, slow speech and silent detection');
  const OriginalContext=dom.AudioContext;
  let volume=0;
  dom.AudioContext=class {
    state='running';
    async resume(){}
    async close(){this.state='closed';}
    createMediaStreamSource(){return {connect(){},disconnect(){}};}
    createAnalyser(){return {disconnect(){},getFloatTimeDomainData(buffer){buffer.fill(volume);}};}
  };
  await render('one-touch','say');
  assert(!rootElement.querySelector('input[type=checkbox]'));
  assert(!rootElement.textContent.includes('제공자 서버'));
  await click('음성 인식 설정');
  assert(rootElement.querySelector('dialog[open]'));assert.equal(engines,0);
  await click('닫기');assert(!button('녹음 끝내기'));
  await click('음성 인식 설정');await click('녹음하고 자동 채점하기');
  assert(!button('녹음 끝내기'));
  await click('눌러서 말하기');await tick(360);
  assert(button('녹음 끝내기'));assert(!rootElement.querySelector('[role=timer]'));
  volume=.15;await tick(50);volume=.08;await tick(170);volume=.002;await tick(620);
  assert(button('녹음 끝내기'));
  await tick(560);assert(rootElement.textContent.includes('Good!'));await tick(1060);
  assert.equal(submitted.at(-1).recordingCheck,'matched');
  assert.equal(submitted.at(-1).speech.tries,1);
  submitted.pop();uploaded.pop();
  await render('silent','say');heard='';await click('눌러서 말하기');await tick(620);
  await click('녹음 끝내기');assert(!button('다음 →'));assert(rootElement.textContent.includes('목소리'));
  await render('silent-nav','say',{},[],{});
  for(let n=1;n<=3;n++){
    await click('눌러서 말하기');await tick(650);assert(button('다음').disabled);await click('녹음 끝내기');
    assert.equal(button('다음').disabled,n<3);
  }
  await click('다음');
  assert.deepEqual(submitted.pop(),{speechSkipped:true,failedCaptures:3});
  dom.AudioContext=OriginalContext;heard='bus';
  await render('mixed-nav','say',{},[],{});
  empty=true;await record();empty=false;
  await record();assert(button('다음').disabled);
  await record();await click('다음');
  assert.equal(submitted.pop().recordingCheck,'different');
  uploaded.pop();heard='road';
  console.log('PASS single microphone tap, pre-speech pause, silence stop, Good! auto-advance, silence-only prompt');
  await render('say-ok','say');
  assert(!rootElement.textContent.includes('road'));
  await record();assert(rootElement.textContent.includes('Good!'));
  rejectUpload=true;await tick(1100);assert(rootElement.querySelector('[role=alert]'));
  rejectUpload=false;rejectCommit=true;await click('다음 →');
  rejectCommit=false;await click('다음 →');
  assert.equal(uploaded.length,2);assert.equal(uploaded[0],uploaded[1]);assert.equal(submitted.length,3);
  await render('say-retry','say');await record();heard='different';await record();
  assert(rootElement.textContent.includes('Try again'));await click('다음 →');
  assert.equal(new Uint8Array(await uploaded.at(-1).arrayBuffer())[0],recordNumber);
  assert.equal(submitted.at(-1).recordingCheck,'different');
  assert.equal(submitted.at(-1).speech.tries,2);assert.equal(submitted.at(-1).speech.heard,'different');
  await render('say','say');assert(!rootElement.textContent.includes('road'));
  deny=true;await click('눌러서 말하기');assert(rootElement.textContent.includes('권한'));assert(!button('다음 →'));deny=false;
  empty=true;await record();assert(!button('다음 →'));empty=false;
  heard='';await record();
  assert(rootElement.textContent.includes('Try again'));await click('다음 →');
  assert.deepEqual(submitted.at(-1).speech.captureIssues,['permission','file']);
  const Engine=dom.SpeechRecognition;
  await render('speech-disabled','say');const beforeOptOut=countEngines();
  await click('음성 인식 설정');await click('녹음만 하기');await record();await click('다음 →');
  await render('speech-still-off','say');
  await record();await click('다음 →');
  assert.equal(countEngines(),beforeOptOut);assert.equal(submitted.at(-1).speech.state,'off');
  await render('speech-opt-in','say');await click('음성 인식 설정');await click('녹음하고 자동 채점하기');
  delete dom.SpeechRecognition;
  await render('unsupported','say');await record();await click('다음 →');assert.equal(submitted.at(-1).speech.state,'error');
  dom.SpeechRecognition=class extends Engine{start(){this.onerror({error:'network'});}};
  await render('recognition-error','say');await record();assert(!rootElement.textContent.includes('Try again'));await click('다음 →');
  assert.equal(submitted.at(-1).speech.state,'error');
  await render('recognition-failed-three','say');
  for(let n=0;n<3;n++)await record();
  assert(!rootElement.textContent.includes('Good effort!'));await click('다음 →');
  assert.equal(submitted.at(-1).speech.reason,'network');
  assert.equal(submitted.at(-1).recordingCheck,'unrecognized');
  dom.SpeechRecognition=class extends Engine{
    start(){this.onresult({results:[[{transcript:'bus',confidence:.95}]]});}
    stop(){setTimeout(()=>{this.onresult?.({results:[[{transcript:'road',confidence:.98}]]});this.onend?.();},30);}
  };
  await render('late-final','say');await record();await tick(80);assert(rootElement.textContent.includes('Good!'));await click('다음 →');await tick(100);
  assert.equal(submitted.at(-1).speech.heard,'road');
  assert.equal(submitted.at(-1).speech.misses,0);
  assert.equal(submitted.at(-1).recordingCheck,'matched');
  dom.SpeechRecognition=Engine;heard='different';
  await render('retake-failure','say');await record();const lastValid=recordNumber;
  empty=true;await record();empty=false;assert(button('다음 →'));await click('다음 →');
  assert.equal(new Uint8Array(await uploaded.at(-1).arrayBuffer())[0],lastValid);
  await render('wrong-three','say');for(let n=0;n<3;n++)await record();
  assert(rootElement.textContent.includes('Good effort!'));await click('다음 →');assert.equal(submitted.at(-1).speech.misses,3);
  await render('pilot','say',{showSpeech:false});await record();assert(!rootElement.textContent.includes('Try again'));await click('다음 →');
  assert.equal(submitted.at(-1).speech.heard,'different');heard='road';
  console.log('PASS optional and unavailable recognition, network failure, three misses, hidden feedback, normalized answers and teacher grading totals');
  await render('hide','hide',{text:'We need a map.',translation:'우리는 지도가 필요해요.',hiddenWords:[3]});
  assert(button('눌러서 말하기').disabled);await click('가리기');assert(rootElement.textContent.includes('We need a _____.'));
  await click('힌트 보기');assert(rootElement.textContent.includes('We need a map.'));
  await click('힌트 가리기');assert(rootElement.textContent.includes('We need a _____'));assert(rootElement.textContent.includes('우리는 지도가 필요해요.'));
  const beforeListen=audioCount;
  await render('listen','listen');await act(async()=>{await wait(20);});
  assert.equal(audioCount,beforeListen+1);assert(!button('녹음하기'));await click('문장 다시 듣기');await click('다음');
  const beforeRepeat=audioCount;
  await render('repeat','repeat');await act(async()=>{await wait(20);});
  assert.equal(audioCount,beforeRepeat+1);assert(!button('눌러서 말하기').disabled);await click('문장 다시 듣기');
  const priorEngines=countEngines();
  let authorize;
  speechAccess={prompting:false,authorize:()=>new Promise(resolve=>{authorize=resolve;})};
  await render('late-grant','say');await click('눌러서 말하기');
  assert(button('녹음 끝내기'));assert.equal(countEngines(),priorEngines);
  await tick(550);await click('녹음 끝내기');assert(button('다음 →'));
  await act(async()=>authorize(true));assert.equal(countEngines(),priorEngines);
  await render('revoked','say');await click('눌러서 말하기');
  await act(async()=>authorize('guardian'));await tick(550);await click('녹음 끝내기');
  assert(button('다음 →'));assert.equal(countEngines(),priorEngines);
  speechAccess=null;
  console.log('PASS immediate local recording during authorization, no recognition on revocation or delayed grant after stop');
  // Simulate a prompt with no browser response and then an out-of-order grant.
  const getMic=dom.navigator.mediaDevices.getUserMedia;
  const setTimer=dom.setTimeout;
  const delayed=await getMic();
  let answerPrompt, expire;
  const attemptsBefore=recordNumber;
  const enginesBefore=countEngines();
  session=createMicrophoneSession();
  try {
    dom.navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>{answerPrompt=resolve;});
    dom.setTimeout=(callback,ms,...args)=>{
      if(ms===15000)expire=callback;
      return setTimer.call(dom,callback,ms,...args);
    };
    await render('no-mic-response','say');
    await click('눌러서 말하기');
    assert(button('마이크 준비 중…').disabled);
    await act(async()=>expire());
    assert(rootElement.textContent.includes('마이크 응답이 없어요'));
    assert.equal(button('눌러서 말하기').disabled,false);
    assert(!button('다음 →'));
    assert.equal(recordNumber,attemptsBefore);
    assert.equal(countEngines(),enginesBefore);
    dom.navigator.mediaDevices.getUserMedia=getMic;
    await click('눌러서 말하기');
    const activeTrack=lastTrack;
    await act(async()=>answerPrompt(delayed));
    assert.equal(delayed.getAudioTracks()[0].readyState,'ended');
    assert.equal(activeTrack.readyState,'live');
    assert(button('녹음 끝내기'));
    assert(!rootElement.textContent.includes('마이크 응답이 없어요'));
    await tick(540);await click('녹음 끝내기');
    assert.equal(recordNumber,attemptsBefore+1);
    assert(button('다음 →'));
    session.close();
    // Re-recording must keep the old take if the fresh prompt times out.
    dom.navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>{answerPrompt=resolve;});
    await click('다시 말하기');
    await act(async()=>expire());
    assert(rootElement.textContent.includes('마이크 응답이 없어요'));
    assert(button('다음 →'));
    const abandoned=await getMic();
    await act(async()=>answerPrompt(abandoned));
    assert.equal(abandoned.getAudioTracks()[0].readyState,'ended');
    assert.equal(recordNumber,attemptsBefore+1);
    await click('다음 →');
    assert(!submitted.at(-1).speech.captureIssues?.includes('permission'));
  } finally {
    dom.setTimeout=setTimer;
    dom.navigator.mediaDevices.getUserMedia=getMic;
    session.close();session=undefined;
  }
  console.log('PASS unanswered microphone prompt, retry, late grant isolation and preserved previous take');
  const baseRequests=requests;
  session=createMicrophoneSession();
  const sequence=['apple','bear','cat','cat','apple','bear','bear','cat','apple','cat','cat','cat','I like cats.','I like dogs.'];
  for(const [i,text] of sequence.entries()){
    const method=i<12?'say':i===12?'repeat':'hide';
    await render('sequence-'+i,method,{text,autoSpeech:false,hiddenWords:[2]});
    if(method==='hide')await click('가리기');
    if(i===0){
      await click('눌러서 말하기');await tick(160);await click('녹음 끝내기');await tick(440);
    }else await record();
    assert.equal(lastTrack.enabled,false);
    assert.equal(lastTrack.readyState,'live');
    assert(button('다음 →'),text);
    await click('다음 →');
  }
  assert.equal(requests,baseRequests+1);
  await render('disconnect','say');await click('눌러서 말하기');
  lastTrack.stop();await act(async()=>lastTrack.dispatchEvent(new dom.Event('ended')));
  assert(rootElement.textContent.includes('중단'));assert(!button('다음 →'));
  await record();assert.equal(requests,baseRequests+2);
  session.close();assert.equal(lastTrack.readyState,'ended');session=undefined;
  await render('leave-while-recording','say');await click('눌러서 말하기');
  await act(async()=>dom.dispatchEvent(new dom.Event('pagehide')));
  assert.equal(lastTrack.readyState,'ended');assert(!button('다음 →'));
  console.log('PASS shared mic across 14 word and sentence recordings, short stop, disabled between takes, disconnect/reacquire and release');
  const lines=[{s:0,e:1,en:'Go!',speaker:'Dad'},{s:1,e:2,en:'Yes!',speaker:'Caillou'}];
  const beforeDub=countEngines();
  await render('dub','dub',{role:'Caillou',videoUrl:'test',end:2},lines);
  let starts=0;
  video.controlRef.current={playFrom:at=>{assert.equal(at,0);starts++;},pause(){}};
  await act(async()=>video.onReady());await click('녹음하기');assert.equal(starts,1);await wait(540);
  for(const at of [0,.5,1,1.5,2]){
    await act(async()=>video.onTime(at,true,false));
    if(at===.5) assert(rootElement.textContent.includes('✓ Dad'));
    if(at===1.5) assert(rootElement.textContent.includes('✓ Caillou'));
  }
  assert(!button('녹음 끝내기'));await click('다음');
  assert.equal(countEngines(),beforeDub);
  await render('watch','watch',{videoUrl:'test',end:2},lines);
  assert(!button('녹음하기'));await checkGuide('다음','장면을 끝까지');
  await act(async()=>video.onTime(2,false,true));await checkGuide('다음','장면을 끝까지');
  for (const at of [0,.5,1,1.5,2]) await act(async()=>video.onTime(at,true,false));
  await click('다음');
  await render('shadow','shadow',{videoUrl:'test',end:2},lines);
  video.controlRef.current={playFrom(at){assert.equal(at,0);},pause(){}};
  await act(async()=>video.onReady());await click('녹음하기');await wait(540);
  assert(rootElement.querySelector('[inert]'));
  for (const at of [0,.5,1,1.5]) await act(async()=>video.onTime(at,true,false));
  assert(button('녹음 끝내기'));await act(async()=>video.onTime(2,true,false));
  assert(!rootElement.querySelector('[inert]'));await click('다음');
  await render('echo','echo',{text:'Go!',videoUrl:'test',end:1},[lines[0]]);
  assert(rootElement.textContent.includes('Go!'));await click('대사 가리기');assert(!rootElement.textContent.includes('Go!'));await click('대사 보기');
  assert(button('눌러서 말하기').disabled);await act(async()=>video.onTime(1,true,false));assert(!button('눌러서 말하기').disabled);
  console.log('PASS actual React cards with synthetic media: listen/record orders, replay, correct/incorrect/unrecognized, permission/empty files, same-file retries, manual hints, listen/repeat autoplay, watch coverage, continuous shadow/dub and per-line echo');
  const {default:QuestionCard}=await server.ssrLoadModule('/src/components/homework/QuestionCard.tsx');
  const i18n=createInstance();
  await i18n.init({lng:'ko',resources:{ko:{translation:{}}}});
  let answer;
  const question = {id:'sentence-writing',qtype:'text',style:'content',gen:'homework-material-v1',
    skill:'writing.sentence',prompt:'오늘 아침에 한 일에 관해 써 봐요.'};
  await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},
    React.createElement(QuestionCard,{q:question,disabled:false,onAnswer:value=>{answer=value;}}))));
  const input=rootElement.querySelector('textarea');
  assert.equal(input.maxLength,300);
  assert(rootElement.textContent.includes(question.prompt));
  const value="After breakfast, we packed our bags and walked to the bus stop. ".repeat(4).trim();
  await act(async()=>{
    Object.getOwnPropertyDescriptor(dom.HTMLTextAreaElement.prototype,'value').set.call(input,value);
    input.dispatchEvent(new dom.Event('input',{bubbles:true}));
  });
  await act(async()=>input.form.dispatchEvent(new dom.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(answer,value);
  console.log('PASS material sentence keyboard submits full 255-character answer with punctuation; translation remains visible');
  const {default:Runner}=await server.ssrLoadModule('/src/components/homework/HomeworkRunner.tsx');
  const items=['listen','listen','repeat'].map((method,index)=>({
    id:'group-item-'+index,kind:'worksheet',title:method==='listen'?'문장 보고 듣기':'듣고 따라 말하기',
    config:{block:{schemaVersion:1,type:method==='listen'?'study':'speak',method:'material:'+method,groupKey:method,
      completion:method==='listen'?'confirm':'recording',text:'Take a seat.',translation:'앉으세요.',hiddenWords:[]}},
    content:{questions:[]},
  }));
  const done=[];
  await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(Runner,{
    title:'수업',items,initialAnswers:new Map(),finishedItems:new Set(),shadowLinesDone:new Map(),alreadyFinished:false,
    api:{progress:async id=>{done.push(id);}},saveState:'saved',preview:true,
  }))));
  const firstGroup=[...rootElement.querySelectorAll('button')].find(b=>b.textContent.includes('문장 보고 듣기'));
  await act(async()=>firstGroup.click());await act(async()=>{await wait(20);});
  await click('다음');await act(async()=>{await wait(20);});
  assert(!rootElement.textContent.includes('다음 활동'));
  await click('다음');
  assert.deepEqual(done,[items[0].id,items[1].id]);
  await tick(1100);
  assert(!button('시작하기 →'));assert(button('눌러서 말하기'));
  console.log('PASS clicking a group starts its first card; the next group starts without a confirmation click');
  const {reviewedVocabulary,practiceItems}=await server.ssrLoadModule('/src/components/homework/WordReview.tsx');
  const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  const cards=[{id:'a',word:'road',meaning:'길',imageUrl:null},{id:'b',word:'bus',meaning:'버스',imageUrl:null}];
  const collection=buildMaterialPlan({id:'set',name:'Trip',kind:'word',cards},
    {activities:['choice','say','spell'],quantities:{choice:1,say:2,spell:1}},[]).items.map((it,i)=>({...it,id:String(i)}));
  // The live student projection masks spelling headwords, and returns only the letter after grading.
  const [quiz,say,uncertain,spell]=collection;
  Object.assign(spell.content.questions[0],{card:undefined,word:''});
  const game={id:'game',kind:'game',config:{reviewPlay:{game:'balloon',rounds:cards.map(card=>({word:card.word,card}))}},content:{questions:[]}};
  const meta=new Map([[say.id,{recordingCheck:'different'}],[uncertain.id,{recordingCheck:'unrecognized'}],['game',{missedRounds:[0]}]]);
  const misses=new Map([['0:0',{correct:false,answer:'길'}],['3:0',{correct:false,answer:'r'}]]);
  const vocabulary=reviewedVocabulary([...collection,game],misses,meta);
  assert.equal(vocabulary.filter(entry=>entry.sources.length).length,1);
  assert.deepEqual(vocabulary.find(w=>w.word==='road').sources,['choice','say','spell','balloon']);
  assert.deepEqual(vocabulary.find(w=>w.word==='bus').sources,[]);
  const retry=practiceItems([quiz],misses)[0].content.questions[0];
  assert.notDeepEqual(retry.choices,quiz.content.questions[0].choices);
  assert.equal(retry.choices[retry.correct],'길');
  console.log('PASS masked spelling, speaking, game and choice misses merge once; uncertain excluded; retry shuffled');
  let finishes=0, saves=0;
  // Preserve the old, immediate retry path for assignments published before autoReview.
  delete quiz.config.block.autoReview;
  async function runQuiz(correct) {
    const props={key:'quiz-'+correct,title:'Trip',startImmediately:true,items:[quiz],initialAnswers:new Map(),finishedItems:new Set(),
      shadowLinesDone:new Map(),alreadyFinished:false,saveState:'saved',preview:true,
      api:{submit:async()=>({correct,answer:'길'}),progress:async()=>{saves++;},finish:async()=>{finishes++;return {score:Number(correct),total:1};}}};
    await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(Runner,props))));
    const i=quiz.content.questions[0].choices.indexOf(correct?'길':'버스');
    await act(async()=>rootElement.querySelector('[data-choice="'+i+'"]').click());
    await tick(correct?1040:1920);
  }
  await runQuiz(false);
  assert.equal(saves,1);assert.equal(finishes,0);assert.match(rootElement.textContent,/틀린 단어 복습/);
  const retryOptions=[...rootElement.querySelectorAll('[data-choice]')];
  assert.equal(retryOptions.length,2);
  assert.ok(retryOptions[0].textContent.includes(quiz.content.questions[0].choices[1]));
  await act(async()=>retryOptions.find(b=>b.textContent.includes('버스')).click());
  await tick(1950);
  assert.match(rootElement.textContent,/Great job!/);assert.doesNotMatch(rootElement.textContent,/복습 완료|정답 [0-9]+개|[0-9]+점/);
  assert.doesNotMatch(rootElement.textContent,/복습 완료|정답 [0-9]+개|[0-9]+점/);assert.equal(finishes,0);
  await click('제출하기');assert.equal(finishes,1);
  await runQuiz(true);
  assert.equal(saves,2);assert.doesNotMatch(rootElement.textContent,/복습 완료|정답 [0-9]+개|[0-9]+점/);assert.doesNotMatch(rootElement.textContent,/복습 완료|정답 [0-9]+개|[0-9]+점/);
  await click('다시하기');await click('돌아가기');assert.equal(finishes,1);
  assert.doesNotMatch(rootElement.textContent,/복습 완료|정답 [0-9]+개|[0-9]+점/);await click('제출하기');assert.equal(finishes,2);
  console.log('PASS one review even if wrong again, skip when correct, practice keeps original score, finish only on submit');
  // Reload between two wrong answers. Do not duplicate the first-attempt score,
  // and submit the original choice index even though the display order changed.
  const many=buildMaterialPlan({id:'many',name:'Trip',kind:'word',cards:[...cards,{id:'c',word:'map',meaning:'지도'}]},
    {activities:['choice'],quantities:{choice:3}}).items[0];
  many.id='many';delete many.config.block.autoReview;
  const graded=new Map(many.content.questions.map((q,i)=>['many:'+i,{correct:i===2,answer:q.choices[q.correct]}]));
  const submissions=[];
  const renderReview=async key=>{
    const props={key,title:'Trip',items:[many,say],initialAnswers:graded,finishedItems:new Set(['many']),
      shadowLinesDone:new Map(),alreadyFinished:false,saveState:'saved',startImmediately:true,
      api:{cacheScope:'resume-choice',submit:async(id,qi,response)=>{
        assert.equal(id,'many');
        const q=many.content.questions[qi];
        submissions.push([qi,q.choices[Number(response)]]);
        return {correct:Number(response)===q.correct,answer:q.choices[q.correct]};
      }}};
    await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(Runner,props))));
  };
  await renderReview('start-review');
  assert.ok(rootElement.textContent.includes('1 / 2'));
  const pick=async text=>act(async()=>[...rootElement.querySelectorAll('[data-choice]')].find(b=>b.textContent.includes(text)).click());
  await pick('길');await tick(1100);
  await renderReview('resume-review');
  assert.ok(rootElement.textContent.includes('2 / 2'));
  await pick('길');await tick(1950);
  assert.deepEqual(submissions,[[0,'길'],[1,'길']]);
  assert(button('눌러서 말하기'));
  assert.equal([...graded.values()].filter(r=>r.correct).length,1);
  console.log('PASS two wrong choices, mapped indices, same-device resume, automatic transition to speaking');
  let syncCalls=0;
  const offline={key:'offline',title:'Trip',items:[quiz],initialAnswers:new Map([['0:0',{correct:null,answer:null}]]),
    finishedItems:new Set(['0']),shadowLinesDone:new Map(),alreadyFinished:false,saveState:'offline',
    api:{syncAnswers:async()=>{if(!syncCalls++) throw Error('offline');return new Map([['0:0',{correct:false,answer:'길'}]]);}}};
  await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(Runner,offline))));
  await click('저장 다시 시도');
  assert.match(rootElement.textContent,/틀린 단어 복습/);assert.equal(syncCalls,2);
  console.log('PASS missing offline grade recovered before review and final submission');

  const watchItem={id:'film',title:'영상 연습',kind:'shadowing',content:{questions:[],videoId:'abcdefghijk'},
    config:{kids:true,watch:true,youtubePlaylist:true,watchDailyMax:1,targetViews:4}};
  let submits=0,keys=[],seen=0;
  const watchProps={key:'watch',title:'영상',items:[items[0],watchItem],initialAnswers:new Map(),startImmediately:true,
    finishedItems:new Set([items[0].id]),shadowLinesDone:new Map(),alreadyFinished:false,saveState:'saved',
    watchDay:{day:'2026-12-14',regularDone:true,capped:[]},onHome:()=>{},
    api:{watch:{
      state:async()=>[{item_id:'film',today:'2026-12-14',target:4,days:seen?['2026-12-13','2026-12-14']:['2026-12-13']}],
      report:async(_,key)=>{keys.push(key);if(keys.length===1)throw Error('offline');seen=1;return {completed:true,views:2,target:4,stamped:true};}
    },progress:async()=>assert.fail('day cap is not item completion'),finish:async()=>{submits++;return {score:0,total:0,reward:{views:2,goal:4,stamps:1,final:false,regular:false}};}}};
  await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(Runner,watchProps))));
  assert.match(rootElement.textContent,/영상 연습/);
  await act(async()=>{globalThis.watchEnd();globalThis.watchEnd();});
  assert.equal(keys.length,1);
  await act(async()=>rootElement.querySelector('[role="alert"] button').click());
  assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);
  assert.match(rootElement.textContent,/오늘 숙제를 다 했어요/);assert.equal(submits,0);
  await click('다시하기');
  const replay=[...rootElement.querySelectorAll('button')].find(b=>b.textContent.includes('영상 연습'));
  assert(replay);await act(async()=>replay.click());
  await act(async()=>globalThis.watchEnd());await tick(1050);
  assert.equal(keys.length,2);assert.equal(submits,0);assert(button('제출하기'));
  await click('제출하기');
  assert.equal(submits,1);assert.match(rootElement.textContent,/오늘 숙제 끝!/);
  assert.match(rootElement.textContent,/영상 시청 2 \/ 4회/);
  assert.match(rootElement.textContent,/오늘 받은 스탬프 \+1/);
  assert(rootElement.querySelector('.hw-stamp-drop'));
  console.log('PASS next day skip regular, ENDED dedupe, same-key retry, capped practice, explicit submission and animated stamp');
} finally {
  await act(async()=>root.unmount());
  await server.close();await dom.happyDOM.close();
}
