select
 (select title='뚝딱 보카' from public.voca_books where id='ttukttak-voca') as book_title,
 (select count(*) from public.voca_entries where book='ttukttak-voca' and version='2026-12-12-v1') as entries,
 (select count(*) from public.voca_entries where book='ttukttak-voca' and version='2026-12-12-v1' and jsonb_array_length(card->'senses')>0) as with_sense_reference,
 (select count(*) from public.voca_entries where book='ttukttak-voca' and version='2026-12-12-v1' and card->>'pronunciationStatus'='available') as with_complete_ipa,
 (select count(*) from public.word_bank where origin='classbank' and subcategory='뚝딱 보카') as renamed_dictionary_entries,
 (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('voca_books','voca_entries','voca_progress','voca_runs','voca_attempts','voca_events')) as rls_enabled,
 not has_function_privilege('anon','public.voca_state(uuid)','execute') as guest_denied,
 not has_function_privilege('authenticated','public.voca_question(uuid)','execute') as solution_endpoint_private,
 has_function_privilege('authenticated','public.voca_act(uuid,uuid,integer,text,text)','execute') as account_actions_enabled,
 not has_table_privilege('authenticated','public.voca_attempts','select') as attempts_private;
