begin;

create function public.hw_watch_calendar(p_student uuid,p_from date,p_to date,p_parent boolean)
returns jsonb language sql stable set search_path=pg_catalog,public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind','watch','day',(w.earned_at at time zone 'Asia/Seoul')::date,
    'title',w.title,'video',w.video,'views',w.view_number,'target',w.target
  ) order by w.earned_at,w.view_id),'[]'::jsonb)
  from homework_watch_stamps w join students s on s.id=w.student_id and s.academy_id=w.academy_id
  left join parent_class_channels c on c.class_id=s.class_id
  where w.student_id=p_student and w.earned_at>=p_from::timestamp at time zone 'Asia/Seoul'
    and w.earned_at<(p_to+1)::timestamp at time zone 'Asia/Seoul'
    and (not p_parent or (s.archived_at is null and (parent_channels(s.class_id)->>'completed')::boolean
      and w.earned_at>=coalesce((c.enabled_since->>'completed')::timestamptz,'-infinity')
      and exists(select from parent_homework_rows h where h.source='online' and h.student_id=s.id and h.assignment_id=w.assignment_id)))
$$;
revoke all on function public.hw_watch_calendar(uuid,date,date,boolean) from public,anon,authenticated;

alter function public.student_stamps(uuid,date,date) rename to student_stamps_before_watch;
alter function public.parent_calendar(text,date,date) rename to parent_calendar_before_watch;
revoke all on function public.student_stamps_before_watch(uuid,date,date),public.parent_calendar_before_watch(text,date,date) from public,anon,authenticated;

create function public.student_stamps(p_token uuid,p_from date,p_to date) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare original jsonb:=student_stamps_before_watch(p_token,p_from,p_to);
begin
  if jsonb_typeof(original)<>'array' then return original; end if;
  return original || hw_watch_calendar(student_session_student(p_token),p_from,p_to,false);
end $$;

create function public.parent_calendar(p_token text,p_from date,p_to date) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
  select parent_calendar_before_watch(p_token,p_from,p_to) ||
    hw_watch_calendar((parent_resolve(p_token)).student_id,p_from,p_to,true)
$$;
revoke all on function public.student_stamps(uuid,date,date),public.parent_calendar(text,date,date) from public;
grant execute on function public.student_stamps(uuid,date,date),public.parent_calendar(text,date,date) to anon,authenticated;
notify pgrst,'reload schema';
commit;
