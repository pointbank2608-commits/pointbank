import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixtureIds} from './block-fixture.mjs';
import {credit,issueWatch} from './watch-day-fixture.mjs';
import {wordCards} from './material-fixture.mjs';

// Only used by the isolated PGlite material-server. No hosted client.
export async function scheduleFixture(db,server,students) {
  const {a,c,owner,otherC}=fixtureIds;
  const staff=()=>db.exec(`reset role;set test.academy='${a}';set "test.user"='${owner}'`);
  const one=async(sql,...args)=>(await db.query('select '+sql+' as v',args)).rows[0].v;
  await staff();
  await db.exec('alter table wm_plans add column if not exists game_assignment_id uuid; create table if not exists homework_reissues(assignment_id uuid primary key,source_id uuid)');
  const install=(name,fn)=>{
    const src=readFileSync(new URL('../../../supabase/'+name+'.sql',import.meta.url),'utf8');
    const start=src.indexOf('function public.'+fn+'(');
    assert.ok(start>=0);
    return db.exec('create or replace '+src.slice(start,src.indexOf('$;',start)+3));
  };
  await db.exec(`
    alter table homework_missing_stamps alter column id set default gen_random_uuid();
    create table if not exists parent_sessions(student_id uuid,expires_at timestamptz);
    alter table parent_sessions add column if not exists id uuid;
    create table if not exists parent_push_devices(id uuid,session_id uuid);
    create table if not exists student_homework_push_devices(id uuid,session_token uuid);
    create table if not exists parent_push_queue(device_id uuid,source text,assignment_id uuid,event text);
    create table if not exists student_homework_push_queue(device_id uuid,stamp_id uuid);
  `);
  await install('165_class_homework_calendar','hw_followups');
  await install('164_manual_homework_close','hw_set_closed');
  await db.exec(readFileSync(new URL('../../../supabase/211_teacher_homework_schedule.sql',import.meta.url),'utf8'));
  const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
  const day=await one("(now() at time zone 'Asia/Seoul')::date::text");
  const plan=buildMaterialPlan({kind:'word',name:'Animals',id:'test-words',cards:wordCards},{activities:['choice'],quantities:{choice:3},autoReview:true},wordCards);
  const assign=async(title,daily=false)=>one('hw_assign_draft($1,$2,$3,now()+interval \'4 days\',$4)',c,
    JSON.stringify({title,template:false,revision:0,id:crypto.randomUUID(),items:plan.items,...(daily?{dailySchedule:'deadline'}:{})}),
    students.slice(0,4).map(s=>s.id),crypto.randomUUID());
  const open=async(hw,n)=>{
    const session=await one('student_login_by_phone($1,$2,$3)',students[n].name,'0100000000'+n,'schedule');
    return (await one('student_open_homework($1,$2)',session.token,hw.code)).token;
  };
  let reviewToken,dailyToken,reviewItem;
  const daily=await assign('매일 단어 연습',true);
  const once=await assign('동물 단어 퀴즈');
  for(const [hw,n,count] of [[once,0,3],[once,1,3],[once,2,1],[once,3,0],[daily,1,3]]){
    const token=await open(hw,n);
    const item=(await one('hw_state($1)',token)).items[0].id;
    if(!n){reviewToken=token;reviewItem=item;}
    if(hw===daily)dailyToken=token;
    for(let q=0;q<count;q++){
      const row=plan.items[0].content.questions[q];
      await one('hw_submit($1,$2,$3,$4,$5,1500)',token,item,q,String(!n&&!q?(row.correct+1)%row.choices.length:row.correct),crypto.randomUUID());
    }
    if(count===3){
      await one("hw_progress($1,$2,'item_complete','{}',$3)",token,item,crypto.randomUUID());
      if(n)await one('hw_finish($1)',token);
    }
  }
  await db.query("update homework_assignments set due_at=($2::date + time '23:59:59') at time zone 'Asia/Seoul' where id=$1",[once.id,day]);
  const video=await issueWatch(db,buildMaterialPlan,students[2].id,c,[4,4],2,[],'여행 이야기');
  const token=await open(video,2);
  const {items}=await one('hw_state($1)',token);
  for(const item of items)await credit(db,token,item.id);
  await staff();
  await db.query("update homework_assignments set due_at=now()+interval '6 days' where id=$1",[video.id]);
  const load=()=>one('hw_teacher_schedule($1,$2::date-10,$2::date+10)',c,day);
  const rows=await load();
  assert.deepEqual(await load(),rows);
  const pick=(hw,n)=>rows.find(r=>r.id===hw.id&&r.student===students[n].id);
  assert.equal(pick(once,0).items[0].review,1);
  assert.equal(pick(once,2).items[0].answered,1);
  assert.equal(pick(once,3).items[0].last,undefined);
  assert.equal(pick(daily,1).completedDay,day);
  assert.deepEqual(pick(video,2).items.map(i=>i.views.length),[1,1]);
  assert.equal(pick(once,5),undefined);
  await assert.rejects(one('hw_teacher_schedule($1,$2::date,$2::date)',otherC,day),/bad_class/);
  await assert.rejects(one('hw_teacher_schedule($1,$2::date,$2::date+42)',c,day),/bad_period/);
  await db.exec('begin');
  try{
    const status=async(hw,n)=>(await load()).find(r=>r.id===hw.id&&r.student===students[n].id);
    await one("hw_choice_review($1,$2,0,'study',null,500,'')",reviewToken,reviewItem);
    await one("hw_choice_review($1,$2,0,'retry',$3,500,'')",reviewToken,reviewItem,String(plan.items[0].content.questions[0].correct));
    await one('hw_finish($1)',reviewToken);
    const revised=await status(once,0);
    assert.equal(revised.items[0].retried,1);
    assert.equal(revised.items[0].correct,3);
    assert.ok(revised.submitted);
    await db.query("update homework_assignments set created_at=created_at-interval '1 day' where id=$1",[daily.id]);
    await db.query("update homework_assignment_targets set created_at=created_at-interval '1 day' where assignment_id=$1",[daily.id]);
    await db.query("update homework_attempts set practice_day=$2::date-1,completed_day=$2::date-1 where token=$1",[dailyToken,day]);
    await one('hw_daily_roll($1)',dailyToken);
    const rolled=await status(daily,1);
    assert.equal(rolled.practice,day);
    const archived=Object.values(rolled.history)[0];
    assert.ok(archived.done);
    assert.equal(archived.activities[0].answered,3);
    assert.ok(!rolled.items[0].answered);
    await staff();
    const copy=await assign('다시 내기');
    await db.query('insert into homework_reissues values ($1,$2)',[copy.id,once.id]);
    assert.equal((await status(copy,1)).source,revised.title);
    assert.equal((await status(once,0)).followups.length,1);
    await one('hw_set_closed($1,true)',once.id);
    assert.ok((await status(once,2)).closed_at);
    assert.equal(await one('(select count(*)::int from homework_missing_stamps where assignment_id=$1)',once.id),2);
    await db.query('delete from homework_assignments where id=$1',[copy.id]);
    assert.ok(!await status(copy,1));
    assert.equal((await status(once,0)).submitted,revised.submitted);
    console.log('PASS retry grade, daily archive, follow-up, manual close, deletion in rollback');
  }finally{await db.exec('rollback');}
  await db.exec('set role anon');
  await assert.rejects(load(),/permission denied/);
  await staff();
  console.log('Teacher calendar SQL passed',rows.length);
}
