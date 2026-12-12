begin;
set local lock_timeout='5s';
alter function public.hw_validate_items(jsonb,boolean) rename to hw_validate_before_vocab_games;
create function public.hw_validate_items(p_items jsonb,p_draft boolean default false) returns void
language plpgsql immutable set search_path=pg_catalog,public as $$
declare base jsonb; games jsonb; g jsonb; q jsonb; k text; line text; graded jsonb;
begin
  if not exists(select from jsonb_array_elements(p_items) i where i#>'{config,block,vocabularyKeys}' is not null) then
    perform public.hw_validate_before_vocab_games(p_items,p_draft);return;
  end if;
  if jsonb_array_length(p_items)>25000 or octet_length(p_items::text)>10000000 then raise exception 'bad_items'; end if;
  select jsonb_agg(i order by n) filter(where i#>'{config,block,vocabularyKeys}' is null),
    jsonb_agg(i order by n) filter(where i#>'{config,block,vocabularyKeys}' is not null) into base,games
    from jsonb_array_elements(p_items) with ordinality e(i,n);
  perform public.hw_validate_before_vocab_games(base,p_draft);
  for g in select jsonb_array_elements(games) loop
    if g->>'kind' is distinct from 'game' or g#>>'{config,block,type}' is distinct from 'study'
      or g#>>'{config,block,completion}' is distinct from 'confirm'
      or g#>>'{config,reviewPlay,version}' is distinct from '1'
      or coalesce(g#>>'{config,reviewPlay,game}','') not in
        ('memory','flip','guess','shoot','hoops','spelling','whack','fish','balloon','hangman','monster','claw','maze','plane','group','cross')
      or g#>>'{config,block,groupKey}' is distinct from 'review-game:'||(g#>>'{config,reviewPlay,game}')
      or jsonb_typeof(g#>'{config,block,vocabularyKeys}') is distinct from 'array'
      or jsonb_array_length(g#>'{config,block,vocabularyKeys}') not between 1 and 2
      or jsonb_typeof(g#>'{config,reviewPlay,rounds}') is distinct from 'array'
      or jsonb_array_length(g#>'{config,reviewPlay,rounds}')>2 then raise exception 'invalid_vocabulary_game'; end if;
    for k in select jsonb_array_elements_text(g#>'{config,block,vocabularyKeys}') loop
      if not exists(select from jsonb_array_elements(base) c where c#>>'{config,block,vocabularyKey}'=k
        and c#>>'{config,block,groupKey}'='daily-word-check') then raise exception 'vocabulary_game_outside_scope'; end if;
    end loop;
    perform public.hw_validate_items_before_material_cards(jsonb_build_array(g),p_draft);
    if g#>>'{config,reviewPlay,game}'='flip' then
      if g#>>'{config,block,method}' is distinct from 'flip' then raise exception 'invalid_vocabulary_game'; end if;
      for line in select unnest(string_to_array(g#>>'{config,block,text}',E'\n')) loop
        if not exists(select from jsonb_array_elements(base) c where c#>>'{config,block,groupKey}'='daily-word-check'
          and g#>'{config,block,vocabularyKeys}' ? (c#>>'{config,block,vocabularyKey}')
          and split_part(line,' | ',1)=btrim(regexp_replace(c#>>'{content,questions,0,word}','[|\n\r]',' ','g'))
          and split_part(line,' | ',2)=btrim(regexp_replace(c#>>'{content,questions,0,prompt}','[|\n\r]',' ','g')))
          then raise exception 'vocabulary_game_outside_scope'; end if;
      end loop;
    else
      if g#>>'{config,block,method}' is distinct from 'review:play' or jsonb_array_length(g#>'{config,reviewPlay,rounds}')<1
        then raise exception 'invalid_vocabulary_game'; end if;
      graded:=jsonb_set(jsonb_set(jsonb_set(g,'{kind}','"quiz"'),'{config,block,type}','"recall"'),'{config,block,completion}','"answers"');
      graded:=jsonb_set(graded,'{content,questions}',g#>'{config,reviewPlay,rounds}');
      perform public.hw_validate_items_before_material_cards(jsonb_build_array(graded),p_draft);
      for q in select jsonb_array_elements(g#>'{config,reviewPlay,rounds}') loop
        if not exists(select from jsonb_array_elements(base) c where c#>>'{config,block,groupKey}'='daily-word-check'
          and g#>'{config,block,vocabularyKeys}' ? (c#>>'{config,block,vocabularyKey}')
          and q#>>'{card,word}'=c#>>'{content,questions,0,word}' and q#>>'{card,meaning}'=c#>>'{content,questions,0,prompt}')
          then raise exception 'vocabulary_game_outside_scope'; end if;
      end loop;
    end if;
  end loop;
end $$;

alter function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) rename to hw_assign_before_vocab_games;
create function public.hw_assign_draft(p_class uuid,p_draft jsonb,p_students uuid[],p_due timestamptz,p_request uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare base jsonb; games jsonb; normalized jsonb; r jsonb; pos int;
begin
  if not exists(select from jsonb_array_elements(p_draft->'items') i where i#>'{config,block,vocabularyKeys}' is not null)
    then return public.hw_assign_before_vocab_games(p_class,p_draft,p_students,p_due,p_request); end if;
  perform public.hw_block_academy(p_class);
  if not p_draft ? 'vocabulary' then raise exception 'invalid_vocabulary_plan'; end if;
  perform public.hw_validate_items(p_draft->'items');
  select jsonb_agg(i order by n) filter(where i#>'{config,block,vocabularyKeys}' is null),
    jsonb_agg(i order by n) filter(where i#>'{config,block,vocabularyKeys}' is not null) into base,games
    from jsonb_array_elements(p_draft->'items') with ordinality e(i,n);
  normalized:=jsonb_set(jsonb_set(p_draft,'{items}',base),'{vocabulary,gameHash}',to_jsonb(md5(games::text)));
  -- The existing authorization, seats and request digest run before any row is added.
  r:=public.hw_assign_before_vocab_games(p_class,normalized,p_students,p_due,p_request);
  if not exists(select from public.homework_items where assignment_id=(r->>'id')::uuid and config#>'{block,vocabularyKeys}' is not null) then
    select coalesce(max(position),-1)+1 into pos from public.homework_items where assignment_id=(r->>'id')::uuid;
    insert into public.homework_items(assignment_id,position,kind,title,config,content)
      select (r->>'id')::uuid,pos+n-1,i->>'kind',i->>'title',i->'config',i->'content'
      from jsonb_array_elements(games) with ordinality e(i,n);
  end if;
  update public.homework_assignments set settings=jsonb_set(settings,'{vocabulary,gamesVersion}','1') where id=(r->>'id')::uuid;
  return r;
end $$;
revoke all on function public.hw_validate_before_vocab_games(jsonb,boolean),public.hw_validate_items(jsonb,boolean),
  public.hw_assign_before_vocab_games(uuid,jsonb,uuid[],timestamptz,uuid),public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.hw_assign_draft(uuid,jsonb,uuid[],timestamptz,uuid) to authenticated;
commit;
