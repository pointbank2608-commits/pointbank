import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { startAdminConversation, type AdminAcademyDetail } from '../../lib/support';

export default function StartConversation({ academy, recipient }: {
  academy: AdminAcademyDetail['academy'];
  recipient: AdminAcademyDetail['members'][number];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const ready = !!subject.trim() && !!body.trim() && !busy;
  const name = recipient.display_name || recipient.email;

  async function send() {
    if (!ready) return;
    setBusy(true);
    setFailed(false);
    try {
      request.current ||= crypto.randomUUID();
      const id = await startAdminConversation(academy.id, recipient.id, request.current, subject, body);
      dialog.current?.close();
      navigate('/admin/support?ticket=' + id);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const field = 'mt-1 block w-full rounded-xl border border-outline-variant bg-white p-3 text-sm font-normal focus:border-primary';
  return <>
    <button type="button" className="inline-flex items-center gap-1 rounded-full border border-primary px-3 py-1.5 font-bold text-primary hover:bg-primary-fixed"
      aria-label={t('adminOps.startFor', { name })} onClick={() => dialog.current?.showModal()}>
      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">chat_bubble</span>
      {t('adminOps.startConversation')}
    </button>
    <dialog ref={dialog} aria-label={t('adminOps.startConversation')}
      className="m-auto w-[min(92vw,32rem)] rounded-2xl bg-white p-5 text-deep-navy shadow-xl backdrop:bg-black/40"
      onCancel={e => { if (busy) e.preventDefault(); }}>
      <div className="space-y-4">
        <h3 className="text-lg font-bold">{t('adminOps.startConversation')}</h3>
        <div className="break-words rounded-xl bg-surface-container-low p-3 text-sm">
          <p>{t('adminOps.recipient')} · {academy.name}</p>
          <strong>{name}</strong> · {recipient.email}
        </div>
        <label className="block font-semibold">{t('adminOps.conversationTitle')}
          <input autoFocus value={subject} onChange={e => setSubject(e.target.value)} maxLength={100} disabled={busy} className={field}/>
        </label>
        <label className="block font-semibold">{t('adminOps.conversationBody')}
          <textarea rows={5} maxLength={4000} disabled={busy} value={body} onChange={e => setBody(e.target.value)} className={field}/>
        </label>
        <p className="text-sm text-on-surface-variant">{t('adminOps.conversationHint')}</p>
        {failed && <p role="alert" className="text-sm text-error">{t('adminOps.conversationFailed')}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={busy} className="rounded-full border border-outline-variant px-4 py-2"
            onClick={() => dialog.current?.close()}>{t('common.cancel')}</button>
          <button type="button" disabled={!ready} onClick={() => void send()}
            className="rounded-full bg-primary px-5 py-2 font-bold text-on-primary disabled:opacity-40">
            {busy ? t('common.loading') : t('adminOps.sendConversation')}
          </button>
        </div>
      </div>
    </dialog>
  </>;
}
