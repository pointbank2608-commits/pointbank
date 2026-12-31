-- Pause and approved seat recovery. Existing rooms start unpaused.
begin;
alter table public.live_sessions add column paused_at timestamptz, add column resume_at timestamptz,
  add column held_ms bigint not null default 0, add column seat_version integer not null default 0;
alter table public.live_answers add column elapsed_ms bigint;
alter table public.live_presence add column active_at timestamptz not null default now();
create table public.live_returns (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.live_players(id) on delete cascade,
  claim_key uuid unique not null default gen_random_uuid(),
  pin text not null default lpad(floor(random()*10000)::int::text,4,'0'),
  expires timestamptz not null default now()+interval '2 minutes',
  result uuid, denied boolean not null default false
);
create index live_returns_player on public.live_returns(player_id);
alter table public.live_returns enable row level security;
revoke all on public.live_returns from public,anon,authenticated;

create function public.live_ping(p_token uuid) returns boolean
language plpgsql security definer set search_path=public as $$
begin
  update live_presence a set active_at=now()
    from live_players p where p.token=p_token and a.player_id=p.id
    and a.active_at<now()-interval '1 second';
  -- A lost broadcast should heal on the next heartbeat without fetching
  -- the question, leaderboard and answer on every ping.
  return (select s.paused_at is not null from live_sessions s join live_players p on p.session_id=s.id
    where p.token=p_token and s.ended_at is null);
end $$;

-- Only the requesting browser gets the random private key. The PIN is
-- for classroom identification and cannot be used to obtain a credential.
create function public.live_return_request(p_code text,p_nickname text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare pid uuid; r live_returns;
begin
  select p.id into pid from live_players p join live_sessions s on s.id=p.session_id
    where s.code=btrim(p_code) and lower(p.nickname)=lower(btrim(p_nickname))
    and s.ended_at is null and s.created_at>now()-interval '1 day'
    order by s.created_at desc limit 1 for update of p;
  if not found then raise exception 'unknown_seat'; end if;
  delete from live_returns where player_id=pid and expires<=now();
  if (select count(*) from live_returns where player_id=pid and not denied and result is null)>=3 then
    raise exception 'requests_pending';
  end if;
  insert into live_returns(player_id) values(pid) returning * into r;
  return jsonb_build_object('key',r.claim_key,'pin',r.pin);
end $$;

create function public.live_return_claim(p_key uuid,p_cancel boolean default false) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r live_returns;
begin
  select * into r from live_returns where claim_key=p_key for update;
  if not found or r.expires<=now() or r.denied then return '{"status":"closed"}'; end if;
  if r.result is null and not p_cancel then return '{"status":"waiting"}'; end if;
  delete from live_returns where id=r.id;
  if r.result is null or not exists(select 1 from live_players p join live_sessions s on p.session_id=s.id
      where p.id=r.player_id and p.token=r.result and s.ended_at is null) then return '{"status":"closed"}'; end if;
  return jsonb_build_object('status','approved','token',r.result);
end $$;

create function public.live_party_control(p_session uuid,p_action text default 'status',p_request uuid default null,
  p_index integer default null,p_phase text default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare
  s live_sessions; r live_returns; stamp timestamptz; extra bigint;
  new_token uuid; due bigint; obj jsonb;
begin
  if not coalesce(public.is_staff(),false) then raise exception 'not_found'; end if;
  if p_action='status' then
    select * into s from live_sessions where id=p_session and academy_id=public.my_academy_id();
  else
    select * into s from live_sessions where id=p_session and academy_id=public.my_academy_id() for update;
  end if;
  if s.id is null or s.ended_at is not null then raise exception 'not_found'; end if;
  stamp:=clock_timestamp();
  if p_action in ('pause','resume') then
    if s.phase='lobby' or s.q_index is distinct from p_index or s.phase is distinct from p_phase then
      raise exception 'phase_changed';
    end if;
    if p_action='pause' and s.paused_at is null and (s.resume_at is null or s.resume_at<=stamp) then
      update live_sessions set paused_at=stamp,resume_at=null where id=s.id returning * into s;
    elsif p_action='resume' and s.paused_at is not null then
      s.resume_at:=stamp+interval '3 seconds';
      extra:=round(extract(epoch from s.resume_at-s.paused_at)*1000);
      if s.phase='question' then
        s.q_started_at:=s.q_started_at+(s.resume_at-s.paused_at);
        if s.questions->s.q_index ? 'raceEndsAt' then
          due:=(s.questions->s.q_index->>'raceEndsAt')::bigint;
          s.questions:=jsonb_set(s.questions,array[s.q_index::text,'raceEndsAt'],to_jsonb(due+extra));
        end if;
      end if;
      update live_sessions set paused_at=null,resume_at=s.resume_at,held_ms=s.held_ms+extra,
        q_started_at=s.q_started_at,questions=s.questions where id=s.id returning * into s;
    end if;
  elsif p_action in ('approve','reject') then
    select a.* into r from live_returns a join live_players p on p.id=a.player_id
      where a.id=p_request and p.session_id=s.id and a.expires>stamp and not a.denied and a.result is null for update of a;
    if not found then raise exception 'expired_request'; end if;
    if p_action='approve' then
      update live_players set token=gen_random_uuid() where id=r.player_id returning token into new_token;
      update live_returns set denied=true where player_id=r.player_id and id<>r.id;
      update live_returns set result=new_token,expires=stamp+interval '2 minutes' where id=r.id;
      update live_sessions set seat_version=seat_version+1 where id=s.id returning * into s;
    else
      update live_returns set denied=true where id=r.id;
    end if;
  elsif p_action is distinct from 'status' then raise exception 'bad_action'; end if;
  obj:=jsonb_build_object('server_now',stamp,'paused_at',s.paused_at,'resume_at',s.resume_at,'seat_version',s.seat_version,
    'offline',coalesce((select jsonb_agg(p.id) from live_players p left join live_presence a on a.player_id=p.id
      where p.session_id=s.id and coalesce(a.active_at,p.joined_at)<=stamp-interval '10 seconds'),'[]'::jsonb),
    'pending',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',p.nickname,'pin',a.pin) order by a.expires)
      from live_returns a join live_players p on p.id=a.player_id where p.session_id=s.id
      and a.expires>stamp and not a.denied and a.result is null),'[]'::jsonb));
  if p_action<>'status' then obj:=obj||jsonb_build_object('session',s); end if;
  return obj;
end $$;
revoke all on function public.live_party_control(uuid,text,uuid,int,text) from public,anon;
grant execute on function public.live_party_control(uuid,text,uuid,int,text) to authenticated;
revoke all on function public.live_ping(uuid),public.live_return_request(text,text),public.live_return_claim(uuid,boolean) from public;
grant execute on function public.live_ping(uuid),public.live_return_request(text,text),public.live_return_claim(uuid,boolean) to authenticated,anon;

-- Patch only the affected clauses, preserve prior grants and reject unexpected versions.
do $changes$
declare body text;
begin
  if exists (select 1 from (values
    ('public.live_host_set(uuid,text,int)'::regprocedure,'5f34cc30ebf87ec975733075f5950b94'),
    ('public.live_join(text,text)'::regprocedure,'ab381a8d076737c8342c8dd0fa6a81a5'),
    ('public.live_state(uuid)'::regprocedure,'b3280bca0fd1005d2ee7f1c42d600e33'),
    ('public.live_submit(uuid,int,int,text)'::regprocedure,'43834255a9ec495938851f3408575ce0')
  ) v(id,expected) join pg_proc p on p.oid=v.id where md5(replace(p.prosrc,chr(13),''))<>v.expected)
    then raise exception 'Check live RPC versions before applying 223'; end if;

  body:=pg_get_functiondef('public.live_join(text,text)'::regprocedure);
  body:=split_part(body,'if p.id is not null then',1) ||
    $new$if p.id is not null then raise exception 'nickname_taken'; end if;
    if s.phase <> 'lobby' or s.party_matches$new$ || split_part(body,'or s.party_matches',2);
  if position('insert into public.live_players' in body)=0 then raise exception 'join mismatch'; end if;
  execute body;

  body:=pg_get_functiondef('public.live_host_set(uuid,text,int)'::regprocedure);
  body:=replace(body,'started:=clock_timestamp();',$new$started:=clock_timestamp();
  if p_phase <> 'ended' and (v_row.paused_at is not null or v_row.resume_at>started) then
    raise exception 'paused';
  end if;$new$);
  if position('paused_at' in body)=0 then raise exception 'host mismatch'; end if;
  execute body;

  body:=pg_get_functiondef('public.live_submit(uuid,int,int,text)'::regprocedure);
  body:=replace(body,'if s.ended_at is not null or s.phase',$new$if s.paused_at is not null or s.resume_at>clock_timestamp() then raise exception 'paused'; end if;
  if not exists (select 1 from public.live_players where id=p.id and token=p_token) then raise exception 'no_player'; end if;
  if s.ended_at is not null or s.phase$new$);
  body:=replace(body,'correct, potential, points)','correct, potential, points, elapsed_ms)');
  body:=replace(body,'case when v_ok then v_pot else 0 end)','case when v_ok then v_pot else 0 end, floor(v_elapsed*1000)::bigint)');
  if position('paused_at' in body)=0 or position('elapsed_ms' in body)=0 then raise exception 'submit mismatch'; end if;
  execute body;

  body:=pg_get_functiondef('public.live_state(uuid)'::regprocedure);
  body:=replace(body,$old$'server_now', clock_timestamp(),$old$,
    $new$'server_now', clock_timestamp(), 'paused_at', s.paused_at, 'resume_at', s.resume_at,$new$);
  body:=replace(body,'greatest(0,floor(extract(epoch from (mine.answered_at-s.q_started_at))*1000))',
    'coalesce(mine.elapsed_ms,greatest(0,floor(extract(epoch from (mine.answered_at-s.q_started_at))*1000)))');
  if position('paused_at' in body)=0 or position('elapsed_ms' in body)=0 then raise exception 'state mismatch'; end if;
  execute body;
end $changes$;
commit;
