-- New vocabulary plans only. Legacy once/daily/word-project assignments retain their rules.
begin;
set local lock_timeout='5s';
create table public.homework_vocabulary_days (
  attempt_id uuid references public.homework_attempts on delete cascade,
  day date not null, word_keys text[] not null, plan jsonb not null,
  primary key(attempt_id,day)
);
alter table public.homework_vocabulary_days enable row level security;
revoke all on public.homework_vocabulary_days from public,anon,authenticated;
create table public.homework_vocabulary_introductions (
  attempt_id uuid references public.homework_attempts on delete cascade,
  word_key text not null, day date not null, reviewed_day date, primary key(attempt_id,word_key)
);
alter table public.homework_vocabulary_introductions enable row level security;
revoke all on public.homework_vocabulary_introductions from public,anon,authenticated;

alter function public.hw_validate_items(jsonb,boolean) rename to hw_validate_items_before_vocabulary;
create function public.hw_validate_items(p_items jsonb,p_draft boolean default false) returns void
language plpgsql immutable set search_path=pg_catalog,public as $$
declare chunk jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'bad_items'; end if;
  if not exists(select from jsonb_array_elements(p_items) i where i#>>'{config,block,vocabularyKey}' is not null) then
    perform public.hw_validate_items_before_vocabulary(p_items,p_draft); return;
  end if;
  if jsonb_array_length(p_items)>25000 or octet_length(p_items::text)>10000000 or exists(
    select from jsonb_array_elements(p_items) i where coalesce(i#>>'{config,block,vocabularyKey}','') !~ '^v1-[0-9]{1,4}$'
      or coalesce(i#>>'{config,block,method}','') not in ('material:learn','material:choice','material:say','material:spell')
      or jsonb_array_length(i#>'{content,questions}')>1) then raise exception 'invalid_vocabulary_items'; end if;
  for chunk in select jsonb_agg(i order by n) from jsonb_array_elements(p_items) with ordinality e(i,n) group by (n-1)/60 loop
    perform public.hw_validate_items_before_material_cards(chunk,p_draft);
  end loop;
end $$;

alter function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) rename to hw_assign_before_vocabulary;
create function public.hw_assign_draft(p_class uuid,p_draft jsonb,p_students uuid[],p_due timestamptz,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare mode text:=p_draft->>'dailySchedule'; lim int; n int; days int; r jsonb; normalized jsonb;
begin
  if not p_draft ? 'vocabulary' then
    if mode='target' or exists(select from jsonb_array_elements(p_draft->'items') i where i#>>'{config,block,vocabularyKey}' is not null)
      then raise exception 'invalid_vocabulary_plan'; end if;
    return public.hw_assign_before_vocabulary(p_class,p_draft,p_students,p_due,p_request);
  end if;
  perform public.hw_block_academy(p_class);
  lim:=(p_draft#>>'{vocabulary,dailyLimit}')::int;
  if p_draft#>>'{vocabulary,version}' is distinct from '1' or lim is null or lim not between 1 and 100
    or mode is null or mode not in ('mastery','deadline','target') or p_draft ? 'shortRepeat'
    or (mode='mastery' and p_due is not null) or (mode<>'mastery' and (p_due is null or p_due<=now()))
    then raise exception 'invalid_vocabulary_plan'; end if;
  perform public.hw_validate_items(p_draft->'items');
  -- Exactly one independent, full-word check and at least one selected activity per source sense.
  if exists(select from jsonb_array_elements(p_draft->'items') i
    group by i#>>'{config,block,vocabularyKey}' having
      count(*) filter(where i#>>'{config,block,groupKey}'='daily-word-check'
        and i#>>'{content,questions,0,qtype}'='text' and i#>>'{content,questions,0,gen}'='daily-word-check-v1'
        and i#>>'{content,questions,0,correct}'=i#>>'{content,questions,0,word}'
        and nullif(i#>>'{content,questions,0,correct}','') is not null)<>1
      or count(*) filter(where i#>>'{config,block,groupKey}' is distinct from 'daily-word-check')<1)
    then raise exception 'invalid_vocabulary_checks'; end if;
  select count(distinct i#>>'{config,block,vocabularyKey}') into n from jsonb_array_elements(p_draft->'items') i;
  if n not between 1 and 5000 then raise exception 'invalid_vocabulary_count'; end if;
  days:=(p_due at time zone 'Asia/Seoul')::date-(now() at time zone 'Asia/Seoul')::date+1;
  if mode='target' and (days<3 or n>lim*(days-2)) then raise exception 'vocabulary_goal_too_short'; end if;
  -- Preserve the original mode in the request digest even when passing the legacy wrapper.
  normalized:=jsonb_set(p_draft,'{vocabulary,mode}',to_jsonb(mode));
  if mode='target' then normalized:=jsonb_set(normalized,'{dailySchedule}','"mastery"'); end if;
  r:=public.hw_assign_before_vocabulary(p_class,normalized,p_students,p_due,p_request);
  update public.homework_assignments set settings=settings||jsonb_build_object('dailySchedule',mode,
    'vocabulary',jsonb_build_object('version',1,'dailyLimit',lim,'words',n,'completionRule','later-two-days-v1'))
    where id=(r->>'id')::uuid;
  return r;
end $$;
revoke all on function public.hw_validate_items(jsonb,boolean),public.hw_validate_items_before_vocabulary(jsonb,boolean),
  public.hw_assign_before_vocabulary(uuid,jsonb,uuid[],timestamptz,uuid),
  public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) to authenticated;
commit;
