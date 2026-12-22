import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.109.0';
import { reconcileSeatPayment } from '../_shared/seatPayment.ts';

const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Content-Type':'application/json'};
const json=(body: unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});

Deno.serve(async req=>{
  if (req.method==='OPTIONS') return new Response(null,{headers});
  if (req.method!=='POST') return json({error:'POST required'},405);
  try {
    const url=Deno.env.get('SUPABASE_URL')!;
    const caller=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')??''}}});
    const {data:{user}}=await caller.auth.getUser();
    if (!user) return json({error:'로그인이 필요합니다.'},401);
    const {data:owner}=await caller.from('profiles').select('academy_id').eq('id',user.id).eq('role','owner').maybeSingle();
    if (!owner) return json({error:'원장만 이용할 수 있습니다.'},403);
    const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const body=await req.json();
    if (body.action==='verify' || body.action==='abandon') {
      const status=await reconcileSeatPayment(admin,body.id,owner.academy_id,body.action==='abandon');
      return json({status});
    }
    if (body.action!=='open') return json({error:'잘못된 요청입니다.'},400);
    const {data:plan,error:planError}=await caller.from('homework_seat_plans').select('reviewer,tier').eq('academy_id',owner.academy_id).maybeSingle();
    if (planError || !plan) return json({error:'숙제 자리 요금제 대상 학원이 아닙니다.'},403);
    const channel=plan.reviewer
      ? Deno.env.get('PORTONE_KCP_REVIEW_CHANNEL_KEY')
      : Deno.env.get('PORTONE_KCP_GENERAL_CHANNEL_KEY');
    const store=Deno.env.get('PORTONE_STORE_ID');
    if (!channel || !store || channel===Deno.env.get('PORTONE_CHANNEL_KEY') || !Deno.env.get('PORTONE_API_SECRET')) {
      return json({error:'KCP 일반결제 채널 연결을 기다리고 있습니다.'},503);
    }
    const teacher = body.seatKind === 'teacher';
    if (teacher && (body.studentId || body.dispatchId)) return json({error:'잘못된 선생님 자리 요청입니다.'},400);
    if (body.registration) return json({error:'학생 등록은 무료입니다. 새로고침해 주세요.'},409);
    const roster=body.roster;
    if (roster && (teacher || body.studentId || body.dispatchId)) return json({error:'잘못된 학생부 요청입니다.'},400);
    if (plan.tier && !teacher && !roster && !body.dispatchId) return json({error:'숙제 학생부에서 학생을 선택해 주세요.'},409);
    const rpc = teacher?'open_teacher_seat_order':roster?'open_roster_seat_order':'open_homework_seat_order';
    const {data:order,error}=await admin.rpc(rpc,{
      p_academy:owner.academy_id,p_owner:user.id,p_channel:channel,p_store:store,
      p_quantity:body.quantity,p_today_total:body.total,p_next_total:body.nextTotal,p_end:body.end,
      ...(teacher ? {p_ai:body.aiGrant} : roster ? {p_class:roster.classId,p_expected:roster.expected,p_ids:roster.ids} : {p_student:body.studentId??null}),
      ...(body.dispatchId ? {p_dispatch:body.dispatchId} : {}),
    });
    if (error?.message==='roster_changed') return json({error:'학생의 배정 상태나 빈자리 수가 바뀌었습니다. 다시 확인해 주세요.'},409);
    if (error?.message==='review_required') return json({error:'이 학생의 이전 결제를 확인 중입니다. 플랜 및 결제에서 주문을 확인해 주세요.'},409);
    if (error) return json({error:'견적이 변경되었거나 확인 중인 주문이 있습니다. 화면을 새로 열어 주세요.'},409);
    return json({id:order.id,seatKind:order.seat_kind,studentId:order.target_student_id,dispatchId:order.dispatch_id,channelKey:channel,storeId:store,total:order.total,quantity:order.quantity,
      noticeUrl:url+'/functions/v1/payment-webhook'});
  } catch (err) { return json({error:err instanceof Error?err.message:'결제 확인에 실패했습니다.'},400); }
});
