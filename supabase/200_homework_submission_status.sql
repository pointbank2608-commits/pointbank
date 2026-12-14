-- A portal visit must not open an attempt, mark it seen, freeze daily work or start a sensor run.
begin;
set local lock_timeout = '5s';

create function public.hw_submission_candidate(a public.homework_assignments, t public.homework_attempts)
returns jsonb language plpgsql set search_path=pg_catalog,public as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
  layout uuid[] := public.hw_attempt_layout(t);
  round_key text := coalesce(t.short_round,1)::text;
  reviews jsonb;
begin
  if t.finished_at is not null or a.closed_at is not null or a.due_at < now() then return null; end if;
  if a.settings ? 'dailySchedule' then
    if t.completed_day=today or coalesce(t.practice_day,(t.started_at at time zone 'Asia/Seoul')::date)<>today then return null; end if;
    round_key := today::text;
    layout := array(select id from unnest(layout) id where id in
      (select item_id from public.hw_daily_work(a,t,today)));
  end if;

  -- Mirror the runner's selected activities, including non-question cards. Watch-only and
  -- kids shadowing sessions finish directly and never display the submission card.
  if not exists(select from public.homework_items i where i.id=any(layout)
      and not coalesce((i.config->>'watch')::boolean,false)
      and not (i.kind='shadowing' and coalesce((i.config->>'kids')::boolean,false)))
    or exists(select from unnest(layout) slots(required_id) where not exists(
      select from public.homework_item_attempts x where x.attempt_id=t.id and x.item_id=required_id and x.finished_at is not null))
    then return null;
  end if;
  -- Use the same required choice review check as final submission (197). A wrong retry counts.
  begin
    perform public.hw_require_reviews(t);
  exception when raise_exception then
    if sqlerrm='incomplete' then return null; end if;
    raise;
  end;

  -- Older meaning retries and word practice use device bookmarks. Only send items
  -- with potential outstanding work, never voice paths, transcripts or the attempt token.
  select jsonb_agg(jsonb_build_object('item',public.hw_public_item(i),
    'meta',jsonb_build_object('recordingCheck',x.meta->'recordingCheck','missedRounds',x.meta->'missedRounds'),
    'misses',misses.data) order by i.position) into reviews
  from public.homework_items i join public.homework_item_attempts x on x.item_id=i.id and x.attempt_id=t.id
  cross join lateral (
    select jsonb_agg(jsonb_build_object('index',h.q_index,'answer',public.hw_answer_text(i.content->'questions'->h.q_index))) data
    from public.homework_answers h where h.attempt_id=t.id and h.item_id=i.id and not h.correct
  ) misses
  where i.id=any(layout) and (x.meta->>'recordingCheck'='different' or x.meta->'missedRounds' <> '[]'::jsonb
    or (misses.data is not null and not coalesce(i.config#>>'{block,method}'='material:choice'
      and i.config->'block' ? 'autoReview',false)));
  if reviews is null then return 'true'::jsonb; end if;
  return jsonb_build_object('round',round_key,'reviews',reviews,
    'scope',encode(sha256(convert_to(t.token::text,'UTF8')),'hex'));
end $$;
revoke all on function public.hw_submission_candidate(public.homework_assignments,public.homework_attempts) from public,anon,authenticated;

alter function public.student_home(uuid) rename to student_home_before_submission_status;
revoke all on function public.student_home_before_submission_status(uuid) from public,anon,authenticated;
create function public.student_home(p_token uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare home jsonb := public.student_home_before_submission_status(p_token); rows jsonb;
begin
  if jsonb_typeof(home->'homework') is distinct from 'array' or home#>>'{features,homework}' is distinct from 'true' then return home; end if;
  select coalesce(jsonb_agg(case when t.id is null then entry else
    entry || jsonb_build_object('submission',public.hw_submission_candidate(a,t)) end order by ord),'[]'::jsonb) into rows
  from jsonb_array_elements(home->'homework') with ordinality e(entry,ord)
  left join public.homework_assignment_targets g on g.access_token=entry->>'access' and entry->>'started'='true' and entry->>'done'='false'
  left join public.homework_assignments a on a.id=g.assignment_id
  left join public.homework_attempts t on t.assignment_id=a.id and t.student_id=g.student_id and t.finished_at is null;
  return jsonb_set(home,'{homework}',rows);
end $$;
revoke all on function public.student_home(uuid) from public;
grant execute on function public.student_home(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
