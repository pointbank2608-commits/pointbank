import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const readFunction = (path) => readFileSync(new URL(`../../../supabase/functions/${path}`, import.meta.url), 'utf8');
const source = readFunction('_shared/portoneCharge.ts').replace(/^export /gm, '') + '\n' +
  readFunction('register-billing-key/index.ts').replace(/^import .*;\r?$/gm, '');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
const today = '2026-11-16';
class TestDate extends Date {
  static now() { return Date.parse(`${today}T05:00:00Z`); }
}

function fixture({ plan = 'free', trialEnds = today, nextBilling = null, role = 'owner', extraTeachers = 0, studentCount = 3, issuedChannel = 'expected-channel' } = {}) {
  const writes = [];
  const charges = [];
  let handler;
  const tables = {
    profiles: { academy_id: 'academy-1', role },
    academy_billing_keys: { student_price_limit: null },
    academies: { plan, trial_ends_at: trialEnds, next_billing_at: nextBilling },
  };
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'owner-1' } } }) },
    from: (name) => ({
      select: () => ({ eq: () => ({
        single: async () => ({ data: tables[name] }),
        maybeSingle: async () => ({ data: tables[name] }),
        eq: async () => ({count:extraTeachers}),
        is: async () => ({ count: 64 }),
      }) }),
      upsert: async (values) => { writes.push([name, values]); return {}; },
      insert: async (values) => { writes.push([name, values]); return {}; },
    }),
    rpc: async (name, values) => {
      if (name === 'homework_subscription_quote') {
        assert.equal(values.p_academy, 'academy-1');
        return {data:{studentCount,teacherCount:1+extraTeachers,
          amountKrw:(values.p_tier==='pro'?14900:9900)*(1+extraTeachers)+4900*studentCount}};
      }
      writes.push([name, values]); return { data: true };
    },
  };

  runInNewContext(outputText, {
    createClient: () => client,
    Date: TestDate, Response, TextEncoder, crypto,
    Deno: {
      env: { get: (name) => name === 'PORTONE_CHANNEL_KEY' ? 'expected-channel' : 'test' },
      serve: (fn) => { handler = fn; },
    },
    fetch: async (url, options) => {
      if (url.includes('/billing-keys/')) {
        return Response.json({ status: 'ISSUED', channels: [{ key: issuedChannel }] });
      }
      assert.match(url, /\/sub_[a-f0-9]{36}\/billing-key$/);
      charges.push(JSON.parse(options.body));
      return Response.json({ payment: {} });
    },
  });
  const call = async (body, status = 200) => {
    const response = await handler(new Request('http://local/register-billing-key', { method: 'POST', body: JSON.stringify(body) }));
    assert.equal(response.status, status);
    return response.json();
  };
  return { call, writes, charges };
}

const activeTrial = fixture();
const duringTrial = await activeTrial.call({ action: 'quote',tier:'standard' });
assert.equal(duringTrial.firstChargeOn, '2026-11-17');
assert.equal(duringTrial.amountKrw, 24600);
assert.equal(duringTrial.chargeNow, false);
await activeTrial.call({ billingKey: 'old-client' }, 400);
await activeTrial.call({ action: 'change-card', billingKey: 'old-client' }, 400);
await activeTrial.call({ ...duringTrial, action: 'start-subscription', pricingVersion: 'homework_seats_v2', billingKey: 'test', amountKrw: 10890 }, 409);
await activeTrial.call({ ...duringTrial, action: 'start-subscription', pricingVersion: 'homework_seats_v2', billingKey: 'test', firstChargeOn: today }, 409);
assert.equal(activeTrial.writes.length, 0);
assert.equal(activeTrial.charges.length, 0);
await activeTrial.call({action:'start-subscription',pricingVersion:'per_student_v1',billingKey:'test',amountKrw:24600,firstChargeOn:duringTrial.firstChargeOn},409);
const scheduled = await activeTrial.call({ ...duringTrial, action: 'start-subscription', pricingVersion: 'homework_seats_v2', billingKey: 'test' });
assert.equal(scheduled.scheduled, '2026-11-17');
assert.equal(activeTrial.charges.length, 0);
assert.equal(activeTrial.writes[0][1].p_paid_payment_id, null);

const wrongChannel = fixture({ issuedChannel: 'other-channel' });
await wrongChannel.call({ ...duringTrial, action: 'start-subscription', pricingVersion: 'homework_seats_v2', billingKey: 'test' }, 400);
assert.equal(wrongChannel.writes.length, 0);
assert.equal(wrongChannel.charges.length, 0);

const expired = fixture({ trialEnds: '2026-11-15' });
const immediate = await expired.call({ action: 'quote',tier:'standard' });
assert.equal(immediate.firstChargeOn, today);
assert.equal(immediate.chargeNow, true);
const started = await expired.call({ ...immediate, action: 'start-subscription', pricingVersion: 'homework_seats_v2', billingKey: 'test' });
assert.equal(started.scheduled, null);
assert.equal(expired.charges[0].amount.total, 24600);
assert.equal(expired.charges[0].channelKey, 'expected-channel');
assert.equal(expired.writes[0][1].p_next_charge_on, '2026-12-16');

assert.equal(activeTrial.writes[0][1].p_student_count, 3);
for (const [studentCount, monthlyTotal] of [[0, 9900], [1, 14800], [2, 19700], [10, 58900]]) {
  const account = fixture({ studentCount });
  const quote = await account.call({ action: 'quote',tier:'standard' });
  assert.equal(quote.amountKrw, monthlyTotal);
  const result = await account.call({ ...quote, action: 'start-subscription', pricingVersion: 'homework_seats_v2', billingKey: 'test' });
  assert.equal(result.scheduled, '2026-11-17');
  assert.equal(account.writes[0][1].p_student_count, studentCount);
  assert.equal(account.writes[0][1].p_amount_krw, monthlyTotal);
  assert.equal(account.charges.length, 0);
}
// A manual grant with 64 attendance records, no homework students, no subscription.
const granted=fixture({plan:'paid',studentCount:0});
const base=await granted.call({action:'quote',tier:'standard'});
assert.equal(base.amountKrw,9900);
assert.equal(base.studentCount,0);
await granted.call({...base,action:'start-subscription',billingKey:'test',pricingVersion:'tier_seats_v1'},409);
assert.equal(granted.charges.length,0);
const paid = fixture({ plan: 'paid', nextBilling: '2026-12-16' });
assert.equal((await paid.call({ action: 'quote' })).amountKrw, 9900);
await paid.call({ action: 'change-card', billingKey: 'test' });
assert.equal(paid.writes[0][0], 'academy_billing_keys');
assert.equal(paid.charges.length, 0);
await fixture({ role: 'teacher' }).call({ action: 'quote' }, 400);
console.log('PASS: trial quote, missing/changed consent, scheduled and immediate subscriptions, card-only change, owner authorization');

for (const [tier,unit] of [['standard',9900],['pro',14900]]) {
  const client=fixture({extraTeachers:1,studentCount:1});
  const quote=await client.call({action:'quote',tier});
  assert.equal(quote.amountKrw,unit*2+4900);
  const start={...quote,action:'start-subscription',billingKey:'test',pricingVersion:'homework_seats_v2'};
  await client.call({...start,teacherCount:1},409);
  await client.call(start);
  assert.equal(client.charges.length,0);
  assert.equal(client.writes[0][0],'activate_tier_subscription');
  assert.equal(client.writes[0][1].p_tier,tier);
}
console.log('PASS Standard and Pro signup with teachers, consent recheck and no trial-day charge.');

// Exercise the same payment lookup used by both the return page and PortOne webhook.
const seatSource=readFunction('_shared/seatPayment.ts').replace(/^import .*;\r?$/gm,'').replace(/^export /gm,'');
const js=ts.transpileModule(seatSource,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const order={id:'one',academy_id:'academy',store_id:'store',channel_key:'general',total:4950,status:'pending'};
const payment={id:'hs_one',storeId:'store',channel:{key:'general'},method:{type:'PaymentMethodCard'},status:'PAID',currency:'KRW',amount:{total:4950}};
const service={
  from:()=>({select:()=>({eq:()=>({single:async()=>({data:order})})})}),
  rpc:async(_,args)=>({data:args.p_result}),
};
const reconcile=runInNewContext(js+';reconcileSeatPayment',{
  Deno:{env:{get:()=> 'test'}},fetch:async()=>Response.json(payment),
});
assert.equal(await reconcile(service,'one','academy'),'paid');
payment.channel.key='recurring';
assert.equal(await reconcile(service,'one','academy'),'needs_review');
payment.channel.key='general'; payment.amount.total=4900;
assert.equal(await reconcile(service,'one','academy'),'needs_review');
payment.status='FAILED';
assert.equal(await reconcile(service,'one','academy'),'failed');
console.log('PASS ordinary card payment lookup, channel and amount verification.');
