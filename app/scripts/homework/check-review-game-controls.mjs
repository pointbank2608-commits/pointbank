import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
import React,{act} from 'react';
import {createInstance} from 'i18next';
import {I18nextProvider} from 'react-i18next';
import {app} from './block-fixture.mjs';
import {wordCards} from './material-fixture.mjs';

// DOM component test. No browser, network, microphone or production data.
const lib=resolve(process.env.HOMEWORK_AUDIO_TOOLS || resolve(app,'node_modules/homework-test-tools'));
const {Window}=await import(pathToFileURL(resolve(lib,'node_modules/happy-dom/lib/index.js')));
const window=new Window();
globalThis.Audio=window.Audio;
window.document.fonts??=Object.assign(new window.EventTarget(),{ready:Promise.resolve()});
globalThis.getComputedStyle=window.getComputedStyle.bind(window);
for (const key of ['ResizeObserver','requestAnimationFrame','cancelAnimationFrame','HTMLElement','CSS','MutationObserver']) globalThis[key]=window[key];
for (const [key,value] of Object.entries({window,document:window.document,navigator:window.navigator,localStorage:window.localStorage,IS_REACT_ACT_ENVIRONMENT:true}))
  Object.defineProperty(globalThis,key,{value,configurable:true});
const {createRoot}=await import('react-dom/client');
const server=await createServer({root:app,configFile:false,logLevel:'error',appType:'custom',
  server:{middlewareMode:true,ws:false,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},esbuild:{jsx:'automatic'},oxc:{jsx:{runtime:'automatic'}},
  plugins:[{name:'test-client',enforce:'pre',load(id){
    if(id.replaceAll('\\','/').endsWith('/src/lib/remote.ts'))return 'export const remote={}';
    if(id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts'))return 'export const supabase={}';
  }}]});
const host=document.createElement('div');document.body.appendChild(host);
const root=createRoot(host);
const i18n=createInstance();await i18n.init({lng:'ko',resources:{ko:{translation:{}}}});
const render=async(component,props)=>act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(component,props))));
const click=async el=>{assert.ok(el && !el.disabled,'expected enabled control');await act(async()=>el.click());};
const wait=async ms=>act(async()=>{await new Promise(done=>setTimeout(done,ms));});
try{
  const {buildReviewGames}=await server.ssrLoadModule('/src/lib/homework/materialReviewGames.ts');
  const {gradeLocal,answerTextLocal}=await server.ssrLoadModule('/src/lib/homework/grade.ts');
  const {items}=buildReviewGames([{id:'test',kind:'word',name:'Trip',cards:wordCards}],['memory','flip','guess','shoot'],false);
  const match=(await server.ssrLoadModule('/src/components/homework/MatchupGame.tsx')).default;
  let done=0,attempts=0;
  const qs=items[0].config.reviewPlay.rounds;
  await render(match,{item:{...items[0],content:{questions:qs}},faceDown:true,answered:new Map(),onDone:()=>done++,onSubmit:async(i,r)=>{
    attempts++;return {correct:gradeLocal(qs[i],r),answer:answerTextLocal(qs[i])};
  }});
  const pick=(type,i)=>host.querySelector(`[aria-label="${type} 카드 ${i+1}"]`);
  const first=qs[0];
  await click(pick('단어',0));assert.ok(host.textContent.includes(first.prompt));
  const wrong=(first.correct+1)%first.choices.length;
  await click(pick('뜻',wrong));assert.ok(host.textContent.includes(first.choices[wrong]));
  await wait(730);assert.ok(!host.textContent.includes(first.prompt));
  for (const round of [qs.slice(0,5),qs.slice(5)]){
    for(const [i,q] of round.entries()){
      await click(pick('단어',i));await click(pick('뜻',q.correct));
    }
    await wait(750);
  }
  assert.equal(done,1);assert.equal(attempts,11);
  const flip=(await server.ssrLoadModule('/src/components/homework/FlipDeck.tsx')).default;
  done=0;
  await render(flip,{text:items[1].config.block.text,busy:false,onDone:()=>done++});
  for(const card of wordCards){
    await click(host.querySelector('button[aria-label]'));assert.ok(host.textContent.includes(card.meaning));
    await click([...host.querySelectorAll('button')].at(-1));
  }
  assert.equal(done,1);
  const question=(await server.ssrLoadModule('/src/components/homework/QuestionCard.tsx')).default;
  const scramble=items[2].config.reviewPlay.rounds[0];let answer;
  await render(question,{q:scramble,disabled:false,onAnswer:r=>{answer=r;}});
  for(const letter of scramble.correct)await click([...host.querySelectorAll('button[data-tile]')].find(el=>el.textContent===letter));
  await click(host.querySelector('button[data-order-submit]'));assert.ok(gradeLocal(scramble,answer));
  const Board=(await server.ssrLoadModule('/src/components/homework/HomeworkReviewBoard.tsx')).default;
  const target=items[3].config.reviewPlay.rounds[0];
  const results=[];
  const onDone=async(...args)=>{results.push(args);};
  await render(Board,{key:'shoot',item:{...items[3],config:{...items[3].config,reviewPlay:{game:'shoot',rounds:[target]}}},onDone});
  await click(host.querySelectorAll('.hw-range-lane button')[target.correct]);
  assert.equal(host.querySelector('footer button'),null);
  assert.equal(host.querySelector('.hw-game-answer strong').textContent,target.word);
  await wait(1040);
  assert.deepEqual(results,[[1,[]]]);

  const balloon=buildReviewGames([{id:'test',kind:'word',name:'Trip',cards:wordCards.slice(0,2)}],['balloon'],false).items[0];
  const [one,two]=balloon.config.reviewPlay.rounds;
  const utterances=[];
  class Utterance extends window.EventTarget {constructor(text){super();this.text=text;}}
  globalThis.SpeechSynthesisUtterance=Utterance;
  globalThis.speechSynthesis=window.speechSynthesis={speak:u=>utterances.push(u),cancel(){},getVoices:()=>[],resume(){}};
  await render(Board,{key:'balloon',item:balloon,onDone});
  const choose=word=>click([...host.querySelectorAll('.ad-balloon')].find(el=>el.dataset.word===word));
  await choose(two.word);
  assert.equal(host.querySelector('.hw-game-answer').dataset.correct,'false');
  assert.ok(host.querySelector('.hw-game-answer').textContent.includes(one.card.meaning));
  assert.equal(host.querySelector('.ad-review'),null);
  await wait(1870);
  assert.equal(utterances[0].text,one.word);
  assert.ok(host.querySelector('.hw-game-answer'),'pending speech must hold the board');
  await act(async()=>utterances[0].dispatchEvent(new window.Event('end')));
  assert.equal(host.querySelector('.hw-game-answer'),null);
  await choose(two.word);
  assert.equal(host.querySelector('.hw-game-answer').dataset.correct,'true');
  assert.equal(utterances[1].text,two.word);
  await act(async()=>utterances[1].dispatchEvent(new window.Event('end')));
  assert.equal(results.length,1);
  await wait(1040);
  assert.deepEqual(results[1],[1,[{word:one.word,meaning:one.card.meaning}]]);
  assert.equal(results.length,2);
  console.log('PASS Balloon Pop: feedback, speech then automatic advance, one wrong word, one final save');
  delete window.speechSynthesis;
  delete globalThis.speechSynthesis;
  delete globalThis.SpeechSynthesisUtterance;
  const classroom=(await server.ssrLoadModule('/src/components/adventure/AdventureGame.tsx')).default;
  const {adventureBoard}=await server.ssrLoadModule('/src/lib/homework/reviewBoards.ts');
  const board=adventureBoard('balloonpop',[one,two]);
  await render(classroom,{autoStart:true,type:'balloonpop',config:board.config,preparedRounds:board.rounds});
  await choose(one.word);
  await wait(1460);
  assert.ok(host.querySelector('.ad-review button.ad-primary'),'ordinary games retain the manual next button');
  assert.equal(host.querySelector('.hw-game-answer'),null);
  const [memory,mole]=buildReviewGames([{id:'test',kind:'word',name:'Trip',cards:wordCards.slice(0,4)}],['memory','whack'],false).items;
  const [a,b]=memory.config.reviewPlay.rounds;
  await render(Board,{key:'memory',item:{...memory,config:{...memory.config,reviewPlay:{game:'memory',rounds:[a,b]}}},onDone});
  const tap=(side,id)=>click(host.querySelector('[data-'+side+'="'+id+'"]'));
  await tap('left',a.id);await tap('right',b.id);
  await wait(1880);
  await tap('left',b.id);await tap('right',b.id);
  await wait(1040);
  assert.deepEqual(results[2],[1,[{word:a.word,meaning:a.card.meaning}]]);
  const moleQ=mole.config.reviewPlay.rounds[0];
  await render(Board,{key:'mole',item:{...mole,id:'mole',config:{...mole.config,reviewPlay:{game:'whack',rounds:[moleQ]}}},onDone});
  await click(host.querySelector('[data-choice="'+((moleQ.correct+1)%moleQ.choices.length)+'"]'));
  await wait(1880);
  assert.deepEqual(results[3],[0,[{word:moleQ.word,meaning:moleQ.card.meaning}]]);
  console.log('PASS classroom Balloon Pop keeps manual next, homework matching and nested whack report mistakes');
  console.log('PASS actual game controls: face-down pairs and mismatch reset, 10 matches in 2 rounds, flip all 10, assemble letters, hit a word target');
  const meaning={id:'meaning-test',qtype:'choice',style:'meaning',prompt:'cover',choices:['가리거나 덮어서 보이지 않게 하다','읽다','쓰다','접다'],correct:0};
  const questionProps={homework:true,disabled:false,onAnswer:r=>{answer=r;}};
  await render(question,{...questionProps,q:meaning,studio:true});
  assert.equal(host.querySelectorAll('.hw-meaning-options [data-choice]').length,4);
  await click(host.querySelector('[data-choice="0"]'));
  assert.ok(gradeLocal(meaning,answer));
  await render(question,{...questionProps,q:meaning,studio:true,result:{correct:true,answer:meaning.choices[0]}});
  assert.ok(host.querySelector('[data-choice="0"][aria-pressed="true"]'));
  assert.equal(host.querySelector('.hw-meaning-options'),null,'answered options retain feedback colors');

  const order={id:'order-test',qtype:'order',style:'sentence',prompt:'어디에서 왔니?',tokens:['from?','are','Where','you'],correct:['Where','are','you','from?'],joiner:' '};
  await render(question,{...questionProps,q:order});
  await click(host.querySelector('[data-tile="0"]'));
  await click(host.querySelector('[data-order-reset]'));
  assert.equal(host.querySelectorAll('[data-tile]').length,4);
  for(const word of order.correct)await click([...host.querySelectorAll('[data-tile]')].find(el=>el.textContent===word));
  await click(host.querySelector('[data-order-submit]'));
  assert.ok(gradeLocal(order,answer));

  const whack={id:'whack-test',qtype:'choice',style:'whack',prompt:'',choices:['grow up','wake up','sit down','stand up'],correct:2};
  await render(question,{...questionProps,q:whack});
  assert.equal(host.querySelectorAll('[data-homework-question="whack"] .hw-mole-hole [data-choice]').length,4);
  await click(host.querySelector('[data-choice="2"]'));
  assert.ok(gradeLocal(whack,answer));
  await render(question,{...questionProps,q:whack,homework:false});
  assert.equal(host.querySelector('[data-homework-question]'),null);
  console.log('PASS homework meaning selection/feedback, sentence reorder/reset/grade, four mole targets and independent non-homework rendering');
}finally{await act(async()=>root.unmount());await server.close();await window.happyDOM.abort();}
