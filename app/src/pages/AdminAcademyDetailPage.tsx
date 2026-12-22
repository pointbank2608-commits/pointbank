import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import {
  fetchScanAccess,
  adminAcademyContent,
  adminRestoreRevision,
  adminAcademyFeatures,
  adminSetAcademyFeatures,
  adminSnapshotAcademy,
  type AcademyFeatures,
  type AdminAcademyContent,
} from '../lib/api';
import { adminAcademyDetail, adminAcademyTrial, adminExtendTrial, adminSaveNote, type AdminAcademyDetail } from '../lib/support';
import { StatusPill } from './HelpPage';
import { Badge, DataState, ReasonDialog } from '../components/admin/AdminUi';
import { BillingBadge, EntitlementBadge, SourceBadge } from '../components/admin/labels';
import {
  adminAcademyStatus, adminActionDetail, adminActionLog, adminCancelDeletion, adminChangePlan, adminRequestDeletion, adminSetAcademyTest,
  adminAcademyLoginPolicy, adminSetAcademyLoginPolicy, errorText, fmtKst, useAdminQuery, type AcademyLoginPolicy,
} from '../lib/adminOps';
import { supabase } from '../lib/supabase';
import AdminBillingHistory from '../components/admin/AdminBillingHistory';
import StartConversation from '../components/admin/StartConversation';

function FeatureSwitch({ label, checked, disabled, onClick }: {
  label: string; checked: boolean; disabled: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-primary' : 'bg-outline-variant'}`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

function FeatureToggleRow({ title, description, enabled, disabled, onToggle }: {
  title: string; description: string; enabled: boolean; disabled: boolean; onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 rounded-lg border border-outline-variant/50 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="font-label-md text-label-md font-bold text-on-surface">{title}</div>
        <div className="font-caption text-caption text-on-surface-variant">{description}</div>
      </div>
      <FeatureSwitch label={title} checked={enabled} disabled={disabled} onClick={onToggle} />
      <span className="w-12 shrink-0 text-sm font-bold">{t(enabled ? 'adminOps.featureOpen' : 'adminOps.featureClosed')}</span>
    </div>
  );
}

function ScanAccessRow({ academyId }: { academyId: string }) {
  const { t } = useTranslation();
  const state = useAdminQuery(() => fetchScanAccess(academyId), [academyId]);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  async function change(enabled: boolean) {
    setSaving(true);
    setFailure('');
    try {
      const { error } = await supabase.from('academy_scan_access').upsert({ academy_id: academyId, enabled });
      if (error) throw error;
      state.reload();
    } catch (e) { setFailure(errorText(e)); }
    finally { setSaving(false); }
  }
  return <li><DataState state={state} empty="" compact>{enabled => (
    <FeatureToggleRow title={t('billing.scanAccess')} description={t('billing.scanAccessDescription')}
      enabled={enabled} disabled={saving || state.status !== 'ready'} onToggle={() => void change(!enabled)} />
  )}</DataState>{failure && <p role="alert" className="mt-1 text-sm text-error">{failure}</p>}</li>;
}

function AcademyLoginPolicyRow({ academyId, onSaved }: { academyId: string; onSaved: () => void }) {
  const { t } = useTranslation();
  const state = useAdminQuery(() => adminAcademyLoginPolicy(academyId), [academyId]);
  const [saved, setSaved] = useState<AcademyLoginPolicy | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(allow: boolean) {
    setSaving(true);
    setError(null);
    try {
      setSaved(await adminSetAcademyLoginPolicy(academyId, allow));
      onSaved();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="space-y-2 rounded-lg border border-outline-variant/50 px-3 py-2">
      <DataState state={state} empty="" compact>
        {(current) => {
          const policy = saved ?? current;
          const disabled = saving || state.status !== 'ready';
          return (
            <>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-label-md text-label-md font-bold text-on-surface">{t('adminOps.academyLogin.title')}</div>
                  <div className="font-caption text-caption text-on-surface-variant">{t('adminOps.academyLogin.hint')}</div>
                </div>
                {policy !== 'mixed' && <FeatureSwitch label={t('adminOps.academyLogin.title')} checked={policy === 'allowed'} disabled={disabled} onClick={() => void change(policy !== 'allowed')} />}
                <span role="status" className="shrink-0 text-sm font-bold">{t(`adminOps.academyLogin.${policy}`)}</span>
              </div>
              {policy === 'mixed' && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" disabled={disabled} onClick={() => void change(true)} className="rounded-full border border-primary px-3 py-1 text-sm font-bold text-primary disabled:opacity-50">{t('adminOps.academyLogin.allowAll')}</button>
                  <button type="button" disabled={disabled} onClick={() => void change(false)} className="rounded-full border border-outline px-3 py-1 text-sm font-bold disabled:opacity-50">{t('adminOps.academyLogin.blockAll')}</button>
                </div>
              )}
            </>
          );
        }}
      </DataState>
      {error && <p role="alert" className="break-words font-caption text-caption text-error">{error}</p>}
    </li>
  );
}

/**
 * 관리자 학원 상세(2026-09-27) — 원장·선생님 연락처, 사용량, 결제, 관리자 메모(학원은 못 봄), 요금제 조치,
 * 문의, 조치 기록을 한 화면에. 요금제를 바꾸면 조치 기록(admin_actions)에 남는다.
 */
export default function AdminAcademyDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [d, setD] = useState<AdminAcademyDetail | null>(null);
  const [note, setNote] = useState('');
  const [until, setUntil] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [trialEnds, setTrialEnds] = useState<string | null>(null);
  useEffect(() => {
    void adminAcademyTrial(id).then(setTrialEnds);
  }, [id]);
  async function extendTrial(days: number) {
    setBusy(true);
    try {
      setTrialEnds(await adminExtendTrial(id, days));
      setMsg(t('adminOps.saved'));
    } catch (err) {
      setMsg(String((err as { message?: string })?.message ?? err));
    } finally {
      setBusy(false);
    }
  }
  type PlanAsk = { title: string; plan: 'free' | 'paid'; until: string | null; source: 'admin' | 'event' };
  const [planAsk, setPlanAsk] = useState<PlanAsk | null>(null);
  const [testAsk, setTestAsk] = useState<{ academyId: string; isTest: boolean } | null>(null);
  const [delAsk, setDelAsk] = useState<'request' | 'cancel' | null>(null);
  const [rawId, setRawId] = useState<string | null>(null);
  const [raw, setRaw] = useState<Record<string, unknown> | null>(null);
  const facts = useAdminQuery(() => adminAcademyStatus(id), [id]);
  const pricing=useAdminQuery(async()=>{
    const {data,error}=await supabase.rpc('admin_homework_pricing',{p_academy:id});
    if(error)throw error;
    return data as {academyId:string;registered:number;homework:number;standard:number;pro:number};
  },[id,msg]).data;
  const academyStatus = facts.data?.academy_id === id ? facts.data : null;
  const delReq = useAdminQuery(async () => {
    const { data, error } = await supabase.from('academy_deletion_requests').select('requested_at, purge_after, cancelled_at').eq('academy_id', id).is('cancelled_at', null).maybeSingle();
    if (error) throw error;
    return (data ?? null) as { requested_at: string; purge_after: string } | null;
  }, [id, msg]);
  const log = useAdminQuery(() => adminActionLog(id, 30, 0), [id, msg]);
  const [content, setContent] = useState<AdminAcademyContent | null | undefined>(undefined);
  /** 074 전이면 null(칸을 숨긴다) */
  const [features, setFeatures] = useState<AcademyFeatures | null>(null);

  const load = useCallback(() => {
    adminAcademyDetail(id)
      .then((x) => {
        setD(x);
        setNote(x?.note ?? '');
      })
      .catch((e) => setMsg(String((e as { message?: string })?.message ?? e)));
  }, [id]);
  useEffect(load, [load]);
  useEffect(() => {
    adminAcademyFeatures(id)
      .then(setFeatures)
      .catch(() => setFeatures(null));
  }, [id]);

  async function toggleFeature(key: keyof AcademyFeatures) {
    if (!features) return;
    const next = { ...features, [key]: !features[key] };
    setBusy(true);
    try {
      await adminSetAcademyFeatures(id, next);
      setFeatures(next);
      setMsg(t('adminOps.saved'));
    } catch (e) {
      setMsg(String((e as { message?: string })?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  const loadContent = useCallback(() => {
    setBusy(true);
    return adminAcademyContent(id)
      .then((x) => setContent(x))
      .catch((e) => setMsg(String((e as { message?: string })?.message ?? e)))
      .finally(() => setBusy(false));
  }, [id]);
  // 자료는 "자료 불러오기"를 눌렀을 때만 읽는다 — 열람이 조치 기록에 남으므로, 학원 상세를 열기만 해도
  // 기록이 쌓이지 않게(2026-10-02). 다른 학원으로 옮기면 비운다.
  useEffect(() => {
    setContent(undefined);
  }, [id]);

  function formatWhen(iso: string) {
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  /** 요금제 변경은 사유를 받고 서버가 전/후 값을 조치 기록에 남긴다(086c). */
  function setPlan(plan: 'free' | 'paid', untilDate: string | null, title: string, source: 'admin' | 'event' = 'admin') {
    if (!d) return;
    setPlanAsk({ title, plan, until: untilDate, source });
  }

  function extend30() {
    const base = d?.academy.plan_expires_at ? new Date(d.academy.plan_expires_at) : new Date();
    const next = new Date(Math.max(base.getTime(), Date.now()) + 30 * 86_400_000);
    setPlan('paid', next.toISOString().slice(0, 10), t('adminV2.detail.ask_extend30'));
  }

  async function saveNote() {
    setBusy(true);
    try {
      await adminSaveNote(id, note);
      setMsg(t('adminOps.saved'));
    } finally {
      setBusy(false);
    }
  }

  if (!d) return <p className="text-on-surface-variant">{msg ?? t('common.loading')}</p>;
  const a = d.academy;
  const box = 'rounded-xl bg-surface-container-lowest p-4 shadow-sm space-y-2';

  return (
    <div className="space-y-5">
      <Link to="/admin/academies" className="inline-flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-primary">
        <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        {t('adminOps.academies')}
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-deep-navy">{a.name}</h1>
        <span className={`rounded-full px-3 py-1 font-label-md text-label-md ${a.plan === 'paid' ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container text-on-surface-variant'}`}>
          {a.plan === 'paid' ? t('admin.planPaid') : t('admin.planFree')}
        </span>
        {academyStatus && (
          <>
            <EntitlementBadge value={academyStatus.entitlement} />
            <SourceBadge value={academyStatus.entitlement === 'full' ? academyStatus.source : null} />
            <BillingBadge value={academyStatus.billing_state} />
            {academyStatus.is_test && <Badge tone="info">{t('adminV2.detail.testBadge')}</Badge>}
          </>
        )}
        {a.billing_failure_count > 0 && (
          <span className="rounded-full bg-error px-3 py-1 font-label-md text-label-md text-on-error">{t('adminOps.failures', { n: a.billing_failure_count })}</span>
        )}
        {msg && <span className="font-caption text-caption text-primary">{msg}</span>}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className={box}>
          <h2 className="font-title-md text-title-md">{t('adminOps.accountContact')}</h2>
          {d.members.map(teacher => (
            <div key={teacher.id} className="flex flex-wrap items-center gap-2 font-body-sm text-body-sm">
              <span className="font-bold">{teacher.display_name}</span>
              <span>{t(teacher.role === 'owner' ? 'adminOps.owner' : 'adminOps.teacher')}</span>
              <a href={`mailto:${teacher.email}`} className="text-primary hover:underline">
                {teacher.email}
              </a>
              <span>{t('adminOps.memberMobile')}{' '}
                {teacher.mobile
                  ? <a href={`tel:${teacher.mobile}`} className="whitespace-nowrap text-primary hover:underline">
                      {teacher.mobile.replace(/^\+8210(\d{4})(\d{4})$/, '010-$1-$2')}
                    </a>
                  : t('adminOps.mobileNotRegistered')}
              </span>
              <span className="text-on-surface-variant">
                {teacher.last_sign_in_at ? t('adminOps.lastActive', { date: new Date(teacher.last_sign_in_at).toLocaleDateString() }) : t('adminOps.neverActive')}
              </span>
              <StartConversation key={a.id} academy={a} recipient={teacher} />
            </div>
          ))}
          <div className="font-caption text-caption text-on-surface-variant">
            {t('adminOps.joined', { date: new Date(a.created_at).toLocaleDateString() })}
          </div>
        </section>

        <section className={box}>
          <h2 className="font-title-md text-title-md">{t('adminOps.usage')}</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-body-sm text-body-sm">
            {Object.entries(d.usage).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2">
                <span className="text-on-surface-variant">{t(`adminOps.usage_${k}`)}</span>
                <span className="font-bold tabular-nums">{v}</span>
              </div>
            ))}
          </div>
        </section>

        <section className={box}>
          <h2 className="font-title-md text-title-md">{t('adminOps.featuresTitle')}</h2>
          {features && <p className="font-body-sm text-body-sm text-on-surface-variant">{t('adminOps.featuresHint')}</p>}
          {academyStatus?.entitlement==='trial' && <p className="text-sm">{t('trial.aiHomeworkAccess')}</p>}
          <ul className="space-y-2 pt-1">
            {features && (['group', 'solo', 'homework'] as const).map((k) => (
              <li key={k}>
                <FeatureToggleRow title={t(`adminOps.feature_${k}`)} description={t(`adminOps.featureDesc_${k}`)}
                  enabled={features[k]} disabled={busy} onToggle={() => void toggleFeature(k)} />
              </li>
            ))}
            {a.id === id && <ScanAccessRow key={`scan-${id}`} academyId={id} />}
            {a.id === id && <AcademyLoginPolicyRow key={id} academyId={id} onSaved={log.reload} />}
          </ul>
        </section>

        <section className={box}>
          <h2 className="font-title-md text-title-md">{t('adminOps.billing')}</h2>
          <div className="space-y-1 font-body-sm text-body-sm text-on-surface-variant">
            {pricing?.academyId===id && <div className="rounded-lg bg-surface-container-low p-3">
              <p>출석부 {pricing.registered}명 · 숙제 학생부 {pricing.homework}명</p>
              <p className="font-bold">숙제 추가 요금 월 {(pricing.homework*4900).toLocaleString()}원</p>
              {!a.next_billing_at && <p>구독 시 월 예상액 · 스탠다드 {pricing.standard.toLocaleString()}원 / 프로 {pricing.pro.toLocaleString()}원</p>}
            </div>}
            <div>{t('adminOps.expires', { date: a.plan_expires_at ?? '–' })}</div>
            <div>{t('adminOps.nextBilling', { date: a.next_billing_at ?? '–' })}</div>
            <div>{a.card_last4 ? t('adminOps.card', { brand: a.card_brand ?? '', last4: a.card_last4 }) : t('adminOps.noCard')}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-body-sm text-body-sm text-on-surface-variant">
            <span>{t('adminOps.trialEnds', { date: trialEnds ?? '–' })}</span>
            {[7, 14].map((d) => (
              <button key={d} type="button" disabled={busy} onClick={() => void extendTrial(d)} className="rounded-full border border-primary px-3 py-0.5 font-label-md text-label-md text-primary disabled:opacity-50">
                {t('adminOps.trialExtend', { n: d })}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" disabled={busy} onClick={extend30} className="rounded-full bg-primary px-4 py-1.5 font-label-md text-label-md text-on-primary disabled:opacity-50">
              {t('adminOps.extend30')}
            </button>
            <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} className="rounded-lg border border-outline-variant px-2 py-1 text-sm" />
            <button type="button" disabled={busy || !until} onClick={() => setPlan('paid', until, t('adminV2.detail.ask_until', { date: until }))} className="rounded-full border border-primary px-3 py-1 font-label-md text-label-md text-primary disabled:opacity-40">
              {t('adminOps.paidUntil')}
            </button>
            {a.plan === 'paid' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setPlan('free', null, t('adminV2.detail.ask_free'))}
                className="rounded-full border border-error px-3 py-1 font-label-md text-label-md text-error disabled:opacity-40"
              >
                {t('admin.setFreeButton')}
              </button>
            )}
          </div>
        </section>

        <section className={box}>
          <h2 className="font-title-md text-title-md">{t('adminV2.detail.safetyTitle')}</h2>
          <p className="font-caption text-caption text-on-surface-variant">{t('adminV2.detail.testHint')}</p>
          <DataState state={facts} isEmpty={data => !data || data.academy_id !== id} empty={t('adminV2.detail.statusMissing')} compact>
            {data => data && <button type="button" disabled={busy || facts.status !== 'ready'}
              onClick={() => setTestAsk({ academyId: data.academy_id, isTest: !data.is_test })}
              className="rounded-full border border-primary px-4 py-1.5 font-label-md text-label-md text-primary disabled:opacity-50">
              {data.is_test ? t('adminV2.detail.testOff') : t('adminV2.detail.testOn')}
            </button>}
          </DataState>
          <div className="border-t border-outline-variant/50 pt-3">
            {delReq.data ? (
              <div className="space-y-2">
                <p role="status" className="font-label-md text-label-md font-bold text-error">{t('adminV2.detail.delPending', { date: fmtKst(delReq.data.purge_after, 'ko') })}</p>
                <button type="button" onClick={() => setDelAsk('cancel')} className="rounded-full border border-primary px-4 py-1.5 font-label-md text-label-md text-primary">{t('adminV2.detail.delCancel')}</button>
              </div>
            ) : (
              <div className="space-y-2">
                {academyStatus && <p className="font-caption text-caption text-on-surface-variant">{t(academyStatus.is_test ? 'adminV2.detail.delHintTest' : 'adminV2.detail.delHint')}</p>}
                <button type="button" disabled={busy || facts.status !== 'ready' || !academyStatus} onClick={() => setDelAsk('request')}
                  className="rounded-full border border-error px-4 py-1.5 font-label-md text-label-md text-error disabled:opacity-50">{t('adminV2.detail.delRequest')}</button>
              </div>
            )}
          </div>
        </section>

        <section className={box}>
          <h2 className="font-title-md text-title-md">{t('adminOps.note')}</h2>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            placeholder={t('adminOps.notePlaceholder')}
            className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button type="button" disabled={busy} onClick={() => void saveNote()} className="rounded-full bg-primary px-4 py-1.5 font-label-md text-label-md text-on-primary disabled:opacity-50">
            {t('common.save')}
          </button>
        </section>

        <section className={box}>
          <h2 className="font-title-md text-title-md">{t('adminOps.tickets')}</h2>
          {d.tickets.length === 0 && <p className="font-caption text-caption text-on-surface-variant">{t('adminOps.noneNow')}</p>}
          {d.tickets.map((tk) => (
            <Link key={tk.id} to={`/admin/support?ticket=${tk.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-container-low">
              <StatusPill status={tk.status} />
              <span className="min-w-0 flex-1 truncate font-body-sm text-body-sm">{tk.subject}</span>
            </Link>
          ))}
        </section>

        <section className={`${box} md:col-span-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title-md text-title-md">{t('adminOps.contentTitle')}</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void loadContent()}
                className="rounded-full border border-primary px-4 py-1.5 font-label-md text-label-md text-primary disabled:opacity-50"
              >
                {t('adminOps.contentLoad')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  adminSnapshotAcademy(id)
                    .then(() => {
                      setMsg(t('adminOps.contentSnapshotOk'));
                      return loadContent();
                    })
                    .then(load)
                    .catch(() => setMsg(t('adminOps.contentRestoreFail')))
                    .finally(() => setBusy(false));
                }}
                className="rounded-full bg-primary px-4 py-1.5 font-label-md text-label-md text-on-primary disabled:opacity-50"
              >
                {t('adminOps.contentSnapshot')}
              </button>
            </div>
          </div>
          <p className="font-caption text-caption text-on-surface-variant">{t('adminOps.contentHint')}</p>
          {content === null && <p className="font-caption text-caption text-error">{t('adminOps.contentNeedSetup')}</p>}
          {content && (
            <div className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left font-body-sm text-body-sm">
                  <thead>
                    <tr className="text-on-surface-variant">
                      <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentLesson')}</th>
                      <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentClass')}</th>
                      <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentSlides')}</th>
                      <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentWordList')}</th>
                      <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentShared')}</th>
                      <th className="py-1 font-caption text-caption">{t('adminOps.contentUpdated')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {content.lessons.map((l) => (
                      <tr key={l.id} className="border-t border-outline-variant/40">
                        <td className="py-1.5 pr-3 font-bold">{l.name}</td>
                        <td className="py-1.5 pr-3">{l.class_name ?? t('adminOps.contentAllClasses')}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{l.slide_count}</td>
                        <td className="py-1.5 pr-3">{l.word_list_name ?? '–'}</td>
                        <td className="py-1.5 pr-3">
                          {l.word_list_shared
                            ? t('adminOps.contentAcademyWide', { n: l.word_list_used_by })
                            : l.word_list_used_by > 1
                              ? t('adminOps.contentUsedBy', { n: l.word_list_used_by })
                              : '–'}
                        </td>
                        <td className="py-1.5 text-on-surface-variant">{formatWhen(l.updated_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {content.recent_revisions.length > 0 && (
                <div>
                  <h3 className="mb-1 font-label-md text-label-md">{t('adminOps.contentRevisions')}</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left font-body-sm text-body-sm">
                      <thead>
                        <tr className="text-on-surface-variant">
                          <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentWhen')}</th>
                          <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentKind')}</th>
                          <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentOp')}</th>
                          <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentLesson')}</th>
                          <th className="py-1 pr-3 font-caption text-caption">{t('adminOps.contentStatus')}</th>
                          <th className="py-1 font-caption text-caption" />
                        </tr>
                      </thead>
                      <tbody>
                        {content.recent_revisions.map((r) => {
                          const when = formatWhen(r.created_at);
                          const name = r.name ?? r.row_id;
                          const kind =
                            r.table_name === 'curriculum_lessons'
                              ? t('adminOps.contentKindLesson')
                              : r.table_name === 'word_lists'
                                ? t('adminOps.contentKindWordList')
                                : t('adminOps.contentKindGame');
                          const op =
                            r.op === 'delete'
                              ? t('adminOps.contentOpDelete')
                              : r.op === 'backup'
                                ? t('adminOps.contentOpBackup')
                                : t('adminOps.contentOpUpdate');
                          const count = r.table_name === 'curriculum_lessons' ? r.slide_count ?? r.item_count : r.item_count;
                          return (
                            <tr key={r.id} className="border-t border-outline-variant/40">
                              <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums">{when}</td>
                              <td className="py-1.5 pr-3">{kind}</td>
                              <td className="py-1.5 pr-3">{op}</td>
                              <td className="py-1.5 pr-3">
                                {name}
                                {r.class_name ? ` · ${r.class_name}` : ''}
                                {count != null ? ` · ${r.table_name === 'curriculum_lessons' ? t('adminOps.contentSlideN', { n: count }) : t('adminOps.contentItemN', { n: count })}` : ''}
                              </td>
                              <td className="py-1.5 pr-3">
                                {r.row_exists === false ? (
                                  <span className="text-error">{t('adminOps.contentGone')}</span>
                                ) : (
                                  t('adminOps.contentExists')
                                )}
                              </td>
                              <td className="py-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    if (
                                      !confirm(
                                        t('adminOps.contentRestoreConfirm', {
                                          when,
                                          name,
                                          status: r.row_exists === false ? t('adminOps.contentMissingHint') : t('adminOps.contentOverwriteHint'),
                                        }),
                                      )
                                    ) {
                                      return;
                                    }
                                    setBusy(true);
                                    adminRestoreRevision(r.id)
                                      .then((res) => {
                                        setMsg(
                                          res.recreated
                                            ? t('adminOps.contentRecreated', { when, name: res.name ?? name })
                                            : t('adminOps.contentRestored', { when, name: res.name ?? name }),
                                        );
                                        return loadContent();
                                      })
                                      .then(load)
                                      .catch(() => setMsg(t('adminOps.contentRestoreFail')))
                                      .finally(() => setBusy(false));
                                  }}
                                  className="rounded-full border border-primary px-3 py-0.5 font-label-md text-label-md text-primary disabled:opacity-40"
                                >
                                  {t('adminOps.contentRestore')}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className={`${box} md:col-span-2`}>
          <h2 className="font-title-md text-title-md">{t('adminOps.actions')}</h2>
          <DataState state={log} empty={t('adminOps.noneNow')} compact>
            {(rows) => (
              <ul className="divide-y divide-outline-variant/40">
                {rows.map((x) => (
                  <li key={x.id} className="space-y-1 py-2 font-caption text-[13px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-on-surface-variant">{fmtKst(x.created_at, 'ko')}</span>
                      <b className="text-deep-navy">{t(`adminOps.action_${x.action}`, { defaultValue: x.action })}</b>
                      <Badge tone={x.result === 'success' ? 'ok' : x.result === 'partial' ? 'warn' : 'bad'}>{t(`adminV2.detail.result_${x.result}`)}</Badge>
                      <span className="text-on-surface-variant">{x.actor_email ?? ''}</span>
                      <button type="button" className="ml-auto text-primary underline" onClick={() => { setRawId(x.id); setRaw(null); void adminActionDetail(x.id).then(setRaw); }}>{t('adminV2.detail.rawView')}</button>
                    </div>
                    {x.reason && <div className="break-words">{t('adminV2.detail.reasonIs')}: {x.reason}</div>}
                    {(x.before || x.after) && (
                      <div className="break-words text-on-surface-variant">
                        {t('adminV2.detail.before')}: {x.before ? JSON.stringify(x.before) : '–'} → {t('adminV2.detail.after')}: {x.after ? JSON.stringify(x.after) : '–'}
                      </div>
                    )}
                    {rawId === x.id && <pre className="max-h-48 overflow-auto rounded bg-surface-container-low p-2 text-[12px]">{raw ? JSON.stringify(raw, null, 2) : t('adminV2.common.loading')}</pre>}
                  </li>
                ))}
              </ul>
            )}
          </DataState>
        </section>
      </div>
      <AdminBillingHistory key={id} academyId={id} />
      {planAsk && (
        <ReasonDialog
          title={planAsk.title}
          body={t('adminV2.detail.planBody')}
          confirmLabel={t('common.save')}
          onClose={() => setPlanAsk(null)}
          onConfirm={async (reason) => {
            await adminChangePlan(id, planAsk.plan, planAsk.until, reason, planAsk.source);
            setPlanAsk(null);
            setMsg(t('adminOps.saved'));
            facts.reload();
            load();
          }}
        />
      )}
      {testAsk?.academyId === id && (
        <ReasonDialog
          title={t(testAsk.isTest ? 'adminV2.detail.testOn' : 'adminV2.detail.testOff')}
          body={t('adminV2.detail.testHint')}
          confirmLabel={t('common.save')}
          onClose={() => setTestAsk(null)}
          onConfirm={async (reason) => {
            await adminSetAcademyTest(testAsk.academyId, testAsk.isTest, reason);
            setTestAsk(null);
            setMsg(t('adminOps.saved'));
            facts.reload();
            log.reload();
          }}
        />
      )}
      {delAsk && (
        <ReasonDialog
          danger={delAsk === 'request'}
          title={delAsk === 'request' ? t('adminV2.detail.delRequest') : t('adminV2.detail.delCancel')}
          body={delAsk === 'request' && academyStatus ? t(academyStatus.is_test ? 'adminV2.detail.delHintTest' : 'adminV2.detail.delHint') : undefined}
          confirmLabel={delAsk === 'request' ? t('adminV2.detail.delRequest') : t('adminV2.detail.delCancel')}
          onClose={() => setDelAsk(null)}
          onConfirm={async (reason) => {
            if (delAsk === 'request') await adminRequestDeletion(id, reason);
            else await adminCancelDeletion(id, reason);
            setDelAsk(null);
            setMsg(t('adminOps.saved'));
          }}
        />
      )}
    </div>
  );
}
