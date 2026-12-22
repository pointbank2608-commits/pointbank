-- Fixed word quotas share the daily runner, archive, issue calendar, stamps and request idempotency.
begin;
set local lock_timeout='5s';
alter function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) rename to hw_assign_before_fixed_words;
create function public.hw_assign_draft(p_class uuid,p_draft jsonb,p_students uuid[],p_due timestamptz,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare spec jsonb:=p_draft->'issueDays'; r jsonb; cutoff timestamptz; first_issue timestamptz;
  first_date date; last_date date; quota int; n int;
begin
  if spec is null or not p_draft ? 'vocabulary' then
    return hw_assign_before_fixed_words(p_class,p_draft,p_students,p_due,p_request);
  end if;
  cutoff:=hw_issue_deadline(spec);
  first_date:=(spec->>'start')::date;
  last_date:=(spec->>'end')::date;
  quota:=(p_draft#>>'{vocabulary,dailyLimit}')::int;
  if jsonb_typeof(spec->'review') is distinct from 'boolean'
    or p_draft#>>'{vocabulary,version}' is distinct from '1'
    or p_draft->>'dailySchedule' is distinct from 'deadline'
    or (p_due at time zone 'Asia/Seoul')::date is distinct from last_date
    or not hw_issue_day(spec,last_date) or last_date-first_date not between 0 and 34999
    or quota is null or quota not between 1 and 100 then raise exception 'invalid_word_schedule'; end if;
  select count(*) into n from jsonb_array_elements(p_draft->'items') i
    where i#>>'{config,block,groupKey}'='daily-word-check';
  if n<quota or n>5000 or (n+quota-1)/quota<>(select count(*) from generate_series(0,last_date-first_date) d
    where hw_issue_day(spec,first_date+d)) then raise exception 'invalid_word_days'; end if;
  -- The pre-216 RPC still validates the complete vocabulary, staff, roster and request digest.
  r:=hw_assign_before_issue_days(p_class,p_draft,p_students,cutoff,p_request);
  update homework_assignments set settings=settings||jsonb_build_object('issueDays',spec,'fixedWords',true)
    where id=(r->>'id')::uuid and not settings ? 'issueDays';
  if found then
    if first_date<(now() at time zone 'Asia/Seoul')::date then raise exception 'issue_start_in_past'; end if;
    first_issue:=hw_first_issue(spec)::timestamp at time zone 'Asia/Seoul';
    if first_issue>now() then
      update parent_push_queue set next_at=first_issue,created_at=first_issue
      where assignment_id=(r->>'id')::uuid and source='online' and event='published' and not done and tries=0;
    end if;
  end if;
  return r;
end $$;
revoke all on function public.hw_assign_before_fixed_words(uuid,jsonb,uuid[],timestamptz,uuid),
  public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) to authenticated;

-- Editing a fixed deadline must not truncate the promised word range.
create function public.hw_guard_fixed_deadline() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  if (old.due_at at time zone 'Asia/Seoul')::date is distinct from (new.due_at at time zone 'Asia/Seoul')::date
    then raise exception 'fixed_word_deadline'; end if;
  return new;
end $$;
create trigger hw_guard_fixed_deadline before update of due_at on public.homework_assignments
  for each row when (old.settings ? 'fixedWords') execute function public.hw_guard_fixed_deadline();

alter function public.hw_vocabulary_plan(public.homework_assignments,public.homework_attempts,date) rename to hw_plan_before_fixed;
create function public.hw_vocabulary_plan(a public.homework_assignments,t public.homework_attempts,p_day date)
returns jsonb language plpgsql stable set search_path=pg_catalog,public as $$
declare spec jsonb:=a.settings->'issueDays'; quota int; offset_words int; doc jsonb; frozen jsonb; study_day int;
begin
  if not a.settings ? 'fixedWords' then return hw_plan_before_fixed(a,t,p_day); end if;
  quota:=(a.settings#>>'{vocabulary,dailyLimit}')::int;
  select plan into frozen from homework_vocabulary_days where attempt_id=t.id and day=p_day;
  select count(*) into study_day from generate_series(0,least(p_day,(spec->>'end')::date)-(spec->>'start')::date) d
    where hw_issue_day(spec,(spec->>'start')::date+d);
  offset_words:=(study_day-1)*quota;
  -- The archived initial answers are evidence. A missing answer or a same-day retry is not a recall hit.
  with wrong as (
    select i.config#>>'{block,vocabularyKey}' k,max(ans.d) missed
    from (
      select (h->>'item_id')::uuid id,r.practice_day d
      from homework_short_rounds r cross join lateral jsonb_array_elements(r.answers) h
      where r.attempt_id=t.id and r.practice_day<=p_day and h->'correct'='false'::jsonb
      union all
      select h.item_id,(h.answered_at at time zone 'Asia/Seoul')::date
      from homework_answers h where h.attempt_id=t.id and not h.correct
    ) ans join homework_items i on i.id=ans.id and i.assignment_id=a.id
    group by 1
  ), words as (
    select row_number() over(order by i.position) pos,i.config#>>'{block,vocabularyKey}' k,
      d.day introduced,coalesce(d.reviewed_day,d.day) practiced,w.missed,
      (select count(*) from homework_daily_recall h where h.attempt_id=t.id and h.item_id=i.id
        and h.day>coalesce(w.missed,d.day)) hits
    from homework_items i
    left join homework_vocabulary_introductions d on d.attempt_id=t.id and d.word_key=i.config#>>'{block,vocabularyKey}'
    left join wrong w on w.k=i.config#>>'{block,vocabularyKey}'
    where i.assignment_id=a.id and i.config#>>'{block,groupKey}'='daily-word-check'
  ), picks as (
    select k,pos,0 priority from words where pos>offset_words and pos<=offset_words+quota
    union all
    (select k,pos,1 from words where pos<=offset_words and introduced is null order by pos limit quota)
    union all
    (select k,pos,2 from words where pos<=offset_words and introduced is not null
      and (spec->>'review')::boolean and missed<p_day and hits<2 order by practiced,pos limit quota*2)
  ), active as (select * from picks where hw_issue_day(spec,p_day))
  select jsonb_build_object('fixed',true,'dayNumber',study_day,
    'keys',coalesce((select jsonb_agg(k order by priority,pos) from active),'[]'),
    'new',(select count(*) from active where priority=0),'catchUp',(select count(*) from active where priority=1),
    'review',(select count(*) from active where priority=2),
    'days',(spec->>'end')::date-p_day+1,'atRisk',false)
    || coalesce(frozen,'{}'::jsonb)
    || jsonb_build_object('total',count(*),'unseen',count(*) filter(where introduced is null),
       'confirmed',count(*) filter(where hits>=2),'remaining',count(*) filter(where hits<2),
       'unresolved',count(*) filter(where missed is not null and hits<2)) into doc from words;
  -- A word counts only when all required parts of today's active layout are finished.
  -- Use the frozen order (fresh, catch-up, review), including after a late retry.
  with selected as (
    select k,ord from jsonb_array_elements_text(doc->'keys') with ordinality s(k,ord)
  ), completed as (
    select s.ord from selected s join homework_items i on i.assignment_id=a.id and i.config#>>'{block,vocabularyKey}'=s.k
    left join homework_item_attempts x on x.item_id=i.id and x.attempt_id=t.id
    where i.config#>>'{block,groupKey}'='daily-word-check' or s.ord<=(doc->>'new')::int+(doc->>'catchUp')::int
    group by s.ord having bool_and(coalesce((x.finished_at at time zone 'Asia/Seoul')::date=p_day,false))
  )
  select doc||jsonb_build_object('studyDays',((doc->>'total')::int+quota-1)/quota,
      'freshDone',count(*) filter(where ord<=(doc->>'new')::int),
      'reviewDone',count(*) filter(where ord>(doc->>'new')::int+(doc->>'catchUp')::int),
      'todayDone',count(*)) into doc from completed;
  return doc;
end $$;
revoke all on function public.hw_vocabulary_plan(public.homework_assignments,public.homework_attempts,date),
  public.hw_guard_fixed_deadline() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
