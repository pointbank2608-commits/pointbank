// Only successful academy creation or acceptance of an invitation schedules a welcome.
const invitations = new Set<string>();
export const inviteToTour = (userId: string) => invitations.add(userId);
export const takeTourInvitation = (userId: string) => invitations.delete(userId);

export const TOUR_EVENT = 'classbank:teacher-tour';
export type TourEvent = 'wordSaved' | 'studentAdded' | 'lessonSaved' | 'gameSaved' | 'homeworkSent';

/** A click alone cannot confirm that the server accepted a change. */
export function reportTourSuccess(action: TourEvent, id?: string) {
  window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: { action, id } }));
}
