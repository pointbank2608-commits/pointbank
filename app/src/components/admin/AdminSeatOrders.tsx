import { Link } from 'react-router-dom';
import { useAdminQuery } from '../../lib/adminOps';
import { supabase } from '../../lib/supabase';

async function recentOrders() {
  const {data,error}=await supabase.from('homework_seat_orders')
    .select('id, academy_id, created_at, quantity, total, status')
    .order('created_at',{ascending:false}).limit(50);
  if (error) throw error;
  return data;
}
const labels:Record<string,string>={applied:'반영 완료',pending:'결과 대기',failed:'미결제',needs_review:'결제 대조 필요'};
export default function AdminSeatOrders(){
  const state=useAdminQuery(recentOrders,[]);
  const {data}=state;
  return <section className="space-y-2">
    <h2 className="text-xl font-bold">숙제 자리 일반결제 · 최근 50건</h2>
    {state.status==='error' && <p role="alert">주문을 조회하지 못했습니다.</p>}
    {data?.length===0 && <p>주문 내역이 없습니다.</p>}
    {data?.map(o=><div key={o.id} className="rounded-lg border p-3">
      <Link className="underline" to={'/admin/academies/'+o.academy_id}>학원 상세</Link>
      {' · '+new Date(o.created_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · '+o.quantity+'자리 · '+o.total.toLocaleString('ko-KR')+'원 · '+labels[o.status]}
      <p className="text-sm">주문번호 hs_{o.id}</p>
    </div>)}
  </section>;
}
