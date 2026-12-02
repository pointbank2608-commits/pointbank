import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AccessibleDialog from './AccessibleDialog';
import { PowerPointImportError, PPTX_LIMITS, renderLessonPowerPoint, storeLessonPowerPoint } from '../lib/lessonPowerPoint';
import type { ImageSlide } from '../lib/types';

export default function LessonPowerPointImport({ file: initialFile, academyId, onClose, onInsert }: {
  file: File;
  academyId: string;
  onClose: () => void;
  onInsert: (slides: ImageSlide[]) => void;
}) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<{ file: File; url: string }[]>([]);
  const [status, setStatus] = useState<{ phase: 'rendering' | 'uploading'; done: number; total: number } | null>(null);
  const [error, setError] = useState<{ key: string; number?: number } | null>(null);
  const [file, setFile] = useState(initialFile);
  const [attempt, setAttempt] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const rendering = useRef<AbortController | null>(null);
  const upload = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    rendering.current = controller;
    const { signal } = controller;
    setPreview([]);
    setError(null);
    setStatus({ phase: 'rendering', done: 0, total: 0 });
    const urls: string[] = [];
    renderLessonPowerPoint(file, signal, (done, total) => {
      if (!signal.aborted) setStatus({ phase: 'rendering', done, total });
    }).then(pages => {
      if (signal.aborted) return;
      setPreview(pages.map(page => {
        const url = URL.createObjectURL(page);
        urls.push(url);
        return { file: page, url };
      }));
    }).catch(cause => {
      if (!signal.aborted) setError(cause instanceof PowerPointImportError
        ? { key: cause.reason, number: cause.page } : { key: 'renderError' });
    }).finally(() => { if (!signal.aborted) setStatus(null); });
    return () => {
      controller.abort();
      upload.current?.abort();
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [file, attempt]);

  function close() {
    rendering.current?.abort();
    upload.current?.abort();
    onClose();
  }

  async function add() {
    if (upload.current || !preview.length) return;
    const controller = new AbortController();
    upload.current = controller;
    setError(null);
    const progress = (done: number, total: number) => {
      if (!controller.signal.aborted) setStatus({ phase: 'uploading', done, total });
    };
    progress(0, preview.length);
    try {
      await storeLessonPowerPoint(academyId, preview.map(page => page.file), controller.signal, progress, onInsert);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof PowerPointImportError
        ? { key: cause.reason, number: cause.page } : { key: 'uploadError' });
    } finally {
      upload.current = null;
      if (!controller.signal.aborted) setStatus(null);
    }
  }
  return (
    <AccessibleDialog label={t('lessonPpt.title')} onClose={close}>
      <div className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{t('lessonPpt.title')}</h2>
          <button type="button" className="min-h-11 px-3" onClick={close}>{t('common.close')}</button>
        </div>
        <p className="text-sm">{t('lessonPpt.help', PPTX_LIMITS)} {t('lessonPpt.storage')}</p>
        <p className="break-all font-bold">{file.name}</p>
        {status && <p role="status">{t(`lessonPpt.${status.phase}`)} {status.total > 0 && `${status.done}/${status.total}`}</p>}
        {error && <p role="alert" className="text-error">{t(`lessonPpt.${error.key}`, { ...PPTX_LIMITS, number: error.number })}</p>}
        {error && <div className="flex gap-3">
          <button type="button" className="min-h-11 px-3" onClick={() => preview.length ? void add() : setAttempt(n => n + 1)}>{t('lessonPpt.retry')}</button>
          <button type="button" className="min-h-11 px-3" onClick={() => fileInput.current?.click()}>{t('lessonPpt.change')}</button>
          <input hidden ref={fileInput} type="file" accept=".pptx" onChange={event => {
            const chosen = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (chosen) { setFile(chosen); setAttempt(n => n + 1); }
          }} />
        </div>}
        {preview.length > 0 && <>
          <ol className="grid max-h-[40vh] grid-cols-2 gap-3 overflow-auto sm:grid-cols-3">
            {preview.map((page, index) => (
              <li key={page.url} className="rounded-lg border border-outline-variant p-2 text-center">
                <img src={page.url} alt={t('lessonPpt.page', { number: index + 1 })} className="aspect-video w-full object-contain" />
                <span aria-hidden="true" className="text-sm">{index + 1}</span>
              </li>
            ))}
          </ol>
          <button type="button" disabled={!!status} onClick={() => void add()} className="min-h-11 rounded-full bg-primary px-5 font-bold text-white disabled:opacity-50">
            {t('lessonPpt.insert', { count: preview.length })}
          </button>
        </>}
      </div>
    </AccessibleDialog>
  );
}
