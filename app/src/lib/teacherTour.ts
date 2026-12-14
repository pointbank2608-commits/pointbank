import { supabase } from './supabase';

// Newly onboarded teachers get the welcome regardless of plan.
const invitations = new Set<string>();
export const inviteToTour = (userId: string) => invitations.add(userId);
export const takeTourInvitation = (userId: string) => invitations.delete(userId);

export const tourProgressKey = (id: string) => 'classbank.teacherTour.v1.' + id;
const welcomeKey = (id: string) => 'classbank.teacherTour.welcome.' + id;
const seenHere = new Set<string>();
export const TOUR_SEEN_FIELD = 'teacher_tour_welcome_v1';

function alreadyVisited(id: string) {
  if (seenHere.has(id)) return true;
  try {
    if (localStorage.getItem(welcomeKey(id)) === '1') return true;
    // The original tour saved progress only in this browser.
    const progress = JSON.parse(localStorage.getItem(tourProgressKey(id)) || 'null');
    return !!(progress?.last || progress?.done?.length || progress?.lessonId || progress?.assignmentId);
  } catch { return false; }
}

export function rememberTourVisit(id: string) {
  if (seenHere.has(id)) return;
  seenHere.add(id);
  try { localStorage.setItem(welcomeKey(id), '1'); } catch { /* Keep the in-memory guard. */ }
  // Only a preference is synced. Keep individual steps and activity IDs local.
  void supabase.auth.updateUser({ data: { [TOUR_SEEN_FIELD]: true } }).catch(() => {});
}

export async function offerTrialTour(id: string, cancelled: () => boolean) {
  if (seenHere.has(id)) return false;
  // A restored session may predate a dismissal on another device.
  const { data, error } = await supabase.auth.getUser();
  if (cancelled() || error || data.user?.id !== id) return false;
  if (data.user.user_metadata?.[TOUR_SEEN_FIELD]) {
    seenHere.add(id);
    return false;
  }
  if (alreadyVisited(id)) {
    rememberTourVisit(id);
    return false;
  }
  return true;
}

export const TOUR_EVENT = 'classbank:teacher-tour';
export type TourEvent = 'wordSaved' | 'studentAdded' | 'lessonSaved' | 'gameSaved' | 'homeworkSent';

/** A click alone cannot confirm that the server accepted a change. */
export function reportTourSuccess(action: TourEvent, id?: string) {
  window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: { action, id } }));
}
