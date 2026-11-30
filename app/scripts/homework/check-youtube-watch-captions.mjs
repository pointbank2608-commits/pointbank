// Exercise the student player and its controls without sending viewing records to a server.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React, { act } from 'react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { Window } from '../../node_modules/homework-test-tools/node_modules/happy-dom/lib/index.js';

const dom = new Window();
for (const [name,value] of Object.entries({window:dom,document:dom.document,navigator:dom.navigator,IS_REACT_ACT_ENVIRONMENT:true})) {
  Object.defineProperty(globalThis,name,{value,configurable:true});
}
const {createRoot} = await import('react-dom/client');
let player;
const instances = [];
let offered = ['de','en-US','ko'];
class Player {
  track = {languageCode:'de'};
  tracks = offered.map(languageCode => ({languageCode}));
  loaded = true;
  constructor(id, {events,playerVars}) {
    this.events = events;
    player = this;
    instances.push(playerVars);
    queueMicrotask(() => events.onReady({target:this}));
  }
  getOption(module, option) { return option === 'track' ? this.track : this.tracks; }
  getOptions() { return this.loaded ? ['captions'] : []; }
  loadModule() { this.loaded = true; }
  unloadModule() { this.loaded = false; this.track = {}; }
  setOption(module, option, value) { this.track = value; }
  getPlayerState() { return 1; }
  getDuration() { return 60; }
  getCurrentTime() { return 12; }
  seekTo(time) { assert.equal(time,12); }
  pauseVideo() {}
  playVideo() { this.events.onStateChange({data:1}); }
  destroy() {}
}
dom.YT = { Player, PlayerState:{ PLAYING:1, ENDED:0 } };
const server = await createServer({root:fileURLToPath(new URL('../../',import.meta.url)),configFile:false,appType:'custom',logLevel:'error',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null,ws:false},esbuild:{jsx:'automatic'},oxc:{jsx:{runtime:'automatic'}}});
const node = dom.document.createElement('div');
dom.document.body.append(node);
const root = createRoot(node);
try {
  const { KidsWatch } = await server.ssrLoadModule('/src/components/homework/KidsHomework.tsx');
  const i18n = createInstance();
  await i18n.init({lng:'ko',resources:{ko:{translation:{}}}});
  async function render(id) {
    const props = {key:id,item:{id,title:'Video',config:{watch:true},content:{videoId:id}},index:0,total:2,onDone:()=>assert.fail('unexpected completion')};
    await act(async()=>root.render(React.createElement(I18nextProvider,{i18n},React.createElement(KidsWatch,props))));
    assert.equal(player.loaded,false);
    const start = [...node.querySelectorAll('button')].find(b=>b.textContent.includes('studentHw.kidsWatch'));
    await act(async()=>start.click());
    return node.querySelector('select');
  }
  const control = await render('abcdefghijk');
  assert.equal(control.value,'off');
  assert.deepEqual([...control.options].map(o=>o.value),['off','en','ko']);
  async function choose(language) {
    await act(async()=>{control.value=language;control.dispatchEvent(new dom.Event('change',{bubbles:true}));});
  }
  player.track={languageCode:'de'}; player.loaded=true;
  await act(async()=>player.events.onApiChange());
  assert.equal(player.loaded,false);
  await choose('en'); assert.equal(player.track.languageCode,'en-US');
  await choose('ko'); assert.equal(player.track.languageCode,'ko');
  await choose('off'); assert.equal(player.loaded,false);
  offered=['de'];
  await choose('ko');
  assert.equal(control.value,'off');
  assert.equal(player.loaded,false);
  assert(node.querySelector('[role=status]'));
  assert(instances.slice(1).every(vars=>vars.start===12),'language switches must resume at the same position');
  assert(instances.some(vars=>vars.cc_load_policy===1 && vars.cc_lang_pref==='ko'));
  offered=['en'];
  await choose('en');
  assert.equal((await render('lmnopqrstuv')).value,'off');
  console.log('PASS caption controls, default off, late foreign captions, regional English, Korean, unavailable language and next video.');
} finally { await act(async()=>root.unmount()); await server.close(); await dom.happyDOM.close(); }
