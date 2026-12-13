// Standalone, ephemeral PostgreSQL fixture. No production credentials or network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { materialDatabase } from './material-fixture.mjs';
import { fixtureIds } from './block-fixture.mjs';

const { db, students: [a,b] } = await materialDatabase();
const sql = name => readFileSync(new URL('../../../supabase/'+name, import.meta.url), 'utf8');
const scalar = async (statement, args=[]) => Object.values((await db.query(statement,args)).rows[0])[0];
try {
  const parentSchema = sql('133_parent_portal.sql');
  for (const name of ['parent_accounts','parent_sessions']) {
    const start = parentSchema.indexOf('create table public.'+name+' (');
    await db.exec(parentSchema.slice(start,parentSchema.indexOf(');',start)+2));
  }
  const resolver = parentSchema.indexOf('create function public.parent_resolve(');
  await db.exec(parentSchema.slice(resolver,parentSchema.indexOf('$$;',resolver)+3));
  await db.exec('alter table parent_accounts add column login_key bytea;');
  await db.exec(sql('196_homework_speech_preference.sql'));
  const auth=sql('135_parent_login_updates.sql');
  await db.exec(`create table private_config(key text,value text);
    insert into private_config values('guardian_phone_key','test-only');
    create table parent_login_failures(fail_key bytea, failed_at timestamptz default now());`);
  await db.exec(auth.slice(auth.indexOf('create function public.parent_login_key'),auth.indexOf('$$;')+3));
  await db.exec(sql('199_homework_guardian_speech.sql'));
  const login = sid => scalar('insert into student_sessions(student_id) values($1) returning token',[sid]);
  const first=await login(a.id), other=await login(b.id), second=await login(a.id);
  const hw=await scalar("insert into homework_assignments(academy_id,class_id,code) values($1,$2,'802491') returning id",[fixtureIds.a,fixtureIds.c]);
  const attempt=await scalar('insert into homework_attempts(assignment_id,student_id) values($1,$2) returning token',[hw,a.id]);
  await db.query("insert into parent_accounts(student_id,contact_enc,phone_last4,login_key) values($1,'test','0000',parent_login_key('Guardian','01000000000'))",[a.id]);
  const secret = '9'.repeat(64);
  await db.query("insert into parent_sessions(student_id,secret_hash) values($1,extensions.digest($2,'sha256'))",[a.id,secret]);
  const student=(token,choice=null,homework=null)=>scalar('select student_speech_preference($1,$2,$3)',[token,homework,choice]);
  const guardian=(choice=null,tk=secret)=>scalar('select parent_speech_preference($1,$2)',[tk,choice]);
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from homework_speech_preferences'),/permission denied/);
  await assert.rejects(db.query("select homework_speech_setting($1,'enabled')",[a.id]),/permission denied/);
  const unset={choice:'unset',guardian_allowed:false,setup_seen:false};
  assert.deepEqual(await student(first),unset);
  assert.deepEqual(await student(other,'unset'),{...unset,setup_seen:true});
  assert.deepEqual(await student(first,'enabled'),{choice:'enabled',guardian_allowed:false,setup_seen:true});
  assert.deepEqual(await student(second,'unset'),await student(first));
  await assert.rejects(guardian('enabled','0'.repeat(64)),/expired/);
  await assert.rejects(student(other,'enabled',attempt),/expired/);
  await assert.rejects(student(first,'bogus'),/violates check constraint/);
  const authorized={choice:'enabled',guardian_allowed:true,setup_seen:true};
  assert.deepEqual(await guardian('enabled'),authorized);
  assert.deepEqual(await student(second,null,attempt),authorized);
  assert.equal((await student(first,'recording_only')).choice,'recording_only');
  assert.equal((await student(second)).choice,'recording_only');
  await guardian('recording_only');
  assert.equal((await guardian('enabled')).choice,'recording_only');
  await guardian('recording_only');
  const verify=(token,phone='01000000000',v=1)=>scalar('select student_confirm_guardian_speech($1,null,$2,$3,$4)',[token,'Guardian',phone,v]);
  assert.equal((await verify(first,'01012340000')).error,'bad_login');
  assert.equal((await verify(other)).error,'bad_login');
  assert.equal((await verify(first,'01000000000',2)).error,'bad_login');
  assert.equal((await student(first)).guardian_allowed,false);
  assert.deepEqual(await verify(first),{...authorized,choice:'recording_only'});
  assert.equal((await guardian()).guardian_allowed,true);
  assert.equal((await student(other)).guardian_allowed,false);
  await guardian('recording_only');
  assert.equal((await student(second,'enabled')).guardian_allowed,false);
  assert.equal((await student(other)).choice,'unset');
  await guardian('enabled');
  await db.exec("reset role; update parent_accounts set login_key='b'; delete from student_sessions; set role anon;");
  assert.equal((await guardian()).guardian_allowed,false);
  await assert.rejects(student(first),/expired/);
  console.log('PASS SQL speech settings: RLS, token identity, account isolation, versioned consent, opt-out, revocation, relogin and stale dismissal');
} finally {
  await db.close();
}
