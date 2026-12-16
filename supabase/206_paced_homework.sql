-- 206 -> 206a -> 206b -> 206b2 -> 206c -> 206d. Skip 206_rollback. No active plans change until a v2 draft is issued.
begin;
set local lock_timeout = '5s';
-- The first server-graded diagnosis survives daily resets. Do not use game points.
create table public.homework_paced_diagnosis (
  attempt_id uuid references public.homework_attempts on delete cascade,
  word_key text not null, correct boolean not null,
  primary key(attempt_id,word_key)
);
alter table public.homework_paced_diagnosis enable row level security;
revoke all on public.homework_paced_diagnosis from public,anon,authenticated;

create function public.hw_paced_record() returns trigger language plpgsql security definer
set search_path=pg_catalog,public as $$
begin
  insert into public.homework_paced_diagnosis
  select new.attempt_id,i.config#>>'{block,vocabularyKey}',new.correct
    from public.homework_items i join public.homework_assignments a on a.id=i.assignment_id
    where i.id=new.item_id and i.config#>>'{block,groupKey}'='paced-diagnosis'
      and a.settings#>>'{vocabulary,version}'='2'
    on conflict do nothing;
  return new;
end $$;
revoke all on function public.hw_paced_record() from public,anon,authenticated;
create trigger hw_paced_record after insert on public.homework_answers
for each row when (new.q_index=0 and new.correct is not null)
execute function public.hw_paced_record();
commit;
