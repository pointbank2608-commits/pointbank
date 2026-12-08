import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db=new PGlite();
const value=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const report=()=>value('select admin_traffic_overview(7)');
const visitor=randomUUID(), a=randomUUID(), testing=randomUUID(), owner=randomUUID();
const visit=randomUUID(), second=randomUUID(), noDemo=randomUUID(), noPlayUser=randomUUID();
const official=readFileSync(new URL('../../../supabase/183_traffic_overview.sql',import.meta.url),'utf8');
try {
  await db.exec(`create schema auth; create schema cron; create role anon; create role authenticated;
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create function is_platform_admin() returns boolean language sql as $$select current_setting('test.admin',true)='yes'$$;
    create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
    create table auth.users(id uuid primary key,created_at timestamptz default now(),email_confirmed_at timestamptz,last_sign_in_at timestamptz,raw_user_meta_data jsonb);
    create table academies(id uuid primary key,is_test boolean); create table profiles(id uuid primary key,academy_id uuid,role text);
    create table game_templates(created_by uuid,items jsonb,name text,config jsonb);`);
  await db.exec(official);
  await db.query('insert into academies values($1,false),($2,true)',[a,testing]);
  await db.exec('set role anon');
  await assert.rejects(value('select count(*) from traffic_visits'),/permission denied/);
  const ping=(id,browser,s,demo=false,surface='landing')=>value('select record_traffic_visit($1,$2,$3,$4,$5,$6)',[id,browser,surface,s,demo,'naver']);
  await ping(visit,visitor,0);await ping(visit,visitor,4,true);await ping(visit,visitor,2);
  await ping(second,visitor,2);await ping(noDemo,randomUUID(),6);
  await assert.rejects(report(),/permission denied/);
  await db.exec('reset role');
  assert.equal(await value('select seconds from traffic_visits where id=$1',[visit]),4);
  async function signup(id,ref,academy,confirmed=true) {
    await db.query(`insert into auth.users(id,email_confirmed_at,last_sign_in_at,raw_user_meta_data)
      values($1,case when $2 then now() end,now(),$3)`,[id,confirmed,JSON.stringify({traffic_visit:ref})]);
    await db.query("insert into profiles values($1,$2,'owner')",[id,academy]);
  }
  await signup(owner,visit,a);await signup(noPlayUser,noDemo,a);await signup(randomUUID(),visit,testing);
  await signup(randomUUID(),visit,a,false);
  await db.query("select set_config('test.uid',$1,false)",[owner]);
  await db.exec('set role authenticated');
  await assert.rejects(report(),/permission denied|insufficient_privilege/);
  await ping(randomUUID(),owner,8,false,'member');
  await db.exec('reset role');
  await db.query('insert into game_templates(created_by,automatic_starter) values($1,true)',[owner]);
  assert.equal(await value('select first_game_at from traffic_signups where user_id=$1',[owner]),null);
  await db.exec("update game_templates set name='My first game'");
  await db.query('insert into game_templates(created_by) values($1),($1)',[owner]);
  const first=await value('select first_game_at from traffic_signups where user_id=$1',[owner]);
  assert.ok(first);
  await db.exec('delete from game_templates');
  await db.exec("set test.admin='yes'");
  let r=await report();
  assert.deepEqual(r.funnel,[2,1,1,1]);
  assert.deepEqual([r.visitors,r.signups,r.active,r.landingSeconds,r.memberSeconds],[2,2,1,4,8]);
  assert.deepEqual(r.sources,{naver:2});assert.equal(r.trend.length,7);
  assert.equal(r.trend[0].visitors,null);
  assert.equal(r.trend.at(-1).visitors,2);
  // A real signup before a later demo and a revisit from another browser are not conversions.
  await ping(noDemo,randomUUID(),6,true);
  assert.deepEqual((await report()).funnel,r.funnel);
  await db.query('update traffic_visits set demo_at=now() where id=$1',[noDemo]);
  r=await report();assert.deepEqual(r.funnel,[2,2,1,1]);
  await db.query("update auth.users set last_sign_in_at=now()-interval '2 days' where id<>$1",[owner]);
  assert.equal((await report()).logins,1);
  console.log('PASS browser deduplication, foreground time snapshots, ordered conversion, signup/login separation, first save persistence, source counts and admin permissions.');
} finally { await db.close(); }
