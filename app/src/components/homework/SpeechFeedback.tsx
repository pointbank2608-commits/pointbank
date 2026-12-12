import type {SavedRecording} from '../../lib/homework/recordingCache';

export function RecognitionChoice({enabled, change, disabled}: {enabled:boolean; change:(value:boolean)=>void; disabled:boolean}) {
  return <div className="space-y-1"><p className="text-sm">자동 채점을 사용하면 음성이 브라우저 제공자의 서버로 전송될 수 있어요. 녹음만 하려면 체크를 해제하세요.</p>
    <label><input type="checkbox" checked={enabled} disabled={disabled} onChange={e=>change(e.target.checked)}/> 브라우저 음성 인식 사용</label></div>;
}
export function SpeechFeedback({take,show}: {take:SavedRecording;show:boolean}) {
  if (!show || !take.speech || take.speech.state!=='result') return <p role="status">녹음 완료</p>;
  if (take.check==='matched') return <p role="status" className="font-bold text-emerald-700">Good!</p>;
  if (take.check==='different') return take.speech.misses>=3
    ? <p role="status" className="rounded-lg bg-yellow-100 p-2 text-yellow-900">Good effort! 지금 제출하거나 더 연습해도 좋아요.</p>
    : <p role="status" className="font-bold text-orange-700">Try again! 다시 연습하거나 지금 제출할 수 있어요.</p>;
  return <p role="status">녹음 완료 · 선생님이 확인할 수 있어요.</p>;
}
