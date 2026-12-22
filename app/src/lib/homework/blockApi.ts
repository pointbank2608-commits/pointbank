import { asPracticeGame } from './materialReviewGames';
import { supabase } from "../supabase";
import type { HomeworkBlock, HomeworkDraft } from "./blocks";
import { extractYoutubeId } from '../youtube';
import type { HwCard } from "./types";

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}
export const listDrafts = (classId: string) =>
  rpc<HomeworkDraft[]>("hw_drafts", { p_class: classId });
export interface PublishedHomework {
  vocabulary?: import('./vocabularySchedule').VocabularyPlan & {words:number};
  issueDays?: import('./issueSchedule').IssueDays;
  dailySchedule?: import('./vocabularySchedule').VocabularyMode;
  version: string;
  classId: string;
  title: string;
  due: string | null;
  closed: string | null;
  started: boolean;
  itemIds: string[];
  students: string[];
  items: HomeworkDraft["items"];
  shortRepeat: HomeworkDraft["shortRepeat"] | null;
}
export const loadPublication = (id: string) => rpc<PublishedHomework>("hw_publication", { p_assignment: id });
export const reissuePublication = (sourceId: string, draft: HomeworkDraft, students: string[], due: string, request: string, missingOnly = false) =>
  rpc<{ id: string; code: string }>(missingOnly ? 'hw_reissue_missing' : 'hw_reissue_publication', {
    p_source: sourceId, p_draft: {...draft,items:draft.items.map(asPracticeGame)}, p_students: students, p_due: due ? new Date(due).toISOString() : null, p_request: request,
  });
export const revisePublication = (id: string, version: string, title: string, due: string | null, items: HomeworkDraft["items"], itemIds: (string | null)[]) =>
  rpc<void>("hw_edit_activities", { p_assignment: id, p_version: version, p_title: title, p_due: due, p_items: items.map((item,index)=>itemIds[index] ? item : asPracticeGame(item)), p_item_ids: itemIds });
export const saveDraft = (classId: string, draft: HomeworkDraft) =>
  rpc<HomeworkDraft>("hw_save_draft", { p_class: classId, p_draft: draft });
export const assignDraft = (
  classId: string,
  draft: HomeworkDraft,
  studentIds: string[] | null,
  due: string,
  request: string,
) =>
  rpc<{ id: string; code: string }>(draft.shortRepeat ? "hw_assign_short" : "hw_assign_draft", {
    p_class: classId,
    p_draft: {...draft,items:draft.items.map(asPracticeGame)},
    p_students: studentIds,
    p_due: due ? new Date(due).toISOString() : null,
    p_request: request,
  });
export const reviewSpeech=(attempt:string,item:string,verdict:import('./speechAssessment').Verdict)=>
  rpc<void>('hw_review_speech',{p_attempt:attempt,p_item:item,p_verdict:verdict});
export const saveSpeechNote=(attempt:string,text:string,share:boolean)=>
  share ? rpc<void>('hw_share_speech_summary',{p_attempt:attempt,p_text:text}) : rpc<void>('hw_save_speech_note',{p_attempt:attempt,p_text:text,p_share:false});
export interface BlockResult {
  speech_note?:string | null;
  method?: string;
  group_key?: string;
  material_name?: string;
  requires_recording?: boolean;
  position?: number;
  auto_review?: boolean|null;
  mistakes?: {review?:{correct?:boolean}|null;prompt:string|null;response:string|null;answer:string|null;joiner:string|null}[] | null;
  started: boolean;
  answered: number;
  attempt_id: string;
  item_id: string;
  student_id?: string;
  spelling_hints?: {
    allowed: import('./spellingHints').HintLevel;
    questions: { index:number; prompt:string; word:string|null; allowed:import('./spellingHints').HintLevel; used:import('./spellingHints').HintLevel; correct:boolean|null }[];
  } | null;
  guided_practice?: boolean | null;
  check_type?: string | null;
  check_misses?: HwCard[] | null;
  name: string;
  title: string;
  meta: {
    response?: string;
    recording?: string;
    speechSkipped?:boolean;
    speech?: import('./speechAssessment').SpeechReview;
    recordingCheck?: 'matched' | 'different' | 'unrecognized' | 'unavailable';
    hints?: number;
    listens?: number;
    review?: string;
    watched?: boolean;
  };
  finished: boolean;
  first_correct: number;
  final_correct: number;
  total: number;
  retries: number;
}
export const blockResults = (assignmentId: string) =>
  rpc<BlockResult[]>("hw_block_results", { p_assignment: assignmentId });

export type RecordingOriginal = { text: string; videoUrl: string; start: number; end: number; materialName?: string; translation?: string; role?: string };

export async function recordingOriginals(assignmentId: string): Promise<Record<string, RecordingOriginal>> {
  const { data, error } = await supabase.rpc('hw_recording_originals', {p_assignment:assignmentId});
  if (error) throw error;
  const originals: Record<string, RecordingOriginal> = {};
  for (const item of data ?? []) {
    const block = item.config?.block as HomeworkBlock | undefined;
    if (block?.type !== 'speak' || block.completion !== 'recording') continue;
    const timedVideo = typeof block.videoUrl === 'string' && extractYoutubeId(block.videoUrl) &&
      Number.isFinite(block.start) && Number.isFinite(block.end) && block.start >= 0 && block.end > block.start;
    originals[item.id] = { text:block.text, videoUrl:timedVideo ? block.videoUrl : '', start:block.start, end:block.end,
      materialName:block.materialName, translation:block.translation, role:block.role };
  }
  return originals;
}
export const reviewBlock = (attempt: string, item: string) =>
  rpc("hw_review_block", { p_attempt: attempt, p_item: item });
export async function uploadRecording(
  token: string,
  itemId: string,
  blob: Blob,
  duration: number,
): Promise<string> {
  const form = new FormData();
  form.set("token", token);
  form.set("item", itemId);
  form.set("duration", String(duration));
  form.set("audio", blob, "recording");
  const { data, error } = await supabase.functions.invoke(
    "homework-recording",
    { body: form },
  );
  if (error || !data?.path) throw error || new Error("upload_failed");
  return data.path;
}
export const recordingUrl = (path: string) => signedRecording({ path });
export const studentRecordingUrl = (token: string, item: string) => signedRecording({ token, item });
async function signedRecording(body: {path: string} | {token: string; item: string}): Promise<string> {
  const { data, error } = await supabase.functions.invoke(
    "homework-recording",
    { body },
  );
  if (error || !data?.url) throw error || new Error("recording_unavailable");
  return data.url;
}
