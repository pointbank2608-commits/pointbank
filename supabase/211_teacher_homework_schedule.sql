-- Read only. Keep hw_class_calendar (165) available to existing clients.
begin;
create or replace function public.hw_teacher_schedule(p_class uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare
  academy uuid := public.hw_block_academy(p_class);
begin
  if p_from is null or p_to is null or p_to-p_from not between 0 and 41 then raise exception 'bad_period'; end if;
  return (
    with scoped as materialized (
      select h as hw, h.id, h.settings ? 'dailySchedule' as daily,
        (h.created_at at time zone 'Asia/Seoul')::date as issued,
        (least(h.due_at,h.closed_at) at time zone 'Asia/Seoul')::date as stop,
        r.assignment_id is not null as reissued, src.title as source,
        coalesce(not (h.settings ?| array['dailySchedule','shortRepeat']) and exists(
          select from homework_items i where i.assignment_id=h.id and i.config->>'watch'='true'
            and (i.config->>'targetViews')::int>1),false) as cumulative
      from homework_assignments h
      left join homework_reissues r on r.assignment_id=h.id
      left join homework_assignments src on src.id=r.source_id and src.academy_id=academy and src.class_id=p_class
      where h.academy_id=academy and h.class_id=p_class
        and not exists(select from wm_plans w where w.game_assignment_id=h.id)
        and h.created_at < ((p_to+1)::timestamp at time zone 'Asia/Seoul')
        and (h.due_at is null or h.due_at>=(p_from::timestamp at time zone 'Asia/Seoul')
             or (r.assignment_id is not null and h.created_at>=(p_from::timestamp at time zone 'Asia/Seoul')))
    ), people as materialized (
      select a.*, s.id sid, s.name, s.class_id=p_class and s.archived_at is null eligible,
        (greatest(g.created_at,(a.hw).created_at) at time zone 'Asia/Seoul')::date as first_day,
        t as attempt, t.id tid, t.finished_at, t.completed_day,
        coalesce(t.practice_day,(t.started_at at time zone 'Asia/Seoul')::date) as practice
      from scoped a join homework_assignment_targets g on g.assignment_id=a.id
      join students s on s.id=g.student_id and s.academy_id=academy
      left join homework_attempts t on t.assignment_id=a.id and t.student_id=s.id
      where g.created_at < ((p_to+1)::timestamp at time zone 'Asia/Seoul')
        and (((a.daily or a.cumulative) and (a.stop is null or a.stop>=p_from)) or coalesce(((a.hw).due_at at time zone 'Asia/Seoul')::date,
         (greatest(g.created_at,(a.hw).created_at) at time zone 'Asia/Seoul')::date) between p_from and p_to
        or (a.reissued and a.issued between p_from and p_to))
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',p.id,'title',(p.hw).title,'code',(p.hw).code,'due_at',(p.hw).due_at,'closed_at',(p.hw).closed_at,
      'issued',p.issued,'start',p.first_day,'end',p.stop,'daily',p.daily,'fixedDaily',(p.hw).settings->>'dailySchedule'='deadline' and not (p.hw).settings ? 'vocabulary','repeated',(p.hw).settings ? 'shortRepeat',
      'reissued',p.reissued,'source',p.source,'long',p.cumulative,'student',p.sid,'name',p.name,'eligible',p.eligible,
       'score',case when p.finished_at is not null then (p.attempt).score end,
      'total',case when p.finished_at is not null then (p.attempt).total end,
      'opened',p.tid is not null,'submitted',p.finished_at,'practice',p.practice,'completedDay',p.completed_day,
      'followups',hw_followups(p.id,p.sid,false),
      'items',(
        select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id',i.id,'title',i.title,'group',i.config#>>'{block,groupKey}','method',i.config#>>'{block,method}',
          'material',i.config#>>'{block,materialName}','questions',nullif(jsonb_array_length(i.content->'questions'),0),
          'answered',nullif(ans.qty,0),'correct',case when starts_with(i.config#>>'{block,method}','guided-final:') then ans.right_count else coalesce(x.score,ans.right_count) end,'finished',x.finished_at,
          'last',greatest(x.started_at,x.finished_at,ans.latest,v.latest),
          'review',nullif(ans.wrong_count,0),'retried',nullif(ans.retry_count,0),
          'goal',case when i.config->>'watch'='true' then greatest(1,least(coalesce((i.config->>'targetViews')::int,1),
            case when i.config->>'youtubePlaylist'='true' then 20 else 10 end)) end,
          'cap',(i.config->>'watchDailyMax')::int,'views',v.dates
        )) order by slot.n),'[]')
        from unnest(case
          when p.tid is null and p.daily and (p.hw).settings ? 'vocabulary' then array[]::uuid[]
          when p.tid is null then array(select id from homework_items where assignment_id=p.id order by position)
          when p.daily and p.practice is not null and p.finished_at is null then
            array(select d.item_id from hw_daily_work(p.hw,p.attempt,p.practice) d join homework_items j on j.id=d.item_id order by j.position)
          else hw_attempt_layout(p.attempt) end) with ordinality slot(item_id,n)
        join homework_items i on i.id=slot.item_id and (i.assignment_id=p.id or i.retired_from=p.id)
        left join homework_item_attempts x on x.attempt_id=p.tid and x.item_id=i.id
        cross join lateral (
          select count(*) qty, count(*) filter(where h.correct) right_count,
            greatest(max(h.answered_at),max((rev.entry->>'finishedAt')::timestamptz),max((rev.entry->>'startedAt')::timestamptz)) latest,
            count(*) filter(where i.config#>>'{block,autoReview}'='true' and i.config#>>'{block,method}'='material:choice'
              and (not h.correct or rev.entry is not null)) wrong_count,
            count(*) filter(where rev.entry ? 'correct') retry_count
          from homework_answers h cross join lateral (select x.meta->'choiceReview'->(h.q_index::text) entry) rev
          where h.attempt_id=p.tid and h.item_id=i.id
        ) ans
        cross join lateral (
          select jsonb_agg((w.completed_at at time zone 'Asia/Seoul')::date order by w.completed_at)
            filter(where w.completed_at is not null) dates,
            max(w.last_at) filter(where w.watched_sec>0 or w.completed_at is not null) latest
          from homework_watch_views w where w.attempt_id=p.tid and w.item_id=i.id
        ) v
      ),
      'history',case when p.daily then (
        select jsonb_object_agg(r.practice_day,jsonb_build_object('done',r.day_completed,'answered',r.total,'correct',r.score,
          'activities',(select jsonb_agg(jsonb_build_object('title',j.title,'finished',a->>'finished_at',
            'last',coalesce(a->>'finished_at',a->>'started_at'),'id',j.id,'group',j.config#>>'{block,groupKey}',
            'method',j.config#>>'{block,method}','material',j.config#>>'{block,materialName}',
            'review',case when j.config#>>'{block,autoReview}'='true' and j.config#>>'{block,method}'='material:choice'
              then (select count(*) from jsonb_array_elements(r.answers) e where e->>'item_id'=j.id::text and
                (e->>'correct'='false' or a#>'{meta,choiceReview}' ? (e->>'q_index'))) end,
            'retried',(select count(*) from jsonb_each(a#>'{meta,choiceReview}') rev where rev.value ? 'correct'),'questions',nullif(jsonb_array_length(j.content->'questions'),0),
            'answered',(select count(*) from jsonb_array_elements(r.answers) e where e->>'item_id'=j.id::text),
            'correct',(select count(*) from jsonb_array_elements(r.answers) e where e->>'item_id'=j.id::text and e->>'correct'='true'),
            'goal',case when j.config->>'watch'='true' then coalesce((j.config->>'targetViews')::int,1) end,
            'cap',(j.config->>'watchDailyMax')::int,
            'views',(select jsonb_agg(((w->>'completed_at')::timestamptz at time zone 'Asia/Seoul')::date)
                     from jsonb_array_elements(r.watch_records) w where w->>'item_id'=j.id::text and w->>'completed_at' is not null)
          ) order by j.position) from jsonb_array_elements(r.activities) a join homework_items j on j.id=(a->>'item_id')::uuid
            and (j.assignment_id=p.id or j.retired_from=p.id))))
        from homework_short_rounds r where r.attempt_id=p.tid and r.practice_day between p_from and p_to
      ) end
    ) order by (p.hw).created_at desc,p.id,p.name,p.sid),'[]') from people p
  );
end $$;
revoke all on function public.hw_teacher_schedule(uuid,date,date) from public,anon,authenticated;
grant execute on function public.hw_teacher_schedule(uuid,date,date) to authenticated;
commit;
