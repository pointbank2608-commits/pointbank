import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const ownId = randomUUID();
const otherId = randomUUID();
const contact = (marketing_sms, mobile = '+821012345678') => ({
  traffic_visit: 'kept', teacher_contact_v1: { mobile, marketing_sms },
});
const signup = (id, metadata) => db.query('insert into auth.users values ($1,$2)', [id, JSON.stringify(metadata)]);
try {
  await db.exec(`create schema auth;
    create role anon; create role authenticated;
    create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;`);
  await signup(randomUUID(), {});
  await db.exec(readFileSync(new URL('../../../supabase/186b_teacher_signup_contact.sql', import.meta.url), 'utf8'));
  await signup(ownId, contact(false));
  await signup(otherId, contact(true));
  await signup(randomUUID(), {});
  await assert.rejects(signup(randomUUID(), contact('true')), /Invalid teacher contact/);
  await assert.rejects(signup(randomUUID(), contact(true, '+821012')), /check constraint/);
  const { rows: [user] } = await db.query('select raw_user_meta_data from auth.users where id=$1', [ownId]);
  assert.deepEqual(user.raw_user_meta_data, { traffic_visit: 'kept' });
  await db.exec('set role anon');
  await assert.rejects(db.exec('select * from public.teacher_signup_contacts'), /permission denied/);
  await db.exec('set role authenticated');
  await db.query("select set_config('test.uid',$1,false)", [ownId]);
  const read = async () => (await db.query('select user_id, marketing_sms from public.teacher_signup_contacts')).rows;
  assert.deepEqual(await read(), [{ user_id: ownId, marketing_sms: false }]);
  await db.exec('select public.set_my_teacher_sms_consent(true)');
  assert.equal((await read())[0].marketing_sms, true);
  await db.exec('select public.set_my_teacher_sms_consent(false)');
  assert.equal((await read())[0].marketing_sms, false);
  await assert.rejects(db.exec('update public.teacher_signup_contacts set marketing_sms=true'), /permission denied/);
  await db.exec('reset role');
  await db.query('delete from auth.users where id=$1', [ownId]);
  assert.deepEqual(await read(), [{ user_id: otherId, marketing_sms: true }]);
  console.log('Passed signup, validation, metadata, privacy, withdrawal and account deletion checks.');
} finally {
  await db.close();
}
