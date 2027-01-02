import assert from 'node:assert/strict';
import {randomUUID as id} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const value=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const read=name=>readFileSync(new URL('../../../supabase/'+name+'.sql',import.meta.url),'utf8');
const time=hours=>new Date(Date.parse('2027-01-02T16:13:35+09:00')+hours*3600000).toISOString();
const report=(hour,days=7)=>value('select homepage_conversion_counts($1,$2)',[days,time(hour)]);
try {
  await db.exec(`create schema auth;create schema cron;create role anon;create role authenticated;
    create function is_platform_admin() returns boolean language sql as $$select current_setting('test.admin',true)='yes'$$;
    create function auth.uid() returns uuid language sql as $$select null::uuid$$;
    create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
    create function cron.unschedule(text) returns boolean language sql as $$select true$$;
    create table auth.users(id uuid primary key,email text,created_at timestamptz,email_confirmed_at timestamptz,last_sign_in_at timestamptz,raw_user_meta_data jsonb);
    create table academies(id uuid primary key,is_test boolean);
    create table profiles(id uuid primary key,academy_id uuid,role text);
    create table game_templates(created_by uuid,items jsonb,name text,config jsonb);
    create table billing_history(id uuid default gen_random_uuid(),academy_id uuid,billed_at timestamptz,amount_krw integer,status text,portone_payment_id text);
    create table payment_events(payment_id text,event_type text,received_at timestamptz);`);
  await db.exec(read('183_traffic_overview'));
  await db.exec("update traffic_collection set started_at='2026-12-08'");
  // Freeze the public wrapper and job clock to test archival after the source window closes.
  await db.exec(read('224_homepage_conversion').replaceAll('now()', "current_setting('test.at')::timestamptz"));
  await db.query("select set_config('test.at',$1,false)",[time(2)]);
  const rpc=()=>value('select admin_homepage_conversion(7)');
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role);
    await assert.rejects(rpc(),/permission denied|insufficient_privilege/);
    await assert.rejects(report(2),/permission denied/);
    await assert.rejects(value('select * from homepage_conversion_archive'),/permission denied/);
    await assert.rejects(value('select archive_homepage_conversion()'),/permission denied/);
    await db.exec('reset role');
  }
  await assert.rejects(report(1,30),/invalid_period/);
  await assert.rejects(report(24*84),/history_incomplete/);
  assert.deepEqual((await report(2)).after,{});
  async function visitor(hour,{browser=id(),source='instagram',role='owner',signup=0.1,confirmed=true,test=false,qa=false,first=340,cancel=false}={}){
    const visit=id(),user=id(),academy=id(),payment=id();
    await db.query('insert into traffic_visits(id,visitor,source,started_at,last_seen) values($1,$2,$3,$4,$5)',[visit,browser,source,time(hour),time(hour+1)]);
    if(signup===null)return browser;
    await db.query('insert into academies values($1,$2)',[academy,test]);
    await db.query('insert into profiles values($1,$2,$3)',[user,academy,role]);
    await db.query('insert into auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data) values($1,$2,$3,$4,$5)',
      [user,qa?'pointbank2608+guestqatest@gmail.com':'fake@example.invalid',time(hour+signup),confirmed?time(hour+signup):null,JSON.stringify({traffic_visit:visit})]);
    await db.query(`insert into billing_history(academy_id,billed_at,amount_krw,status,portone_payment_id) values
      ($1,$2,10000,'success',$3),($1,$4,0,'success','free'),($1,$4,5000,'failed','failed'),($1,$4,5000,'success','')`,
      [academy,time(hour+first),payment,time(hour+0.2)]);
    if(cancel){
      await db.query("insert into payment_events values($1,'Transaction.Cancelled',$2)",[payment,time(hour+first+1)]);
      await db.query("insert into billing_history(academy_id,billed_at,amount_krw,status,portone_payment_id) values($1,$2,5000,'success','renewal')",[academy,time(hour+first+2)]);
    }
    return browser;
  }
  await visitor(-168);
  await visitor(-167,{signup:null});
  const browser=await visitor(0,{signup:null,source:'youtube'});
  await visitor(1,{browser});
  await visitor(1.5,{browser});
  await visitor(2,{qa:true});
  await visitor(3,{test:true});
  await visitor(4,{cancel:true});
  await visitor(5,{role:'teacher'});
  await visitor(6,{confirmed:false});
  await visitor(7,{first:720});
  await visitor(8,{signup:2});
  await visitor(9,{first:-1});
  await visitor(10,{first:0.3});
  await visitor(168);
  await db.exec("set test.admin='yes'; set role authenticated");
  const early=await rpc();
  assert.deepEqual([early.after.all.visits,early.after.all.signups,early.after.all.visits24,early.before.all.visits24],[1,1,0,0]);
  assert.equal(early.after.youtube.signups,1);
  await db.exec('reset role');
  const one=await report(24);
  assert.equal(one.after.all.visits24,1);
  assert.equal(one.before.all.visits24,1);
  assert.equal(one.after.all.paid30,0);
  assert.equal(one.after.all.paid,1);
  const final=await report(24*37);
  assert.deepEqual(final.after.all,{visits:8,signups:6,paid:2,visits24:8,signups24:6,visits30:8,signups30:6,paid30:2});
  assert.equal(final.before.all.paid30,1);
  assert.equal(final.after.youtube.paid30,1);
  assert.equal((await report(24*51,21)).after.all.visits,9);
  assert.doesNotMatch(JSON.stringify(final),/@|[a-f0-9]{8}-[a-f0-9]{4}-/);
  await db.query("select set_config('test.at',$1,false)",[time(24*37)]);
  await db.exec('select archive_homepage_conversion()');
  assert.equal(await value('select count(*) from homepage_conversion_archive'),1);
  await db.query("select set_config('test.at',$1,false)",[time(24*51)]);
  await db.exec('select archive_homepage_conversion()');
  assert.equal(await value('select count(*) from homepage_conversion_archive'),3);
  await db.exec('delete from traffic_visits; set role authenticated');
  assert.deepEqual(await rpc(),{...final,archived:true});
  console.log('OK: roles, visit attribution, duplicates, timing, channel, QA, first charge, cancellation, archival');
} finally {await db.close();}
