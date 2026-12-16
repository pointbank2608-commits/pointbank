// End-to-end RPC checks against an isolated PostgreSQL fixture. No live credentials or storage.
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { app, fixtureIds, sqlRoot } from './block-fixture.mjs';
import { materialDatabase, wordCards } from './material-fixture.mjs';
import { installMaterialProjects } from './material-project-fixture.mjs';
import { prepareSpeechFixture } from './speech-fixture.mjs';

const { db, students } = await materialDatabase();
const vite = await createServer({
  root:app, configFile:false, appType:'custom', logLevel:'error',
  server:{ middlewareMode:true, hmr:false, watch:null, ws:false }, optimizeDeps:{ noDiscovery:true },
  plugins:[{ name:'no-network', enforce:'pre', load(id) {
    if (id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts')) return 'export const supabase={};';
  } }],
});
const id = () => crypto.randomUUID();
const val = async (sql, args=[]) => (await db.query('select '+sql+' as value',args)).rows[0].value;
const staff = () => db.exec(`reset role; set test.academy='${fixtureIds.a}'; set "test.user"='${fixtureIds.owner}'; set role authenticated;`);
const pupil = () => db.exec(`reset role; set test.academy=''; set "test.user"=''; set role anon;`);
const migration = file => db.exec(readFileSync(resolve(sqlRoot,file+'.sql'),'utf8'));
const state = token => val('hw_state($1)',[token]);
const finish = token => val('hw_finish($1)',[token]);
const complete = (token,item,meta={}) => val("hw_progress($1,$2,'item_complete',$3,$4)",[token,item,JSON.stringify(meta),id()]);
const right = q => String(q.correct);
const wrong = q => String((q.correct+1)%q.choices.length);
const attempt = (snapshot,item) => snapshot.item_attempts.find(row=>row.item_id===item);
const redo = (token,parts,revision=id()) => val('hw_redo_activity($1,$2,$3)',[token,revision,JSON.stringify(parts)]);

try {
  await installMaterialProjects(db);
  for (const file of ['093b_watch_report','093d_watch_summary','164a_homework_watch_daily_limit','164b_homework_watch_completion',
    '164c_homework_watch_today','168b_youtube_watch_targets','182_daily_homework','182b_daily_homework_rounds','182c_daily_homework_portal']) await migration(file);
  await prepareSpeechFixture(db);
  // 068 is the completed-homework part of the calendar (renamed in 164).
  await db.exec(`create table if not exists solo_assignments(student_id uuid,lesson_id uuid,kind text,finished_at timestamptz);
    create table if not exists solo_lessons(id uuid,name text);`);
  await migration('068_homework_stamps');
  await db.exec('create table parent_accounts(student_id uuid primary key,login_key bytea)');
  for (const file of ['194_vocabulary_schedules','194b_vocabulary_daily_plan','194c_vocabulary_runner',
    '194d_vocabulary_portal','194e_vocabulary_publication','195_vocabulary_review_games','195b_vocabulary_daily_games',
    '196_homework_speech_preference','197_homework_choice_review','198_homework_activity_redo','199_homework_guardian_speech']) await migration(file);
  for (const name of ['207_homework_say_skip','207a_homework_say_redo','207_rollback','207_homework_say_skip','207a_homework_say_redo']) await migration(name);
  assert.equal(await val("has_function_privilege('anon','public.hw_progress_before_vocabulary(uuid,uuid,text,jsonb,uuid)','execute')"),false);
  const { buildMaterialPlan } = await vite.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  const words = {id:'words',kind:'word',name:'Road',cards:wordCards};
  await pupil();
  const sessions = [];
  for (const [i,student] of students.slice(0,2).entries()) {
    sessions.push((await val("student_login_by_phone($1,$2,'test')",[student.name,'0100000000'+i])).token);
  }

  async function start(mode='on',misses=3,speech=false) {
    const plan = buildMaterialPlan(words,{activities:['choice'],autoReview:mode==='off'?false:undefined},[]);
    assert.deepEqual(plan.issues,[]);
    const [quiz] = plan.items;
    if (mode==='legacy') delete quiz.config.block.autoReview;
    const questions = quiz.content.questions;
    assert.equal(questions.length,10);
    const extra = speech ? buildMaterialPlan({...words,cards:wordCards.slice(0,2)},{activities:['say']},[]).items : [];
    const draft = {id:id(),revision:0,title:'Review',template:false,items:[quiz,...extra]};
    await staff();
    const assigned = await val('hw_assign_draft($1,$2,$3,null,$4)',
      [fixtureIds.c,JSON.stringify(draft),students.slice(0,2).map(s=>s.id),id()]);
    await pupil();
    const open = async session => (await val('student_open_homework($1,$2)',[session,assigned.code])).token;
    const token = await open(sessions[0]);
    const peer = await open(sessions[1]);
    const [{id:item,config},...speaking] = (await state(token)).items;
    assert.equal(config.block.autoReview,mode==='legacy'?undefined:mode==='on');
    const review = (i,step,response='',version='',who=token) =>
      val('hw_choice_review($1,$2,$3,$4,$5,800,$6)',[who,item,i,step,response,version]);
    for (const [i,q] of questions.entries()) {
      const ans = i<misses ? wrong(q) : right(q);
      assert.equal((await val('hw_submit($1,$2,$3,$4,$5,1000)',[token,item,i,ans,id()])).correct,i>=misses);
    }
    await assert.rejects(review(0,'intro'),/incomplete|not_found/);
    await complete(token,item);
    assert.equal(attempt(await state(token),item).score,10-misses);
    const teacher = async () => {
      await staff();
      const rows = await val('hw_block_results($1)',[assigned.id]);
      await pupil();
      return rows.filter(row=>row.student_id===students[0].id);
    };
    return {token,peer,item,questions,review,speaking,teacher,open,assigned};
  }

  // Opened before the migration, still unfinished. Listing must not start another attempt.
  const old = await start('on', 1);
  await db.exec('reset role');
  await migration('200_homework_submission_status');
  const {installWatchDays,issueWatch,credit}=await import('./watch-day-fixture.mjs');
  let priorWatch;
  await installWatchDays(db,async()=>{
    await staff();
    const assigned=await issueWatch(db,buildMaterialPlan,students[0].id,fixtureIds.c,[4],1,[],'Prior watch');
    await pupil();
    const t=(await val('student_open_homework($1,$2)',[sessions[0],assigned.code])).token;
    const film=(await state(t)).items[0].id;
    for(let n=0;n<2;n++){
      await credit(db,t,film);
      await db.exec('reset role');
      await db.query("update homework_watch_views set started_at=started_at-interval '1 day',completed_at=completed_at-interval '1 day' where item_id=$1",[film]);
      await db.query("update homework_watch_stamps set earned_at=earned_at-interval '1 day' where item_id=$1",[film]);
      await pupil();
    }
    priorWatch={t,film};
  });
  await pupil();
  assert.equal((await state(priorWatch.t)).watchDay.views,2);
  const third=await credit(db,priorWatch.t,priorWatch.film);
  assert.equal(third.views,3);assert.equal(third.stampTotal,3);
  console.log('PASS pre-201 watch 2/4 to 3/4, two preserved stamps + one new');
  const {StudentAssignment} = await vite.ssrLoadModule('/src/components/homework/StudentHomeParts.tsx');
  const {practiceComplete} = await vite.ssrLoadModule('/src/components/homework/submissionReview.ts');
  await pupil();
  const cards = async session => (await val('student_home($1)',[session])).homework;
  const pending = async () => (await cards(sessions[0])).find(h=>h.title==='Review' && !h.done && h.started);
  assert.equal((await pending()).submission,null);
  await old.review(0,'study');
  assert.equal((await pending()).submission,null);
  await old.review(0,'retry',wrong(old.questions[0]));
  const candidate = await pending();
  assert.equal(candidate.submission,true);
  const other = await start('on', 1);
  const twins = (await cards(sessions[0])).filter(h=>h.title===candidate.title && !h.done);
  assert.equal(twins.length,2);
  const remaining = twins.find(h=>h.access!==candidate.access);
  assert.equal(remaining.submission,null);
  const markup = (h,en) => renderToStaticMarkup(createElement(MemoryRouter,null,
    createElement(StudentAssignment,{h:{...h,readyToSubmit:h.submission===true},en,history:h.done})));
  for (const [h,ko,en] of [
    [candidate,'제출하기','Submit'],[remaining,'이어서 하기','Continue'],
    [{...remaining,started:false},'시작하기','Start'],[{...candidate,done:true},'완료','Completed'],
  ]) {
    assert(markup(h,false).includes('>'+ko+'<'));
    assert(markup(h,true).includes('>'+en+'<'));
    assert(markup(h,true).includes('/hw/p/'+h.access));
  }
  console.log('PASS independent same-title links and Korean / English button priority');
  await other.review(0,'study');
  await other.review(0,'retry',right(other.questions[0]));
  await finish(other.token);
  assert.equal((await cards(sessions[1]))[0].submission,null);
  const relogin=(await val("student_login_by_phone($1,$2,'new device')",[students[0].name,'01000000000'])).token;
  assert.equal((await cards(relogin)).find(h=>h.access===candidate.access).submission,true);
  assert.equal((await state(old.token)).finished,false);
  await finish(old.token);
  assert.equal((await cards(relogin)).find(h=>h.access===candidate.access).done,true);
  console.log('PASS existing assignment, required review, fresh login and student isolation');

  for (const [mode,misses,recovered,percent] of [
    ['on',3,2,90], ['on',3,3,100], ['on',3,0,70], ['off',3,0,70], ['legacy',3,0,70],
    ['on',0,0,100], ['on',1,1,100], ['on',10,0,0],
  ]) {
    const {token,peer,item,questions,review,teacher,open,assigned} = await start(mode,misses);
    if (mode==='on' && misses) {
      await assert.rejects(finish(token),/incomplete/);
      await assert.rejects(val('hw_finish_before_choice_review($1)',[token]),/permission denied/);
      await assert.rejects(val('hw_short_finish($1)',[token]),/incomplete/);
      await assert.rejects(review(0,'intro','','',peer),/incomplete/);
      await assert.rejects(review(0,'retry',right(questions[0])),/bad_response/);
      await review(0,'intro');
      const restored = async () => attempt(await state(await open(sessions[0])),item).meta.choiceReview;
      assert.equal((await restored())[0].firstResponse,wrong(questions[0]));
      for (let i=0;i<misses;i++) await review(i,'study');
      assert.equal(Object.values(await restored()).filter(r=>r.studied).length,misses);
      await assert.rejects(review(0,'retry','9'),/bad_response/);
      for (let i=0;i<misses;i++) {
        const q = questions[i];
        const result = await review(i,'retry',i<recovered ? right(q) : wrong(q));
        assert.equal(result.correct,i<recovered);
        assert.equal(result.answer,q.choices[q.correct]);
        assert.equal(result.firstResponse,wrong(q));
        assert.deepEqual(await review(i,'retry',i<recovered ? wrong(q) : right(q)),result);
        if (!i && misses>1) {
          await assert.rejects(finish(token),/incomplete/);
          assert.equal((await restored())[1].correct,undefined);
        }
      }
    } else await assert.rejects(review(0,'intro'),/not_found|bad_response/);
    const sameTitle = async () => (await val('student_home($1)',[sessions[0]])).homework.filter(h=>h.title==='Review');
    const stampCount=async()=> (await val("student_stamps($1,current_date-1,current_date+1)",[sessions[0]])).filter(s=>s.title==='Review').length;
    const prior=await sameTitle();
    const candidate = prior.find(h=>!h.done).submission;
    if (mode==='legacy') {
      assert.equal(await practiceComplete(candidate),false);
      assert.equal(JSON.stringify(candidate).includes(token),false);
      const bookmarks = {['classbank.hw.position.'+token+'.practice.1.meaning']:JSON.stringify(questions.map((_,i)=>item+':'+i))};
      globalThis.localStorage = {...bookmarks,getItem:key=>bookmarks[key]};
      try { assert.equal(await practiceComplete(candidate),true); } finally { delete globalThis.localStorage; }
    } else assert.equal(candidate,true);
    assert(prior.filter(h=>h.done).every(h=>!h.submission));
    const stamps=await stampCount();
    assert.equal(prior.filter(h=>!h.done && h.started).length,1);
    assert.equal(new Set(prior.map(h=>h.access)).size,prior.length);
    const ready = await state(await open(sessions[0]));
    assert.equal(ready.finished,false);
    assert.equal(ready.answers.length,10);
    assert.equal(ready.answers.filter(a=>a.correct).length,percent/10);
    assert.equal(attempt(ready,item).score,percent/10);
    const result = await finish(token);
    assert.equal(await stampCount(),stamps+1);
    assert.deepEqual(await finish(token),result);
    assert.equal(await stampCount(),stamps+1);
    const finishedHome=await sameTitle();
    assert.equal(finishedHome.length,prior.length);
    assert(finishedHome.length && finishedHome.every(h=>h.done && h.finished_at));
    assert.equal(result.total,10);
    assert.equal(result.score*100/result.total,percent);
    assert.deepEqual(await finish(token),result);
    assert.equal((await state(peer)).answers.length,0);
    await assert.rejects(review(0,'study'),/closed|finished/);
    await assert.rejects(val('hw_block_results($1)',[assigned.id]),/permission denied/);
    const [row] = await teacher();
    assert.equal(row.finished,true);
    assert.equal(row.auto_review,mode==='legacy'?null:mode==='on');
    assert.equal(row.answered,10);
    assert.equal(row.total,10);
    assert.equal(row.first_correct,result.score);
    const mistakes = row.mistakes || [];
    assert.equal(mistakes.length,misses);
    assert.equal(mistakes.filter(m=>m.review?.correct).length,recovered);
    for (const [i,m] of mistakes.entries()) {
      const q = questions[i];
      assert.equal(m.response,q.choices[wrong(q)]);
      assert.equal(m.answer,q.choices[q.correct]);
      if (mode==='on') {
        assert.equal(m.review.word,q.word);
        assert.equal(m.review.contentId,q.contentId);
        assert.equal(m.review.firstCorrect,false);
        assert.equal(m.review.studied,true);
        assert.equal(m.review.response,i<recovered ? right(q) : wrong(q));
        assert.ok(Date.parse(m.review.finishedAt));
        assert.equal(m.review.correct,i<recovered);
      } else assert.equal(m.review,null);
    }
    await db.exec('reset role');
    const countEvents = event => val('(select count(*)::int from learning_events where attempt_id=$1 and event_type=$2)',[row.attempt_id,event]);
    assert.equal(await countEvents('answer'),10);
    assert.equal(await countEvents('retry_answer'),mode==='on'?misses:0);
    assert.equal(await countEvents('assignment_complete'),1);
    console.log('PASS SQL',mode,{misses,recovered,percent});
  }

  {
    const {token,item,speaking,teacher}=await start('on',0,true);
    const skip={speechSkipped:true,failedCaptures:3};
    await assert.rejects(complete(token,item,skip),/not_found/);
    await assert.rejects(complete(token,speaking[0].id,{...skip,failedCaptures:2}),/incomplete/);
    await assert.rejects(complete(token,speaking[0].id,{...skip,recordingCheck:'matched'}),/incomplete/);
    for(const part of speaking) await complete(token,part.id,skip);
    await complete(token,speaking[0].id,skip);
    await redo(token,speaking.map(part=>({id:part.id,previous:'',answers:[],meta:skip})));
    const rows=(await teacher()).filter(row=>row.meta.speechSkipped);
    assert.equal(rows.length,2);
    assert(rows.every(r=>r.finished && !r.meta.speech && !r.meta.recording && !r.meta.recordingCheck));
    assert.equal((await finish(token)).score,10);
    console.log('PASS recording-free say skip only after 3, replay, redo, grade exclusion and finish');
  }

  // A failed group replacement must roll back even changes to earlier items in the group.
  const {token,peer,item,questions,speaking,teacher,review,open} = await start('on',0,true);
  assert.equal(speaking.length,2);
  assert.equal((await pending()).submission,null);
  const answers = questions.map((q,i)=>({response:i<2?wrong(q):right(q),ms:900}));
  const quiz = {id:item,previous:'',answers,meta:{}};
  await assert.rejects(redo(token,[quiz]),/incomplete/);
  const reserve = (part,digit) => val('hw_recording_target_v2($1,$2,$3)',[token,part.id,digit.repeat(64)]);
  const upload = async path => {
    await db.exec('reset role');
    await db.query("insert into storage.objects(bucket_id,name,created_at) values ('homework-recordings',$1,now()-interval '2 days')",[path]);
    await pupil();
  };
  const replacement = [];
  const originals = [];
  for (const [i,part] of speaking.entries()) {
    await db.exec('reset role; set role service_role');
    const old = (await reserve(part,'a')).path;
    originals.push(old);
    await upload(old);
    await complete(token,part.id,{recording:old,duration:1,speech:{state:'off',tries:1,reason:'guardian',captureIssues:['permission','file','file','invalid']}});
    await db.exec('reset role; set role service_role');
    const {path} = await reserve(part,'b');
    if (!i) await upload(path);
    replacement.push({id:part.id,previous:'',answers:[],meta:{
      recording:path,duration:1,speech:{state:'result',heard:part.config.block.text,tries:2,confidence:0.9},
    }});
  }
  await pupil();
  const before = await teacher();
  for(const row of before.filter(r=>r.meta.speech)) assert.deepEqual(row.meta.speech.captureIssues,['permission','file']);
  assert.equal(before.filter(r=>r.meta.speech?.state==='off' && r.meta.speech.reason==='guardian').length,2);
  await assert.rejects(redo(peer,replacement),/incomplete/);
  await assert.rejects(redo(token,replacement.slice(0,1)),/not_found/);
  await assert.rejects(redo(token,replacement),/incomplete/);
  assert.deepEqual(await teacher(),before);
  await upload(replacement[1].meta.recording);
  const recordingRevision = id();
  assert.deepEqual(await redo(token,replacement,recordingRevision),{ok:true});
  assert.deepEqual(await redo(token,replacement,recordingRevision),{ok:true});
  await assert.rejects(redo(token,replacement),/incomplete/);
  const recorded = await teacher();
  for (const part of replacement) {
    const {meta} = recorded.find(r=>r.item_id===part.id);
    assert.equal(meta.recording,part.meta.recording);
    assert.equal(meta.speech.heard,part.meta.speech.heard);
    assert.equal(meta.speech.tries,2);
  }
  assert.deepEqual(recorded.find(r=>r.item_id===item),before.find(r=>r.item_id===item));
  const last = recorded.find(r=>r.item_id===replacement[1].id);
  await staff();
  await val("hw_review_speech($1,$2,'wrong')",[last.attempt_id,last.item_id]);
  await pupil();
  const protectedRows = await teacher();
  assert.equal(protectedRows.find(r=>r.item_id===last.item_id).meta.speech.manual,'wrong');
  await assert.rejects(redo(token,replacement.map(part=>({...part,previous:recordingRevision}))),/reviewed/);
  assert.deepEqual(await teacher(),protectedRows);
  console.log('PASS SQL recording group rollback, replacement, stale request, preserved manual grade');

  // Missing retries roll back the new answers. A complete redo commits once.
  await assert.rejects(redo(token,[quiz]),/incomplete/);
  assert.deepEqual(await teacher(),protectedRows);
  answers[0].retry = right(questions[0]);
  answers[1].retry = wrong(questions[1]);
  const revision = id();
  assert.deepEqual(await redo(token,[quiz],revision),{ok:true});
  assert.deepEqual(await redo(token,[quiz],revision),{ok:true});
  await assert.rejects(redo(token,[quiz]),/incomplete/);
  await assert.rejects(review(1,'retry',right(questions[1])),/incomplete/);
  const ready = await state(await open(sessions[0]));
  assert.equal(ready.finished,false);
  assert.equal(ready.item_attempts.filter(row=>row.finished).length,3);
  assert.equal(ready.answers.length,10);
  assert.equal(attempt(ready,item).score,9);
  assert.equal(attempt(ready,item).meta.revision,revision);
  assert.equal((await pending()).submission,true);
  const finalRows = await teacher();
  const audio = rows => rows.filter(row=>row.requires_recording);
  assert.deepEqual(audio(finalRows),audio(protectedRows));
  assert.deepEqual(finalRows.find(r=>r.item_id===item).mistakes.map(m=>m.review.correct),[true,false]);
  const result = await finish(token);
  assert.equal(result.score,9);
  assert.equal(result.total,10);
  assert.deepEqual(await finish(token),result);
  await assert.rejects(redo(token,[{...quiz,previous:revision}]),/closed|incomplete/);
  await assert.rejects(review(1,'retry',right(questions[1]),revision),/closed/);
  await assert.rejects(val('(select count(*) from hw_activity_history)'),/permission denied/);
  await db.exec('reset role; set role service_role');
  await assert.rejects(reserve(speaking[0],'c'),/closed|not_found/);
  await db.exec('reset role');
  const history = (await db.query('select * from hw_activity_history where attempt_id=$1',[last.attempt_id])).rows;
  assert.equal(history.length,3);
  const priorQuiz = history.find(h=>h.item_id===item);
  assert.equal(priorQuiz.previous_answers.length,10);
  assert.equal(priorQuiz.previous_item.score,10);
  for (const [i,part] of speaking.entries()) {
    const prior = history.find(h=>h.item_id===part.id);
    assert.equal(prior.previous_item.meta.recording,originals[i]);
    assert.equal(prior.previous_speech.observation.state,'off');
  }
  assert.deepEqual(await val('hw_recording_cleanup_candidates()'),[]);
  assert.equal(await val("(select count(*)::int from learning_events where attempt_id=$1 and event_type='assignment_complete')",[last.attempt_id]),1);
  assert.deepEqual(await teacher(),finalRows);
  assert.equal((await state(peer)).finished,false);
  assert.equal((await state(token)).finished,true);
  console.log('PASS SQL redo rollback, single revision, history, cleanup, peer isolation, one submission, closed writes');
  await (await import('./check-watch-days.mjs')).checkWatchDays({db,students,staff,pupil,val,state,complete,finish,sessions,buildMaterialPlan,words});
} finally {
  await vite.close();
  await db.close();
}
