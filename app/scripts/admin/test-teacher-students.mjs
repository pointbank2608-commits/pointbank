import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const id = randomUUID;
const academy=id(), other=id(), owner=id(), teacher=id(), otherOwner=id(), student=id(), second=id(), foreignStudent=id(), room=id();
const readRoster = async () => (await db.query('select owner_teacher_roster() as roster')).rows[0].roster;
const assign = (student,expected,teacher) => db.query('select set_student_teacher($1,$2,$3)',[student,expected,teacher]);
const login = user => db.query("select set_config('test.user',$1,false)",[user]);
try {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.user')::uuid $$;
    create table academies(id uuid primary key,paid boolean);
    create function academy_has_teaching_plan(uuid) returns boolean language sql stable as $$select paid from public.academies where id=$1$$;
    create table profiles(id uuid primary key, academy_id uuid,role text, display_name text);
    create table classes(id uuid primary key,academy_id uuid,name text);
    create table students(id uuid primary key,academy_id uuid,class_id uuid,name text,archived_at timestamptz);`);
  await db.exec(readFileSync(new URL('../../../supabase/181_teacher_student_roster.sql',import.meta.url),'utf8'));
  await db.query('insert into academies values($1,true),($2,true)',[academy,other]);
  await db.query("insert into profiles values($1,$2,'owner','A'),($3,$2,'teacher','B'),($4,$5,'owner','C')",[owner,academy,teacher,otherOwner,other]);
  await db.query("insert into classes values($1,$2,'Blue')",[room,academy]);
  await db.query("insert into students values($1,$2,$3,'Kim',null),($4,$2,$3,'Lee',null),($5,$6,null,'Other',null),($7,$2,$3,'Archived',now())",
    [student,academy,room,second,foreignStudent,other,id()]);
  await db.exec('set role authenticated');
  await login(owner);
  const roster = await readRoster();
  assert.deepEqual(roster.teachers.map(t=>t.id),[owner,teacher]);
  assert.deepEqual(roster.students.map(s=>[s.name,s.className,s.teacherId]),[['Kim','Blue',null],['Lee','Blue',null]]);
  await assign(student,null,teacher);
  await assign(student,null,teacher);
  await assign(second,null,owner);
  assert.deepEqual((await readRoster()).students.map(s=>s.teacherId),[teacher,owner]);
  await assert.rejects(assign(student,null,owner),/roster_changed/);
  await assert.rejects(assign(student,teacher,otherOwner),/roster_changed/);
  await assert.rejects(assign(foreignStudent,null,teacher),/roster_changed/);
  await assign(student,teacher,null);
  assert.equal((await readRoster()).students[0].teacherId,null);
  await login(teacher);
  await assert.rejects(readRoster(),/owner_required/);
  await assert.rejects(assign(student,null,teacher),/owner_required/);
  await assert.rejects(db.query('select * from student_teacher_assignments'),/permission denied/);
  await login(otherOwner);
  assert.deepEqual((await readRoster()).students.map(s=>s.id),[foreignStudent]);
  await db.exec('reset role');
  await db.query('update academies set paid=false where id=$1',[other]);
  await assert.rejects(readRoster(),/owner_required/);
  console.log('PASS owner roster, unassigned students, individual reassignment, grants and tenant boundaries.');
} finally { await db.close(); }
