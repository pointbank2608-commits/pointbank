// Real SQL/RPCs and real plan builder; only synthetic dates/accounts are changed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';
import {app,fixtureIds} from './block-fixture.mjs';
import {materialDatabase,wordCards} from './material-fixture.mjs';
import {installMaterialProjects} from './material-project-fixture.mjs';
process.on('uncaughtException',e=>{console.error(JSON.stringify({message:e.message,where:e.where,query:e.query?.slice(0,300),stack:e.stack?.split('\n').slice(-3)}));process.exit(1);});
const {db,students}=await materialDatabase();
const vite=await createServer({root:app,configFile:false,appType:'custom',logLevel:'error',server:{middlewareMode:true,hmr:false,ws:false},
  optimizeDeps:{noDiscovery:true},plugins:[{name:'isolated',enforce:'pre',load(id){if(id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts'))return 'export const supabase={};';}}]});
const rpc=async(sql,args=[]) => (await db.query('select '+sql+' as result',args)).rows[0].result;
const files=['182_daily_homework','182b_daily_homework_rounds','182c_daily_homework_portal',
  '194_vocabulary_schedules','194b_vocabulary_daily_plan','194c_vocabulary_runner','194d_vocabulary_portal','194e_vocabulary_publication','195_vocabulary_review_games','195b_vocabulary_daily_games','206_paced_homework','206a_paced_complete','206b_paced_plan','206b2_paced_progress','206c_paced_work','206d_paced_assignment'];
const checks=[];
try{
 await installMaterialProjects(db);
 for(const f of files){
  if(f==='194_vocabulary_schedules')await (await import('./speech-fixture.mjs')).prepareSpeechFixture(db);
  await db.exec(readFileSync(new URL('../../../supabase/'+f+'.sql',import.meta.url),'utf8'));
 }
 const migration=f=>readFileSync(new URL('../../../supabase/'+f+'.sql',import.meta.url),'utf8');
 await db.exec(migration('206_rollback'));
 for(const name of files.filter(f=>f.startsWith('206')))await db.exec(migration(name));
 for(const name of ['208_homework_calendar','208_rollback','208_homework_calendar'])await db.exec(migration(name));
 assert.equal(await rpc("has_function_privilege('anon','hw_assignment_summary(uuid)','execute')"),false);
 assert.equal(await rpc("has_function_privilege('authenticated','hw_summary_before_calendar(uuid)','execute')"),false);
 const {newDraft}=await vite.ssrLoadModule('/src/lib/homework/blocks.ts');
 const {buildMaterialPlan}=await vite.ssrLoadModule('/src/lib/homework/materialPlan.ts');
 const {masteryChecks}=await vite.ssrLoadModule('/src/lib/homework/dailySchedule.ts');
 const {vocabularyItems,vocabularyDays,vocabularyNewQuota}=await vite.ssrLoadModule('/src/lib/homework/vocabularySchedule.ts');
 assert.equal(vocabularyDays('2026-12-15T23:59:59+09:00',Date.parse('2026-12-13T00:00:00+09:00')),3);
 assert.equal(vocabularyNewQuota(800,82),10);
 function items(cards){const material={kind:'frequent',id:'bank',name:'Book',cards};const plan={material,...buildMaterialPlan(material,{activities:['learn','spell'],spelling:'all'},[])};
  const prepared=vocabularyItems(plan.items,masteryChecks([plan],[],false));assert.equal(prepared.unsupported,false);return prepared.items;}
 const draft=(mode,cards=wordCards.slice(0,4),limit=2)=>({...newDraft(),title:'Vocabulary '+mode,items:items(cards),dailySchedule:mode,vocabulary:{version:1,dailyLimit:limit}});
 const due=days=>rpc("(((now() at time zone 'Asia/Seoul')::date+$1::int)::timestamp at time zone 'Asia/Seoul')-interval '1 millisecond'",[days]);
 const issue=(d,end=null,request=crypto.randomUUID())=>rpc('hw_assign_draft($1,$2,$3,$4,$5)',[fixtureIds.c,JSON.stringify(d),students.slice(0,2).map(s=>s.id),end,request]);
 const session=(await rpc("student_login_by_phone($1,$2,'test')",[students[0].name,'01000000000'])).token;
 const session2=(await rpc("student_login_by_phone($1,$2,'test')",[students[1].name,'01000000001'])).token;
 const home=()=>rpc('student_home($1)',[session]);
 await assert.rejects(issue(draft('target'),await due(3)),/vocabulary_goal_too_short/);
 await assert.rejects(issue(draft('deadline')),/invalid_vocabulary_plan/);
 await assert.rejects(issue(draft('mastery'),await due(4)),/invalid_vocabulary_plan/);
 await assert.rejects(issue({...draft('mastery'),vocabulary:{version:1,dailyLimit:101}}),/invalid_vocabulary_plan/);
 checks.push('server validates goal dates, approved limits and three distinct modes');
 const {pacedItems,pacedSchedule,firstDayItems}=await vite.ssrLoadModule('/src/lib/homework/pacedHomework.ts');
 assert.deepEqual(pacedSchedule(82,2,20,90).map(r=>r.fresh),[41,41]);
 assert.deepEqual(pacedSchedule(82,5,20,90).map(r=>r.fresh),[21,21,20,20,0]);
 assert.equal(pacedSchedule(82,2,20,90)[1].review,7);
 assert.equal(pacedSchedule(82,5,20,90)[4].review,48);
 for(const days of [2,5]){
  const material={kind:'word',id:'test',name:'Book',cards:wordCards.map(card=>({...card,partOfSpeech:'명사'}))};
  const plan={material,...buildMaterialPlan(material,{activities:['learn','choice','spell'],spelling:'all'},[])};
  const recall=masteryChecks([plan],[],false);
  const prepared=pacedItems(vocabularyItems(plan.items,recall).items,recall,[],false);
  assert.equal(prepared.valid,true);
  const rows=pacedSchedule(10,days,20,prepared.seconds);
  const d={...newDraft(),title:'Paced '+days,items:prepared.items,dailySchedule:'deadline',vocabulary:{version:2,minutes:20,secondsPerWord:prepared.seconds}};
  await assert.rejects(issue(d,await due(1)),/invalid_paced_plan/);
  await assert.rejects(issue({...d,items:d.items.slice(1)},await due(days)),/invalid_paced_checks/);
  const end=await due(days),request=crypto.randomUUID(),assignment=await issue(d,end,request);
  assert.deepEqual(await issue(d,end,request),assignment);
  assert.equal((await rpc('hw_publication($1)',[assignment.id])).vocabulary.version,2);
  await assert.rejects(issue({...d,vocabulary:{...d.vocabulary,minutes:25}},end,request),/request_conflict/);
  const overview=await rpc('hw_class_overview($1)',[fixtureIds.c]);
  assert.equal(overview.find(h=>h.id===assignment.id).paced_minutes,20);
  const access=await rpc('(select access_token from homework_assignment_targets where assignment_id=$1 and student_id=$2)',[assignment.id,students[0].id]);
  let token=(await rpc('student_open_homework_target($1,$2)',[session,access])).token;
  const attempt=await rpc('(select id from homework_attempts where token=$1)',[token]);
  for(const row of rows){
   const state=await rpc('hw_state($1)',[token]);
   if(row.fresh) assert.equal(state.items.find(i=>i.config.block?.method==='material:learn')?.config.block.partOfSpeech,'명사');
   assert.equal(state.vocabulary.new,row.fresh);
   assert.equal(state.vocabulary.review,row.review);
   assert.equal(state.vocabulary.diagnosis,row.diagnosis);
   assert.equal(state.vocabulary.expected,row.expected);
   if(row.day===1)assert.equal(firstDayItems(d.items,row.fresh).length,state.items.length);
   const keys=new Set();
   assert.equal(state.items.length,row.diagnosis+row.fresh*3+row.review,JSON.stringify({day:row.day,count:state.items.length,row}));
   for(const i of state.items){
    const {config,content}= (await db.query('select config,content from homework_items where id=$1',[i.id])).rows[0];
    const {groupKey,vocabularyKey}=config.block;
    if(!['paced-diagnosis','daily-word-check'].includes(groupKey))keys.add(vocabularyKey);
    const q=content.questions[0];
    if(q)await rpc('hw_submit($1,$2,0,$3,$4,1000)',[token,i.id,String(groupKey==='paced-diagnosis'&&vocabularyKey==='v1-9'?(Number(q.correct)+1)%2:q.correct),crypto.randomUUID()]);
    await rpc("hw_progress($1,$2,'item_complete',$3,$4)",[token,i.id,JSON.stringify({confirmed:true,meaningSeen:true}),crypto.randomUUID()]);
   }
   assert.equal(keys.size,row.fresh);
   if(row.day===2)assert.ok(keys.has('v1-9'));
   assert.deepEqual((await rpc('hw_state($1)',[token])).items.map(i=>i.id),state.items.map(i=>i.id));
   const unfinished=await db.query("select group_key,(select x.finished_at from homework_item_attempts x where x.attempt_id=t.id and x.item_id=w.item_id) atime from homework_attempts t join homework_assignments a on a.id=t.assignment_id cross join lateral hw_daily_work(a,t,(now() at time zone 'Asia/Seoul')::date) w where t.token=$1 and not done_today",[token]);
   assert.deepEqual(unfinished.rows,[],JSON.stringify([days,row.day,unfinished.rows.slice(0,4)]));
   const result=await rpc('hw_finish($1)',[token]);
   if(row.day===days)break;
   assert.equal(result.today_done,true);
   for(const table of ['homework_vocabulary_days','homework_daily_recall','homework_vocabulary_introductions']){
    for(const rec of (await db.query('select distinct day::text from '+table+' where attempt_id=$1 order by day',[attempt])).rows)
      await db.query('update '+table+' set day=day-1 where attempt_id=$1 and day=$2',[attempt,rec.day]);}
   await db.query("update homework_attempts set practice_day=(now() at time zone 'Asia/Seoul')::date-1,completed_day=completed_day-1 where id=$1",[attempt]);
   await db.query("update homework_item_attempts set finished_at=finished_at-interval '1 day' where attempt_id=$1",[attempt]);
   await db.query('update homework_vocabulary_introductions set reviewed_day=reviewed_day-1 where attempt_id=$1',[attempt]);
   await db.query("update homework_assignments set due_at=due_at-interval '1 day',created_at=created_at-interval '1 day' where id=$1",[assignment.id]);
   await db.query("update homework_short_rounds set practice_day=practice_day-1 where attempt_id=$1",[attempt]);
   const oldToken=token;
   token=await rpc('hw_daily_roll($1)',[token]);
   assert.notEqual(token,oldToken);
  }
  const card=(await home()).homework.find(h=>h.access===access);
  assert.equal(card.done,true);
  assert.equal(card.vocabulary.unseen,0);
  assert.equal(card.vocabulary.confirmed,days===2?0:8);
  const late=(await rpc('student_home($1)',[session2])).homework.find(h=>h.title===d.title);
  assert.equal(late.vocabulary.new,10);
  assert.equal(late.vocabulary.diagnosis,10);
  assert.equal(late.vocabulary.review,0);
  assert.ok(!('keys' in late.vocabulary));
  const calendar=await rpc('hw_assignment_summary($1)',[assignment.id]);
  assert.equal(calendar.dailySchedule,'deadline');
  assert.deepEqual(calendar.students.map(s=>s.submittedDays.length).sort(),[0,days]);
  checks.push('calendar: KST submissions on '+days+' days, unstarted peer excluded');
  checks.push('paced '+days+' days: first responses, daily scope, review and completion');
 }
 for(const mode of ['mastery','deadline','target']){
  const d=draft(mode),request=crypto.randomUUID(),end=mode==='mastery'?null:await due(4);
  const assignment=await issue(d,end,request);assert.deepEqual(await issue(d,end,request),assignment);
  const publication=await rpc('hw_publication($1)',[assignment.id]);assert.equal(publication.dailySchedule,mode);
  await rpc('hw_edit_activities($1,$2,$3,$4,$5,$6)',[assignment.id,publication.version,d.title,end,JSON.stringify(publication.items),publication.itemIds]);
  await assert.rejects(rpc('hw_edit_activities($1,$2,$3,$4,$5,$6)',[assignment.id,publication.version,d.title,end,JSON.stringify(publication.items.slice(1)),publication.itemIds.slice(1)]),/vocabulary_scope_immutable/);
  await assert.rejects(issue({...d,vocabulary:{version:1,dailyLimit:3}},end,request),/request_conflict/);
  const access=(await db.query('select access_token from homework_assignment_targets where assignment_id=$1 and student_id=$2',[assignment.id,students[0].id])).rows[0].access_token;
  let token=(await rpc('student_open_homework_target($1,$2)',[session,access])).token;
  assert.equal((await rpc('student_open_homework_target($1,$2)',[session2,access])).error,'not_found');
  async function practice(wrong=false){const state=await rpc('hw_state($1)',[token]);
   assert.ok(state.vocabulary.new<=2);assert.ok(state.vocabulary.review<=4);
   const frozen=await rpc('hw_state($1)',[token]);assert.deepEqual(state.items.map(i=>i.id),frozen.items.map(i=>i.id));
   const outside=(await db.query('select id from homework_items where assignment_id=$1 and not(id=any($2::uuid[])) limit 1',[assignment.id,state.items.map(i=>i.id)])).rows[0];
   if(outside)await assert.rejects(rpc('hw_submit($1,$2,0,$3,$4,1000)',[token,outside.id,'road',crypto.randomUUID()]),/not_found/);
   for(const i of state.items){if(i.content.questions.length){const q=(await db.query('select content from homework_items where id=$1',[i.id])).rows[0].content.questions[0];
     assert.equal(i.content.questions[0].correct,undefined);const response=wrong?'incorrect':q.correct;
     await rpc('hw_submit($1,$2,0,$3,$4,1000)',[token,i.id,response,crypto.randomUUID()]);}
    await rpc("hw_progress($1,$2,'item_complete',$3,$4)",[token,i.id,JSON.stringify({confirmed:true,meaningSeen:true}),crypto.randomUUID()]);}
   return state;}
  async function nextDay(){
   const attempt=await rpc('(select id from homework_attempts where token=$1)',[token]);
   for(const table of ['homework_vocabulary_days','homework_daily_recall','homework_vocabulary_introductions']){
    for(const row of (await db.query(`select distinct day::text from ${table} where attempt_id=$1 order by day`,[attempt])).rows)
      await db.query(`update ${table} set day=day-1 where attempt_id=$1 and day=$2`,[attempt,row.day]);}
   await db.query("update homework_attempts set practice_day=(now() at time zone 'Asia/Seoul')::date-1,completed_day=completed_day-1 where id=$1",[attempt]);
   await db.query("update homework_item_attempts set finished_at=finished_at-interval '1 day' where attempt_id=$1",[attempt]);
   await db.query('update homework_vocabulary_introductions set reviewed_day=reviewed_day-1 where attempt_id=$1',[attempt]);
   await db.query("update homework_assignments set due_at=due_at-interval '1 day' where id=$1",[assignment.id]);
   const old=token;token=await rpc('hw_daily_roll($1)',[token]);assert.notEqual(token,old);assert.equal(await rpc('hw_daily_roll($1)',[old]),token);
   await assert.rejects(rpc('hw_submit($1,$2,0,$3,$4,10)',[old,(await rpc('hw_state($1)',[token])).items[0]?.id??crypto.randomUUID(),'road',crypto.randomUUID()]));
  }
  await assert.rejects(rpc('hw_finish($1)',[token]),/incomplete/);
  let state=await practice();assert.equal(state.vocabulary.new,2);
  assert.equal(await rpc('(select count(*)::int from homework_daily_recall where attempt_id=(select id from homework_attempts where token=$1))',[token]),0);
  assert.equal((await rpc('hw_finish($1)',[token])).today_done,true);
  await nextDay();await practice();await rpc('hw_finish($1)',[token]);
  await nextDay();state=await practice(mode==='target');assert.equal(state.vocabulary.new,0);await rpc('hw_finish($1)',[token]);
  await nextDay();state=await practice();await rpc('hw_finish($1)',[token]);
  const card=(await home()).homework.find(h=>h.access===access);assert.equal(card.done,true);
  assert.equal(card.vocabulary.confirmed,mode==='target'?2:4);assert.equal(card.vocabulary.remaining,mode==='target'?2:0);
  const teacher=(await rpc('hw_assignment_summary($1)',[assignment.id])).students.find(s=>s.student_id===students[0].id);
  assert.equal(teacher.vocabulary.remaining,card.vocabulary.remaining);assert.equal(teacher.vocabularyEnded,true);
  assert.equal((await rpc('student_home($1)',[session2])).homework.find(h=>h.title===d.title).done,false);
  if(mode==='target')assert.equal(state.vocabulary.atRisk,true);
 }
 checks.push('bounded new/review work, frozen resume, no introduction-day recall credit, later independent checks, misses, target warning, deadline vs mastery completion');
 const interrupted=await issue(draft('mastery'));const access=(await db.query('select access_token from homework_assignment_targets where assignment_id=$1 and student_id=$2',[interrupted.id,students[0].id])).rows[0].access_token;
 let interruptedToken=(await rpc('student_open_homework_target($1,$2)',[session,access])).token;
 const first=await rpc('hw_state($1)',[interruptedToken]);const attempt=await rpc('(select id from homework_attempts where token=$1)',[interruptedToken]);
 await db.query('update homework_vocabulary_days set day=day-1 where attempt_id=$1',[attempt]);
 await db.query("update homework_attempts set practice_day=(now() at time zone 'Asia/Seoul')::date-1 where id=$1",[attempt]);
 interruptedToken=await rpc('hw_daily_roll($1)',[interruptedToken]);const resumed=await rpc('hw_state($1)',[interruptedToken]);
 assert.deepEqual(first.items.map(i=>i.id),resumed.items.map(i=>i.id));assert.equal(resumed.vocabulary.unseen,4);
 checks.push('opening a day without doing its activities does not introduce or skip its words; published scope is immutable');
 // Entire school book, with selected activities and independent checks: >1MB is legitimate.
 const large=Array.from({length:800},(_,n)=>({id:'bank-'+n,word:'word'+n,meaning:'뜻 '+n}));
 const d=draft('mastery',large,10);assert.ok(JSON.stringify(d.items).length>1000000);
 const a=await issue(d);assert.ok(a.id);checks.push('800-word school book dispatch exceeds legacy 1MB safely');
 const expired=await issue(draft('deadline'),await due(2));await db.query("update homework_assignments set due_at=now()-interval '1 second' where id=$1",[expired.id]);
 const expiredCard=(await home()).homework.find(h=>h.title==='Vocabulary deadline'&&h.daily.expired&&!h.done);assert.ok(expiredCard);assert.equal(expiredCard.vocabulary.remaining,4);
 await assert.rejects(db.query('select hw_assign_draft($1,$2,$3,null,$4)',[fixtureIds.otherC,JSON.stringify(draft('mastery')),[students[0].id],crypto.randomUUID()]),/not_found|not_staff|bad_class/);
 checks.push('expired, unstarted homework retains its unconfirmed count; cross-class assignment rejected');
 await assert.rejects(db.exec(migration('206_rollback')),/paced_assignments_exist/);
 await db.exec('rollback');
 await db.exec('set role anon');
 await assert.rejects(db.query('select * from homework_paced_diagnosis'),/permission denied/);
 await assert.rejects(db.query('select * from homework_vocabulary_days'),/permission denied/);
 await assert.rejects(db.query('select hw_vocabulary_freeze($1)',[crypto.randomUUID()]),/permission denied/);
 await db.exec('reset role');checks.push('private plan tables and internal functions are not callable by students');
 console.log(JSON.stringify({checks,passed:checks.length}));
}finally{await vite.close();await db.close();}
