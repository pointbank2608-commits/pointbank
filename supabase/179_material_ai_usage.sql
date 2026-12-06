begin;
create table public.academy_material_ai_jobs (
  id uuid primary key,
  academy_id uuid not null references public.academies(id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null check(kind in ('scan','topic','worksheet','grammar','teaching','video_words','shadow')),
  pages integer not null check(pages between 0 and 6),
  delivered_pages integer not null check(delivered_pages between 0 and pages),
  state text not null check(state in ('running','failed','completed')),
  attempts jsonb not null check(jsonb_typeof(attempts)='array' and jsonb_array_length(attempts)>0)
);
create index academy_material_ai_jobs_report on public.academy_material_ai_jobs(kind,created_at,academy_id);
alter table public.academy_material_ai_jobs enable row level security;
revoke all on public.academy_material_ai_jobs from public,anon,authenticated;
grant select,insert,update on public.academy_material_ai_jobs to service_role;

create function public.admin_material_ai_usage(p_kind text,p_offset integer default 0)
returns table(academy_id uuid,academy_name text,academies bigint,jobs bigint,failed bigint,pages bigint,
  delivered bigint,calls bigint,unknown_cost bigint,input_tokens numeric,cached_tokens numeric,
  output_tokens numeric,known_usd numeric) language plpgsql stable security definer set search_path='' as $$
begin
  if public.is_platform_admin() is not true then raise insufficient_privilege; end if;
  if p_kind not in ('scan','topic','worksheet','grammar','teaching','video_words','shadow') or p_offset is null or p_offset<0 then
    raise exception 'invalid_report_filter';
  end if;
  return query
  with jobs_in_period as (
    select j.*,u.calls,u.unknown_cost,u.input_tokens,u.cached_tokens,u.output_tokens,u.usd
    from public.academy_material_ai_jobs j
    cross join lateral (
      select count(*) calls,count(*) filter(where e->>'usd' is null) unknown_cost,
        sum((e->>'input')::bigint) input_tokens,sum((e->>'cached')::bigint) cached_tokens,
        sum((e->>'output')::bigint) output_tokens,sum((e->>'usd')::numeric) usd
      from jsonb_array_elements(j.attempts) e
    ) u where j.kind=p_kind and j.created_at >= now()-interval '30 days'
  ), totals as (
    select j.academy_id id, count(distinct j.academy_id) academies,count(*) jobs,
      count(*) filter(where j.state='failed') failed,coalesce(sum(j.pages),0) pages,
      coalesce(sum(j.delivered_pages),0) delivered,coalesce(sum(j.calls),0)::bigint calls,
      coalesce(sum(j.unknown_cost),0)::bigint unknown_cost,
      coalesce(sum(j.input_tokens),0) input_tokens,coalesce(sum(j.cached_tokens),0) cached_tokens,
      coalesce(sum(j.output_tokens),0) output_tokens,coalesce(sum(j.usd),0) usd
    from jobs_in_period j group by grouping sets ((),(j.academy_id))
  ), ranked as (
    select t.*,row_number() over(partition by (t.id is null) order by t.jobs desc,t.id) pos from totals t
  )
  select r.id,a.name::text,r.academies,r.jobs,r.failed,r.pages,r.delivered,r.calls,r.unknown_cost,
    r.input_tokens,r.cached_tokens,r.output_tokens,r.usd
  from ranked r left join public.academies a on a.id=r.id
  where r.id is null or r.pos between p_offset::bigint+1 and p_offset::bigint+50
  order by (r.id is null) desc,r.pos;
end $$;
revoke all on function public.admin_material_ai_usage(text,integer) from public,anon;
grant execute on function public.admin_material_ai_usage(text,integer) to authenticated;
commit;
