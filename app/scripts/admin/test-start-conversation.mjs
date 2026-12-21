// 임시 PostgreSQL에서 실제 문의 정책과 트리거를 적용하고 계정을 바꿔 가며 검증한다.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_FILES } from './files.mjs';
import { makeDb, as, SUPABASE_DIR } from './lib.mjs';

const db = await makeDb([...ALL_FILES, '210_admin_start_conversation.sql']);
const [academy, other, admin, owner, teacher, student, ticket] = Array.from({ length: 7 }, () => randomUUID());
const query = async (sql, params = []) => (await db.query(sql, params)).rows;
const start = async (recipient = teacher, id = ticket, body = ' Hello ', school = academy) =>
  (await query('select public.admin_start_conversation($1,$2,$3,$4,$5) as id',
    [school, recipient, id, ' Greeting ', body]))[0].id;
const state = async () => (await query(
  'select user_id, subject, admin_started, user_unread, admin_unread, admin_state from public.support_tickets where id=$1', [ticket]))[0];
const reply = () => query("insert into public.support_messages(ticket_id,sender,body) values ($1,'user','Thanks')", [ticket]);

try {
  const base = readFileSync(join(SUPABASE_DIR, '031_support_notices_admin.sql'), 'utf8');
  const policies = base.slice(base.indexOf('alter table public.support_tickets enable row level security;'),
    base.indexOf('create or replace function public.support_message_touch()'));
  assert.ok(policies.includes('support_messages_admin'));
  await db.exec(policies);
  await query("insert into public.academies(id,name) values ($1,'A'),($2,'B')", [academy, other]);
  for (const [id, role] of [[admin,'admin'], [teacher,'teacher'], [owner,'owner'], [student,'student']]) {
    await query('insert into auth.users(id,email) values ($1,$2)', [id, role + '@example.org']);
    await query('insert into public.profiles(id,academy_id,role,display_name) values ($1,$2,$3,$3)',
      [id, id === admin ? null : academy, role]);
  }
  await db.exec('grant usage on schema auth to authenticated; grant select,insert,update on public.support_tickets,public.support_messages to authenticated; set role authenticated');
  await as(db, owner);
  await assert.rejects(start(), /admin_required/);
  await assert.rejects(query("insert into public.support_tickets(subject,admin_started) values ('spoof',true)"), /invalid_conversation_origin/);
  await as(db, admin);
  await assert.rejects(start(student), /invalid_recipient/);
  await assert.rejects(start(teacher, ticket, 'Hi', other), /invalid_recipient/);
  await assert.rejects(start(teacher, ticket, '\n '), /invalid_message/);
  assert.equal(await start(), ticket);
  assert.equal(await start(), ticket);
  await assert.rejects(start(owner), /conversation_exists/);
  assert.deepEqual(await query('select sender,body,author_id from public.support_messages'), [
    { sender: 'admin', body: 'Hello', author_id: admin },
  ]);
  await as(db, owner);
  assert.equal(await state(), undefined);
  assert.deepEqual(await query('select * from public.support_messages'), []);
  await assert.rejects(reply(), /row-level security/);
  await as(db, teacher);
  assert.deepEqual(await state(), { user_id: teacher, subject: 'Greeting', admin_started: true,
    user_unread: true, admin_unread: false, admin_state: 'waiting_customer' });
  assert.deepEqual(await query('select body from public.support_messages'), [{body:'Hello'}]);
  await assert.rejects(query('update public.support_tickets set admin_started=false'), /invalid_conversation_origin/);
  await query('update public.support_tickets set user_unread=false where id=$1', [ticket]);
  assert.equal((await state()).user_unread, false);
  await reply();
  await as(db, admin);
  assert.equal((await state()).admin_unread, true);
  assert.equal((await state()).admin_state, 'new');
  assert.equal((await query("select body from public.support_messages where sender='user'"))[0].body, 'Thanks');
  await db.exec('reset role');
  assert.deepEqual(await query("select detail from public.admin_actions where action='conversation_started'"),
    [{detail: {ticket_id:ticket, recipient_id:teacher}}]);
  await db.exec('set role authenticated');
  const ownerTicket = await start(owner, randomUUID());
  await as(db, owner);
  assert.deepEqual(await query('select id from public.support_tickets'), [{id:ownerTicket}]);
  assert.equal((await query("insert into public.support_tickets(subject) values ('Question') returning admin_started"))[0].admin_started, false);
  console.log('PASS: admin only, recipient isolation, retry, unread state, replies, audit, ordinary inquiries');
} catch (error) {
  console.error(error.message, error.detail, error.stack?.split('\n').slice(1, 3));
  process.exitCode = 1;
} finally {
  await db.close();
}
