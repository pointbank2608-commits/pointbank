import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';
import {app,fixtureIds} from './block-fixture.mjs';
import {materialDatabase,wordCards} from './material-fixture.mjs';
import {installMaterialProjects} from './material-project-fixture.mjs';
process.on('uncaughtException',e=>{console.error(JSON.stringify({message:e.message,where:e.where,stack:e.stack?.split('\n').slice(-3)}));process.exit(1);});
const {db,students}=await materialDatabase(),rpc=async(q,args=[])=>(await db.query('select '+q+' as result',args)).rows[0].result;
const vite=await createServer({root:app,configFile:false,appType:'custom',logLevel:'error',server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true},plugins:[{name:'isolated',enforce:'pre',load(id){if(id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts'))return 'export const supabase={};';}}]});
try{
 await installMaterialProjects(db);await (await import('./speech-fixture.mjs')).prepareSpeechFixture(db);
 for(const f of ['182_daily_homework','182b_daily_homework_rounds','182c_daily_homework_portal','194_vocabulary_schedules','194b_vocabulary_daily_plan','194c_vocabulary_runner','194d_vocabulary_portal','194e_vocabulary_publication','195_vocabulary_review_games','195b_vocabulary_daily_games','206_paced_homework','206a_paced_complete','206b_paced_plan','206b2_paced_progress','206c_paced_work','206d_paced_assignment'])await db.exec(readFileSync(new URL('../../../supabase/'+f+'.sql',import.meta.url),'utf8'));
 const {buildMaterialPlan}=await vite.ssrLoadModule('/src/lib/homework/materialPlan.ts');const {newDraft}=await vite.ssrLoadModule('/src/lib/homework/blocks.ts');
 const {masteryChecks}=await vite.ssrLoadModule('/src/lib/homework/dailySchedule.ts');const {vocabularyItems,vocabularyReviewGames}=await vite.ssrLoadModule('/src/lib/homework/vocabularySchedule.ts');
 const {reviewGameSource}=await vite.ssrLoadModule('/src/lib/homework/materialReviewGames.ts');
 const material={id:'book',name:'Book',kind:'frequent',cards:wordCards.slice(0,4)};
 const plan={material,...buildMaterialPlan(material,{activities:['learn'],listenCount:2},[])};
 const checks=masteryChecks([plan],[],false),core=vocabularyItems(plan.items,checks).items;
 const selected=['memory','flip','guess','shoot','hoops'];
 for(const game of selected)assert.equal(reviewGameSource([material],game,false).reason,'');
 assert.equal(reviewGameSource([{...material,cards:[...material.cards,{...wordCards[5],meaning:wordCards[0].meaning}]}],'memory',false).reason,'');
 const games=vocabularyReviewGames([material],selected,checks,false);assert.deepEqual(games.issues,[]);assert.equal(games.items.length,10);
 const session=(await rpc("student_login_by_phone($1,'01000000000','test')",[students[0].name])).token;
 let tested=0;
 for(const mode of ['mastery','deadline','target']){
  const due=mode==='mastery'?null:await rpc("(((now() at time zone 'Asia/Seoul')::date+4)::timestamp at time zone 'Asia/Seoul')-interval '1 millisecond'");
  const draft={...newDraft(),title:mode,items:[...core,...games.items],dailySchedule:mode,vocabulary:{version:1,dailyLimit:2}},request=crypto.randomUUID();
  const args=[fixtureIds.c,JSON.stringify(draft),[students[0].id],due,request];
  const issued=await rpc('hw_assign_draft($1,$2,$3,$4,$5)',args);assert.deepEqual(await rpc('hw_assign_draft($1,$2,$3,$4,$5)',args),issued);
  assert.equal(await rpc('(select count(*) from homework_items where assignment_id=$1)',[issued.id]),18);
  let token=(await rpc('student_open_homework($1,$2)',[session,issued.code])).token;
  let state=await rpc('hw_state($1)',[token]);let activeGames=state.items.filter(i=>i.kind==='game');assert.equal(activeGames.length,5);
  const future=(await db.query("select id from homework_items where assignment_id=$1 and config#>'{block,vocabularyKeys}' @> '[\"v1-2\"]'::jsonb limit 1",[issued.id])).rows[0].id;
  await assert.rejects(rpc("hw_progress($1,$2,'item_complete',$3,$4)",[token,future,JSON.stringify({confirmed:true}),crypto.randomUUID()]),/not_found/);
  async function complete(s){for(const item of s.items){
   if(item.content.questions.length){const answer=(await db.query('select content from homework_items where id=$1',[item.id])).rows[0].content.questions[0].correct;
    await rpc('hw_submit($1,$2,0,$3,$4,1000)',[token,item.id,answer,crypto.randomUUID()]);}
   await rpc("hw_progress($1,$2,'item_complete',$3,$4)",[token,item.id,JSON.stringify({confirmed:true,meaningSeen:true,listenCount:2,missedRounds:[],response:'Practice'}),crypto.randomUUID()]);
  }}
  await complete(state);assert.equal((await rpc('hw_finish($1)',[token])).today_done,true);
  const attempt=await rpc('(select id from homework_attempts where token=$1)',[token]);
  assert.equal(await rpc('(select count(*) from homework_daily_recall where attempt_id=$1)',[attempt]),0);
  await db.query('update homework_vocabulary_days set day=day-1 where attempt_id=$1',[attempt]);
  await db.query('update homework_vocabulary_introductions set day=day-1,reviewed_day=reviewed_day-1 where attempt_id=$1',[attempt]);
  await db.query("update homework_attempts set practice_day=(now() at time zone 'Asia/Seoul')::date-1,completed_day=completed_day-1 where id=$1",[attempt]);
  await db.query("update homework_item_attempts set finished_at=finished_at-interval '1 day' where attempt_id=$1",[attempt]);
  await db.query("update homework_assignments set due_at=due_at-interval '1 day' where id=$1",[issued.id]);
  token=await rpc('hw_daily_roll($1)',[token]);state=await rpc('hw_state($1)',[token]);
  activeGames=state.items.filter(i=>i.kind==='game');assert.equal(activeGames.length,10);
  assert.equal(state.items[0].config.block.groupKey,'daily-word-check');
  assert.equal(state.item_attempts.filter(i=>activeGames.some(g=>g.id===i.item_id)).length,0);
  assert.equal(await rpc("(select count(*) from homework_short_rounds r,jsonb_array_elements(r.activities) x join homework_items i on i.id=(x->>'item_id')::uuid where r.attempt_id=$1 and i.kind='game')",[attempt]),5);
  if(mode==='deadline')await rpc("hw_progress($1,$2,'item_complete',$3,$4)",[token,activeGames[0].id,JSON.stringify({confirmed:true,missedRounds:[],response:'Game before check'}),crypto.randomUUID()]);
  await complete(state);await rpc('hw_finish($1)',[token]);
  assert.equal(await rpc('(select count(*) from homework_daily_recall where attempt_id=$1)',[attempt]),mode==='deadline'?0:2);
  tested++;
 }
 const bad=structuredClone(games.items[0]);bad.config.reviewPlay.rounds[0].card.word='future-secret';
 await assert.rejects(rpc('hw_validate_items($1)',[JSON.stringify([...core,bad])]),/vocabulary_game_outside_scope/);
 console.log(JSON.stringify({modes:tested,checks:'frequent game eligibility, duplicate meanings, scoped immutable boards, request replay, future-word denial, next-day game reset/archive, game results excluded from recall, later independent checks, forged source denial'}));
}finally{await vite.close();await db.close();}
