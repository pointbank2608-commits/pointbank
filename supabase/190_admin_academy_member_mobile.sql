begin;

create or replace function public.admin_academy_detail(p_academy_id uuid)
returns json
language sql stable security definer set search_path = ''
as $$
  select case when not public.is_platform_admin() then null else json_build_object(
    'academy', (select to_json(a) from (
        select id, name, created_at, plan, plan_status, plan_started_at, plan_expires_at, next_billing_at,
               billing_failure_count, card_brand, card_last4, invite_code, point_unit
          from public.academies where id = p_academy_id) a),
    'members', (select coalesce(json_agg(m order by m.role, m.created_at), '[]'::json) from (
        select p.id, p.display_name, p.role, p.created_at, u.email, u.last_sign_in_at, c.mobile
          from public.profiles p join auth.users u on u.id = p.id
          left join public.teacher_signup_contacts c on c.user_id = p.id
         where p.academy_id = p_academy_id and p.role in ('owner', 'teacher')) m),
    'usage', json_build_object(
        'classes', (select count(*) from public.classes where academy_id = p_academy_id),
        'students', (select count(*) from public.students where academy_id = p_academy_id),
        'lessons', (select count(*) from public.curriculum_lessons where academy_id = p_academy_id),
        'lessons_30d', (select count(*) from public.curriculum_lessons where academy_id = p_academy_id and updated_at >= now() - interval '30 days'),
        'word_lists', (select count(*) from public.word_lists where academy_id = p_academy_id),
        'game_templates', (select count(*) from public.game_templates where academy_id = p_academy_id),
        'quizshows_30d', (select count(*) from public.live_sessions where academy_id = p_academy_id and created_at >= now() - interval '30 days'),
        'transactions_30d', (select count(*) from public.transactions where academy_id = p_academy_id and created_at >= now() - interval '30 days')
    ),
    'note', (select note from public.academy_admin_notes where academy_id = p_academy_id),
    'tickets', (select coalesce(json_agg(t order by t.updated_at desc), '[]'::json) from (
        select id, subject, category, status, updated_at from public.support_tickets where academy_id = p_academy_id limit 20) t),
    'actions', (select coalesce(json_agg(x order by x.created_at desc), '[]'::json) from (
        select action, detail, created_at from public.admin_actions where academy_id = p_academy_id order by created_at desc limit 20) x)
  ) end
$$;

revoke all on function public.admin_academy_detail(uuid) from public, anon;
grant execute on function public.admin_academy_detail(uuid) to authenticated;
commit;
