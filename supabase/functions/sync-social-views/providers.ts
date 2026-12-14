type Config = (key: string) => string | undefined;
export type Channel = 'instagram' | 'youtube' | 'tiktok';
type DailyViews = { day: string; views: number };

function requireConfig(get: Config, key: string) {
  const value = get(key);
  if (!value) throw new Error('not_connected');
  return value;
}

function shiftDay(day: string, days: number) {
  return new Date(Date.parse(day+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
}

function reportDay(now: Date, zone: string) {
  return new Intl.DateTimeFormat('en-CA',{ timeZone:zone, year:'numeric',month:'2-digit',day:'2-digit' }).format(now);
}

// Meta total_value requires a separate since/until interval per reporting day.
function pacificMidnight(day: string) {
  const utc = Date.parse(day+'T00:00:00Z')/1000;
  const candidate = new Date((utc+7*3600)*1000);
  return utc + (reportDay(candidate,'America/Los_Angeles')===day ? 7 : 8)*3600;
}

async function api(url: URL | string, init: RequestInit) {
  const response = await fetch(url,{...init,signal:AbortSignal.timeout(12000)});
  if (!response.ok) {
    if(new URL(url).hostname==='graph.facebook.com') {
      const code=(await response.json().catch(()=>null))?.error?.code;
      if(response.status===429 || [4,17,32,613,80004].includes(code)) throw Error('rate_limit');
      if(code===368) throw Error('blocked');
      if([401,403].includes(response.status) || [10,102,190,200].includes(code)) throw Error('auth');
      if(response.status<500) throw Error('meta_request');
    }
    throw Error('provider_error');
  }
  return response.json();
}

function row(day: unknown, value: unknown, first: string, last: string): DailyViews {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day<first || day>last ||
      !(typeof value==='number' || (typeof value==='string' && /^\d+$/.test(value))) ||
      !Number.isSafeInteger(Number(value)) || Number(value)<0) throw Error('invalid_provider_data');
  return {day,views:Number(value)};
}

export async function fetchChannelViews(channel: Channel, get: Config, now = new Date()): Promise<DailyViews[]> {
  const last = shiftDay(reportDay(now,channel==='tiktok'?'UTC':'America/Los_Angeles'),-1);
  const first = shiftDay(last,-29);
  if (channel==='youtube') {
    const channelId=requireConfig(get,'SOCIAL_YOUTUBE_CHANNEL_ID');
    const token=await api('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({
      grant_type:'refresh_token',client_id:requireConfig(get,'SOCIAL_GOOGLE_CLIENT_ID'),
      client_secret:requireConfig(get,'SOCIAL_GOOGLE_CLIENT_SECRET'),refresh_token:requireConfig(get,'SOCIAL_YOUTUBE_REFRESH_TOKEN'),
    })});
    if (!token.access_token) throw Error('provider_error');
    const url=new URL('https://youtubeanalytics.googleapis.com/v2/reports');
    url.search=new URLSearchParams({ids:'channel=='+channelId,startDate:first,endDate:last,metrics:'views',dimensions:'day',sort:'day'}).toString();
    const report=await api(url,{headers:{Authorization:'Bearer '+token.access_token}});
    if (report.columnHeaders?.[0]?.name!=='day' || report.columnHeaders?.[1]?.name!=='views') throw Error('invalid_provider_data');
    return (report.rows ?? []).map(([day,value]:[string,number])=>row(day,value,first,last));
  }
  if (channel==='tiktok') {
    const url=new URL('https://business-api.tiktok.com/open_api/v1.3/business/get/');
    url.search=new URLSearchParams({business_id:requireConfig(get,'SOCIAL_TIKTOK_BUSINESS_ID'),fields:'["video_views"]',start_date:first,end_date:last}).toString();
    const report=await api(url,{headers:{'Access-Token':requireConfig(get,'SOCIAL_TIKTOK_ACCESS_TOKEN')}});
    if(report.code!==0 || !Array.isArray(report.data?.metrics)) throw Error('provider_error');
    return report.data.metrics.filter((m:{video_views?:unknown})=>m.video_views!=null)
      .map((m:{date:string;video_views:number})=>row(m.date,m.video_views,first,last));
  }
  // No fallback to the retired account's secrets.
  const account=requireConfig(get,'SOCIAL_INSTAGRAM_ENGLISH_ACCOUNT_ID');
  const access=requireConfig(get,'SOCIAL_INSTAGRAM_ENGLISH_ACCESS_TOKEN');
  if(!/^[0-9]+$/.test(account)) throw Error('wrong_account');
  const endpoint='https://graph.facebook.com/v24.0/'+account;
  const headers={Authorization:'Bearer '+access};
  const identity=await api(endpoint+'?fields=id,username',{headers});
  if(identity?.id!==account || identity?.username?.toLowerCase()!=='classddak_english') throw Error('wrong_account');
  const days=Array.from({length:30},(_,i)=>shiftDay(first,i));
  const result: DailyViews[]=[];
  // Stop at the first error. Never backfill the previous account's period.
  for(const day of days) {
    if(day<'2026-12-10') continue;
    const url=new URL(endpoint+'/insights');
    url.search=new URLSearchParams({metric:'views',period:'day',metric_type:'total_value',
      since:String(pacificMidnight(day)),until:String(pacificMidnight(shiftDay(day,1)))}).toString();
    const report=await api(url,{headers});
    if (!Array.isArray(report.data)) throw Error('invalid_provider_data');
    const value=report.data.find((m:{name:string})=>m.name==='views')?.total_value?.value;
    if(value!=null) result.push(row(day,value,first,last));
  }
  return result;
}
