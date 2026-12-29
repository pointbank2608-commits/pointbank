-- Race gates. Reapply 219_live_race_grid.sql to roll back.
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
      select * from ranked order by (id=p.id) desc, place, slot limit 10
    )
    select json_build_object(
      'grid',json_agg(json_build_object('slot',slot,'me',id=p.id,'rank',place,'score',score) order by slot),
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
    'race', race,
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
