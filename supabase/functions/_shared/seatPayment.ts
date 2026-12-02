import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.109.0';

export async function reconcileSeatPayment(admin: SupabaseClient, id: string, academy?: string, abandon=false) {
  const {data: order, error} = await admin.from('homework_seat_orders').select('*').eq('id',id).single();
  if (error || !order || (academy && order.academy_id !== academy)) throw new Error('주문을 찾을 수 없습니다.');
  const secret=Deno.env.get('PORTONE_API_SECRET');
  if (!secret) throw new Error('결제 조회 설정이 필요합니다.');
  const paymentId='hs_'+id;
  const response=await fetch('https://api.portone.io/payments/'+paymentId+'?storeId='+encodeURIComponent(order.store_id),{
    headers:{Authorization:'PortOne '+secret},
  });
  let result: string;
  if (response.status===404) {
    if (!abandon || order.status!=='pending') return order.status;
    result='failed';
  } else {
    if (!response.ok) throw new Error('결제 결과를 다시 확인해 주세요.');
    const pay=await response.json();
    // Opening the KCP test window creates a READY record even when no card was
    // entered. Release that review checkout on an explicit close; a later PAID
    // webhook for a closed order is retained for reconciliation by the SQL RPC.
    const closeReadyTest = abandon && order.status==='pending' && pay.status==='READY'
      && order.channel_key===Deno.env.get('PORTONE_KCP_REVIEW_CHANNEL_KEY');
    if ((pay.status==='READY' && !closeReadyTest) || pay.status==='PAY_PENDING') return order.status;
    if (closeReadyTest || pay.status==='FAILED' || pay.status==='CANCELLED') result='failed';
    else if (pay.status==='PAID' && pay.id===paymentId && pay.storeId===order.store_id
      && pay.channel?.key===order.channel_key && pay.method?.type==='PaymentMethodCard'
      && pay.currency==='KRW' && pay.amount?.total===order.total && !pay.amount?.cancelled) result='paid';
    else result='needs_review';
  }
  const saved=await admin.rpc('settle_homework_seat_order',{p_id:id,p_result:result});
  if (saved.error) throw new Error('주문 반영을 다시 시도해 주세요.');
  return saved.data;
}
