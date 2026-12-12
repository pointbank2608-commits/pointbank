begin;
set local lock_timeout='5s';
alter function public.hw_daily_work(public.homework_assignments,public.homework_attempts,date) rename to hw_daily_before_vocab_games;
create function public.hw_daily_work(a public.homework_assignments,t public.homework_attempts,p_day date)
returns table(item_id uuid,group_key text,word_check boolean,done_today boolean)
language sql stable set search_path=pg_catalog,public as $$
 select * from public.hw_daily_before_vocab_games(a,t,p_day)
 union all
 select i.id,i.config#>>'{block,groupKey}',false,x.finished_at is not null and (x.finished_at at time zone 'Asia/Seoul')::date=p_day
 from public.homework_items i left join public.homework_item_attempts x on x.item_id=i.id and x.attempt_id=t.id
 cross join lateral (select coalesce((select to_jsonb(d.word_keys) from public.homework_vocabulary_days d where d.attempt_id=t.id and d.day=p_day),
   public.hw_vocabulary_plan(a,t,p_day)->'keys') keys) today
 where a.settings ? 'vocabulary' and i.assignment_id=a.id and i.config#>'{block,vocabularyKeys}' is not null
   and exists(select from jsonb_array_elements_text(i.config#>'{block,vocabularyKeys}') k where today.keys ? k)
   and not exists(select from jsonb_array_elements_text(i.config#>'{block,vocabularyKeys}') k where not today.keys ? k
     and not exists(select from public.homework_vocabulary_introductions d where d.attempt_id=t.id and d.word_key=k and d.day<=p_day))
$$;

alter function public.hw_daily_roll(uuid) rename to hw_roll_before_vocab_games;
create function public.hw_daily_roll(p_token uuid) returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare t public.homework_attempts; a public.homework_assignments; next_token uuid; ids uuid[]; actual jsonb;
begin
  select * into t from public.homework_attempts where token=p_token for update;
  select * into a from public.homework_assignments where id=t.assignment_id;
  next_token:=public.hw_roll_before_vocab_games(p_token);
  if next_token=p_token or a.settings#>>'{vocabulary,gamesVersion}' is distinct from '1' then return next_token; end if;
  select array_agg(id) into ids from public.homework_items where assignment_id=a.id and config#>'{block,vocabularyKeys}' is not null;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into actual from public.homework_item_attempts x where x.attempt_id=t.id and x.item_id=any(ids);
  update public.homework_short_rounds set activities=coalesce(activities,'[]')||actual where attempt_id=t.id and round_no=t.short_round;
  delete from public.homework_item_attempts where attempt_id=t.id and item_id=any(ids);
  return next_token;
end $$;

alter function public.hw_state(uuid) rename to hw_state_before_vocab_games;
create function public.hw_state(p_token uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare s jsonb:=public.hw_state_before_vocab_games(p_token); t public.homework_attempts; rows jsonb;
begin
  if not s ? 'vocabulary' or (s->>'finished')::boolean then return s; end if;
  select * into t from public.homework_attempts where token=p_token;
  if not exists(select from public.homework_items where assignment_id=t.assignment_id and config#>'{block,vocabularyKeys}' is not null) then return s; end if;
  -- Check previously introduced words before the games reveal them again.
  select jsonb_agg(i order by case when i#>>'{config,block,groupKey}'='daily-word-check' and exists(
    select from public.homework_vocabulary_introductions d where d.attempt_id=t.id and d.word_key=i#>>'{config,block,vocabularyKey}'
      and d.day<(now() at time zone 'Asia/Seoul')::date) then 0 when i#>'{config,block,vocabularyKeys}' is not null then 2 else 1 end,n)
    into rows from jsonb_array_elements(s->'items') with ordinality e(i,n);
  return jsonb_set(s,'{items}',coalesce(rows,'[]'));
end $$;

-- Known game-first help is excluded from the independent check; retries are still not new evidence.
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
      and (not a.settings ? 'vocabulary' or (exists(select from public.homework_vocabulary_introductions d
        where d.attempt_id=new.attempt_id and d.day<(h.answered_at at time zone 'Asia/Seoul')::date and i.config#>>'{block,vocabularyKey}'=d.word_key)
        and not exists(select from public.homework_item_attempts x join public.homework_items g on g.id=x.item_id
          where x.attempt_id=new.attempt_id and g.config#>'{block,vocabularyKeys}' ? (i.config#>>'{block,vocabularyKey}')
            and x.finished_at<=h.answered_at and (x.finished_at at time zone 'Asia/Seoul')::date=(h.answered_at at time zone 'Asia/Seoul')::date)))
    on conflict do nothing;
  return new;
end $$;
revoke all on function public.hw_daily_before_vocab_games(public.homework_assignments,public.homework_attempts,date),
 public.hw_daily_work(public.homework_assignments,public.homework_attempts,date),public.hw_roll_before_vocab_games(uuid),
 public.hw_state_before_vocab_games(uuid),public.hw_daily_roll(uuid),public.hw_state(uuid) from public,anon,authenticated;
grant execute on function public.hw_daily_roll(uuid),public.hw_state(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
