import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const id='01010101-0000-4000-8000-000000000001';
const read=name=>readFileSync(new URL('../../../supabase/'+name+'.sql',import.meta.url),'utf8');
const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table academies(id uuid primary key,name text,plan text,trial_ends_at date,features jsonb default '{}');
    create table academy_scan_access(academy_id uuid,enabled boolean);
    create table students(id uuid,academy_id uuid); create table homework_seat_students(student_id uuid,academy_id uuid);
    create table homework_seat_plans(academy_id uuid);create table targets(student_id uuid);
    create function is_platform_admin() returns boolean language sql as $$select current_setting('test.admin',true)='yes'$$;
    create function reserve_textbook_extraction(uuid) returns boolean language sql as $$select true$$;
    create function academy_has_teaching_plan(uuid) returns boolean language sql as $$select exists(select from public.academies where id=$1 and
    (plan='paid' or trial_ends_at>=(now() at time zone 'Asia/Seoul')::date))$$;
    insert into academies values('${id}','Trial','free',(now() at time zone 'Asia/Seoul')::date,'{}');
    insert into students values('${id}','${id}'); insert into homework_seat_plans values('${id}');`);
  await db.exec(read('178_trial_ai_homework'));await db.exec(read('179_material_ai_usage'));
  await db.exec('create trigger check_slot before insert on targets for each row execute function require_homework_seat()');
  assert.deepEqual((await rows("select academy_feature($1,'homework') hw, reserve_enabled_scan($1) ai,academy_feature($1,'solo') solo",[id]))[0],
    {hw:true,ai:true,solo:false});
  await db.query('insert into targets values($1)',[id]);
  await db.exec("update academies set trial_ends_at=trial_ends_at-1");
  assert.equal((await rows("select academy_feature($1,'homework') hw",[id]))[0].hw,false);
  await assert.rejects(rows('select reserve_enabled_scan($1)',[id]),/scan_disabled/);
  await assert.rejects(rows('insert into targets values($1)',[id]),/유료 숙제 자리/);
  await db.query('insert into academy_scan_access values($1,true)',[id]);
  assert.equal((await rows('select reserve_enabled_scan($1) ai',[id]))[0].ai,true);
  await assert.rejects(rows("select * from admin_material_ai_usage('scan')"),/insufficient_privilege|permission denied/);
  await db.exec("set test.admin='yes'");
  const add=(kind,state,pages,delivered,attempts)=>db.query(`insert into academy_material_ai_jobs values(gen_random_uuid(),$1,now(),$2,$3,$4,$5,$6)`,
    [id,kind,pages,delivered,state,JSON.stringify(attempts)]);
  await add('scan','completed',3,2,[{input:40,cached:10,output:10,usd:0.015}]);
  await add('scan','failed',1,0,[{input:10,cached:0,output:3,usd:0.005}]);
  await add('topic','completed',0,0,[{usd:0.3}]);
  const [total,school]=await rows("select * from admin_material_ai_usage('scan')");
  assert.equal(school.academy_id,id);assert.equal(total.academy_id,null);
  assert.deepEqual([total.jobs,total.failed,total.pages,total.delivered,total.unknown_cost,Number(total.known_usd)],[2,1,4,2,0,0.02]);
  assert.equal(Number(total.known_usd)*1400*100/total.delivered,1400);
  await add('scan','running',1,0,[{usd:null}]);
  assert.equal((await rows("select * from admin_material_ai_usage('scan')"))[0].unknown_cost,1);
  console.log('PASS trial last day, expiry, manual access, free homework, paid seat guard and admin-only cost reporting.');
} finally {await db.close();}
