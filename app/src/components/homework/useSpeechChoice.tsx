import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RunnerApi } from './runnerTypes';
import { SpeechDialog } from './SpeechPreference';
import { SpeechContext, type Choice } from './speechPreferenceApi';

// Only the teacher preview has no account provider. Never persist preview choices.
const previewChoices = new WeakMap<RunnerApi, Choice>();
export function useSpeechChoice(api: RunnerApi, enabled: boolean, begin: (allow: boolean | null | Promise<boolean>) => void) {
  const account = useContext(SpeechContext);
  const { i18n } = useTranslation();
  const [previewOpen, setPreviewOpen] = useState(false);
  const supported = enabled && ('SpeechRecognition' in window && typeof window.SpeechRecognition === 'function' ||
    'webkitSpeechRecognition' in window && typeof window.webkitSpeechRecognition === 'function');

  function start() {
    if (!supported) return begin(null);
    begin(account ? account.authorize() : previewChoices.get(api) === 'enabled');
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
