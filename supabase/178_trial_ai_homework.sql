begin;
create or replace function public.reserve_enabled_scan(p_academy_id uuid)
returns boolean language plpgsql set search_path='' as $$
begin
  if not exists(select from public.academy_scan_access where academy_id=p_academy_id and enabled)
     and not exists(select from public.academies where id=p_academy_id and plan='free'
          and trial_ends_at >= (now() at time zone 'Asia/Seoul')::date) then
    raise sqlstate '42501' using message='scan_disabled';
  end if;
  return public.reserve_textbook_extraction(p_academy_id);
end $$;

create or replace function public.academy_feature(p_academy uuid,p_key text)
returns boolean language sql stable security definer set search_path='' as $$
  select public.academy_has_teaching_plan(p_academy) and coalesce((
    select (p_key='homework' and a.plan='free' and a.trial_ends_at >= (now() at time zone 'Asia/Seoul')::date)
      or coalesce((a.features->>p_key)::boolean,p_key='group')
    from public.academies a where a.id=p_academy),false)
$$;

create or replace function public.require_homework_seat() returns trigger
language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
  select academy_id into aid from public.students where id=new.student_id;
  if exists(select from public.homework_seat_plans where academy_id=aid)
     and not exists(select from public.academies where id=aid and plan='free' and trial_ends_at >= (now() at time zone 'Asia/Seoul')::date)
     and not exists(select from public.homework_seat_students where academy_id=aid and student_id=new.student_id)
     then raise exception '숙제를 배정하려면 학생에게 유료 숙제 자리를 먼저 배정해 주세요.'; end if;
  return new;
end $$;
commit;
