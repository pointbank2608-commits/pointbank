import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useRenewalDiscount } from '../lib/referrals';
import { fetchSubscriptionQuote, type SubscriptionQuote } from '../lib/api';
import { monthlyFee } from '../lib/planLimits';
import type { SeatPlan } from './HomeworkSeatBilling';
import { purchaseSeats, seatPurchaseQuote, seatPaymentStatuses } from '../lib/seatCheckout';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';
import SavedPhone from './SavedPhone';
import { formatPhone, revealGuardianPhone } from '../lib/studentPortal';
import type { ParentAccount } from '../lib/parentPortal';
import { loadStudentContacts, revealParentPhone, saveStudentInfo } from '../lib/studentInfo';
import type { Student } from '../lib/types';

/** Shared student registration and editing form, including parent portal access. */
export default function AddStudentModal({
  academyId, classId, existingNames, student, onClose, onAdded, seatBilling = false, tierPlan,
}: {
  academyId: string;
  classId: string;
  existingNames: string[];
  student?: Student;
  seatBilling?: boolean;
  tierPlan?: SeatPlan;
  onClose: () => void;
  onAdded: (name: string, phoneProblem: string | null) => void;
}) {
  const { t } = useTranslation();
  const { academy, profile } = useAuth();
  const pricedOwner = !seatBilling && !student && academy?.id === academyId && !!academy.next_billing_at && profile?.role === 'owner';
  const [quote, setQuote] = useState<SubscriptionQuote | null>(null);
  const [priceError, setPriceError] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setQuote(null); setPriceError(false);
    if (pricedOwner) void fetchSubscriptionQuote().then(value => { if (current) setQuote(value); }).catch(() => { if (current) setPriceError(true); });
    return () => { current = false; };
  }, [pricedOwner, academyId, quoteAttempt]);
  const [capacity,setCapacity]=useState<{plan:SeatPlan;free:number}|null>(null);
  const [capacityError,setCapacityError]=useState(false);
  useEffect(()=>{
    if (!tierPlan) return;
    let current=true;
    setCapacity(null);setCapacityError(false);
    void supabase.rpc('homework_seat_roster').then(({data,error})=>{
      if (!current) return;
      if (error || data?.plan?.academy_id!==academyId) {setCapacityError(true);return;}
      const plan:SeatPlan=data.plan;
      const used=data.students.filter((s:{slot:number|null})=>s.slot!==null && s.slot<=plan.renewal_seats).length;
      setCapacity({plan,free:plan.renewal_seats-used});
    });
    return ()=>{current=false;};
  },[tierPlan,academyId,quoteAttempt]);
  const seatQuote = capacity && capacity.free===0 ? seatPurchaseQuote(capacity.plan,1) : null;
  const discount = useRenewalDiscount(!!seatQuote || pricedOwner);
  const addition = pricedOwner && quote && quote.limit != null
    ? { due: quote.firstChargeOn, total: monthlyFee(quote.studentCount + 1) } : undefined;
  const [name, setName] = useState(student?.name ?? '');
  const [phone, setPhone] = useState('');
  const [loginLast4, setLoginLast4] = useState<string | null>(null);
  const [canReveal, setCanReveal] = useState(false);
  const [changeLogin, setChangeLogin] = useState(false);
  const [consent, setConsent] = useState(false);
  const [parent, setParent] = useState<ParentAccount | null>(null);
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentConsent, setParentConsent] = useState(false);
  const [parentEditing, setParentEditing] = useState(!student);
  const [loading, setLoading] = useState(!!student);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Preserve the same request after a lost response. Edited data gets a new request.
  const request = useRef({ body: '', id: crypto.randomUUID() });

  useEffect(() => {
    if (!student) return;
    let current = true;
    setLoading(true);
    setLoadFailed(false);
    loadStudentContacts(student.id).then(({parent: account, login_last4, can_reveal}) => {
      if (!current) return;
      setLoginLast4(login_last4);
      setCanReveal(can_reveal);
      setParent(account);
      setParentName(account?.name ?? '');
      setParentEditing(!account);
    }).catch(() => { if (current) setLoadFailed(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [student, loadAttempt]);

  const digits = phone.replace(/\D/g, '');
  const parentDigits = parentPhone.replace(/\D/g, '');
  const wantsPhone = phone.trim().length > 0;
  const wantsParent = parentEditing && (parentName.trim().length > 0 || parentPhone.trim().length > 0 || !!parent);
  const phoneOk = !wantsPhone || (digits.length >= 10 && digits.length <= 11 && consent);
  const parentOk = !wantsParent || (!!parentName.trim() && parentDigits.length >= 10 && parentDigits.length <= 11 && parentConsent);
  const ready = (!tierPlan || (capacity!==null && (!seatQuote || seatQuote.available))) && (!pricedOwner || !!quote) && !!name.trim() && phoneOk && parentOk && !loading && !loadFailed;
  const normalize = (value: string) => value.replace(/\s+/g, '').toLowerCase();
  const sameName = normalize(name) !== normalize(student?.name ?? '')
    && existingNames.some((existing) => normalize(existing) === normalize(name));

  async function submit() {
    if (!ready || busy) return;
    const input = {
      priceConsent: addition, student: student?.id ?? null, classId, name: name.trim(),
      loginPhone: wantsPhone ? phone : null, loginConsent: consent,
      parentName: wantsParent ? parentName.trim() : null, parentPhone: wantsParent ? parentPhone : null,
      parentConsent,
    };
    const body = JSON.stringify({ academyId, ...input });
    if (request.current.body !== body) request.current = { body, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      if (seatQuote && capacity) {
        const status=await purchaseSeats(capacity.plan,1,seatQuote,academy?.name??'',location.origin+'/settings/billing',undefined,undefined,true);
        if (status!=='applied') { setError(seatPaymentStatuses[status]??'결제 결과를 확인해 주세요.'); setBusy(false); return; }
      }
      await saveStudentInfo({ ...input, request: request.current.id });
      onAdded(name.trim(), null);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : '';
      if (tierPlan || message.includes('student_price')) setQuoteAttempt(v => v + 1);
      setError(seatQuote && !message.includes('student_') && message ? message : message.includes('paid_student_seat_required') ? 'paid_student_seat_required' : message.includes('student_price_changed') ? t('billing.priceChanged') : message.includes('student_price_limit') ? t('billing.limitReached')
        : message.includes('duplicate_student') ? t('studentLogin.err_duplicate')
        : message.includes('not_owner') ? t('studentLogin.ownerOnly')
          : t('parentPortal.studentSaveFailed'));
      setBusy(false);
    }
  }

  const inputStyle = 'w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-base outline-none focus:border-primary';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="student-info-title">
      <form className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-surface-container-lowest p-5 shadow-xl"
        onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div className="flex items-center gap-2">
          <h3 id="student-info-title" className="flex-1 text-lg font-bold text-deep-navy">
            {t(student ? 'parentPortal.studentInfoTitle' : 'addStudent.title')}
          </h3>
          <button type="button" disabled={busy} onClick={onClose} aria-label={t('common.close')} className="rounded p-1 disabled:opacity-50">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <label className="block space-y-1">
          <span className="text-sm font-bold">{t('addStudent.name')}</span>
          <input data-tour={student ? undefined : 'student-name'} autoFocus value={name} maxLength={100} onChange={(event) => setName(event.target.value)} disabled={busy} className={inputStyle} />
        </label>
        {pricedOwner && !quote && <p role="status">{t(priceError ? 'billing.quoteFailed' : 'billing.quoteLoading')}
          {priceError && <button type="button" className="ml-2 underline" onClick={() => setQuoteAttempt(v => v+1)}>{t('billing.retryQuote')}</button>}</p>}
        {tierPlan && !capacity && <p role="status">{capacityError?'학생 자리 수를 확인할 수 없어요.':'학생 자리 확인 중…'} {capacityError && <button type="button" onClick={()=>setQuoteAttempt(v=>v+1)}>다시 확인</button>}</p>}
        {capacity && (seatQuote ? <p>학생 자리 1개를 추가합니다. 오늘 {seatQuote.remaining}일분 {seatQuote.total.toLocaleString()}원 · {capacity.plan.period_end} 결제 예정액은 {(seatQuote.nextTotal-discount).toLocaleString()}원입니다.
          {!seatQuote.available && ' 첫 정기결제 완료 후 결제 기간 내에 추가할 수 있어요.'}</p> : <p>결제한 빈자리에 등록합니다. 오늘 추가 결제는 0원입니다.</p>)}
        {addition && <p className="rounded-lg bg-surface-container-low p-3 text-sm">{t('billing.studentAddConsent', {
          date: addition.due, amount: (addition.total-discount).toLocaleString(),
        })}</p>}
        {discount>0 && (addition || seatQuote) && <p>{t('billing.referralApplied',{amount:'₩'+discount.toLocaleString()})}</p>}
        {sameName && <p className="rounded-lg bg-warm-yellow/25 p-3 text-sm">{t('addStudent.sameName')}</p>}
        {student && !loading && !loadFailed && loginLast4 && <div className="space-y-1">
          <SavedPhone key={student.id} label={t('parentPortal.savedLoginPhone')} last4={loginLast4} canReveal={canReveal}
            reveal={() => revealGuardianPhone(student.id)} />
          {canReveal && <button type="button" disabled={busy} className="min-h-10 text-sm text-primary underline"
            onClick={() => { setChangeLogin(!changeLogin); setPhone(''); setConsent(false); }}>
            {t(changeLogin ? 'common.cancel' : 'parentPortal.changeLoginPhone')}
          </button>}
        </div>}
        {!loading && !loadFailed && (!loginLast4 || changeLogin) && <label className="block space-y-1">
          <span className="text-sm font-bold">{t(student && loginLast4 ? 'parentPortal.studentLoginEdit' : 'addStudent.phone')}</span>
          <input data-tour="student-phone" type="tel" inputMode="numeric" value={phone} disabled={busy} className={inputStyle}
            onChange={(event) => setPhone(formatPhone(event.target.value))} />
          <span className="text-sm text-on-surface-variant">{t(student && loginLast4 ? 'parentPortal.keepStudentPhone' : 'addStudent.phoneHint')}</span>
        </label>}
        {wantsPhone && <label className="flex items-start gap-2 text-sm">
          <input data-tour="student-consent" type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
          <span>{t('studentLogin.consent')}</span>
        </label>}
        <section className="space-y-3 rounded-xl border border-outline-variant p-3">
          <h4 className="font-bold text-deep-navy">{t('parentPortal.parentInfoTitle')}</h4>
          <p className="text-sm text-on-surface-variant">{t('parentPortal.siblingInfoHint')}</p>
          {student && parent && !loading && !loadFailed && <SavedPhone key={student.id} label={t('parentPortal.savedParentPhone')}
            last4={parent.last4} canReveal={canReveal} reveal={() => revealParentPhone(student.id)} />}
          {loading ? <p role="status">{t('common.loading')}</p> : loadFailed ? (
            <div className="text-sm" role="alert">
              <p>{t('parentPortal.parentLoadFailed')}</p>
              <button type="button" className="min-h-10 underline" onClick={() => setLoadAttempt((n) => n + 1)}>{t('parentPortal.retry')}</button>
            </div>
          ) : parent && !parentEditing ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>{parent.name}</span>
              <button type="button" disabled={busy} className="min-h-10 px-2 text-primary underline" onClick={() => setParentEditing(true)}>
                {t('parentPortal.editAccount')}
              </button>
            </div>
          ) : (
            <>
              {parent && <p className="text-sm text-on-surface-variant">{t('parentPortal.accountEditHint')}</p>}
              <label className="block space-y-1">
                <span className="text-sm font-bold">{t('parentPortal.guardianName')}</span>
                <input value={parentName} maxLength={80} disabled={busy} className={inputStyle} onChange={(event) => setParentName(event.target.value)} />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-bold">{t(parent ? 'parentPortal.replacementParentPhone' : 'parentPortal.guardianPhone')}</span>
                <input type="tel" inputMode="numeric" value={parentPhone} disabled={busy} className={inputStyle}
                  onChange={(event) => setParentPhone(formatPhone(event.target.value))} />
              </label>
              {wantsParent && <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={parentConsent} disabled={busy} onChange={(event) => setParentConsent(event.target.checked)} className="mt-1" />
                <span>{t('parentPortal.guardianConsent')}</span>
              </label>}
              {parent && <button type="button" disabled={busy} className="min-h-10 text-sm underline" onClick={() => {
                setParentEditing(false); setParentName(parent.name); setParentPhone(''); setParentConsent(false);
              }}>{t('common.cancel')}</button>}
            </>
          )}
        </section>
        {error && <p role="alert" className="text-sm text-error">{error==='paid_student_seat_required'?<>등록할 학생 자리가 필요해요. 원장님이 <Link className="underline" to="/settings/billing">플랜 및 결제에서 학생 자리와 일할 금액을 확인</Link>해 주세요.</>:error}</p>}
        <div className="flex flex-wrap gap-2">
          <button data-tour={seatQuote ? 'paid-student' : 'student-submit'} type="submit" disabled={!ready || busy} className="min-h-11 rounded-full bg-primary px-5 py-2 font-bold text-white disabled:opacity-40">
            {seatQuote?'일할 금액에 동의하고 카드 결제 후 등록':t(student ? 'common.save' : 'addStudent.add')}
          </button>
          <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-full px-4 py-2">{t('common.cancel')}</button>
        </div>
      </form>
    </div>
  );
}
