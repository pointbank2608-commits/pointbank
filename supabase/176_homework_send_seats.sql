begin;

-- The frozen draft and roster survive a card redirect or a teacher leaving the editor.
create table public.homework_seat_dispatches (
  id uuid primary key,
  academy_id uuid not null references public.academies on delete cascade,
  class_id uuid not null references public.classes on delete cascade,
  author uuid not null,
  recipients uuid[] not null,
  draft jsonb not null,
  due_at timestamptz,
  state text not null default 'draft' check (state in ('draft','requested','ready','sent')),
  result jsonb,
  created_at timestamptz not null default now()
);
create index homework_seat_dispatch_inbox on public.homework_seat_dispatches(academy_id,created_at desc) where state<>'sent';
alter table public.homework_seat_dispatches enable row level security;
revoke all on public.homework_seat_dispatches from public,anon,authenticated;
alter table public.homework_seat_orders add column dispatch_id uuid;

-- Internal helpers are called while holding the plan lock for all writes.
create function public.hw_dispatch_quote(d public.homework_seat_dispatches,p public.homework_seat_plans)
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
    'nextTotal',9900+4900*(p.renewal_seats+needed));
end $$;

create function public.hw_dispatch_allocate(d public.homework_seat_dispatches,p public.homework_seat_plans)
returns void language plpgsql set search_path='' as $$
begin
  perform 1 from public.students where id=any(d.recipients) order by id for update;
  if (public.hw_dispatch_quote(d,p)->>'needed')::int<>0 then raise exception 'insufficient_seats'; end if;
  with missing as (
    select id,row_number() over(order by pos) n from unnest(d.recipients) with ordinality r(id,pos)
    where not exists(select from public.homework_seat_students s where s.student_id=r.id)
  ), available as (
    select g.slot,row_number() over(order by g.slot) n from generate_series(1,p.seats) g(slot)
    where not exists(select from public.homework_seat_students s where s.academy_id=p.academy_id and s.slot=g.slot)
  )
  insert into public.homework_seat_students(academy_id,student_id,slot)
    select p.academy_id,m.id,a.slot from missing m join available a using(n);
end $$;

create function public.hw_send_with_seats(p_action text,p_id uuid,p_class uuid default null,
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

create function public.hw_seat_dispatch_inbox() returns table(id uuid,title text,class_name text,author_name text,state text,mine boolean)
language sql stable security definer set search_path='' as $$
  select d.id,d.draft->>'title',c.name,pr.display_name,d.state,d.author=auth.uid() from public.homework_seat_dispatches d
  join public.profiles pr on pr.id=d.author and pr.academy_id=d.academy_id
  join public.classes c on c.id=d.class_id where d.academy_id=public.my_academy_id()
    and public.is_staff() and d.state<>'sent' and (d.author=auth.uid() or (d.state='requested' and public.is_owner()))
  order by d.created_at desc
$$;
revoke all on function public.hw_dispatch_quote(public.homework_seat_dispatches,public.homework_seat_plans),
  public.hw_dispatch_allocate(public.homework_seat_dispatches,public.homework_seat_plans),
  public.hw_send_with_seats(text,uuid,uuid,uuid[],jsonb,timestamptz),public.hw_seat_dispatch_inbox() from public,anon,authenticated;
grant execute on function public.hw_send_with_seats(text,uuid,uuid,uuid[],jsonb,timestamptz),public.hw_seat_dispatch_inbox() to authenticated;

alter function public.open_homework_seat_order(uuid,uuid,int,int,int,date,text,text,uuid) rename to open_homework_seat_order_172;
create function public.open_homework_seat_order(p_academy uuid,p_owner uuid,p_quantity int,p_today_total int,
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
    if p_quantity is distinct from (q->>'needed')::int or p_quantity<1 then raise exception 'quote_changed'; end if;
  end if;
  o:=public.open_homework_seat_order_172(p_academy,p_owner,p_quantity,p_today_total,p_next_total,p_end,p_channel,p_store,p_student);
  if p_dispatch is not null then
    update public.homework_seat_orders set dispatch_id=p_dispatch where id=o.id returning * into o;
  end if;
  return o;
end $$;

alter function public.settle_homework_seat_order(uuid,text) rename to settle_homework_seat_order_172;
create function public.settle_homework_seat_order(p_id uuid,p_result text) returns text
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
    update public.homework_seat_dispatches set state='ready' where id=d.id;
  end if;
  return outcome;
end $$;
revoke all on function public.open_homework_seat_order_172(uuid,uuid,int,int,int,date,text,text,uuid),
  public.settle_homework_seat_order_172(uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.open_homework_seat_order(uuid,uuid,int,int,int,date,text,text,uuid,uuid),
  public.settle_homework_seat_order(uuid,text) from public,anon,authenticated;
grant execute on function public.open_homework_seat_order(uuid,uuid,int,int,int,date,text,text,uuid,uuid),
  public.settle_homework_seat_order(uuid,text) to service_role;

commit;
