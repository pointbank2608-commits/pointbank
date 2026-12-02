import { deleteLessonSlideImage, uploadLessonSlideImage } from './api';
import type { ImageSlide } from './types';

import { PPTX_LIMITS, PowerPointImportError, type PowerPointFrame } from './lessonPowerPointTypes';
export { PPTX_LIMITS, PowerPointImportError };

// Render in a separate document so the editor's fonts, CSS and controls do not
// participate in slide layout or rasterization. Removing it releases the render job.
export async function renderLessonPowerPoint(file: File, signal: AbortSignal, progress: (done: number, total: number) => void) {
  signal.throwIfAborted();
  if (!/\.pptx$/i.test(file.name)) throw new PowerPointImportError('format');
  if (file.size > PPTX_LIMITS.mb * 1024 * 1024) throw new PowerPointImportError('size');
  const frame = document.createElement('iframe');
  frame.src = import.meta.env.BASE_URL + 'ppt-preview.html';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.inert = true;
  frame.style.cssText = 'position:fixed;top:0;left:0;width:2px;height:2px;border:0;opacity:0;pointer-events:none';
  const job = new AbortController();
  const cancel = () => job.abort(signal.reason);
  let timer: number | undefined;
  let page: number | undefined;
  try {
    return await new Promise<File[]>((resolve, reject) => {
      job.signal.addEventListener('abort', () => reject(job.signal.reason), { once: true });
      signal.addEventListener('abort', cancel, { once: true });
      const resetDeadline = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => reject(new PowerPointImportError(page ? 'renderPage' : 'readTimeout', page)), 45000);
      };
      resetDeadline();
      frame.onerror = () => reject(new Error('Preview could not load'));
      frame.onload = async () => {
        try {
          const render = (frame.contentWindow as PowerPointFrame | null)?.renderLessonPowerPoint;
          if (!render) throw new Error('Preview could not load');
          const pages = await render(file, job.signal, (done, total) => {
            if (!frame.isConnected || job.signal.aborted) return;
            page = Math.min(done + 1, total);
            resetDeadline();
            progress(done, total);
          });
          // The storage client recognizes File/Blob instances from the editor's window.
          resolve(pages.map(page => new File([page], page.name, { type: page.type })));
        } catch (cause) {
          // Errors from the frame have their own realm and constructor.
          if (cause && typeof cause === 'object' && 'reason' in cause) {
            const error = cause as PowerPointImportError;
            reject(new PowerPointImportError(error.reason, error.page));
          } else reject(cause);
        }
      };
      document.body.append(frame);
    });
  } finally {
    job.abort();
    signal.removeEventListener('abort', cancel);
    window.clearTimeout(timer);
    frame.remove();
  }
}

export async function storeLessonPowerPoint(
  academyId: string, pages: File[], signal: AbortSignal,
  progress: (done: number, total: number) => void, insert: (slides: ImageSlide[]) => void,
) {
  const slides: ImageSlide[] = [];
  try {
    for (const page of pages) {
      signal.throwIfAborted();
      const image = await uploadLessonSlideImage(academyId, page).catch(() => {
        throw new PowerPointImportError('uploadPage', slides.length + 1);
      });
      slides.push({ id: crypto.randomUUID(), kind: 'image', imagePath: image.path, imageUrl: image.url });
      progress(slides.length, pages.length);
    }
    signal.throwIfAborted();
    insert(slides);
  } catch (error) {
    await Promise.allSettled(slides.map(slide => deleteLessonSlideImage(slide.imagePath)));
    throw error;
  }
}
