import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAdminQuery } from '../../lib/adminOps';
import { DataState } from './AdminUi';

type Row = {
  code:string; staff:string; academy:string; academy_id:string; visitors:number; joined:number;
  linked:number; games:number; paid:number; cancelled:number; revenue:number; earned:number;
};
type Report = { rows:Row[]; ledger:{issued:number; reversed:number; spent:number; balance:number} };
const rate=(n:number,d:number)=>d ? (n*100/d).toFixed(1)+'%' : '—';
const money=(n:number)=>'₩'+n.toLocaleString('ko-KR');

export default function ReferralReport({days,en,revision}:{days:number;en:boolean;revision:number}) {
  const l=(ko:string,eng:string)=>en?eng:ko;
  const state=useAdminQuery(async()=>{
    const {data,error}=await supabase.rpc('admin_referral_report',{p_days:days});
    if(error) throw error;
    return data as Report;
  },[days,revision]);
  return <DataState state={state} empty="">{({rows,ledger})=>{
    const sum=(key:'joined'|'linked'|'visitors'|'games'|'paid'|'cancelled'|'revenue'|'earned')=>rows.reduce((n,r)=>n+r[key],0);
    const joined=sum('joined'), linked=sum('linked'), visits=sum('visitors');
    const stats=[
      [l('링크 방문','Link visitors'),visits,l('코드별 순 방문자 합계','Unique browsers per code')],
      [l('추천 가입','New academies'),joined,l('링크 '+linked+' · 직접 입력 '+(joined-linked),'Link '+linked+' · Manual '+(joined-linked))],
      [l('첫 게임 저장','First game'),sum('games'),l('가입 대비 ','Of signups ')+rate(sum('games'),joined)],
      [l('첫 유료결제','First payment'),sum('paid'),l('가입 대비 ','Of signups ')+rate(sum('paid'),joined)],
    ];
    return <div className="space-y-5 text-deep-navy">
      <section className="rounded-2xl bg-white p-5 shadow-card">
        <h2 className="text-lg font-bold">{l('추천 가입과 유료 전환','Referral conversions')}</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([title,value,detail],i)=>
          <div key={title} className="rounded-xl bg-surface-container-low p-4">
            <div className="text-sm font-bold">{title}</div>
            <strong className="my-2 block text-2xl tabular-nums">{value.toLocaleString()}</strong>
            <div className="text-xs">{detail}</div>
            {i>=2 && <div className="mt-3 h-2 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-primary"
              style={{width:joined ? rate(Number(value),joined) : 0}}/></div>}
          </div>)}</div>
        <p className="mt-4 text-sm">{l('첫 결제액 합계','First charges')} <b>{money(sum('revenue'))}</b> · {l('추천 적립','Rewards')} <b>{money(sum('earned'))}</b> · {l('전액 취소','Full cancellations')} {sum('cancelled')}</p>
        <p className="mt-2 text-sm text-on-surface-variant">{l(
          '한국 시간 기준으로 기간 내 추천 가입 후 새 학원을 만든 회원의 현재까지 성과입니다. 방문은 같은 기간 코드별 브라우저 수입니다. 첫 게임과 첫 결제는 각각 집계하며 테스트 학원과 전액 취소된 결제는 제외합니다. 부분 환불은 결제액에서 차감하지 않습니다.',
          'Korean dates. Visits count distinct browsers per code. New academies are grouped by signup date, with games and payments tracked independently to date. Test academies and fully cancelled payments are excluded. Amounts are before partial refunds.')}</p>
      </section>
      <section className="rounded-2xl bg-white p-5 shadow-card">
        <h2 className="text-lg font-bold">{l('추천인별 실적','Referrer performance')}</h2>
        {!rows.length ? <p className="py-5 text-on-surface-variant">{l('이 기간에 추천 링크 방문이나 추천 가입이 없습니다.','No visits or referrals in this period.')}</p> :
        <div className="mt-3 overflow-x-auto"><table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead><tr>{[l('추천인 · 학원','Referrer · academy'),l('링크 방문','Visits'),l('가입','Signups'),l('링크 / 직접','Link / manual'),l('첫 게임','Games'),l('첫 결제','Paid'),l('유료 전환율','Paid rate'),l('첫 결제액','First charges'),l('적립금','Rewards')].map(h=>
            <th className="px-3 py-3 first:text-left" key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map(r=><tr key={r.code} className="border-t border-outline-variant/40">
            <td className="px-3 py-3 text-left"><Link className="font-bold text-primary hover:underline" to={'/admin/academies/'+r.academy_id}>{r.staff} · {r.academy}</Link>
            <div className="text-xs text-on-surface-variant">{r.code}</div></td>
            {[r.visitors,r.joined,r.linked+' / '+(r.joined-r.linked),r.games,r.paid,rate(r.paid,r.joined),money(r.revenue),money(r.earned)].map((v,i)=><td className="px-3" key={i}>{v}</td>)}
          </tr>)}</tbody></table></div>}
      </section>
      <section className="rounded-2xl bg-white p-5 shadow-card">
        <h2 className="text-lg font-bold">{l('적립금 원장 · 거래일 기준','Credits by transaction date')}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">{[
          [l('기간 내 적립','Issued'),ledger.issued],[l('적립 취소','Reversed'),ledger.reversed],[l('사용 − 복원','Spent − restored'),ledger.spent],
          [l('전체 현재 잔액','Current total balance'),ledger.balance],
        ].map(([k,v])=><div key={k}><dt className="text-sm">{k}</dt><dd className="text-lg font-bold">{money(Number(v))}</dd></div>)}</dl>
      </section>
    </div>;
  }}</DataState>;
}
