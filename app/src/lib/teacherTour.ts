export const tourProgressKey = (id: string) => 'classbank.teacherTour.v1.' + id;

export const TOUR_EVENT = 'classbank:teacher-tour';
export type TourEvent = 'wordSaved' | 'studentAdded' | 'lessonSaved' | 'gameSaved' | 'homeworkSent';

/** A click alone cannot confirm that the server accepted a change. */
export function reportTourSuccess(action: TourEvent, id?: string) {
  window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: { action, id } }));
}
