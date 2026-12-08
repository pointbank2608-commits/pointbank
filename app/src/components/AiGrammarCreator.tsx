import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useAcademyAi } from '../lib/useAcademyAi';
import { extractGrammar } from '../lib/textbooks';
import { insertGrammarDraft, type GrammarPreset } from '../lib/myGrammar';
import AccessibleDialog from './AccessibleDialog';
import StudyListSourceForm from './StudyListSourceForm';
import { GrammarCreationProgress, type GrammarProgress } from './GrammarCreationProgress';
import '../styles/textbooks.css';

// Bound the whole operation, including PDF rendering and session acquisition before fetch.
async function waitForResult<T>(controller: AbortController, maxMs: number, run: () => Promise<T>) {
  const { signal } = controller;
  const timeout = window.setTimeout(() => controller.abort(new Error('grammarTimeout')), maxMs);
  let onAbort = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    signal.throwIfAborted();
    return await Promise.race([interrupted, run()]);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', onAbort);
  }
}

export function AiGrammarCreateButton({ onSaved }: { onSaved: () => void }) {
  const { t } = useTranslation();
  const { academy, profile } = useAuth();
  const enabled = useAcademyAi();
  const [openFor, setOpenFor] = useState('');
  if (!enabled || !academy || !profile) return null;
  const scope = academy.id + '/' + profile.id;
  return <>
    <button type="button" aria-haspopup="dialog" className="min-h-10 rounded-lg bg-primary px-4 py-2 font-bold text-white"
      onClick={() => setOpenFor(scope)}>{t('myGrammar.aiCreate')}</button>
    {openFor === scope && <AiGrammarCreator academy={academy.id} owner={profile.id}
      onClose={() => setOpenFor('')} onSaved={() => { setOpenFor(''); onSaved(); }} />}
  </>;
}

function AiGrammarCreator({ academy, owner, onSaved, onClose }: {
  academy: string; owner: string; onSaved: () => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [pending, setPending] = useState<{ id: string; block: GrammarPreset } | null>(null);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<GrammarProgress | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(new Error('grammarStopped')), []);
  async function persist(draft: NonNullable<typeof pending>) {
    setFailed(false);
    const controller = new AbortController();
    active.current = controller;
    setProgress(current => ({ stage: 'save', started: current?.started ?? Date.now(), previousSeconds: null }));
    try {
      await waitForResult(controller, 45_000, () => insertGrammarDraft(academy, owner, draft.id, draft.block, controller.signal));
      onSaved();
    } catch {
      setPending(draft);
      setFailed(true);
    } finally {
      active.current = null;
      setProgress(null);
    }
  }
  return <AccessibleDialog label={t('myGrammar.aiCreate')} onClose={() => { if (!busy) onClose(); }}>
    <div className="grid gap-3 p-5">
      <h2 className="text-xl font-bold">{t('myGrammar.aiCreate')}</h2>
      {pending ? <>
        <strong>{pending.block.content.name}</strong>
        {failed && <p role="alert">{t('myGrammar.saveFailed')}</p>}
        <button disabled={busy} className="textbook-button" onClick={async () => {
          if (lock.current) return;
          lock.current = true; setBusy(true);
          try { await persist(pending); } finally { lock.current = false; setBusy(false); }
        }}>{t('guide.retry')}</button>
      </> : <StudyListSourceForm academy={academy} busy={busy} onBusy={setBusy}
        onGrammar={async (files, first, last, audience, grade, count, countsByGrade) => {
          if (lock.current) return;
          lock.current = true;
          const started = Date.now();
          const pages = files[0].type === 'application/pdf' ? last - first + 1 : files.length;
          const key = 'classddak.grammarGenerationSeconds.v1.' + pages;
          let previousSeconds = 0;
          try { previousSeconds = Number(localStorage.getItem(key)); } catch { /* Storage is optional. */ }
          setProgress({ stage: 'prepare', started, previousSeconds: previousSeconds > 0 && previousSeconds <= 720 ? previousSeconds : null });
          const controller = new AbortController();
          active.current = controller;
          try {
            const content = await waitForResult(controller, 720_000, () =>
              extractGrammar(academy, files, first, last, audience, grade, count, {
                signal: controller.signal,
                onRequest: () => setProgress(current => current && ({ ...current, stage: 'generate' })),
              }));
            const seconds = Math.max(1, Math.round((Date.now() - started) / 1000));
            try { localStorage.setItem(key, String(seconds)); } catch { /* Storage is optional. */ }
            if(content.workshop)content.workshop={...content.workshop,countsByGrade:{...countsByGrade,[grade]:count}};
            const id = crypto.randomUUID();
            await persist({ id, block: { grammarId: 'custom-' + id, content, boardTheme: 'green' } });
          } finally { lock.current = false; active.current = null; setProgress(null); }
        }} />}
      {progress && <GrammarCreationProgress progress={progress} stop={() => active.current?.abort(new Error('grammarStopped'))} />}
      <button type="button" disabled={busy} onClick={onClose} className="justify-self-end rounded-lg border px-4 py-2">{t('common.close')}</button>
    </div>
  </AccessibleDialog>;
}
