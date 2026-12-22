begin;
set local lock_timeout='4s';

-- Attendance never allocates a billable homework seat.
drop trigger assign_registered_tier_student on public.students;
drop trigger guard_student_price_limit on public.students;
revoke execute on function public.open_registration_seat_order(uuid,uuid,int,int,int,date,text,text) from service_role;

-- Before subscription (including trials and admin grants) membership is a preference.
-- Once subscribed the existing seat assignments are the single source of truth.
create table public.homework_roster_preferences (
  academy_id uuid not null references public.academies on delete cascade,
  student_id uuid primary key references public.students on delete cascade
);
create index homework_roster_by_academy on public.homework_roster_preferences(academy_id);
alter table public.homework_roster_preferences enable row level security;
revoke all on public.homework_roster_preferences from public,anon,authenticated;

create function public.roster_members(aid uuid) returns uuid[] language sql stable set search_path='' as $$
  select array(select s.id from public.students s
    where s.academy_id=aid and s.archived_at is null and s.id in (
      select student_id from public.homework_roster_preferences where academy_id=aid
      union all select student_id from public.homework_seat_students where academy_id=aid
    ) order by s.id)
$$;
revoke all on function public.roster_members(uuid) from public,anon,authenticated;

create function public.homework_subscription_quote(p_academy uuid,p_tier text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare n int:=cardinality(public.roster_members(p_academy)); teachers int;
begin
  select 1+count(*) into teachers from public.profiles where academy_id=p_academy and role='teacher';
  if p_tier not in ('standard','pro') or n>10000 or teachers>10001 then raise exception 'invalid_quote'; end if;
  return jsonb_build_object('studentCount',n,'teacherCount',teachers,
    'amountKrw',public.teacher_monthly_price(p_tier)*teachers+4900*n);
end $$;
revoke all on function public.homework_subscription_quote(uuid,text) from public,anon,authenticated;
grant execute on function public.homework_subscription_quote(uuid,text) to service_role;

create function public.homework_roster_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare aid uuid:=public.my_academy_id();
begin
  if aid is null or public.is_staff() is not true then raise exception 'staff_only'; end if;
  return jsonb_build_object('ids',public.roster_members(aid),'plan',(
    select to_jsonb(p) from public.homework_seat_plans p join public.academies a on a.id=p.academy_id
    where p.academy_id=aid and (p.reviewer or a.next_billing_at is not null) and public.is_owner()));
end $$;
revoke all on function public.homework_roster_snapshot() from public,anon;
grant execute on function public.homework_roster_snapshot() to authenticated;

-- Only changes in the selected class are permitted. Compare the whole snapshot
-- so two open tabs cannot restore a removed pupil or overwrite another class.
create function public.validate_roster(aid uuid,cid uuid,prior uuid[],desired uuid[]) returns void
language plpgsql set search_path='' as $$
begin
  if not exists(select from public.classes where id=cid and academy_id=aid) or desired is null
    or prior is distinct from public.roster_members(aid) or cardinality(desired)>10000
    or (select count(*) from public.students where id=any(desired) and academy_id=aid and archived_at is null)<>cardinality(desired)
    or exists(select from public.students where academy_id=aid and class_id is distinct from cid
       and (id=any(prior))<>(id=any(desired))) then raise exception 'roster_changed'; end if;
end $$;
revoke all on function public.validate_roster(uuid,uuid,uuid[],uuid[]) from public,anon,authenticated;

create function public.apply_roster(aid uuid,desired uuid[],subscribed boolean) returns void
language plpgsql set search_path='' as $$
begin
  delete from public.homework_roster_preferences where academy_id=aid;
  delete from public.homework_seat_students where academy_id=aid;
  if subscribed then
    insert into public.homework_seat_students(academy_id,student_id,slot)
      select aid,id,ord from unnest(desired) with ordinality m(id,ord);
    update public.homework_seat_plans set renewal_seats=cardinality(desired) where academy_id=aid;
  else
    insert into public.homework_roster_preferences(academy_id,student_id) select aid,unnest(desired);
  end if;
end $$;
revoke all on function public.apply_roster(uuid,uuid[],boolean) from public,anon,authenticated;

create function public.save_homework_roster(p_class uuid,p_expected uuid[],p_ids uuid[],p_end date,p_next_total int)
returns void language plpgsql security definer set search_path='' as $$
declare aid uuid:=public.my_academy_id(); p public.homework_seat_plans; active boolean; due date;
begin
  if aid is null or public.is_owner() is not true then raise exception 'owner_required'; end if;
  select next_billing_at into strict due from public.academies where id=aid for update;
  select * into p from public.homework_seat_plans where academy_id=aid for update;
  active:=found and (p.reviewer or due is not null);
  perform 1 from public.students where academy_id=aid and (id=any(p_ids) or id=any(p_expected)) order by id for update;
  perform public.validate_roster(aid,p_class,p_expected,p_ids);
  if exists(select from public.homework_seat_orders where academy_id=aid and status in ('pending','needs_review'))
    then raise exception 'pending_checkout'; end if;
  if active then
    if p.period_end is distinct from p_end or cardinality(p_ids)>p.seats
      or p_next_total is distinct from public.seat_monthly_total(p,cardinality(p_ids))
      or (now() at time zone 'Asia/Seoul')::date>=p.period_end
      or exists(select from public.subscription_period_prices where academy_id=aid and due_date=p_end)
      then raise exception 'quote_changed'; end if;
  elsif p_end is not null or due is not null then raise exception 'quote_changed';
  end if;
  perform public.apply_roster(aid,p_ids,active);
end $$;
revoke all on function public.save_homework_roster(uuid,uuid[],uuid[],date,int) from public,anon;
grant execute on function public.save_homework_roster(uuid,uuid[],uuid[],date,int) to authenticated;

-- Freeze membership alongside the existing verified, idempotent card order.
create table public.homework_roster_orders (
  order_id uuid primary key references public.homework_seat_orders on delete cascade,
  class_id uuid not null, prior uuid[] not null, desired uuid[] not null
);
alter table public.homework_roster_orders enable row level security;
revoke all on public.homework_roster_orders from public,anon,authenticated;
create function public.open_roster_seat_order(p_academy uuid,p_owner uuid,p_quantity int,p_today_total int,
  p_next_total int,p_end date,p_channel text,p_store text,p_class uuid,p_expected uuid[],p_ids uuid[])
returns public.homework_seat_orders language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans; o public.homework_seat_orders;
begin
  select * into strict p from public.homework_seat_plans where academy_id=p_academy for update;
  perform public.validate_roster(p_academy,p_class,p_expected,p_ids);
  if cardinality(p_ids)<>p.seats+p_quantity or p_next_total is distinct from public.seat_monthly_total(p,cardinality(p_ids))
    or exists(select from public.homework_seat_orders where academy_id=p_academy and status in ('pending','needs_review'))
    then raise exception 'quote_changed'; end if;
  o:=public.open_homework_seat_order(p_academy,p_owner,p_quantity,p_today_total,
    public.seat_monthly_total(p,p.renewal_seats+p_quantity),p_end,p_channel,p_store,null,null);
  insert into public.homework_roster_orders values(o.id,p_class,p_expected,p_ids);
  update public.homework_seat_orders set next_total=p_next_total where id=o.id returning * into o;
  return o;
end $$;
revoke all on function public.open_roster_seat_order(uuid,uuid,int,int,int,date,text,text,uuid,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.open_roster_seat_order(uuid,uuid,int,int,int,date,text,text,uuid,uuid[],uuid[]) to service_role;

alter function public.settle_homework_seat_order(uuid,text) rename to settle_seat_order_180;
revoke execute on function public.settle_seat_order_180(uuid,text) from service_role;
create function public.settle_homework_seat_order(p_id uuid,p_result text) returns text
language plpgsql security definer set search_path='' as $$
declare r public.homework_roster_orders; o public.homework_seat_orders; outcome text;
begin
  select * into r from public.homework_roster_orders where order_id=p_id;
  if not found or p_result<>'paid' then return public.settle_seat_order_180(p_id,p_result); end if;
  perform 1 from public.homework_seat_plans where academy_id=(select academy_id from public.homework_seat_orders where id=p_id) for update;
  select * into strict o from public.homework_seat_orders where id=p_id for update;
  if o.status<>'pending' then return public.settle_seat_order_180(p_id,p_result); end if;
  perform 1 from public.students where academy_id=o.academy_id and (id=any(r.desired) or id=any(r.prior)) order by id for update;
  begin
    perform public.validate_roster(o.academy_id,r.class_id,r.prior,r.desired);
  exception when raise_exception then
    return public.settle_seat_order_180(p_id,'needs_review');
  end;
  outcome:=public.settle_seat_order_180(p_id,p_result);
  if outcome='applied' then perform public.apply_roster(o.academy_id,r.desired,true); end if;
  return outcome;
end $$;
revoke all on function public.settle_homework_seat_order(uuid,text) from public,anon,authenticated;
grant execute on function public.settle_homework_seat_order(uuid,text) to service_role;

create or replace function public.release_archived_homework_seat() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans; n integer;
begin
  delete from public.homework_roster_preferences where student_id=new.id;
  select * into p from public.homework_seat_plans where academy_id=old.academy_id for update;
  delete from public.homework_seat_students where academy_id=old.academy_id and student_id=new.id;
  if found and p.tier is not null then
    select count(*) into n from public.homework_seat_students where academy_id=p.academy_id and slot<=p.renewal_seats;
    if exists(select from public.subscription_period_prices where academy_id=p.academy_id and due_date=p.period_end)
      then raise exception 'renewal_frozen'; end if;
    perform public.fit_homework_seats(p.academy_id,n,p.renewal_seats);
    update public.homework_seat_plans set renewal_seats=n where academy_id=p.academy_id;
  end if;
  return new;
end $$;

create or replace function public.activate_tier_subscription(p_academy_id uuid,p_billing_key text,p_first_charge_on date,
 p_next_charge_on date,p_student_count int,p_amount_krw int,p_paid_payment_id text,p_tier text,p_teacher_count int,p_owner uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Seoul')::date;
begin
  perform 1 from public.academies where id=p_academy_id for update;
  if p_tier not in ('standard','pro') or p_student_count not between 0 and 10000 or p_teacher_count not between 1 and 10001
    or p_amount_krw <> public.teacher_monthly_price(p_tier)*p_teacher_count+4900*p_student_count
    or not exists(select from public.profiles where id=p_owner and academy_id=p_academy_id and role='owner')
    then raise exception 'quote_changed'; end if;
  if exists(select from public.academies where id=p_academy_id and plan='paid' and next_billing_at is not null) then
    return exists(select from public.billing_history where academy_id=p_academy_id and portone_payment_id=p_paid_payment_id and status='success');
  end if;
  if cardinality(public.roster_members(p_academy_id))<>p_student_count then raise exception 'quote_changed'; end if;
  insert into public.homework_seat_plans(academy_id,period_start,period_end,seats,renewal_seats,consent_by,consent_at,
    tier,teacher_seats,ai_pages,awaiting_first_charge)
    values(p_academy_id,case when p_paid_payment_id is null then least(today,p_first_charge_on-1) else p_first_charge_on end,
      p_next_charge_on,p_student_count,p_student_count,p_owner,now(),p_tier,p_teacher_count-1,
      public.teacher_monthly_pages(p_tier)*p_teacher_count,p_paid_payment_id is null)
    on conflict (academy_id) do update set tier=excluded.tier,seats=excluded.seats,renewal_seats=excluded.renewal_seats,
      period_start=excluded.period_start,period_end=excluded.period_end,consent_by=excluded.consent_by,consent_at=excluded.consent_at,
      teacher_seats=excluded.teacher_seats,ai_pages=excluded.ai_pages,awaiting_first_charge=excluded.awaiting_first_charge
    where homework_seat_plans.tier is not null and not homework_seat_plans.reviewer;
  if not found then raise exception 'existing_agreement'; end if;
  perform public.apply_roster(p_academy_id,public.roster_members(p_academy_id),true);
  insert into public.subscription_tier_consents(academy_id,owner_id,tier,teacher_count,student_count,monthly_amount,first_charge_on)
    values(p_academy_id,p_owner,p_tier,p_teacher_count,p_student_count,p_amount_krw,p_first_charge_on);
  return public.activate_monthly_subscription(p_academy_id,p_billing_key,p_first_charge_on,p_next_charge_on,p_student_count,p_amount_krw,p_paid_payment_id);
end $$;

create or replace function public.subscription_period_quote(p_academy uuid,p_due date)
returns table(student_count integer, amount_krw integer) language plpgsql set search_path='' as $$
declare n integer; lim integer;
begin
  perform 1 from public.academies where id=p_academy and next_billing_at=p_due and plan_status <> 'pending_cancel' for update;
  if not found then raise exception 'subscription_period_changed'; end if;
  n:=cardinality(public.roster_members(p_academy));
  select student_price_limit into strict lim from public.academy_billing_keys where academy_id=p_academy;
  insert into public.subscription_period_prices(academy_id,due_date,student_count,amount_krw) values(p_academy,p_due,n,
    9900 + case when lim is null then 0 else least(n,lim)*4900 end) on conflict do nothing;
  return query select q.student_count,q.amount_krw-q.referral_credit_krw from public.subscription_period_prices q
    where q.academy_id=p_academy and q.due_date=p_due;
end $$;

create or replace function public.manage_homework_seats(p_action text,p_student uuid default null,p_count integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare plan public.homework_seat_plans; free_slot int;
begin
  select s.* into strict plan from public.homework_seat_plans s join public.profiles p using (academy_id)
    where p.id=auth.uid() and p.role='owner' for update of s;
  if (now() at time zone 'Asia/Seoul')::date not between plan.period_start and plan.period_end-1 then
    raise exception 'seat_cycle_expired';
  end if;
  if plan.tier is not null and (p_action is distinct from 'renewal' or p_count is distinct from cardinality(public.roster_members(plan.academy_id))) then
    raise exception 'use_homework_roster'; end if;
  if p_action='renewal' then
    if p_count is null or p_count not between 0 and plan.seats then raise exception 'invalid_seat_count'; end if;
    if exists(select 1 from public.homework_seat_orders where academy_id=plan.academy_id and status='pending')
      or exists(select 1 from public.subscription_period_prices where academy_id=plan.academy_id and due_date=plan.period_end)
      then raise exception 'pending_checkout'; end if;
    if p_count < plan.renewal_seats then
      if p_count < (select count(*) from public.homework_seat_students
                    where academy_id=plan.academy_id and slot<=plan.renewal_seats)
        then raise exception 'seat_in_use'; end if;
      perform public.fit_homework_seats(plan.academy_id,p_count,plan.renewal_seats);
    end if;
    update public.homework_seat_plans set renewal_seats=p_count where academy_id=plan.academy_id;
  elsif p_action='release' then
    delete from public.homework_seat_students where academy_id=plan.academy_id and student_id=p_student;
  elsif p_action in ('assign','assign_period') then
    perform 1 from public.students where id=p_student and academy_id=plan.academy_id and archived_at is null for update;
    if not found then raise exception 'seat_unavailable'; end if;
    select min(i) into free_slot from generate_series(1,plan.seats) i
      where not exists(select 1 from public.homework_seat_students where academy_id=plan.academy_id and slot=i);
    if free_slot is null then raise exception 'seat_unavailable'; end if;
    if (free_slot>plan.renewal_seats) <> (p_action='assign_period') then raise exception 'seat_terms_changed'; end if;
    insert into public.homework_seat_students(academy_id,student_id,slot) values(plan.academy_id,p_student,free_slot);
  else raise exception 'invalid_seat_action'; end if;
end $$;

create or replace function public.hw_dispatch_quote(d public.homework_seat_dispatches,p public.homework_seat_plans)
returns jsonb language plpgsql stable set search_path='' as $$
declare held int; available int; needed int; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if (select count(*) from public.students where id=any(d.recipients) and academy_id=d.academy_id
      and class_id=d.class_id and archived_at is null)<>cardinality(d.recipients) then raise exception 'roster_changed'; end if;
  select count(*) filter(where student_id=any(d.recipients)), p.seats-count(*) into held,available
    from public.homework_seat_students where academy_id=p.academy_id;
  needed:=greatest(0,cardinality(d.recipients)-held-available);
  return jsonb_build_object('id',d.id,'title',d.draft->>'title','state',d.state,'count',cardinality(d.recipients),
    'held',held,'free',least(available,cardinality(d.recipients)-held),'needed',needed,'end',p.period_end,
    'todayTotal',case when needed=0 then 0 else public.homework_seat_quote(p,needed,today) end,
    'restore',p.tier is not null and cardinality(d.recipients)>held and p.seats>p.renewal_seats,
    'nextTotal',public.seat_monthly_total(p,case when p.tier is not null
      then p.seats-available+cardinality(d.recipients)-held else p.renewal_seats+needed end));
end $$;

create or replace function public.hw_send_with_seats(p_action text,p_id uuid,p_class uuid default null,
  p_students uuid[] default null,p_draft jsonb default null,p_due timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.homework_seat_dispatches; p public.homework_seat_plans; aid uuid;
  ids uuid[]; q jsonb; saved jsonb; uid uuid:=auth.uid(); owner boolean:=public.is_owner();
begin
  if p_action='prepare' then
    aid:=public.hw_block_academy(p_class);
    if exists(select from public.academies where id=aid and plan='free'
        and trial_ends_at >= (now() at time zone 'Asia/Seoul')::date) then return null; end if;
  else
    select * into strict d from public.homework_seat_dispatches where id=p_id and academy_id=public.my_academy_id()
      and (author=uid or (owner and (state='requested' or (p_action='finish_paid' and state='ready'))));
    aid:=public.hw_block_academy(d.class_id);
  end if;
  select * into p from public.homework_seat_plans where academy_id=aid for update;
  if not found and p_action='prepare' then return null; end if;
  if not found then raise exception 'plan_changed'; end if;
  if p_action='prepare' then
    select array_agg(distinct id order by id) into ids from unnest(p_students) id;
    if coalesce(cardinality(ids),0)=0 or cardinality(ids)>10000 or array_position(ids,null) is not null then raise exception 'bad_recipients'; end if;
    perform public.hw_validate_items(p_draft->'items');
    insert into public.homework_seat_dispatches(id,academy_id,class_id,author,recipients,draft,due_at)
      values(p_id,aid,p_class,uid,ids,p_draft,p_due) on conflict(id) do nothing;
  end if;
  select * into strict d from public.homework_seat_dispatches where id=p_id and academy_id=aid for update;
  if p_action='finish_paid' then
    if not owner or d.state not in ('ready','sent') or not exists(select from public.homework_seat_orders
         where dispatch_id=d.id and owner_id=uid and status='applied') then raise exception 'payment_not_confirmed'; end if;
    if d.author<>uid then return jsonb_build_object('state','ready'); end if;
    p_action:='send';
  end if;
  if d.author<>uid and not(owner and d.state='requested' and p_action in ('quote','approve')) then raise exception 'not_authorized'; end if;
  if p_action='prepare' and (d.class_id<>p_class or d.recipients<>ids or d.draft<>p_draft or d.due_at is distinct from p_due)
    then raise exception 'request_conflict'; end if;
  if d.state='sent' then return jsonb_build_object('result',d.result); end if;
  q:=public.hw_dispatch_quote(d,p);
  if p_action='quote' then return q; end if;
  if exists(select from public.homework_seat_orders where dispatch_id=d.id and status in ('pending','needs_review')) then
    if p_action='prepare' then return q; end if;
    raise exception 'pending_checkout';
  end if;
  if (now() at time zone 'Asia/Seoul')::date not between p.period_start and p.period_end-1 then raise exception 'seat_cycle_expired'; end if;
  if p_action='request' then
    if d.author<>uid or owner then raise exception 'teacher_only'; end if;
    update public.homework_seat_dispatches set state='requested' where id=d.id;
    return q || jsonb_build_object('state','requested');
  end if;
  if p_action not in ('prepare','send','approve') or (p_action='approve' and not owner) then raise exception 'bad_action'; end if;
  if (q->>'needed')::int>0 then return q; end if;
  if p.tier is not null and (q->>'free')::int>0 then
    if p_action='prepare' or not owner then return q; end if;
    if exists(select from public.subscription_period_prices where academy_id=aid and due_date=p.period_end)
       or exists(select from public.homework_seat_orders where academy_id=aid and status='pending')
       then raise exception 'renewal_frozen'; end if;
    update public.homework_seat_plans set renewal_seats=(select count(*) from public.homework_seat_students
      where academy_id=aid)+(q->>'free')::int where academy_id=aid;
  end if;
  perform public.hw_dispatch_allocate(d,p);
  if p_action='approve' then
    update public.homework_seat_dispatches set state='ready' where id=d.id;
    return q || jsonb_build_object('state','ready');
  end if;
  if d.author<>uid then raise exception 'author_required'; end if;
  if d.draft->>'shortRepeat' is not null then
    saved:=public.hw_assign_short(d.class_id,d.draft,d.recipients,d.due_at,d.id);
  else
    saved:=public.hw_assign_draft(d.class_id,d.draft,d.recipients,d.due_at,d.id);
  end if;
  update public.homework_seat_dispatches set state='sent',result=saved where id=d.id;
  return jsonb_build_object('result',saved);
end $$;

create or replace function public.open_homework_seat_order(p_academy uuid,p_owner uuid,p_quantity int,p_today_total int,
  p_next_total int,p_end date,p_channel text,p_store text,p_student uuid default null,p_dispatch uuid default null)
returns public.homework_seat_orders language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans; d public.homework_seat_dispatches; o public.homework_seat_orders; q jsonb;
begin
  select * into strict p from public.homework_seat_plans where academy_id=p_academy for update;
  if exists(select from public.academies where id=p_academy and plan='free'
      and trial_ends_at >= (now() at time zone 'Asia/Seoul')::date) then raise exception 'included_in_trial'; end if;
  if exists(select from public.homework_seat_orders where academy_id=p_academy and status='pending'
       and dispatch_id is distinct from p_dispatch) then raise exception 'pending_checkout'; end if;
  if p_dispatch is not null then
    select * into strict d from public.homework_seat_dispatches where id=p_dispatch and academy_id=p_academy
      and (author=p_owner or state='requested') and state in ('draft','requested') for update;
    if p_student is not null or exists(select from public.homework_seat_orders where dispatch_id=d.id
      and status in ('applied','needs_review')) then raise exception 'review_required'; end if;
    q:=public.hw_dispatch_quote(d,p);
    if p_next_total is distinct from (q->>'nextTotal')::int or p_quantity is distinct from (q->>'needed')::int or p_quantity<1 then raise exception 'quote_changed'; end if;
  end if;
  o:=public.open_homework_seat_order_172(p_academy,p_owner,p_quantity,p_today_total,
    case when p_dispatch is not null then public.seat_monthly_total(p,p.renewal_seats+p_quantity) else p_next_total end,
    p_end,p_channel,p_store,p_student);
  if p_dispatch is not null then
    update public.homework_seat_orders set dispatch_id=p_dispatch,next_total=p_next_total where id=o.id returning * into o;
  end if;
  return o;
end $$;

create or replace function public.settle_student_seat_order(p_id uuid,p_result text) returns text
language plpgsql security definer set search_path='' as $$
declare p public.homework_seat_plans; d public.homework_seat_dispatches; o public.homework_seat_orders; outcome text;
begin
  select * into strict o from public.homework_seat_orders where id=p_id;
  select * into strict p from public.homework_seat_plans where academy_id=o.academy_id for update;
  select * into strict o from public.homework_seat_orders where id=p_id for update;
  if o.dispatch_id is null or p_result<>'paid' or o.status<>'pending' then
    return public.settle_homework_seat_order_172(p_id,p_result);
  end if;
  select * into d from public.homework_seat_dispatches where id=o.dispatch_id and academy_id=o.academy_id for update;
  if not found or d.state not in ('draft','requested') then return public.settle_homework_seat_order_172(p_id,'needs_review'); end if;
  perform 1 from public.students where id=any(d.recipients) order by id for update;
  if (select count(*) from public.students where id=any(d.recipients) and archived_at is null and class_id=d.class_id
        and academy_id=d.academy_id)<>cardinality(d.recipients)
    then return public.settle_homework_seat_order_172(p_id,'needs_review'); end if;
  if (public.hw_dispatch_quote(d,p)->>'needed')::int<>o.quantity then
    return public.settle_homework_seat_order_172(p_id,'needs_review');
  end if;
  outcome:=public.settle_homework_seat_order_172(p_id,p_result);
  if outcome='applied' then
    -- Preserve the end date of occupied seats that previously expired this cycle.
    update public.homework_seat_students set slot=p.seats+(slot-p.renewal_seats)
      where academy_id=p.academy_id and slot>p.renewal_seats and slot<=p.renewal_seats+o.quantity;
    select * into strict p from public.homework_seat_plans where academy_id=o.academy_id;
    perform public.hw_dispatch_allocate(d,p);
    if p.tier is not null then
      update public.homework_seat_plans set renewal_seats=seats where academy_id=o.academy_id;
    end if;
    update public.homework_seat_dispatches set state='ready' where id=d.id;
  end if;
  return outcome;
end $$;

-- Support can verify the same signup prices without accessing an owner's session.
create function public.admin_homework_pricing(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare standard jsonb;
begin
  if public.is_platform_admin() is not true then raise exception 'admin_only'; end if;
  standard:=public.homework_subscription_quote(p_academy,'standard');
  return jsonb_build_object('academyId',p_academy,
    'registered',(select count(*) from public.students where academy_id=p_academy and archived_at is null),
    'homework',standard->'studentCount','standard',standard->'amountKrw',
    'pro',public.homework_subscription_quote(p_academy,'pro')->'amountKrw');
end $$;
revoke all on function public.admin_homework_pricing(uuid) from public,anon;
grant execute on function public.admin_homework_pricing(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
