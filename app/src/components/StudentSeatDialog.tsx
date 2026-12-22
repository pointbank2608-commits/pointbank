import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import AccessibleDialog from './AccessibleDialog';
import type { SeatPlan } from './HomeworkSeatBilling';
import { purchaseSeats, seatMonthlyTotal, seatPurchaseQuote } from '../lib/seatCheckout';
import { supabase } from '../lib/supabase';
import { useRenewalDiscount } from '../lib/referrals';

export type SeatSelection = { mode: 'withdraw' | 'assign'; id: string } | { mode: 'reduce' };
type RosterStudent = { id: string; name: string; className: string | null; slot: number | null };
type Roster = { plan: SeatPlan; students: RosterStudent[] };
const button = 'min-h-10 rounded-lg border px-4 py-2 font-semibold disabled:opacity-50';

export default function StudentSeatDialog({ academyId, academyName, classId, selection, onClose, onDone }: {
  academyId: string; academyName: string; classId: string; selection: SeatSelection; onClose: () => void; onDone: (message?:string) => void;
}) {
  const { t } = useTranslation();
  const [roster,setRoster] = useState<Roster | null>(null);
  const discount = useRenewalDiscount();
  const [version,setVersion] = useState(0);
  const [choice,setChoice] = useState<'keep' | 'transfer' | 'reduce'>('keep');
  const [target,setTarget] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const submitting = useRef(false);
  useEffect(() => {
    let active = true;
    void supabase.rpc('homework_seat_roster').then(({ data, error: failure }) => {
      if (!active) return;
      if (failure || data?.plan?.academy_id !== academyId) setError(t('seatRoster.loadFailed'));
      else {
        setRoster(data);
        if(data.plan.tier && selection.mode==='withdraw' && data.students.some((s:{id:string;slot:number|null})=>s.id===selection.id && s.slot!==null)) setChoice('reduce');
      }
    });
    return () => { active = false; };
  }, [academyId, version, t]);

  const plan = roster?.plan;
  const student = selection.mode === 'reduce' ? null : roster?.students.find(s => s.id === selection.id);
  const used = roster?.students.filter(s => s.slot !== null).length ?? 0;
  const continuing = plan ? roster!.students.filter(s => s.slot !== null && s.slot <= plan.renewal_seats).length : 0;
  const temporary = !!plan && continuing >= plan.renewal_seats;
  const transferable = roster?.students.filter(s => s.slot === null && s.id !== student?.id) ?? [];
  const willReduce = selection.mode === 'reduce' || (selection.mode === 'withdraw' && choice === 'reduce');
  const canReduce = !!plan && continuing < plan.renewal_seats;
  const purchase = !!plan && selection.mode==='assign' && !!student && student.slot===null && used>=plan.seats;
  const quote = plan && purchase ? seatPurchaseQuote(plan,1) : null;
  const nextCount = plan ? plan.renewal_seats + Number(purchase) - Number(willReduce && (canReduce || selection.mode==='withdraw')) : 0;
  const hasSeat = student?.slot != null;
  const canSubmit = !!plan && !error && (selection.mode === 'reduce' ? canReduce :
    !!student && (selection.mode === 'assign' ? !hasSeat && (used < plan.seats || !!quote?.available) :
      choice !== 'transfer' || !!target));
  const title = t(selection.mode === 'reduce' ? 'seatRoster.reduceTitle' :
    selection.mode === 'withdraw' ? 'seatRoster.withdraw' : purchase ? 'seatRoster.buy' : 'seatRoster.assign');
  async function submit() {
    if (!canSubmit || !plan || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (purchase && quote && student) {
        const returnUrl=new URL('/attendance',location.origin);
        returnUrl.searchParams.set('classId',classId);
        const status=await purchaseSeats(plan,1,quote,academyName,returnUrl.href,student.id);
        if (status==='applied') onDone(t('seatRoster.paidFor',{name:student.name}));
        else setError(t(status==='failed' ? 'seatRoster.paymentFailed' :
          status==='needs_review' ? 'seatRoster.review' : 'seatRoster.checkOrder'));
        return;
      }
      const action = selection.mode === 'withdraw' ? choice :
        selection.mode === 'reduce' ? 'reduce_empty' : temporary ? 'assign_period' : 'assign';
      const result = await supabase.rpc('change_roster_homework_seat', {
        p_academy: academyId, p_student: student?.id ?? null, p_action: action,
        p_target: action === 'transfer' ? target : null, p_expected_slot: student?.slot ?? null,
        p_expected_renewal: plan.renewal_seats, p_period_end: plan.period_end,
      });
      if (result.error) throw result.error;
      onDone();
    } catch (cause) {
      const message = (cause as {message?: string})?.message;
      setError(purchase && message ? message : t(message === 'pending_checkout' ? 'seatRoster.pending' : 'seatRoster.changed'));
    } finally { submitting.current = false; setBusy(false); }
  }
  // The card SDK mounts its own frame on document.body. A native modal above it
  // would make the frame inert until the payment it is waiting for finishes.
  if (purchase && busy) return <div className="fixed inset-0 z-40 grid place-items-center bg-black/20">
    <p role="status" className="rounded-xl bg-white px-5 py-3 shadow-card">{t('seatRoster.cardInProgress')}</p>
  </div>;
  return <AccessibleDialog label={title} onClose={() => { if (!busy) onClose(); }}>
    <div className="max-w-md space-y-4 p-5">
      <h2 className="text-xl font-bold">{student && student.name+' · '}{title}</h2>
      {!roster && !error && <p role="status">{t('common.loading')}</p>}
      {plan && <>
        <p>{t('seatRoster.capacity',{ used, total:plan.seats, free:Math.max(0,plan.seats-used) })}</p>
        {selection.mode !== 'reduce' && !student && <p>{t('seatRoster.inactive')}</p>}
        {selection.mode === 'assign' && student && <p>{hasSeat ? t('seatRoster.assigned') :
          purchase ? t('seatRoster.purchaseFor',{name:student.name}) :
          t(temporary ? 'seatRoster.periodOnly' : 'seatRoster.assignFree',{ date:plan.period_end })}</p>}
        {quote && <div className="space-y-1">
          {quote.available ? <p className="font-semibold">{t('seatRoster.today',{amount:quote.total.toLocaleString(),days:quote.remaining})}</p>
            : <p role="alert">{t('seatRoster.unavailable')}</p>}
          <Link className="text-primary underline" to="/settings/billing">{t('seatRoster.billing')}</Link>
        </div>}
        {selection.mode === 'withdraw' && student && <>
          <p>{t('seatRoster.archive')}</p>
          {hasSeat && <fieldset className="space-y-2">
            <legend className="font-semibold">{t('seatRoster.freed')}</legend>
            {(['keep','transfer','reduce'] as const).filter(a=>!plan.tier || a!=='keep').map(action => <label key={action} className="block">
              <input type="radio" name="departure" value={action} checked={choice===action} disabled={busy ||
                (action==='transfer' && !transferable.length) || (action==='reduce' && student.slot!>plan.renewal_seats)}
                onChange={() => setChoice(action)}/> {t('seatRoster.'+action)}
            </label>)}
            {choice==='transfer' && <select className="w-full rounded border p-2" aria-label={t('seatRoster.recipient')}
              value={target} onChange={e=>setTarget(e.target.value)} disabled={busy}>
              <option value="">{t('seatRoster.recipient')}</option>
              {transferable.map(s=><option value={s.id} key={s.id}>{s.name} · {s.className || t('seatRoster.noClass')}</option>)}
            </select>}
            {student.slot!>plan.renewal_seats && <p>{t('seatRoster.periodOnly',{date:plan.period_end})}</p>}
          </fieldset>}
        </>}
        {selection.mode==='reduce' && !canReduce && <p>{t('seatRoster.noEmptyRenewal')}</p>}
        {willReduce && (canReduce || selection.mode==='withdraw') && <p>{t('seatRoster.untilRenewal',{date:plan.period_end})}</p>}
        <p className="rounded-lg bg-surface-container-low p-3">{t('seatRoster.quote',{
          date:plan.period_end, count:nextCount, amount:(seatMonthlyTotal(plan,nextCount)-discount).toLocaleString(),
        })}</p>
        {discount>0 && <p>{t('billing.referralApplied',{amount:'₩'+discount.toLocaleString()})}</p>}
      </>}
      {error && <p role="alert">{error} <button className="underline" onClick={()=>{
        setError('');setRoster(null);setChoice('keep');setTarget('');setVersion(v=>v+1);
      }}>{t('seatRoster.refresh')}</button></p>}
      <div className="flex justify-end gap-2">
        <button className={button} disabled={busy} onClick={onClose}>{t('common.cancel')}</button>
        <button className={button+' bg-primary text-white'} disabled={!canSubmit || busy} onClick={()=>void submit()}>{purchase ? t('seatRoster.confirmPay') : title}</button>
      </div>
    </div>
  </AccessibleDialog>;
}
