import { useState } from 'react';
import type { RunnerApi } from './runnerTypes';

// A runner lives for one homework session. A different student or preview must
// make their own choice, without putting the student's access token in storage.
const choices = new WeakMap<RunnerApi, boolean>();
export function useSpeechChoice(api: RunnerApi, enabled: boolean, begin: (allow: boolean | null) => void) {
  const [prompt,setPrompt] = useState<'record' | 'settings' | null>(null);
  const supported = enabled && ('SpeechRecognition' in window && typeof window.SpeechRecognition === 'function' ||
    'webkitSpeechRecognition' in window && typeof window.webkitSpeechRecognition === 'function');

  function start() {
    if (!supported) return begin(null);
    const choice = choices.get(api);
    if (choice === undefined) setPrompt('record');
    else begin(choice);
  }
  function choose(allow: boolean) {
    choices.set(api,allow);
    setPrompt(null);
    if (prompt === 'record') begin(allow);
  }

  const settings = supported && (prompt ?
    <dialog ref={element=>{if (element && !element.open) element.showModal();}}
      aria-label="음성 인식 설정" onCancel={()=>setPrompt(null)}
      className="m-auto w-[min(90vw,24rem)] rounded-2xl bg-white p-5 text-deep-navy backdrop:bg-black/40">
      <h2 className="mb-2 text-xl font-bold">음성 인식을 사용할까요?</h2>
      <p>자동 채점을 위해 음성이 브라우저 제공자 서버로 전송될 수 있어요. 녹음만 해도 제출할 수 있어요.</p>
      <p className="mt-2 text-sm">이번 학습 중에는 선택을 기억해요. 마이크 옆 설정에서 바꿀 수 있어요.</p>
      <div className="mt-4 grid gap-2">
        <button type="button" className="min-h-12 rounded-xl bg-sky-100 font-bold" onClick={()=>choose(false)}>녹음만 하기</button>
        <button type="button" className="min-h-12 rounded-xl bg-primary font-bold text-white" onClick={()=>choose(true)}>음성 인식 사용</button>
        <button type="button" className="min-h-11" onClick={()=>setPrompt(null)}>취소</button>
      </div>
    </dialog> :
    <button type="button" className="absolute right-1 top-1 grid size-11 place-items-center text-slate-500"
      aria-label="음성 인식 설정" onClick={()=>setPrompt('settings')}>
      <span aria-hidden className="material-symbols-outlined">settings</span>
    </button>);
  return {start,settings, prompting:prompt!==null};
}
