import {useEffect,useRef,useState} from 'react';
import {recordingUrl,reviewSpeech,saveSpeechNote,type BlockResult} from '../../../lib/homework/blockApi';
import {autoVerdict,effectiveVerdict,speechSummary,speechTotals,verdictNames,type SpeechReview,type Verdict} from '../../../lib/homework/speechAssessment';

const colors:Record<Verdict,string>={correct:'bg-green-100 text-green-900',wrong:'bg-red-100 text-red-900',review:'bg-yellow-100 text-yellow-900',ungraded:'bg-slate-100 text-slate-800'};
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
export function SpeechResults({rows,reload}:{rows:BlockResult[];reload:()=>void}) {
  const completed=rows.filter((r):r is BlockResult & {meta:BlockResult['meta'] & {speech:SpeechReview}}=>r.finished && !!r.meta.speech);
  const evidence=completed.map(r=>r.meta.speech);
  const first=completed[0], draft=first?.speech_note ?? speechSummary(evidence);
  const [edited,setEdited]=useState<string|null>(null);
  const [confirm,setConfirm]=useState(false), [busy,setBusy]=useState(false), [message,setMessage]=useState('');
  const audio=useRef<HTMLAudioElement>(null), generation=useRef(0);
  const [playing,setPlaying]=useState('');
  useEffect(()=>()=>{generation.current++;},[]);
  if(!first)return null;
  const counts=speechTotals(evidence);
  const text=edited ?? draft;
  async function save(action:()=>Promise<void>,note=false) {
    if(busy)return;
    setBusy(true); setMessage('');
    try{await action();await reload();if(note){setEdited(null);setConfirm(false);}setMessage('저장했어요.');}
    catch{setMessage('저장하지 못했어요. 다시 시도해 주세요.');}finally{setBusy(false);}
  }
  async function play(row:BlockResult) {
    const element=audio.current;
    if(!element||!row.meta.recording)return;
    const serial=++generation.current;
    element.pause();setPlaying('');setMessage('');
    try{
      const url=await recordingUrl(row.meta.recording);
      if(serial!==generation.current)return;
      element.src=url;setPlaying(row.item_id);await element.play();
    }catch{if(serial===generation.current)setMessage('녹음을 재생하지 못했어요. 재생 버튼을 다시 눌러 주세요.');}
  }
  return <section className="space-y-2 rounded-xl bg-slate-50 p-3">
    <h4 className="font-bold">말하기 학습 결과 · 정답률 {counts.rate}</h4>
    <p>{(Object.keys(verdictNames) as Verdict[]).map(k=>verdictNames[k]+' '+counts[k]).join(' · ')}</p>
    <p>{first.speech_note ?? speechSummary(evidence)}</p>
    <details><summary>문항별 녹음·판정 및 피드백</summary>
      <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{['정답','인식 결과','시도','판정','녹음'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{completed.map(row=>{const r=row.meta.speech,v=effectiveVerdict(r);
          return <tr key={row.item_id}><td>{r.expected}</td><td>{r.heard || '—'}</td><td>{r.tries}</td>
            <td><select aria-label={r.expected+' 판정'} disabled={busy} className={colors[v]} value={v} onChange={e=>void save(()=>reviewSpeech(row.attempt_id,row.item_id,e.target.value as Verdict))}>
              {(Object.keys(verdictNames) as Verdict[]).map(k=><option key={k} value={k}>{verdictNames[k]}</option>)}</select>
              {r.manual ? ' 교사 확인' : <button type="button" disabled={busy} onClick={()=>void save(()=>reviewSpeech(row.attempt_id,row.item_id,v))}>같은 판정으로 확인</button>}</td>
            <td><button type="button" onClick={()=>void play(row)} aria-label={r.expected+' 녹음 재생'}>▶ 재생</button></td></tr>;
        })}</tbody></table></div>
      <audio ref={audio} controls hidden={!playing} aria-label="선택한 학생 녹음" />
      <label className="block">말하기 요약<textarea className="block w-full rounded border p-2" maxLength={600} value={text} onChange={e=>{setEdited(e.target.value);setConfirm(false);}} /></label>
      <button type="button" disabled={busy||!text.trim()} onClick={()=>void save(()=>saveSpeechNote(first.attempt_id,text,false),true)}>요약 저장</button>
      <button type="button" disabled={busy||!text.trim()} className="ml-3" onClick={()=>setConfirm(true)}>보호자에게 공유</button>
      {confirm&&<div>이 학생의 보호자 숙제 현황에 위 요약을 표시할까요? <button disabled={busy} onClick={()=>void save(()=>saveSpeechNote(first.attempt_id,text,true),true)}>공유 확인</button> <button onClick={()=>setConfirm(false)}>취소</button></div>}
    </details><p role="status">{message}</p>
  </section>;
}
