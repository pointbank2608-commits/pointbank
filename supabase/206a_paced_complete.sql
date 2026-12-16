begin;
set local lock_timeout='5s';
-- Every selected activity must be done before the day can close. The diagnostic is
-- not repeated on practice days, so the legacy all-items introduction test may not fire.
create function public.hw_paced_complete() returns trigger language plpgsql security definer
set search_path=pg_catalog,public as $$
begin
  insert into public.homework_vocabulary_introductions(attempt_id,word_key,day)
    select new.id,k,d.day from public.homework_vocabulary_days d
    cross join lateral unnest(d.word_keys) with ordinality e(k,n)
    where d.attempt_id=new.id and d.day=(now() at time zone 'Asia/Seoul')::date
      and d.plan->>'paced'='true' and n<=(d.plan->>'new')::int
      and not exists (
        select from public.homework_items i
        left join public.homework_item_attempts x on x.item_id=i.id and x.attempt_id=new.id
        where i.assignment_id=new.assignment_id and i.config#>>'{block,vocabularyKey}'=k
          and i.config#>>'{block,groupKey}' not in ('daily-word-check','paced-diagnosis')
          and (x.finished_at at time zone 'Asia/Seoul')::date is distinct from d.day
      )
    on conflict do nothing;
  return new;
end $$;
revoke all on function public.hw_paced_complete() from public,anon,authenticated;
create trigger hw_paced_complete after update of completed_day,finished_at on public.homework_attempts
for each row when ((new.completed_day is not null and new.completed_day is distinct from old.completed_day)
  or (old.finished_at is null and new.finished_at is not null))
execute function public.hw_paced_complete();
commit;
