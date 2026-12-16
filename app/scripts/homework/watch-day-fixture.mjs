// Isolated materialDatabase only. Use the real student/parent/staff calendar
// functions with minimal stand-ins for unrelated login and attendance data.
import {readFileSync} from 'node:fs';
const sql=name=>readFileSync(new URL('../../../supabase/'+name+'.sql',import.meta.url),'utf8');
function calendar(name,fn) {
  const source=sql(name);
  const start=source.indexOf('function public.'+fn+'(');
  if(start<0) throw Error(fn);
  return 'create '+source.slice(start,source.indexOf('$$;',start)+3);
}
export async function installWatchDays(db,beforeMigration) {
  await db.exec(`
    create table if not exists solo_assignments(student_id uuid,lesson_id uuid,kind text,finished_at timestamptz);
    create table if not exists solo_lessons(id uuid,name text);
    create table parent_class_channels(class_id uuid,enabled_since jsonb);
    create function parent_channels(uuid) returns jsonb language sql as $$select '{"completed":true,"attendance":false}'::jsonb$$;
    create function parent_staff_student(uuid) returns void language sql as $$select null::void$$;
    create table attendance(student_id uuid,attended_on date,checked_in_at timestamptz,academy_id uuid);
    create table homework_missing_stamps(id uuid,assignment_id uuid,student_id uuid,marked_at timestamptz);
    create function hw_followups(uuid,uuid,boolean) returns jsonb language sql as $$select '[]'::jsonb$$;
    create function hw_missing_calendar(uuid,date,date) returns jsonb language sql as $$select '[]'::jsonb$$;
    create view parent_homework_rows as select t.student_id,'online'::text source,t.assignment_id,t.finished_at completed_at,h.title
      from homework_attempts t join homework_assignments h on h.id=t.assignment_id;
    create view parent_notice_rows as select *, 'completed'::text kind,completed_at happened_at from parent_homework_rows where completed_at is not null;
    create view parent_notice_rows_v135 as select * from parent_notice_rows;
  `);
  await db.exec(sql('068_homework_stamps'));
  await db.exec('alter function student_stamps(uuid,date,date) rename to student_completed_stamps;');
  await db.exec(calendar('165_class_homework_calendar','parent_calendar'));
  await db.exec(calendar('166_staff_student_overview','staff_student_calendar'));
  const retained=sql('167_retained_homework_stamps');
  await db.exec(retained.slice(0,retained.indexOf('create or replace function public.hw_teacher_missing_calendar'))+'commit;');
  for(const name of ['189_homework_watch_stamps','189b_watch_stamp_calendars']) await db.exec(sql(name));
  if(beforeMigration) await beforeMigration();
  await db.exec('reset role');
  await db.exec(sql('201_homework_watch_days'));
  await db.exec('alter table homework_assignment_targets add column if not exists created_at timestamptz default now()');
  for (const name of ['209_daily_stamp_periods','209a_preserve_homework_stamps','209b_student_daily_calendar','209c_student_stamps','209d_manual_daily_close']) await db.exec(sql(name));
}

export async function issueWatch(db,build,student,cls,goals,cap,regular=[],title='영상 숙제') {
  const videos=goals.flatMap((goal,i)=>build({id:'video'+i,name:'영상 '+(i+1),kind:'scene',cards:[],
    youtubeVideos:['https://youtu.be/abcdefghij'+i]}, {activities:['watch'],watchTarget:goal,watchDailyMax:cap}).items);
  const draft={id:crypto.randomUUID(),revision:0,title,template:false,items:[...regular,...videos]};
  return (await db.query('select hw_assign_draft($1,$2,$3,null,$4) as issued',[cls,JSON.stringify(draft),[student],crypto.randomUUID()])).rows[0].issued;
}

export async function credit(db,token,item,key=crypto.randomUUID()) {
  const tick=async n=>(await db.query('select hw_watch_report($1,$2,$3,100,$4) r',[token,item,key,n])).rows[0].r;
  await tick(1);
  await db.exec('reset role');
  await db.query("update homework_watch_views set started_at=now()-interval '105 seconds' where view_key=$1",[key]);
  await db.exec('set role anon');
  return tick(100);
}
