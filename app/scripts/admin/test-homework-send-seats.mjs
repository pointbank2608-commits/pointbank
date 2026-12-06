import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {installHomeworkFixture,fixtureIds,sqlRoot} from '../homework/block-fixture.mjs';

const db=new PGlite();
const {a,c,owner,student,otherStudent}=fixtureIds;
const value=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const teacher=randomUUID(),wrong=randomUUID();
const login=id=>value("select set_config('test.user',$1,false)",[id]);
const draft={id:randomUUID(),revision:0,title:'Review verbs',items:[{kind:'quiz',title:'Run',config:{},content:{questions:[{qtype:'text',prompt:'run',correct:'달리다'}]}}]};
const intent=randomUUID();
try {
  await installHomeworkFixture(db);
  await db.exec(`alter table auth.users add column email text, add column email_confirmed_at timestamptz;
    alter table classes add column name text default 'Test class';
    create table profiles(id uuid primary key,academy_id uuid,role text,display_name text);
    create function is_owner() returns boolean language sql stable as $$ select exists(select from public.profiles where id=auth.uid() and role='owner') $$;
    create function is_platform_admin() returns boolean language sql as $$select false$$;
    alter table academies add column plan text,add column plan_status text,add column next_billing_at date,add column trial_ends_at date;
    create table subscription_period_prices(academy_id uuid,due_date date,student_count int,amount_krw int);
    create table billing_history(academy_id uuid,period_start date,period_end date,amount_krw int,status text);
    insert into profiles values('${owner}','${a}','owner','Owner');
    insert into auth.users values('${teacher}','teacher@example.test',now()),('${wrong}','other@example.test',now());`);
  for(const file of ['170_homework_seats','171_student_homework_seats','172_student_seat_checkout','176_homework_send_seats','177_teacher_seat_invites']){
    await db.exec(readFileSync(sqlRoot+'/'+file+'.sql','utf8'));
  }
  const [invite]=await value("select manage_teacher_seat_invites('invite','teacher@example.test')");
  await login(wrong);
  await assert.rejects(value("select accept_teacher_seat_invite($1,'Wrong')",[invite.id]),/invalid_invitation/);
  await login(teacher);
  await value("select accept_teacher_seat_invite($1,'Teacher')",[invite.id]);
  await assert.rejects(value("select manage_teacher_seat_invites('invite','another@example.test')"),/no rows/);
  const roster=[student,randomUUID(),randomUUID(),randomUUID()];
  for(const id of roster.slice(1))await db.query("insert into students(id,class_id,academy_id,name) values($1,$2,$3,'Test')",[id,c,a]);
  const prepare=(id,ids)=>value("select hw_send_with_seats('prepare',$1,$2,$3,$4)",[id,c,ids,draft]);
  const run=(action,id=intent)=>value('select hw_send_with_seats($1,$2)',[action,id]);
  assert.equal(await prepare(intent,roster),null);
  await db.query(`insert into homework_seat_plans(academy_id,period_start,period_end,seats,renewal_seats,reviewer)
    values($1,(now() at time zone 'Asia/Seoul')::date-15,(now() at time zone 'Asia/Seoul')::date+15,2,2,true)`,[a]);
  await db.query('insert into homework_seat_students values($1,$2,1)',[a,student]);
  await assert.rejects(prepare(randomUUID(),[otherStudent]),/roster_changed/);
  const q=await prepare(intent,roster);
  assert.deepEqual([q.held,q.free,q.needed,q.todayTotal,q.nextTotal],[1,1,2,4900,29500]);
  assert.equal((await run('request')).state,'requested');
  const checkout=(payer,qty,total,next,id=intent)=>value(`select (open_homework_seat_order($1,$2,$3,$4,$5,
    (now() at time zone 'Asia/Seoul')::date+15,'test','test',null,$6)).id`,[a,payer,qty,total,next,id]);
  await assert.rejects(checkout(teacher,2,4900,29500),/owner_required/);
  await login(owner);
  assert.equal(await value('select count(*)::int from hw_seat_dispatch_inbox() where not mine'),1);
  await assert.rejects(run('send'),/not_authorized/);
  await assert.rejects(checkout(owner,3,7350,34400),/quote_changed/);
  const order=await checkout(owner,2,4900,29500);
  assert.equal(await checkout(owner,2,4900,29500),order);
  for(let i=0;i<2;i++)assert.equal(await value("select settle_homework_seat_order($1,'paid')",[order]),'applied');
  assert.equal((await run('finish_paid')).state,'ready');
  assert.equal(await value('select count(*)::int from homework_assignments'),0);
  await login(teacher);
  const sent=await run('send');
  assert.deepEqual(await run('send'),sent);
  assert.equal(await value('select target_count from homework_assignments where id=$1',[sent.result.id]),4);
  assert.equal(await value('select count(*)::int from homework_seat_students'),4);
  // A prepaid vacancy and then a new owner purchase both publish the exact saved draft.
  await login(owner);
  await db.query('delete from homework_seat_students where student_id=$1',[roster[1]]);
  assert.ok((await prepare(randomUUID(),roster)).result.id);
  const extra=randomUUID(),own=randomUUID();
  await db.query("insert into students(id,class_id,academy_id,name) values($1,$2,$3,'Extra')",[extra,c,a]);
  assert.equal((await prepare(own,[extra])).needed,1);
  const cancelled=await checkout(owner,1,2450,34400,own);
  await value("select settle_homework_seat_order($1,'failed')",[cancelled]);
  await assert.rejects(run('finish_paid',own),/payment_not_confirmed/);
  const paid=await checkout(owner,1,2450,34400,own);
  await value("select settle_homework_seat_order($1,'paid')",[paid]);
  const ownSent=await run('finish_paid',own);
  assert.deepEqual(await run('finish_paid',own),ownSent);
  assert.equal(await value('select student_id from homework_assignment_targets where assignment_id=$1',[ownSent.result.id]),extra);
  console.log('PASS invitations, tenant checks, free seats, shortage-only pricing, teacher requests, owner checkout, cancellation and idempotent publication.');
} finally {await db.close();}
