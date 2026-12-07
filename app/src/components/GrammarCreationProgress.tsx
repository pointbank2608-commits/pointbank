import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type GrammarProgress = {
  stage: 'prepare' | 'generate' | 'save';
  started: number;
  previousSeconds: number | null;
};

export function GrammarCreationProgress({ progress, stop }: { progress: GrammarProgress; stop: () => void }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(Date.now);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const connectivity = () => setOnline(navigator.onLine);
    window.addEventListener('online', connectivity);
    window.addEventListener('offline', connectivity);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', connectivity);
      window.removeEventListener('offline', connectivity);
    };
  }, []);
  const elapsed = Math.max(0, Math.floor((now - progress.started) / 1000));
  const clock = (seconds: number) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const estimate = progress.previousSeconds;
  const slow = progress.stage === 'generate' && elapsed >= (estimate ?? 180);
  return <section className="study-source-details" aria-label={t('aiMaterials.grammarProgress')}>
    <div role="status">
      <strong>{t('aiMaterials.grammarStage_' + progress.stage)}</strong>
      {!online ? <p>{t('aiMaterials.grammarOffline')}</p> : slow && <p>{t('aiMaterials.grammarSlow')}</p>}
    </div>
    <span role="timer">{t('aiMaterials.grammarElapsed', { time: clock(elapsed) })}</span>
    {progress.stage !== 'save' && <>
      {online && elapsed < (estimate ?? 180) && <small>{estimate
        ? t('aiMaterials.grammarRemaining', { time: clock(Math.max(0, estimate - elapsed)) })
        : t('aiMaterials.grammarEstimate')}</small>}
      <button type="button" onClick={stop} className="textbook-button justify-self-start">{t('aiMaterials.grammarStop')}</button>
    </>}
  </section>;
}
