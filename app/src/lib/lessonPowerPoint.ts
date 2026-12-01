import { deleteLessonSlideImage, uploadLessonSlideImage } from './api';
import type { ImageSlide } from './types';

export const PPTX_LIMITS = { mb: 25, pages: 50 };

export class PowerPointImportError extends Error {
  readonly reason: 'format' | 'size' | 'pages' | 'renderPage' | 'uploadPage';

  readonly page?: number;

  constructor(reason: PowerPointImportError['reason'], page?: number) {
    super(reason);
    this.reason = reason;
    this.page = page;
  }
}

export async function renderLessonPowerPoint(file: File, signal: AbortSignal, progress: (done: number, total: number) => void) {
  if (!/\.pptx$/i.test(file.name)) throw new PowerPointImportError('format');
  if (file.size > PPTX_LIMITS.mb * 1024 * 1024) throw new PowerPointImportError('size');
  const [{ parseZip, buildPresentation, materializeSlideNodes, renderSlide, RECOMMENDED_ZIP_LIMITS }, { toCanvas }] = await Promise.all([
    import('@aiden0z/pptx-renderer'), import('html-to-image'),
  ]);
  signal.throwIfAborted();
  const parts = await parseZip(await file.arrayBuffer(), RECOMMENDED_ZIP_LIMITS);
  const deck = buildPresentation(parts, { lazySlides: true });
  const parseXml = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
  const presentation = parseXml(parts.presentation);
  const total = presentation.getElementsByTagNameNS('*', 'sldId').length;
  if (!total || total > PPTX_LIMITS.pages) throw new PowerPointImportError('pages');
  if (deck.slides.length !== total) {
    const missing = Array.from({ length: total }, (_, index) => index).find(index => deck.slides[index]?.index !== index);
    throw new PowerPointImportError('renderPage', (missing ?? 0) + 1);
  }
  const { width, height } = deck;
  if (!(width > 0 && height > 0 && width / height >= 0.1 && width / height <= 10)) throw new PowerPointImportError('format');
  const host = document.createElement('div');
  // Give the slide real layout dimensions while keeping it outside the editor viewport.
  host.style.cssText = 'position:fixed;right:100%;top:0;pointer-events:none;background:white;color:black;';
  host.style.width = width + 'px';
  host.setAttribute('aria-hidden', 'true');
  document.body.append(host);
  const pages: File[] = [];
  try {
    for (const [index, slide] of deck.slides.entries()) {
      signal.throwIfAborted();
      let handle: ReturnType<typeof renderSlide> | undefined;
      try {
        const xml = parseXml(parts.slides.get(slide.slidePath) ?? '');
        if (xml.documentElement.localName !== 'sld') throw new Error('Invalid slide XML');
        // The viewer can display a placeholder for missing media. An imported image must
        // contain the actual embedded picture before the lesson can be saved.
        for (const blip of xml.getElementsByTagNameNS('*', 'blip')) {
          const embed = Array.from(blip.attributes).find(attribute => attribute.localName === 'embed');
          if (!embed) continue;
          const rel = slide.rels.get(embed.value);
          if (!rel || rel.targetMode === 'External') throw new Error('Missing embedded image');
          const path = new URL(rel.target, 'https://pptx.invalid/' + slide.slidePath).pathname.slice(1);
          if (!parts.media.has(path) && !parts.media.has(decodeURIComponent(path))) throw new Error('Missing embedded image');
        }
        materializeSlideNodes(deck, slide);
        let failed = false;
        handle = renderSlide(deck, slide, { externalMedia: 'block', onNodeError: () => { failed = true; } });
        host.replaceChildren(handle.element);
        await handle.ready;
        await Promise.all(Array.from(handle.element.querySelectorAll('img'), image => image.decode()));
        await document.fonts.ready;
        const lostText = !slide.nodes.length && Array.from(xml.getElementsByTagNameNS('*', 't')).some(run => run.textContent?.trim());
        if (failed || lostText) {
          throw new Error('Incomplete slide');
        }
        const canvas = await toCanvas(handle.element, {
          width, height, pixelRatio: 1600 / Math.max(width, height),
          skipFonts: !deck.embeddedFonts?.length,
        });
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
          result => result?.size ? resolve(result) : reject(new Error('Empty image')), 'image/webp', 0.94,
        ));
        const extension = blob.type === 'image/webp' ? 'webp' : 'png';
        pages.push(new File([blob], 'slide-' + (index + 1) + '.' + extension, { type: blob.type }));
        progress(index + 1, total);
      } catch {
        signal.throwIfAborted();
        throw new PowerPointImportError('renderPage', index + 1);
      } finally {
        handle?.dispose();
      }
    }
    signal.throwIfAborted();
    return pages;
  } finally {
    host.remove();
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
