import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SpeechContext, preference, type Account, type Choice, type Setting } from './speechPreferenceApi';

export function SpeechDialog({ parent, preview, setting, busy, failed, choose, close }: {
  parent?: boolean; preview?: boolean; setting?: Setting; busy?: boolean; failed?: boolean;
  choose: (choice: Choice) => void; close: () => void;
}) {
  const { i18n } = useTranslation();
  const en = i18n.language?.startsWith('en');
  return <dialog ref={element => { if (element && !element.open) element.showModal(); }}
    aria-label={en ? 'Speech recognition settings' : '음성 인식 설정'}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}
    className="m-auto max-h-[90dvh] w-[min(92vw,26rem)] overflow-y-auto rounded-3xl bg-white p-5 text-left text-deep-navy shadow-xl backdrop:bg-black/40 sm:p-6">
    <h2 className="mb-3 text-xl font-bold leading-snug [word-break:keep-all]">{en ? 'Automatically grade speaking homework?' : '말하기 숙제를 자동으로 채점할까요?'}</h2>
    <p>{en ? 'Speak in English and see right away if your answer is correct.' : '영어로 말하면 정답 여부를 바로 확인할 수 있어요.'}</p>
    <p className="mt-2">{en ? 'For automatic grading, audio may be sent to your browser provider’s servers.' : '자동 채점을 위해 음성이 브라우저 제공자 서버로 전송될 수 있어요.'}</p>
    {parent ? <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm">{en
      ? 'Choosing automatic grading gives permission as the guardian for this audio transfer. Choosing recording only withdraws permission.'
      : '자동 채점을 선택하면 보호자로서 음성 전송에 동의해요. 녹음만 하기를 선택하면 동의를 철회해요.'}</p>
      : !preview && !setting?.guardian_allowed && <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm">{en
        ? 'Until your guardian agrees in the parent portal, you can record and submit without automatic grading.'
        : '학부모 페이지에서 보호자가 동의하기 전에는 녹음만 해서 제출할 수 있어요.'}</p>}
    <div className="mt-5 grid gap-2">
      <button type="button" disabled={busy} aria-pressed={setting?.choice === 'enabled'}
        className="min-h-12 rounded-xl bg-primary px-3 py-3 font-bold text-white disabled:opacity-60"
        onClick={() => choose('enabled')}>{en ? 'Record and grade automatically' : '녹음하고 자동 채점하기'}</button>
      <button type="button" disabled={busy} aria-pressed={setting?.choice === 'recording_only'}
        className="min-h-12 rounded-xl bg-sky-100 px-3 py-3 font-bold disabled:opacity-60"
        onClick={() => choose('recording_only')}>{en ? 'Record only' : '녹음만 하기'}</button>
    </div>
    <p className="mt-3 text-sm text-slate-600">{preview
      ? (en ? 'This choice applies only to this preview.' : '이 선택은 이번 미리보기에만 적용돼요.')
      : (en ? 'Your choice is saved. You can change it anytime in settings.' : '선택한 내용은 저장되며 설정에서 언제든지 변경할 수 있어요.')}</p>
    {failed && <p role="alert" className="mt-2 text-red-700">{en
      ? 'Could not save. Please try again. Only recording is available for now.'
      : '저장하지 못했어요. 다시 시도해 주세요. 지금은 녹음만 할 수 있어요.'}</p>}
    <button type="button" disabled={busy} className="mt-1 min-h-11 w-full font-bold" onClick={close}>
      {busy ? (en ? 'Saving…' : '저장 중…') : (en ? 'Close' : '닫기')}
    </button>
  </dialog>;
}

// The key discards both the visible preference and outstanding callbacks on account changes.
export function SpeechPreference(props: Account & { children?: ReactNode }) {
  return <AccountPreference key={props.token} {...props} />;
}

function AccountPreference({ token, parent, homework, beforeRedirect, children }: Account & { children?: ReactNode }) {
  const { i18n } = useTranslation();
  const en = i18n.language?.startsWith('en');
  const [setting, setSetting] = useState<Setting>();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<'load' | 'save'>();
  const generation = useRef({ id: 0 });
  const initial = useRef(false);
  const load = useCallback(async () => {
    const request = ++generation.current.id;
    try {
      const value = await preference({ token, parent, homework }, null);
      if (request !== generation.current.id) return false;
      setSetting(value);
      setFailed(undefined);
      if (!initial.current && !parent && !homework && value.choice === 'unset' && !value.setup_seen) setOpen(true);
      initial.current = true;
      return value.choice === 'enabled' && value.guardian_allowed;
    } catch {
      if (request === generation.current.id) {
        setSetting(undefined);
        setFailed('load');
      }
      return false;
    }
  }, [token, parent, homework]);

  useEffect(() => {
    const requests = generation.current;
    void load();
    return () => { ++requests.id; };
  }, [load]);

  async function save(choice: Choice) {
    if (busy) return;
    const request = ++generation.current.id;
    setBusy(true);
    try {
      const result = await preference({ token, parent, homework }, choice);
      if (request !== generation.current.id) return;
      setSetting(result);
      setFailed(undefined);
      setOpen(false);
    } catch {
      if (request === generation.current.id) setFailed('save');
    } finally {
      if (request === generation.current.id) setBusy(false);
    }
  }
  function close() {
    setOpen(false);
    if (!parent && !homework && setting?.choice === 'unset' && !setting.setup_seen && !failed) void save('unset');
  }
  const name = en ? 'Speaking homework settings' : '말하기 숙제 설정';
  const status = failed ? (en ? 'Unavailable · Record only' : '설정 확인 실패 · 녹음만 가능')
    : !setting ? (en ? 'Loading…' : '불러오는 중…')
    : setting.choice === 'unset' ? (en ? 'Not set' : '아직 선택하지 않음')
    : setting.choice === 'recording_only' ? (en ? 'Record only' : '녹음만 하기')
    : setting.guardian_allowed ? (en ? 'Automatic grading' : '자동 채점')
    : (en ? 'Record only until guardian approval' : '보호자 동의 전까지 녹음만 가능');
  const show = () => setOpen(true);
  return <SpeechContext.Provider value={{ authorize: () => busy || failed === 'save' ? Promise.resolve(false) : load(), open: show, prompting: open }}>
    {!homework && !beforeRedirect && <button type="button" className="mx-auto flex min-h-12 w-full max-w-xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-left text-sm"
      disabled={busy || (!setting && !failed)} onClick={show}>
      <span className="font-bold">{name}</span>
      <span className="text-slate-600">{status}</span>
    </button>}
    {beforeRedirect && (busy || open || (!setting && !failed))
      ? !open && <p role="status" className="p-6 text-center">{en ? 'Loading…' : '불러오는 중…'}</p>
      : children}
    {open && <SpeechDialog parent={parent} setting={setting} busy={busy} failed={failed === 'save'} choose={save} close={close}/>}
  </SpeechContext.Provider>;
}
