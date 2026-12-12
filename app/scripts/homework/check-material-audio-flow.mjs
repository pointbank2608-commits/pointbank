import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { File } from 'node:buffer';
import { materialDatabase } from './material-fixture.mjs';
import { fixtureIds } from './block-fixture.mjs';
import { createAudioFixture } from './material-audio-fixture.mjs';

import { prepareSpeechFixture } from './speech-fixture.mjs';

const origin='http://127.0.0.1:5498';
const {db,students}=await materialDatabase();
const scalar=async(q,args)=>(await db.query(q+' as v',args)).rows[0].v;
try {
  await prepareSpeechFixture(db);
  let externalCalls=0;
  globalThis.fetch=async()=>{externalCalls++;throw Error('Unexpected outbound network request');};
  const handle=await createAudioFixture(db,origin);
  async function send(url,method,body,headers={}) {
    const request=new Request(origin+url,{method,body,headers:{origin,...headers}});
    const req=request.body ? Readable.fromWeb(request.body) : Readable.from([]);
    Object.assign(req,{url,method,headers:Object.fromEntries(request.headers)});
    let status=0,data;
    await handle(req,{writeHead(s){status=s;},end(b){data=b;}});
    return {status,data:data??Buffer.alloc(0)};
  }
  const block={schemaVersion:1,type:'speak',completion:'recording',method:'material:learn',text:'road',acceptedSpeech:['the road'],translation:'길',
    audioUrl:'',imageUrl:'',videoUrl:'',question:'',stages:['model'],hiddenWords:[],repeats:1,start:0,end:30};
  const draft={id:crypto.randomUUID(),revision:0,title:'Audio flow test',template:false,items:[{kind:'worksheet',title:'단어 익히기',config:{block},content:{questions:[]}}]};
  const issued=await scalar('select hw_assign_draft($1,$2,$3::uuid[],null,$4)',[fixtureIds.c,JSON.stringify(draft),[students[0].id,students[1].id],crypto.randomUUID()]);
  const student=await scalar('select student_login_by_phone($1,$2,$3)',[students[0].name,'01000000000','audio-qa']);
  const attempt=await scalar('select student_open_homework($1,$2)',[student.token,issued.code]);
  const state=await scalar('select hw_state($1)',[attempt.token]);
  const item=state.items[0].id;
  const file=readFileSync(resolve(process.env.HOMEWORK_AUDIO_TOOLS || 'app/node_modules/homework-test-tools',process.env.HOMEWORK_AUDIO_FIXTURE || 'synthetic-recording.webm'));
  const form=new FormData();form.set('token',attempt.token);form.set('item',item);form.set('duration','1.1');form.set('audio',new File([file],'capture',{type:'audio/webm'}));
  const upload=await send('/audio/edge','POST',form);
  assert.equal(upload.status,200,upload.data.toString());
  const {path}=JSON.parse(upload.data);
  assert.equal((await send('/audio/edge','POST',form)).status,200);
  const byteCount=(await db.query('select count(*)::int as n from fixture_audio_bytes')).rows[0].n;
  assert.equal(byteCount,1);
  const submission=crypto.randomUUID();
  const observation={state:'result',heard:'Road!',confidence:.96,device:'android',tries:2,misses:1};
  const submit=await scalar("select hw_progress($1,$2,'item_complete',$3,$4)",[attempt.token,item,JSON.stringify({recording:path,duration:1.1,meaningSeen:true,speech:observation,submission}),crypto.randomUUID()]);
  assert(submit);
  await scalar('select hw_finish($1)',[attempt.token]);
  const found=await scalar('select hw_block_results($1)',[issued.id]);assert.equal(found[0].meta.recording,path);
  assert.deepEqual(found[0].meta.speech.accepted,['the road']);
  assert.equal(found[0].meta.speech.heard,'Road!');
  assert.equal(found[0].meta.speech.rule,3);
  assert.equal(found[0].meta.speech.takeId,submission);
  const attemptID=found[0].attempt_id;
  await db.query("select hw_review_speech($1,$2,'review')",[attemptID,item]);
  await db.query("select hw_progress($1,$2,'item_complete',$3,$4)",[attempt.token,item,JSON.stringify({speech:{...observation,heard:'late response'},submission}),crypto.randomUUID()]);
  const reviewed=(await scalar('select hw_block_results($1)',[issued.id]))[0].meta.speech;
  assert.equal(reviewed.manual,'review');assert.equal(reviewed.heard,'Road!');
  // Exercise the existing points RPC with isolated ledger data. No production grants.
  const {fn,sqlRoot}=await import('./block-fixture.mjs');
  await db.exec(`create table presets(id uuid primary key,academy_id uuid,delta int,label text,is_homework boolean);
    create table settlements(class_id uuid,settled_on date);
    create table profiles(id uuid,display_name text);
    alter table transactions add column academy_id uuid,add column class_id uuid,add column reason text,
      add column created_by uuid,add column created_by_name text,add column is_homework boolean;`);
  await db.exec(fn(readFileSync(resolve(sqlRoot,'042_homework_rewards_report.sql'),'utf8'),'hw_reward'));
  const preset=crypto.randomUUID();
  await db.query("insert into presets values($1,$2,5,'QA',true)",[preset,fixtureIds.a]);
  const reward=()=>scalar('select hw_reward($1,$2,$3,current_date)',[issued.id,preset,students.slice(0,2).map(s=>s.id)]);
  assert.equal((await reward()).given,1);
  assert.equal((await reward()).given,0);
  const report=await scalar('select hw_assignment_summary($1)',[issued.id]);
  assert.equal(report.students.find(s=>s.student_id===students[0].id).rewarded,true);
  assert.equal(report.students.find(s=>s.student_id===students[1].id).rewarded,false);
  console.log('PASS points only for completed student, no duplicate reward and summary reflects payment');
  const parents=['a'.repeat(64),'b'.repeat(64)];
  for(const [i,tok] of parents.entries()) await db.query("insert into parent_sessions values($1,extensions.digest($2,'sha256'),now()+interval '1 day')",[students[i].id,tok]);
  const home=async token=>(await scalar('select parent_home($1,null)',[token])).homework;
  assert.equal((await home(parents[0]))[0].speech_summary,undefined);
  await db.query("select hw_share_speech_summary($1,'자동 요약 공유')",[attemptID]);
  assert.equal((await scalar("select hw_block_results($1)",[issued.id]))[0].speech_note,null);
  await db.query("select hw_save_speech_note($1,'비공개 초안',false)",[attemptID]);
  assert.equal((await home(parents[0]))[0].speech_summary,'자동 요약 공유');
  await db.query("select hw_share_speech_summary($1,'보호자 공유 확인')",[attemptID]);
  assert.equal((await scalar("select hw_block_results($1)",[issued.id]))[0].speech_note,'비공개 초안');
  await db.query("select hw_save_speech_note($1,'교사만 보는 수정',false)",[attemptID]);
  assert.equal((await home(parents[0]))[0].speech_summary,'보호자 공유 확인');
  assert.equal((await home(parents[1]))[0].speech_summary,undefined);
  assert.equal(JSON.stringify(await home(parents[0])).includes('Road!'),false);
  await db.exec('set role anon');
  await assert.rejects(db.query("select hw_review_speech($1,$2,'wrong')",[attemptID,item]),/permission denied/);
  await assert.rejects(db.query("select hw_share_speech_summary($1,'QA')",[attemptID]),/permission denied/);
  await assert.rejects(db.query("select * from hw_speech_evidence"),/permission denied/);
  await db.exec('reset role');
  console.log('PASS final take, teacher correction after retry, private save, confirmed sharing and sibling isolation.');
  const sign=async authorization=>send('/audio/edge','POST',JSON.stringify({path}),{'content-type':'application/json',authorization});
  assert.equal((await sign('Bearer student-fixture')).status,403);
  const own=await send('/audio/edge','POST',JSON.stringify({token:attempt.token,item}),{'content-type':'application/json'});
  assert.equal(own.status,200);
  const ownFile=new URL(JSON.parse(own.data).url).pathname.slice('/test-rpc'.length);
  assert.deepEqual((await send(ownFile,'GET')).data,file);
  const teacher=await sign('Bearer fixture-staff');assert.equal(teacher.status,200);
  const pathToFile=new URL(JSON.parse(teacher.data).url).pathname.slice('/test-rpc'.length);
  const played=await send(pathToFile,'GET',undefined);assert.equal(played.status,200);assert.deepEqual(played.data,file);
  const partial=await send(pathToFile,'GET',undefined,{range:'bytes=0-15'});assert.equal(partial.status,206);assert.deepEqual(partial.data,file.subarray(0,16));
  assert.equal(externalCalls,0);
  console.log('PASS 0 external calls during upload, retry, grading, review and playback');
  console.log('PASS teacher dispatch -> student phone login -> upload, submit and finish -> teacher result, signed playback and byte-for-byte/range read. Real SQL and Edge code, generated WebM and local storage adapter.');
  // A client predating recognition still submits an ordinary recording.
  const peer=await scalar("select student_login_by_phone($1,'01000000001','audio-peer')",[students[1].name]);
  const peerAttempt=await scalar("select student_open_homework($1,$2)",[peer.token,issued.code]);
  const peerForm=new FormData();
  for(const [key,value] of form.entries()) peerForm.set(key,key==='token'?peerAttempt.token:value);
  const oldUpload=await send('/audio/edge','POST',peerForm);
  assert.equal(oldUpload.status,200);
  const oldPath=JSON.parse(oldUpload.data).path;
  const complete=(token,id,meta)=>scalar("select hw_progress($1,$2,'item_complete',$3,$4)",[token,id,JSON.stringify(meta),crypto.randomUUID()]);
  await complete(peerAttempt.token,item,{recording:oldPath,duration:1.1,meaningSeen:true});
  await scalar("select hw_finish($1)",[peerAttempt.token]);
  const legacy=async()=>(await scalar("select hw_block_results($1)",[issued.id])).find(r=>r.meta.recording===oldPath);
  const before=await legacy();
  assert(before && !before.meta.speech);
  await db.query("select hw_review_speech($1,$2,'correct')",[before.attempt_id,item]);
  const after=await legacy();
  assert.equal(after.meta.recording,oldPath);
  assert.equal(after.meta.speech.manual,'correct');
  assert.equal(after.meta.speech.heard,'');
  assert.equal(after.meta.speech.state,'off');
  assert.equal(after.meta.speech.tries,null);
  assert.equal(after.meta.speech.expected,'road');
  await db.query("select hw_save_speech_note($1,'이전 녹음 확인',true)",[before.attempt_id]);
  assert.equal((await home(parents[1]))[0].speech_summary,'이전 녹음 확인');
  assert.equal((await home(parents[0]))[0].speech_summary,'보호자 공유 확인');
  assert.equal((await legacy()).meta.speech.manual,'correct');
  assert.equal((await send('/audio/edge','POST',JSON.stringify({token:peerAttempt.token,item}),{'content-type':'application/json'})).status,200);
  console.log('PASS pre-recognition recording, review creates ungraded evidence once, isolated parent sharing.');

  const question={qtype:'choice',prompt:'road',choices:['길','강'],correct:0,card:{word:'road',meaning:'길'}};
  const study={...block,type:'study',completion:'confirm',listenCount:2};
  const practice={...draft,id:crypto.randomUUID(),title:'Practice QA',items:[
    draft.items[0],
    {...draft.items[0],config:{block:study}},
    {kind:'game',title:'단어 게임',config:{block:{...study,method:'review:play'},
      reviewPlay:{game:'hoops',version:1,rounds:[question,question]}},content:{questions:[]}},
    {kind:'quiz',title:'뜻 고르기',config:{block:{...block,type:'recall',method:'material:choice',completion:'answers'}},
      content:{questions:[question]}},
    {...draft.items[0],config:{block:{...block,method:'material:say'}}},
  ]};
  const ids=students.slice(0,2).map(s=>s.id);
  const assignment=await scalar('select hw_assign_draft($1,$2,$3::uuid[],null,$4)',[fixtureIds.c,JSON.stringify(practice),ids,crypto.randomUUID()]);
  const start=async auth=>(await scalar("select student_open_homework($1,$2)",[auth.token,assignment.code])).token;
  const first=await start(student);
  const second=await start(peer);
  const [oldLearn,newLearn,game,quiz,say]=(await scalar("select hw_state($1)",[first])).items;
  const listens={confirmed:true,meaningSeen:true,listenCount:2};
  for(const entry of [oldLearn,newLearn]){
    await assert.rejects(complete(first,entry.id,{...listens,meaningSeen:false}),/incomplete/);
    await complete(first,entry.id,listens);
    await complete(first,entry.id,{...listens,listenCount:3});
    const row=(await scalar('select hw_block_results($1)',[assignment.id])).find(r=>r.item_id===entry.id&&r.finished);
    assert.equal(row.meta.listens,2);
    assert(!row.meta.recording && !row.meta.speech);
  }
  await assert.rejects(complete(first,say.id,listens),/incomplete/);
  await complete(first,game.id,{confirmed:true,missedRounds:[1,1,-1,2,300]});
  const gameResult=await scalar('select (select meta from homework_item_attempts where item_id=$1 and finished_at is not null)',[game.id]);
  assert.deepEqual(gameResult.missedRounds,[1]);
  const practiced=targets=>scalar('select hw_practiced_words($1,$2::uuid[])',[fixtureIds.c,targets]);
  const answer=token=>scalar("select hw_submit($1,$2,0,'0',$3,600)",[token,quiz.id,crypto.randomUUID()]);
  assert.deepEqual(await practiced(ids),[]);
  await answer(first);
  const seen=await practiced([ids[0]]);
  assert.deepEqual(seen.map(c=>[c.word,c.meaning]),[['road','길']]);
  assert.deepEqual(await practiced(ids),[]);
  await answer(second);
  assert.deepEqual(await practiced(ids),seen);
  await assert.rejects(scalar('select hw_practiced_words($1,$2::uuid[])',[fixtureIds.otherC,ids]));
  await db.exec('set role anon');
  await assert.rejects(practiced(ids),/permission denied/);
  await db.exec('reset role');
  assert.equal(externalCalls,0);
  console.log('PASS legacy + current listening, no fake speaking completion, missed rounds deduplicated and bounded, prior words across recipients, other academy and anon denied.');
} finally {await db.close();}
