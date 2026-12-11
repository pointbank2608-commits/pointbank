import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import {createGuidedServer} from './guided-server.mjs';
import {wordCards,sentenceCards} from './material-fixture.mjs';

// Exercise the actual list queries and conversion functions with a local PostgREST response.
// No browser process, external database, or real user account is needed.
globalThis.window={};
globalThis.sessionStorage={getItem:()=>null};
globalThis.WebSocket ??= class {constructor(){throw Error('No realtime connection expected in the picker');}};
const row=(kind,cards,cls='C')=>({id:kind+cls,academy_id:'A',class_id:cls,
  name:'Family Road Trip',kind,updated_at:'2026-11-26T00:00:00Z',
  items:cards.map(c=>({id:c.id,word:c.word,meaning:c.meaning,image_url:c.imageUrl,category:null}))});
const sharedWord=row('word',wordCards.slice(2,5),null);
const lists=[row('word',wordCards),row('sentence',sentenceCards),row('word',wordCards,'other'),row('sentence',sentenceCards,null),sharedWord];
const server=await createGuidedServer(5549,{academy:'A',client:'export const supabase={}',
  seed:{lists},handle:(_req,_res,next)=>next()});
try{
  const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');
  const client=createClient('http://localhost:5549','test',{
    auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async url=>{
      const query=new URL(url).searchParams;
      const academy=query.get('academy_id');
      const cls=query.get('class_id');
      const union=query.get('or');
      const rows=lists.filter(list=>
        academy==='eq.'+list.academy_id &&
        (!cls || cls==='eq.'+list.class_id) &&
        (!union || union.slice(1,-1).split(',').includes(list.class_id===null?'class_id.is.null':'class_id.eq.'+list.class_id)));
      const offset=Number(query.get('offset')||0);
      return Response.json(rows.slice(offset,offset+Number(query.get('limit')||rows.length)));
    }},
  });
  supabase.from=client.from.bind(client);
  // This module instantiates a second Supabase client at import time, also in the guided three-step test.
  await server.ssrLoadModule('/src/lib/remote.ts');
  const api=await server.ssrLoadModule('/src/lib/api.ts');
  const {wordListToCards}=await server.ssrLoadModule('/src/lib/gameFromWords.ts');
  const {memoryItemFromCards}=await server.ssrLoadModule('/src/lib/homework/memory.ts');
  const available=await api.fetchWordLists('A','C','all');
  assert.deepEqual(available.map(r=>api.wordListKindOf(r)),['word','sentence','sentence','word']);
  assert.deepEqual((await api.fetchWordLists('A','C','all','classOnly')).map(r=>r.id),lists.slice(0,2).map(r=>r.id));
  assert.deepEqual(await api.fetchWordLists('A','empty','all','classOnly'),[]);
  const {savedMaterials}=await server.ssrLoadModule('/src/lib/homework/materialSources.ts');
  const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  for (const classId of ['C','other','empty']) {
    const myWords=(await api.fetchWordLists('A',classId,'all')).filter(list=>api.wordListKindOf(list)==='word');
    const homework=savedMaterials([...(await api.fetchWordLists('A',classId,'word','includeShared')),sharedWord]);
    assert.deepEqual(homework.map(source=>source.id),myWords.map(list=>list.id));
    assert.deepEqual(homework.filter(source=>source.academyShared).map(source=>source.id),[sharedWord.id]);
    const shared=homework.find(source=>source.id===sharedWord.id);
    assert.deepEqual(shared.cards.map(card=>card.word),sharedWord.items.map(item=>item.word));
    const plan=buildMaterialPlan(shared,{activities:['learn']},[]);
    assert.deepEqual(plan.issues,[]);
    assert.ok(plan.items.length);
    assert.ok(plan.items.every(item=>JSON.parse(item.config.block.groupKey)[1]===sharedWord.id));
  }
  assert.equal((await api.fetchAllWordLists('A','all')).length,lists.length);
  assert.deepEqual(await api.fetchWordLists('other','C','all'),[]);
  const [words,sentences]=available.map(wordListToCards);
  assert.deepEqual(words.map(c=>c.word),wordCards.map(c=>c.word));
  assert.deepEqual(sentences.map(c=>c.word),sentenceCards.map(c=>c.word));
  assert.equal(memoryItemFromCards(words,'flip',10,false).config.block.count,10);
  const practice=memoryItemFromCards(sentences.map(c=>({...c,example:c.word})),'sentence',8,false);
  assert.equal(practice.content.questions.length,8);
  assert.equal(available[1].updated_at,lists[1].updated_at);
  console.log('PASS guided picker: My Materials/homework word IDs match across three classes, same-title lists and shared items retained, duplicate ID removed; 10 flip cards, 8 sentence questions');
}finally{await server.close();}
