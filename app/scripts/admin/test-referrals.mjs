// Run against PGlite only. No external accounts, emails or payments.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeDb, as, SUPABASE_DIR } from './lib.mjs';
import { ALL_FILES } from './files.mjs';

const db=await makeDb(ALL_FILES);
const file=name=>readFileSync(join(SUPABASE_DIR,name+'.sql'),'utf8');
const q=async(sql,...args)=>(await db.query(sql,args)).rows[0];
const admin=randomUUID(), owner=randomUUID(), source=randomUUID(), visitor=randomUUID();
const summary=async()=> (await q('select public.my_referral() as info')).info;
const report=async()=> (await q('select public.admin_referral_report(7) as info')).info;
async function signup(phone,code,viaLink=false) {
  const uid=randomUUID();
  await as(db,null);
  await q('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',uid,uid+'@example.org',
    {teacher_contact_v1:{mobile:phone,marketing_sms:false},referral_code:code,referral_visitor:viaLink?visitor:null});
  return uid;
}
async function onboard(uid) {
  await as(db,uid);
  const a=await q("insert into public.academies(name) values('new') returning id,trial_ends_at-(now() at time zone 'Asia/Seoul')::date+1 as days");
  await q("insert into public.profiles(id,academy_id,role,display_name) values($1,$2,'owner','new')",uid,a.id);
  return a;
}
async function pay(a,id,status='success',amount=9900,due='2027-01-01') {
  return q("insert into public.billing_history(academy_id,period_start,period_end,student_count,amount_krw,status,portone_payment_id) values ($1,$2::date,$2::date+31,0,$3,$4,$5) returning *",a,due,amount,status,id);
}
async function cancel(pid) {
  await q("insert into public.payment_events(webhook_id,payment_id,event_type,event_ts) values ($1,$2,'Transaction.Cancelled',now())",randomUUID(),pid);
}
try {
  await db.exec(`
    alter table auth.users add column raw_user_meta_data jsonb;
    create schema if not exists cron;
    create or replace function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
    alter table public.academies alter column trial_ends_at set default ((now() at time zone 'Asia/Seoul')::date + 13);
    create table public.game_templates(created_by uuid, automatic_starter boolean default false,items jsonb,name text,config jsonb);
  `);
  await db.exec(file('186b_teacher_signup_contact'));
  await db.exec(`
    alter table public.students add column if not exists archived_at timestamptz;
    create table public.academy_billing_keys(academy_id uuid primary key);
    create table public.homework_seat_plans(academy_id uuid primary key, tier text, teacher_seats integer default 0,
      seats integer default 0,renewal_seats integer default 0,reviewer boolean default false,period_start date,
      period_end date,awaiting_first_charge boolean default true,ai_pages integer default 0);
    create table public.homework_seat_students(academy_id uuid,slot integer);
  `);
  const pricing=file('146_student_pricing_scan');
  await db.exec(pricing.slice(pricing.indexOf('alter table public.academy_billing_keys'),pricing.indexOf('create function public.activate_student_subscription')));
  await db.exec(pricing.slice(pricing.indexOf('create function public.subscription_period_quote'),pricing.indexOf('create function public.confirm_student_price_limit')));
  await db.exec(file('169_billing_price_breakdown'));
  const tier=file('180_subscription_tiers');
  await db.exec(tier.slice(tier.indexOf('create function public.teacher_monthly_price'),tier.indexOf('-- Authenticated callers')));
  await db.exec(tier.slice(tier.indexOf('create or replace function public.freeze_homework_seat_renewal'),tier.indexOf('create table public.subscription_tier_consents')));
  await db.exec(tier.slice(tier.indexOf('create function public.snapshot_tier_price'),tier.indexOf('-- Only the extraction')));
  await db.exec(`
    create trigger freeze_seat_price before insert on public.subscription_period_prices for each row execute function public.freeze_homework_seat_renewal();
    create trigger advance_seat_period after insert on public.billing_history for each row execute function public.advance_homework_seat_period();
  `);
  await db.exec(file('212_referral_program'));
  await db.exec(file('213_referral_reports'));
  await db.exec(file('214_referral_renewals'));
  await q("insert into auth.users(id,email) values ($1,'admin@example.org'),($2,'owner@example.org')",admin,owner);
  await q("insert into public.academies(id,name) values ($1,'source')",source);
  await q("insert into public.profiles(id,academy_id,role,display_name) values ($1,null,'admin','admin'),($2,$3,'owner','owner')",admin,owner,source);
  await q("insert into public.teacher_signup_contacts(user_id,mobile) values ($1,'+821000000000')",owner);
  await as(db,owner);
  const {code}=await summary();
  assert.match(code,/^[A-F0-9]{10}$/);
  assert.equal((await summary()).code,code);
  await assert.rejects(report(),/admin_required/);
  await db.exec('set role anon');
  await assert.rejects(q('select * from public.referral_ledger'),/permission denied/);
  await assert.rejects(summary(),/permission denied/);
  for(let i=0;i<2;i++) assert.equal((await q('select public.check_referral($1,$2) ok',code.toLowerCase(),visitor)).ok,true);
  await db.exec('reset role');
  await assert.rejects(signup('+821000000000',code),/referral_existing_mobile/);
  await assert.rejects(signup('+821000000001','wrong'),/invalid_referral/);
  const plain=await onboard(await signup('+821000000001'));
  assert.equal(plain.days,14);
  const invited=await signup('+821000000002',code);
  await q("insert into public.profiles(id,academy_id,role,display_name) values ($1,$2,'teacher','staff')",invited,source);
  assert.equal(await q('select 1 from public.referral_signups where user_id=$1',invited),undefined);
  await as(db,invited);
  await db.exec('set role authenticated');
  await assert.rejects(q('select * from public.referral_ledger'),/permission denied/);
  await assert.rejects(report(),/admin_required/);
  const staff=await summary();
  assert.notEqual(staff.code,code);
  assert.equal(staff.balance,null);
  assert.equal(staff.entries,null);
  await db.exec('reset role');
  const uid=await signup('+821000000003',code,true);
  assert.deepEqual((await q('select raw_user_meta_data from auth.users where id=$1',uid)).raw_user_meta_data,{});
  await q("update auth.users set raw_user_meta_data='{}' where id=$1",uid);
  const referred=await onboard(uid);
  assert.equal(referred.days,21);
  assert.equal((await summary()).bonus,true);
  await q("insert into public.game_templates(created_by,automatic_starter) values($1,true)",uid);
  assert.equal((await q("select first_game_at from public.referral_signups where user_id=$1",uid)).first_game_at,null);
  await q("update public.game_templates set name='edited' where created_by=$1",uid);
  await as(db,owner);
  await pay(referred.id,'failed','failed');
  await pay(plain.id,'organic');
  assert.equal((await summary()).balance,0);
  await pay(referred.id,'first');
  await pay(referred.id,'renewal','success',9900,'2027-02-01');
  assert.equal((await summary()).balance,5000);
  await as(db,admin);
  const row=(await report()).rows[0];
  assert.deepEqual([row.visitors,row.linked,row.joined,row.games,row.paid,row.earned,row.revenue],[1,1,1,1,1,5000,9900]);
  await cancel('first'); await cancel('first');
  assert.equal((await report()).ledger.balance,0);
  const second=await onboard(await signup('+821000000004',code));
  await cancel('early'); await pay(second.id,'early');
  await as(db,admin);
  assert.equal((await report()).ledger.balance,0);
  assert.equal((await report()).rows[0].cancelled,2);
  const test=await onboard(await signup('+821000000007',code));
  await as(db,admin);
  await q('update public.academies set is_test=true where id=$1',test.id);
  await pay(test.id,'test-first');
  await q('update public.academies set is_test=false where id=$1',test.id);
  await pay(test.id,'test-renewal','success',9900,'2027-02-01');
  assert.equal((await report()).ledger.balance,0);
  console.log('PASS: restricted access, links, phone reuse, new academy vs invited teacher, trials, first game, rewards, cancellations, reporting');
  for(const no of [5,6]){
    const a=await onboard(await signup('+82100000000'+no,code));
    await pay(a.id,'p'+no);
  }
  await as(db,owner);
  assert.equal((await summary()).balance,10000);
  await q("update public.academies set next_billing_at='2027-01-01',plan='paid' where id=$1",source);
  await q("insert into public.academy_billing_keys(academy_id) values($1)",source);
  await q("insert into public.homework_seat_plans(academy_id,tier,period_end) values ($1,'pro','2027-01-01')",source);
  const quote=()=>q("select * from public.subscription_period_quote($1,'2027-01-01')",source);
  assert.equal((await quote()).amount_krw,9900);
  await pay(source,null,'failed',9900);
  assert.equal((await summary()).balance,10000);
  assert.equal((await quote()).amount_krw,9900);
  const invoice=await pay(source,'scheduled','success',9900);
  assert.equal(invoice.referral_credit_krw,5000);
  assert.equal(invoice.base_amount_krw,14900);
  assert.equal((await summary()).balance,5000);
  assert.equal((await q('select ai_pages from public.homework_seat_plans where academy_id=$1',source)).ai_pages,200);
  await as(db,admin);
  assert.equal((await q('select * from public.admin_billing_history($1) where status=\'success\'',source)).referral_credit_krw,5000);
  assert.equal((await report()).ledger.spent,5000);
  await cancel('scheduled'); await cancel('scheduled');
  assert.equal((await report()).ledger.spent,0);
  await as(db,owner);
  assert.equal((await summary()).balance,10000);
  console.log('PASS: scheduled discounts, frozen retry, carry-over, tariff, seats, AI allowance and full refund restoration');
} catch(e) {
  console.error(e.message,e.detail,e.where,e.stack?.split('\n').slice(1,5));
  process.exitCode=1;
} finally { await db.close(); }
