import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminQuery } from '../../lib/adminOps';
import { supabase } from '../../lib/supabase';
import { DataState } from './AdminUi';

const kinds = [
  ['scan','교재 스캔','Textbook scans'],['topic','주제로 자료 생성','Topic generation'],
  ['worksheet','워크시트 추출','Worksheet extraction'],['teaching','수업·교재 생성','Lesson and workbook generation'],
  ['grammar','사진 문법','Photo grammar'],['video_words','영상 단어장','Video word lists'],['shadow','영상 대사표','Shadowing scripts'],
] as const;
type Row={academy_id:string|null;academy_name:string|null;academies:number;jobs:number;failed:number;pages:number;
  delivered:number;calls:number;unknown_cost:number;input_tokens:number;cached_tokens:number;output_tokens:number;known_usd:number};

export default function AdminMaterialUsage() {
  const en=useTranslation().i18n.language.startsWith('en');
  const [kind,setKind]=useState('scan'),[offset,setOffset]=useState(0),[exchange,setExchange]=useState('1400');
  const fx=Number(exchange), valid=Number.isFinite(fx) && fx>0;
  const won=(n:number)=>Math.round(n).toLocaleString('ko-KR')+'원';
  const report=useAdminQuery(async()=>{
    const {data,error}=await supabase.rpc('admin_material_ai_usage',{p_kind:kind,p_offset:offset});
    if(error)throw error;
    return data as Row[];
  },[kind,offset]);
  return <section className="space-y-3 rounded-xl border border-outline-variant bg-white p-4">
    <h2 className="text-xl font-bold">{en?'Academy AI usage · last 30 days':'학원별 AI 사용량·원가 · 최근 30일'}</h2>
    <div className="flex flex-wrap items-center gap-4">
      <label>{en?'Feature':'기능'} <select value={kind} onChange={e=>{setKind(e.target.value);setOffset(0);}} className="border p-1">
        {kinds.map(([value,ko,eng])=><option key={value} value={value}>{en?eng:ko}</option>)}</select></label>
      <label>{en?'KRW per USD (estimate)':'계산용 환율(원/달러)'} <input type="number" min="1" value={exchange}
        onChange={e=>setExchange(e.target.value)} className="w-24 border p-1"/></label>
      <button className="underline" onClick={report.reload}>{en?'Refresh':'새로고침'}</button>
    </div>
    <DataState state={report} empty={en?'No usage recorded yet.':'아직 기록된 사용량이 없습니다.'} isEmpty={rows=>!rows[0]?.jobs}>
      {rows=>{
        const total=rows[0];
        const per100=(r:Row)=>r.delivered && !r.unknown_cost && valid ? 100*Number(r.known_usd)*fx/r.delivered : null;
        const unit=per100(total);
        return <>
          <p>{en?'Requests':'요청'} {total.jobs} · {en?'Failed or empty':'실패·빈 결과'} {total.failed} · {en?'Model calls':'모델 호출'} {total.calls}
            {' · '}{en?'Calls with unknown cost':'비용 미확인 호출'} {total.unknown_cost}</p>
          <p>{en?'Input tokens':'입력 토큰'} {total.input_tokens.toLocaleString()} ({en?'cached':'캐시'} {total.cached_tokens.toLocaleString()})
            {' · '}{en?'Output tokens':'출력 토큰'} {total.output_tokens.toLocaleString()}</p>
          {kind==='scan'&&<p className="rounded bg-surface-container-low p-3">{en?'API cost per 100 usable pages':'결과가 나온 100쪽당 API 원가'} <strong>{unit===null?'—':won(unit)}</strong>
            {' · '}{en?'Proposed price':'검토 중인 판매가'} 4,900원
            {unit!==null && <> · {en?'Before fees and tax':'세금·수수료 등 차감 전 차액'} {won(4900-unit)}</>}</p>}
          <p className="text-sm">{en?'Based on reported tokens and standard provider rates. Scan cost includes failed attempts. A page that produced both words and sentences counts once.':'공급사가 기록한 토큰과 표준 단가로 추산합니다. 스캔 원가에는 실패한 요청도 포함하며, 같은 쪽에서 단어와 문장이 함께 나와도 결과는 1쪽입니다.'}</p>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>
            {(en?['Academy','Requests','Input pages','Pages with lists','Known API cost','Unknown calls']:['학원','요청','입력 쪽','목록이 나온 쪽','확인된 API 원가','비용 미확인 호출']).map(h=><th className="p-2" key={h}>{h}</th>)}
          </tr></thead><tbody>{rows.map(r=><tr key={r.academy_id??'total'} className="border-t">
            <th className="p-2">{r.academy_name??(en?'All academies':'전체 학원')}</th><td>{r.jobs}</td><td>{r.pages}</td><td>{kind==='scan'?r.delivered:'—'}</td>
            <td>${Number(r.known_usd).toFixed(5)}{valid?' · '+won(Number(r.known_usd)*fx):''}</td><td>{r.unknown_cost}</td>
          </tr>)}</tbody></table></div>
          {total.academies>50&&<div className="flex gap-3"><button disabled={!offset} onClick={()=>setOffset(offset-50)}>{en?'Previous':'이전'}</button>
            <span>{offset+1}–{Math.min(offset+50,total.academies)} / {total.academies}</span>
            <button disabled={offset+50>=total.academies} onClick={()=>setOffset(offset+50)}>{en?'Next':'다음'}</button></div>}
        </>;
      }}
    </DataState>
  </section>;
}
