import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { fmtKst, useAdminQuery } from '../../lib/adminOps';
import type { BillingHistoryRow } from '../../lib/types';
import { DataState } from './AdminUi';

interface AdminBillingRow extends BillingHistoryRow {
  academy_name: string;
  owner_accounts: string | null;
}

function PriceBreakdown({ row, en }: { row: AdminBillingRow; en: boolean }) {
  const won = (amount: number) => en ? `₩${amount.toLocaleString('en-US')}` : `${amount.toLocaleString('ko-KR')}원`;
  const known = row.base_amount_krw != null && row.student_unit_amount_krw != null && row.billed_student_count != null;
  return (
    <div className="space-y-1">
      {known ? <p className="font-semibold text-deep-navy">
        {en ? 'Base' : '기본요금'} {won(row.base_amount_krw!)} + {en ? 'Students' : '학생'} {row.billed_student_count}{en ? '' : '명'} × {won(row.student_unit_amount_krw!)}
        {!!row.referral_credit_krw && <> − {en ? 'Referral credit' : '추천 적립금'} {won(row.referral_credit_krw)}</>} = {won(row.amount_krw)}
      </p> : <>
        <p className="font-semibold text-deep-navy">{en ? 'Total' : '총액'} {won(row.amount_krw)}</p>
        <p className="text-on-surface-variant">{en ? 'Pricing breakdown was not recorded.' : '세부 산정 내역이 기록되지 않았어요.'}</p>
      </>}
      {(!known || row.student_count !== row.billed_student_count) && <p className="text-on-surface-variant">
        {en ? `Registered students at billing time · ${row.student_count}` : `결제 당시 등록 학생 ${row.student_count}명`}
      </p>}
      {row.price_snapshot_source === 'reconstructed' && <p className="text-on-surface-variant">
        {en ? 'Reconstructed from recorded billing evidence.' : '기존 청구액과 당시 산정 근거로 복원한 내역'}
      </p>}
    </div>
  );
}

export default function AdminBillingHistory({ academyId }: { academyId?: string }) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const [page, setPage] = useState(0);
  const history = useAdminQuery(async () => {
    const { data, error } = await supabase.rpc('admin_billing_history', { p_academy_id: academyId ?? null, p_page: page });
    if (error) throw error;
    return (data ?? []) as AdminBillingRow[];
  }, [academyId, page]);

  return (
    <section className="space-y-3 rounded-xl border border-outline-variant bg-white p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-title-md text-[18px] font-bold text-deep-navy">{en ? 'Payment history' : '결제 내역'}</h2>
        <button type="button" onClick={history.reload} className="rounded-full border border-outline-variant px-3 py-1 text-sm">{en ? 'Refresh' : '새로고침'}</button>
      </div>
      <DataState state={history} empty={en ? 'No payment history.' : '결제 기록이 없어요.'}>
        {(rows) => <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-outline-variant text-on-surface-variant"><tr>
              <th scope="col" className="py-2 pr-4">{en ? 'Billed / period' : '결제일 / 이용 기간'}</th>
              {!academyId && <th scope="col" className="pr-4">{en ? 'Academy / owner account' : '학원 / 원장 계정'}</th>}
              <th scope="col" className="pr-4">{en ? 'Price breakdown' : '산정 내역'}</th>
              <th scope="col">{en ? 'Status' : '결제 상태'}</th>
            </tr></thead>
            <tbody>{rows.map((row) => <tr key={row.id} className="border-b border-outline-variant/40 align-top">
              <td className="whitespace-nowrap py-3 pr-4 tabular-nums">
                <p>{fmtKst(row.billed_at, i18n.language)}</p>
                <p className="mt-1 text-xs text-on-surface-variant">{row.period_start} ~ {row.period_end}</p>
              </td>
              {!academyId && <td className="max-w-64 py-3 pr-4">
                <Link to={`/admin/academies/${row.academy_id}`} className="font-bold text-primary hover:underline">{row.academy_name}</Link>
                <p className="mt-1 break-all text-xs text-on-surface-variant">{row.owner_accounts ?? '–'}</p>
              </td>}
              <td className="min-w-72 py-3 pr-4"><PriceBreakdown row={row} en={en} /></td>
              <td className="max-w-56 py-3">
                <span className={`whitespace-nowrap font-bold ${row.status === 'success' ? 'text-[#0f6b3e]' : 'text-error'}`}>{row.status === 'success' ? (en ? 'Paid' : '결제 완료') : (en ? 'Failed' : '결제 실패')}</span>
                {row.failure_reason && <p className="mt-1 break-words text-on-surface-variant">{row.failure_reason}</p>}
              </td>
            </tr>)}</tbody>
          </table>
        </div>}
      </DataState>
      <div className="flex justify-end gap-3 text-sm">
        <button type="button" disabled={page === 0 || history.status === 'loading'} onClick={() => setPage(page - 1)} className="disabled:opacity-40">{en ? 'Previous' : '이전'}</button>
        <span>{page + 1}</span>
        <button type="button" disabled={history.status !== 'ready' || history.data.length < 50} onClick={() => setPage(page + 1)} className="disabled:opacity-40">{en ? 'Next' : '다음'}</button>
      </div>
    </section>
  );
}
