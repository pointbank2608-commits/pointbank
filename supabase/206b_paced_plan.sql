begin;
set local lock_timeout='5s';
-- Internal key order is new, review, then undiagnosed (an entry can occur in both
-- the diagnostic and practice portions). Only counts are exposed by the portal.
create function public.hw_paced_plan(a public.homework_assignments,t public.homework_attempts,p_day date)
returns jsonb language sql stable set search_path=pg_catalog,public as $$
 with words as materialized (
   select i.position,i.config#>>'{block,vocabularyKey}' k, d.day introduced,
     coalesce(d.reviewed_day,d.day) practiced,dx.correct,
     (select count(*) from public.homework_daily_recall r where r.attempt_id=t.id and r.item_id=i.id) hits
   from public.homework_items i
   left join public.homework_vocabulary_introductions d on d.attempt_id=t.id and d.word_key=i.config#>>'{block,vocabularyKey}'
   left join public.homework_paced_diagnosis dx on dx.attempt_id=t.id and dx.word_key=i.config#>>'{block,vocabularyKey}'
   where i.assignment_id=a.id and i.config#>>'{block,groupKey}'='daily-word-check'
 ), totals as (
   select count(*) total,count(*) filter(where introduced is null) unseen,
     count(*) filter(where correct is null) diagnosis,count(*) filter(where hits>=2) confirmed,
     (a.due_at at time zone 'Asia/Seoul')::date-p_day+1 days,
     (a.settings#>>'{vocabulary,minutes}')::int minutes,
     (a.settings#>>'{vocabulary,secondsPerWord}')::int seconds,
     (a.due_at at time zone 'Asia/Seoul')::date-(a.created_at at time zone 'Asia/Seoul')::date>=2 reserve
   from words
 ), quota as (
   select *,ceil(unseen::numeric/greatest(1,days-reserve::int))::int fresh from totals
 ), budget as (
   select *,fresh*seconds+diagnosis*6 base from quota
 ), sizes as (
   select *,least(total-unseen,greatest(1,minutes*9/25,(minutes*60-base)/25)) reviews from budget
 ), picked as (
   (select k,0 part,position from words where introduced is null
    order by correct asc nulls first,position limit (select fresh from sizes))
   union all
   (select k,1,position from words where introduced<p_day
    order by hits>=2,practiced, hits,correct asc nulls first,position limit (select reviews from sizes))
   union all
   select k,2,position from words where correct is null
 )
 select jsonb_build_object('paced',true,'keys',coalesce((select jsonb_agg(k order by part,position) from picked),'[]'),
   'new',fresh,'review',reviews,'diagnosis',diagnosis,'total',total,'unseen',unseen,
   'confirmed',confirmed,'remaining',total-confirmed,'days',days,'minutes',minutes,
   'expected',ceil((base+25*reviews)/60.0),'atRisk',base+25*reviews>minutes*60)
 from sizes
$$;
revoke all on function public.hw_paced_plan(public.homework_assignments,public.homework_attempts,date) from public,anon,authenticated;
commit;
