begin;
set local lock_timeout='5s';
alter function public.hw_publication(uuid) rename to hw_publication_before_vocabulary;
create function public.hw_publication(p_assignment uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=public.hw_publication_before_vocabulary(p_assignment); settings jsonb;
begin
  select a.settings into settings from public.homework_assignments a where a.id=p_assignment;
  return doc||jsonb_build_object('vocabulary',settings->'vocabulary','dailySchedule',settings->>'dailySchedule');
end $$;
alter function public.hw_edit_activities(uuid,text,text,timestamptz,jsonb,uuid[]) rename to hw_edit_before_vocabulary;
create function public.hw_edit_activities(p_assignment uuid,p_version text,p_title text,p_due timestamptz,p_items jsonb,p_item_ids uuid[]) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=public.hw_publication(p_assignment);
begin
  if doc->'vocabulary' is distinct from 'null'::jsonb and doc->'vocabulary' is not null then
    if p_items is distinct from doc->'items' or to_jsonb(p_item_ids) is distinct from doc->'itemIds'
      then raise exception 'vocabulary_scope_immutable'; end if;
    if (doc->>'dailySchedule'='mastery' and p_due is not null) or
      (doc->>'dailySchedule'<>'mastery' and p_due is null) then raise exception 'invalid_vocabulary_plan'; end if;
  end if;
  perform public.hw_edit_before_vocabulary(p_assignment,p_version,p_title,p_due,p_items,p_item_ids);
end $$;
revoke all on function public.hw_publication_before_vocabulary(uuid),public.hw_edit_before_vocabulary(uuid,text,text,timestamptz,jsonb,uuid[]),
  public.hw_publication(uuid),public.hw_edit_activities(uuid,text,text,timestamptz,jsonb,uuid[]) from public,anon,authenticated;
grant execute on function public.hw_publication(uuid),public.hw_edit_activities(uuid,text,text,timestamptz,jsonb,uuid[]) to authenticated;
alter function public.hw_revise_publication(uuid,text,text,timestamptz,jsonb) rename to hw_revise_before_vocabulary;
create function public.hw_revise_publication(p_assignment uuid,p_version text,p_title text,p_due timestamptz,p_items jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=public.hw_publication(p_assignment);
begin
  if doc->'vocabulary' is distinct from 'null'::jsonb and doc->'vocabulary' is not null then
    perform public.hw_edit_activities(p_assignment,p_version,p_title,p_due,p_items,array(select jsonb_array_elements_text(doc->'itemIds')::uuid));
  else
    perform public.hw_revise_before_vocabulary(p_assignment,p_version,p_title,p_due,p_items);
  end if;
end $$;
revoke all on function public.hw_revise_before_vocabulary(uuid,text,text,timestamptz,jsonb),
  public.hw_revise_publication(uuid,text,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.hw_revise_publication(uuid,text,text,timestamptz,jsonb) to authenticated;
alter function public.hw_assignment_summary(uuid) rename to hw_summary_before_vocabulary;
create function public.hw_assignment_summary(p_assignment_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare doc jsonb:=public.hw_summary_before_vocabulary(p_assignment_id); a public.homework_assignments; rows jsonb;
begin
  select * into a from public.homework_assignments where id=p_assignment_id;
  if not a.settings ? 'vocabulary' then return doc; end if;
  select jsonb_agg(s||jsonb_build_object('vocabulary',public.hw_vocabulary_plan(a,t,(now() at time zone 'Asia/Seoul')::date)-'keys'
    ||jsonb_build_object('mode',a.settings->>'dailySchedule'),'vocabularyEnded',
      t.finished_at is not null or a.closed_at is not null or coalesce(a.due_at<now(),false)) order by n) into rows
    from jsonb_array_elements(doc->'students') with ordinality e(s,n)
    left join public.homework_attempts t on t.assignment_id=a.id and t.student_id=(s->>'student_id')::uuid;
  return jsonb_set(doc,'{students}',coalesce(rows,'[]'));
end $$;
revoke all on function public.hw_summary_before_vocabulary(uuid),public.hw_assignment_summary(uuid) from public,anon,authenticated;
grant execute on function public.hw_assignment_summary(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
