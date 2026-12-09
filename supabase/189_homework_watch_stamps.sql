begin;
set local lock_timeout='5s';

-- One award per accepted server view. Keep the earned record if a teacher later
-- deletes the assignment, just as completed homework stamps survive deletion.
create table public.homework_watch_stamps (
  view_id uuid primary key,
  assignment_id uuid not null,
  item_id uuid not null,
  student_id uuid not null references public.students on delete cascade,
  academy_id uuid not null references public.academies on delete cascade,
  earned_at timestamptz not null,
  title text not null,
  video text not null,
  view_number int not null,
  target int not null
);
create index homework_watch_stamps_student_day on public.homework_watch_stamps(student_id, earned_at);
create index homework_watch_stamps_assignment on public.homework_watch_stamps(assignment_id,item_id);
alter table public.homework_watch_stamps enable row level security;
revoke all on public.homework_watch_stamps from public,anon,authenticated;

-- Both the audit and the live writer use completed_at, never player estimates.
create view public.hw_watch_stamp_evidence as
with ranked as (
  select w.*,t.assignment_id,row_number() over (partition by t.assignment_id,attempt_id,item_id order by completed_at,w.id) as seq,
    row_number() over (partition by t.assignment_id,attempt_id,item_id,(completed_at at time zone 'Asia/Seoul')::date order by completed_at,w.id) as day_seq
  from public.homework_watch_views w join public.homework_attempts t on t.id=w.attempt_id where completed_at is not null
)
select w.id as view_id,w.assignment_id,w.attempt_id,i.id as item_id,t.student_id,h.academy_id,
  w.completed_at as earned_at,h.title,i.title as video,w.seq::int as view_number,goal.target,
  case when w.completed_at>h.due_at or w.completed_at>h.closed_at then 'after_close'
       when w.completed_at>t.finished_at then 'after_finish'
       when w.seq>goal.target or w.day_seq>(i.config->>'watchDailyMax')::int then 'over_limit'
       when w.duration_sec<5 or w.watched_sec<w.duration_sec*0.9 or
         extract(epoch from w.completed_at-w.started_at)<w.duration_sec*0.8 then 'unconfirmed_duration'
       when s.academy_id is distinct from h.academy_id then 'student_scope'
  end as issue
from ranked w join public.homework_attempts t on t.id=w.attempt_id
join public.homework_items i on i.id=w.item_id and i.assignment_id=t.assignment_id
join public.homework_assignments h on h.id=t.assignment_id
join public.students s on s.id=t.student_id
cross join lateral (select greatest(1,least(coalesce((i.config->>'targetViews')::int,1),
  case when i.config->>'youtubePlaylist'='true' then 20 else 10 end)) as target) goal
where i.config->>'watch'='true';
revoke all on public.hw_watch_stamp_evidence from public,anon,authenticated;

-- Private, accepts only evidence from the view above. The conflict key is the
-- watch row, even when live reporting and a reviewed repair run concurrently.
create function public.hw_store_watch_stamps(p_assignment uuid,p_attempt uuid,p_item uuid,p_view uuid) returns bigint
language sql set search_path=pg_catalog,public as $$
  with added as (
    insert into homework_watch_stamps(view_id,assignment_id,item_id,student_id,academy_id,earned_at,title,video,view_number,target)
    select view_id,assignment_id,item_id,student_id,academy_id,earned_at,title,video,view_number,target
    from hw_watch_stamp_evidence where assignment_id=p_assignment and (p_attempt is null or attempt_id=p_attempt)
      and (p_item is null or item_id=p_item) and (p_view is null or view_id=p_view) and issue is null
    on conflict(view_id) do nothing returning 1
  ) select count(*) from added
$$;
revoke all on function public.hw_store_watch_stamps(uuid,uuid,uuid,uuid) from public,anon,authenticated;

-- Called after the normal item saver has locked the attempt. The final item
-- can be a word exercise, a quiz or a video. Leave short-round policies to
-- their existing finisher, and never infer a video credit from an item flag.
create function public.hw_finish_watched_assignment(p_token uuid) returns void
language plpgsql set search_path=pg_catalog,public as $$
declare t homework_attempts;
begin
  select * into t from homework_attempts where token=p_token and finished_at is null;
  if not found or not exists(select from homework_watch_views where attempt_id=t.id and completed_at is not null)
    or exists(select from homework_assignments a where a.id=t.assignment_id and a.settings ? 'shortRepeat') then return; end if;
  if not exists(
    select from homework_items i where i.assignment_id=t.assignment_id and
    (not exists(select from homework_item_attempts x where x.attempt_id=t.id and x.item_id=i.id and x.finished_at is not null)
      or (i.config->>'watch'='true' and (select count(*) from homework_watch_views w
        where w.attempt_id=t.id and w.item_id=i.id and w.completed_at is not null)
        < greatest(1,least(coalesce((i.config->>'targetViews')::int,1),
          case when i.config->>'youtubePlaylist'='true' then 20 else 10 end)))))
  then perform hw_finish(p_token); end if;
end $$;
revoke all on function public.hw_finish_watched_assignment(uuid) from public,anon,authenticated;

alter function public.hw_progress(uuid,uuid,text,jsonb,uuid) rename to hw_progress_before_watch_stamps;
revoke all on function public.hw_progress_before_watch_stamps(uuid,uuid,text,jsonb,uuid) from public,anon,authenticated;
create function public.hw_progress(p_token uuid,p_item_id uuid,p_event text,p_meta jsonb,p_client_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare saved jsonb;
begin
  saved:=hw_progress_before_watch_stamps(p_token,p_item_id,p_event,p_meta,p_client_id);
  if p_event='item_complete' then perform hw_finish_watched_assignment(p_token); end if;
  return saved;
end $$;
revoke all on function public.hw_progress(uuid,uuid,text,jsonb,uuid) from public;
grant execute on function public.hw_progress(uuid,uuid,text,jsonb,uuid) to anon,authenticated;

-- Preserve the original elapsed-time and watched-seconds checks and the
-- Seoul-day limit trigger. Serialize report, stamp and final submission for
-- the same attempt; the legacy function may only be called by this wrapper.
alter function public.hw_watch_report(uuid,uuid,uuid,int,int) rename to hw_record_watch_seconds;
revoke all on function public.hw_record_watch_seconds(uuid,uuid,uuid,int,int) from public,anon,authenticated;
create function public.hw_watch_report(p_token uuid,p_item_id uuid,p_view uuid,p_duration int,p_watched int)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts; i homework_items; w homework_watch_views; goal int; total int; added bigint:=0; r jsonb;
begin
  t:=hw_attempt_for(p_token,true);
  perform 1 from homework_assignments where id=t.assignment_id for share;
  select * into strict t from homework_attempts where id=t.id for update;
  select * into i from homework_items where id=p_item_id and assignment_id=t.assignment_id and config->>'watch'='true';
  if not found then raise exception 'not_found'; end if;
  goal:=greatest(1,least(coalesce((i.config->>'targetViews')::int,1),
    case when i.config->>'youtubePlaylist'='true' then 20 else 10 end));
  select count(*) into total from homework_watch_views where attempt_id=t.id and item_id=i.id and completed_at is not null;
  select * into w from homework_watch_views where attempt_id=t.id and item_id=i.id and view_key=p_view;
  if w.completed_at is null and total<goal and t.finished_at is null then
    r:=hw_record_watch_seconds(p_token,i.id,p_view,p_duration,p_watched);
    total:=(r->>'views')::int;
    if (r->>'completed')::boolean then
      select * into strict w from homework_watch_views where attempt_id=t.id and item_id=i.id and view_key=p_view;
    end if;
  end if;
  if w.completed_at is not null then
    added:=hw_store_watch_stamps(t.assignment_id,t.id,i.id,w.id);
    if total>=goal and t.finished_at is null and jsonb_array_length(coalesce(i.content->'questions','[]'))=0 then
      if not exists(select from homework_item_attempts where attempt_id=t.id and item_id=i.id and finished_at is not null) then
        perform hw_progress(p_token,i.id,'item_complete','{}'::jsonb,w.id);
      else
        perform hw_finish_watched_assignment(p_token);
      end if;
    end if;
  end if;
  return jsonb_build_object('completed',w.completed_at is not null,'views',total,'target',goal,
    'stampAwarded',added=1,'stamped',exists(select from homework_watch_stamps where view_id=w.id),
    'stampTotal',(select count(*) from homework_watch_stamps where assignment_id=t.assignment_id and item_id=i.id and student_id=t.student_id));
end $$;
revoke all on function public.hw_watch_report(uuid,uuid,uuid,int,int) from public;
grant execute on function public.hw_watch_report(uuid,uuid,uuid,int,int) to anon,authenticated;

alter function public.hw_watch_state(uuid) rename to hw_watch_state_before_stamps;
revoke all on function public.hw_watch_state_before_stamps(uuid) from public,anon,authenticated;
create function public.hw_watch_state(p_token uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare t homework_attempts:=hw_attempt_for(p_token,true);
begin
  return (select coalesce(jsonb_agg(row.entry || jsonb_build_object('stampTotal',(
    select count(*) from homework_watch_stamps s where s.assignment_id=t.assignment_id
      and s.student_id=t.student_id and s.item_id=(row.entry->>'item_id')::uuid)) order by row.pos),'[]')
    from jsonb_array_elements(hw_watch_state_before_stamps(p_token)) with ordinality as row(entry,pos));
end $$;
revoke all on function public.hw_watch_state(uuid) from public;
grant execute on function public.hw_watch_state(uuid) to anon,authenticated;

-- Operator-only; no historical writes are performed by installing this migration.
-- Preview: select * from hw_reconcile_watch_stamps(<assignment_id>);
-- Apply the reviewed assignment: select * from hw_reconcile_watch_stamps(<assignment_id>,true);
create function public.hw_reconcile_watch_stamps(p_assignment uuid,p_apply boolean default false)
returns table(accepted bigint,missing bigint,needs_review bigint,inserted bigint)
language plpgsql set search_path=pg_catalog,public as $$
declare h homework_assignments; last_view record;
begin
  if p_apply then
    select * into strict h from homework_assignments where id=p_assignment for update;
  else
    select * into strict h from homework_assignments where id=p_assignment;
  end if;
  select count(*),count(*) filter(where e.issue is null and s.view_id is null),count(*) filter(where e.issue is not null)
    into accepted,missing,needs_review from hw_watch_stamp_evidence e
    left join homework_watch_stamps s using(view_id) where e.assignment_id=p_assignment;
  inserted:=0;
  if p_apply then
    inserted:=hw_store_watch_stamps(p_assignment,null,null,null);
    -- Reconcile unfinished, open assignments only. Preserve manual close and
    -- historical missing marks. Reuse the same item/assignment finish paths.
    if h.closed_at is null and (h.due_at is null or h.due_at>=now()) then
      for last_view in
        select t.token,e.item_id,w.view_key from hw_watch_stamp_evidence e
        join homework_attempts t on t.id=e.attempt_id join homework_watch_views w on w.id=e.view_id
        where e.assignment_id=p_assignment and t.finished_at is null and e.view_number=e.target and e.issue is null
          and not exists(select from hw_watch_stamp_evidence prior where prior.attempt_id=t.id and prior.item_id=e.item_id
            and prior.view_number<=e.target and prior.issue is not null)
        order by t.id,e.item_id
      loop
        perform hw_watch_report(last_view.token,last_view.item_id,last_view.view_key,0,0);
      end loop;
    end if;
  end if;
  return next;
end $$;
revoke all on function public.hw_reconcile_watch_stamps(uuid,boolean) from public,anon,authenticated;
commit;
