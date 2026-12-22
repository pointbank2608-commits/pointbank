-- Share codes belong to individual staff. Subscription credits belong to the paying academy.
begin;
create table public.referral_codes (
  code text primary key default upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))
    check(code ~ '^[A-F0-9]{10}$'),
  staff_id uuid references public.profiles(id) on delete set null,
  academy_id uuid not null references public.academies on delete cascade,
  unique(staff_id,academy_id)
);
create table public.referral_visits (
  code text references public.referral_codes on delete cascade,
  visitor uuid not null,
  day date not null default (now() at time zone 'Asia/Seoul')::date,
  primary key(code,day,visitor)
);
create table public.referral_signups (
  user_id uuid primary key references auth.users on delete cascade deferrable initially deferred,
  code text not null references public.referral_codes on delete cascade,
  via_link boolean not null,
  signed_up_at timestamptz not null default now(),
  academy_id uuid unique references public.academies on delete set null deferrable initially deferred,
  applied_at timestamptz,
  first_game_at timestamptz,
  first_paid_at timestamptz,
  payment_id text unique,
  paid_krw integer,
  cancelled_at timestamptz
);
create index referral_signup_code on public.referral_signups(code,signed_up_at);
create index referral_signup_date on public.referral_signups(signed_up_at);
create index referral_mobile_match on public.teacher_signup_contacts(mobile);

-- Append-only signed amounts. Preserve the source payment key when the referee leaves.
create table public.referral_ledger (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies on delete cascade,
  code text references public.referral_codes on delete set null,
  kind text not null check(kind in ('earn','reverse','spend','restore')),
  payment_id text not null,
  amount integer not null,
  created_at timestamptz not null default now(),
  unique(payment_id,kind),
  check(case kind when 'earn' then amount=5000 when 'reverse' then amount=-5000
    when 'spend' then amount<0 when 'restore' then amount>0 end)
);
create index referral_ledger_academy on public.referral_ledger(academy_id,created_at desc);
alter table public.referral_codes enable row level security;
alter table public.referral_visits enable row level security;
alter table public.referral_signups enable row level security;
alter table public.referral_ledger enable row level security;
revoke all on public.referral_codes,public.referral_visits,public.referral_signups,public.referral_ledger
  from public,anon,authenticated;

-- Only the validity bit is public. No name, academy or contact information is returned.
create function public.check_referral(p_code text,p_visitor uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare c text:=upper(btrim(p_code));
begin
  if not exists(select from public.referral_codes r join public.profiles p
      on p.id=r.staff_id and p.academy_id=r.academy_id join public.academies a on a.id=r.academy_id
      where r.code=c and p.role in ('owner','teacher') and not a.is_test) then return false; end if;
  if p_visitor is not null then
    insert into public.referral_visits(code,visitor) values(c,p_visitor) on conflict do nothing;
  end if;
  return true;
end $$;
revoke all on function public.check_referral(text,uuid) from public;
grant execute on function public.check_referral(text,uuid) to authenticated,anon;

-- Only the initial auth insert counts. Later edits to user metadata cannot grant rewards.
create function public.capture_referral() returns trigger language plpgsql security definer set search_path='' as $$
declare c text:=upper(btrim(new.raw_user_meta_data->>'referral_code')); phone text;
begin
  if coalesce(c,'')='' then return new; end if;
  if not public.check_referral(c) then raise exception 'invalid_referral'; end if;
  select mobile into phone from public.teacher_signup_contacts where user_id=new.id;
  if phone is null then raise exception 'referral_contact_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(phone,211));
  if exists(select from public.teacher_signup_contacts where mobile=phone and user_id<>new.id) then
    raise exception 'referral_existing_mobile';
  end if;
  insert into public.referral_signups(user_id,code,via_link)
    values(new.id,c,exists(select from public.referral_visits where code=c and visitor::text=new.raw_user_meta_data->>'referral_visitor'
      and day=(now() at time zone 'Asia/Seoul')::date));
  new.raw_user_meta_data:=new.raw_user_meta_data-'referral_code'-'referral_visitor';
  return new;
end $$;
-- Alphabetically after capture_teacher_signup_contact. Both FKs are checked at commit.
create trigger signup_referral before insert on auth.users for each row execute function public.capture_referral();

-- create_academy inserts the new academy and owner in one transaction.
-- Extend the existing trial default at INSERT, before billing update protection applies.
create function public.apply_referral_trial() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or new.is_test or exists(select from public.profiles where id=auth.uid()) then return new; end if;
  update public.referral_signups s set academy_id=new.id,applied_at=now()
    from public.referral_codes r join public.academies a on a.id=r.academy_id
    where s.code=r.code and s.user_id=auth.uid() and s.applied_at is null
      and r.staff_id<>s.user_id and r.academy_id<>new.id and not a.is_test;
  if found then new.trial_ends_at:=new.trial_ends_at+7; end if;
  return new;
end $$;
create trigger apply_referral_trial before insert on public.academies for each row execute function public.apply_referral_trial();

-- Invited staff join an existing academy and cannot also claim a new academy trial.
create function public.exclude_invited_referral() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.role<>'owner' then delete from public.referral_signups where user_id=new.id and applied_at is null; end if;
  return new;
end $$;
create trigger exclude_invited_referral after insert on public.profiles for each row execute function public.exclude_invited_referral();

-- Same definition as capture_first_traffic_game, including direct signups without a landing visit.
create function public.capture_referral_game() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' and new.automatic_starter then return new; end if;
  if tg_op='UPDATE' and (not old.automatic_starter or
    (new.items,new.name,new.config) is not distinct from (old.items,old.name,old.config)) then return new; end if;
  if new.created_by=auth.uid() then
    update public.referral_signups set first_game_at=now() where user_id=new.created_by and applied_at is not null and first_game_at is null;
  end if;
  return new;
end $$;
create trigger capture_referral_game after insert or update of items,name,config on public.game_templates
for each row execute function public.capture_referral_game();

-- Full cancellation reverses the reward and restores any credits spent on that payment.
-- Serialize with the corresponding charge in case the webhook arrives first.
create function public.reverse_referral_payment(pid text) returns void language plpgsql security definer set search_path='' as $$
begin
  update public.referral_signups set cancelled_at=now() where payment_id=pid and cancelled_at is null;
  insert into public.referral_ledger(academy_id,code,kind,payment_id,amount)
    select academy_id,code,case kind when 'earn' then 'reverse' else 'restore' end,payment_id,-amount
      from public.referral_ledger where payment_id=pid and kind in ('earn','spend')
    on conflict do nothing;
end $$;
revoke all on function public.reverse_referral_payment(text) from public,anon,authenticated;
create function public.referral_cancel_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.event_type='Transaction.Cancelled' and new.payment_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(new.payment_id,212));
    perform public.reverse_referral_payment(new.payment_id);
  end if;
  return new;
end $$;
create trigger referral_cancel_event after insert on public.payment_events for each row execute function public.referral_cancel_event();

create function public.referral_first_payment() returns trigger language plpgsql security definer set search_path='' as $$
declare c text; pid text:=new.portone_payment_id;
begin
  if new.status<>'success' or new.amount_krw<=0 or nullif(btrim(pid),'') is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(pid,212));
  update public.referral_signups s set first_paid_at=new.billed_at,payment_id=pid,paid_krw=new.amount_krw
    where s.academy_id=new.academy_id and s.first_paid_at is null and s.applied_at is not null
      -- A test academy's earlier payment cannot become eligible on a later renewal.
      and not exists(select from public.billing_history h where h.academy_id=new.academy_id
        and h.id<>new.id and h.status='success' and h.amount_krw>0 and nullif(btrim(h.portone_payment_id),'') is not null)
      and exists(select from public.academies a join public.profiles p on p.academy_id=a.id
        where a.id=new.academy_id and not a.is_test and p.role='owner' and p.id=s.user_id)
    returning s.code into c;
  if found then
    insert into public.referral_ledger(academy_id,code,kind,payment_id,amount)
      select r.academy_id,r.code,'earn',pid,5000 from public.referral_codes r
        join public.academies a on a.id=r.academy_id where r.code=c and not a.is_test and r.academy_id<>new.academy_id
      on conflict do nothing;
  end if;
  if exists(select from public.payment_events where payment_id=pid and event_type='Transaction.Cancelled') then
    perform public.reverse_referral_payment(pid);
  end if;
  return new;
end $$;
create trigger referral_first_payment after insert on public.billing_history for each row execute function public.referral_first_payment();
revoke all on function public.capture_referral(),public.apply_referral_trial(),public.exclude_invited_referral(),
  public.capture_referral_game(),public.referral_first_payment(),public.referral_cancel_event() from public,anon,authenticated;

-- Same retention window as the site's anonymous traffic records.
create index referral_visit_retention on public.referral_visits(day);
select cron.schedule('referral-visit-retention','43 18 * * *',$job$
  delete from public.referral_visits where day <= (now() at time zone 'Asia/Seoul')::date-90;
$job$);
commit;
