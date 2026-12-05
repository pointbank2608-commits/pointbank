import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDb, as, SUPABASE_DIR } from './lib.mjs';

const db=await makeDb([]);
await db.exec(`create function public.is_owner() returns boolean language sql stable as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='owner') $$;
  alter table students add column archived_at timestamptz;
  create table subscription_period_prices(academy_id uuid,due_date date,student_count int,amount_krw int, primary key(academy_id,due_date));
  create table homework_assignment_targets(student_id uuid);
`);
await db.exec(readFileSync(SUPABASE_DIR+'/170_homework_seats.sql','utf8'));
const academy='00000000-0000-4000-8000-000000000001';
const owner='00000000-0000-4000-8000-000000000002';
const student='00000000-0000-4000-8000-000000000003';
const other='00000000-0000-4000-8000-000000000004';
const today="(now() at time zone 'Asia/Seoul')::date";
const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
// Reproduce a reduction booked by the previous version with a hole at slot 2.
const oldPlan=await scalar("insert into academies(name) values('existing plan') returning id");
await db.query(`insert into homework_seat_plans(academy_id,period_start,period_end,seats,renewal_seats,reviewer)
  values($1,${today}-10,${today}+20,5,4,true)`,[oldPlan]);
const oldMembers=[];
for(const slot of [1,3,4,5]){
  const member=await scalar("insert into students(academy_id,name) values($1,$2) returning id",[oldPlan,'existing '+slot]);
  oldMembers.push(member);
  await db.query('insert into homework_seat_students values($1,$2,$3)',[oldPlan,member,slot]);
}
await db.exec(readFileSync(SUPABASE_DIR+'/171_student_homework_seats.sql','utf8'));
assert.deepEqual((await db.query('select student_id from homework_seat_students where academy_id=$1 and slot<=4',[oldPlan])).rows.map(r=>r.student_id).sort(),oldMembers.sort());
await db.query('delete from academies where id=$1',[oldPlan]);
await db.exec(`insert into academies(id,name,plan,next_billing_at) values('${academy}','seats','paid',${today}+15),('${other}','legacy','paid',${today}+15);
insert into auth.users(id) values('${owner}');insert into profiles(id,academy_id,role,display_name) values('${owner}','${academy}','owner','reviewer');
insert into students(id,academy_id,name) values('${student}','${academy}','sample');
insert into homework_seat_plans(academy_id,period_start,period_end,consent_by,consent_at) values('${academy}',${today}-15,${today}+15,'${owner}',now());`);
await as(db,owner);
const open=(total=2450)=>scalar(`select (open_homework_seat_order($1,$2,1,$3,14800,${today}+15,'one-time','store')).id`,[academy,owner,total]);
const settle=(id,result)=>scalar('select settle_homework_seat_order($1,$2)',[id,result]);
await assert.rejects(open(1),/quote_changed/);
const cancelled=await open();
assert.equal(await settle(cancelled,'failed'),'failed');
assert.equal(await scalar('select seats from homework_seat_plans'),0);
const id=await open();
assert.equal(await open(),id);
assert.equal(await settle(id,'paid'),'applied');
assert.equal(await settle(id,'paid'),'applied');
assert.equal(await scalar('select seats from homework_seat_plans'),1);
assert.equal(await settle(cancelled,'paid'),'needs_review');
await assert.rejects(db.query('insert into homework_assignment_targets values($1)',[student]),/숙제/);
await db.query("select manage_homework_seats('assign',$1,null)",[student]);
await db.query('insert into homework_assignment_targets values($1)',[student]);
await assert.rejects(db.query("select manage_homework_seats('renewal',null,0)"),/seat_in_use/);
assert.equal(await scalar('select count(*)::int from homework_seat_students'),1);
await db.query("select manage_homework_seats('release',$1,null)",[student]);
await db.query("select manage_homework_seats('renewal',null,0)");
await assert.rejects(db.query("select manage_homework_seats('assign',$1,null)",[student]),/seat_terms_changed/);
await db.query("select manage_homework_seats('assign_period',$1,null)",[student]);
assert.equal(await scalar('select seats from homework_seat_plans'),1);
await db.exec(`insert into subscription_period_prices values('${academy}',${today}+15,9,54000),('${other}',${today}+15,9,54000);`);
assert.equal(await scalar('select amount_krw from subscription_period_prices where academy_id=$1',[academy]),9900);
assert.equal(await scalar('select amount_krw from subscription_period_prices where academy_id=$1',[other]),54000);
await db.exec(`insert into billing_history(academy_id,period_start,period_end,amount_krw,status) values('${academy}',${today}+15,${today}+46,9900,'success');`);
assert.equal(await scalar('select seats from homework_seat_plans'),0);
assert.equal(await scalar('select count(*)::int from homework_seat_students'),0);

// A middle seat is vacated, another is transferred, and one prepaid seat expires.
await db.query(`update homework_seat_plans set period_start=${today}-15,period_end=${today}+15,seats=5,renewal_seats=5`);
await db.exec('delete from subscription_period_prices');
const ids=[student];
for(let i=1;i<=6;i++) ids.push(await scalar("insert into students(academy_id,name) values($1,$2) returning id",[academy,'student '+i]));
for(const id of ids.slice(0,5)) await db.query("select manage_homework_seats('assign',$1,null)",[id]);
const withdraw=(id,action,target,slot,renewal)=>db.query(`select change_roster_homework_seat($6,$1,$2,$3,$4,$5,${today}+15)`,[id,action,target,slot,renewal,academy]);
const roster=()=>scalar('select homework_seat_roster()');
assert.equal((await roster()).students.length,7);
const outsider=await scalar("insert into students(academy_id,name) values($1,'outside') returning id",[other]);
await assert.rejects(withdraw(ids[1],'transfer',outsider,2,5),/seat_unavailable/);
await assert.rejects(withdraw(ids[1],'transfer',ids[2],2,5),/unique/);
assert.equal(await scalar('select archived_at from students where id=$1',[ids[1]]),null);
await withdraw(ids[1],'reduce',null,2,5);
assert.equal(await scalar('select slot from homework_seat_students where student_id=$1',[ids[4]]),2);
assert.equal((await roster()).plan.renewal_seats,4);
assert.equal((await roster()).plan.seats,5);
await assert.rejects(withdraw(ids[1],'reduce',null,2,5),/seat_terms_changed/);
await assert.rejects(withdraw(ids[1],'reduce',null,2,4),/student_inactive/);
await db.query('insert into homework_assignment_targets values($1)',[ids[2]]);
await withdraw(ids[2],'transfer',ids[5],3,4);
assert.equal(await scalar('select slot from homework_seat_students where student_id=$1',[ids[5]]),3);
assert.equal(await scalar('select count(*)::int from homework_assignment_targets where student_id=$1',[ids[2]]),1);
assert.equal(await scalar('select count(*)::int from homework_assignment_targets where student_id=$1',[ids[5]]),0);
await withdraw(ids[0],'keep',null,1,4);
await withdraw(null,'reduce_empty',null,null,4);
await assert.rejects(withdraw(null,'reduce_empty',null,null,4),/seat_terms_changed/);
await db.query("select manage_homework_seats('assign_period',$1,null)",[ids[6]]);
await db.exec(`insert into subscription_period_prices values('${academy}',${today}+15,0,0)`);
await assert.rejects(withdraw(ids[3],'reduce',null,1,3),/pending_checkout/);
assert.equal((await roster()).students.some(s=>s.id===ids[3] && s.slot===1),true);
await db.exec(`insert into billing_history(academy_id,period_start,period_end,amount_krw,status)
  values('${academy}',${today}+15,${today}+46,24600,'success')`);
const survivors=(await roster()).students.filter(s=>s.slot!==null).map(s=>s.id).sort();
assert.deepEqual(survivors,[ids[3],ids[4],ids[5]].sort());
for(const id of survivors) await db.query('insert into homework_assignment_targets values($1)',[id]);
await assert.rejects(db.query('insert into homework_assignment_targets values($1)',[ids[6]]),/숙제/);
await as(db,null);
await assert.rejects(withdraw(ids[5],'keep',null,3,3),/no rows/);
assert.equal(await scalar("select has_function_privilege('authenticated','public.settle_homework_seat_order(uuid,text)','EXECUTE')"),false);
for (const days of [28,29,30,31]) {
  assert.equal(await scalar(`select homework_seat_quote(row($1,date '2026-02-01',date '2026-02-01'+$2::int,0,0,true,null,null)::homework_seat_plans,1,date '2026-02-01'+$2::int-1)`,[academy,days]),Math.round(4900/days));
}
await db.close();
console.log('Seat billing checks passed (quote, cancellation, duplicate, late payment, assignment, decrease, renewal, legacy isolation, privileges, month lengths).');
