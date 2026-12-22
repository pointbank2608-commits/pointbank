import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchClasses, fetchStudentsOfClass } from '../lib/api';
import { useRenewalDiscount } from '../lib/referrals';
import { purchaseSeats, seatMonthlyTotal, seatPaymentStatuses, seatPurchaseQuote } from '../lib/seatCheckout';
import { supabase } from '../lib/supabase';
import type { ClassRow, Student } from '../lib/types';
import AccessibleDialog from './AccessibleDialog';
import type { SeatPlan } from './HomeworkSeatBilling';

type Snapshot = {ids:string[];plan:SeatPlan|null};
const won = (n:number) => n.toLocaleString('ko-KR')+'원';
const button = 'rounded-lg border border-outline-variant px-3 py-2 font-bold text-primary disabled:opacity-40';
export function useHomeworkRoster() {
  const {academy}=useAuth();
  const [state,setState]=useState<{aid:string;data:Snapshot|null}>();
  const [revision,setRevision]=useState(0);
  const reload=useCallback(()=>setRevision(v=>v+1),[]);
  useEffect(()=>{
    const aid=academy?.id;
    if (!aid) return;
    let active=true;
    void supabase.rpc('homework_roster_snapshot').then(({data,error})=>{
      if(active)setState({aid,data:error?null:data});
    });
    return ()=>{active=false;};
  },[academy?.id,revision]);
  return {snapshot:state?.aid===academy?.id?state?.data:undefined,reload};
}

export function RosterNotice() {
  const {academy,trial}=useAuth();
  return <p className="my-2 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
    <strong>숙제 발행 전 요금 안내</strong> · 출석부 등록은 무료입니다. 구독 시 숙제 학생부에 있는 학생만 월 4,900원씩 추가됩니다.
    {trial.active || !academy?.next_billing_at
      ? ' 지금은 숙제를 보내도 자동 결제되지 않습니다. 구독 신청 시 저장된 명단을 확인해 주세요.'
      : ' 이미 배정된 학생에게 다시 보내면 추가 비용이 없습니다. 새 자리 결제는 원장만 할 수 있습니다.'}
  </p>;
}

export default function HomeworkRoster({snapshot,reload,classId,onSaved}:ReturnType<typeof useHomeworkRoster> & {
  classId?:string;onSaved?:()=>void;
}) {
  const {academy,profile}=useAuth();
  const [editing,setEditing]=useState<Snapshot|null>(null);
  const [message,setMessage]=useState('');
  if (!academy) return null;
  return <section className="my-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-white p-4 text-sm text-deep-navy">
    <div><h2 className="font-bold">숙제 학생부 {snapshot && <span className="ml-1 text-primary">전 반 합계 {snapshot.ids.length}명</span>}</h2>
      <p className="mt-1">반별로 저장하면 다음 숙제에도 자동 선택됩니다. 출석부 등록과 수업·게임 이용에는 학생 추가 요금이 없습니다.</p>
      {message && <p role="status" className="font-bold text-primary">{message}</p>}
    </div>
    {snapshot===null ? <button type="button" className={button} onClick={reload}>명단 다시 불러오기</button>
      : profile?.role==='owner' && <button type="button" className={button} disabled={!snapshot}
        onClick={()=>{setEditing(snapshot??null);setMessage('');}}>반별 학생부 관리</button>}
    {editing && <Editor snapshot={editing} aid={academy.id} initial={classId} name={academy.name}
      close={msg=>{setEditing(null);reload();if(msg){setMessage(msg);onSaved?.();}}}/>}
  </section>;
}

function Editor({snapshot,aid,initial,name,close}:{snapshot:Snapshot;aid:string;initial?:string;name:string;close:(message?:string)=>void}) {
  const {ids,plan}=snapshot;
  const [classes,setClasses]=useState<ClassRow[]>();
  const [cid,setCid]=useState(initial??'');
  const [students,setStudents]=useState<Student[]>();
  const [selected,setSelected]=useState<string[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const discount=useRenewalDiscount(!!plan);
  useEffect(()=>{
    let live=true;
    void fetchClasses(aid).then(rows=>{
      if(!live)return;
      setClasses(rows);
      setCid(c=>rows.some(r=>r.id===c)?c:rows[0]?.id??'');
    }).catch(()=>{if(live)setError('반을 불러오지 못했습니다. 다시 열어 주세요.');});
    return ()=>{live=false;};
  },[aid]);
  useEffect(()=>{
    if(!cid)return;
    let live=true;
    void fetchStudentsOfClass(cid).then(rows=>{
      if(!live)return;
      setStudents(rows);
      setSelected(rows.filter(s=>ids.includes(s.id)).map(s=>s.id));
    }).catch(()=>{if(live)setError('학생 명단을 불러오지 못했습니다. 다시 열어 주세요.');});
    return ()=>{live=false;};
  },[cid,ids]);
  const inClass=new Set(students?.map(s=>s.id));
  const others=ids.filter(id=>!inClass.has(id));
  const desired=[...others,...selected].sort();
  const total=desired.length;
  const changed=!!students && (total!==ids.length || desired.some((id,i)=>ids[i]!==id));
  const extra=plan?Math.max(0,total-plan.seats):0;
  const next=plan?seatMonthlyTotal(plan,total):0;
  const quote=plan && extra?seatPurchaseQuote(plan,extra):null;
  const dismiss=()=>{if(!busy)close();};
  async function save(){
    if(!changed||busy)return;
    setBusy(true);setError('');
    try {
      if(plan && quote){
        const status=await purchaseSeats(plan,extra,{...quote,nextTotal:next},name,location.origin+'/settings/billing',
          undefined,undefined,{classId:cid,expected:ids,ids:desired});
        if(status!=='applied'){setError((seatPaymentStatuses[status]??'주문 확인 중')+' · 플랜 및 결제에서 확인해 주세요.');return;}
      } else {
        const {error:failure}=await supabase.rpc('save_homework_roster',{
          p_class:cid,p_expected:ids,p_ids:desired,p_end:plan?.period_end??null,p_next_total:next,
        });
        if(failure)throw new Error(failure.message==='pending_checkout'?'확인 중인 주문이 있습니다. 플랜 및 결제에서 확인해 주세요.':'학생부나 결제 조건이 변경되었습니다. 닫고 다시 확인해 주세요.');
      }
      close('학생부를 저장했습니다. 전 반 합계 '+total+'명');
    } catch(e){setError(e instanceof Error?e.message:'저장하지 못했습니다.');}
    finally{setBusy(false);}
  }
  return <AccessibleDialog label="숙제 학생부 관리" onClose={dismiss}>
    <div className="w-full space-y-4 p-5 text-sm text-deep-navy">
      <header className="flex items-center justify-between"><h2 className="text-lg font-bold">숙제 학생부 관리</h2>
        <button type="button" onClick={dismiss} disabled={busy}>닫기</button></header>
      <div className="flex items-center gap-3">
        <select aria-label="관리할 반" className="min-w-0 flex-1 rounded-lg border p-2" value={cid} disabled={busy||changed} onChange={e=>{setStudents(undefined);setCid(e.target.value);setError('');}}>
          {classes?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className={button} type="button" disabled={busy||!students?.length} onClick={()=>setSelected(selected.length===students?.length?[]:students?.map(s=>s.id)??[])}>
          {selected.length===students?.length?'이 반 전체 빼기':'이 반 전체 추가'}</button>
      </div>
      <p>이 반 <b>{selected.length}명</b> + 다른 반 {others.length}명 · 학원 전체 <b>{ids.length} → {total}명</b></p>
      <div className="grid max-h-[30dvh] grid-cols-2 gap-2 overflow-y-auto">
        {classes?.length===0||students?.length===0?<p className="col-span-2">먼저 출석부에 학생을 등록해 주세요.</p>:!students&&!error?'불러오는 중…':students?.map(s=>{
          const included=selected.includes(s.id);
          return <button type="button" key={s.id} disabled={busy} aria-pressed={included}
            className={'flex items-center justify-between gap-2 rounded-lg border p-3 '+(included?'border-primary bg-blue-50 font-bold text-primary':'border-outline-variant')}
            onClick={()=>setSelected(included?selected.filter(id=>id!==s.id):[...selected,s.id])}>
            <span className="break-all">{s.name}</span><span className="shrink-0 text-xs">{included?'✓ 선택됨 · 빼기':'＋ 추가'}</span></button>;
        })}
      </div>
      <div className="space-y-1 rounded-xl bg-surface-container-low p-3 leading-6" aria-live="polite">
        <p className="font-bold">숙제 학생 {total}명 × 월 4,900원 = {won(total*4900)}</p>
        {plan ? <>
          <p>이번 기간 {plan.seats}자리 · {extra?'추가 '+extra+'자리':'남는 자리 '+(plan.seats-total)+'개'}</p>
          <p>오늘 추가 결제 <b>{won(quote?.total??0)}</b> · {plan.period_end} 예정액 <b>{won(next-discount)}</b></p>
          {discount>0 && <p>추천 적립금 {won(discount)} 할인 반영</p>}
          <p>남는 자리는 이번 기간에 재사용할 수 있고 다음 결제부터 제외됩니다. 추가분은 남은 일수만큼 결제합니다.</p>
          {quote&&!quote.available&&<p>첫 결제가 끝난 후 유효한 결제 기간에 추가할 수 있습니다.</p>}
        </> : <p>지금은 결제되지 않습니다. 구독 신청 시 위 금액이 기본료에 더해집니다.</p>}
        <p>직접 빼거나 퇴원 처리할 때까지 유지됩니다. 학생부에서 빼도 출석부와 기존 숙제 기록은 유지됩니다.</p>
      </div>
      {error&&<p role="alert" className="text-error">{error}</p>}
      <button type="button" disabled={busy||!changed||!!(quote&&!quote.available)} onClick={()=>void save()}
        className="w-full rounded-xl bg-primary py-3 font-bold text-white disabled:opacity-40">
        {busy?'처리 중…':quote?won(quote.total)+' 결제하고 학생부 저장':'이 반 학생부 저장'}</button>
    </div>
  </AccessibleDialog>;
}
