-- New fixed repeats are a single assignment with one round on each selected KST day.
-- No background clones. The daily runner archives answers and rotates its token (182b).
begin;
set local lock_timeout='5s';

create function public.hw_issue_day(spec jsonb,d date) returns boolean
language sql immutable set search_path=pg_catalog as $$
  select spec is null or coalesce(d between (spec->>'start')::date and (spec->>'end')::date
    and spec->'weekdays' @> jsonb_build_array(extract(isodow from d)::int),false)
$$;

-- Keep the chosen range in settings. The last actual issue is the final submission day,
-- including when a range ends on an unselected weekend. At most seven dates to inspect.
create function public.hw_issue_deadline(spec jsonb) returns timestamptz
language plpgsql immutable set search_path=pg_catalog,public as $$
declare last_day date; finish date:=(spec->>'end')::date;
begin
  if jsonb_typeof(spec->'weekdays') is distinct from 'array'
    or not (spec->'weekdays' <@ '[1,2,3,4,5,6,7]'::jsonb)
    or jsonb_array_length(spec->'weekdays') not between 1 and 7
    or coalesce(spec->>'start','') !~ '^\d{4}-\d\d-\d\d$'
    or coalesce(spec->>'end','') !~ '^\d{4}-\d\d-\d\d$'
    then raise exception 'invalid_issue_days'; end if;
  select max(finish-n) into last_day from generate_series(0,6) n where hw_issue_day(spec,finish-n);
  if last_day is null then raise exception 'no_issue_days'; end if;
  return ((last_day+1)::timestamp at time zone 'Asia/Seoul')-interval '1 millisecond';
end $$;

create function public.hw_first_issue(spec jsonb) returns date
language sql stable strict set search_path=pg_catalog,public as $$
  select min((spec->>'start')::date+n) from generate_series(0,6) n
  where hw_issue_day(spec,(spec->>'start')::date+n)
$$;
revoke all on function public.hw_first_issue(jsonb) from public,anon,authenticated;

alter function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) rename to hw_assign_before_issue_days;
create function public.hw_assign_draft(p_class uuid,p_draft jsonb,p_students uuid[],p_due timestamptz,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare spec jsonb:=p_draft->'issueDays'; r jsonb; cutoff timestamptz; first_issue timestamptz;
begin
  if spec is null then return hw_assign_before_issue_days(p_class,p_draft,p_students,p_due,p_request); end if;
  if p_draft->>'dailySchedule' is distinct from 'deadline' or p_draft ?| array['vocabulary','shortRepeat']
    or (p_due at time zone 'Asia/Seoul')::date is distinct from (spec->>'end')::date
    or exists(select from jsonb_array_elements(p_draft->'items') i where i#>>'{config,watch}'='true'
      and (i#>>'{config,watchDailyMax}' is null or i#>>'{config,watchDailyMax}' is distinct from i#>>'{config,targetViews}'))
    then raise exception 'invalid_issue_days'; end if;
  cutoff:=hw_issue_deadline(spec);
  -- Keep the complete spec in the existing request digest and use the original auth + seat checks.
  r:=hw_assign_before_issue_days(p_class,p_draft,p_students,cutoff,p_request);
  update homework_assignments set settings=settings||jsonb_build_object('issueDays',spec)
    where id=(r->>'id')::uuid and not settings ? 'issueDays';
  if found then
    if (spec->>'start')::date<(now() at time zone 'Asia/Seoul')::date then raise exception 'issue_start_in_past'; end if;
    first_issue:=hw_first_issue(spec)::timestamp at time zone 'Asia/Seoul';
    -- Publication is enqueued by the target insert. Its one-day delivery window starts on issue.
    if first_issue>now() then
      update parent_push_queue set next_at=first_issue,created_at=first_issue
      where assignment_id=(r->>'id')::uuid and source='online' and event='published' and not done and tries=0;
    end if;
  end if;
  return r;
end $$;
revoke all on function public.hw_assign_before_issue_days(uuid,jsonb,uuid[],timestamptz,uuid),
  public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) to authenticated;

-- Revised deadlines keep the approved weekday set. A title-only edit leaves the range intact.
create function public.hw_issue_edit() returns trigger language plpgsql set search_path=pg_catalog,public as $$
declare spec jsonb;
begin
  if new.due_at is null then raise exception 'invalid_issue_days'; end if;
  spec:=jsonb_set(old.settings->'issueDays','{end}',to_jsonb((new.due_at at time zone 'Asia/Seoul')::date));
  new.due_at:=hw_issue_deadline(spec);
  new.settings:=jsonb_set(new.settings,'{issueDays}',spec);
  return new;
end $$;
create trigger hw_issue_edit before update of due_at on public.homework_assignments for each row
  when(old.settings ? 'issueDays' and old.due_at is distinct from new.due_at) execute function public.hw_issue_edit();

-- Prevent direct links and stale tabs from starting a skipped round, including before the first day.
create function public.hw_issue_open() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if exists(select from homework_assignments a where a.id=new.assignment_id and a.settings ? 'issueDays'
    and not hw_issue_day(a.settings->'issueDays',(now() at time zone 'Asia/Seoul')::date)) then
    raise exception 'not_issue_day';
  end if;
  return new;
end $$;
create trigger hw_issue_open before insert or update of practice_day on public.homework_attempts
  for each row execute function public.hw_issue_open();

-- Keep the legacy token and feature checks. Deny work on skipped days before any roll/reset.
alter function public.hw_attempt_for(uuid,boolean) rename to hw_attempt_before_issue_days;
create function public.hw_attempt_for(p_token uuid,p_read boolean default false) returns public.homework_attempts
language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts:=hw_attempt_before_issue_days(p_token,p_read);
begin
  if t.finished_at is null and exists(select from homework_assignments a where a.id=t.assignment_id
    and a.settings ? 'issueDays' and not hw_issue_day(a.settings->'issueDays',(now() at time zone 'Asia/Seoul')::date)
    and (not p_read or (a.closed_at is null and a.due_at>=now()))) then raise exception 'not_issue_day'; end if;
  return t;
end $$;
revoke all on function public.hw_issue_day(jsonb,date),public.hw_issue_deadline(jsonb),public.hw_issue_open(),
  public.hw_issue_edit(),public.hw_attempt_for(uuid,boolean),public.hw_attempt_before_issue_days(uuid,boolean)
  from public,anon,authenticated;

-- Filter only the portal entries already authorized by the existing account/child scopes.
alter function public.student_home(uuid) rename to student_home_before_issue_days;
create function public.student_home(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=student_home_before_issue_days(p_token); today date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if jsonb_typeof(doc->'homework') is distinct from 'array' then return doc; end if;
  return jsonb_set(doc,'{homework}',coalesce((
    select jsonb_agg(e order by n) from jsonb_array_elements(doc->'homework') with ordinality rows(e,n)
    left join homework_assignment_targets g on g.access_token=e->>'access'
    left join homework_assignments a on a.id=g.assignment_id
    where hw_issue_day(a.settings->'issueDays',today) or e->>'done'='true' or a.due_at<now() or a.closed_at is not null
  ),'[]'));
end $$;
alter function public.parent_home(text,text) rename to parent_home_before_issue_days;
create function public.parent_home(p_token text,p_endpoint text default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=parent_home_before_issue_days(p_token,p_endpoint); today date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if jsonb_typeof(doc->'notices')='array' then
    doc:=jsonb_set(doc,'{notices}',coalesce((
      select jsonb_agg(e order by n) from jsonb_array_elements(doc->'notices') with ordinality rows(e,n)
      left join homework_assignments a on e->>'source'='online' and e->>'kind'='published'
        and a.id=(e->>'assignment_id')::uuid
      where a.settings->'issueDays' is null or hw_first_issue(a.settings->'issueDays')<=today
    ),'[]'));
  end if;
  if jsonb_typeof(doc->'homework') is distinct from 'array' then return doc; end if;
  return jsonb_set(doc,'{homework}',coalesce((
    select jsonb_agg(e order by n) from jsonb_array_elements(doc->'homework') with ordinality rows(e,n)
    left join homework_assignments a on e->>'source'='online' and a.id=(e->>'assignment_id')::uuid
    where hw_issue_day(a.settings->'issueDays',today) or a.due_at<now() or a.closed_at is not null
  ),'[]'));
end $$;
revoke all on function public.student_home_before_issue_days(uuid),public.parent_home_before_issue_days(text,text),
  public.student_home(uuid),public.parent_home(text,text) from public,anon,authenticated;
grant execute on function public.student_home(uuid),public.parent_home(text,text) to anon,authenticated;

-- Carry the rule with the live and retained stamp periods, without changing recorded submissions.
alter table public.homework_daily_stamp_history add column issue_days jsonb;
create or replace function public.hw_archive_daily_stamps() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  insert into homework_daily_stamp_history(assignment_id,student_id,academy_id,title,first_day,last_day,completed,issue_days)
    select assignment_id,student_id,academy_id,title,first_day,last_day,completed,old.settings->'issueDays'
    from hw_daily_stamp_periods(null,old.id) p
    where first_day<=last_day and exists(select from academies a where a.id=p.academy_id);
  return old;
end $$;
create or replace function public.hw_student_daily_calendar(p_student uuid,p_from date,p_to date)
returns jsonb language sql stable set search_path=pg_catalog,public as $$
  with periods as (
    select p.first_day,p.last_day,p.completed,p.title,p.final_day as skip_day,h.settings->'issueDays' spec
    from hw_daily_stamp_periods(p_student,null) p join homework_assignments h on h.id=p.assignment_id
    where p_student is not null
    union all
    select a.first_day,a.last_day,a.completed,a.title,(r.marked_at at time zone 'Asia/Seoul')::date,a.issue_days
    from homework_daily_stamp_history a
    join students s on s.id=a.student_id and s.academy_id=a.academy_id
    left join homework_retained_stamps r on r.assignment_id=a.assignment_id
      and r.student_id=a.student_id and (r.kind='done' or r.revision>0)
    where a.student_id=p_student and a.first_day<=p_to and a.last_day>=p_from
  )
  select coalesce(jsonb_agg(jsonb_build_object('day',day,'title',title,
    'kind',case when day=any(completed) then 'done' else 'missing' end) order by day,title),'[]')
  from periods
  cross join lateral generate_series(0,least(last_day,p_to)-greatest(first_day,p_from)) n
  cross join lateral (select greatest(first_day,p_from)+n as day) d
  where day is distinct from skip_day and hw_issue_day(spec,day)
$$;

-- Preserve the existing authorization and projections; expose the saved filter for each teacher view.
alter function public.hw_teacher_schedule(uuid,date,date) rename to hw_teacher_before_issue_days;
create function public.hw_teacher_schedule(p_class uuid,p_from date,p_to date)
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce(jsonb_agg(case when a.settings ? 'issueDays' then
    e||jsonb_build_object('issueDays',a.settings->'issueDays','start',greatest(e->>'start',a.settings#>>'{issueDays,start}'))
    else e end order by n),'[]')
  from jsonb_array_elements(hw_teacher_before_issue_days(p_class,p_from,p_to)) with ordinality rows(e,n)
  join homework_assignments a on a.id=(e->>'id')::uuid
$$;
alter function public.hw_assignment_summary(uuid) rename to hw_summary_before_issue_days;
create function public.hw_assignment_summary(p_assignment_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=hw_summary_before_issue_days(p_assignment_id); spec jsonb;
begin
  select settings->'issueDays' into spec from homework_assignments where id=p_assignment_id;
  if spec is null then return doc; end if;
  return doc||jsonb_build_object('issueDays',spec,'startDay',spec->>'start');
end $$;
alter function public.hw_publication(uuid) rename to hw_publication_before_issue_days;
create function public.hw_publication(p_assignment uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=hw_publication_before_issue_days(p_assignment); spec jsonb;
begin
  select settings->'issueDays' into spec from homework_assignments where id=p_assignment;
  if spec is null then return doc; end if;
  return doc||jsonb_build_object('issueDays',spec);
end $$;
revoke all on function public.hw_teacher_before_issue_days(uuid,date,date),public.hw_summary_before_issue_days(uuid),
 public.hw_publication_before_issue_days(uuid),public.hw_teacher_schedule(uuid,date,date),public.hw_assignment_summary(uuid),
 public.hw_publication(uuid) from public,anon,authenticated;
grant execute on function public.hw_teacher_schedule(uuid,date,date),public.hw_assignment_summary(uuid),
 public.hw_publication(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
