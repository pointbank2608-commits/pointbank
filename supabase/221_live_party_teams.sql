-- Apply before releasing the QR party UI. Older sessions and non-party quizzes still work.
alter table public.live_sessions add column if not exists party_matches jsonb not null default '{}';

create or replace function public.live_party_capacity(qs jsonb) returns int
language sql immutable set search_path=public as $$
  select case when qs->0->>'villagePlan' is not null or exists (
    select from jsonb_array_elements(qs) q where q->>'round' like '3D 레이싱 · %'
  ) then 32 else 80 end
$$;

-- The same session lock serializes new joins and match starts. RLS and live_host_set
-- restrict the host to staff in the owning academy. No student tokens enter the roster.
create or replace function public.live_start_match(p_session_id uuid,p_q_index int,p_match jsonb)
returns public.live_sessions language plpgsql security invoker set search_path=public as $$
declare
  s public.live_sessions;
  game text;
  roster jsonb := p_match->'teams';
  solo boolean := p_match->>'mode'='solo';
  num int;
  groups_used int;
  largest int;
begin
  select * into s from public.live_sessions where id=p_session_id and ended_at is null for update;
  if not found or p_q_index is null or not (
    (s.phase='lobby' and p_q_index=0) or
    (s.phase='leaderboard' and p_q_index=s.q_index+1)
  ) then raise exception 'invalid_start'; end if;
  game := case when s.questions->p_q_index->>'round' like '3D 레이싱 · %' then 'race'
               when s.questions->p_q_index->>'round' like '보카 대회 · %' then 'quiz' end;
  if game is null or s.party_matches ? game or jsonb_typeof(roster) is distinct from 'object'
     or coalesce(p_match->>'mode','') not in ('solo','manual','random') then
    raise exception 'invalid_match';
  end if;
  perform 1 from public.live_players where session_id=s.id for update;
  select count(*) into num from public.live_players where session_id=s.id;
  if num=0 or num<>(select count(*) from jsonb_object_keys(roster))
     or exists(select from public.live_players where session_id=s.id and not (roster ? id::text))
     then raise exception 'roster_changed'; end if;
  if num>public.live_party_capacity(s.questions) or (solo and game='race' and num>16)
     then raise exception 'too_many_players'; end if;
  if exists(select from jsonb_each(roster) where jsonb_typeof(value)<>'number'
          or value::text !~ (case when solo then '^0$' else '^[1-8]$' end))
    then raise exception 'invalid_teams'; end if;
  select count(distinct value),max(value::int) into groups_used,largest from jsonb_each_text(roster);
  if not solo and (groups_used<2 or largest<>groups_used) then raise exception 'invalid_teams'; end if;
  update public.live_sessions set party_matches=jsonb_set(party_matches,array[game],p_match) where id=s.id;
  return public.live_host_set(s.id,'question',p_q_index);
end $$;
-- Hosted Supabase grants anon explicit EXECUTE in addition to PUBLIC.
revoke all on function public.live_start_match(uuid,int,jsonb) from public, anon;
grant execute on function public.live_start_match(uuid,int,jsonb) to authenticated;

create or replace function public.live_join(p_code text, p_nickname text)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  v_nick text := btrim(coalesce(p_nickname, ''));
  s public.live_sessions;
  p public.live_players;
  v_seen timestamptz;
begin
  if char_length(v_nick) < 1 or char_length(v_nick) > 12 then
    raise exception 'bad_nickname';
  end if;
  select * into s from public.live_sessions
   where code = btrim(coalesce(p_code, '')) and ended_at is null and created_at > now() - interval '1 day'
   order by created_at desc limit 1 for update;
  if s.id is null then
    raise exception 'no_session';
  end if;

  select * into p from public.live_players
   where session_id = s.id and lower(nickname) = lower(v_nick)
   for update;
  if p.id is not null then
    -- 20초 넘게 조용했으면 창이 꺼진 것 — 같은 참가자로 다시 들어온다(점수 유지)
    select last_seen_at into v_seen from public.live_presence where player_id = p.id;
    if v_seen > now() - interval '20 seconds' then
      raise exception 'nickname_taken';
    end if;
    insert into public.live_presence (player_id, last_seen_at) values (p.id, now())
    on conflict (player_id) do update set last_seen_at = excluded.last_seen_at;
    return json_build_object('token', p.token, 'code', s.code, 'nickname', p.nickname, 'rejoined', true);
  end if;

  if s.phase = 'final' or s.party_matches <> '{}'::jsonb then
    raise exception 'finished';
  end if;
  if (select count(*) from public.live_players where session_id = s.id) >= public.live_party_capacity(s.questions) then
    raise exception 'full';
  end if;
  insert into public.live_players (session_id, nickname) values (s.id, v_nick) returning * into p;
  insert into public.live_presence (player_id, last_seen_at) values (p.id, now());
  return json_build_object('token', p.token, 'code', s.code, 'nickname', p.nickname, 'rejoined', false);
end $$;

create or replace function public.live_state(p_token uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare
  p public.live_players;
  s public.live_sessions;
  q jsonb;
  safe jsonb;
  mine public.live_answers;
  v_total int;
  v_rank int;
  v_players int;
  v_buzz int;
  v_hide boolean := false;
  race json;
  race_first int;
  committed_gate boolean;
  v_game text;
  v_team int;
  v_team_json json;
  v_grid json;
begin
  select * into p from public.live_players where token = p_token;
  if p.id is null then
    return json_build_object('error', 'no_player');
  end if;
  -- 이 휴대폰이 아직 보고 있다는 표시(5초에 한 번만 써서 쓰기 부담을 줄인다) — live_join 이 "창이 꺼진 사람"을 알아보는 데 쓴다
  insert into public.live_presence (player_id, last_seen_at) values (p.id, now())
  on conflict (player_id) do update set last_seen_at = excluded.last_seen_at
   where public.live_presence.last_seen_at < now() - interval '5 seconds';
  select * into s from public.live_sessions where id = p.session_id;
  if s.ended_at is not null then
    return json_build_object('phase', 'ended', 'title', s.title, 'nickname', p.nickname);
  end if;
  if s.q_index >= 0 and s.q_index < jsonb_array_length(s.questions) then
    q := s.questions -> s.q_index;
    safe := jsonb_build_object(
      'kind', q -> 'kind', 'prompt', q -> 'prompt', 'imageUrl', q -> 'imageUrl',
      'choices', q -> 'choices', 'seconds', q -> 'seconds', 'round', q -> 'round');
    if q ->> 'style' = 'picture' then
      safe := safe || jsonb_build_object('style','picture');
    end if;
    if s.phase <> 'question' then
      safe := safe || jsonb_build_object('correctIndex', q -> 'correctIndex', 'answer', q -> 'answer');
    end if;
    select * into mine from public.live_answers where player_id = p.id and q_index = s.q_index;
  end if;
  -- 문제가 열려 있는 동안엔 지금 문제 점수를 빼고 센다(점수가 오르는 걸 보고 정답을 미리 알지 않게).
  -- 부저는 선생님이 그 자리에서 판정하니 바로 반영.
  -- A unique live_answers row locks this player's choice. No answer key
  -- or other player's choice is disclosed, including after a wrong pick.
  committed_gate := mine.id is not null and q ->> 'kind' = 'choice'
                    and coalesce(q ->> 'round' like '3D 레이싱 · %', false);
  v_hide := s.phase = 'question' and coalesce(q ->> 'kind', 'choice') <> 'buzzer'
            and not committed_gate;
  select coalesce(sum(points), 0) into v_total from public.live_answers
   where player_id = p.id and not (v_hide and q_index = s.q_index);
  select count(*) + 1 into v_rank from (
    select pl.id, coalesce(sum(a.points), 0) as total
      from public.live_players pl
      left join public.live_answers a on a.player_id = pl.id and not (v_hide and a.q_index = s.q_index)
     where pl.session_id = s.id group by pl.id
  ) x where x.total > v_total;
  select count(*) into v_players from public.live_players where session_id = s.id;
  if mine.id is not null and q ->> 'kind' = 'buzzer' then
    select count(*) + 1 into v_buzz from public.live_answers
     where session_id = s.id and q_index = s.q_index and answered_at < mine.answered_at;
  end if;
  -- Round the per-player mean once. An absent member still counts in the divisor.
  v_game := case when q->>'round' like '3D 레이싱 · %' then 'race' else 'quiz' end;
  v_team := nullif((s.party_matches->v_game->'teams'->>p.id::text)::int,0);
  if v_team is not null then
    with members as (
      select (s.party_matches->v_game->'teams'->>pl.id::text)::int as num,
             coalesce(sum(a.points),0) as points
      from public.live_players pl left join public.live_answers a on a.player_id=pl.id
        and a.q_index<=s.q_index-v_hide::int
        and (s.questions->a.q_index->>'round' like '3D 레이싱 · %')=(v_game='race')
      where pl.session_id=s.id group by pl.id
    ), scores as (
      select num,round(avg(points))::int as score from members group by num
    ), ranks as (
      select *,rank() over(order by score desc) as place from scores
    )
    select json_build_object('number',v_team,'score',max(score) filter(where num=v_team),
        'rank',max(place) filter(where num=v_team),'count',count(*)),
        json_agg(json_build_object('slot',num-1,'me',num=v_team,'rank',place,'score',score) order by num)
      into v_team_json,v_grid from ranks;
  end if;
  -- Until this player commits, exclude the current gate from every score.
  -- After committing, include current scores but keep identities and lanes private.
  if s.phase in ('question','reveal') and q ->> 'round' like '3D 레이싱 · %' then
    select min(n-1)::int into race_first
      from jsonb_array_elements(s.questions) with ordinality as r(item,n)
     where item ->> 'round' like '3D 레이싱 · %';
    with grid as (
      select pl.id, row_number() over (order by pl.joined_at,pl.id)-1 as slot,
             coalesce(sum(a.points),0) as score
        from public.live_players pl
        left join public.live_answers a on a.player_id=pl.id
          and a.q_index between race_first and s.q_index - (v_hide::int)
       where pl.session_id=s.id
       group by pl.id
    ), ranked as (
      select *, rank() over(order by score desc) as place from grid
    ), visible as (
      select * from ranked order by (id=p.id) desc, place, slot limit (case when s.party_matches ? 'race' then 16 else 10 end)
    )
    select json_build_object(
      'grid',coalesce(v_grid,json_agg(json_build_object('slot',slot,'me',id=p.id,'rank',place,'score',score) order by slot)),
      'pickedMs',case when not v_hide and mine.correct then
        greatest(0,floor(extract(epoch from (mine.answered_at-s.q_started_at))*1000)) end,
      'streak',case when not v_hide and mine.correct then (
        select count(*) from (
          select a.q_index, row_number() over (order by a.q_index desc) as seq
            from public.live_answers a
           where a.player_id=p.id and a.q_index between race_first and s.q_index and a.correct
        ) wins where wins.q_index=s.q_index+1-wins.seq
      ) else 0 end
    ) into race from visible;
  end if;
  return json_build_object(
    'team', v_team_json, 'race', race,
    'title', s.title,
    'phase', s.phase,
    'q_index', s.q_index,
    'q_count', jsonb_array_length(s.questions),
    'question', safe,
    'started_at', s.q_started_at,
    'server_now', clock_timestamp(),
    'nickname', p.nickname,
    'score', v_total,
    'rank', v_rank,
    'players', v_players,
    'my_answer', case when mine.id is null then null else json_build_object(
      'choice', mine.choice,
      'text', mine.answer,
      'correct', case when not v_hide then mine.correct end,
      'points', case when not v_hide then mine.points end,
      'buzz_order', v_buzz) end
  );
end $$;
