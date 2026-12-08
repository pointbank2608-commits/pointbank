begin;
alter function public.student_home(uuid) rename to student_home_before_daily;
create function public.student_home(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare home jsonb:=public.student_home_before_daily(p_token); rows jsonb; day date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if jsonb_typeof(home->'homework') is distinct from 'array' or home->'features'->>'homework' is distinct from 'true' then return home; end if;
  -- Enrich the existing authorized cards in place. Never introduce a second target or link.
  select coalesce(jsonb_agg(case when a.settings ? 'dailySchedule' then
    entry || jsonb_build_object('daily',jsonb_build_object('mode',a.settings->>'dailySchedule',
      'day',day,'done',coalesce(t.completed_day=day,false),'expired',coalesce(a.due_at<now() or a.closed_at is not null,false),
      'words',case when a.settings->>'dailySchedule'='mastery' then load.checks else load.words end,'activities',load.activities,
      'unconfirmed',case when a.settings->>'dailySchedule'='mastery' and t.finished_at is not null then
        (select count(*) from public.homework_items i where i.id=any(public.hw_attempt_layout(t)) and i.config#>>'{block,groupKey}'='daily-word-check'
          and (select count(*) from public.homework_daily_recall h where h.attempt_id=t.id and h.item_id=i.id)<2) end))
    else entry end order by ord),'[]') into rows
  from jsonb_array_elements(home->'homework') with ordinality e(entry,ord)
    left join public.homework_assignment_targets g on g.access_token=entry->>'access'
    left join public.homework_assignments a on a.id=g.assignment_id
    left join public.homework_attempts t on t.assignment_id=g.assignment_id and t.student_id=g.student_id
    left join lateral (
      with remaining as (select * from public.hw_daily_work(a,t,day) where not done_today and a.settings ? 'dailySchedule'),
      words as (
        select distinct coalesce(q->>'contentId',i.config#>>'{block,materialEntryId}') word_id
        from remaining w join public.homework_items i on i.id=w.item_id
        left join lateral jsonb_array_elements(i.content->'questions') q on true
        where a.settings->>'dailySchedule'='deadline' and
          i.config#>>'{block,method}' in ('material:learn','material:choice','material:say','material:spell')
      )
      select count(*) filter(where word_check) checks, count(distinct group_key) filter(where not word_check) activities,
        (select count(word_id) from words) words from remaining
    ) load on true;
  return jsonb_set(home,'{homework}',rows);
end $$;
revoke all on function public.student_home_before_daily(uuid),public.student_home(uuid) from public,anon,authenticated;
grant execute on function public.student_home(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
