import { useEffect, useState } from 'react';
import PortOne from '@portone/browser-sdk/v2';
import { supabase } from './supabase';
import type { SeatPlan } from '../components/HomeworkSeatBilling';

export const seatPaymentStatuses:Record<string,string>={applied:'자리 반영 완료',pending:'결제 확인 대기',needs_review:'운영자 확인 중',failed:'결제 미완료'};
export async function checkout(body:Record<string,unknown>) {
  const {data,error}=await supabase.functions.invoke('homework-seat-checkout',{body});
  if (error) {
    const detail=await error.context?.json?.().catch(()=>null);
    throw new Error(detail?.error??'결제 서버에 연결할 수 없습니다.');
  }
  return data;
}

export const teacherPrice = (tier?:string|null) => tier==='pro' ? 14900 : 9900;
export const teacherPages = (tier?:string|null) => tier==='pro' ? 200 : tier==='standard' ? 20 : 0;
export const seatMonthlyTotal = (plan:SeatPlan, students:number) =>
  teacherPrice(plan.tier)*(1+(plan.teacher_seats??0))+4900*students;
export type SeatKind = 'student'|'teacher';
export function seatPurchaseQuote(plan:SeatPlan, quantity:number, kind:SeatKind='student') {
  const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const day=(s:string)=>Date.parse(s+'T00:00:00Z')/86400000;
  const remaining=day(plan.period_end)-day(today);
  const days=day(plan.period_end)-day(plan.period_start);
  const rate=kind==='teacher'?teacherPrice(plan.tier):4900;
  const current=kind==='teacher'?(plan.teacher_seats??0):plan.seats;
  const total=Math.round(rate*quantity*remaining/days);
  const aiGrant=kind==='teacher'?Math.floor(teacherPages(plan.tier)*quantity*remaining/days):0;
  return {remaining,total,kind,aiGrant,nextTotal:seatMonthlyTotal(plan,plan.renewal_seats)+rate*quantity,
    available:!plan.awaiting_first_charge && (kind==='student' || !!plan.tier) && today>=plan.period_start && remaining>0 && Number.isInteger(quantity) && quantity>0 && current+quantity<=10000};
}

export async function purchaseSeats(plan:Pick<SeatPlan,'academy_id'|'period_end'>, quantity:number, quote:{total:number;nextTotal:number;kind?:SeatKind;aiGrant?:number},
  name:string, redirectUrl:string, studentId?:string, dispatchId?:string, roster?:{classId:string;expected:string[];ids:string[]}) {
  const order=await checkout({action:'open',roster,seatKind:quote.kind,aiGrant:quote.aiGrant,quantity,total:quote.total,nextTotal:quote.nextTotal,end:plan.period_end,studentId,dispatchId});
  if (order.total!==quote.total || order.quantity!==quantity || (order.seatKind??'student')!==(quote.kind??'student')) {
    throw new Error('결제 조건이 바뀌었습니다. 금액을 다시 확인해 주세요.');
  }
  if (dispatchId && order.dispatchId!==dispatchId) throw new Error('숙제와 결제 주문을 확인할 수 없습니다.');
  if (studentId && order.studentId!==studentId) throw new Error('학생의 자리 주문을 확인할 수 없습니다. 플랜 및 결제에서 주문을 확인해 주세요.');
  const result=await PortOne.requestPayment({storeId:order.storeId,channelKey:order.channelKey,paymentId:'hs_'+order.id,
    orderName:(quote.kind==='teacher'?'수업뚝딱 선생님 자리 ':'수업뚝딱 숙제 자리 ')+quantity+'개 · 잔여 기간 이용료',totalAmount:order.total,currency:'CURRENCY_KRW',payMethod:'CARD',
    customer:{customerId:plan.academy_id,fullName:name},noticeUrls:order.noticeUrl?[order.noticeUrl]:undefined,redirectUrl});
  const verified=await checkout({action:result?.code?'abandon':'verify',id:order.id});
  return verified.status as string;
}

// Mobile card screens navigate away. Confirm the persisted order with the same server path as the webhook.
export function useSeatPaymentReturn(academyId?:string) {
  const [result,setResult]=useState<{status:string}|null>(null);
  useEffect(()=>{
    const url=new URL(window.location.href);
    const id=url.searchParams.get('paymentId');
    if (!academyId || !id?.startsWith('hs_')) return;
    let active=true;
    void checkout({action:url.searchParams.get('code')?'abandon':'verify',id:id.slice(3)}).then(r=>{
      if (!active) return;
      setResult({status:r.status});
      for (const key of ['paymentId','code','message','pgCode','pgMessage','transactionType','txId']) url.searchParams.delete(key);
      window.history.replaceState(window.history.state,'',url);
    }).catch(()=>{if(active) setResult({status:'pending'});});
    return ()=>{active=false;};
  },[academyId]);
  return result;
}
