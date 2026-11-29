import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { materialDatabase } from './material-fixture.mjs';
import { curriculumFixture } from './material-project-fixture.mjs';
import { fixtureIds } from './block-fixture.mjs';

const {db, students} = await materialDatabase();
try {
  const bank = await curriculumFixture(db);
  await db.exec(readFileSync(new URL('../../../supabase/162_student_practice_words.sql',import.meta.url),'utf8'));
  await db.query("update academies set features = features || '{\"solo\":false}'::jsonb where id=$1",[fixtureIds.a]);
  const login = async (i) => (await db.query("select student_login_by_phone($1,$2,'qa')->>'token' token",[students[i].name,'0100000000'+i])).rows[0].token;
  const first = await login(0), second = await login(1);
  const read = async token => (await db.query('select student_practice_words($1) value',[token])).rows[0].value;
  await assert.rejects(read(first), /feature_closed/);
  await db.exec(readFileSync(new URL('../../../supabase/163_independent_practice_words.sql',import.meta.url),'utf8'));
  const homework = async () => (await db.query('select student_home($1) value',[first])).rows[0].value.homework;
  const before = await homework();
  const words = bank.slice(0,2).map(w=>w.id).reverse();
  assert.deepEqual((await read(first)).sets, []);
  for (const [title,ids,published] of [
    ['ready',words,true],['draft',words,false],['empty',[],true],
    ['incomplete',[...words,'nonexistent-for-qa'],true],['duplicate',[words[0],words[0]],true],
  ]) await db.query('insert into student_practice_word_sets(stage,level,title,word_ids,published) values ($1,$2,$3,$4,$5)',
    ['QA','A',title,ids,published]);
  await db.exec("insert into student_practice_word_stages (stage) values ('Preparing')");
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from student_practice_word_sets'),/permission denied/);
  await assert.rejects(read('00000000-0000-0000-0000-000000000000'),/expired/);
  const result = await read(first);
  assert.deepEqual(result.stages,['Preparing']);
  assert.deepEqual(result.sets.map(set=>set.title),['ready']);
  assert.deepEqual(result.sets[0].words.map(w=>w.id),words);
  assert.notEqual(result.reader,(await read(second)).reader);
  await db.exec('reset role');
  assert.deepEqual((await read(await login(0))).reader,result.reader);
  assert.deepEqual(await homework(),before);
  console.log('PASS student-only catalogue, empty stage, incomplete/draft/duplicate exclusions, dictionary order, stable student identity, homework isolation');
} finally { await db.close(); }
