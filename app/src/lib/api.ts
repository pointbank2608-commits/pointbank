import {queueGameTemplateWrite} from './gameTemplateWrites';
import i18n from '../i18n';
import { GAME_CATALOG } from './gameCatalog';
import { activityName } from './activityNames';
import { isActivityDraft, patchActivityDraft } from './quickActivity';
import { supabase } from './supabase';
import type {
  Academy,
  AdminAcademyRow,
  Attendance,
  BillingHistoryRow,
  ClassRow,
  CurriculumLesson,
  GameItem,
  GameTemplate,
  GameTemplateConfig,
  LessonSlide,
  PhonicsBankEntry,
  Preset,
  RankRow,
  Settlement,
  Student,
  StudentBalance,
  SummaryRow,
  Transaction,
  WordBankEntry,
  WordList,
  WordListItem,
  WordListKind,
} from './types';

/** Supabase 응답에서 에러를 던지고 데이터만 돌려준다. */
function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

async function resourceName(table: 'game_templates' | 'word_lists', params: { academyId: string; classId: string | null; name?: string; gameType?: string; kind?: string }) {
  if (params.name?.trim()) return params.name.trim();
  const entry = GAME_CATALOG.find(game => game.type === params.gameType);
  const base = table === 'game_templates' ? (entry ? i18n.t(entry.nameKey) : i18n.t('flow.defaultActivity')) : i18n.t(params.kind === 'sentence' ? 'flow.defaultSentences' : 'flow.defaultWords');
  let query = supabase.from(table).select('name').eq('academy_id', params.academyId);
  query = params.classId ? query.eq('class_id',params.classId) : query.is('class_id',null);
  if (params.gameType) query = query.eq('game_type',params.gameType);
  const rows = unwrap(await query) as { name: string }[];
  return activityName('', base, rows.map(row => row.name));
}

/* ---------------- 반 ---------------- */

export async function fetchClasses(academyId: string): Promise<ClassRow[]> {
  return unwrap(
    await supabase
      .from('classes')
      .select('*')
      .eq('academy_id', academyId)
      .order('sort_order')
      .order('created_at'),
  );
}

export async function createClass(academyId: string, name: string, sortOrder: number) {
  return unwrap(
    await supabase
      .from('classes')
      .insert({ academy_id: academyId, name, sort_order: sortOrder })
      .select()
      .single(),
  ) as ClassRow;
}

export async function renameClass(classId: string, name: string) {
  const { error } = await supabase.from('classes').update({ name }).eq('id', classId);
  if (error) throw new Error(error.message);
}

export async function setClassSchedule(classId: string, schedule: ClassRow['schedule']) {
  const { error } = await supabase.from('classes').update({ schedule }).eq('id', classId);
  if (error) throw new Error(error.message);
}

export async function deleteClass(classId: string) {
  const { data, error } = await supabase.from('classes').delete().eq('id', classId).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Class deletion was not permitted or the class no longer exists.');
}

/** 드래그로 반 순서를 바꾼 뒤, 새 순서(앞에서부터 0,1,2…)를 한 번에 저장한다. */
export async function reorderClasses(orderedIds: string[]) {
  const results = await Promise.all(
    orderedIds.map((id, i) => supabase.from('classes').update({ sort_order: i }).eq('id', id)),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
}

/* ---------------- 학생 ---------------- */

// 학습 기록이 있는 학생은 지우면 보관(archived_at)된다(041) — 평소 목록에서는 숨긴다.
// 041 을 실행하기 전이면 그 칸이 없으므로 예전처럼 전부 읽는다.
async function activeStudents(column: 'class_id' | 'academy_id', id: string): Promise<Student[]> {
  const res = await supabase.from('students').select('*').eq(column, id).is('archived_at', null).order('name');
  if (res.error && /archived_at/.test(res.error.message)) return unwrap(await supabase.from('students').select('*').eq(column, id).order('name'));
  return unwrap(res);
}

export async function fetchStudentsOfClass(classId: string): Promise<Student[]> {
  return activeStudents('class_id', classId);
}

export async function fetchStudentsOfAcademy(academyId: string): Promise<Student[]> {
  return activeStudents('academy_id', academyId);
}

export async function createStudent(academyId: string, classId: string, name: string) {
  return unwrap(
    await supabase
      .from('students')
      .insert({ academy_id: academyId, class_id: classId, name })
      .select()
      .single(),
  ) as Student;
}

export async function renameStudent(studentId: string, name: string) {
  const { error } = await supabase.from('students').update({ name }).eq('id', studentId);
  if (error) throw new Error(error.message);
}

export async function deleteStudent(studentId: string) {
  const { error } = await supabase.from('students').delete().eq('id', studentId);
  if (error) throw new Error(error.message);
}

export async function fetchStudentById(studentId: string): Promise<Student | null> {
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .eq('id', studentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Student | null;
}

/* ---------------- 잔액 ---------------- */

export async function fetchBalancesOfClass(classId: string): Promise<StudentBalance[]> {
  return unwrap(
    await supabase.from('student_balances').select('*').eq('class_id', classId).order('name'),
  );
}

export async function fetchMyBalance(studentId: string): Promise<StudentBalance | null> {
  const { data, error } = await supabase
    .from('student_balances')
    .select('*')
    .eq('student_id', studentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as StudentBalance | null;
}

/* ---------------- 거래 원장 ---------------- */

export async function fetchTransactions(studentId: string, limit = 50): Promise<Transaction[]> {
  return unwrap(
    await supabase
      .from('transactions')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })
      .limit(limit),
  );
}

export async function givePoints(params: {
  academyId: string;
  classId: string;
  studentId: string;
  delta: number;
  reason: string;
  teacherId: string;
  teacherName: string;
  isHomework?: boolean;
}): Promise<Transaction> {
  return unwrap(
    await supabase
      .from('transactions')
      .insert({
        academy_id: params.academyId,
        class_id: params.classId,
        student_id: params.studentId,
        delta: params.delta,
        reason: params.reason,
        created_by: params.teacherId,
        created_by_name: params.teacherName,
        is_homework: params.isHomework ?? false,
      })
      .select()
      .single(),
  ) as Transaction;
}

export async function deleteTransaction(txId: string) {
  const { error } = await supabase.from('transactions').delete().eq('id', txId);
  if (error) throw new Error(error.message);
}

/** 숙제 캘린더용: 특정 학생의 특정 기간(from~to, 둘 다 YYYY-MM-DD, inclusive) 숙제 관련 거래만. */
export async function fetchHomeworkTransactions(
  studentId: string,
  from: string,
  to: string,
): Promise<Transaction[]> {
  return unwrap(
    await supabase
      .from('transactions')
      .select('*')
      .eq('student_id', studentId)
      .eq('is_homework', true)
      .gte('created_at', `${from}T00:00:00`)
      .lte('created_at', `${to}T23:59:59`)
      .order('created_at'),
  );
}

/** 숙제 도장: 학생이 온라인 숙제·개별수업 숙제를 끝낸 기록(날짜별). 통장 포인트와 별개로 끝낸 것만으로 도장이 찍힌다. */
export interface HomeworkStamp {
  kind?: 'missing' | 'done';
  /** YYYY-MM-DD (이 기기 날짜 기준) */
  day: string;
  title: string;
}

export async function fetchHomeworkStamps(studentId: string, from: string, to: string): Promise<HomeworkStamp[]> {
  const start = new Date(`${from}T00:00:00`).toISOString();
  const end = new Date(`${to}T23:59:59`).toISOString();
  const out: HomeworkStamp[] = [];
  const dayOf = (iso: string) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const a = await supabase
    .from('homework_attempts')
    .select('finished_at, homework_assignments(title)')
    .eq('student_id', studentId)
    .not('finished_at', 'is', null)
    .gte('finished_at', start)
    .lte('finished_at', end);
  if (!a.error) {
    for (const r of (a.data ?? []) as unknown as { finished_at: string; homework_assignments: { title: string } | { title: string }[] | null }[]) {
      const asg = Array.isArray(r.homework_assignments) ? r.homework_assignments[0] : r.homework_assignments;
      out.push({ day: dayOf(r.finished_at), title: asg?.title ?? '' });
    }
  }
  // 개별수업 숙제(053 이후 kind 칸) — 칸이 없으면 조용히 건너뛴다
  const b = await supabase
    .from('solo_assignments')
    .select('finished_at, solo_lessons(name)')
    .eq('student_id', studentId)
    .eq('kind', 'homework')
    .not('finished_at', 'is', null)
    .gte('finished_at', start)
    .lte('finished_at', end);
  if (!b.error) {
    for (const r of (b.data ?? []) as unknown as { finished_at: string; solo_lessons: { name: string } | { name: string }[] | null }[]) {
      const l = Array.isArray(r.solo_lessons) ? r.solo_lessons[0] : r.solo_lessons;
      out.push({ day: dayOf(r.finished_at), title: l?.name ?? '' });
    }
  }
  const missing = await supabase.rpc('hw_teacher_missing_calendar', { p_student: studentId, p_from: from, p_to: to });
  if (missing.error) throw missing.error;
  return [...out, ...(missing.data ?? [])];
}

/** 특정 반의 "오늘" 거래 전부. 카드별 오늘 적립액과 오늘 내역을 한 번에 채운다. */
export async function fetchTransactionsSince(
  classId: string,
  since: Date,
): Promise<Transaction[]> {
  return unwrap(
    await supabase
      .from('transactions')
      .select('*')
      .eq('class_id', classId)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false }),
  );
}

/** 학원 전체의 특정 시각 이후 거래. 선생님 대시보드 오늘 요약용. */
export async function fetchAcademyTransactionsSince(
  academyId: string,
  since: Date,
): Promise<Transaction[]> {
  return unwrap(
    await supabase
      .from('transactions')
      .select('*')
      .eq('academy_id', academyId)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false }),
  );
}

/* ---------------- 일일 마감 ---------------- */

export async function fetchSettlement(
  classId: string,
  settledOn: string,
): Promise<Settlement | null> {
  const { data, error } = await supabase
    .from('settlements')
    .select('*')
    .eq('class_id', classId)
    .eq('settled_on', settledOn)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Settlement | null;
}

export async function createSettlement(params: {
  academyId: string;
  classId: string;
  settledOn: string;
  teacherId: string;
  teacherName: string;
  totalDelta: number;
  studentCount: number;
}): Promise<Settlement> {
  return unwrap(
    await supabase
      .from('settlements')
      .insert({
        academy_id: params.academyId,
        class_id: params.classId,
        settled_on: params.settledOn,
        settled_by: params.teacherId,
        settled_by_name: params.teacherName,
        total_delta: params.totalDelta,
        student_count: params.studentCount,
      })
      .select()
      .single(),
  ) as Settlement;
}

export async function deleteSettlement(id: string) {
  const { error } = await supabase.from('settlements').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/* ---------------- 프리셋 ---------------- */

export async function fetchPresets(academyId: string): Promise<Preset[]> {
  return unwrap(
    await supabase
      .from('presets')
      .select('*')
      .eq('academy_id', academyId)
      .order('sort_order')
      .order('created_at'),
  );
}

export async function createPreset(
  academyId: string,
  label: string,
  delta: number,
  sortOrder: number,
  isHomework = false,
) {
  return unwrap(
    await supabase
      .from('presets')
      .insert({ academy_id: academyId, label, delta, sort_order: sortOrder, is_homework: isHomework })
      .select()
      .single(),
  ) as Preset;
}

export async function updatePresetHomeworkFlag(presetId: string, isHomework: boolean) {
  const { error } = await supabase
    .from('presets')
    .update({ is_homework: isHomework })
    .eq('id', presetId);
  if (error) throw new Error(error.message);
}

export async function deletePreset(presetId: string) {
  const { error } = await supabase.from('presets').delete().eq('id', presetId);
  if (error) throw new Error(error.message);
}

/* ---------------- 내 프로필 ---------------- */

export async function updateMyDisplayName(displayName: string) {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) throw new Error('로그인이 필요합니다.');
  const { error } = await supabase
    .from('profiles')
    .update({ display_name: displayName })
    .eq('id', userId);
  if (error) throw new Error(error.message);
}

/* ---------------- 학원 설정 ---------------- */

export async function updateAcademy(
  academyId: string,
  patch: Partial<Pick<Academy, 'name' | 'point_unit' | 'logo_url'>>,
) {
  const { error } = await supabase.from('academies').update(patch).eq('id', academyId);
  if (error) throw new Error(error.message);
}

/** 학원 로고를 올리고 academies.logo_url 을 갱신한 뒤 새 URL을 돌려준다. */
export async function uploadAcademyLogo(academyId: string, image: Blob): Promise<string> {
  const path = `${academyId}/logo.png`;
  const options = { contentType: 'image/png', cacheControl: '3600' } as const;

  // upsert 는 SELECT+INSERT 를 한 번에 써서, SELECT 정책이 없으면 RLS 에 걸린다.
  // 먼저 올리고, 이미 있으면 교체한다.
  const uploaded = await supabase.storage.from('logos').upload(path, image, options);
  if (uploaded.error) {
    const replaced = await supabase.storage.from('logos').update(path, image, options);
    if (replaced.error) throw new Error(replaced.error.message);
  }

  const { data } = supabase.storage.from('logos').getPublicUrl(path);
  // 같은 경로를 덮어쓰므로, 캐시 무효화를 위해 버전 쿼리를 붙여서 저장한다.
  const url = `${data.publicUrl}?v=${Date.now()}`;

  await updateAcademy(academyId, { logo_url: url });
  return url;
}

export async function removeAcademyLogo(academyId: string): Promise<void> {
  await supabase.storage.from('logos').remove([`${academyId}/logo.png`]);
  await updateAcademy(academyId, { logo_url: null });
}

/* ---------------- 순위 ---------------- */

export async function fetchClassRanking(classId: string): Promise<RankRow[]> {
  const { data, error } = await supabase.rpc('class_ranking', { p_class_id: classId });
  if (error) throw new Error(error.message);
  return (data ?? []) as RankRow[];
}

export async function fetchAcademyRanking(): Promise<RankRow[]> {
  const { data, error } = await supabase.rpc('academy_ranking');
  if (error) throw new Error(error.message);
  return (data ?? []) as RankRow[];
}

/**
 * 결과 보기용 집계.
 * classId 가 null 이면 학원 전체, since 가 null 이면 전체 기간.
 */
export async function fetchRankingSummary(
  classId: string | null,
  since: Date | null,
): Promise<SummaryRow[]> {
  const { data, error } = await supabase.rpc('ranking_summary', {
    p_class_id: classId,
    p_since: since ? since.toISOString() : null,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as SummaryRow[];
}

/* ---------------- 온보딩 ---------------- */

export async function createAcademy(name: string, pointUnit: string, displayName: string) {
  const { data, error } = await supabase.rpc('create_academy', {
    p_name: name,
    p_point_unit: pointUnit,
    p_display_name: displayName,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function claimStudent(claimCode: string) {
  const { data, error } = await supabase.rpc('claim_student', { p_claim_code: claimCode });
  if (error) throw new Error(error.message);
  return data as string;
}

/* ---------------- 미니게임 ---------------- */

/**
 * 특정 반에서 보이는 게임 템플릿 전부.
 * class_id 가 이 반이거나(반 전용), null 이면(학원 공용) 함께 돌려준다.
 */
export async function fetchGameTemplates(
  academyId: string,
  classId: string,
  gameType: string,
): Promise<GameTemplate[]> {
  return fixLegacyImageUrls(unwrap(
    await supabase
      .from('game_templates')
      .select('*')
      .eq('academy_id', academyId)
      .eq('game_type', gameType)
      .or(classId ? `class_id.eq.${classId},class_id.is.null` : 'class_id.is.null')
      .order('created_at'),
  ));
}

export async function createGameTemplate(params: {
  automaticStarter?: boolean;
  academyId: string;
  classId: string | null;
  gameType: string;
  name?: string;
  items: GameItem[];
  teacherId: string;
  config?: GameTemplateConfig;
}): Promise<GameTemplate> {
  const name = await resourceName('game_templates', params);
  return unwrap(
    await supabase
      .from('game_templates')
      .insert({
        ...(params.automaticStarter ? {automatic_starter:true} : {}),
        academy_id: params.academyId,
        class_id: params.classId,
        game_type: params.gameType,
        name,
        items: params.items,
        config: params.config ?? {},
        created_by: params.teacherId,
      })
      .select()
      .single(),
  ) as GameTemplate;
}

async function updateTemporaryActivity(id: string, patch: Parameters<typeof patchActivityDraft>[1]) {
  if (!isActivityDraft(id)) return false;
  const { data } = await supabase.auth.getSession();
  if (!data.session || !id.startsWith(`activity-draft:${data.session.user.id}:`)) throw new Error('activity_owner_changed');
  patchActivityDraft(id, patch);
  return true;
}

export async function updateGameTemplateItems(id: string, items: GameItem[]) {
  await updateGameTemplate(id, { items });
}

export async function updateGameTemplate(id: string, patch: { items?: GameItem[]; config?: GameTemplateConfig }) {
  const snapshot = structuredClone(patch);
  await queueGameTemplateWrite(id, async () => {
    if (await updateTemporaryActivity(id, snapshot)) return;
    const { error } = await supabase.from('game_templates')
      .update({ ...snapshot, updated_at: new Date().toISOString() }).eq('id', id).select('id').single();
    if (error) throw new Error(error.message);
  });
}

export async function renameGameTemplate(id: string, name: string) {
  if (await updateTemporaryActivity(id, { name })) return;
  const { error } = await supabase
    .from('game_templates')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteGameTemplate(id: string) {
  const { error } = await supabase.from('game_templates').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchGameTemplateById(id: string): Promise<GameTemplate> {
  return fixLegacyImageUrls(unwrap(await supabase.from('game_templates').select('*').eq('id', id).single())) as GameTemplate;
}

/**
 * 이 반의 "라이브러리" — 이 반(또는 학원 공용)에 실제 템플릿이 있는 게임 종류 목록.
 * 별도 설정 없이 "템플릿이 있으면 라이브러리에 있는 것"으로 자동 도출한다.
 */
export async function fetchClassLibraryTypes(academyId: string, classId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('game_templates')
    .select('game_type')
    .eq('academy_id', academyId)
    .or(classId ? `class_id.eq.${classId},class_id.is.null` : 'class_id.is.null');
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { game_type: string }[];
  return Array.from(new Set(rows.map((r) => r.game_type)));
}

export interface ImportCandidate {
  templateId: string;
  templateName: string;
  classId: string;
  className: string;
  itemCount: number;
}

/** 다른 반(현재 반 제외)에 있는, 같은 게임 종류의 반 전용 템플릿 목록 — "다른 반에서 가져오기" 후보. */
export async function fetchImportCandidates(
  academyId: string,
  gameType: string,
  excludeClassId: string,
): Promise<ImportCandidate[]> {
  const [templatesRes, classesRes] = await Promise.all([
    supabase
      .from('game_templates')
      .select('id, name, items, class_id')
      .eq('academy_id', academyId)
      .eq('game_type', gameType)
      .not('class_id', 'is', null)
      .neq('class_id', excludeClassId)
      .order('created_at'),
    supabase.from('classes').select('id, name').eq('academy_id', academyId),
  ]);
  if (templatesRes.error) throw new Error(templatesRes.error.message);
  if (classesRes.error) throw new Error(classesRes.error.message);
  const classNameById = new Map(
    ((classesRes.data ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name]),
  );
  return (
    (templatesRes.data ?? []) as { id: string; name: string; items: GameItem[] | null; class_id: string }[]
  ).map((row) => ({
    templateId: row.id,
    templateName: row.name,
    classId: row.class_id,
    className: classNameById.get(row.class_id) ?? '',
    itemCount: Array.isArray(row.items) ? row.items.length : 0,
  }));
}

/* ---------------- 게임 배경음악 업로드 (학원별 보관함) ---------------- */

export interface GameAudioFile {
  path: string;
  name: string;
  url: string;
}

export async function listGameAudio(academyId: string): Promise<GameAudioFile[]> {
  const { data, error } = await supabase.storage.from('game-audio').list(academyId, {
    sortBy: { column: 'created_at', order: 'desc' },
  });
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter((f) => f.name !== '.emptyFolderPlaceholder')
    .map((f) => {
      const path = `${academyId}/${f.name}`;
      const { data: pub } = supabase.storage.from('game-audio').getPublicUrl(path);
      return { path, name: f.name, url: pub.publicUrl };
    });
}

export async function uploadGameAudio(academyId: string, file: File): Promise<GameAudioFile> {
  const ext = file.name.split('.').pop() ?? 'mp3';
  const path = `${academyId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('game-audio').upload(path, file);
  if (error) throw new Error(error.message);
  const { data: pub } = supabase.storage.from('game-audio').getPublicUrl(path);
  return { path, name: file.name, url: pub.publicUrl };
}

export async function deleteGameAudio(path: string) {
  const { error } = await supabase.storage.from('game-audio').remove([path]);
  if (error) throw new Error(error.message);
}

/* ---------------- 게임 이미지 업로드 (다이어그램 배경·이미지 퀴즈 사진) ---------------- */

export interface GameImageFile {
  path: string;
  name: string;
  url: string;
}

export async function uploadGameImage(academyId: string, file: File): Promise<GameImageFile> {
  const ext = file.name.split('.').pop() ?? 'jpg';
  const path = `${academyId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('game-images').upload(path, file);
  if (error) throw new Error(error.message);
  const { data: pub } = supabase.storage.from('game-images').getPublicUrl(path);
  return { path, name: file.name, url: pub.publicUrl };
}

export async function deleteGameImage(path: string) {
  const { error } = await supabase.storage.from('game-images').remove([path]);
  if (error) throw new Error(error.message);
}

/* ---------------- 커리큘럼 슬라이드 이미지 업로드(캔바/PPT를 이미지로 내보낸 것) ----------------
 * game-images 와 똑같은 패턴이지만 별도 버킷(lesson-slide-images) — 슬라이드 이미지는 나중에
 * 레슨 삭제 시 정리 대상이 될 수 있어 용례를 분리해둔다(supabase/026_lesson_slide_images.sql). */

export interface LessonSlideImageFile {
  path: string;
  name: string;
  url: string;
}

export async function uploadLessonSlideImage(academyId: string, file: File): Promise<LessonSlideImageFile> {
  const ext = file.name.split('.').pop() ?? 'jpg';
  const path = `${academyId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('lesson-slide-images').upload(path, file);
  if (error) throw new Error(error.message);
  const { data: pub } = supabase.storage.from('lesson-slide-images').getPublicUrl(path);
  return { path, name: file.name, url: pub.publicUrl };
}

export async function deleteLessonSlideImage(path: string) {
  const { error } = await supabase.storage.from('lesson-slide-images').remove([path]);
  if (error) throw new Error(error.message);
}

/* ---------------- 출석부 ---------------- */

/** 특정 반의 특정 기간(from~to, 둘 다 YYYY-MM-DD, inclusive) 출석 기록 전체. */
export async function fetchAttendance(
  classId: string,
  from: string,
  to: string,
): Promise<Attendance[]> {
  return unwrap(
    await supabase
      .from('attendance')
      .select('*')
      .eq('class_id', classId)
      .gte('attended_on', from)
      .lte('attended_on', to),
  );
}

/** 학원 전체의 하루 출석. 선생님 대시보드 등원 수 요약용. */
export async function fetchAcademyAttendanceOn(
  academyId: string,
  day: string,
): Promise<Attendance[]> {
  return unwrap(
    await supabase
      .from('attendance')
      .select('*')
      .eq('academy_id', academyId)
      .eq('attended_on', day),
  );
}

export async function checkIn(params: {
  academyId: string;
  classId: string;
  studentId: string;
  attendedOn: string;
  teacherId: string;
}): Promise<Attendance> {
  return unwrap(
    await supabase
      .from('attendance')
      .upsert(
        {
          academy_id: params.academyId,
          class_id: params.classId,
          student_id: params.studentId,
          attended_on: params.attendedOn,
          checked_in_at: new Date().toISOString(),
          check_in_kind: 'time',
          checked_in_by: params.teacherId,
        },
        { onConflict: 'student_id,attended_on' },
      )
      .select()
      .single(),
  ) as Attendance;
}

export async function checkOut(params: {
  academyId: string;
  classId: string;
  studentId: string;
  attendedOn: string;
  teacherId: string;
}): Promise<Attendance> {
  return unwrap(
    await supabase
      .from('attendance')
      .upsert(
        {
          academy_id: params.academyId,
          class_id: params.classId,
          student_id: params.studentId,
          attended_on: params.attendedOn,
          checked_out_at: new Date().toISOString(),
          checked_out_by: params.teacherId,
        },
        { onConflict: 'student_id,attended_on' },
      )
      .select()
      .single(),
  ) as Attendance;
}

/** 등원/하원 기록을 지운다 (해당 필드만 null 처리). */
export async function clearCheckIn(id: string) {
  const { error } = await supabase
    .from('attendance')
    .update({ checked_in_at: null, checked_in_by: null })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function clearCheckOut(id: string) {
  const { error } = await supabase
    .from('attendance')
    .update({ checked_out_at: null, checked_out_by: null })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

/** 출석부 그리드에서 빈 칸을 눌러 "출석"으로 표시할 때 사용 (시간은 정오로 고정). */
export async function markPresent(params: {
  academyId: string;
  classId: string;
  studentId: string;
  attendedOn: string;
  teacherId: string;
}): Promise<Attendance> {
  return unwrap(
    await supabase
      .from('attendance')
      .upsert(
        {
          academy_id: params.academyId,
          class_id: params.classId,
          student_id: params.studentId,
          attended_on: params.attendedOn,
          checked_in_at: `${params.attendedOn}T12:00:00`,
          check_in_kind: 'day',
          checked_in_by: params.teacherId,
        },
        { onConflict: 'student_id,attended_on' },
      )
      .select()
      .single(),
  ) as Attendance;
}

export async function deleteAttendance(id: string) {
  const { error } = await supabase.from('attendance').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/** 로그인한 학생 본인의 students 행 */
export async function fetchMyStudentRow(userId: string): Promise<Student | null> {
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Student | null;
}

/* ---------------- 플랫폼 관리자 ---------------- */

export async function claimAdmin(): Promise<void> {
  const { error } = await supabase.rpc('claim_admin');
  if (error) throw new Error(error.message);
}

export async function fetchAdminAcademies(): Promise<AdminAcademyRow[]> {
  const { data, error } = await supabase.rpc('admin_list_academies');
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminAcademyRow[];
}

export async function deleteAcademyAsAdmin(academyId: string) {
  const { error } = await supabase.rpc('admin_delete_academy', { p_academy_id: academyId });
  if (error) throw new Error(error.message);
}

/** 관리자가 카드 등록 없이 특정 학원을 유료/무료로 강제 전환한다(comp 계정, 이벤트 등).
 * until을 주면(YYYY-MM-DD) 그 날짜가 지난 뒤 자동으로 무료로 돌아간다(charge-subscriptions가 매일 확인). */
export async function adminSetAcademyPlan(academyId: string, plan: 'free' | 'paid', until?: string | null): Promise<void> {
  const { error } = await supabase.rpc('admin_set_academy_plan', {
    p_academy_id: academyId,
    p_plan: plan,
    p_until: plan === 'paid' ? (until ?? null) : null,
  });
  if (error) throw new Error(error.message);
}

/** 학원별 기능 열기·닫기(074) — 관리자만. 읽기·쓰기 모두 서버 함수라 조치 기록(admin_actions)이 남는다 */
export interface AcademyFeatures {
  group: boolean;
  solo: boolean;
  homework: boolean;
}
export async function adminAcademyFeatures(academyId: string): Promise<AcademyFeatures> {
  const { data, error } = await supabase.rpc('admin_academy_features', { p_academy: academyId });
  if (error) throw new Error(error.message);
  return data as AcademyFeatures;
}
export async function adminSetAcademyFeatures(academyId: string, f: AcademyFeatures): Promise<void> {
  const { error } = await supabase.rpc('admin_set_academy_features', { p_academy: academyId, p_group: f.group, p_solo: f.solo, p_homework: f.homework });
  if (error) throw new Error(error.message);
}

/** 관리자 학원 목록용 — 모든 학원의 기능 열기·닫기(075) */
export async function adminAcademiesFeatures(): Promise<Map<string, AcademyFeatures>> {
  const { data, error } = await supabase.rpc('admin_academies_features');
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { academy_id: string; grp: boolean; solo: boolean; homework: boolean }[];
  return new Map(rows.map((r) => [r.academy_id, { group: r.grp, solo: r.solo, homework: r.homework }]));
}
/** 지금 보이는 학원들(최대 100곳)의 기능 열기·닫기(083) */
export async function adminAcademiesFeaturesFor(ids: string[]): Promise<Map<string, AcademyFeatures>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase.rpc('admin_academies_features_for', { p_ids: ids });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { academy_id: string; grp: boolean; solo: boolean; homework: boolean }[];
  return new Map(rows.map((r) => [r.academy_id, { group: r.grp, solo: r.solo, homework: r.homework }]));
}
/** p_except(내 학원)를 뺀 모든 학원의 개별수업·숙제를 한꺼번에 열거나 닫는다 — 바꾼 학원 수를 돌려준다 */
export async function adminSetFeaturesBulk(solo: boolean, homework: boolean, exceptAcademyId: string | null): Promise<number> {
  const { data, error } = await supabase.rpc('admin_set_features_bulk', { p_solo: solo, p_homework: homework, p_except: exceptAcademyId });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

/** 로그인한 본인의 비밀번호를 바꾼다. 현재 비밀번호는 필요 없다 —
 * 이미 유효한 세션으로 로그인돼 있어야 호출 가능한 API. */
export async function changeMyPassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
}

/* ---------------- 단어장 ---------------- */

/** 교육부 지정 초등 필수 영단어 800(학원 구분 없는 공용 사전) 전체를 한 번에 불러온다.
 * 812행(뜻이 2개 이상인 단어는 행이 나뉨) 정도라 페이지네이션 없이 전부 가져와 화면에서 검색/필터한다. */
/** Supabase(PostgREST)는 한 번에 1,000행까지만 돌려줘서, 사전이 1,000단어를 넘으면 그냥 잘려
 * 나온다 — 1,000행씩 끝까지 이어 받는다. 정렬에 id를 마지막 기준으로 넣는 건 sort_order가
 * 같은 행끼리 페이지 경계에서 중복/누락되지 않게 순서를 확정하기 위해서다. */
export async function fetchWordBank(): Promise<WordBankEntry[]> {
  const PAGE = 1000;
  const all: WordBankEntry[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = unwrap(
      await supabase
        .from('word_bank')
        .select('*')
        .order('sort_order')
        .order('sense_number')
        .order('id')
        .range(from, from + PAGE - 1),
    ) as WordBankEntry[];
    all.push(...rows);
    if (rows.length < PAGE) break;
  }
  return all;
}

/* ---------------- 파닉스 ---------------- */

/** Shared confirmed curriculum; extension and historical entries require an explicit opt-in. */
export async function fetchPhonicsBankResult(options: { includeLegacy?: boolean; includeExtensions?: boolean } = {}): Promise<{entries:PhonicsBankEntry[];mediaAvailable:boolean}> {
  const { curriculumEntries } = await import('../data/phonicsCurriculum');
  const { withPhonicsMediaUpdates } = await import('../data/phonicsMedia');
  const base = curriculumEntries(options.includeExtensions === true);
  const result = await supabase.from('phonics_bank').select('*').order('sort_order');
  if (result.error) return {entries:base,mediaAvailable:false};
  const raw = (result.data ?? []) as PhonicsBankEntry[];
  const current = withPhonicsMediaUpdates(base, raw);
  return {entries:options.includeLegacy ? [...current, ...raw.map(row => ({ ...row, tier: 'legacy' as const }))] : current,mediaAvailable:true};
}
/** Existing readers retain the same array contract, including the offline curriculum fallback. */
export async function fetchPhonicsBank(options: { includeLegacy?: boolean; includeExtensions?: boolean } = {}): Promise<PhonicsBankEntry[]> {
  return (await fetchPhonicsBankResult(options)).entries;
}

/** 2026-09 사전·파닉스 그림을 PNG → WebP 로 바꿨는데(supabase/017), 단어장·게임 내용·수업은 단어를
 * 담을 때 그림 주소를 복사해 두기 때문에 그 전에 만든 것들은 아직 ".png" 주소(이제 없는 파일)를
 * 들고 있다 — 불러올 때 여기서 한 번에 ".webp" 로 고친다. 모든 문자열을 훑어서 우리 그림 폴더
 * 주소만 바꾸므로 단어장 항목·게임 항목·수업 슬라이드(직접 만들기 그림 등) 어디에 있어도 고쳐진다. */
const LEGACY_IMAGE = /^\/(word-bank-images|phonics-images)\/(.+)\.png$/;
export function fixLegacyImageUrls<T>(value: T): T {
  if (typeof value === 'string') {
    return (LEGACY_IMAGE.test(value) ? value.replace(/\.png$/, '.webp') : value) as T;
  }
  if (Array.isArray(value)) return value.map((v) => fixLegacyImageUrls(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = fixLegacyImageUrls(v);
    return out as T;
  }
  return value;
}

/* ---------------- 선생님이 만드는 단어장(word_lists) ---------------- */

/** 이 반(또는 학원 공용) 단어장 목록. game_templates 의 반/학원 스코프 조회와 같은 패턴. */
/** 단어장/문장 목록 거르기 — kind 칸이 없던 때(066 전) 행은 모두 단어장. 'all' 은 둘 다. */
export const wordListKindOf = (l: { kind?: WordListKind | null }): WordListKind => (l.kind === 'sentence' ? 'sentence' : 'word');
const onlyKind = (rows: WordList[], kind: WordListKind | 'all'): WordList[] => (kind === 'all' ? rows : rows.filter((l) => wordListKindOf(l) === kind));

/** 반(+학원 공용)의 목록, 만든 것이 최신순. 기본은 단어장만 — 문장 목록은 kind 로 따로 부른다. */
export async function fetchWordLists(academyId: string, classId: string, kind: WordListKind | 'all' = 'word', scope: 'includeShared' | 'classOnly' = 'includeShared'): Promise<WordList[]> {
  if (scope === 'classOnly') return fetchPagedWordLists(academyId, kind, classId);
  const rows = fixLegacyImageUrls(unwrap(
    await supabase
      .from('word_lists')
      .select('*')
      .eq('academy_id', academyId)
      .or(classId ? `class_id.eq.${classId},class_id.is.null` : 'class_id.is.null')
      .order('created_at', { ascending: false }),
  )) as WordList[];
  return onlyKind(rows, kind);
}

/** 반 구분 없이 이 학원의 단어장을 전부 불러온다 ("내 단어장"의 "전체" 탭). */
export async function recordFreeGamePlay(game: string, visit: string) {
  const { error } = await supabase.rpc('record_free_choice_play', { p_game: game, p_visit: visit });
  if (error) throw error;
  window.dispatchEvent(new Event('classbank-free-game-play'));
}

export async function nextFreeUpgradePrompt(teacherId: string) {
  const row = unwrap<{ completed: number; acknowledged: number } | null>(await supabase.from('free_game_usage').select('completed,acknowledged').eq('teacher_id', teacherId).maybeSingle());
  return row && row.completed > row.acknowledged ? row.acknowledged + 1 : null;
}

export async function dismissFreeUpgradePrompt(cycle: number, hideToday: boolean) {
  const action = hideToday ? 'hide_free_upgrade_prompt_today' : 'dismiss_free_upgrade_prompt';
  const { error } = await supabase.rpc(action, { p_cycle: cycle });
  if (error) throw error;
}

export async function saveFreeGameChoices(expected: string[], choices: string[]) {
  const { error } = await supabase.rpc('save_free_game_choices', { p_expected: expected, p_choices: choices });
  if (error) throw error;
}

export async function fetchAllWordLists(academyId: string, kind: WordListKind | 'all' = 'word'): Promise<WordList[]> {
  return fetchPagedWordLists(academyId, kind);
}

async function fetchPagedWordLists(academyId: string, kind: WordListKind | 'all', classId?: string): Promise<WordList[]> {
  const rows: WordList[] = [];
  for (let offset = 0; ; offset += 500) {
    let query = supabase.from('word_lists').select('*').eq('academy_id', academyId);
    if (classId !== undefined) query = query.eq('class_id', classId);
    const page = unwrap(await query
      .order('created_at', { ascending: false }).order('id').range(offset, offset + 499)) as WordList[];
    rows.push(...page);
    if (page.length < 500) return onlyKind(fixLegacyImageUrls(rows), kind);
  }
}

export async function createWordList(params: {
  academyId: string;
  classId: string | null;
  name?: string;
  items: WordListItem[];
  teacherId: string;
  /** 문장 목록이면 'sentence'(066 이후). 단어장은 칸을 안 보내 066 전에도 만들어진다. */
  kind?: WordListKind;
  /** 그룹 이름(067 이후) — 없으면 칸을 안 보낸다 */
  groupName?: string | null;
}): Promise<WordList> {
  const name = await resourceName('word_lists', params);
  return unwrap(
    await supabase
      .from('word_lists')
      .insert({
        academy_id: params.academyId,
        class_id: params.classId,
        name,
        items: params.items,
        created_by: params.teacherId,
        ...(params.kind === 'sentence' ? { kind: 'sentence' } : {}),
        ...(params.groupName ? { group_name: params.groupName } : {}),
      })
      .select()
      .single(),
  ) as WordList;
}

export async function fetchWordListById(id: string): Promise<WordList> {
  return fixLegacyImageUrls(unwrap(await supabase.from('word_lists').select('*').eq('id', id).single()));
}

export async function updateWordListItems(id: string, items: WordListItem[]) {
  const { error } = await supabase
    .from('word_lists')
    .update({ items, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function removeWordListItems(id: string, selectedIds: Set<string>): Promise<WordListItem[]> {
  const current = unwrap(await supabase.from('word_lists').select('items, updated_at').eq('id', id)
    .single<Pick<WordList, 'items' | 'updated_at'>>());
  if (!current) throw new Error('study_list_missing');
  const items = current.items.filter(item => !selectedIds.has(item.id));
  if (items.length === current.items.length) return fixLegacyImageUrls(items);
  // Retry against the latest list if another teacher saves between the read and write.
  const saved = unwrap(await supabase.from('word_lists').update({ items, updated_at: new Date().toISOString() })
    .eq('id', id).eq('updated_at', current.updated_at).select('items').single<Pick<WordList, 'items'>>());
  if (!saved) throw new Error('study_list_changed');
  return fixLegacyImageUrls(saved.items);
}

export async function renameWordList(id: string, name: string) {
  const { error } = await supabase
    .from('word_lists')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

/** 단어장을 그룹에 넣거나(이름) 빼기(null) — 067 */
export async function setWordListGroup(id: string, group: string | null) {
  const { error } = await supabase.from('word_lists').update({ group_name: group }).eq('id', id);
  if (error) throw new Error(error.message);
}

/** 그룹 이름 바꾸기 */
export async function renameWordListGroup(academyId: string, from: string, to: string) {
  const { error } = await supabase.from('word_lists').update({ group_name: to }).eq('academy_id', academyId).eq('group_name', from);
  if (error) throw new Error(error.message);
}

/** 그룹 풀기(단어장은 그대로, 그룹 없음으로) */
export async function ungroupWordLists(academyId: string, group: string) {
  const { error } = await supabase.from('word_lists').update({ group_name: null }).eq('academy_id', academyId).eq('group_name', group);
  if (error) throw new Error(error.message);
}

export async function deleteWordList(id: string) {
  const { error } = await supabase.from('word_lists').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/* ---------------- 내 커리큘럼(curriculum_lessons) ---------------- */

/** 이 반(또는 학원 공용) 커리큘럼 목록. word_lists 조회와 같은 패턴. */
export async function fetchCurriculumLessons(academyId: string, classId: string): Promise<CurriculumLesson[]> {
  return fixLegacyImageUrls(unwrap(
    await supabase
      .from('curriculum_lessons')
      .select('*')
      .eq('academy_id', academyId)
      .or(classId ? `class_id.eq.${classId},class_id.is.null` : 'class_id.is.null')
      .order('created_at'),
  ));
}

export async function fetchCurriculumLessonById(id: string): Promise<CurriculumLesson> {
  return fixLegacyImageUrls(unwrap(await supabase.from('curriculum_lessons').select('*').eq('id', id).single()));
}

export async function createCurriculumLesson(params: {
  id?: string;
  academyId: string;
  classId: string | null;
  name: string;
  wordListId: string | null;
  videoUrl: string | null;
  level: string | null;
  playlist: LessonSlide[];
  teacherId: string;
}): Promise<CurriculumLesson> {
  const row = {
    academy_id: params.academyId,
    class_id: params.classId,
    name: params.name,
    word_list_id: params.wordListId,
    video_url: params.videoUrl,
    level: params.level,
    playlist: params.playlist,
    created_by: params.teacherId,
  };
  const lessons = supabase.from('curriculum_lessons');
  if (!params.id) return unwrap(await lessons.insert(row).select().single()) as CurriculumLesson;
  const { data, error } = await lessons.upsert({ ...row, id: params.id }, { onConflict: 'id', ignoreDuplicates: true }).select().maybeSingle();
  if (error) throw error;
  return (data ?? unwrap(await lessons.select('*').eq('id', params.id)
    .eq('academy_id', params.academyId).eq('created_by', params.teacherId).single())) as CurriculumLesson;
}

export async function updateCurriculumLesson(
  id: string,
  patch: Partial<Pick<CurriculumLesson, 'name' | 'word_list_id' | 'video_url' | 'level' | 'playlist'>>,
) {
  const { error } = await supabase
    .from('curriculum_lessons')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteCurriculumLesson(id: string) {
  const { error } = await supabase.from('curriculum_lessons').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/* ---------- 자료 기록(되돌리기·지운 자료 되살리기, supabase/034) ---------- */

export interface ContentRevision {
  id: string;
  academy_id: string;
  table_name: 'curriculum_lessons' | 'word_lists' | 'game_templates';
  row_id: string;
  op: 'update' | 'delete' | 'backup';
  class_id: string | null;
  name: string | null;
  data: Record<string, unknown>;
  created_at: string;
}

/** 한 자료(수업 등)의 이전 버전들 — 최근 것부터 */
export async function fetchRevisions(table: ContentRevision['table_name'], rowId: string): Promise<ContentRevision[]> {
  return unwrap(
    await supabase
      .from('content_revisions')
      .select('*')
      .eq('table_name', table)
      .eq('row_id', rowId)
      .order('created_at', { ascending: false }),
  ) as ContentRevision[];
}

/** 이미 되살아 있는 행은 "지운 목록"에서 뺀다 */
async function excludeLiveRows(table: ContentRevision['table_name'], rows: ContentRevision[]): Promise<ContentRevision[]> {
  if (rows.length === 0) return [];
  const live = unwrap(await supabase.from(table).select('id').in('id', rows.map((r) => r.row_id))) as { id: string }[];
  const ids = new Set(live.map((r) => r.id));
  return rows.filter((r) => !ids.has(r.row_id));
}

async function fetchDeletedRows(
  table: 'curriculum_lessons' | 'word_lists',
  academyId: string,
  classId: string | null,
): Promise<ContentRevision[]> {
  let query = supabase
    .from('content_revisions')
    .select('*')
    .eq('academy_id', academyId)
    .eq('table_name', table)
    .eq('op', 'delete')
    .order('created_at', { ascending: false })
    .limit(50);
  if (classId) query = query.or(classId ? `class_id.eq.${classId},class_id.is.null` : 'class_id.is.null');
  const rows = unwrap(await query) as ContentRevision[];
  const seen = new Set<string>();
  return excludeLiveRows(table, rows.filter((r) => (seen.has(r.row_id) ? false : (seen.add(r.row_id), true))));
}

/** 지운 수업(180일 안) — 이 반 것과 반 없는 것. 같은 수업을 여러 번 지웠다 되살렸으면 가장 최근 것만 */
export async function fetchDeletedLessons(academyId: string, classId: string | null): Promise<ContentRevision[]> {
  return fetchDeletedRows('curriculum_lessons', academyId, classId);
}

/** 지운 단어장(180일 안). classId 가 null 이면 학원 전체("전체" 탭) */
export async function fetchDeletedWordLists(academyId: string, classId: string | null): Promise<ContentRevision[]> {
  return fetchDeletedRows('word_lists', academyId, classId);
}

/** 이전 버전으로 되살리기 — 지금 내용은 트리거가 다시 기록해 두므로 되살린 것도 되돌릴 수 있다 */
export async function restoreLessonRevision(rev: ContentRevision) {
  const d = rev.data as Partial<CurriculumLesson>;
  await updateCurriculumLesson(rev.row_id, {
    name: d.name ?? '',
    word_list_id: d.word_list_id ?? null,
    level: d.level ?? null,
    playlist: (d.playlist ?? []) as LessonSlide[],
  });
}

/** 지운 수업 되살리기 — 같은 id 로 다시 넣는다. 그사이 단어장이 지워졌으면 단어장 연결만 뺀다 */
export async function restoreDeletedLesson(rev: ContentRevision): Promise<CurriculumLesson> {
  const d = rev.data as unknown as CurriculumLesson & { created_by?: string | null };
  const row = {
    id: d.id,
    academy_id: d.academy_id,
    class_id: d.class_id ?? null,
    name: d.name,
    word_list_id: d.word_list_id ?? null,
    video_url: d.video_url ?? null,
    level: d.level ?? null,
    playlist: d.playlist ?? [],
    created_by: d.created_by ?? null,
    created_at: d.created_at,
  };
  const first = await supabase.from('curriculum_lessons').insert(row).select().single();
  if (!first.error) return first.data as CurriculumLesson;
  const retry = await supabase.from('curriculum_lessons').insert({ ...row, word_list_id: null, class_id: null }).select().single();
  if (retry.error) throw new Error(retry.error.message);
  return retry.data as CurriculumLesson;
}

/** 단어장 이전 버전으로 되살리기 — 지금 내용은 트리거가 다시 기록한다 */
export async function restoreWordListRevision(rev: ContentRevision) {
  const d = rev.data as Partial<WordList>;
  const { error } = await supabase
    .from('word_lists')
    .update({
      name: d.name ?? '',
      items: (d.items ?? []) as WordListItem[],
      updated_at: new Date().toISOString(),
    })
    .eq('id', rev.row_id);
  if (error) throw new Error(error.message);
}

/** 지운 단어장 되살리기 — 같은 id 로 다시 넣는다. 그사이 반이 없으면 학원 공용으로 */
export async function restoreDeletedWordList(rev: ContentRevision): Promise<WordList> {
  const d = rev.data as unknown as WordList;
  const row = {
    id: d.id,
    academy_id: d.academy_id,
    class_id: d.class_id ?? null,
    name: d.name,
    items: d.items ?? [],
    created_by: d.created_by ?? null,
    created_at: d.created_at,
    updated_at: d.updated_at ?? new Date().toISOString(),
    ...(d.kind === 'sentence' ? { kind: 'sentence' } : {}),
  };
  const first = await supabase.from('word_lists').insert(row).select().single();
  if (!first.error) return first.data as WordList;
  const retry = await supabase.from('word_lists').insert({ ...row, class_id: null, created_by: null }).select().single();
  if (retry.error) throw new Error(retry.error.message);
  return retry.data as WordList;
}

/** 관리자: 한 학원의 수업·단어장·게임 연결과 최근 기록(볼 때마다 조치 기록에 남음) */
export async function adminAcademyContent(academyId: string): Promise<AdminAcademyContent | null> {
  const { data, error } = await supabase.rpc('admin_academy_content', { p_academy_id: academyId });
  if (error) throw new Error(error.message);
  return data as AdminAcademyContent | null;
}

function adminRpcOk<T extends { ok?: boolean; error?: string }>(
  data: T | null,
  error: { message: string } | null,
): T & { ok: true } {
  if (error) throw new Error(error.message);
  if (!data?.ok) throw new Error(data?.error || 'failed');
  return data as T & { ok: true };
}

/** 관리자: 그 학원 수업·단어장·게임의 지금 상태를 되돌릴 수 있는 백업으로 남긴다 */
export async function adminSnapshotAcademy(academyId: string): Promise<{ ok: boolean; lessons?: number }> {
  const { data, error } = await supabase.rpc('admin_snapshot_academy', { p_academy_id: academyId });
  return adminRpcOk(data as { ok?: boolean; error?: string; lessons?: number } | null, error);
}

/** 관리자: 기록 한 건을 그 시점 내용으로 되돌린다. 행이 없으면 다시 넣는다. */
export async function adminRestoreRevision(revisionId: string): Promise<{
  ok: boolean;
  table_name?: string;
  name?: string | null;
  when?: string;
  recreated?: boolean;
}> {
  const { data, error } = await supabase.rpc('admin_restore_revision', { p_revision_id: revisionId });
  return adminRpcOk(
    data as { ok?: boolean; error?: string; table_name?: string; name?: string | null; when?: string; recreated?: boolean } | null,
    error,
  );
}

export interface AdminAcademyContent {
  classes: { id: string; name: string }[];
  lessons: {
    id: string;
    name: string;
    class_id: string | null;
    class_name: string | null;
    slide_count: number;
    slide_kinds: string | null;
    word_list_id: string | null;
    word_list_name: string | null;
    word_list_shared: boolean | null;
    word_list_used_by: number;
    games: { id: string; name: string; game_type: string; shared: boolean; used_by: number }[];
    revisions: number;
    created_at: string;
    updated_at: string;
  }[];
  word_lists: { id: string; name: string; class_id: string | null; class_name: string | null; item_count: number; used_by: number; updated_at: string }[];
  recent_revisions: {
    id: string;
    table_name: ContentRevision['table_name'];
    row_id: string;
    op: ContentRevision['op'];
    name: string | null;
    class_id: string | null;
    class_name?: string | null;
    created_at: string;
    slide_count?: number | null;
    item_count?: number | null;
    row_exists?: boolean;
  }[];
}

/**
 * 유튜브 영상 자막에서 AI로 단어 목록을 자동 추출한다. `supabase/functions/extract-lesson-from-video`
 * Edge Function을 호출하는데, 이 함수는 아직 배포 전이라(Anthropic API 키 등록 + 배포 필요)
 * 지금은 항상 실패한다 — 호출하는 쪽(CurriculumPage)에서 그 실패를 잡아 안내 토스트로 보여준다.
 */
export async function generateWordListFromVideo(videoId: string): Promise<{ word: string; meaning: string }[]> {
  const { data, error } = await supabase.functions.invoke<{ items?: { word: string; meaning: string }[]; error?: string }>(
    'extract-lesson-from-video',
    { body: { videoId } },
  );
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data?.items ?? [];
}

/**
 * 유튜브 영상을 AI(Gemini)가 보고 쉐도잉 대사표("[시작-끝] 배역: 영어 | 해석")를 만든다 — `supabase/functions/shadow-script`.
 * 배포 전(GEMINI_API_KEY 등록 + 배포 필요)에는 실패하고, 슬라이드 편집 화면이 붙여넣기 안내를 띄운다.
 */
export async function generateShadowScript(videoId: string, transcript?: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ script?: string; error?: string }>('shadow-script', { body: { videoId, transcript } });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  if (!data?.script) throw new Error('empty');
  return data.script;
}

export async function fetchBillingHistory(academyId: string): Promise<BillingHistoryRow[]> {
  return unwrap(
    await supabase
      .from('billing_history')
      .select('*')
      .eq('academy_id', academyId)
      .order('billed_at', { ascending: false }),
  );
}

export type SubscriptionTier = 'standard' | 'pro';
export interface SubscriptionQuote {
  tier?: SubscriptionTier;
  teacherCount?: number;
  studentCount: number;
  limit: number | null;
  firstChargeOn: string;
  amountKrw: number;
  chargeNow: boolean;
}

async function requestBilling<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T & { error?: string }>('register-billing-key', { body });
  if (error) {
    const response = error.context;
    const details = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error(details?.error || error.message);
  }
  if (data?.error) throw new Error(data.error);
  if (!data) throw new Error('No billing response');
  return data;
}

export async function confirmStudentLimit(limit: number, due: string, amount: number) {
  const { error } = await supabase.rpc('confirm_student_price_limit', { p_limit: limit, p_due: due, p_max_amount: amount });
  if (error) throw new Error(error.message);
}

export async function fetchScanAccess(academyId: string): Promise<boolean> {
  const { data, error } = await supabase.from('academy_scan_access').select('enabled').eq('academy_id', academyId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.enabled === true;
}

export async function fetchSubscriptionQuote(tier?: SubscriptionTier): Promise<SubscriptionQuote> {
  const result = await requestBilling<SubscriptionQuote>({ action: 'quote', tier });
  if (!Number.isInteger(result.studentCount) || result.limit === undefined) throw new Error('학생별 요금을 확인할 수 없어요.');
  return result;
}

export async function startMonthlySubscription(billingKey: string, quote: SubscriptionQuote): Promise<string | null> {
  const { scheduled } = await requestBilling<{ scheduled: string | null }>({
    action: 'start-subscription', pricingVersion: quote.tier ? 'tier_seats_v1' : 'per_student_v1', tier: quote.tier, teacherCount: quote.teacherCount, studentCount: quote.studentCount, billingKey, firstChargeOn: quote.firstChargeOn, amountKrw: quote.amountKrw,
  });
  return scheduled;
}

export async function changeSubscriptionCard(billingKey: string): Promise<void> {
  await requestBilling({ action: 'change-card', billingKey });
}

export async function cancelBilling(action: 'cancel' | 'resume'): Promise<void> {
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>('cancel-billing', {
    body: { action },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
}

/** Home and optional lesson picker: academy scope remains enforced by RLS. */
export async function fetchAllCurriculumLessons(academyId: string): Promise<CurriculumLesson[]> {
  const rows: CurriculumLesson[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = unwrap(await supabase.from('curriculum_lessons').select('*').eq('academy_id', academyId)
      .order('updated_at', { ascending: false }).order('id').range(offset, offset + 499)) as CurriculumLesson[];
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}
/** Reject a concurrent edit rather than overwriting a teacher's playlist. */
export async function appendActivityToLesson(lesson: CurriculumLesson, slide: LessonSlide) {
  const { effectiveSlides } = await import('./lessonSlides');
  const { data, error } = await supabase.from('curriculum_lessons')
    .update({ playlist: [...effectiveSlides(lesson), slide], updated_at: new Date().toISOString() })
    .eq('id', lesson.id).eq('academy_id', lesson.academy_id).eq('updated_at', lesson.updated_at).select('id');
  if (error || !data?.length) throw new Error(error?.message || 'lesson_changed_retry');
}

/** Existing game_templates, academy-scoped and protected by the existing RLS. */
export async function fetchSavedGames(academyId:string):Promise<GameTemplate[]> {
  const rows:GameTemplate[]=[];
  for(let offset=0;;offset+=500){
    const page=unwrap(await supabase.from('game_templates').select('*').eq('academy_id',academyId).order('updated_at',{ascending:false}).order('id').range(offset,offset+499)) as GameTemplate[];
    rows.push(...page);if(page.length<500)return fixLegacyImageUrls(rows);
  }
}
