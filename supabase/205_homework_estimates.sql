-- Teacher register. Estimate the entire published configuration, never elapsed student time.
-- Keep in sync with estimateMinutes in app/src/lib/homework/build.ts.
begin;
create function public.hw_estimate_seconds(kind text, config jsonb, content jsonb)
returns numeric language plpgsql immutable set search_path=pg_catalog as $$
declare
  b jsonb := config->'block';
  questions jsonb := content->'questions';
  seconds numeric := 0;
  duration numeric;
begin
  if config->>'watch'='true' then
    seconds := 240 * greatest(1, (config->>'targetViews')::numeric);
  elsif kind='shadowing' then
    seconds := 45 * coalesce(jsonb_array_length(content->'lines'),0);
  elsif coalesce(jsonb_array_length(questions),0)=0 and jsonb_typeof(b)='object' then
    if b->>'method' in ('material:learn','material:sceneWords') then
      seconds := 1 + 3 * case b->>'listenCount' when '1' then 1 when '3' then 3 else 2 end;
    elsif b->>'method'='flip' then
      select 10 * greatest(1,count(*)) into seconds
        from regexp_split_to_table(b->>'text', E'\n') deck(line)
        where split_part(line,'|',1) ~ '[^[:space:]]';
    elsif b->>'method' in ('material:dub','material:shadow','material:echo') or b->>'type'='video' then
      duration := (b->>'end')::numeric - (b->>'start')::numeric;
      seconds := case when b->>'method'='material:echo' then 2*greatest(1,duration)
                      when b->>'method' in ('material:dub','material:shadow') then greatest(1,duration)
                      when duration>0 then duration else 60 end;
    elsif b->>'type'='speak' then
      seconds := 30 + 10 * greatest(1,jsonb_array_length(b->'stages')) * greatest(1,(b->>'repeats')::numeric);
    else
      seconds := 60;
    end if;
  end if;
  if jsonb_array_length(questions)>0 then
    select seconds + sum(case q->>'style'
      when 'match' then 12 when 'sentence' then 40 when 'letters' then 30
      when 'spell' then 35 when 'blank' then 30 when 'content' then 25 else 20 end)
    into seconds from jsonb_array_elements(questions) q;
  end if;
  return seconds;
exception when data_exception then
  -- An older, incomplete activity must not prevent a teacher from opening the class list.
  return null;
end $$;
revoke all on function public.hw_estimate_seconds(text,jsonb,jsonb) from public,anon,authenticated;

-- Preserve the 159 overview contract and compute the estimate in the same item scan.
create or replace function public.hw_class_overview(p_class_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_academy uuid := public.hw_staff_academy();
begin
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc)
    from (
      select a.id, a.title, a.code, a.kind, a.group_id, a.due_at, a.closed_at, a.created_at,
             coalesce(a.target_count, 0) as target_count,
             (select count(*) from public.homework_attempts t where t.assignment_id=a.id and t.finished_at is not null) as done,
             (select count(*) from public.homework_attempts t where t.assignment_id=a.id and t.finished_at is null) as doing,
             (select round(avg(t.score::numeric / nullif(t.total, 0))*100) from public.homework_attempts t where t.assignment_id=a.id and t.finished_at is not null) as avg_pct,
             case when a.settings#>>'{vocabulary,version}'='2' then (a.settings#>>'{vocabulary,minutes}')::int end as paced_minutes,
             case when items.seconds>0 and a.settings#>>'{vocabulary,version}' is distinct from '2' then greatest(1,round(items.seconds *
               case when a.settings#>>'{shortRepeat,minimum}' ~ '^[1-9][0-9]{0,2}$'
                 then (a.settings#>>'{shortRepeat,minimum}')::integer else 1 end / 60)) end as estimated_minutes,
             items.kinds, items.question_count, items.material_workload,
             (select s.name from public.homework_assignment_targets g join public.students s on s.id=g.student_id where g.assignment_id=a.id and a.kind='custom' limit 1) as custom_student
      from (
        select * from public.homework_assignments
        where class_id=p_class_id and academy_id=v_academy
        order by created_at desc limit 60
      ) a
      cross join lateral (
        select jsonb_agg(kind order by position) as kinds, coalesce(sum(q),0) as question_count,
               case when count(seconds)=count(*) then sum(seconds) end as seconds,
               case when exists(select 1 from public.homework_material_assignments m where m.assignment_id=a.id) then jsonb_build_object(
                 'activities', count(distinct coalesce(group_key,id::text)) filter (where q>0 or completion<>'answers' or is_watch or lines>0),
                 'questions', coalesce(sum(q),0),
                 'recordings', count(*) filter (where completion='recording'),
                 'videos', count(*) filter (where completion='watch' or is_watch),
                 'practice', coalesce(sum(case when flip_text is not null then
                   (select count(*) from regexp_split_to_table(flip_text, E'\n') as deck(line) where btrim(split_part(line,'|',1)) <> '')
                   when completion in ('confirm','review') then 1
                   when completion is null and not is_watch then lines else 0 end),0)
               ) end as material_workload
        from (
          select public.hw_estimate_seconds(i.kind,i.config,i.content) as seconds,
                 i.id, i.position, i.kind, i.config#>>'{block,groupKey}' as group_key,
                 i.config#>>'{block,completion}' as completion,
                 case when i.kind='game' and i.config#>>'{block,groupKey}'='review-game:flip'
                   and i.config#>>'{block,method}'='flip' then i.config#>>'{block,text}' end as flip_text,
                 coalesce(i.config->>'watch','false')='true' as is_watch,
                 case when i.kind='shadowing' then jsonb_array_length(coalesce(i.content->'lines','[]'::jsonb)) else 0 end as lines,
                 jsonb_array_length(coalesce(i.content->'questions','[]'::jsonb)) as q
          from public.homework_items i where i.assignment_id=a.id
          offset 0 -- Evaluate each activity estimate only once before counting and summing.
        ) snapshot
      ) items
    ) x
  ), '[]'::jsonb);
end $$;
notify pgrst,'reload schema';
commit;
