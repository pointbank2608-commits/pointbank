import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortOne from '@portone/browser-sdk/v2';
import { supabase } from '../lib/supabase';
import HomeworkSeatGuide from './HomeworkSeatGuide';

export interface SeatPlan { academy_id:string; seats:number; renewal_seats:number; period_start:string; period_end:string; reviewer:boolean }
export function useSeatPlan(academyId?:string) {
  const [plan,setPlan]=useState<SeatPlan|null>(null);
  const [error,setError]=useState(false);
  const [loaded,setLoaded]=useState('');
  const [version,setVersion]=useState(0);
  useEffect(()=>{
    if (!academyId) return;
    let current=true;
    void supabase.from('homework_seat_plans').select('*').eq('academy_id',academyId).maybeSingle().then(result=>{
      if (current) { setPlan(result.data); setError(!!result.error); setLoaded(academyId); }
    });
    return ()=>{current=false;};
  },[academyId,version]);
  return {plan:plan?.academy_id===academyId?plan:null,loading:!!academyId && loaded!==academyId,error,
    reload:()=>setVersion(v=>v+1)};
}
const won=(n:number)=>n.toLocaleString('ko-KR')+'원';
const day=(s:string)=>Date.parse(s+'T00:00:00Z')/86400000;
const button='rounded-lg border px-4 py-2 font-semibold disabled:opacity-50';
interface Order {id:string; status:string; total:number; quantity:number}
const statuses:Record<string,string>={applied:'자리 반영 완료',pending:'결제 확인 대기',needs_review:'운영자 확인 중',failed:'결제 미완료'};
async function checkout(body:Record<string,unknown>) {
  const {data,error}=await supabase.functions.invoke('homework-seat-checkout',{body});
  if (error) {
    const detail=await error.context?.json?.().catch(()=>null);
    throw new Error(detail?.error??'결제 서버에 연결할 수 없습니다.');
  }
  return data;
}
export default function HomeworkSeatBilling({plan,reload,name}:{plan:SeatPlan; reload:()=>void; name:string}) {
  const [quantity,setQuantity]=useState(1);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [orders,setOrders]=useState<Order[]>([]);
  const [students,setStudents]=useState<{id:string;name:string}[]>([]);
  const [assigned,setAssigned]=useState<Record<string,number>>({});
  const [nextSeats,setNextSeats]=useState(plan.renewal_seats);
  const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const remaining=day(plan.period_end)-day(today);
  const total=Math.round(4900*quantity*remaining/(day(plan.period_end)-day(plan.period_start)));
  const nextTotal=9900+4900*(plan.renewal_seats+quantity);
  const pending=orders.find(o=>o.status==='pending');
  const slots=Object.values(assigned);
  const continuing=slots.filter(slot=>slot<=plan.renewal_seats).length;
  const onlyThisPeriod=continuing>=plan.renewal_seats;
  const load=useCallback(async()=>{
    const [o,s,a]=await Promise.all([
      supabase.from('homework_seat_orders').select('id,status,total,quantity').eq('academy_id',plan.academy_id).order('created_at',{ascending:false}).limit(20),
      supabase.from('students').select('id,name').eq('academy_id',plan.academy_id).is('archived_at',null).order('name'),
      supabase.from('homework_seat_students').select('student_id,slot').eq('academy_id',plan.academy_id),
    ]);
    if (o.error || s.error || a.error) throw new Error('자리와 주문 내역을 불러올 수 없습니다.');
    setOrders(o.data);setStudents(s.data);setAssigned(Object.fromEntries(a.data.map(r=>[r.student_id,r.slot])));
  },[plan.academy_id]);
  useEffect(()=>{void load().catch(e=>setMessage(e.message));},[load]);
  useEffect(()=>{setNextSeats(plan.renewal_seats);},[plan.renewal_seats]);
  useEffect(()=>{
    const url=new URL(window.location.href);
    const id=url.searchParams.get('paymentId');
    if (!id?.startsWith('hs_')) return;
    void checkout({action:'verify',id:id.slice(3)}).then(async r=>{
      setMessage(statuses[r.status]); url.searchParams.delete('paymentId');window.history.replaceState(null,'',url);
      await load();reload();
    }).catch(e=>setMessage(e.message));
  },[load]); // A redirect is consumed once on return from the card screen.
  async function act(work:()=>Promise<string>) {
    if (busy) return;
    setBusy(true);
    try { setMessage(await work()); }
    catch(e) { setMessage(e instanceof Error?e.message:'요청을 처리할 수 없습니다.'); }
    finally { setBusy(false); reload(); await load().catch(e=>setMessage(e.message)); }
  }
  async function pay() {
    const order=await checkout({action:'open',quantity,total,nextTotal,end:plan.period_end});
    const result=await PortOne.requestPayment({storeId:order.storeId,channelKey:order.channelKey,paymentId:'hs_'+order.id,
      orderName:'수업뚝딱 숙제 자리 '+quantity+'개 · 잔여 기간 이용료',totalAmount:order.total,currency:'CURRENCY_KRW',payMethod:'CARD',
      customer:{customerId:plan.academy_id,fullName:name},noticeUrls:order.noticeUrl?[order.noticeUrl]:undefined,redirectUrl:location.origin+'/settings/billing'});
    const verified=await checkout({action:result?.code?'abandon':'verify',id:order.id});
    return statuses[verified.status]??'결제 확인 중';
  }
  async function manage(action:string,student:string|null=null,count:number|null=null) {
    const {error}=await supabase.rpc('manage_homework_seats',{p_action:action,p_student:student,p_count:count});
    if (error) throw new Error('배정된 자리 수와 진행 중인 주문을 확인해 주세요.');
    return '변경을 저장했습니다.';
  }
  return <main className="mx-auto max-w-2xl space-y-5">
    <Link to="/settings" className="text-primary underline">설정으로</Link>
    <section className="space-y-3 rounded-xl bg-white p-5 shadow-card">
      <h1 className="text-xl font-bold">플랜 및 결제 · 유료 숙제 자리</h1>
      {plan.reviewer && <p>심사용 학원입니다. 표시된 다음 정기결제 금액은 예시이며 이 계정에는 정기결제 카드가 등록되어 있지 않습니다.</p>}
      <p>월 기본료 {won(9900)} · 숙제 자리당 월 {won(4900)} (부가세 포함)</p>
      <p>현재 {plan.seats}자리 · 다음 결제일 {plan.period_end} · 예정액 {won(9900+4900*plan.renewal_seats)}</p>
      <p>학생 명단 등록과 자리 교체는 무료입니다. 월중에 자리를 추가하면 오늘부터 다음 결제일 전날까지의 이용료를 카드로 결제합니다.</p>
      <label>추가할 자리 수 <input className="w-20 rounded border p-1" type="number" min={1} max={10000-plan.seats} value={quantity || ''} onChange={e=>setQuantity(Number(e.target.value))}/></label>
      {remaining>0 && quantity>0 && <p>오늘 {won(total)} · 남은 {remaining}일 · 추가 후 다음 결제 예정액 {won(nextTotal)}</p>}
      <button className={button} disabled={busy || !!pending || remaining<=0 || !Number.isInteger(quantity) || quantity<1 || quantity+plan.seats>10000} onClick={()=>void act(pay)}>금액에 동의하고 카드 일반결제</button>
      <p><Link to="/products/homework-seat" className="underline">숙제 자리 추가 이용권 상세</Link> · <Link to="/terms" className="underline">이용약관</Link> · <Link to="/refund-policy" className="underline">취소·환불 안내</Link></p>
    </section>
    <HomeworkSeatGuide />
    {pending && <section className="space-x-2 rounded-xl bg-white p-4"><p>확인 중인 주문 · {won(pending.total)}</p>
      {(['verify','abandon'] as const).map(action=><button className={button} key={action} disabled={busy} onClick={()=>void act(async()=>statuses[(await checkout({action,id:pending.id})).status])}>{action==='verify'?'결제 결과 확인':'미결제 주문 닫기'}</button>)}</section>}
    <section className="space-y-3 rounded-xl bg-white p-5 shadow-card"><h2 className="font-bold">학생 자리 배정</h2>
      {students.map(s=><div className="flex items-center justify-between" key={s.id}>{s.name}
        {assigned[s.id] && <span>{assigned[s.id]}번 자리 · {assigned[s.id]>plan.renewal_seats?'이번 기간까지':'다음 기간 유지'}</span>}
        <button className={button} disabled={busy || (!assigned[s.id] && Object.keys(assigned).length>=plan.seats)}
        onClick={()=>void act(()=>manage(assigned[s.id]?'release':onlyThisPeriod?'assign_period':'assign',s.id))}>{assigned[s.id]?'자리 비우기':onlyThisPeriod?'이번 기간만 배정':'자리 배정'}</button></div>)}
      <label>다음 기간에 유지할 자리 <input className="w-20 rounded border" type="number" min={continuing} max={plan.seats} value={nextSeats} onChange={e=>setNextSeats(Number(e.target.value))}/></label>
      {nextSeats<continuing && <p role="alert">다음 기간에도 숙제를 받을 학생 {continuing}명의 자리는 유지해야 합니다.</p>}
      <p>다음 결제 예정액 {won(9900+4900*nextSeats)} · 감소는 다음 결제일부터 적용됩니다.</p>
      <button className={button} disabled={busy || !!pending || nextSeats===plan.renewal_seats || !Number.isInteger(nextSeats) || nextSeats<continuing || nextSeats>plan.seats} onClick={()=>void act(()=>manage('renewal',null,nextSeats))}>다음 기간 자리 수 저장</button>
    </section>
    <p role="status">{message}</p>
    {!!orders.length && <section><h2 className="font-bold">최근 일반결제 주문</h2>{orders.map(o=><div key={o.id} className="py-1">
      <p>{o.quantity}자리 · {won(o.total)} · {statuses[o.status]}</p>
      <p className="break-all text-sm text-on-surface-variant">주문번호 hs_{o.id}</p>
    </div>)}</section>}
  </main>;
}
