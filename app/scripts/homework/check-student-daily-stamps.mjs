import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Run against check-parent-portal's real 068, 164, 167 and 189b student calendar chain.
export async function checkStudentDailyStamps(db,{student,studentToken,academy,classId,finishedStudent}) {
  const migrate=name=>db.exec(readFileSync(new URL('../../../supabase/'+name+'.sql',import.meta.url),'utf8'));
  await db.exec(`
    alter table homework_assignments add column settings jsonb not null default '{}';
    alter table homework_attempts add column id uuid unique default gen_random_uuid(), add column completed_day date;
    create table homework_short_rounds(attempt_id uuid references homework_attempts(id) on delete cascade,
      practice_day date,day_completed boolean);
  `);
  for(const name of ['209_daily_stamp_periods','209a_preserve_homework_stamps','209b_student_daily_calendar','209c_student_stamps','209d_manual_daily_close']) await migrate(name);
  const day="(now() at time zone 'Asia/Seoul')::date";
  const days=(await db.query(`select (${day}+i)::text d from generate_series(-4,1) i`)).rows.map(r=>r.d);
  const read=async (title,token=studentToken)=>{
    const result=(await db.query(`select student_stamps($1,${day}-4,${day}+1) stamps`,[token])).rows[0].stamps;
    return result.filter(r=>r.title===title).map(r=>[r.day,r.kind??'done']).sort();
  };
  async function assign(title,daily=true,until=2,sid=student){
    const id=crypto.randomUUID();
    await db.query(`insert into homework_assignments(id,academy_id,class_id,title,created_at,due_at,settings)
      values($1,$2,$3,$4,(${day}-4)::timestamp at time zone 'Asia/Seoul',
        ((${day}+$5::int)::timestamp at time zone 'Asia/Seoul')-interval '1 second',$6)`,
      [id,academy,classId,title,until,daily?'{"dailySchedule":"deadline"}':'{}']);
    await db.query(`insert into homework_assignment_targets(assignment_id,student_id,created_at)
      values($1,$2,(${day}-3)::timestamp at time zone 'Asia/Seoul')`,[id,sid]);
    return id;
  }
  const remove=id=>db.query('delete from homework_assignments where id=$1',[id]);
  const once=await assign('one-off',false);
  await db.query('insert into homework_attempts(assignment_id,student_id,finished_at) values($1,$2,now())',[once,student]);
  await remove(once);
  assert.deepEqual(await read('one-off'),[[days[4],'done']]);
  const daily=await assign('daily');
  const attempt=(await db.query(`insert into homework_attempts(assignment_id,student_id,completed_day)
    values($1,$2,${day}-1) returning id`,[daily,student])).rows[0].id;
  await db.query(`insert into homework_short_rounds values($1,${day}-3,true),($1,${day}-2,false),($1,${day}-1,true)`,[attempt]);
  const prior=[[days[1],'done'],[days[2],'missing'],[days[3],'done']];
  assert.deepEqual(await read('daily'),prior);
  await db.query('update homework_attempts set finished_at=now() where id=$1',[attempt]);
  const final=[...prior,[days[4],'done']];
  assert.deepEqual(await read('daily'),final);
  await remove(daily);
  assert.deepEqual(await read('daily'),final);
  const absent=await assign('absent',true,-1);
  const missed=[[days[1],'missing'],[days[2],'missing']];
  assert.deepEqual(await read('absent'),missed);
  await remove(absent);
  assert.deepEqual(await read('absent'),missed);
  const today=await assign('today');
  await db.query(`insert into homework_attempts(assignment_id,student_id,completed_day) values($1,$2,${day})`,[today,student]);
  const expected=[...missed,[days[3],'missing'],[days[4],'done']];
  assert.deepEqual(await read('today'),expected);
  await db.query('select hw_set_closed($1,true)',[today]);
  assert.equal((await db.query('select from homework_missing_stamps where assignment_id=$1',[today])).rows.length,0);
  assert.deepEqual(await read('today'),expected);
  await remove(today);
  assert.deepEqual(await read('today'),expected);
  const throughYesterday=[...missed,[days[3],'missing']];
  const open=await assign('deleted before deadline');
  await remove(open);
  assert.deepEqual(await read('deleted before deadline'),throughYesterday);
  for(const daily of [false,true]) {
    const title=daily?'close daily':'close once';
    const id=await assign(title,daily);
    const before=daily?throughYesterday:[];
    const closed=[...before,[days[4],'missing']];
    assert.deepEqual(await read(title),before);
    await db.exec('begin');
    await db.query('select hw_set_closed($1,true)',[id]);
    assert.deepEqual(await read(title),closed);
    await db.query('select hw_set_closed($1,false)',[id]);
    assert.deepEqual(await read(title),before);
    await db.query('select hw_set_closed($1,true)',[id]);
    await remove(id);
    await db.exec('commit');
    assert.deepEqual(await read(title),closed);
  }
  const sibling=await assign('sibling',true,1,finishedStudent);
  await remove(sibling);
  await db.exec('set role anon');
  assert.deepEqual(await read('sibling'),[]);
  assert.deepEqual(await read('daily'),final);
  await assert.rejects(db.query('select * from homework_daily_stamp_history'),/permission denied/);
  await assert.rejects(db.query('select * from hw_daily_stamp_periods(null,null)'),/permission denied/);
  await db.exec('reset role');
  await migrate('209_rollback');
  assert.deepEqual(await read('one-off'),[[days[4],'done']]);
  console.log('PASS student stamps: KST, daily history, today vs overdue, early close, final deduplication, open deletion, isolation and rollback.');
}
