import {useCallback, useEffect, useRef, useState} from 'react';
import {recordingUrl, reviewBlock, reviewSpeech, saveSpeechNote, type BlockResult, type RecordingOriginal} from '../../../lib/homework/blockApi';
import {autoVerdict, cleanSpeech, effectiveVerdict, speechSummary, speechTotals, verdictNames, type Verdict} from '../../../lib/homework/speechAssessment';
import PlainTeachingVideo from '../../PlainTeachingVideo';

const colors:Record<Verdict,string>={
  correct:'bg-green-100 text-green-900', wrong:'bg-red-100 text-red-900',
  review:'bg-yellow-100 text-yellow-900', ungraded:'bg-slate-100 text-slate-800',
};
const secondary = 'min-h-11 rounded-xl border border-outline-variant bg-white px-3 font-bold text-deep-navy disabled:opacity-50';
const primary = 'min-h-11 rounded-xl bg-primary px-4 font-bold text-white disabled:opacity-50';
const verdicts = Object.keys(verdictNames) as Verdict[];

export function PilotMetrics({rows}:{rows:BlockResult[]}) {
  const observations=rows.flatMap(r=>r.meta.speech && r.meta.speech.state!=='off' ? [r.meta.speech]:[]);
  if(!observations.length)return null;
  const ratio=(n:number,d:number)=>d?Math.round(100*n/d)+'% ('+n+'/'+d+')':'—';
  return <details><summary>기기별 자동 판정과 교사 검토</summary>{['android','ios','other'].map(device=>{
    const group=observations.filter(r=>r.device===device);
    if(!group.length)return null;
    const graded=group.filter(r=>['correct','wrong'].includes(autoVerdict(r)));
    const reviewed=graded.filter(r=>r.manual==='correct'||r.manual==='wrong');
    const correct=group.filter(r=>r.display && r.manual==='correct');
    return <p key={device}>{device} · 자동 판정 {ratio(graded.length,group.length)} · 교사 일치 {ratio(reviewed.filter(r=>r.manual===autoVerdict(r)).length,reviewed.length)} · 교사 정답 중 재시도 안내 {ratio(correct.filter(r=>r.misses>0).length,correct.length)}</p>;
  })}</details>;
}

// Use a single media element per result list. Earlier signed URL responses must not take over.
export function useSpeechPlayback() {
  const audio=useRef<HTMLAudioElement>(null);
  const generation=useRef(0);
  const current=useRef('');
  const [playing,setPlaying]=useState('');
  const [loading,setLoading]=useState('');
  const [error,setError]=useState('');
  const attach=useCallback((node:HTMLAudioElement|null)=>{
    if (!node) {
      generation.current++;
      audio.current?.pause();
      current.current='';
    }
    audio.current=node;
  },[]);

  function pause() {
    generation.current++;
    audio.current?.pause();
    setPlaying('');
    setLoading('');
  }
  function failed() {
    current.current='';
    setPlaying('');
    setError('녹음을 재생하지 못했어요. 다시 눌러 주세요.');
  }
  async function toggle(path:string) {
    const element=audio.current;
    if (!element) return;
    const stop=path===current.current && !element.paused;
    pause();
    if (stop) return;
    const serial=generation.current;
    setError('');
    setLoading(path);
    try {
      if (current.current!==path) {
        const url=await recordingUrl(path);
        if (serial!==generation.current) return;
        current.current=path;
        element.src=url;
      }
      await element.play();
      if (serial===generation.current && !element.paused) setPlaying(path);
    } catch {
      if (serial===generation.current) failed();
    } finally {
      if (serial===generation.current) setLoading('');
    }
  }
  const player=<audio ref={attach} hidden aria-label="선택한 학생 녹음"
    onEnded={()=>setPlaying('')}
    onPause={event=>{ if (event.currentTarget.paused) setPlaying(''); }}
    onError={failed}/>;
  return {player,playing,loading,toggle,pause,error};
}

type Playback = ReturnType<typeof useSpeechPlayback>;

// Align whole words so an omitted word doesn't highlight every subsequent word.
function ComparedText({expected,heard}:{expected:string;heard:string}) {
  if (!heard || !expected.includes(' ')) return <>{heard || '인식 불가'}</>;
  const left=cleanSpeech(expected).split(' ');
  const right=cleanSpeech(heard).split(' ');
  if (left.length>250 || right.length>250) return <>{heard}</>;
  const common=Array.from({length:left.length+1},()=>new Uint16Array(right.length+1));
  for (let i=left.length-1;i>=0;i--) {
    for (let j=right.length-1;j>=0;j--) {
      common[i][j]=left[i]===right[j] ? 1+common[i+1][j+1] : Math.max(common[i+1][j],common[i][j+1]);
    }
  }
  let i=0,j=0;
  const parts=[];
  while (j<right.length || i<left.length) {
    if (left[i]===right[j]) {
      parts.push(right[j]+' ');
      i++; j++;
    } else if (i<left.length && (j===right.length || common[i+1][j]>=common[i][j+1])) {
      parts.push(<del className="text-amber-900" key={'left'+i}>{left[i++]} </del>);
    } else {
      parts.push(<mark key={'right'+j}>{right[j++]} </mark>);
    }
  }
  return <>{heard}<small className="block text-on-surface-variant">차이 · {parts}</small></>;
}

function OriginalClip({original,playback}:{original:RecordingOriginal;playback:Playback}) {
  const [open,setOpen]=useState(false);
  useEffect(()=>{if (playback.playing || playback.loading) setOpen(false);},[playback.playing, playback.loading]);
  return <div>
    <button type="button" className={secondary} aria-expanded={open} onClick={()=>{playback.pause();setOpen(!open);}}>
      {open?'원음 닫기':'원음 열기'}
    </button>
    {open && <div className="min-h-[260px] min-w-64"><PlainTeachingVideo simple videoUrl={original.videoUrl}
      title={original.text} start={original.start} end={original.end}/></div>}
  </div>;
}

type Props = {
  rows: BlockResult[];
  name: string;
  originals: Record<string,RecordingOriginal>;
  originalsFailed: boolean;
  reload: ()=>Promise<void>;
  playback: Playback;
};

export function SpeechResults({rows,name,originals,originalsFailed,reload,playback}:Props) {
  const completed=rows.filter(row=>row.finished && row.meta.recording);
  const evidence=completed.flatMap(row=>row.meta.speech ? [row.meta.speech] : []);
  const [draft,setDraft]=useState<string|null>(null);
  const [shareText,setShareText]=useState('');
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const saving=useRef(false);
  if (!completed.length) return null;
  const first=completed[0];
  const counts=speechTotals(evidence);
  counts.ungraded+=completed.length-evidence.length;
  const summary=completed.find(row=>row.speech_note)?.speech_note ?? speechSummary(evidence,completed.length);
  // recordingOriginals only contains verified speak blocks. Old video submissions
  // still support playback, but are not eligible for speech grading.
  const canSave=evidence.length>0 || completed.some(row=>!!originals[row.item_id]);
  const playingHere=completed.some(row=>row.meta.recording===playback.playing || row.meta.recording===playback.loading);

  async function save(action:()=>Promise<unknown>,success:string) {
    if (saving.current) return;
    saving.current=true;
    setBusy(true);
    setMessage('');
    try {
      await action();
      await reload();
      setDraft(null);
      dialog.current?.close();
      setMessage(success);
    } catch {
      setMessage('저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      saving.current=false;
      setBusy(false);
    }
  }
  function saveNote(text:string,share:boolean) {
    void save(()=>saveSpeechNote(first.attempt_id,text,share),share?'학부모에게 공유했어요.':'선생님용 요약을 저장했어요.');
  }

  return <section className="min-w-0 space-y-3 rounded-xl bg-sky-50 p-3 text-deep-navy">
    <div className="flex flex-wrap items-center gap-2">
      <h4 className="mr-auto font-bold">말하기 정답률 {counts.rate}</h4>
      <button type="button" aria-expanded={open} aria-label={name+(open?' 학생 접기':' 학생 보기')} className={secondary}
        onClick={()=>{if (playingHere) playback.pause(); setOpen(!open);}}>{open?'접기':'학생 보기'}</button>
    </div>
    <div className="flex flex-wrap gap-1.5" aria-live="polite">
      {verdicts.map(key=><span key={key} className={'rounded-full px-3 py-1 text-sm font-bold '+colors[key]}>{verdictNames[key]} {counts[key]}개</span>)}
    </div>
    {open && <>
      <div className="space-y-2 rounded-xl bg-white p-3">
        <h5 className="font-bold">말하기 학습 요약</h5>
        {draft===null ? <>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{summary}</p>
          {canSave && <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={busy} onClick={()=>{setDraft(summary);setMessage('');}}>수정하기</button>
            <button type="button" className={secondary} disabled={busy} onClick={()=>{
              setShareText(summary); setMessage(''); dialog.current?.showModal();
            }}>학부모에게 공유</button>
          </div>}
        </> : <>
          <textarea aria-label="말하기 학습 요약" className="block min-h-28 w-full rounded-xl border p-2"
            maxLength={600} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={busy} onClick={()=>setDraft(null)}>취소</button>
            <button type="button" className={primary} disabled={busy||!draft.trim()} onClick={()=>saveNote(draft.trim(),false)}>요약 저장</button>
          </div>
        </>}
        <dialog ref={dialog} className="m-auto w-11/12 max-w-md rounded-2xl bg-white p-5 text-deep-navy backdrop:bg-black/40"
          aria-label="학부모에게 공유" onCancel={e=>{if (busy) e.preventDefault();}}>
          <h5 className="font-bold">{name} 학생의 학부모 숙제 현황에 공유할까요?</h5>
          <p className="my-4 whitespace-pre-wrap rounded-xl bg-sky-50 p-3 [overflow-wrap:anywhere]">{shareText}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={secondary} disabled={busy} onClick={()=>dialog.current?.close()}>취소</button>
            <button type="button" className={primary} disabled={busy||!shareText} onClick={()=>saveNote(shareText,true)}>공유하기</button>
          </div>
          <p role="status">{message}</p>
        </dialog>
      </div>
      <p role="status">{message}</p>
      {originalsFailed && <p role="status">원음 정보를 불러오지 못했어요.</p>}
      <div className="overflow-x-auto rounded-xl bg-white">
        <table className="w-full text-left text-sm">
          <thead><tr>{['정답','인식 결과','시도','판정','녹음'].map(h=><th key={h} className="whitespace-nowrap p-2" scope="col">{h}</th>)}</tr></thead>
          <tbody>{completed.map(row=>{
            const speech=row.meta.speech;
            const verdict=speech ? effectiveVerdict(speech) : 'ungraded';
            const original=originals[row.item_id];
            const expected=speech?.expected || original?.text || row.title;
            const path=row.meta.recording!;
            const playing=path===playback.playing;
            const loading=path===playback.loading;
            const change=(next:Verdict)=>void save(()=>reviewSpeech(row.attempt_id,row.item_id,next),'판정을 저장했어요.');
            return <tr key={row.item_id} className="border-t border-sky-100">
              <td className="min-w-24 p-2 [overflow-wrap:anywhere]">
                <strong>{expected}</strong>
                {original && <small className="block">{[original.materialName,original.role,original.translation].filter(Boolean).join(' · ')}</small>}
                {row.meta.watched && <small className="block">시청 완료</small>}
                {(row.meta.listens!=null || row.meta.hints!=null) && <small className="block">힌트 {row.meta.hints ?? 0} · 다시 듣기 {row.meta.listens ?? 0}</small>}
                {row.meta.response && <small className="block whitespace-pre-wrap">{row.meta.response}</small>}
                {original?.videoUrl && <OriginalClip original={original} playback={playback}/>}
              </td>
              <td className="min-w-24 p-2 [overflow-wrap:anywhere]">
                {speech?.state==='result' ? (speech.heard && cleanSpeech(expected)!==cleanSpeech(speech.heard)
                  ? <ComparedText expected={expected} heard={speech.heard}/> : speech.heard || '인식 불가')
                  : !speech && row.meta.recordingCheck
                    ? ({matched:'일치', different:'다른 발화', unrecognized:'인식 불가', unavailable:'판정 불가'})[row.meta.recordingCheck]
                    : !speech || speech.state==='off' ? '—' : '인식 불가'}
              </td>
              <td className="whitespace-nowrap p-2">{speech?.tries ? speech.tries+'회' : '—'}</td>
              <td className="p-2">
                {speech || original ? <>
                  <select aria-label={expected+' 판정'} disabled={busy || draft!==null}
                    className={'min-h-11 rounded-lg px-2 font-bold '+colors[verdict]} value={verdict} onChange={e=>change(e.target.value as Verdict)}>
                    {verdicts.map(key=><option key={key} value={key} disabled={key==='ungraded'}>{verdictNames[key]}</option>)}
                  </select>
                  {speech?.manual ? <small className="block">{speech.manual===autoVerdict(speech)?'교사 확인':'교사 수정'} · 자동 {verdictNames[autoVerdict(speech)]}</small>
                    : (verdict==='correct'||verdict==='wrong') && <button type="button" disabled={busy||draft!==null} className="block min-h-10 text-xs text-primary"
                      onClick={()=>change(verdict)}>같은 판정으로 확인</button>}
                </> : <>
                  <span className={colors.ungraded}>미채점</span>
                  {row.meta.review==='pending' && <button type="button" disabled={busy||draft!==null}
                    className="block min-h-10 text-xs text-primary"
                    onClick={()=>void save(()=>reviewBlock(row.attempt_id,row.item_id),'녹음을 확인했어요.')}>확인 완료로 표시</button>}
                </>}
              </td>
              <td className="p-2"><button type="button" className="size-11 rounded-full bg-primary text-white" disabled={loading}
                onClick={()=>void playback.toggle(path)} aria-label={expected+(playing?' 녹음 일시정지':' 녹음 재생')}>
                {loading?'…':playing?'Ⅱ':'▶'}
              </button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
  </section>;
}
