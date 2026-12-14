import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.109.0';
import { fetchChannelViews, type Channel } from './providers.ts';

Deno.serve(async request=>{
  const secret=Deno.env.get('ADMIN_AI_CRON_SECRET');
  if(request.method!=='POST' || !secret || request.headers.get('x-cron-secret')!==secret)
    return new Response(null,{status:401});
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const channels:Channel[]=['instagram','youtube','tiktok'];
  const results=await Promise.all(channels.map(async channel=>{
    const instagram=channel==='instagram';
    const account=instagram ? Deno.env.get('SOCIAL_INSTAGRAM_ENGLISH_ACCOUNT_ID') : '';
    let status='ok', issue:string|null=null;
    try {
      if(instagram) {
        const {data,error}=await db.from('social_channel_view_sync').select('account_key,issue').eq('channel',channel).single();
        if(error || !data) return {channel,status:'error'};
        // Operator must clear a safety hold after reviewing the alert and cooldown.
        if(['auth','blocked','rate_limit','wrong_account','meta_request'].includes(data.issue)) return {channel,status:'paused'};
        if(data.account_key && account && data.account_key!==account) throw Error('wrong_account');
      }
      const days=await fetchChannelViews(channel,k=>Deno.env.get(k));
      if(days.length) {
        const write=await db.from('social_channel_view_days').upsert(days.map(d=>({...d,channel,account_key:account})),{onConflict:'channel,account_key,day'});
        if(write.error) throw Error('write_failed');
      }
    } catch(error) {
      const reason=error instanceof Error ? error.message : '';
      status=reason==='not_connected'?'not_connected':'error';
      issue=status==='not_connected'?'setup':(['rate_limit','blocked','auth','wrong_account','meta_request','write_failed','invalid_provider_data'].includes(reason)?reason:'provider_error');
      if(instagram && status==='error') console.error('Instagram sync halted',issue);
    }
    const checked_at=new Date().toISOString();
    const saved=await db.from('social_channel_view_sync').upsert({channel,status,checked_at,issue,
      ...(status==='ok'?{account_key:account,last_success_at:checked_at}:{})});
    return {channel,status:saved.error?'error':status};
  }));
  return Response.json(results,{status:results.some(r=>r.status==='error')?502:200});
});
