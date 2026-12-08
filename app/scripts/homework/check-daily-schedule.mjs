// Real teacher and student RPCs in an ephemeral database. Move only synthetic dates between days.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';
import {app,fixtureIds} from './block-fixture.mjs';
import {materialDatabase,wordCards} from './material-fixture.mjs';
import {installMaterialProjects} from './material-project-fixture.mjs';

const {db,students}=await materialDatabase();
const vite=await createServer({root:app,configFile:false,appType:'custom',logLevel:'error',
  server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true},
  plugins:[{name:'local-only',enforce:'pre',load(id){if(id.replaceAll('\\','/').endsWith('/src/lib/supabase.ts')) return 'export const supabase={};';}}]});
const rpc=async(sql,args=[]) => (await db.query('select '+sql+' as result',args)).rows[0].result;
const uuid=()=>crypto.randomUUID();
try {
  await installMaterialProjects(db);
  for(const file of ['182_daily_homework','182b_daily_homework_rounds','182c_daily_homework_portal']) {
    await db.exec(readFileSync(new URL('../../../supabase/'+file+'.sql',import.meta.url),'utf8'));
  }
  const {newBlock,newDraft}=await vite.ssrLoadModule('/src/lib/homework/blocks.ts');
  const {masteryChecks}=await vite.ssrLoadModule('/src/lib/homework/dailySchedule.ts');
  const material={kind:'word',id:'list',name:'Practice',cards:wordCards.slice(0,2)};
  const activity=newBlock('study');
  Object.assign(activity.config.block,{text:'Practice',groupKey:'words',method:'material:learn'});
  const checks=masteryChecks([{material,items:material.cards.map(c=>({...activity,config:{block:{...activity.config.block,materialEntryId:c.id}}}))}],[],false);
  assert.equal(checks.length,2);
  const sessions=[];
  for (const [i,s] of students.slice(0,2).entries()) sessions.push((await rpc("student_login_by_phone($1,$2,'test')",[s.name,'0100000000'+i])).token);
  const send=(mode,due,request=uuid())=>rpc('hw_assign_draft($1,$2,$3,$4,$5)',[fixtureIds.c,JSON.stringify({
    ...newDraft(),title:mode,items:mode==='mastery'?[activity,...checks]:[activity],dailySchedule:mode}),students.slice(0,2).map(s=>s.id),due,request]);
  const home=async(session,id)=>(await rpc('student_home($1)',[session])).homework.filter(h=>h.title===id);
  const finish=tok=>rpc('hw_finish($1)',[tok]);
  const today=new Date(), later=new Date(+today+86400000*3).toISOString();
  await assert.rejects(send('deadline',null),/invalid_daily_schedule/);
  // Keep wall-clock boundaries tied to the database's Korean date.
  const tonight=await rpc("(((now() at time zone 'Asia/Seoul')::date+1)::timestamp at time zone 'Asia/Seoul')-interval '1 millisecond'");
  for(const [mode,due] of [['mastery',null],['deadline',later],['mastery',tonight]]) {
    const teacher=await send(mode,due);
    const open=async(session)=>{
      const card=(await home(session,mode)).find(h=>!h.done);
      return (await rpc('student_open_homework_target($1,$2)',[session,card.access])).token;
    };
    let token=await open(sessions[0]);
    const access=(await home(sessions[0],mode)).find(h=>!h.done).access;
    const card=async()=>(await home(sessions[0],mode)).find(h=>h.access===access);
    async function practice(missLast=false) {
      const state=await rpc('hw_state($1)',[token]);
      for (const item of state.items) {
        if (state.item_attempts.some(x=>x.item_id===item.id&&x.finished)) continue;
        if (item.content.questions.length) {
          const entry=material.cards.find(c=>c.meaning===item.content.questions[0].prompt);
          assert.equal(item.content.questions[0].word,'');
          const wrong=missLast && entry===material.cards[1];
          const answer=await rpc('hw_submit($1,$2,0,$3,$4,1000)',[token,item.id,wrong?'wrong':entry.word,uuid()]);
          assert.equal(answer.correct,!wrong);
        }
        await rpc("hw_progress($1,$2,'item_complete',$3,$4)",[token,item.id,JSON.stringify({confirmed:true,meaningSeen:true}),uuid()]);
      }
    }
    const changeDay=async()=>{
      await db.query("update homework_attempts set practice_day=(now() at time zone 'Asia/Seoul')::date-1,completed_day=completed_day-1 where token=$1",[token]);
      const id=await rpc('(select id from homework_attempts where token=$1)',[token]);
      // Move oldest observations first, preserving the unique (attempt,item,day) key.
      for (const {day} of (await db.query('select distinct day::text from homework_daily_recall where attempt_id=$1 order by day',[id])).rows)
        await db.query('update homework_daily_recall set day=day-1 where attempt_id=$1 and day=$2',[id,day]);
      await db.query("update homework_item_attempts set finished_at=finished_at-interval '1 day' where attempt_id=$1",[id]);
      const old=token;
      token=await rpc('hw_daily_roll($1)',[old]);
      assert.notEqual(token,old);
      assert.equal(await rpc('hw_daily_roll($1)',[old]),token);
    };
    await assert.rejects(finish(token),/incomplete/);
    await practice();
    if(due===tonight) {
      await finish(token); assert.equal((await card()).done,true);
      assert.equal((await card()).daily.unconfirmed,2);
    } else {
      assert.equal((await finish(token)).today_done,true);
      assert.equal((await finish(token)).today_done,true);
      assert.equal((await card()).daily.done,true);
      assert.equal((await card()).done,false);
      assert.equal((await home(sessions[1],mode)).find(c=>!c.done).daily.done,false);
      await changeDay();
      assert.equal((await card()).daily.done,false);
      if(mode==='mastery') {
        assert.equal((await card()).daily.words,2);
        await practice(true); assert.equal((await finish(token)).today_done,true);
        const hits=await db.query('select day::text,count(*)::int n from homework_daily_recall where attempt_id=(select id from homework_attempts where token=$1) group by day order by day',[token]);
        assert.deepEqual(hits.rows.map(h=>h.n),[2,1]);
        await changeDay(); assert.equal((await card()).daily.words,1);
        const remaining=await rpc('hw_state($1)',[token]);
        assert.equal(remaining.items.length,1);
        assert.equal(remaining.items[0].content.questions[0].prompt,material.cards[1].meaning);
        assert.deepEqual(remaining.answers,[]);
        assert.deepEqual(remaining.item_attempts,[]);
      } else {
        await db.query('update homework_assignments set due_at=$1 where id=$2',[tonight,teacher.id]);
        assert.equal((await card()).daily.activities,1);
      }
      await practice(); await finish(token);
      assert.equal((await card()).done,true);
    }
    assert.equal((await home(sessions[0],mode)).filter(h=>h.access===access).length,1);
  }
  console.log('PASS three daily schedules, one card per student, delayed independent recall, daily and final completion, deadline and replay.');
} finally {await vite.close();await db.close();}
