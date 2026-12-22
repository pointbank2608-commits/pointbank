import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixtureIds} from './block-fixture.mjs';
import {credit} from './watch-day-fixture.mjs';

// Used only in the local, disposable material-server after its existing calendar regression.
export async function checkIssueDays(db,server,students){
 const {c}=fixtureIds;
 const val=async (sql,...params)=>(await db.query('select '+sql+' v',params)).rows[0].v;
 const uuid=()=>crypto.randomUUID();
 const load=async()=>val("hw_teacher_schedule($1,$2::date-8,$2::date+8)",c,today);
 const today=await val("(now() at time zone 'Asia/Seoul')::date::text");
 const before=await load();
 await db.exec(`
   alter table parent_push_queue add column if not exists next_at timestamptz default now(),
     add column if not exists created_at timestamptz default now(),add column if not exists done boolean default false,
     add column if not exists tries int default 0;
   create function test_issue_push() returns trigger language plpgsql as $$
     begin insert into parent_push_queue(source,assignment_id,event) values('online',new.assignment_id,'published'); return new; end $$;
   create trigger test_issue_push after insert on homework_assignment_targets for each row execute function test_issue_push();
 `);
 await db.exec(readFileSync(new URL('../../../supabase/216_homework_issue_days.sql',import.meta.url),'utf8'));
 for(const file of ['217_homework_video_history','218_fixed_word_schedule'])
   await db.exec(readFileSync(new URL('../../../supabase/'+file+'.sql',import.meta.url),'utf8'));
 assert.deepEqual(await load(),before);
 const {withViewGoal}=await server.ssrLoadModule('/src/lib/homework/blocks.ts');
 const {issueSettings,issueCount,weekday,week}=await server.ssrLoadModule('/src/lib/homework/issueSchedule.ts');
 const {buildMaterialPlan}=await server.ssrLoadModule('/src/lib/homework/materialPlan.ts');
 const {schedule}=await server.ssrLoadModule('/src/lib/homework/teacherSchedule.ts');
 const example={start:'2026-12-22',end:'2026-12-28',weekdays:[1,2,3,4,5]};
 assert.equal(issueCount(example),5);
 assert.equal(issueCount({...example,weekdays:[1,3,5]}),3);
 const ref={totalViews:8,dailyCap:2};
 assert.match(issueSettings(ref,false,'2026-12-24',example.start,1,false).issue,/최대 6회/);
 assert.ok(!issueSettings(ref,false,'2026-12-25',example.start,1,false).issue);
 assert.ok(!issueSettings(ref,false,'2026-12-24',example.start,0,false).issue);
 assert.ok(issueSettings({...example,weekdays:[]},true,'',example.start,0,false).dayError);
 assert.ok(issueSettings({...example,end:example.start,weekdays:[3]},true,'',example.start,0,false).dayError);
 const day=n=>new Date(Date.parse(today)+86400000*n).toISOString().slice(0,10);
 const segment={kind:'scene',id:'clip',name:'Lesson',cards:[],scene:{videoUrl:'https://youtu.be/abcdefghijk',start:134,end:234,lines:[]}};
 const scene=buildMaterialPlan(segment,{activities:['watch']},[]).items[0];
 const videos=buildMaterialPlan({...segment,scene:undefined,youtubeVideos:['https://youtu.be/abcdefghijl','https://youtu.be/abcdefghijm']},{activities:['watch']},[]).items;
 const items=[scene,...videos].map(it=>withViewGoal(it,2,2));
 assert.equal(items[0].config.block.start,134);
 assert.ok(items.every(i=>i.config.targetViews===2&&i.config.watchDailyMax===2));
 const student=students[0];
 const session=(await val("student_login_by_phone($1,'01000000000','issue-days')",student.name)).token;
 const home=async title=>(await val('student_home($1)',session)).homework.find(e=>e.title===title);
 const send=(title,spec,activities=items)=>{
   const draft={id:uuid(),revision:0,title,template:false,items:activities,...(spec&&{issueDays:spec,dailySchedule:'deadline'})};
   const request=uuid();
   return ()=>val('hw_assign_draft($1,$2,$3,$4,$5)',c,JSON.stringify(draft),[student.id],(spec?.end??day(6))+'T23:59:59.999+09:00',request);
 };
 const open=async issue=>(await val('student_open_homework($1,$2)',session,issue.code)).token;
 const skip={start:day(1),end:day(7),weekdays:[weekday(day(2))]};
 const pending=await send('future',skip)();
 assert.equal(await home('future'),undefined);
 assert.equal(await val("(select (next_at at time zone 'Asia/Seoul')::date::text from parent_push_queue where assignment_id=$1 and event='published')",pending.id),day(2));
 await assert.rejects(open(pending),/not_issue_day/);
 const future=await val('hw_publication($1)',pending.id);
 assert.deepEqual(future.issueDays,skip);
 assert.equal(new Date(future.due).toISOString().slice(0,10),day(2));
 await assert.rejects(send('empty',{...skip,weekdays:[]})(),/invalid_issue_days/);
 await assert.rejects(send('no day',{...skip,end:day(1)})(),/no_issue_days/);
 const spec={start:today,end:day(7),weekdays:[weekday(today),weekday(day(2))].sort()};
 const again=send('test daily',spec);
 const active=await again();
 assert.equal((await again()).id,active.id);
 assert.ok(await home('test daily'));
 assert.equal((await load()).filter(r=>r.id===active.id).length,1);
 const token=await open(active);
 const state=await val('hw_state($1)',token);
 assert.equal(state.items.length,3);
 assert.equal(state.items[0].config.watchSegment,true);
 const staff=()=>db.exec('reset role');
 const mark=async (id,key)=>{await credit(db,token,id,key);await staff();};
 for(const item of state.items){
   const key=uuid();
   await mark(item.id,key);
   await mark(item.id,key);
   await mark(item.id,uuid());
 }
 assert.equal(await val('(select count(*)::int from homework_watch_stamps where assignment_id=$1)',active.id),6);
 assert.equal((await val('hw_finish($1)',token)).today_done,true);
 assert.ok((await home('test daily')).daily.done);
 const rows=(await load()).filter(r=>r.id===active.id);
 assert.ok(rows[0].items.every(i=>i.views.length===2));
 assert.deepEqual(rows[0].issueDays,spec);
 const days=week.map(d=>day(d-1));
 const {byDay}=schedule(rows,days,Date.parse(day(6)+'T12:00:00+09:00'));
 assert.deepEqual(days.filter(d=>byDay.get(d).size),[today,day(2)]);
 assert.equal(byDay.get(today).get(student.id).state,'done');
 assert.equal(byDay.get(day(2)).get(student.id).state,'missing');
 // Move the completed fixture round two days back, with a day off in between.
 const earlier={...spec,start:day(-2),weekdays:[weekday(day(-2)),weekday(today)]};
 await db.query("update homework_assignments set settings=jsonb_set(settings,'{issueDays}',$1::jsonb),created_at=now()-interval '2 days' where id=$2",[JSON.stringify(earlier),active.id]);
 await db.query("update homework_assignment_targets set created_at=now()-interval '2 days' where assignment_id=$1",[active.id]);
 await db.query("update homework_attempts set practice_day=$1,completed_day=$1 where assignment_id=$2",[day(-2),active.id]);
 const next=await val('hw_daily_roll($1)',token);
 assert.notEqual(next,token);
 assert.equal(await val('hw_daily_roll($1)',next),next);
 const stamps=await val('hw_student_daily_calendar($1,$2,$3)',student.id,day(-2),today);
 assert.deepEqual(stamps.filter(s=>s.title==='test daily').map(s=>[s.day,s.kind]),[[day(-2),'done']]);
 const fresh=await val('hw_state($1)',next);
 assert.equal(fresh.items.length,3);
 await db.query("update homework_assignments set due_at=$1 where id=$2",[today+'T23:59:59.999+09:00',active.id]);
 for(const item of fresh.items){
   for(let i=0;i<2;i++){await credit(db,next,item.id,uuid());await staff();}
 }
 await val('hw_finish($1)',next);
 assert.equal(await val('(select count(*)::int from homework_watch_stamps where assignment_id=$1)',active.id),12);
 assert.ok(await val('(select finished_at is not null from homework_attempts where assignment_id=$1)',active.id));
 await db.exec('begin');
 try{
   const pair=await send('YouTube 2 x 3',undefined,videos.map(it=>withViewGoal(it,3,3)))();
   const history=await val('hw_youtube_history()');
   assert.deepEqual(history.map(h=>h.id).filter(id=>['abcdefghijk','abcdefghijl','abcdefghijm'].includes(id)).sort(),['abcdefghijl','abcdefghijm']);
   const pairToken=await open(pair);
   const pairState=await val('hw_state($1)',pairToken);
   assert.deepEqual(pairState.items.map(i=>i.content.videoId),['abcdefghijl','abcdefghijm']);
   for(const item of pairState.items){
     for(let i=0;i<3;i++){await credit(db,pairToken,item.id,uuid());await staff();}
   }
   assert.equal(await val('(select count(*)::int from homework_watch_stamps where assignment_id=$1)',pair.id),6);
   assert.deepEqual((await load()).find(r=>r.id===pair.id).items.map(i=>i.views.length),[3,3]);
   console.log('PASS 217/218 history, playlist order, two videos x three views and stamps');
 }finally{await db.exec('rollback')}
 console.log('PASS 216: existing records, weekend, chosen days, no eligible days, access, retries, multi-video, watch credits, teacher schedule');
}