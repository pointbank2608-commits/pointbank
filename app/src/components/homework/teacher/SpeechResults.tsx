import { speechReasons } from '../../../lib/homework/speechAssessment';
import {useCallback, useEffect, useRef, useState} from 'react';
import {recordingUrl, reviewBlock, reviewSpeech, saveSpeechNote, type BlockResult, type RecordingOriginal} from '../../../lib/homework/blockApi';
import {cleanSpeech, effectiveVerdict, speechSummary, speechTotals, verdictNames, type Verdict} from '../../../lib/homework/speechAssessment';
import PlainTeachingVideo from '../../PlainTeachingVideo';

const colors:Record<Verdict,string>={
  correct:'bg-green-100 text-green-900', wrong:'bg-red-100 text-red-900',
  review:'bg-yellow-100 text-yellow-900', ungraded:'bg-slate-100 text-slate-800',
};
const secondary = 'min-h-10 rounded-lg text-sm border border-outline-variant bg-white px-3 font-bold text-deep-navy disabled:opacity-50';
const primary = 'min-h-10 rounded-lg text-sm bg-primary px-4 font-bold text-white disabled:opacity-50';
const verdicts = Object.keys(verdictNames) as Verdict[];

export function speechCounts(rows:BlockResult[]) {
  const recordings=rows.filter(row=>row.finished && row.meta.recording);
  const evidence=recordings.flatMap(row=>row.meta.speech ? [row.meta.speech] : []);
  const counts=speechTotals(evidence);
  counts.ungraded+=recordings.length-evidence.length;
  return counts;
}

export function SpeechBadges({counts,filter,onFilter}:{counts:ReturnType<typeof speechTotals>;filter?:Verdict;onFilter?:(key:Verdict)=>void}) {
  return <span className="flex flex-wrap gap-1.5 text-xs font-bold">
    {verdicts.map(key=>{
      const style='inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 '+colors[key];
      const badge=<><span aria-hidden className="size-2 rounded-full bg-current"/>{verdictNames[key]} {counts[key]}개</>;
      return onFilter?<button type="button" key={key} className={style+(filter===key?' ring-2 ring-primary':'')} aria-pressed={filter===key} onClick={()=>onFilter(key)}>{badge}</button>
        :<span key={key} className={style}>{badge}</span>;
    })}
  </span>;
}

const activities:Record<string,string>={
  'material:say':'뜻 보고 말하기','material:repeat':'따라 말하기','material:hide':'가리고 말하기',
  'material:echo':'대사 따라 말하기','material:shadow':'섀도잉','material:dub':'더빙',
};
const activity=(row:BlockResult)=>activities[row.method ?? ''] || row.title;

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

// Align normalized words but render the original transcript, including case and punctuation.
function ComparedText({expected,heard}:{expected:string;heard:string}) {
  const tokens=(text:string)=>text.trim().split(/\s+/).flatMap(raw=>cleanSpeech(raw).split(' ').filter(Boolean).map((word,index)=>({raw:index?'':raw,word})));
  const left=tokens(expected), right=tokens(heard);
  if (!right.length || !left.length) return <>{heard || '—'}</>;
  const cost=Array.from({length:left.length+1},()=>new Uint16Array(right.length+1));
  for(let i=left.length;i>=0;i--) for(let j=right.length;j>=0;j--) {
    cost[i][j]=i===left.length ? right.length-j : j===right.length ? left.length-i :
      left[i].word===right[j].word ? cost[i+1][j+1] : 1+Math.min(cost[i+1][j+1],cost[i][j+1],cost[i+1][j]);
  }
  let i=0,j=0;
  const parts=[];
  while(i<left.length || j<right.length) {
    if (left[i]?.word===right[j]?.word) {
      if(right[j].raw) parts.push(right[j].raw+' ');
      i++; j++;
    } else if (i<left.length && j<right.length && cost[i][j]===1+cost[i+1][j+1]) {
      parts.push(<mark key={'r'+j}>{right[j].raw || right[j].word} </mark>);
      i++; j++;
    } else if (i<left.length && cost[i][j]===1+cost[i+1][j]) {
      parts.push(<del title="빠진 단어" className="text-amber-800" key={'l'+i}>{left[i].word} </del>);
      i++;
    } else {
      parts.push(<mark key={'r'+j}>{right[j].raw || right[j].word} </mark>);
      j++;
    }
  }
  return <>{parts}</>;
}

function OriginalClip({original,playback}:{original:RecordingOriginal;playback:Playback}) {
  const [open,setOpen]=useState(false);
  useEffect(()=>{if (playback.playing || playback.loading) setOpen(false);},[playback.playing, playback.loading]);
  return <div>
    <button type="button" className={secondary} aria-expanded={open} onClick={()=>{playback.pause();setOpen(!open);}}>
      {open?'원음 닫기':'원음 열기'}
    </button>
    {open && <div className="min-h-[180px] w-full"><PlainTeachingVideo simple videoUrl={original.videoUrl}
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
  const [filter,setFilter]=useState<Verdict>();
  const skipped=rows.filter(row=>row.finished && row.meta.speechSkipped);
  const completed=rows.filter(row=>row.finished && row.meta.recording);
  const [draft,setDraft]=useState<string|null>(null);
  const [shareText,setShareText]=useState('');
  const [sharing,setSharing]=useState(false);
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const saving=useRef(false);
  if (!rows.length) return null;
  const first=completed[0];
  const counts=speechCounts(rows);
  const expectedCounts=new Map<string,number>();
  for(const row of completed) {
    const expected=row.meta.speech?.expected;
    if(expected) expectedCounts.set(expected,(expectedCounts.get(expected)??0)+1);
  }
  const savedNote=completed.find(row=>row.speech_note)?.speech_note;
  const summary=savedNote ?? speechSummary(completed.flatMap(row=>{
    const speech=row.meta.speech;
    if(!speech) return [];
    const repeated=(expectedCounts.get(speech.expected)??0)>1;
    return [repeated ? {...speech,expected:activity(row)+' · '+speech.expected} : speech];
  }),completed.length);
  // recordingOriginals only contains verified speak blocks. Old video submissions
  // still support playback, but are not eligible for speech grading.
  const canSave=completed.some(row=>row.meta.speech || originals[row.item_id]);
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

  const target=(row:BlockResult)=>row.meta.speech?.expected || originals[row.item_id]?.text || row.title;
  const keyFor=(row:BlockResult)=>JSON.stringify([activity(row),target(row)]);
  const sources=new Map<string,Set<string>>();
  for(const row of completed){
    const key=keyFor(row);
    if(!sources.has(key))sources.set(key,new Set());
    sources.get(key)!.add(row.material_name||originals[row.item_id]?.materialName||'');
  }
  const groups=new Map<string,BlockResult[]>();
  for(const row of rows){
    if(filter&&(!row.finished||!row.meta.recording||(row.meta.speech?effectiveVerdict(row.meta.speech):'ungraded')!==filter))continue;
    const title=activity(row);
    if(!groups.has(title))groups.set(title,[]);
    groups.get(title)!.push(row);
  }
  return <section className="min-w-0 text-deep-navy">
    <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-lg bg-blue-50 px-3 py-2">
    <button type="button" aria-expanded={open} aria-label={name+(open?' 말하기 접기':' 말하기 펼치기')}
      className="flex flex-wrap items-center gap-2 mr-auto min-h-9 text-left hover:bg-blue-100"
      onClick={()=>{if (playingHere) playback.pause(); setOpen(!open);}}>
      <span className="material-symbols-outlined text-primary" aria-hidden>mic</span>
      <strong>말하기</strong><span className="mr-auto text-sm">녹음 {completed.length}개{!!skipped.length && ` · 건너뜀 ${skipped.length}개`}{rows.some(r=>!r.finished)&&' · 미완료'}</span>
      <span className="material-symbols-outlined" aria-hidden>{open?'expand_less':'expand_more'}</span>
      </button>
      {!!completed.length && <><SpeechBadges counts={counts} filter={filter} onFilter={key=>{
        if(playingHere)playback.pause();
        setOpen(true);setFilter(filter===key?undefined:key);
      }}/>
      <b className="text-primary"><span className="text-xs">말하기 정답률 </span>{counts.rate}</b></>}
    </div>
    {open && !!skipped.length && <p className="p-3 text-sm">녹음 3회 시도 후 건너뜀 · {skipped.map(target).join(', ')}</p>}
    {open && !completed.length && !skipped.length && <p className="p-3 text-sm">아직 제출된 녹음이 없어요.</p>}
    {open && <div className="space-y-2 py-2">
      {!!completed.length && <div className="space-y-2 rounded-xl bg-sky-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h5 className="mr-auto font-bold text-primary">말하기 학습 요약</h5>
          {draft===null && canSave && <>
            <button type="button" className={secondary} disabled={busy} onClick={()=>{setDraft(summary);setMessage('');}}>수정하기</button>
            <button type="button" className={primary} disabled={busy} onClick={()=>{
              setShareText(summary); setSharing(true); setMessage(''); dialog.current?.showModal();
            }}>학부모에게 공유</button>
          </>}
        </div>
        {draft===null ? <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{summary}</p> : <>
          <textarea aria-label="말하기 학습 요약" className="block min-h-28 w-full rounded-xl border p-2"
            maxLength={600} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={busy} onClick={()=>setDraft(null)}>취소</button>
            <button type="button" className={primary} disabled={busy||!draft.trim()} onClick={()=>saveNote(draft.trim(),false)}>요약 저장</button>
          </div>
        </>}
        <dialog ref={dialog} className="m-auto w-11/12 max-w-md rounded-2xl bg-white p-5 text-deep-navy backdrop:bg-black/40"
          aria-label="학부모에게 공유" onClose={()=>setSharing(false)} onCancel={e=>{if (busy) e.preventDefault();}}>
          <h5 className="font-bold">{name} 학생의 학부모 숙제 현황에 공유할까요?</h5>
          <p className="my-4 whitespace-pre-wrap rounded-xl bg-sky-50 p-3 [overflow-wrap:anywhere]">{shareText}</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={secondary} disabled={busy} onClick={()=>dialog.current?.close()}>취소</button>
            <button type="button" className={primary} disabled={busy||!shareText} onClick={()=>saveNote(shareText,true)}>공유하기</button>
          </div>
          {busy && <p role="status">공유 중…</p>}
          {message && <p role="status" className="text-sm">{message}</p>}
        </dialog>
      </div>}
      {!sharing && message && <p role="status" className="text-sm">{message}</p>}
      {originalsFailed && <p role="status">원음 정보를 불러오지 못했어요.</p>}
      <div className="teacher-recordings rounded-xl bg-white">
        {!groups.size&&<p className="p-2">해당하는 문항이 없어요.</p>}
        {[...groups].map(([title,entries])=><section key={title}>
        <h5 className="font-bold py-3">{title} · {entries.length}문항</h5>
        <table aria-label={title} className="w-full text-left text-sm">
          <thead><tr>{['정답','인식 결과','시도','판정','녹음'].map(h=><th key={h} className="whitespace-nowrap p-2" scope="col">{h}</th>)}</tr></thead>
          <tbody>{entries.map(row=>{
            const speech=row.meta.speech;
            const verdict=speech ? effectiveVerdict(speech) : 'ungraded';
            const original=originals[row.item_id];
            const expected=target(row);
            const path=row.finished?row.meta.recording:undefined;
            const playing=path===playback.playing;
            const loading=path===playback.loading;
            const change=(next:Verdict)=>void save(()=>reviewSpeech(row.attempt_id,row.item_id,next),'판정을 저장했어요.');
            return <tr key={row.item_id} className="border-t border-sky-100">
              <td className="p-2 font-bold">
                {expected}
                {(sources.get(keyFor(row))?.size??0)>1 && <small className="block font-normal text-slate-600">{row.material_name || original?.materialName}</small>}
                {original?.videoUrl && <OriginalClip original={original} playback={playback}/>}
              </td>
              <td data-label="인식 결과" className="p-2">
                {!!speech?.captureIssues?.length && <small className="block text-slate-600">녹음 중 발생 · {speech.captureIssues.map(code=>({permission:'마이크 권한 거부',file:'파일 생성 실패',silent:'무음'})[code]).join(', ')}</small>}
                {speech?.reason==='uncertain' && <small className="block text-amber-800">{speechReasons.uncertain}</small>}
                {speech?.reason && speech.state!=='result' ? <span aria-label={speechReasons[speech.reason]} title={speechReasons[speech.reason]}>—</span> : speech?.state==='result' ? (speech.heard && cleanSpeech(expected)!==cleanSpeech(speech.heard)
                  ? <ComparedText expected={expected} heard={speech.heard}/> : speech.heard || '—')
                  : !speech && row.meta.recordingCheck
                    ? ({matched:'일치', different:'다른 발화', unrecognized:'—', unavailable:'판정 불가'})[row.meta.recordingCheck]
                    : !speech || speech.state==='off' ? '—' : '—'}
              </td>
              <td data-label="시도" className="whitespace-nowrap p-2">{speech?.tries ? speech.tries+'회' : '—'}</td>
              <td data-label="판정" className="p-2">
                {!path?'—':speech || original ? <>
                  <select aria-label={expected+' 판정'} disabled={busy || draft!==null}
                    className={'min-h-9 rounded-full px-2 text-xs font-bold '+colors[verdict]} value={verdict} onChange={e=>change(e.target.value as Verdict)}>
                    {verdicts.map(key=><option key={key} value={key}>{verdictNames[key]}</option>)}
                  </select>
                </> : <>
                  <span className={colors.ungraded}>미채점</span>
                  {row.meta.review==='pending' && <button type="button" disabled={busy||draft!==null}
                    className="block min-h-10 text-xs text-primary"
                    onClick={()=>void save(()=>reviewBlock(row.attempt_id,row.item_id),'녹음을 확인했어요.')}>확인 완료로 표시</button>}
                </>}
              </td>
              <td data-label="녹음" className="p-2">{path?<button type="button" className="size-11 grid place-items-center" disabled={loading}
                onClick={()=>void playback.toggle(path)} aria-label={expected+(playing?' 녹음 일시정지':' 녹음 재생')}>
                <span className="size-8 rounded-full grid place-items-center text-sm bg-primary text-white">{loading?'…':playing?'Ⅱ':'▶'}</span>
              </button>:'—'}</td>
            </tr>;
          })}</tbody>
        </table></section>)}
      </div>
    </div>}
  </section>;
}
