import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';

export default function TeacherSmsPreferences({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void supabase.from('teacher_signup_contacts').select('marketing_sms')
      .eq('user_id', userId).maybeSingle().then(({ data, error }) => {
        if (active) {
          setEnabled(data?.marketing_sms ?? null);
          setFailed(Boolean(error));
        }
      });
    return () => { active = false; };
  }, [userId, attempt]);

  async function change(next: boolean) {
    setBusy(true);
    setSaved(false);
    try {
      const { error } = await supabase.rpc('set_my_teacher_sms_consent', { p_enabled: next });
      if (error) throw error;
      setEnabled(next);
      setSaved(true);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (enabled === null && !failed) return null;
  return (
    <section className="space-y-2 rounded-xl bg-surface-container-lowest p-5 shadow-card">
      <h4 className="font-title-md text-title-md">{t('auth.smsSettings')}</h4>
      {enabled !== null && <>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={enabled} disabled={busy} onChange={e => void change(e.target.checked)} />
          {t('auth.smsLabel')}
        </label>
        <p className="text-sm text-on-surface-variant">{t('auth.smsTerms')}</p>
      </>}
      {saved && <p role="status">{t('auth.smsSaved')}</p>}
      {failed && <p role="alert">{t('auth.smsError')} <button className="text-primary underline" onClick={() => setAttempt(attempt + 1)}>{t('auth.smsRetry')}</button></p>}
    </section>
  );
}
