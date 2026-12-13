-- The student preference is independent of the guardian's permission to send
-- speech to the browser provider. No access via the public REST table endpoint.
begin;
create table public.homework_speech_preferences (
  student_id uuid primary key references public.students(id) on delete cascade,
  choice text not null check (choice in ('unset','enabled','recording_only')),
  updated_at timestamptz not null default now()
);
alter table public.homework_speech_preferences enable row level security;
revoke all on public.homework_speech_preferences from public,anon,authenticated;

-- Bound to this guardian and version of the notice. Replacing the linked
-- account or changing the login identity invalidates existing permission.
alter table public.parent_accounts
  add column speech_consent_key bytea,
  add column speech_consent_at timestamptz,
  add column speech_notice_version integer;

create function public.homework_speech_setting(p_student uuid,p_choice text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare current_choice text;
begin
  if p_choice is not null then
    -- Dismissing an old dialog never overwrites a decision from another device.
    insert into public.homework_speech_preferences(student_id,choice) values(p_student,p_choice)
      on conflict(student_id) do update set choice=excluded.choice,updated_at=now()
        where excluded.choice<>'unset';
  end if;
  select choice into current_choice from public.homework_speech_preferences where student_id=p_student;
  return jsonb_build_object('choice',coalesce(current_choice,'unset'),'setup_seen',current_choice is not null,
    'guardian_allowed',exists(select from public.parent_accounts where student_id=p_student
      and login_key=speech_consent_key and speech_consent_at is not null and speech_notice_version=1));
end $$;
revoke all on function public.homework_speech_setting(uuid,text) from public,anon,authenticated;

create function public.student_speech_preference(p_token uuid,p_homework uuid,p_choice text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare sid uuid:=public.student_session_student(p_token);
begin
  if sid is null or (p_homework is not null and
    (public.hw_attempt_for(p_homework,true)).student_id is distinct from sid)
    then raise exception 'expired'; end if;
  return public.homework_speech_setting(sid,p_choice);
end $$;

create function public.parent_speech_preference(p_token text,p_choice text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare sid uuid:=(public.parent_resolve(p_token)).student_id;
begin
  if sid is null then raise exception 'expired'; end if;
  if p_choice is not null then
    if p_choice not in ('enabled','recording_only') then raise exception 'invalid_choice'; end if;
    update public.parent_accounts set
      speech_consent_key=case when p_choice='enabled' then login_key end,
      speech_consent_at=case when p_choice='enabled' then now() end,
      speech_notice_version=case when p_choice='enabled' then 1 end
      where student_id=sid;
  end if;
  return public.homework_speech_setting(sid,p_choice);
end $$;
revoke all on function public.student_speech_preference(uuid,uuid,text), public.parent_speech_preference(text,text) from public;
grant execute on function public.student_speech_preference(uuid,uuid,text), public.parent_speech_preference(text,text) to anon,authenticated;
commit;
