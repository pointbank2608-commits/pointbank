import { fetchClasses } from './api';
import { supabase } from './supabase';

// PostgREST limits the size of a response. Keep totals accurate for large rosters.
async function readPages<T>(page: (from: number, to: number) => PromiseLike<{
  data: T[] | null; error: { message: string } | null;
}>) {
  const rows: T[] = [];
  const size = 500;
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

export async function loadStudentOverview(academyId: string, day: string, homework: boolean, solo: boolean) {
  const start = new Date(day + 'T00:00:00+09:00');
  const end = new Date(start.getTime() + 86_400_000).toISOString();
  const [classes, students, attendance, credits, online, individual] = await Promise.all([
    fetchClasses(academyId),
    readPages((from, to) => supabase.from('students').select('id,name,class_id').eq('academy_id', academyId)
      .is('archived_at', null).order('name').order('id').range(from, to)),
    readPages((from, to) => supabase.from('attendance').select('student_id,checked_out_at').eq('academy_id', academyId)
      .eq('attended_on', day).order('id').range(from, to)),
    readPages((from, to) => supabase.from('transactions').select('student_id,delta').eq('academy_id', academyId)
      .gt('delta', 0).gte('created_at', start.toISOString()).lt('created_at', end).order('id').range(from, to)),
    homework ? readPages((from, to) => supabase.from('homework_attempts').select('student_id,homework_assignments!inner(academy_id)')
      .eq('homework_assignments.academy_id', academyId).gte('finished_at', start.toISOString())
      .lt('finished_at', end).order('id').range(from, to)) : [],
    solo ? readPages((from, to) => supabase.from('solo_assignments').select('student_id').eq('academy_id', academyId)
      .eq('kind', 'homework').gte('finished_at', start.toISOString()).lt('finished_at', end).order('id').range(from, to)) : [],
  ]);
  const present = new Map(attendance.map(row => [row.student_id, row.checked_out_at ? 'left' : 'present']));
  const earned = new Map<string, number>();
  const completed = new Map<string, number>();
  for (const row of credits) earned.set(row.student_id, (earned.get(row.student_id) ?? 0) + row.delta);
  for (const row of [...online, ...individual]) completed.set(row.student_id, (completed.get(row.student_id) ?? 0) + 1);
  const classNames = new Map(classes.map(c => [c.id, c.name]));
  return { classes, students: students.map(s => ({
    id: String(s.id), name: String(s.name), classId: String(s.class_id), className: classNames.get(s.class_id),
    attendance: present.get(s.id) ?? 'unrecorded', points: earned.get(s.id) ?? 0, homework: completed.get(s.id) ?? 0,
  })) };
}
