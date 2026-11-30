begin;
set local lock_timeout='5s';

create table public.homework_reissues (
  assignment_id uuid primary key references public.homework_assignments on delete cascade,
  source_id uuid references public.homework_assignments on delete set null,
  check (assignment_id <> source_id)
);
create index homework_reissues_source on public.homework_reissues(source_id);
alter table public.homework_reissues enable row level security;
revoke all on public.homework_reissues from public,anon,authenticated;

alter table public.student_homework_push_queue alter column stamp_id drop not null,
  add column reissue_id uuid references public.homework_reissues on delete cascade,
  add check (num_nonnulls(stamp_id,reissue_id)=1),
  add unique(device_id,reissue_id);

alter function public.hw_reissue_publication(uuid,jsonb,uuid[],timestamptz,uuid) rename to hw_copy_publication;
revoke all on function public.hw_copy_publication(uuid,jsonb,uuid[],timestamptz,uuid) from public,anon,authenticated;
create function public.hw_reissue_publication(p_source uuid,p_draft jsonb,p_students uuid[],p_due timestamptz,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb; aid uuid;
begin
  result:=hw_copy_publication(p_source,p_draft,p_students,p_due,p_request);
  aid:=(result->>'id')::uuid;
  insert into homework_reissues values(aid,p_source) on conflict do nothing;
  if found then
    insert into student_homework_push_queue(device_id,reissue_id)
    select d.id,aid from homework_assignment_targets t join student_sessions s on s.student_id=t.student_id and s.expires_at>now()
    join student_homework_push_devices d on d.session_token=s.token where t.assignment_id=aid;
  end if;
  return result;
end $$;

create function public.hw_reissue_missing(p_source uuid,p_draft jsonb,p_students uuid[],p_due timestamptz,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare h homework_assignments;
begin
  select * into h from homework_assignments where id=p_source and academy_id=hw_staff_academy() for share;
  if not found then raise exception 'not_found'; end if;
  perform hw_block_academy(h.class_id);
  if not exists(select from homework_assignments where academy_id=h.academy_id and block_request=p_request) then
    if h.closed_at is null or exists(select sid from unnest(p_students) sid except
      select t.student_id from homework_assignment_targets t join students s on s.id=t.student_id and s.class_id=h.class_id
      left join homework_attempts a on a.student_id=t.student_id and a.assignment_id=t.assignment_id
      where t.assignment_id=h.id and s.academy_id=h.academy_id and s.archived_at is null and a.finished_at is null)
    then raise exception 'missing_targets_changed'; end if;
    if p_due is null or p_due<=now() then raise exception 'bad_due'; end if;
  end if;
  return hw_reissue_publication(p_source,p_draft,p_students,p_due,p_request);
end $$;

-- A follow-up belongs to a specific student only if the new assignment targeted that student.
create function public.hw_followups(p_source uuid,p_student uuid,p_parent boolean) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
 select coalesce(jsonb_agg(jsonb_build_object('title',h.title,
   'issued',(h.created_at at time zone 'Asia/Seoul')::date,'done',(a.finished_at at time zone 'Asia/Seoul')::date)
   order by h.created_at,h.id),'[]') from homework_reissues r join homework_assignments h on h.id=r.assignment_id
 join homework_assignment_targets t on t.assignment_id=h.id and t.student_id=p_student
 join students s on s.id=t.student_id and s.academy_id=h.academy_id
 left join homework_attempts a on a.assignment_id=h.id and a.student_id=t.student_id
   and (not p_parent or exists(select from parent_notice_rows n where n.student_id=t.student_id
     and n.source='online' and n.assignment_id=h.id and n.kind='completed'))
 where r.source_id=p_source and (not p_parent or exists(select from parent_notice_rows n where n.student_id=t.student_id
   and n.source='online' and n.assignment_id=h.id and n.kind='published'))
$$;

create function public.hw_class_calendar(p_class uuid,p_month date) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare ac uuid:=hw_block_academy(p_class); first_day date:=date_trunc('month',p_month)::date;
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'title',h.title,'day',
    (coalesce(h.closed_at,h.due_at,h.created_at) at time zone 'Asia/Seoul')::date,'closed',h.closed_at is not null,
    'sourceTitle',src.title,'students',(
      select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,
        'status',case when a.finished_at is not null then 'done' when h.closed_at is not null then 'missing'
          when a.started_at is not null then 'started' else 'pending' end,
        'started',a.started_at is not null,'eligible',s.class_id=h.class_id and s.archived_at is null,
        'followups',hw_followups(h.id,s.id,false)) order by s.name,s.id),'[]')
      from homework_assignment_targets t join students s on s.id=t.student_id and s.academy_id=h.academy_id
      left join homework_attempts a on a.student_id=t.student_id and a.assignment_id=h.id where t.assignment_id=h.id
    )) order by h.created_at,h.id),'[]') from homework_assignments h
    left join homework_reissues r on r.assignment_id=h.id left join homework_assignments src on src.id=r.source_id
    where h.class_id=p_class and h.academy_id=ac
      and coalesce(h.closed_at,h.due_at,h.created_at)>=first_day::timestamp at time zone 'Asia/Seoul'
      and coalesce(h.closed_at,h.due_at,h.created_at)<(first_day+interval '1 month') at time zone 'Asia/Seoul'
      and not exists(select from wm_plans w where w.game_assignment_id=h.id));
end $$;

-- Keep the existing parent queue and channel checks. Enrich the original publication job instead of sending a second push.
create function public.homework_claim_family_push() returns table(id uuid,session_id uuid,tries int,endpoint text,p256dh text,
 auth_key text,lang text,event text,thread_id uuid,class_id uuid,homework_title text,due_day date,code text)
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  return query select j.id,j.session_id,j.tries,j.endpoint,j.p256dh,j.auth_key,j.lang,
    case when h.id is not null then 'parent_reissued' else j.event end,j.thread_id,j.class_id,h.title,
    (h.due_at at time zone 'Asia/Seoul')::date,null::text from inquiry_claim_push() j
    left join parent_push_queue q on q.id=j.id and q.source='online' and j.event='published'
    left join homework_reissues r on r.assignment_id=q.assignment_id left join homework_assignments h on h.id=r.assignment_id;
  return query select j.id,null::uuid,j.tries,j.endpoint,j.p256dh,j.auth_key,j.lang,j.event,null::uuid,null::uuid,null::text,null::date,null::text
    from student_claim_homework_push() j;
  delete from student_homework_push_queue q using homework_assignments h where h.id=q.reissue_id and h.created_at<now()-interval '1 day';
  return query with batch as (
    select q.id from student_homework_push_queue q join student_homework_push_devices d on d.id=q.device_id
    join student_sessions ss on ss.token=d.session_token and ss.expires_at>now()
    join homework_assignment_targets t on t.student_id=ss.student_id and t.assignment_id=q.reissue_id
    join homework_assignments h on h.id=t.assignment_id and h.closed_at is null
    join students s on s.id=t.student_id and s.academy_id=h.academy_id and s.archived_at is null
    where q.next_at<=now() and q.tries<5 and (h.due_at is null or h.due_at>now()) and academy_feature(h.academy_id,'homework')
      and not exists(select from homework_attempts a where a.assignment_id=h.id and a.student_id=s.id and a.finished_at is not null)
    order by q.next_at limit 25 for update of q skip locked
  ), claimed as (
    update student_homework_push_queue q set tries=q.tries+1,next_at=now()+interval '2 minutes'*power(2,q.tries)
    from batch b where q.id=b.id returning q.*
  ) select q.id,null::uuid,q.tries,d.endpoint,d.p256dh,d.auth_key,d.lang,'student_reissued'::text,null::uuid,null::uuid,
    h.title,(h.due_at at time zone 'Asia/Seoul')::date,h.code::text
    from claimed q join student_homework_push_devices d on d.id=q.device_id join homework_assignments h on h.id=q.reissue_id;
end $$;

create or replace function public.parent_calendar(p_token text,p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare sid uuid:=(parent_resolve(p_token)).student_id;
begin
  if sid is null then raise exception 'expired'; end if;
  if p_to-p_from not between 0 and 31 then raise exception 'invalid_month'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('day',r.day,'kind',r.kind,'title',r.title,'followups',r.followups) order by r.day,r.kind,r.title),'[]')
    from (
      select (n.happened_at at time zone 'Asia/Seoul')::date as day,
        case when n.kind='homework_missing' then 'missing' else 'done' end as kind,n.title,case when m.id is not null then hw_followups(m.assignment_id,sid,true) else '[]'::jsonb end followups
      from parent_notice_rows n left join homework_missing_stamps m on n.source='manual_close' and m.id=n.assignment_id and m.student_id=sid
      where n.student_id=sid and n.kind in ('completed','homework_checked','homework_missing','daily_completed')
        and n.happened_at>=p_from::timestamp at time zone 'Asia/Seoul' and n.happened_at<(p_to+1)::timestamp at time zone 'Asia/Seoul'
      union all
      select a.attended_on,'attendance','','[]'::jsonb from attendance a join students s on s.id=sid and s.academy_id=a.academy_id
      where a.student_id=sid and a.attended_on between p_from and p_to and a.checked_in_at is not null
        and (parent_channels(s.class_id)->>'attendance')::boolean
    ) r);
end $$;

-- Keep kind='published' so reissue notices inherit all existing opt-in/read/unread rules.
alter function public.parent_home(text,text) rename to parent_home_before_reissues;
revoke all on function public.parent_home_before_reissues(text,text) from public,anon,authenticated;
create function public.parent_home(p_token text,p_endpoint text default null) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=parent_home_before_reissues(p_token,p_endpoint);
begin
  if not doc ? 'notices' then return doc; end if;
  return jsonb_set(doc,'{notices}',(select coalesce(jsonb_agg(case when h.id is null then n else n||jsonb_build_object('details',
    (n->'details')||jsonb_build_object('reissued',true,'due',(h.due_at at time zone 'Asia/Seoul')::date)) end order by ord),'[]')
    from jsonb_array_elements(doc->'notices') with ordinality entries(n,ord)
    left join homework_reissues r on n->>'source'='online' and n->>'kind'='published' and r.assignment_id=(n->>'assignment_id')::uuid
    left join homework_assignments h on h.id=r.assignment_id));
end $$;

revoke all on function public.hw_reissue_publication(uuid,jsonb,uuid[],timestamptz,uuid),public.hw_reissue_missing(uuid,jsonb,uuid[],timestamptz,uuid),
 public.hw_followups(uuid,uuid,boolean),public.hw_class_calendar(uuid,date),public.homework_claim_family_push(),public.parent_home(text,text) from public,anon,authenticated;
grant execute on function public.hw_reissue_publication(uuid,jsonb,uuid[],timestamptz,uuid),public.hw_reissue_missing(uuid,jsonb,uuid[],timestamptz,uuid),
 public.hw_class_calendar(uuid,date) to authenticated;
grant execute on function public.homework_claim_family_push() to service_role;
grant execute on function public.parent_home(text,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
