begin;
-- Invited teachers share the owner's prepaid seats. Invoices still count only seats.
alter table public.profiles drop constraint if exists profiles_no_invited_teacher;
create table public.teacher_seat_invites (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies on delete cascade,
  email text not null,
  expires_at timestamptz not null,
  unique(academy_id,email)
);
alter table public.teacher_seat_invites enable row level security;
revoke all on public.teacher_seat_invites from public,anon,authenticated;

create function public.manage_teacher_seat_invites(p_action text,p_email text default null,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare aid uuid; normalized_email text:=lower(trim(p_email));
begin
  select academy_id into strict aid from public.profiles where id=auth.uid() and role='owner';
  if p_action='invite' then
    if normalized_email is null or length(normalized_email)>254 or normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'invalid_email'; end if;
    insert into public.teacher_seat_invites(academy_id,email,expires_at) values(aid,normalized_email,now()+interval '7 days')
      on conflict(academy_id,email) do update set id=gen_random_uuid(),expires_at=excluded.expires_at;
  elsif p_action='revoke' then
    delete from public.teacher_seat_invites where academy_id=aid and id=p_id;
  elsif p_action is distinct from 'list' then raise exception 'bad_action';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'email',i.email,'expires',i.expires_at) order by i.expires_at desc)
    from public.teacher_seat_invites i where i.academy_id=aid and i.expires_at>now()),'[]');
end $$;

create function public.accept_teacher_seat_invite(p_code uuid,p_name text) returns uuid
language plpgsql security definer set search_path='' as $$
declare invitation public.teacher_seat_invites; uid uuid:=auth.uid();
begin
  if uid is null or nullif(trim(p_name),'') is null or length(trim(p_name))>100 then raise exception 'invalid_invitation'; end if;
  if exists(select from public.profiles where id=uid) then raise exception 'already_joined'; end if;
  select i.* into invitation from public.teacher_seat_invites i join auth.users u on u.id=uid
    and lower(u.email)=i.email and u.email_confirmed_at is not null
    where i.id=p_code and i.expires_at>now() for update of i;
  if not found then raise exception 'invalid_invitation'; end if;
  insert into public.profiles(id,academy_id,role,display_name) values(uid,invitation.academy_id,'teacher',trim(p_name));
  delete from public.teacher_seat_invites where id=invitation.id;
  return invitation.academy_id;
end $$;
revoke all on function public.manage_teacher_seat_invites(text,text,uuid),public.accept_teacher_seat_invite(uuid,text) from public,anon;
grant execute on function public.manage_teacher_seat_invites(text,text,uuid),public.accept_teacher_seat_invite(uuid,text) to authenticated;
commit;
