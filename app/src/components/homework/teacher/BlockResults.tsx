import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { HINT_NAMES } from "../../../lib/homework/spellingHints";
import {
  blockResults,
  reviewBlock,
  type BlockResult,
} from "../../../lib/homework/blockApi";
import './teacher-results.css';

/** 활동별 결과(학생 × 활동)를 15초마다 읽는다. 화면이 보일 때만 */
export function useBlockRows(assignmentId: string) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const [rows, setRows] = useState<BlockResult[]>([]);
  const [error, setError] = useState("");
  const request = useRef(0);
  const load = useCallback(async () => {
    const current = ++request.current;
    try {
      const data = await blockResults(assignmentId);
      if (current !== request.current) return;
      setRows(data);
      setError("");
    } catch {
      if (current === request.current) setError(en ? "Could not load the results." : "학생별 결과를 불러오지 못했어요.");
    }
  }, [assignmentId, en]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 15000);
    return () => {request.current++; clearInterval(timer);};
  }, [load]);
  return { rows, error, setError, load };
}

/** 반 전체 피드백: 교사 확인 필요 개수 · 활동 방식별 평균(낮은 것부터) */
export function ClassMethods({ rows, material = false }: { rows: BlockResult[]; material?: boolean }) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const { methods, pending } = useMemo(() => {
    const acc = new Map<string, { ok: number; total: number }>();
    for (const r of rows) {
      if (!(r.total > 0 && r.answered > 0)) continue;
      const a = acc.get(r.title) ?? { ok: 0, total: 0 };
      a.ok += r.first_correct;
      a.total += r.total;
      acc.set(r.title, a);
    }
    const methods = [...acc.entries()].map(([title, a]) => ({ title, pct: Math.round((100 * a.ok) / a.total) })).sort((x, y) => x.pct - y.pct);
    return { methods, pending: rows.filter((r) => r.meta.review === "pending").length };
  }, [rows]);
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      {pending > 0 && (
        <p className="rounded-lg bg-warm-yellow/30 px-3 py-2 text-sm font-bold text-deep-navy">
          {material
            ? (en ? `${pending} submissions need your review` : `교사 확인이 필요한 제출물 ${pending}개`)
            : (en ? `${pending} activities need your review` : `교사 확인이 필요한 활동 ${pending}개`)}
        </p>
      )}
      {methods.length > 0 && (
        <div className="space-y-1">
          <div className="text-sm font-bold text-on-surface-variant">{en ? "Average by learning activity" : "일반 학습 활동별 평균"}</div>
          <div className="flex flex-wrap gap-1.5">
            {methods.map((m) => (
              <span key={m.title} className={`rounded-full px-3 py-1 text-sm ${m.pct < 50 ? "bg-error-container/70 font-bold text-on-error-container" : m.pct < 70 ? "bg-orange-100 text-orange-900" : "bg-surface-container-high text-on-surface"}`}>
                {m.title} <b>{m.pct}%</b>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Match the student's activityGroups identity before combining the recording rows for display.
export function resultGroups(rows:BlockResult[]) {
  const groups=new Map<string,BlockResult[]>();
  for(const row of [...rows].sort((a,b)=>(a.position??0)-(b.position??0))) {
    const key=row.group_key ?? row.item_id;
    const group=groups.get(key) ?? [];
    group.push(row);
    groups.set(key,group);
  }
  const all=[...groups.values()];
  const speaking=(group:BlockResult[])=>group.some(r=>r.meta.recording ||
    (r.requires_recording && !['material:learn','material:sceneWords'].includes(r.method??'')));
  return {
    completed:all.filter(group=>group.every(r=>r.finished)).length,
    total:all.length,
    activities:all.filter(group=>!speaking(group)),
    recordings:all.filter(speaking).flat(),
  };
}

function answerText(row:NonNullable<BlockResult['mistakes']>[number]) {
  if(!row.response) return '기록 없음';
  if(row.joiner==null) return row.response;
  try {
    const tokens=JSON.parse(row.response);
    if(Array.isArray(tokens) && tokens.every(t=>typeof t==='string')) return tokens.join(row.joiner);
  } catch { /* Older entries may contain literal text. */ }
  return row.response;
}

const icons:Record<string,string>={
  learn:'menu_book',listen:'headphones',spell:'edit',write:'edit_note',choice:'check_box',
  watch:'play_circle',order:'format_list_numbered',sceneWords:'menu_book',
};
export function ActivityResult({group,showSource,onReviewed,onError}:{
  group:BlockResult[];showSource:boolean;onReviewed:()=>void;onError:(msg:string)=>void;
}) {
  const [open,setOpen]=useState(false);
  const first=group[0];
  const done=group.every(r=>r.finished);
  const total=group.reduce((n,r)=>n+(r.total??0),0);
  const correct=group.reduce((n,r)=>n+r.first_correct,0);
  const mistakes=group.flatMap(r=>r.mistakes??[]);
  const en=useTranslation().i18n.language.startsWith('en');
  const choice=first.method==='material:choice' && typeof first.auto_review==='boolean';
  const reviewing=choice && first.auto_review && mistakes.some(m=>m.review?.correct==null);
  const successes=mistakes.filter(m=>m.review?.correct).length;
  const details=group.filter(r=>r.meta.response || r.meta.review==='pending' || r.spelling_hints?.questions.some(q=>q.used>0));
  const expandable=!!(mistakes.length || details.length);
  const pending=group.some(r=>r.meta.review==='pending');
  const row=<>
    <span className="flex min-w-0 items-center gap-2 font-bold [overflow-wrap:anywhere]">
      <span className="material-symbols-outlined text-primary" aria-hidden>{icons[first.method?.split(':')[1]??'']??'assignment'}</span>
      <span>{first.title}{showSource && first.material_name && <small className="block font-normal">{first.material_name}</small>}</span>
    </span>
    <span className={'font-bold '+(!done?'text-slate-500':pending?'text-amber-800':'text-emerald-700')}>
      {reviewing?(en?'Reviewing':'복습 진행 중'):!done?'미완료':total?Math.round(100*correct/total)+'점':pending?'확인 필요':'✓ 완료'}
    </span>
    {expandable && <span className="material-symbols-outlined" aria-hidden>{open?'expand_less':'expand_more'}</span>}
  </>;
  const style="grid w-full grid-cols-[minmax(0,1fr)_30%_1.5rem] items-center gap-1 px-3 py-2 text-left";
  return <div>
    {expandable ? <button type="button" className={style+' hover:bg-sky-50'} aria-expanded={open} onClick={()=>setOpen(!open)}>{row}</button>
      : <div className={style}>{row}</div>}
    {open && expandable && <div className="space-y-2 bg-slate-50 p-2 text-sm [overflow-wrap:anywhere]">
      {choice && !!mistakes.length && <>
        <strong>{en?'Missed word review':'틀린 단어 복습 결과'}</strong>
        <p>{!first.auto_review?(en?'Review off':'자동 복습 미사용'):en?successes+' of '+mistakes.length+' correct':mistakes.length+'개 중 '+successes+'개 성공'}</p>
        <table className="w-full table-fixed text-left">
          <thead><tr>{(en?['Word','Meaning','Review']:['단어','한글 뜻','복습 결과']).map(label=><th key={label} className="p-2">{label}</th>)}</tr></thead>
          <tbody>{mistakes.map((m,index)=>{
            const ok=m.review?.correct;
            return <tr key={index} className="border-t border-slate-200"><td className="p-2">{m.prompt}</td><td>{m.answer}</td>
              <td className={ok==null?'text-slate-600':ok?'text-emerald-700':'text-red-700'}>{!first.auto_review?(en?'Off':'미사용'):ok==null?(en?'Pending':'미완료'):ok?(en?'Correct':'정답'):(en?'Incorrect':'오답')}</td>
            </tr>;
          })}</tbody>
        </table>
      </>}
      {!choice && mistakes.length>0 && <table className="w-full table-fixed text-left" aria-label={first.title+' 오답'}>
        <thead><tr>{['문제','학생의 답','정답'].map(h=><th className="p-2" key={h}>{h}</th>)}</tr></thead>
        <tbody>{mistakes.map((m,index)=><tr key={index} className="border-t border-slate-200">
          <td className="p-2">{m.prompt||'—'}</td><td className="p-2 text-red-800">{answerText(m)}</td>
          <td className="p-2 text-emerald-800">{m.answer||'—'}</td>
        </tr>)}</tbody>
      </table>}
      {details.map(r=><div key={r.item_id} className="space-y-1">
        {r.meta.response && <p className="whitespace-pre-wrap">{r.meta.response}</p>}
        {r.spelling_hints?.questions.some(q=>q.used>0) && <details><summary className="cursor-pointer">철자 힌트 기록 · {HINT_NAMES[r.spelling_hints.allowed][0]}</summary>
          {r.spelling_hints.questions.map(q=><p key={q.index}>{q.index}. {q.prompt} {q.word} · 허용 {HINT_NAMES[q.allowed][0]} · 사용 {HINT_NAMES[q.used][0]}</p>)}
        </details>}
        {r.meta.review==='pending' && <button type="button" className="rounded-lg border bg-white p-2" onClick={()=>
          void reviewBlock(r.attempt_id,r.item_id).then(onReviewed).catch(()=>onError('확인 저장 실패'))}>확인 완료로 표시</button>}
      </div>)}
    </div>}
  </div>;
}
