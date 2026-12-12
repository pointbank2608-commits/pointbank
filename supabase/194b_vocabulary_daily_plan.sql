begin;
set local lock_timeout='5s';
create function public.hw_vocabulary_plan(a public.homework_assignments,t public.homework_attempts,p_day date) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
 with words as (
   select i.id,i.position,i.config#>>'{block,vocabularyKey}' key,
     (select d.day from public.homework_vocabulary_introductions d where d.attempt_id=t.id
        and i.config#>>'{block,vocabularyKey}'=d.word_key) introduced,
     (select coalesce(d.reviewed_day,d.day) from public.homework_vocabulary_introductions d where d.attempt_id=t.id
        and i.config#>>'{block,vocabularyKey}'=d.word_key) practiced,
     (select count(*) from public.homework_daily_recall h where h.attempt_id=t.id and h.item_id=i.id and h.day<p_day) hits,
     (select count(*) from public.homework_daily_recall h where h.attempt_id=t.id and h.item_id=i.id) all_hits
   from public.homework_items i where i.assignment_id=a.id and i.config#>>'{block,groupKey}'='daily-word-check'
 ), totals as (
   select count(*) total,count(*) filter(where introduced is null) unseen,count(*) filter(where all_hits>=2) confirmed,
     coalesce(sum(greatest(0,2-hits)) filter(where introduced is not null),0) recall_needed from words
 ), limits as (
   select (a.settings#>>'{vocabulary,dailyLimit}')::int cap,
     (a.due_at at time zone 'Asia/Seoul')::date-p_day+1 days,totals.* from totals
 ), picked as (
   (select key,0 priority,position from words where introduced is null order by position limit
     (select case when a.settings->>'dailySchedule'='target' then least(cap,greatest(0,ceil(unseen::numeric/greatest(1,days-2))::int)) else cap end from limits))
   union all
   (select key,1 priority,position from words where introduced<p_day and
      (hits<2 or (a.settings->>'dailySchedule'='deadline' and practiced<=p_day-7))
     order by (hits>=2),practiced nulls first,position limit (select cap*2 from limits))
 )
 select jsonb_build_object('keys',coalesce((select to_jsonb(word_keys) from public.homework_vocabulary_days where attempt_id=t.id and day=p_day),(select jsonb_agg(key order by priority,position) from picked),'[]'),
   'new',coalesce((select (plan->>'new')::int from public.homework_vocabulary_days where attempt_id=t.id and day=p_day),(select count(*) from picked where priority=0)),
   'review',coalesce((select (plan->>'review')::int from public.homework_vocabulary_days where attempt_id=t.id and day=p_day),(select count(*) from picked where priority=1)),
   'total',total,'confirmed',confirmed,'remaining',total-confirmed,'unseen',unseen,'days',days,
   'atRisk',coalesce(a.settings->>'dailySchedule'='target' and
     (unseen>cap*greatest(0,days-2) or recall_needed>cap*2*greatest(0,days) or
       exists(select from words where hits<greatest(0,3-days) and introduced is not null)),false)) from limits
$$;
create function public.hw_vocabulary_freeze(p_token uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare t public.homework_attempts; a public.homework_assignments; plan jsonb; v_day date:=(now() at time zone 'Asia/Seoul')::date;
begin
  t:=public.hw_attempt_for(p_token,true);
  select * into a from public.homework_assignments where id=t.assignment_id;
  if not a.settings ? 'vocabulary' or t.finished_at is not null or a.due_at<now() or a.closed_at is not null then return; end if;
  perform 1 from public.homework_attempts where id=t.id for update;
  if exists(select from public.homework_vocabulary_days d where d.attempt_id=t.id and d.day=v_day) then return; end if;
  plan:=public.hw_vocabulary_plan(a,t,v_day);
  insert into public.homework_vocabulary_days values(t.id,v_day,array(select jsonb_array_elements_text(plan->'keys')),plan);
end $$;

alter function public.hw_daily_work(public.homework_assignments,public.homework_attempts,date) rename to hw_daily_work_before_vocabulary;
create function public.hw_daily_work(a public.homework_assignments,t public.homework_attempts,p_day date)
returns table(item_id uuid,group_key text,word_check boolean,done_today boolean)
language sql stable set search_path=pg_catalog,public as $$
 select * from public.hw_daily_work_before_vocabulary(a,t,p_day) where not a.settings ? 'vocabulary'
 union all
 select i.id,coalesce(i.config#>>'{block,groupKey}',i.id::text),i.config#>>'{block,groupKey}'='daily-word-check',
   x.finished_at is not null and (x.finished_at at time zone 'Asia/Seoul')::date=p_day
 from public.homework_items i
 left join public.homework_item_attempts x on x.item_id=i.id and x.attempt_id=t.id
 where a.settings ? 'vocabulary' and i.assignment_id=a.id
   and (i.config#>>'{block,groupKey}'='daily-word-check' or not exists(
     select from public.homework_vocabulary_introductions d where d.attempt_id=t.id and d.day<p_day
       and i.config#>>'{block,vocabularyKey}'=d.word_key))
   and i.config#>>'{block,vocabularyKey}' in (
   select jsonb_array_elements_text(coalesce((select to_jsonb(d.word_keys) from public.homework_vocabulary_days d
      where d.attempt_id=t.id and d.day=p_day),public.hw_vocabulary_plan(a,t,p_day)->'keys')))
$$;

-- A correct answer during initial introduction is practice, not delayed recall.
create or replace function public.hw_daily_record_recall() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  insert into public.homework_daily_recall
    select new.attempt_id,i.id,(h.answered_at at time zone 'Asia/Seoul')::date
    from public.homework_items i join public.homework_assignments a on a.id=i.assignment_id
    join public.homework_answers h on h.item_id=i.id and h.attempt_id=new.attempt_id and h.q_index=0 and h.correct
    where i.id=new.item_id and (a.settings->>'dailySchedule'='mastery' or a.settings ? 'vocabulary')
      and i.config#>>'{block,groupKey}'='daily-word-check'
      and (h.answered_at at time zone 'Asia/Seoul')::date=(new.finished_at at time zone 'Asia/Seoul')::date
      and i.content#>>'{questions,0,gen}'='daily-word-check-v1'
      and (not a.settings ? 'vocabulary' or exists(select from public.homework_vocabulary_introductions d
        where d.attempt_id=new.attempt_id and d.day<(h.answered_at at time zone 'Asia/Seoul')::date
        and i.config#>>'{block,vocabularyKey}'=d.word_key))
    on conflict do nothing;
  return new;
end $$;
revoke all on function public.hw_vocabulary_plan(public.homework_assignments,public.homework_attempts,date),
  public.hw_vocabulary_freeze(uuid),public.hw_daily_work(public.homework_assignments,public.homework_attempts,date),
  public.hw_daily_work_before_vocabulary(public.homework_assignments,public.homework_attempts,date) from public,anon,authenticated;
commit;
