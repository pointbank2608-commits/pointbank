// Run from app/ with the PGlite dev dependency from scripts/admin installed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE || '../admin/node_modules/@electric-sql/pglite/dist/index.js')
const lib=ts.transpileModule(readFileSync('src/lib/liveParty.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}})
const {driverGrid}=await import('data:text/javascript;base64,'+Buffer.from(lib.outputText).toString('base64'))
const sql=name=>readFileSync('../supabase/'+name+'.sql','utf8')
const db=new PGlite()
try {
  const init=sql('028_live_quiz_show')
  await db.exec(`
    create schema auth;
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    create table academies(id uuid primary key);
    create table classes(id uuid primary key);
    create table game_templates(id uuid primary key);
    ${init.split('alter table public.live_sessions')[0]}
    ${sql('032_live_quiz_rejoin').split('create or replace function public.live_join')[0]}
    ${init.slice(init.indexOf('create or replace function public.live_submit')).split('revoke all')[0]}
    ${sql('173_live_quiz_picture_labels')}
    ${sql('219_live_race_grid')}
    ${sql('220_live_race_gates')}
    insert into academies values(gen_random_uuid());
    insert into live_sessions(academy_id,code,questions,phase,q_index,q_started_at)
      select id,'123456','${JSON.stringify(Array.from({length:6},(_,i)=>({
        kind:'choice',round:i?'3D 레이싱 · '+i+'/5':'보카 대회 · 1/1',choices:['O','X'],correctIndex:1
      })))}','question',0,now() from academies;
    insert into live_players(session_id,nickname,joined_at)
      select id,'test'||n,now()+n*interval '1 second' from live_sessions,generate_series(1,10) n;
  `)
  const token="(select token from live_players where nickname='test10')"
  const read=async()=> (await db.query('select live_state('+token+') as s')).rows[0].s
  assert.equal((await read()).race,null)
  for(const i of [0,1,2,3,5]) {
    await db.exec(`update live_sessions set phase='question',q_index=${i},q_started_at=now();
      select live_submit(${token},${i},1);`)
    const ask=await read()
    assert.equal(ask.question.correctIndex,undefined)
    if(!i){
      assert.equal(ask.my_answer.correct,null)
      assert.equal(ask.my_answer.points,null)
      assert.equal(ask.score,0)
      continue
    }
    assert.equal(ask.my_answer.correct,true)
    assert(ask.race.pickedMs!=null)
    assert.equal(driverGrid(ask).boost,i===3?5000:4000)
    assert.equal(ask.race.grid.length,10)
    assert.equal(JSON.stringify(ask.race).includes('test'),false)
    assert.deepEqual(Object.keys(ask.race.grid[0]).sort(),['me','rank','score','slot'])
    if(i===1){
      const other="(select token from live_players where nickname='test1')"
      const before=(await db.query('select live_state('+other+') as s')).rows[0].s
      assert(before.race.grid.every(r=>r.score===0 && r.rank===1))
      await db.exec('select live_submit('+other+',1,0)')
      const miss=(await db.query('select live_state('+other+') as s')).rows[0].s
      assert.equal(miss.my_answer.correct,false)
      assert.equal(miss.my_answer.points,0)
      assert.equal(miss.question.correctIndex,undefined)
      assert.equal(driverGrid(miss).boost,0)
      await assert.rejects(db.exec('select live_submit('+other+',1,1)'),/already/)
    }
    const shown=ask,grid=driverGrid(shown)
    assert.equal(grid.me,9)
    assert.equal(grid.place,1)
    assert.equal(grid.players[0].rank,2)
    assert.equal(grid.boost,i===3?5000:4000)
    assert.equal(grid.q,i-1)
    assert.equal(grid.size,5)
    assert.equal(shown.race.streak,i===5?1:i)
    assert.equal(driverGrid({...shown,race:null}).place,null)
  }
  await db.exec("insert into live_players(session_id,nickname,joined_at) select id,'extra',now()-interval '1 hour' from live_sessions")
  assert(driverGrid(await read()).players.every(p=>p.i>=0&&p.i<10))
  console.log('PASS: immediate race boosts, private choices, quiz scores hidden, no retry or wrong boost, missed gates and oversized room')
}finally{await db.close()}
