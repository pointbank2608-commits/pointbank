import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SpeechContext, preference, type Account, type Choice, type Setting } from './speechPreferenceApi';

export function SpeechDialog({ parent, preview, setting, busy, failed, choose, close }: {
  parent?: boolean; preview?: boolean; setting?: Setting; busy?: boolean; failed?: boolean;
  choose: (choice: Choice, guardian?: {name:string;phone:string}) => void; close: () => void;
}) {
  const { i18n } = useTranslation();
  const en = i18n.language?.startsWith('en');
  const [verify,setVerify]=useState(false);
  const needsGuardian=!parent && !preview && !setting?.guardian_allowed;
  return <dialog ref={element => { if (element && !element.open) element.showModal(); }}
    aria-label={en ? 'Speech recognition settings' : '음성 인식 설정'}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}
    className="m-auto max-h-[90dvh] w-[min(92vw,26rem)] overflow-y-auto rounded-3xl bg-white p-5 text-left text-deep-navy shadow-xl backdrop:bg-black/40 sm:p-6">
    <h2 className="mb-3 text-xl font-bold leading-snug [word-break:keep-all]">{en ? 'Automatically grade speaking homework?' : needsGuardian?'말하기 숙제 자동 채점 안내':'말하기 숙제를 자동으로 채점할까요?'}</h2>
    <p>{en ? 'Speak in English and see right away if your answer is correct.' : '영어로 말하면 정답 여부를 바로 확인할 수 있어요.'}</p>
    <p className="mt-2">{en ? 'For automatic grading, audio may be sent to your browser provider’s servers.' : '자동 채점을 위해 음성이 브라우저 제공자 서버로 전송될 수 있어요.'}</p>
    {parent ? <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm">{en
      ? 'Choosing automatic grading gives permission as the guardian for this audio transfer. Choosing recording only withdraws permission.'
      : '자동 채점을 선택하면 보호자로서 음성 전송에 동의해요. 녹음만 하기를 선택하면 동의를 철회해요.'}</p>
      : needsGuardian && <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm">{en
        ? 'Ask a guardian to confirm. Until then you can record and submit without grading.'
        : '보호자께서 확인해 주세요. 동의 전에도 녹음만 해서 제출할 수 있어요.'}</p>}
    {needsGuardian && verify && <form autoComplete="off" className="mt-3 grid gap-2" onSubmit={event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const data=new FormData(form);
      form.reset();
      choose('enabled',{name:String(data.get('name')).trim(),phone:String(data.get('phone'))});
    }}>
      <p className="text-sm">{en?'Guardian, enter your registered parent login. Consent can be withdrawn in parent settings.':'보호자께서 학부모 로그인에 등록한 정보를 입력해 주세요. 학부모 설정에서 동의를 철회할 수 있어요.'}</p>
      <label>{en?'Guardian name':'보호자 이름'}<input type="password" autoComplete="off" name="name" maxLength={80} required className="block min-h-11 w-full rounded-lg border px-2"/></label>
      <label>{en?'Registered phone':'등록된 전화번호'}<input type="password" autoComplete="off" name="phone" inputMode="tel" required maxLength={15} className="block min-h-11 w-full rounded-lg border px-2"/></label>
      {setting?.choice==='recording_only' && <p>{en?'Recording only stays on until you change it.':'확인 후에도 학생의 녹음만 하기 설정은 직접 바꿀 때까지 유지돼요.'}</p>}
      <button disabled={busy} className="min-h-12 rounded-xl bg-primary px-3 py-3 font-bold text-white">{en?'Verify and allow audio transfer':'보호자 확인 및 음성 전송 동의'}</button>
    </form>}
    <div className="mt-5 grid gap-2">
      {needsGuardian ? !verify && <button type="button" disabled={busy} onClick={()=>setVerify(true)} className="min-h-12 rounded-xl bg-primary px-3 py-3 font-bold text-white">{en?'Enable grading with guardian approval':'보호자 확인 후 자동 채점 사용하기'}</button> :
      <button type="button" disabled={busy} aria-pressed={parent?setting?.guardian_allowed:setting?.choice === 'enabled'}
        className="min-h-12 rounded-xl bg-primary px-3 py-3 font-bold text-white disabled:opacity-60"
        onClick={() => choose('enabled')}>{en ? 'Record and grade automatically' : '녹음하고 자동 채점하기'}</button>}
      <button type="button" disabled={busy} aria-pressed={parent?!setting?.guardian_allowed:setting?.choice === 'recording_only'}
        className="min-h-12 rounded-xl bg-sky-100 px-3 py-3 font-bold disabled:opacity-60"
        onClick={() => choose('recording_only')}>{en ? 'Record only' : '녹음만 하기'}</button>
    </div>
    <p className="mt-3 text-sm text-slate-600">{preview
      ? (en ? 'This choice applies only to this preview.' : '이 선택은 이번 미리보기에만 적용돼요.')
      : (en ? 'Your choice is saved. You can change it anytime in settings.' : '선택한 내용은 저장되며 설정에서 언제든지 변경할 수 있어요.')}</p>
    {failed && <p role="alert" className="mt-2 text-red-700">{en
      ? 'Could not save. Please try again. Only recording is available for now.'
      : verify?'등록 정보와 연결된 자녀를 확인해 주세요. 여러 번 실패하면 10분 뒤 다시 시도해 주세요.':'저장하지 못했어요. 다시 시도해 주세요. 지금은 녹음만 할 수 있어요.'}</p>}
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
  const saving=useRef(false);
  const load = useCallback(async ():Promise<true|'setting'|'guardian'|'recording_only'> => {
    if(saving.current) return 'setting';
    const request = ++generation.current.id;
    try {
      const value = await preference({ token, parent, homework }, null);
      if (request !== generation.current.id) return 'setting';
      setSetting(value);
      setFailed(undefined);
      if (!initial.current && !parent && !homework && value.choice === 'unset' && !value.setup_seen) setOpen(true);
      initial.current = true;
      return value.choice==='recording_only'?'recording_only':!value.guardian_allowed?'guardian':value.choice==='enabled'?true:'recording_only';
    } catch {
      if (request === generation.current.id) {
        setSetting(undefined);
        setFailed('load');
      }
      return 'setting';
    }
  }, [token, parent, homework]);

  useEffect(() => {
    const requests = generation.current;
    void load();
    const reload=()=>{ if (!homework && !document.hidden) void load(); };
    window.addEventListener('focus',reload);
    document.addEventListener('visibilitychange',reload);
    return () => { ++requests.id; window.removeEventListener('focus',reload); document.removeEventListener('visibilitychange',reload); };
  }, [load, homework]);

  async function save(choice: Choice, guardian?: {name:string;phone:string}) {
    if (saving.current) return;
    saving.current=true;
    const request = ++generation.current.id;
    setBusy(true);
    try {
      const result = await preference({ token, parent, homework }, choice, guardian);
      if (request !== generation.current.id) return;
      setSetting(result);
      setFailed(undefined);
      setOpen(false);
    } catch {
      if (request === generation.current.id) setFailed('save');
    } finally {
      saving.current=false;
      setBusy(false);
    }
  }
  function close() {
    setOpen(false);
    if (!parent && !homework && setting?.choice === 'unset' && !setting.setup_seen && !failed) void save('unset');
  }
  const name = en ? 'Speaking homework settings' : '말하기 숙제 설정';
  const status = failed ? (en ? 'Unavailable · Record only' : '설정 확인 실패 · 녹음만 가능')
    : !setting ? (en ? 'Loading…' : '불러오는 중…')
    : parent ? setting.guardian_allowed ? (en?'Guardian approved':'보호자 동의 완료') : (en?'Not approved':'보호자 미동의')
    : setting.choice === 'unset' ? (en ? 'Not set' : '아직 선택하지 않음')
    : setting.choice === 'recording_only' ? (en ? 'Record only' : '녹음만 하기')
    : setting.guardian_allowed ? (en ? 'Automatic grading' : '자동 채점')
    : (en ? 'Record only until guardian approval' : '보호자 동의 전까지 녹음만 가능');
  const show = () => setOpen(true);
  return <SpeechContext.Provider value={{ authorize: () => busy || failed === 'save' ? Promise.resolve('setting' as const) : load(), open: show, prompting: open }}>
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
