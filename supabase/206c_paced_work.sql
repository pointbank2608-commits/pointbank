begin;
set local lock_timeout='5s';
alter function public.hw_daily_work(public.homework_assignments,public.homework_attempts,date) rename to hw_daily_before_paced;
create function public.hw_daily_work(a public.homework_assignments,t public.homework_attempts,p_day date)
returns table(item_id uuid,group_key text,word_check boolean,done_today boolean)
language plpgsql stable set search_path=pg_catalog,public as $$
declare doc jsonb; n int; r int; fresh jsonb; rev jsonb; dx jsonb;
begin
 if a.settings#>>'{vocabulary,version}' is distinct from '2' then
   return query select * from public.hw_daily_before_paced(a,t,p_day);
   return;
 end if;
 doc:=public.hw_vocabulary_plan(a,t,p_day);
 n:=(doc->>'new')::int;
 r:=(doc->>'review')::int;
 select coalesce(jsonb_agg(k) filter(where ord<=n),'[]'),
   coalesce(jsonb_agg(k) filter(where ord>n and ord<=n+r),'[]'),
   coalesce(jsonb_agg(k) filter(where ord>n+r),'[]')
 into fresh,rev,dx from jsonb_array_elements_text(doc->'keys') with ordinality e(k,ord);
 return query
 select i.id,coalesce(b.g,i.id::text),coalesce(b.g='daily-word-check',false),
   x.finished_at is not null and (x.finished_at at time zone 'Asia/Seoul')::date=p_day
 from public.homework_items i
 left join public.homework_item_attempts x on x.item_id=i.id and x.attempt_id=t.id
 cross join lateral (select i.config#>>'{block,groupKey}' g,i.config#>>'{block,vocabularyKey}' w,
                           i.config#>'{block,vocabularyKeys}' game) b
 where i.assignment_id=a.id and case
   when b.g='paced-diagnosis' then dx ? b.w
   when b.g='daily-word-check' then rev ? b.w
   when b.game is not null then
     exists(select from jsonb_array_elements_text(b.game) k where (fresh||rev) ? k)
     and not exists(select from jsonb_array_elements_text(b.game) k where not (fresh||rev) ? k
       and not exists(select from public.homework_vocabulary_introductions d where d.attempt_id=t.id and d.word_key=k and d.day<=p_day))
   else fresh ? b.w end;
end $$;
revoke all on function public.hw_daily_work(public.homework_assignments,public.homework_attempts,date) from public,anon,authenticated;
commit;
