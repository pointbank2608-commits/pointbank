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
  await db.exec(`alter table academies add column plan_source text,add column plan_started_at timestamptz,
    add column plan_expires_at timestamptz,add column billing_cycle_day int,add column billing_failure_count int;
    create table academy_billing_keys(academy_id uuid primary key,billing_key text,customer_uid text,updated_at timestamptz);
    alter table billing_history add column student_count int,add column portone_payment_id text,
      add column base_amount_krw int,add column student_unit_amount_krw int,add column billed_student_count int,add column price_snapshot_source text;`);
  for(const migration of ['119_monthly_subscription','180_subscription_tiers']){
    await db.exec(readFileSync(sqlRoot+'/'+migration+'.sql','utf8'));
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

  for(const [tier,unit,pages] of [['standard',9900,20],['pro',14900,200]]){
    const aid=randomUUID(),payer=randomUUID(),member=randomUUID(),pupil=randomUUID();
    const day="(now() at time zone 'Asia/Seoul')::date";
    await db.query("insert into academies(id,plan) values($1,'free')",[aid]);
    await db.query("insert into profiles values($1,$2,'owner','Owner')",[payer,aid]);
    assert.equal(await value(`select activate_tier_subscription($1,'test',${day}+1,${day}+1,0,$2,null,$3,1,$4)`,[aid,unit,tier,payer]),true);
    assert.equal(await value('select count(*)::int from billing_history where academy_id=$1',[aid]),0);
    await assert.rejects(value(`select open_teacher_seat_order($1,$2,1,$3,$4,${day}+1,'general','store',$5)`,[aid,payer,unit,unit*2,pages]),/quote_changed/);
    // Simulate a successful renewal and then move the cycle to its midpoint.
    await db.query(`insert into billing_history(academy_id,period_start,period_end,amount_krw,status,student_count)
      values($1,${day}+1,${day}+31,$2,'success',0)`,[aid,unit]);
    await db.query(`update homework_seat_plans set period_start=${day}-15,period_end=${day}+15 where academy_id=$1`,[aid]);
    await db.query(`update academies set next_billing_at=${day}+15 where id=$1`,[aid]);
    const open=(qty,amount,next,grant)=>value(`select (open_teacher_seat_order($1,$2,$3,$4,$5,${day}+15,'general','store',$6)).id`,[aid,payer,qty,amount,next,grant]);
    const teacherInsert=()=>db.query("insert into profiles values($1,$2,'teacher','Teacher')",[member,aid]);
    const studentInsert=()=>db.query("insert into students(id,academy_id,name) values($1,$2,'Student')",[pupil,aid]);
    await assert.rejects(teacherInsert(),/선생님 자리/);
    await assert.rejects(studentInsert(),/paid_student_seat_required/);
    await assert.rejects(open(1,unit,unit*2,pages),/quote_changed/);
    const failed=await open(1,unit/2,unit*2,pages/2);
    assert.equal(await value("select settle_homework_seat_order($1,'failed')",[failed]),'failed');
    const order=await open(1,unit/2,unit*2,pages/2);
    assert.equal(await open(1,unit/2,unit*2,pages/2),order);
    for(let i=0;i<2;i++) assert.equal(await value("select settle_homework_seat_order($1,'paid')",[order]),'applied');
    await teacherInsert();
    const registration=()=>value(`select (open_registration_seat_order($1,$2,1,2450,$3,${day}+15,'general','store')).id`,[aid,payer,unit*2+4900]);
    const studentOrder=await registration();
    for(let i=0;i<2;i++) assert.equal(await value("select settle_homework_seat_order($1,'paid')",[studentOrder]),'applied');
    await assert.rejects(registration(),/roster_changed/);
    await studentInsert();
    assert.equal(await value('select count(*)::int from homework_seat_students where student_id=$1',[pupil]),1);
    assert.equal(await value('select ai_pages from homework_seat_plans where academy_id=$1',[aid]),pages*1.5);
    await db.query('update homework_seat_plans set ai_pages=6 where academy_id=$1',[aid]);
    const request=randomUUID();
    assert.equal(await value('select reserve_vocab_pages($1,$2,6)',[aid,request]),true);
    assert.equal(await value('select reserve_vocab_pages($1,$2,1)',[aid,randomUUID()]),false);
    await value('select finish_vocab_scan($1,2)',[request]);
    await value('select finish_vocab_scan($1,0)',[request]);
    assert.equal(await value('select reserve_vocab_pages($1,$2,5)',[aid,randomUUID()]),false);
    assert.equal(await value('select reserve_vocab_pages($1,$2,4)',[aid,randomUUID()]),true);
    assert.equal(await value(`insert into subscription_period_prices values($1,${day}+15,0,9900) returning amount_krw`,[aid]),unit*2+4900);
    await db.query(`insert into billing_history(academy_id,period_start,period_end,amount_krw,status,student_count)
      values($1,${day}+15,${day}+45,$2,'success',1)`,[aid,unit*2+4900]);
    assert.equal(await value('select ai_pages from homework_seat_plans where academy_id=$1',[aid]),pages*2);
  }
  console.log('PASS both tiers: first scheduled charge, daily prices, owner consent, failed and replayed orders, roster, pooled AI quota and renewal.');
} finally {await db.close();}
