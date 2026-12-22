import assert from 'node:assert/strict';
import {fixtureIds} from './block-fixture.mjs';
import {wordCards} from './material-fixture.mjs';

// Disposable PGlite only. Shift fixture dates to exercise Friday -> Monday without waiting.
export async function checkWordSchedule(db,server,students){
 const {c}=fixtureIds;
 const val=async (sql,...params)=>(await db.query('select '+sql+' v',params)).rows[0].v;
 const uuid=()=>crypto.randomUUID();
 const today=await val("(now() at time zone 'Asia/Seoul')::date::text");
 const day=n=>new Date(Date.parse(today)+86400000*n).toISOString().slice(0,10);
 const load=name=>server.ssrLoadModule('/src/lib/homework/'+name+'.ts');
 const {wordSchedule}=await load('wordSchedule');
 const {week,weekday}=await load('issueSchedule');
 const {vocabularyItems}=await load('vocabularySchedule');
 const {masteryChecks}=await load('dailySchedule');
 const {buildMaterialPlan}=await load('materialPlan');
 for(const [count,n] of [[5,160],[10,80],[15,54],[20,40],[25,32]])assert.equal(wordSchedule({fixedCount:count},800,today,false).dates.length,n);
 assert.equal(wordSchedule({},37,today,false).dates.length,4);
 for(const count of [0,-1,2.5,11])assert.ok(wordSchedule({fixedCount:count},10,today,false).issue);
 for(const days of [week,week.slice(0,5),[1,3,5]]){
   const plan=wordSchedule({fixedWeek:days},800,'2026-12-22',false);
   assert.equal(plan.dates.length,80);
   assert.ok(plan.dates.every(d=>days.includes(weekday(d))));
   assert.equal(plan.dates[0],days.includes(2)?'2026-12-22':'2026-12-23');
 }
 const material={kind:'word',id:'test',name:'Fixed',cards:Array.from({length:37},(_,i)=>({...wordCards[i%10],id:'card'+i,word:wordCards[i%10].word+' '+String.fromCharCode(97+Math.floor(i/10))}))};
 const plan={material,...buildMaterialPlan(material,{activities:['learn','spell'],spelling:'all'},[])};
 const items=vocabularyItems(plan.items,masteryChecks([plan],[],false)).items;
 const send=async (spec,request)=>val('hw_assign_draft($1,$2,$3,$4,$5)',c,JSON.stringify({
    title:'QA fixed',revision:0,id:request,template:false,items,dailySchedule:'deadline',vocabulary:{version:1,dailyLimit:10},issueDays:spec,
 }),students.slice(0,3).map(s=>s.id),spec.end+'T23:59:59.999+09:00',request);
 const spec={start:today,end:day(3),weekdays:week,review:true};
 await assert.rejects(send({...spec,end:day(2)},uuid()),/invalid_word_days/);
 await db.exec('begin');
 try {
   const request=uuid(),issue=await send(spec,request);
   assert.equal((await send(spec,request)).id,issue.id);
   const tokens=[];
   for(let n=0;n<3;n++){
     const session=(await val('student_login_by_phone($1,$2,$3)',students[n].name,'0100000000'+n,'fixed-test')).token;
     const token=(await val('student_open_homework($1,$2)',session,issue.code)).token;
     tokens.push(token);
     const state=await val('hw_state($1)',token);
     assert.equal(state.vocabulary.new,10);
     assert.equal(state.items.length,30);
     for(const {id} of state.items){
       const {config,content}=(await db.query('select config,content from homework_items where id=$1',[id])).rows[0];
       const q=content.questions[0];
       const wrong=Number(config.block.vocabularyKey.slice(3))<[3,1,0][n];
       if(q)await val('hw_submit($1,$2,0,$3,$4,1200)',token,id,wrong?'zebra':String(q.correct),uuid());
       await val("hw_progress($1,$2,'item_complete',$3,$4)",token,id,JSON.stringify({confirmed:true,meaningSeen:true}),uuid());
     }
     const finished=await val('hw_state($1)',token);
     assert.equal(finished.vocabulary.freshDone,10);
     assert.equal(finished.vocabulary.todayDone,10);
     assert.ok((await val('hw_finish($1)',token)).today_done);
   }
   const summary=await val('hw_assignment_summary($1)',issue.id);
   assert.equal(summary.students[0].vocabulary.freshDone,10);
   assert.equal(summary.students[0].vocabulary.studyDays,4);
   const earlier={...spec,start:day(-3),weekdays:[weekday(day(-3)),weekday(today),weekday(day(3))]};
   await db.query("update homework_assignments set settings=jsonb_set(settings,'{issueDays}',$1::jsonb), created_at=now()-interval '3 days' where id=$2",[JSON.stringify(earlier),issue.id]);
   for(const table of ['homework_vocabulary_days','homework_vocabulary_introductions'])
     await db.query('update '+table+' set day=day-3 where attempt_id in (select id from homework_attempts where assignment_id=$1)',[issue.id]);
   await db.query('update homework_attempts set practice_day=$1,completed_day=$1 where assignment_id=$2',[day(-3),issue.id]);
   for(const [n,t] of tokens.entries()){
     const token=await val('hw_daily_roll($1)',t);
     const state=await val('hw_state($1)',token);
     const expected=[3,1,0][n];
     assert.equal(state.vocabulary.new,10);
     assert.equal(state.vocabulary.review,expected);
     assert.equal(state.items.length,30+expected);
     assert.deepEqual((await val('hw_state($1)',token)).items.map(i=>i.id),state.items.map(i=>i.id));
     const doc=await val("(select hw_vocabulary_plan(a,t,$2::date) from homework_assignments a join homework_attempts t on a.id=t.assignment_id where t.token=$1)",token,day(-1));
     assert.equal(doc.keys.length,0);
     const probe=await val("(select hw_vocabulary_plan(a,t,$2::date) from homework_assignments a join homework_attempts t on a.id=t.assignment_id where t.token=$1)",token,day(3));
     assert.equal(probe.new,10);
     assert.equal(probe.catchUp,10);
     assert.equal(probe.review,expected);
   }
   await db.query("update homework_assignments set settings=jsonb_set(settings,'{issueDays}',$1::jsonb) where id=$2",[JSON.stringify({...earlier,review:false,weekdays:[weekday(day(-3)),weekday(today),weekday(day(2)),weekday(day(3))]}),issue.id]);
   for(const {v} of (await db.query("select hw_vocabulary_plan(a,t,$2::date) v from homework_assignments a join homework_attempts t on a.id=t.assignment_id where a.id=$1",[issue.id,day(3)])).rows){
     assert.equal(v.review,0);assert.equal(v.new,7);
   }
   console.log('PASS fixed quotas, date arithmetic, independent misses 3/1/0, frozen lists, skipped dates, catch-up and replay');
 }finally{await db.exec('rollback')}
}
