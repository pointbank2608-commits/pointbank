begin;

create table public.student_teacher_assignments (
  student_id uuid primary key references public.students on delete cascade,
  teacher_id uuid not null references public.profiles on delete cascade,
  academy_id uuid not null references public.academies on delete cascade
);
alter table public.student_teacher_assignments enable row level security;
revoke all on public.student_teacher_assignments from public, anon, authenticated;

create function public.owner_teacher_roster() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare aid uuid;
begin
  select academy_id into aid from public.profiles where id=auth.uid() and role='owner';
  if aid is null or not public.academy_has_teaching_plan(aid) then
    raise insufficient_privilege using message='owner_required';
  end if;
  return jsonb_build_object(
    'teachers', (select jsonb_agg(jsonb_build_object('id',id,'name',display_name,'role',role)
        order by (role='owner') desc,display_name,id)
      from public.profiles where academy_id=aid and role in ('owner','teacher')),
    'students', coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,
        'className',c.name,'teacherId',t.id) order by c.name,s.name,s.id)
      from public.students s
      left join public.classes c on c.id=s.class_id and c.academy_id=aid
      left join public.student_teacher_assignments a on a.student_id=s.id and a.academy_id=aid
      left join public.profiles t on t.id=a.teacher_id and t.academy_id=aid and t.role in ('owner','teacher')
      where s.academy_id=aid and s.archived_at is null),'[]'::jsonb)
  );
end $$;

create function public.set_student_teacher(p_student uuid,p_expected uuid,p_teacher uuid) returns void
language plpgsql security definer set search_path='' as $$
declare aid uuid; current_teacher uuid;
begin
  select academy_id into aid from public.profiles where id=auth.uid() and role='owner' for share;
  if aid is null or not public.academy_has_teaching_plan(aid) then
    raise insufficient_privilege using message='owner_required';
  end if;
  perform 1 from public.students where id=p_student and academy_id=aid and archived_at is null for update;
  if not found then raise exception 'roster_changed'; end if;
  if p_teacher is not null then
    perform 1 from public.profiles where id=p_teacher and academy_id=aid and role in ('owner','teacher') for share;
    if not found then raise exception 'roster_changed'; end if;
  end if;
  select t.id into current_teacher from public.student_teacher_assignments a join public.profiles t on t.id=a.teacher_id
    where a.student_id=p_student and a.academy_id=aid and t.academy_id=aid and t.role in ('owner','teacher');
  if current_teacher is not distinct from p_teacher then return; end if;
  if current_teacher is distinct from p_expected then raise exception 'roster_changed'; end if;
  if p_teacher is null then
    delete from public.student_teacher_assignments where student_id=p_student;
  else
    insert into public.student_teacher_assignments(student_id,teacher_id,academy_id) values(p_student,p_teacher,aid)
      on conflict(student_id) do update set teacher_id=excluded.teacher_id,academy_id=excluded.academy_id;
  end if;
end $$;

revoke all on function public.owner_teacher_roster(),public.set_student_teacher(uuid,uuid,uuid) from public,anon;
grant execute on function public.owner_teacher_roster(),public.set_student_teacher(uuid,uuid,uuid) to authenticated;

commit;
