begin;
set local lock_timeout = '5s';

create table public.homework_missing_stamps (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null,
  student_id uuid not null,
  marked_at timestamptz not null,
  foreign key (assignment_id,student_id) references public.homework_assignment_targets on delete cascade,
  unique (assignment_id,student_id)
);
create index homework_missing_student_day on public.homework_missing_stamps(student_id,marked_at);
create table public.student_homework_push_devices (
  id uuid primary key default gen_random_uuid(),
  session_token uuid not null references public.student_sessions(token) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  lang text not null
);
create index student_homework_push_session on public.student_homework_push_devices(session_token);
create table public.student_homework_push_queue (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.student_homework_push_devices on delete cascade,
  stamp_id uuid not null references public.homework_missing_stamps on delete cascade,
  tries int not null default 0,
  next_at timestamptz not null default now(),
  unique(device_id,stamp_id)
);
alter table public.homework_missing_stamps enable row level security;
alter table public.student_homework_push_devices enable row level security;
alter table public.student_homework_push_queue enable row level security;
revoke all on public.homework_missing_stamps, public.student_homework_push_devices, public.student_homework_push_queue from public,anon,authenticated;

-- Coordinate the final submission with a simultaneous teacher close.
create function public.hw_check_finish_open() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if (select closed_at from homework_assignments where id=new.assignment_id for share) is not null then
    raise exception 'closed';
  end if;
  return new;
end $$;
create trigger hw_check_finish_open before update of finished_at on public.homework_attempts
for each row when (old.finished_at is null and new.finished_at is not null) execute function public.hw_check_finish_open();

create function public.hw_set_closed(p_assignment uuid,p_closed boolean) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare h homework_assignments; marked timestamptz;
begin
  select * into h from homework_assignments where id=p_assignment and academy_id=hw_staff_academy() for update;
  if not found or hw_block_academy(h.class_id) is distinct from h.academy_id then raise exception 'not_found'; end if;
  if p_closed is null or p_closed=(h.closed_at is not null) then return; end if;
  marked:=clock_timestamp();
  update homework_assignments set closed_at=case when p_closed then marked end where id=h.id;
  if not p_closed then
    delete from homework_missing_stamps where assignment_id=h.id;
    return;
  end if;
  insert into homework_missing_stamps(assignment_id,student_id,marked_at)
  select h.id,t.student_id,marked from homework_assignment_targets t join students s on s.id=t.student_id
  where t.assignment_id=h.id and s.archived_at is null and s.academy_id=h.academy_id
    and not exists(select from homework_attempts a where a.assignment_id=h.id and a.student_id=t.student_id and a.finished_at is not null);
  insert into parent_push_queue(device_id,source,assignment_id,event)
  select d.id,'manual_close',m.id,'homework_missing' from homework_missing_stamps m
  join parent_sessions p on p.student_id=m.student_id and p.expires_at>now()
  join parent_push_devices d on d.session_id=p.id where m.assignment_id=h.id
    and (parent_channels(h.class_id)->>'overdue')::boolean on conflict do nothing;
  insert into student_homework_push_queue(device_id,stamp_id)
  select d.id,m.id from homework_missing_stamps m join student_sessions s on s.student_id=m.student_id and s.expires_at>now()
  join student_homework_push_devices d on d.session_token=s.token where m.assignment_id=h.id on conflict do nothing;
end $$;

-- Keep all existing notice categories, opt-ins and channel activation dates.
create or replace view public.parent_notice_rows as
 select n.* from (
   select * from parent_notice_rows_v135
   union all
   select h.student_id,h.source,h.assignment_id,'started',r.happened_at,h.title,null,'{}'::jsonb
   from parent_homework_starts r join parent_homework_rows h using(student_id,source,assignment_id)
   union all
   select i.student_id,'inquiry',i.id,'answered',i.answered_at,'',null,'{}'::jsonb
   from parent_inquiries i join parent_accounts a on a.student_id=i.student_id and a.login_key=i.guardian_key
   join students s on s.id=i.student_id and s.class_id=i.class_id where i.answer is not null
   union all
   select m.student_id,'manual_close',m.id,'homework_missing',m.marked_at,h.title,null,'{}'::jsonb
   from homework_missing_stamps m join homework_assignments h on h.id=m.assignment_id
   join students assigned on assigned.id=m.student_id and assigned.academy_id=h.academy_id
   left join parent_class_channels origin on origin.class_id=h.class_id
   where academy_feature(h.academy_id,'homework') and assigned.archived_at is null
     and (parent_channels(h.class_id)->>'overdue')::boolean
     and m.marked_at>=coalesce((origin.enabled_since->>'overdue')::timestamptz,'-infinity')
 ) n join students s on s.id=n.student_id left join parent_class_channels c on c.class_id=s.class_id
 where (parent_channels(s.class_id)->>parent_channel(n.kind))::boolean
 and n.happened_at>=coalesce((c.enabled_since->>parent_channel(n.kind))::timestamptz,'-infinity');

create function public.hw_missing_calendar(p_student uuid,p_from date,p_to date) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
 select coalesce(jsonb_agg(jsonb_build_object('day',(m.marked_at at time zone 'Asia/Seoul')::date,'title',h.title,'kind','missing') order by m.marked_at),'[]')
 from homework_missing_stamps m join homework_assignments h on h.id=m.assignment_id
 join students s on s.id=m.student_id and s.academy_id=h.academy_id
 where m.student_id=p_student and m.marked_at>=p_from::timestamp at time zone 'Asia/Seoul'
 and m.marked_at<(p_to+1)::timestamp at time zone 'Asia/Seoul'
$$;

create function public.hw_teacher_missing_calendar(p_student uuid,p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
  if not exists(select from students where id=p_student and academy_id=hw_staff_academy()) then raise exception 'not_found'; end if;
  return hw_missing_calendar(p_student,p_from,p_to);
end $$;

alter function public.student_stamps(uuid,date,date) rename to student_completed_stamps;
revoke all on function public.student_completed_stamps(uuid,date,date) from public,anon,authenticated;
create function public.student_stamps(p_token uuid,p_from date,p_to date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare done jsonb:=student_completed_stamps(p_token,p_from,p_to);
begin
  if jsonb_typeof(done)<>'array' then return done; end if;
  return done || hw_missing_calendar(student_session_student(p_token),p_from,p_to);
end $$;

create function public.parent_calendar(p_token text,p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare sid uuid:=(parent_resolve(p_token)).student_id;
begin
  if sid is null then raise exception 'expired'; end if;
  if p_to-p_from not between 0 and 31 then raise exception 'invalid_month'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('day',r.day,'kind',r.kind,'title',r.title) order by r.day,r.kind,r.title),'[]')
    from (
      select (n.happened_at at time zone 'Asia/Seoul')::date as day,
        case when n.kind='homework_missing' then 'missing' else 'done' end as kind,n.title
      from parent_notice_rows n where n.student_id=sid and n.kind in ('completed','homework_checked','homework_missing','daily_completed')
        and n.happened_at>=p_from::timestamp at time zone 'Asia/Seoul' and n.happened_at<(p_to+1)::timestamp at time zone 'Asia/Seoul'
      union all
      select a.attended_on,'attendance','' from attendance a join students s on s.id=sid and s.academy_id=a.academy_id
      where a.student_id=sid and a.attended_on between p_from and p_to and a.checked_in_at is not null
        and (parent_channels(s.class_id)->>'attendance')::boolean
    ) r);
end $$;

create function public.student_homework_push_state(p_token uuid,p_endpoint text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform student_session_student(p_token);
  return jsonb_build_object('enabled',exists(select from student_homework_push_devices where session_token=p_token and endpoint=p_endpoint),
    'key',(select value from private_config where key='parent_push_public_key'));
end $$;
create function public.student_set_homework_push(p_token uuid,p_endpoint text,p_enabled boolean,p_p256dh text,p_auth text,p_lang text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform student_session_student(p_token);
  if not p_enabled then
    delete from student_homework_push_devices where session_token=p_token and endpoint=p_endpoint;
    return;
  end if;
  if p_endpoint is null or length(p_endpoint)>2048 or p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com)/[A-Za-z0-9_./:~%?=&+-]+$'
    or coalesce(p_p256dh,'') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_auth,'') !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'bad_subscription'; end if;
  delete from student_homework_push_devices where endpoint=p_endpoint and session_token<>p_token and auth_key=p_auth;
  insert into student_homework_push_devices(session_token,endpoint,p256dh,auth_key,lang)
  values(p_token,p_endpoint,p_p256dh,p_auth,case when p_lang='en' then 'en' else 'ko' end)
  on conflict(endpoint) do update set lang=excluded.lang,p256dh=excluded.p256dh,auth_key=excluded.auth_key
  where student_homework_push_devices.session_token=excluded.session_token;
  if not found then raise exception 'subscription_in_use'; end if;
end $$;

create function public.student_claim_homework_push() returns table(id uuid,tries int,endpoint text,p256dh text,auth_key text,lang text,event text)
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  delete from student_homework_push_devices d using student_sessions s where d.session_token=s.token and s.expires_at<=now();
  delete from student_homework_push_queue q using homework_missing_stamps m where m.id=q.stamp_id and m.marked_at<now()-interval '1 day';
  return query with batch as (
    select q.id from student_homework_push_queue q join student_homework_push_devices d on d.id=q.device_id
    join homework_missing_stamps m on m.id=q.stamp_id join student_sessions s on s.token=d.session_token and s.student_id=m.student_id
    join students st on st.id=s.student_id and st.archived_at is null
    join homework_assignments h on h.id=m.assignment_id and h.academy_id=st.academy_id
    where q.tries<5 and q.next_at<=now() and s.expires_at>now() and academy_feature(h.academy_id,'homework')
    order by q.next_at limit 25 for update of q skip locked
  ), claimed as (
    update student_homework_push_queue q set tries=q.tries+1,next_at=now()+interval '2 minutes'*power(2,q.tries)
    from batch b where q.id=b.id returning q.*
  ) select q.id,q.tries,d.endpoint,d.p256dh,d.auth_key,d.lang,'student_missing'::text
    from claimed q join student_homework_push_devices d on d.id=q.device_id;
end $$;

create function public.student_finish_homework_push(p_id uuid,p_try int,p_result text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if p_result='gone' then
    delete from student_homework_push_devices d using student_homework_push_queue q where q.id=p_id and q.tries=p_try and d.id=q.device_id;
  elsif p_result in ('sent','discard') then
    delete from student_homework_push_queue where id=p_id and tries=p_try;
  end if;
end $$;
revoke all on function public.hw_check_finish_open(),public.hw_set_closed(uuid,boolean),public.hw_missing_calendar(uuid,date,date),
 public.hw_teacher_missing_calendar(uuid,date,date),public.student_stamps(uuid,date,date),public.parent_calendar(text,date,date),
 public.student_homework_push_state(uuid,text),public.student_set_homework_push(uuid,text,boolean,text,text,text),
 public.student_claim_homework_push(),public.student_finish_homework_push(uuid,int,text) from public,anon,authenticated;
grant execute on function public.hw_set_closed(uuid,boolean),public.hw_teacher_missing_calendar(uuid,date,date) to authenticated;
grant execute on function public.student_stamps(uuid,date,date),public.parent_calendar(text,date,date),
 public.student_homework_push_state(uuid,text),public.student_set_homework_push(uuid,text,boolean,text,text,text) to anon,authenticated;
grant execute on function public.student_claim_homework_push(),public.student_finish_homework_push(uuid,int,text) to service_role;
notify pgrst,'reload schema';
commit;
