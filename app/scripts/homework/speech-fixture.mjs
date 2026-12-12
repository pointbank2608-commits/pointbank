import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import { fn,sqlRoot } from './block-fixture.mjs';
const portal=readFileSync(resolve(sqlRoot,'133_parent_portal.sql'),'utf8');
export async function prepareSpeechFixture(db) {
  // The material fixture contains the homework DB. Install the real parent token resolver
  // on isolated test sessions, and provide just the pre-migration homework-list contract.
  await db.exec('create table parent_sessions(student_id uuid,secret_hash bytea,expires_at timestamptz)');
  await db.exec(fn(portal.replace('create function public.parent_resolve','create or replace function public.parent_resolve'),'parent_resolve'));
  await db.exec(`create function parent_home(p_token text,p_endpoint text default null) returns jsonb language sql as $$
    select jsonb_build_object('homework',coalesce(jsonb_agg(jsonb_build_object('source','online','assignment_id',assignment_id)),'[]'))
    from homework_assignment_targets where student_id=(parent_resolve(p_token)).student_id $$;`);
  await db.exec(readFileSync(resolve(sqlRoot,'191_homework_speech.sql'),'utf8'));
  await db.exec(readFileSync(resolve(sqlRoot,'192_homework_practice.sql'),'utf8'));
  await db.exec(readFileSync(resolve(sqlRoot,'193_homework_teacher_results.sql'),'utf8'));
}
