import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.109.0';
import { fetchChannelViews, type Channel } from './providers.ts';

Deno.serve(async request=>{
  const secret=Deno.env.get('ADMIN_AI_CRON_SECRET');
  if(request.method!=='POST' || !secret || request.headers.get('x-cron-secret')!==secret)
    return new Response(null,{status:401});
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const channels:Channel[]=['instagram','youtube','tiktok'];
  const results=await Promise.all(channels.map(async channel=>{
    let status='ok';
    try {
      const days=await fetchChannelViews(channel,k=>Deno.env.get(k));
      if(days.length) {
        const write=await db.from('social_channel_view_days').upsert(days.map(d=>({...d,channel})),{onConflict:'channel,day'});
        if(write.error) throw Error('write_failed');
      }
    } catch(error) { status=error instanceof Error && error.message==='not_connected'?'not_connected':'error'; }
    const saved=await db.from('social_channel_view_sync').upsert({channel,status,checked_at:new Date().toISOString()});
    return {channel,status:saved.error?'error':status};
  }));
  return Response.json(results,{status:results.some(r=>r.status==='error')?502:200});
});
