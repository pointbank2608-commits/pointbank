-- 222. Race clocks. Deploy before offering the new settings. No table or grant changes.
-- Preserve the existing quiz and party RPC privileges and fail closed on schema drift.
begin;
do $guard$
begin
  if exists (
    select 1 from (values
      ('public.live_host_set(uuid,text,int)'::regprocedure,'5018c0142b84e4d01da0adb668f868eb'),
      ('public.live_submit(uuid,int,int,text)'::regprocedure,'4768fdcd5f6dae341f31cc1ef9a29cdf'),
      ('public.live_state(uuid)'::regprocedure,'335d3e3a47cda7171055b1182063a13c')
    ) v(id,expected) join pg_proc p on p.oid=v.id
    where md5(replace(p.prosrc,chr(13),''))<>v.expected
  ) then raise exception 'Check live quiz RPC versions before applying 222'; end if;
end $guard$;

create or replace function public.live_host_set(p_session_id uuid, p_phase text, p_q_index int)
returns public.live_sessions
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.live_sessions;
  qs jsonb;
  prev jsonb;
  gate jsonb;
  pool jsonb;
  started timestamptz;
  deadline bigint;
  n int;
  first_idx int;
begin
  if p_phase not in ('lobby', 'question', 'reveal', 'leaderboard', 'final', 'ended') then
    raise exception 'bad_phase';
  end if;
  select * into v_row from public.live_sessions
   where id=p_session_id and academy_id=public.my_academy_id() and public.is_staff() for update;
  if not found then raise exception 'not_found'; end if;
  started:=clock_timestamp();
  qs:=v_row.questions;
  if v_row.q_index>=0 then prev:=qs->v_row.q_index; end if;
  gate:=qs->p_q_index;
  if v_row.phase='question' and prev ? 'raceEndsAt' and prev->>'round' like '3D 레이싱 · %'
     and p_phase in ('question','leaderboard','final') then
    deadline:=(prev->>'raceEndsAt')::bigint;
    n:=(prev->>'raceGate')::int;
    first_idx:=v_row.q_index-n+1;
    if p_phase='question' and p_q_index=v_row.q_index+1 and extract(epoch from started)*1000<deadline then
      -- One new absolute answer index per gate, even after exhausting a short word list.
      pool:=qs->first_idx->'racePool';
      gate:=(pool->(n % jsonb_array_length(pool))) || jsonb_build_object(
        'raceGate',n+1,'raceSeconds',prev->'raceSeconds','raceEndsAt',deadline,'round',prev->'round');
      qs:=jsonb_insert(qs,array[v_row.q_index::text],gate,true);
    elsif extract(epoch from started)*1000>=deadline then
      -- The timeout wins even if the last answer and a transition race each other.
      p_q_index:=v_row.q_index;
      p_phase:=case when p_q_index+1<jsonb_array_length(qs) then 'leaderboard' else 'final' end;
      -- A timed race awards up to 1000 per gate while running. Scale the combined
      -- contest to the usual 1000-point share once, without changing correctness.
      if first_idx>0 or p_phase='leaderboard' then
        update public.live_answers a set
          points=round(a.points::numeric * (1000/n + ((a.q_index-first_idx)<1000%n)::int)/1000),
          potential=round(a.potential::numeric * (1000/n + ((a.q_index-first_idx)<1000%n)::int)/1000)
        where a.session_id=v_row.id and a.q_index between first_idx and p_q_index;
      end if;
    else
      return v_row;
    end if;
  elsif p_phase='question' and gate ? 'racePool' and gate->>'round' like '3D 레이싱 · %' then
    if (gate->>'raceSeconds')::int not in (60,180,300,600) or jsonb_array_length(gate->'racePool')<1 then
      raise exception 'invalid_race_clock';
    end if;
    deadline:=floor(extract(epoch from started)*1000)::bigint+1000*(gate->>'raceSeconds')::int;
    qs:=jsonb_set(qs,array[p_q_index::text,'raceEndsAt'],to_jsonb(deadline));
  end if;
  update public.live_sessions
     set phase = case when p_phase = 'ended' then phase else p_phase end,
         questions = qs,
         q_index = p_q_index,
         q_started_at = case when p_phase = 'question' then started else q_started_at end,
         ended_at = case when p_phase = 'ended' then now() else ended_at end
   where id = p_session_id
  returning * into v_row;
  return v_row;
end $$;

-- Patch only the affected clauses in 028 and 221. Keep the safe student projection;
-- never expose the pool, correct choices, or host configuration on the phone.
do $migration$
declare
  body text;
begin
  body:=pg_get_functiondef('public.live_submit(uuid,int,int,text)'::regprocedure);
  body:=replace(body,'where id = p.session_id;', 'where id = p.session_id for share;');
  body:=replace(body,'if v_kind <> ''buzzer'' and v_elapsed > v_secs + 2 then',
    $new$if q->>'round' like '3D 레이싱 · %' and q ? 'raceEndsAt'
     and extract(epoch from clock_timestamp())*1000 >= (q->>'raceEndsAt')::bigint then
    raise exception 'timeout';
  end if;
  if q->>'round' like '3D 레이싱 · %' and q->>'seconds'='0' then
    -- Retain a scoring window for speed bonuses without closing the gate.
    v_secs := 20;
  elsif v_kind <> 'buzzer' and v_elapsed > v_secs + 2 then$new$);
  if position('raceEndsAt' in body)=0 or position('for share;' in body)=0 then
    raise exception 'live_submit patch mismatch';
  end if;
  execute body;
  body:=pg_get_functiondef('public.live_state(uuid)'::regprocedure);
  body:=replace(body,$old$'round', q -> 'round');$old$,
    $new$'round', q -> 'round');
    if q ? 'raceEndsAt' then
      safe:=safe || jsonb_build_object('raceEndsAt',q->'raceEndsAt','raceGate',q->'raceGate');
    end if;$new$);
  if position('raceEndsAt' in body)=0 then raise exception 'live_state patch mismatch'; end if;
  execute body;
end $migration$;
commit;
