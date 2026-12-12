-- Public versioned collections; private account learning, separate from student outcomes.
begin;
create table if not exists public.voca_books(id text primary key,title text not null,version text not null);
create table if not exists public.voca_entries(
 book text references public.voca_books(id),version text,no int,card jsonb not null,
 primary key(book,version,no),check(no>0));
create table if not exists public.voca_progress(
 owner uuid not null,book text not null,version text not null,no int not null,
 seen_at timestamptz not null default now(),last_exposure_at timestamptz,
 due_at timestamptz not null default now(),checks int not null default 0,streak int not null default 0,
 stats jsonb not null default '{}',primary key(owner,book,version,no),
 foreign key(book,version,no) references public.voca_entries(book,version,no));
create table if not exists public.voca_runs(
 id uuid primary key default gen_random_uuid(),owner uuid not null,book text not null,version text not null,
 day date not null default (now() at time zone 'Asia/Seoul')::date,queue int[] not null,
 modes text[] not null,position int not null default 1,revision int not null default 0,
 phase text not null default 'question' check(phase in ('question','feedback','done')),
 helped boolean not null default false,rule_version text not null default 'voca-v1',
 created_at timestamptz not null default now(),unique(owner,book,day));
create table if not exists public.voca_attempts(
 request uuid primary key,run uuid not null references public.voca_runs(id),position int not null,
 revision int not null,skill text not null,no int not null,question jsonb not null,
 response text,correct boolean not null,helped boolean not null,delayed boolean not null,
 recorded_at timestamptz not null default now(),result jsonb not null,
 unique(run,position));
create table if not exists public.voca_events(
 id uuid primary key,run uuid not null references public.voca_runs(id),position int not null,
 action text not null,reported_at timestamptz not null,recorded_at timestamptz not null default now(),
 visible_ms int not null,input_recent_ms int not null);
alter table public.voca_books enable row level security;
alter table public.voca_entries enable row level security;
alter table public.voca_progress enable row level security;
alter table public.voca_runs enable row level security;
alter table public.voca_attempts enable row level security;
alter table public.voca_events enable row level security;
revoke all on public.voca_books,public.voca_entries,public.voca_progress,public.voca_runs,public.voca_attempts,public.voca_events from public,anon,authenticated;

create or replace function public.voca_norm(p_text text) returns text language sql immutable set search_path=public as $$
 select trim(regexp_replace(lower(normalize(coalesce(p_text,''),NFKC)),'[^a-z0-9]+',' ','g'))
$$;

-- Internal: solution is never returned by the public state endpoint.
create or replace function public.voca_question(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare r public.voca_runs;c jsonb;s jsonb;q jsonb;mode text;solution text;choices jsonb;others jsonb;
begin
 select * into strict r from public.voca_runs where id=p_run;
 select card into c from public.voca_entries where book=r.book and version=r.version and no=r.queue[r.position];
 if c is null then return null;end if;
 mode:=r.modes[r.position];solution:=c->>'word';
 q:=jsonb_build_object('mode',mode,'prompt',c->>'meaning','pos',c->>'pos');
 if mode='listen' then q:=jsonb_build_object('mode',mode,'prompt','발음을 듣고 영어를 쓰세요.','audio',c->>'word');
 elsif mode='usage' then
  q:=jsonb_build_object('mode',mode,'prompt',replace(c->>'example',c->>'word','_____'),'meaning',c->>'meaning');
 elsif mode in ('synonym','antonym') then
  select value into s from jsonb_array_elements(c->'senses') where jsonb_array_length(value->case when mode='synonym' then 'synonyms' else 'antonyms' end)>0 limit 1;
  solution:=s->case when mode='synonym' then 'synonyms' else 'antonyms' end->>0;
  q:=jsonb_build_object('mode',mode,'prompt',c->>'word','definition',s->>'definition','sense_pos',s->>'pos','sense_id',s->>'id');
 elsif mode='meaning' then
  solution:=c->>'meaning';q:=jsonb_build_object('mode',mode,'prompt',c->>'word','pos',c->>'pos');
 elsif mode='pos' then
  solution:=c->>'pos';q:=jsonb_build_object('mode',mode,'prompt',c->>'word','meaning',c->>'meaning');
 end if;
 if mode in ('meaning','pos','synonym','antonym') then
  select coalesce(jsonb_agg(value),'[]') into others from (
   select value from (
    select distinct case when mode='meaning' then card->>'meaning' when mode='pos' then card->>'pos' else card->>'word' end as value
    from public.voca_entries where book=r.book and version=r.version
   ) d where value<>solution and value<>c->>'word'
     and (s is null or not ((s->'synonyms') ? value or (s->'antonyms') ? value))
   order by md5(value||r.id::text) limit 3
  ) d;
  select jsonb_agg(value order by md5(value::text||r.id::text)) into choices
   from jsonb_array_elements(others||jsonb_build_array(solution));
  q:=q||jsonb_build_object('choices',choices);
 end if;
 return q||jsonb_build_object('solution',solution);
end$$;

create or replace function public.voca_state(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare r public.voca_runs;c jsonb;a jsonb;
begin
 if auth.uid() is null then raise exception 'not_authenticated';end if;
 select * into r from public.voca_runs where id=p_run and owner=auth.uid();
 if not found then raise exception 'not_found';end if;
 if r.phase='feedback' then
  select result into a from public.voca_attempts where run=r.id and position=r.position;
  select card into c from public.voca_entries where book=r.book and version=r.version and no=r.queue[r.position];
 end if;
 return jsonb_build_object('run',r.id,'version',r.version,'revision',r.revision,'position',r.position,
  'total',cardinality(r.queue),'phase',r.phase,'rule_version',r.rule_version,
  'question',case when r.phase='question' then public.voca_question(r.id)-'solution' end,'card',c,'feedback',a,'helped',r.helped,
  'hint',case when r.phase='question' and r.helped then left(public.voca_question(r.id)->>'solution',1) end);
end$$;

create or replace function public.voca_summary(p_book text) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare b public.voca_books;today_run uuid;
begin
 if auth.uid() is null then raise exception 'not_authenticated';end if;
 select * into b from public.voca_books where id=p_book;
 if not found then raise exception 'not_found';end if;
 if b.version like 'pending:%' then raise exception 'book_not_ready';end if;
 select id into today_run from public.voca_runs where owner=auth.uid() and book=p_book and (day=(now() at time zone 'Asia/Seoul')::date or phase<>'done') order by day desc limit 1;
 return jsonb_build_object('book',b.id,'version',b.version,'title',b.title,'today_run',today_run,
  'total',(select count(*) from public.voca_entries where book=b.id and version=b.version),
  'met',(select count(*) from public.voca_progress where owner=auth.uid() and book=b.id and version=b.version),
  'due',(select count(*) from public.voca_progress where owner=auth.uid() and book=b.id and version=b.version and due_at<=now()),
  'delayed_by_skill',coalesce((select jsonb_object_agg(skill,n) from (
   select a.skill,count(distinct a.no) n from public.voca_attempts a join public.voca_runs r on r.id=a.run
   where r.owner=auth.uid() and r.book=b.id and r.version=b.version and a.delayed and a.correct and not a.helped group by a.skill
  ) x),'{}'::jsonb));
end$$;

create or replace function public.voca_start(p_book text,p_band text default 'all',p_new_limit int default 10) returns jsonb
language plpgsql security definer set search_path=public as $$
declare b public.voca_books;r public.voca_runs;q int[];newq int[];modes text[]:='{}';n int;c jsonb;checks int;mode text;
begin
 if auth.uid() is null then raise exception 'not_authenticated';end if;
 if p_new_limit is null or p_new_limit not between 1 and 50 or p_band is null or p_band not in ('all','foundation','middle','high','extension') then raise exception 'bad_input';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_book,0));
 select * into b from public.voca_books where id=p_book;
 if not found then raise exception 'not_found';end if;
 if b.version like 'pending:%' then raise exception 'book_not_ready';end if;
 select * into r from public.voca_runs where owner=auth.uid() and book=b.id and (day=(now() at time zone 'Asia/Seoul')::date or phase<>'done') order by day desc limit 1;
 if found then return public.voca_state(r.id);end if;
 select coalesce(array_agg(no order by due_at,no),'{}') into q from (
  select no,due_at from public.voca_progress where owner=auth.uid() and book=b.id and version=b.version and due_at<=now() order by due_at,no limit 20
 ) x;
 select coalesce(array_agg(no order by priority,no),'{}') into newq from (
  select e.no,case e.card->>'band' when 'foundation' then 0 when 'middle' then 1 when 'high' then 2 else 3 end priority
  from public.voca_entries e where e.book=b.id and e.version=b.version
   and (p_band='all' or e.card->>'band'=p_band)
   and not exists(select 1 from public.voca_progress p where p.owner=auth.uid() and p.book=e.book and p.version=e.version and p.no=e.no)
  order by priority,e.no limit least(p_new_limit,greatest(0,30-cardinality(q)))
 ) x;
 q:=q||newq;
 foreach n in array q loop
  select card into c from public.voca_entries where book=b.id and version=b.version and no=n;
  select p.checks into checks from public.voca_progress p where p.owner=auth.uid() and p.book=b.id and p.version=b.version and p.no=n;
  mode:=(array['spell','meaning','listen','usage','pos','synonym','antonym'])[coalesce(checks,0)%7+1];
  if mode='usage' and position(c->>'word' in c->>'example')=0 then mode:='spell';end if;
  if mode in ('synonym','antonym') and not exists(select 1 from jsonb_array_elements(c->'senses') s where jsonb_array_length(s->case when mode='synonym' then 'synonyms' else 'antonyms' end)>0) then mode:='meaning';end if;
  modes:=array_append(modes,mode);
 end loop;
 insert into public.voca_runs(owner,book,version,queue,modes,phase) values(auth.uid(),b.id,b.version,q,modes,case when cardinality(q)=0 then 'done' else 'question' end) returning * into r;
 return public.voca_state(r.id);
end$$;

create or replace function public.voca_act(p_run uuid,p_request uuid,p_revision int,p_action text,p_value text default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.voca_runs;p public.voca_progress;q jsonb;ok boolean;delayed boolean;skill text;n int;feedback jsonb;prior jsonb;next_streak int;result jsonb;old public.voca_attempts;
begin
 if auth.uid() is null then raise exception 'not_authenticated';end if;
 if p_request is null or p_action is null or p_action not in ('answer','unknown','hint','continue') or length(coalesce(p_value,''))>500 then raise exception 'bad_input';end if;
 select * into r from public.voca_runs where id=p_run and owner=auth.uid() for update;
 if not found then raise exception 'not_found';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||r.book,0));
 select * into old from public.voca_attempts where request=p_request;
 if found then
  if old.run<>r.id or old.revision<>p_revision or p_action not in ('answer','unknown') or old.response is distinct from (case when p_action='unknown' then null else p_value end) then raise exception 'request_conflict';end if;
  return public.voca_state(r.id);
 end if;
 -- Continue/hint retries at the immediately previous revision are harmless.
 if r.revision<>p_revision then
  if p_action='continue' and r.revision=p_revision+1 and r.phase in ('question','done') then return public.voca_state(r.id);end if;
  if p_action='hint' and r.revision=p_revision+1 and r.phase='question' and r.helped then return public.voca_state(r.id)||jsonb_build_object('hint',left(public.voca_question(r.id)->>'solution',1));end if;
  raise exception 'stale';
 end if;
 if p_action='continue' then
  if r.phase<>'feedback' then raise exception 'bad_phase';end if;
  update public.voca_progress set last_exposure_at=now() where owner=r.owner and book=r.book and version=r.version and no=r.queue[r.position];
  update public.voca_runs set position=position+1,revision=revision+1,helped=false,phase=case when position>=cardinality(queue) then 'done' else 'question' end where id=r.id;
  return public.voca_state(r.id);
 end if;
 if r.phase<>'question' then raise exception 'bad_phase';end if;
 q:=public.voca_question(r.id);n:=r.queue[r.position];skill:=r.modes[r.position];
 if p_action='hint' then
  update public.voca_runs set helped=true,revision=revision+1 where id=r.id;
  return public.voca_state(r.id)||jsonb_build_object('hint',left(q->>'solution',1));
 end if;
 select * into p from public.voca_progress where owner=r.owner and book=r.book and version=r.version and no=n;
 prior:=coalesce(p.stats->skill,'{}');
 ok:=p_action='answer' and public.voca_norm(p_value)=public.voca_norm(q->>'solution');
 delayed:=coalesce((prior->>'checked_at')::timestamptz<=now()-interval '24 hours' and coalesce(p.last_exposure_at,p.seen_at)<=now()-interval '24 hours',false);
 next_streak:=case when ok and not r.helped then coalesce(p.streak,0)+1 else 0 end;
 feedback:=jsonb_build_object('correct',ok,'helped',r.helped,'delayed',delayed,'skill',skill,'answer',q->>'solution');
 insert into public.voca_progress(owner,book,version,no,last_exposure_at,due_at,checks,streak,stats)
 values(r.owner,r.book,r.version,n,now(),now()+make_interval(days=>case when next_streak=0 then 1 when next_streak=1 then 3 when next_streak=2 then 7 when next_streak=3 then 14 else 30 end),coalesce(p.checks,0)+1,next_streak,
  coalesce(p.stats,'{}')||jsonb_build_object(skill,jsonb_build_object('checked_at',now(),'correct',ok,'helped',r.helped,'delayed_successes',coalesce((prior->>'delayed_successes')::int,0)+case when delayed and ok and not r.helped then 1 else 0 end)))
 on conflict(owner,book,version,no) do update set last_exposure_at=excluded.last_exposure_at,due_at=excluded.due_at,checks=excluded.checks,streak=excluded.streak,stats=excluded.stats;
 update public.voca_runs set phase='feedback',revision=revision+1 where id=r.id;
 insert into public.voca_attempts(request,run,position,revision,skill,no,question,response,correct,helped,delayed,result)
 values(p_request,r.id,r.position,r.revision,skill,n,q,case when p_action='unknown' then null else p_value end,ok,r.helped,delayed,feedback);
 return public.voca_state(r.id);
end$$;

-- Browse exposure prevents treating a recently opened answer as delayed recall.
create or replace function public.voca_expose(p_book text,p_version text,p_no int) returns void
language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'not_authenticated';end if;
 update public.voca_progress set last_exposure_at=now() where owner=auth.uid() and book=p_book and version=p_version and no=p_no;
 update public.voca_runs set helped=true where owner=auth.uid() and book=p_book and version=p_version and phase='question' and queue[position]=p_no;
end$$;

-- Same bounded client sensor queue/hook, a private actor endpoint, no student attribution.
create or replace function public.voca_sensor_report(p_run uuid,p_events jsonb) returns void
language plpgsql security definer set search_path=public as $$
declare r public.voca_runs;e jsonb;v int;i int;
begin
 if auth.uid() is null then raise exception 'not_authenticated';end if;
 select * into r from public.voca_runs where id=p_run and owner=auth.uid();
 if not found then raise exception 'not_found';end if;
 if jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>40 then raise exception 'bad_events';end if;
 for e in select value from jsonb_array_elements(p_events) loop
  v:=(e->>'visible_ms')::int;i:=(e->>'input_recent_ms')::int;
  if (e->>'position')::int not between 1 and cardinality(r.queue) or v not between 0 and 30000 or i not between 0 and v or
   e->>'action' not in ('shown','interval','left','hidden','resumed','submitted','hint','revealed','audio','help_requested','help_resolved') then raise exception 'bad_event';end if;
  insert into public.voca_events(id,run,position,action,reported_at,visible_ms,input_recent_ms)
   values((e->>'id')::uuid,r.id,(e->>'position')::int,e->>'action',(e->>'at')::timestamptz,v,i) on conflict(id) do nothing;
 end loop;
end$$;

revoke all on function public.voca_norm(text),public.voca_question(uuid),public.voca_state(uuid),public.voca_summary(text),public.voca_start(text,text,int),public.voca_act(uuid,uuid,int,text,text),public.voca_expose(text,text,int),public.voca_sensor_report(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.voca_state(uuid),public.voca_summary(text),public.voca_start(text,text,int),public.voca_act(uuid,uuid,int,text,text),public.voca_expose(text,text,int),public.voca_sensor_report(uuid,jsonb) to authenticated;
commit;
