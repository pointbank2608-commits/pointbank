-- Enrich existing authorized rows. Preserve the frozen item order of past submissions.
begin;
alter function public.student_home(uuid) rename to student_home_before_activity_counts;
revoke all on function public.student_home_before_activity_counts(uuid) from public,anon,authenticated;
create function public.student_home(p_token uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb:=public.student_home_before_activity_counts(p_token); rows jsonb; points jsonb;
begin
  if result ? 'error' or jsonb_typeof(result->'homework') is distinct from 'array' then return result; end if;
  select coalesce(jsonb_agg(entry || jsonb_build_object('activity_count',counts.n,'started',t.id is not null)
    order by ord),'[]'::jsonb) into rows
  from jsonb_array_elements(result->'homework') with ordinality entries(entry,ord)
  join public.homework_assignment_targets g on g.access_token=entry->>'access'
  left join public.homework_attempts t on t.assignment_id=g.assignment_id and t.student_id=g.student_id
  cross join lateral (select count(distinct coalesce(i.config->'block'->>'groupKey',i.id::text)) n
    from public.homework_items i where case when t.finished_at is not null
      then i.id=any(public.hw_attempt_layout(t)) else i.assignment_id=g.assignment_id end) counts;
  select jsonb_build_object('balance',b.balance,'unit',a.point_unit) into points
    from public.student_balances b join public.academies a on a.id=b.academy_id
    where b.student_id=public.student_session_student(p_token);
  return jsonb_set(result,'{homework}',rows) || jsonb_build_object('points',points);
end $$;
alter function public.hw_state(uuid) rename to hw_state_before_completion_date;
revoke all on function public.hw_state_before_completion_date(uuid) from public,anon,authenticated;
create function public.hw_state(p_token uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb:=public.hw_state_before_completion_date(p_token);
begin
  if result->>'finished'='true' then
    return result || jsonb_build_object('finished_at',(select finished_at from public.homework_attempts where token=p_token));
  end if;
  return result;
end $$;
revoke all on function public.student_home(uuid),public.hw_state(uuid) from public;
grant execute on function public.student_home(uuid),public.hw_state(uuid) to anon,authenticated;

create function public.hw_student_recording_path(p_token uuid,p_item uuid) returns text
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare attempt public.homework_attempts:=public.hw_attempt_for(p_token,true); path text;
begin
  if attempt.finished_at is null or not (p_item=any(public.hw_attempt_layout(attempt))) then return null; end if;
  select a.meta->>'recording' into path from public.homework_item_attempts a
    where a.attempt_id=attempt.id and a.item_id=p_item and a.finished_at is not null;
  if path like attempt.id::text || '/' || p_item::text || '/%' then return path; end if;
  return null;
end $$;
revoke all on function public.hw_student_recording_path(uuid,uuid) from public,anon,authenticated;
grant execute on function public.hw_student_recording_path(uuid,uuid) to service_role;
commit;
