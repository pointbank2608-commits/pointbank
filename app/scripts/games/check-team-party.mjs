// Run from app/ with the PGlite dev dependency from scripts/admin installed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE || '../admin/node_modules/@electric-sql/pglite/dist/index.js')
const lib=ts.transpileModule(readFileSync('src/lib/liveParty.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}})
const {driverGrid,teamStandings,raceRows,allocateTeams}=await import('data:text/javascript;base64,'+Buffer.from(lib.outputText).toString('base64'))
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
        kind:'choice',round:i?'3D 레이싱 · '+i+'/5 · 아이템전':'보카 대회 · 1/1',choices:['O','X'],correctIndex:1
      })))}','question',0,now() from academies;
    create role authenticated;
    create role anon;
    alter default privileges grant execute on functions to anon;
    create function my_academy_id() returns uuid language sql as 'select id from academies limit 1';
    create function is_staff() returns boolean language sql as 'select true';
    ${init.slice(init.indexOf('create or replace function public.live_host_set')).split('end $$;')[0]}end $$;
    ${sql('221_live_party_teams')}
    update live_sessions set phase='lobby', q_index=-1;
  `)
  await db.exec(sql('222_live_race_clock'))
  await db.exec(sql('223_live_pause_return'))
  const rows=async(sql,params=[])=>(await db.query(sql,params)).rows
  const [permissions]=await rows("select has_function_privilege('anon','live_start_match(uuid,int,jsonb)','EXECUTE') as visitor,has_function_privilege('authenticated','live_start_match(uuid,int,jsonb)','EXECUTE') as host")
  assert.deepEqual(permissions,{visitor:false,host:true})
  const join=n=>rows("select live_join('123456',$1) as joined",['student'+n])
  const state=async p=>(await rows("select live_state($1) s",[p.token]))[0].s
  const start=(i,m)=>rows("select (live_start_match(id,$1,$2)).phase from live_sessions",[i,JSON.stringify(m)])
  const vote=(p,i,a)=>rows("select live_submit($1,$2,$3)",[p.token,i,a])
  for(let i=0;i<32;i++)await join(i)
  await assert.rejects(join(32),/full/)
  const players=await rows('select * from live_players order by joined_at,id')
  const match={mode:'random',teams:allocateTeams(players,7)}
  const solo=ps=>({mode:'solo',teams:Object.fromEntries(ps.map(p=>[p.id,0]))})
  const ranked=teamStandings(players,new Map(),match)
  assert.deepEqual(ranked.map(r=>r.members.length),[5,5,5,5,4,4,4])
  await assert.rejects(start(0,solo(players.slice(1))),/roster_changed/)
  await assert.rejects(start(0,{mode:'random',teams:allocateTeams(players,1)}),/invalid_teams/)
  assert.equal((await start(0,match))[0].phase,'question')
  await assert.rejects(start(0,match),/invalid_start/)
  await assert.rejects(join(32),/finished/)
  await db.exec("update live_presence set last_seen_at=now()-interval '1 minute'")
  await assert.rejects(join(0),/nickname_taken/)
  for(const [i,p] of players.entries())await vote(p,0,i%2)
  assert.equal((await state(players[0])).team.score,0)
  await db.exec("update live_sessions set phase='leaderboard'")
  const answers=await rows('select * from live_answers')
  assert.equal(answers.length,32)
  const table=teamStandings(players,new Map(answers.map(a=>[a.player_id,a.points])),match)
  for(const p of players){
    const s=await state(p)
    const row=table.find(r=>r.members.includes(p))
    assert.deepEqual(s.team,{number:row.number,score:row.score,rank:row.rank,count:7})
    assert.equal(s.party_matches,undefined)
  }
  await assert.rejects(start(1,solo(players)),/too_many_players/)
  const race={mode:'manual',teams:allocateTeams(players,8,false)}
  await start(1,race)
  await vote(players[0],1,1)
  assert.equal((await state(players[8])).team.score,0)
  const me=await state(players[0])
  assert.equal(me.question.round,'3D 레이싱 · 1/5 · 아이템전')
  assert.equal(me.race.grid.length,8)
  assert.equal(driverGrid(me).me,0)
  assert(driverGrid(me).boost>0)
  const track=raceRows(players,await rows('select * from live_answers'),1,1,0,race)
  assert.equal(track.length,8)
  assert.equal(track[0].score,me.team.score)
  assert(me.team.score>0)
  await db.exec("update live_sessions set phase='lobby',q_index=-1,party_matches='{}',questions=questions-'0'::int; delete from live_players where id in(select id from live_players order by joined_at limit 16)")
  const remaining=await rows('select * from live_players')
  await start(0,solo(remaining))
  for(const p of remaining){
    const s=await state(p)
    assert.equal(s.team,null)
    assert.equal(driverGrid(s).players.length,16)
    assert.equal(driverGrid(s).players.at(-1).i,15)
  }
  await db.exec("update live_sessions set phase='lobby',party_matches='{}',questions='[{\"round\":\"보카 대회 · 1/1\"}]';delete from live_players")
  for(let i=0;i<80;i++)await join(i)
  await assert.rejects(join(80),/full/)
  await start(0,solo(await rows('select * from live_players')))
  const again=async (list,villageFirst=false)=>{
    await db.exec("update live_sessions set phase='lobby',q_index=-1,party_matches='{}',held_ms=0,resume_at=null,paused_at=null;delete from live_players")
    await rows("update live_sessions set questions=$1::jsonb",[JSON.stringify(list)])
    await join(1)
    const [p]=await rows('select * from live_players')
    if(villageFirst)await rows("select live_host_set(id,'leaderboard',-1) from live_sessions")
    else await start(0,solo([p]))
    return p
  }
  const advance=i=>rows("select (live_host_set(id,'question',$1)).phase from live_sessions",[i])
  const expire=()=>db.exec("update live_sessions set questions=jsonb_set(questions,array[q_index::text,'raceEndsAt'],'1'::jsonb)")
  // Play every order on one student token, including a village before the
  // first scored question, and a timed race inserting extra questions.
  const {createJiti}=await import('jiti')
  const load=createJiti(import.meta.url,{fsCache:false})
  const {arrangeParty,partyOrder,attachVillage,villageTurn,timeText}=load('../../src/lib/partyVillage.ts')
  const {prepareSeries,gameOf,initialPlan}=load('../../src/lib/liveParty.ts')
  const old=initialPlan.map(o=>({...o,village:true}))
  assert.deepEqual(partyOrder(old),['quiz','race','village'])
  const samples=new Map([['current',[0,1].map(id=>({id:String(id),kind:'choice',prompt:'test'+id,choices:['x','y'],correctIndex:1}))]])
  const village={mode:0,word:[{rows:[['a','b']]}],rounds:1}
  for(const at of [0,1,2])for(const backwards of [true,false])for(const timedRace of [true,false]){
    const order=backwards?['race','quiz']:['quiz','race']
    order.splice(at,0,'village')
    const plan=arrangeParty(initialPlan.map(o=>o.game==='race'&&timedRace?{...o,raceSeconds:60}:o),order)
    assert.deepEqual(partyOrder(JSON.parse(JSON.stringify(plan))),order)
    const list=attachVillage(prepareSeries(plan,samples),plan,village)
    const detail=timeText(list,village).split(' · ')[1]
    assert.deepEqual(detail.split(' / ').map(s=>s.startsWith('영어')?'village':s.startsWith('3D')?'race':'quiz'),order)
    const user=await again(list,at===0)
    const seen=[]
    let st=await state(user)
    if(at===0){
      assert.equal(st.question,null)
      assert(villageTurn(st.phase,st.q_index,st.question))
      seen.push('village')
      await start(0,solo([user]))
    }
    for(let game=0;game<2;game++){
      st=await state(user)
      const kind=gameOf(st.question)
      seen.push(kind)
      await vote(user,st.q_index,1)
      await advance(st.q_index+1)
      st=await state(user)
      assert.equal(gameOf(st.question),kind)
      if(timedRace&&kind==='race')await expire()
      await rows("select live_host_set(id,$1,q_index) from live_sessions",[game?'final':'leaderboard'])
      st=await state(user)
      if(villageTurn(st.phase,st.q_index,st.question))seen.push('village')
      if(!game)await start(st.q_index+1,solo([user]))
    }
    assert.deepEqual(seen,order)
  }
  console.log('PASS: all six game orders, fixed and timed racing, same student token and saved order')
  const gate={round:'3D 레이싱 · 1/1',kind:'choice',seconds:0,prompt:'sun',choices:['해','달'],correctIndex:0}
  const quiz={...gate,round:'보카 대회 · 1/1'}
  const timed={...gate,round:'3D 레이싱 · 시간제 · 아이템전',raceGate:1,raceSeconds:60,racePool:[gate,{...gate,prompt:'moon',correctIndex:1}]}
  const wait=()=>db.exec("update live_sessions set q_started_at=now()-interval '2 hours'")
  const control=async(action,request=null)=>(await rows('select live_party_control(id,$1,$2,q_index,phase) as r from live_sessions',[action,request]))[0].r
  assert.equal((await rows("select has_function_privilege('anon','live_party_control(uuid,text,uuid,int,text)','EXECUTE') as allowed"))[0].allowed,false)
  for(const [q,village] of [[timed,false],[quiz,false],[quiz,true]]){
    const seat=await again([q],village)
    await assert.rejects(join(2),/finished/)
    const before=await state(seat)
    const paused=await control('pause')
    assert(paused.paused_at)
    assert((await state(seat)).paused_at)
    await assert.rejects(vote(seat,0,0),/paused/)
    await assert.rejects(advance(1),/paused/)
    await db.exec("update live_presence set active_at=now()-interval '14 seconds';update live_sessions set paused_at=now()-interval '20 seconds'")
    assert.deepEqual((await control('status')).offline,[seat.id])
    assert.equal((await rows('select live_ping($1) as paused',[seat.token]))[0].paused,true)
    assert.deepEqual((await control('status')).offline,[])
    const resumed=await control('resume')
    assert(resumed.session.held_ms>=23000)
    assert.equal((await rows('select live_ping($1) as paused',[seat.token]))[0].paused,false)
    if(q===timed)assert.equal(resumed.session.questions[0].raceEndsAt-before.question.raceEndsAt,resumed.session.held_ms)
    await assert.rejects(vote(seat,0,0),/paused/)
    await db.exec("update live_sessions set resume_at=now()-interval '1 second', q_started_at=now()-interval '1 second'")
    if(!village)await vote(seat,0,0)
    const saved=await state(seat)
    if(!village){
      await control('pause')
      await db.exec("update live_sessions set paused_at=now()-interval '2 minutes'")
      await control('resume')
      const after=await state(seat)
      assert.equal(after.race?.pickedMs,saved.race?.pickedMs)
      assert.deepEqual(after.my_answer,saved.my_answer)
    }
    const requestSeat=async()=>(await rows("select live_return_request('123456','student1') r"))[0].r
    const claim=async k=>(await rows('select live_return_claim($1) r',[k]))[0].r
    const cancelled=await requestSeat()
    await rows('select live_return_claim($1,true)',[cancelled.key])
    assert.equal((await control('status')).pending.length,0)
    const rejected=await requestSeat()
    await control('reject',(await control('status')).pending[0].id)
    assert.equal((await claim(rejected.key)).status,'closed')
    const req=await requestSeat()
    assert.equal((await claim(req.key)).status,'waiting')
    const [pending]=(await control('status')).pending
    assert.equal(pending.pin,req.pin)
    assert(!JSON.stringify(pending).includes(req.key))
    await control('approve',pending.id)
    const replacement=await claim(req.key)
    assert.equal(replacement.status,'approved')
    assert.equal((await claim(req.key)).status,'closed')
    assert.equal((await state(seat)).error,'no_player')
    const back=await state(replacement)
    assert.equal(back.nickname,saved.nickname)
    assert.equal(back.score,saved.score)
    assert.deepEqual(back.my_answer,saved.my_answer)
    assert.deepEqual(back.team,saved.team)
    assert.equal((await rows('select id from live_players'))[0].id,seat.id)
  }
  console.log('PASS: pause, resume, presence and single approved transfer for quiz, race and village')
  let p=await again([gate])
  await wait()
  await vote(p,0,0)
  assert.equal((await state(p)).my_answer.choice,0)
  p=await again([timed,quiz])
  const first=(await state(p)).question
  assert(first.raceEndsAt>Date.now())
  assert.equal(first.racePool,undefined)
  assert.equal(first.correctIndex,undefined)
  await vote(p,0,0)
  await advance(1)
  const second=(await state(p)).question
  assert.equal(second.raceEndsAt,first.raceEndsAt)
  assert.equal(second.prompt,'moon')
  await vote(p,1,1)
  await advance(2)
  assert.equal((await state(p)).question.prompt,'sun')
  assert.equal((await state(p)).question.raceGate,3)
  await expire()
  await assert.rejects(vote(p,2,0),/timeout/)
  assert.equal((await advance(3))[0].phase,'leaderboard')
  await start(3,solo([p]))
  assert.equal((await state(p)).question.round,quiz.round)
  await wait()
  await assert.rejects(vote(p,3,0),/timeout/)
  p=await again([timed])
  await expire()
  assert.equal((await advance(1))[0].phase,'final')
  console.log('PASS: untimed gates, private pool, repeat, deadline, next quiz and final')
  console.log('PASS: 80 quiz, 16 solo karts, 32 students, 7/8 teams, reconnect, privacy, timing, ranks and boosts')
}finally{await db.close()}
