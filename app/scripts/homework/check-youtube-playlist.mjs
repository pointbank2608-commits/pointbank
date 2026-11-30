import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import React, { act } from 'react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { Window } from '../../node_modules/homework-test-tools/node_modules/happy-dom/lib/index.js';
const dom = new Window();
for (const [name,value] of Object.entries({window:dom, document:dom.document, navigator:dom.navigator, localStorage:dom.localStorage, IS_REACT_ACT_ENVIRONMENT:true})) Object.defineProperty(globalThis,name,{value,configurable:true});
const {createRoot}=await import('react-dom/client');
const players=new Map();
globalThis.testPlaylistWatch=(id,ended)=>{
  let player=players.get(id);
  if(!player){player={plays:0,play(){this.plays++;},pause(){},replay(){},snapshot:()=>({watchedSec:30,durationSec:30})};player.play=player.play.bind(player);players.set(id,player);}
  player.ended=ended;
  return {...player,elementId:'test-'+id,ready:true,playing:false,failed:false,progress:0};
};
const server=await createServer({root:fileURLToPath(new URL('../../',import.meta.url)),configFile:false,appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null,ws:false},esbuild:{jsx:'automatic'},oxc:{jsx:{runtime:'automatic'}},plugins:[{name:'synthetic-video',enforce:'pre',load(id){
  const p=id.replaceAll('\\','/');
  if(p.endsWith('/src/lib/useYoutubeWatch.ts'))return 'export const useYoutubeWatch=(...args)=>globalThis.testPlaylistWatch(...args);';
  if(p.endsWith('/src/lib/supabase.ts'))return 'export const supabase={};';
  if(p.endsWith('/src/lib/gameSfx.ts'))return 'export const playSfx=()=>{};';
  if(p.endsWith('/src/lib/speech.ts'))return 'export const speak=()=>{};';
  if(p.endsWith('/src/lib/studentPortal.ts'))return `export const savedToken=()=> 'synthetic-session'; export const studentStamps=async()=>[{day:new Date().toLocaleDateString('sv-SE'),title:'Videos'}];`;
}}]});
const node=dom.document.createElement('div');dom.document.body.append(node);const root=createRoot(node);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
  const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  const {validateItems}=await server.ssrLoadModule('/src/lib/homework/blocks.ts');
  const {default:Runner}=await server.ssrLoadModule('/src/components/homework/HomeworkRunner.tsx');
  const i18n=createInstance();await i18n.init({lng:'ko',fallbackLng:'ko',resources:{ko:{translation:{}}}});
  const source={id:'youtube:synthetic',kind:'scene',name:'Videos',cards:[],youtubeVideos:['https://www.youtube.com/watch?v=dQw4w9WgXcQ','https://www.youtube.com/watch?v=DhKIqYVB_Ws']};
  const plan=buildMaterialPlan(source,{activities:['watch']},[]);
  assert.deepEqual(plan.issues,[]);assert.deepEqual(validateItems(plan.items),[]);
  const items=plan.items.map((item,i)=>({...item,id:'video-'+i}));
  assert.deepEqual(items.map(item=>item.content.videoId),['dQw4w9WgXcQ','DhKIqYVB_Ws']);
  assert.deepEqual(items.map(item=>item.config.watchAutoplay),[false,true]);
  const completed=[];let finished=0,reportFails=false,commitFails=false;
  const api={submit:async()=>({correct:true}),progress:async id=>{if(commitFails)throw Error('offline');completed.push(id);},finish:async()=>{finished++;return {score:0,total:0};},watch:{state:async()=>items.map(item=>({item_id:item.id,days:[],target:1})),report:async()=>{if(reportFails)throw Error('offline');return {completed:true,views:1,target:1};}}};
  await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(Runner,{items,title:'Videos',api,initialAnswers:new Map(),finishedItems:new Set(),shadowLinesDone:new Map(),alreadyFinished:false,saveState:'saved',startImmediately:true}))));
  const first=players.get(items[0].content.videoId);assert(first);assert.equal(first.plays,0);
  const start=[...node.querySelectorAll('button')].find(button=>button.textContent.includes('studentHw.kidsWatch'));
  assert(start);await act(async()=>start.click());assert.equal(first.plays,1);
  reportFails=true;
  await act(async()=>{first.ended();await wait(50);});
  assert.equal(completed.length,0);assert.equal(finished,0);
  reportFails=false;
  commitFails=true;
  await act(async()=>{first.ended();await wait(1000);});
  assert.deepEqual(completed,[]);assert(node.querySelector('[role=alert]'));
  commitFails=false;
  const retry=[...node.querySelectorAll('button')].find(button=>button.textContent==='다시 저장');assert(retry);
  await act(async()=>{retry.click();await wait(50);});
  assert.deepEqual(completed,['video-0']);assert.equal(finished,0);
  const second=players.get(items[1].content.videoId);assert(second);assert.equal(second.plays,1);
  await act(async()=>{second.ended();await wait(1000);});
  assert.deepEqual(completed,['video-0','video-1']);assert.equal(finished,1);
  assert(node.textContent.includes('숙제를 완료했어요'));
  await act(async()=>{await wait(50);});
  assert(node.textContent.includes('studentHw.stampCalendarTitle'));
  const homeLink = node.querySelector('a[href="/s"]');
  assert(homeLink?.textContent.includes('학생 홈으로'));
  assert(node.textContent.indexOf('학생 홈으로') < node.textContent.indexOf('studentHw.stampCalendarTitle'));
  assert(node.querySelector('.hw-stamp-drop'));
  const repeated=buildMaterialPlan(source,{activities:['watch'],watchTarget:2,watchDailyMax:1},[]).items.map((item,i)=>({...item,id:'repeat-'+i}));
  assert.deepEqual(repeated.map(i=>[i.config.targetViews,i.config.watchDailyMax]),[[2,1],[2,1]]);
  let today='2030-05-01';
  const records=repeated.map(item=>({item_id:item.id,days:[],target:2}));
  const scheduledApi={...api,watch:{
    state:async()=>records.map(row=>({...row,days:[...row.days],today})),
    report:async(id)=>{const row=records.find(r=>r.item_id===id);row.days.push(today);return {completed:true,views:row.days.length,target:2};},
  }};
  async function reopen(key) {
    await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(Runner,{key,items:repeated,title:'Days',api:scheduledApi,initialAnswers:new Map(),finishedItems:new Set(),shadowLinesDone:new Map(),alreadyFinished:false,saveState:'saved',startImmediately:true}))));
  }
  await reopen('day-one');
  await act(async()=>{first.ended();await wait(25);});
  assert(node.textContent.includes('Videos · 2/2'));
  await act(async()=>{second.ended();await wait(25);});
  assert(node.textContent.includes('내일 이어서'));
  assert(!node.querySelector('.hw-stamp-drop'));
  await reopen('same-day-new-device');
  assert(node.textContent.includes('내일 이어서'));
  assert(![...node.querySelectorAll('button')].some(button=>button.textContent.includes('studentHw.kidsWatch')));
  today='2030-05-02';
  await reopen('day-two');
  await act(async()=>{first.ended();await wait(1000);});
  await act(async()=>{second.ended();await wait(1000);});
  assert(node.querySelector('.hw-stamp-drop'));
  assert.deepEqual(completed,['video-0','video-1','repeat-0','repeat-1']);
  assert.equal(finished,2);
  console.log('PASS ordered full-video items, server validation, manual first start, automatic next start, network failure blocks completion, all-video finish and animated stamp calendar. Synthetic player/API.');
}finally{await act(async()=>root.unmount());await server.close();await dom.happyDOM.close();}
