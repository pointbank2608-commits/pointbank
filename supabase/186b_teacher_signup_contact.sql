begin;

create table public.teacher_signup_contacts (
  user_id uuid primary key references auth.users(id) on delete cascade deferrable initially deferred,
  mobile text not null check (
    mobile ~ '^\+[1-9][0-9]{7,14}$' and
    (mobile not like '+82%' or mobile ~ '^\+8210[0-9]{8}$')
  ),
  marketing_sms boolean not null default false,
  consent_updated_at timestamptz not null default now(),
  notice_version text not null default 'sms-v1'
);

alter table public.teacher_signup_contacts enable row level security;
revoke all on public.teacher_signup_contacts from public, anon, authenticated;
grant select on public.teacher_signup_contacts to authenticated;
create policy read_own_contact on public.teacher_signup_contacts for select
  to authenticated using (user_id = (select auth.uid()));

-- Move the signup payload out of user metadata before Auth stores or returns it.
-- The deferred FK makes the contact and the Auth user one atomic insert.
create function public.capture_teacher_signup_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  contact jsonb := new.raw_user_meta_data -> 'teacher_contact_v1';
begin
  if contact is null then return new; end if;
  if jsonb_typeof(contact -> 'mobile') is distinct from 'string'
     or jsonb_typeof(contact -> 'marketing_sms') is distinct from 'boolean' then
    raise exception 'Invalid teacher contact';
  end if;
  insert into public.teacher_signup_contacts(user_id, mobile, marketing_sms)
    values (new.id, contact ->> 'mobile', (contact ->> 'marketing_sms')::boolean);
  new.raw_user_meta_data := new.raw_user_meta_data - 'teacher_contact_v1';
  return new;
end;
$$;
revoke all on function public.capture_teacher_signup_contact() from public, anon, authenticated;
create trigger capture_teacher_signup_contact before insert on auth.users
  for each row execute function public.capture_teacher_signup_contact();

create function public.set_my_teacher_sms_consent(p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.teacher_signup_contacts
    set marketing_sms = p_enabled,
        consent_updated_at = case when marketing_sms <> p_enabled then now() else consent_updated_at end,
        notice_version = 'sms-v1'
    where user_id = auth.uid();
  if not found then raise exception 'Teacher contact missing'; end if;
end;
$$;
revoke all on function public.set_my_teacher_sms_consent(boolean) from public, anon, authenticated;
grant execute on function public.set_my_teacher_sms_consent(boolean) to authenticated;
commit;
