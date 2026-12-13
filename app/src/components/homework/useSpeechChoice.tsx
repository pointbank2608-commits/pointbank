import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SpeechPermission } from './useHomeworkRecording';
import type { RunnerApi } from './runnerTypes';
import { SpeechDialog } from './SpeechPreference';
import { SpeechContext, type Choice } from './speechPreferenceApi';

// Only the teacher preview has no account provider. Never persist preview choices.
const previewChoices = new WeakMap<RunnerApi, Choice>();
export function PreviewSpeechSettings({api}:{api:RunnerApi}) {
  const [open,setOpen]=useState(false);
  const en=useTranslation().i18n.language?.startsWith('en');
  const choice=previewChoices.get(api)??'unset';
  return <>
    <button type="button" onClick={()=>setOpen(true)} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm">
      <strong>{en?'Speaking homework settings':'말하기 숙제 설정'}</strong>
      <span>{choice==='enabled'?(en?'Automatic grading':'자동 채점'):choice==='recording_only'?(en?'Record only':'녹음만 하기'):(en?'Not set':'아직 선택하지 않음')}</span>
    </button>
    {open && <SpeechDialog preview setting={{choice,guardian_allowed:false}} choose={value=>{previewChoices.set(api,value);setOpen(false);}} close={()=>setOpen(false)}/>}
  </>;
}
export function useSpeechChoice(api: RunnerApi, enabled: boolean, begin: (allow: SpeechPermission) => void) {
  const account = useContext(SpeechContext);
  const { i18n } = useTranslation();
  const [previewOpen, setPreviewOpen] = useState(false);
  const supported = enabled && ('SpeechRecognition' in window && typeof window.SpeechRecognition === 'function' ||
    'webkitSpeechRecognition' in window && typeof window.webkitSpeechRecognition === 'function');

  function start() {
    if (!supported) return begin(null);
    begin(account ? account.authorize : previewChoices.get(api) === 'enabled');
  }
  const settings = supported && (previewOpen && !account
    ? <SpeechDialog preview choose={choice => { previewChoices.set(api, choice); setPreviewOpen(false); }} close={() => setPreviewOpen(false)}/>
    : <button type="button" className="absolute right-1 top-1 grid size-11 place-items-center text-slate-500"
      aria-label={i18n.language?.startsWith('en') ? 'Speech recognition settings' : '음성 인식 설정'}
      onClick={account ? account.open : () => setPreviewOpen(true)}>
      <span aria-hidden className="material-symbols-outlined">settings</span>
    </button>);
  return { start, settings, prompting: account?.prompting ?? previewOpen };
}
