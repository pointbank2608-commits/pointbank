import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeDb, as, SUPABASE_DIR } from './lib.mjs';

const db = await makeDb([]);
const admin = '10000000-0000-4000-8000-000000000001';
const owner = '10000000-0000-4000-8000-000000000002';
const academy = '10000000-0000-4000-8000-000000000003';
const other = '10000000-0000-4000-8000-000000000004';
try {
  await db.exec(`
    create table public.subscription_period_prices (academy_id uuid, due_date date, student_count integer, amount_krw integer);
    create table public.student_pricing_consents (academy_id uuid, effective_on date, student_limit integer, maximum_krw integer);
    insert into auth.users(id,email) values ('${admin}','admin@example.test'),('${owner}','owner@example.test');
    insert into public.academies(id,name) values ('${academy}','Academy'),('${other}','Other');
    insert into public.profiles(id,academy_id,role,display_name) values
      ('${admin}',null,'admin','Admin'),('${owner}','${academy}','owner','Owner');
    insert into public.subscription_period_prices values ('${academy}','2026-11-01',12,49100);
    insert into public.billing_history(academy_id,period_start,period_end,student_count,amount_krw,status) values
      ('${academy}','2026-10-01','2026-11-01',10,9900,'success'),
      ('${academy}','2026-11-01','2026-12-01',12,49100,'success'),
      ('${academy}','2026-09-01','2026-10-01',10,58900,'success'),
      ('${other}','2026-10-01','2026-11-01',1,12345,'failed');
  `);
  await db.exec(readFileSync(join(SUPABASE_DIR, '169_billing_price_breakdown.sql'), 'utf8'));
  const rows = (await db.query('select * from public.billing_history order by amount_krw')).rows;
  assert.equal(rows.find(row => row.amount_krw === 9900).billed_student_count, 0);
  const capped = rows.find(row => row.amount_krw === 49100);
  assert.equal(capped.student_count, 12);
  assert.equal(capped.billed_student_count, 8);
  assert.equal(capped.price_snapshot_source, 'reconstructed');
  assert.equal(rows.find(row => row.amount_krw === 58900).base_amount_krw, null);
  assert.equal(rows.find(row => row.amount_krw === 12345).base_amount_krw, null);

  await db.exec(`insert into public.billing_history(academy_id,period_start,period_end,student_count,amount_krw,status) values
    ('${academy}','2026-12-01','2027-01-01',5,34400,'success'),
    ('${academy}','2026-12-01','2027-01-01',5,34400,'failed'),
    ('${academy}','2026-12-01','2027-01-01',1,58900,'failed');`);
  const fresh = (await db.query("select * from public.billing_history where period_start='2026-12-01' and amount_krw=34400")).rows;
  assert.equal(fresh.length, 2);
  for (const row of fresh) {
    assert.equal(row.billed_student_count, 5);
    assert.equal(row.price_snapshot_source, 'recorded');
    assert.equal(row.base_amount_krw + row.student_unit_amount_krw * row.billed_student_count, row.amount_krw);
  }
  assert.equal((await db.query("select base_amount_krw from public.billing_history where period_start='2026-12-01' and amount_krw=58900")).rows[0].base_amount_krw, null);
  await db.exec(`insert into public.students(academy_id,name) values ('${academy}','Added later')`);
  assert.equal((await db.query('select billed_student_count from public.billing_history where id=$1',[fresh[0].id])).rows[0].billed_student_count,5);
  await assert.rejects(db.query('update public.billing_history set base_amount_krw=100 where id=$1',[fresh[0].id]), /billing_price_breakdown_valid/);

  await as(db, owner);
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select * from public.admin_billing_history()'), /admin_required/);
  await as(db, admin);
  const invoices = (await db.query('select * from public.admin_billing_history($1)',[academy])).rows;
  assert.equal(invoices.length,6);
  assert(invoices.every(row => row.academy_id === academy && row.owner_accounts === 'owner@example.test'));
  assert.equal((await db.query('select * from public.admin_billing_history(null,1)')).rows.length,0);
  await db.exec('reset role; set role anon');
  await assert.rejects(db.query('select * from public.admin_billing_history()'), /permission denied/);
  console.log('Billing breakdown snapshots, old records, capped pricing, failed payments and admin access passed');
} finally {
  await db.close();
}
