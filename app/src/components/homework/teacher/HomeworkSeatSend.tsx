import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../../lib/supabase';
import { useRenewalDiscount } from '../../../lib/referrals';
import { purchaseSeats, useSeatPaymentReturn } from '../../../lib/seatCheckout';
import { assignDraft } from '../../../lib/homework/blockApi';
import type { HomeworkDraft } from '../../../lib/homework/blocks';
import AccessibleDialog from '../../AccessibleDialog';

type Assignment = {id:string;code:string};
type Quote = {id:string;title:string;state:string;count:number;held:number;free:number;needed:number;
  restore?:boolean;end:string;todayTotal:number|null;nextTotal:number};
type Entry = {id:string;title:string;class_name:string;author_name:string;state:string;mine:boolean};
type Send = (classId:string,draft:HomeworkDraft,ids:string[]|null,due:string,request:string,allIds:string[])=>Promise<Assignment|null>;
const SendContext=createContext<Send>(assignDraft);
export const useHomeworkSeatSend=()=>useContext(SendContext);

async function action(name:string,id:string,params:Record<string,unknown>={}) {
  const {data,error}=await supabase.rpc('hw_send_with_seats',{p_action:name,p_id:id,...params});
  if(error) throw error;
  return data as Quote | {result:Assignment} | null;
}

export function HomeworkSeatSendProvider({academyId,academyName,owner,children,onSent}:{
  academyId:string;academyName:string;owner:boolean;children:ReactNode;onSent:()=>void;
}) {
  const en=useTranslation().i18n.language.startsWith('en');
  const [entries,setEntries]=useState<Entry[]>([]),[quote,setQuote]=useState<Quote|null>(null);
  const discount=useRenewalDiscount(owner && !!quote);
  const [busy,setBusy]=useState(false),[paying,setPaying]=useState(false),[message,setMessage]=useState('');
  const callback=useRef<((result:Assignment|null)=>void)|null>(null);
  const locking=useRef(false);
  const [returnedId]=useState(()=>new URL(location.href).searchParams.get('homeworkSend'));
  const returned=useSeatPaymentReturn(academyId);
  const load=useCallback(async()=>{
    const {data,error}=await supabase.rpc('hw_seat_dispatch_inbox');
    if (!error) setEntries(data??[]);
  },[]);
  useEffect(()=>{void load();window.addEventListener('focus',load);return ()=>window.removeEventListener('focus',load);},[load]);
  const failed=(e:unknown)=>{
    const code=(e as {message?:string})?.message;
    if(code==='roster_changed') return en?'The class roster has changed. Review the recipients.':'학생 명단이 바뀌었습니다. 받을 학생을 다시 확인해 주세요.';
    if(code==='pending_checkout') return en?'Check the pending order in Plan and billing.':'플랜 및 결제에서 진행 중인 주문을 확인해 주세요.';
    return code || (en?'Please try again.':'잠시 후 다시 시도해 주세요.');
  };
  const done=(result:Assignment|null)=>{
    const cb=callback.current;callback.current=null;setQuote(null);
    if(cb) cb(result); else if(result) onSent();
    void load();
  };
  useEffect(()=>{
    if(!returnedId||!returned) return;
    let active=true;
    async function resume(){
      if(returned?.status!=='applied'){
        if(active) setMessage(en?'Check the payment status before sending.':'플랜 및 결제에서 결제 상태를 확인한 뒤 저장된 숙제를 열어 주세요.');
        return;
      }
      try {
        const res=await action('finish_paid',returnedId!);
        if(!active)return;
        const url=new URL(location.href);url.searchParams.delete('homeworkSend');history.replaceState(history.state,'',url);
        setMessage(res&&'result' in res?(en?'Homework sent.':'숙제를 보냈습니다.'):(en?'Seats assigned.':'요청한 학생에게 자리를 배정했습니다.'));
        void load();onSent();
      }catch(e){if(active)setMessage(failed(e));}
    }
    void resume();return ()=>{active=false;};
  },[returnedId,returned,load,onSent,en]);

  const send:Send=async(classId,draft,ids,due,id,allIds)=>{
    const res=await action('prepare',id,{p_class:classId,p_draft:draft,p_students:ids??allIds,p_due:due?new Date(due).toISOString():null});
    if(!res)return assignDraft(classId,draft,ids,due,id);
    if('result' in res)return res.result;
    setMessage('');setQuote(res);
    return new Promise(resolve=>{callback.current=resolve;});
  };
  async function submit(){
    if(!quote||locking.current)return;
    locking.current=true;setBusy(true);setMessage('');
    try{
      if(!owner && (quote.needed || quote.restore)){
        await action('request',quote.id);setMessage(en?'Request sent. Your homework is saved.':'원장에게 자리 추가를 요청했습니다. 숙제와 받는 학생을 저장했습니다.');done(null);return;
      }
      const approving=entries.some(e=>e.id===quote.id&&!e.mine);
      let operation=approving?'approve':'send';
      if(quote.needed){
        if(!owner||quote.todayTotal===null)return;
        setPaying(true);
        const url=new URL('/homework',location.origin);url.searchParams.set('homeworkSend',quote.id);
        const status=await purchaseSeats({academy_id:academyId,period_end:quote.end},quote.needed,
          {total:quote.todayTotal,nextTotal:quote.nextTotal},academyName,url.href,undefined,quote.id);
        if(status!=='applied'){
          setMessage(status==='failed'?(en?'Payment was not completed.':'결제가 완료되지 않았습니다.'):(en?'Check the order in Plan and billing.':'플랜 및 결제에서 주문 상태를 확인해 주세요.'));return;
        }
        operation='finish_paid';
      }
      const res=await action(operation,quote.id);
      if(res && 'result' in res){setMessage(en?'Homework sent.':'숙제를 보냈습니다.');done(res.result);}
      else if(res?.state==='ready'){setMessage(en?'Seats assigned. The teacher can send the saved homework.':'자리를 배정했습니다. 선생님이 저장된 숙제를 보낼 수 있습니다.');done(null);}
      else if(res)setQuote(res);
    }catch(e){setMessage(failed(e));}finally{setBusy(false);setPaying(false);locking.current=false;}
  }
  async function open(entry:Entry){
    try{const res=await action('quote',entry.id);if(res && !('result' in res)){setQuote(res);setMessage('');}else void load();}
    catch(e){setMessage(failed(e));}
  }
  const approving=entries.some(e=>e.id===quote?.id&&!e.mine);
  const label=en?'Homework seats':'숙제 자리';
  return <SendContext.Provider value={send}>
    {entries.length>0 && <section className="rounded-xl border bg-white p-4"><h2 className="font-bold">{en?'Saved homework and seat requests':'저장한 숙제와 자리 요청'}</h2>
      {entries.map(e=><button key={e.id} disabled={!!quote||busy} className="block py-2 text-primary underline" onClick={()=>void open(e)}>
        {e.class_name} · {e.title} · {!e.mine && e.author_name+' · '}{e.state==='ready'?(en?'Ready to send':'보내기 가능'):e.state==='requested'?(en?'Seat request':'원장에게 자리 요청됨'):(en?'Continue':'이어서 보내기')}</button>)}</section>}
    {message&&!quote&&<p role="status">{message}</p>}
    {children}
    {paying&&<div className="fixed inset-0 z-40 grid place-items-center bg-black/20">
      <p role="status" className="rounded-xl bg-white p-4">{en?'Card payment in progress.':'카드 결제를 진행하고 있습니다.'}</p></div>}
    {quote&&!paying&&<AccessibleDialog label={label} onClose={()=>{if(!busy)done(null);}}>
      <section className="max-w-md space-y-3 p-5"><h2 className="font-bold">{quote.title}</h2>
        <p>{en?`Recipients ${quote.count} · Already seated ${quote.held} · Prepaid seats to use ${quote.free} · Additional seats ${quote.needed}`:
          `받을 학생 ${quote.count}명 · 이미 배정 ${quote.held}명 · 사용할 빈자리 ${quote.free}개 · 부족한 자리 ${quote.needed}개`}</p>
        {(quote.needed>0 || quote.restore) && <p className="rounded-lg bg-amber-50 p-3 font-bold text-amber-950">새로 배정한 학생은 숙제 학생부에 유지되며 다음 결제부터 1명당 월 4,900원이 추가됩니다. 이미 낸 자리 요금은 중복 결제되지 않습니다.</p>}
        {owner&&(quote.needed>0 || quote.restore)&&<><p>{en?'Due today':'오늘 결제할 차액'} <b>{quote.todayTotal?.toLocaleString('ko-KR')??'—'}원</b></p>
          <p>{en?'Next payment':'다음 결제'} {quote.end} · {(quote.nextTotal-discount).toLocaleString('ko-KR')}원
            {discount>0 && (en?' (includes ₩5,000 credit)':' (추천 적립금 5,000원 할인 반영)')}</p></>}
        <p>{en?'Your draft and recipient list are saved.':'작성한 숙제와 받을 학생 명단은 저장됩니다.'}</p>
        {message&&<p role="alert">{message} <Link to="/settings/billing">{en?'Plan and billing':'플랜 및 결제'}</Link></p>}
        <button disabled={busy} className="mr-3 rounded border p-2" onClick={()=>done(null)}>{en?'Close':'닫기'}</button>
        <button disabled={busy || (owner&&quote.needed>0&&quote.todayTotal===null)} className="rounded bg-primary p-2 text-white" data-tour={quote.needed || approving ? 'seat-review' : 'seat-send'} onClick={()=>void submit()}>
          {!owner && quote.restore ? '원장에게 자리 추가 요청' : quote.needed ? owner ? approving?(en?'Pay and approve seats':'결제하고 자리 요청 승인'):(en?'Pay and send':'결제하고 숙제 보내기'):(en?'Request seats from owner':'원장에게 자리 추가 요청')
            : approving?(en?'Assign free seats':'빈자리 배정'):(en?'Send homework':'숙제 보내기')}</button>
      </section></AccessibleDialog>}
  </SendContext.Provider>;
}
