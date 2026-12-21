-- 관리자 → 원장/선생님 1명. 기존 문의함의 읽기 권한과 메시지 알림 트리거를 사용한다.
begin;
alter table public.support_tickets add column if not exists admin_started boolean not null default false;

create or replace function public.guard_conversation_origin()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op='INSERT' and new.admin_started and public.is_platform_admin() is not true)
     or (tg_op='UPDATE' and new.admin_started is distinct from old.admin_started) then
    raise exception 'invalid_conversation_origin' using errcode='42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_conversation_origin on public.support_tickets;
create trigger guard_conversation_origin before insert or update of admin_started on public.support_tickets
  for each row execute function public.guard_conversation_origin();

create or replace function public.admin_start_conversation(
  p_academy_id uuid, p_recipient uuid, p_ticket_id uuid, p_subject text, p_body text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := auth.uid();
  v_subject text := btrim(p_subject, E' \t\n\r');
  v_body text := btrim(p_body, E' \t\n\r');
begin
  if v_admin is null or public.is_platform_admin() is not true then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_ticket_id is null or coalesce(length(v_subject),0) not between 1 and 100
     or coalesce(length(v_body),0) not between 1 and 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;
  -- 작성 중 소속이 바뀌었거나 탈퇴한 계정에는 발송하지 않는다.
  perform 1 from public.profiles
    where id = p_recipient and academy_id = p_academy_id and role in ('owner','teacher')
    for share;
  if not found then raise exception 'invalid_recipient' using errcode = '22023'; end if;

  insert into public.support_tickets (id,academy_id,user_id,category,subject,admin_started)
    values (p_ticket_id,p_academy_id,p_recipient,'other',v_subject,true)
    on conflict (id) do nothing;
  if not found then
    -- 네트워크 오류 후 같은 발송을 재시도해도 메시지는 한 번만 전달한다.
    if exists (
      select 1 from public.support_tickets t join public.support_messages m on m.ticket_id=t.id
      where t.id=p_ticket_id and t.admin_started and t.academy_id=p_academy_id and t.user_id=p_recipient
        and t.subject=v_subject and m.sender='admin' and m.author_id=v_admin and m.body=v_body
    ) then return p_ticket_id; end if;
    raise exception 'conversation_exists' using errcode='23505';
  end if;
  insert into public.support_messages (ticket_id,sender,author_id,body)
    values (p_ticket_id,'admin',v_admin,v_body);
  insert into public.admin_actions (admin_id,academy_id,action,detail)
    values (v_admin,p_academy_id,'conversation_started',
            jsonb_build_object('ticket_id',p_ticket_id,'recipient_id',p_recipient));
  return p_ticket_id;
end $$;
revoke all on function public.admin_start_conversation(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.admin_start_conversation(uuid,uuid,uuid,text,text) to authenticated;
commit;
