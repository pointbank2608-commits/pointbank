import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
process.on('uncaughtException',e=>{console.error(JSON.stringify({message:e.message,position:e.position,where:e.where}));process.exit(1);});
const db=new PGlite(),repo=new URL('../../../',import.meta.url);
await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;`);
await db.exec(await fs.readFile(new URL('supabase/142_ttukttak_voca.sql',repo),'utf8'));
const before=JSON.parse(await fs.readFile(process.env.VOCA_BANK_FIXTURE,'utf8')).rows;
const seed=await fs.readFile(process.env.VOCA_SEED_SQL,'utf8');
await db.exec('create table word_bank(id text primary key,origin text,subcategory text,payload jsonb)');
await db.query(`insert into word_bank select x->>'id',x->>'origin',x->>'subcategory',x from jsonb_array_elements($1::jsonb) x`,[JSON.stringify(before)]);
if(process.env.VOCA_SEED_PARTS){
 const files=(await fs.readdir(process.env.VOCA_SEED_PARTS)).filter(f=>f.endsWith('.sql')).sort();
 for(const f of files)await db.exec(await fs.readFile(process.env.VOCA_SEED_PARTS+'/'+f,'utf8'));
}
await db.exec(seed);await db.exec(seed);
assert.equal((await db.query('select count(*)::int n from voca_entries')).rows[0].n,4110);
const after=(await db.query('select * from word_bank')).rows;assert.equal(after.length,before.length);
for(const row of after){const old=before.find(r=>r.id===row.id);assert.deepEqual(row.payload,old);assert.equal(row.subcategory,old.subcategory==='초록 보카 색인'&&old.origin==='classbank'?'뚝딱 보카':old.subcategory);}
assert.equal(after.filter(r=>r.subcategory==='뚝딱 보카').length,2503);
await db.exec(`update voca_entries set card=jsonb_set(card,'{meaning}','"changed version fixture"') where no=1;`);
await assert.rejects(db.exec(seed),/Immutable collection version differs/);await db.exec('rollback');
await db.close();console.log('Seed: 4,110 immutable entries; only 2,503 approved category names changed; all dictionary payloads preserved; safe rerun; changed version rejected');
