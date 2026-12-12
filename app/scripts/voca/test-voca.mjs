import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
process.on('uncaughtException',e=>{console.error(JSON.stringify({message:e.message,position:e.position,where:e.where,detail:e.detail,stack:e.stack?.split('\n').slice(-4)},null,2));process.exit(1);});
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const root=new URL('../../../',import.meta.url);
const read=f=>fs.readFile(new URL(f,root),'utf8');
const sql=await read('supabase/142_ttukttak_voca.sql');
const book=JSON.parse(await read('app/public/voca/ttukttak-v1.json'));
const db=new PGlite();
const A='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
await db.exec(sql);await db.exec(sql);
await db.query('insert into voca_books values($1,$2,$3)',[book.id,book.title,book.version]);
await db.query(`insert into voca_entries select $1,$2,(x->>'no')::int,x from jsonb_array_elements($3::jsonb) x`,[book.id,book.version,JSON.stringify(book.items)]);
const auth=async uid=>db.exec(`reset role;select set_config('test.uid','${uid}',false);set role authenticated;`);
const call=async(name,args=[])=>{const q=`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as value`;return (await db.query(q,args)).rows[0].value;};
const checks=[];const check=(name)=>{checks.push(name);console.log('PASS',name);};
await auth(A);
assert.equal((await call('voca_summary',[book.id])).total,4110);
assert.equal((await call('voca_summary',[book.id])).met,0);
await assert.rejects(db.query('select * from voca_attempts'),/permission denied/);
await db.exec('reset role;set role anon');await assert.rejects(call('voca_summary',[book.id]),/permission denied/);check('private tables and guest RPC denied');
await auth(A);const first=await call('voca_start',[book.id,'all',10]);
assert.equal(first.total,10);assert.equal(first.phase,'question');assert.ok(!JSON.stringify(first.question).includes('solution'));assert.equal(first.card,null);
assert.equal((await call('voca_start',[book.id,'extension',20])).run,first.run);check('4,110 entries; one daily run; hidden answer; no 1,000-word truncation');
await auth(B);await assert.rejects(call('voca_state',[first.run]),/not_found/);await assert.rejects(call('voca_act',[first.run,crypto.randomUUID(),first.revision,'unknown',null]),/not_found/);check('another account cannot read or answer run');
await auth(A);let s=first;const request=crypto.randomUUID();
s=await call('voca_act',[s.run,request,s.revision,'unknown',null]);assert.equal(s.feedback.correct,false);assert.ok(s.card.word);assert.equal(s.phase,'feedback');
assert.equal((await call('voca_act',[first.run,request,first.revision,'unknown',null])).revision,s.revision);
await assert.rejects(call('voca_act',[first.run,request,first.revision,'answer','different']),/request_conflict/);check('unknown, answer reveal, response-loss retry, changed retry rejected');
const old=s;s=await call('voca_act',[s.run,crypto.randomUUID(),s.revision,'continue',null]);
assert.equal(s.position,2);assert.equal((await call('voca_act',[old.run,crypto.randomUUID(),old.revision,'continue',null])).position,2);
s=await call('voca_act',[s.run,crypto.randomUUID(),s.revision,'hint',null]);assert.ok(s.hint);assert.equal(s.helped,true);
await db.exec('reset role');const solution=(await call('voca_question',[s.run])).solution;await auth(A);
s=await call('voca_act',[s.run,crypto.randomUUID(),s.revision,'answer',solution]);assert.equal(s.feedback.correct,true);assert.equal(s.feedback.helped,true);assert.equal(s.feedback.delayed,false);check('hint and same-day correctness do not count as delayed independent recall');
while(s.phase!=='done'){
 if(s.phase==='feedback')s=await call('voca_act',[s.run,crypto.randomUUID(),s.revision,'continue',null]);
 else s=await call('voca_act',[s.run,crypto.randomUUID(),s.revision,'unknown',null]);
}
assert.equal((await call('voca_summary',[book.id])).met,10);check('completion and persisted resume');
await db.exec(`reset role;update voca_runs set day=day-1;update voca_progress set due_at=now()-interval '1 day',last_exposure_at=now()-interval '3 days',stats=jsonb_build_object('meaning',jsonb_build_object('checked_at',now()-interval '3 days'));`);
await auth(A);s=await call('voca_start',[book.id,'all',10]);assert.equal(s.total,20);assert.equal(s.question.mode,'meaning');
await db.exec('reset role');const q=await call('voca_question',[s.run]);await auth(A);
s=await call('voca_act',[s.run,crypto.randomUUID(),s.revision,'answer',q.solution]);assert.ok(s.feedback.delayed);assert.equal((await call('voca_summary',[book.id])).delayed_by_skill.meaning,1);check('review first; skill-specific delayed evidence');
const event={id:crypto.randomUUID(),session:crypto.randomUUID(),position:1,action:'audio',at:new Date().toISOString(),visible_ms:1234,input_recent_ms:100};
await call('voca_sensor_report',[s.run,JSON.stringify([event,event])]);await auth(B);await assert.rejects(call('voca_sensor_report',[s.run,JSON.stringify([event])]),/not_found/);
await auth(A);await assert.rejects(call('voca_sensor_report',[s.run,JSON.stringify([{...event,visible_ms:30001}])]),/bad_event/);check('sensor idempotency, ownership, time bounds');
await db.exec('reset role');assert.equal((await db.query('select count(*)::int as n from voca_events')).rows[0].n,1);
// Exercise every question style with real corpus data; hints retain no solutions in public state.
for(const [mode,key] of [['spell',null],['meaning',null],['listen',null],['usage',null],['pos',null],['synonym','synonyms'],['antonym','antonyms']]){
 const card=book.items.find(c=>!key||c.senses.some(s=>s[key].length));
 await db.query(`update voca_runs set queue=array[$2::int],modes=array[$3::text],position=1,phase='question',helped=false,revision=revision+1 where id=$1`,[s.run,card.no,mode]);
 await auth(A);const v=await call('voca_state',[s.run]);assert.equal(v.question.mode,mode);assert.ok(!Object.hasOwn(v.question,'solution'));assert.equal(v.card,null);
 if(['meaning','pos','synonym','antonym'].includes(mode))assert.equal(v.question.choices.length,4);
 await db.exec('reset role');
}
check('all seven assessment modes expose prompts and choices only');
await auth(A);await call('voca_expose',[book.id,book.version,book.items.find(c=>c.senses.some(s=>s.antonyms.length)).no]);assert.equal((await call('voca_state',[s.run])).helped,true);check('browsing current answer marks help');
await db.close();await fs.mkdir(new URL('tmp/ttukttak-voca-20261212/',root),{recursive:true});await fs.writeFile(new URL('tmp/ttukttak-voca-20261212/sql-checks.json',root),JSON.stringify({passed:checks.length,checks},null,2));
