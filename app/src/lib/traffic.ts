import { useEffect } from 'react';

type Surface = 'landing' | 'member';
export type LandingEntry = { channel:string; post?:string; profile?:boolean };
type Visit = { id:string; day:string; lastInput:number; ms:number; demo:boolean; source:string; entry?:LandingEntry };
const idleMs=60_000, sessionGap=30*60_000;
const memory=new Map<string,string>();
function read(key:string,shared=false) {
  try { return (shared?localStorage:sessionStorage).getItem(key) ?? memory.get(key); }
  catch { return memory.get(key); }
}
function write(key:string,value:string,shared=false) {
  memory.set(key,value);
  try { (shared?localStorage:sessionStorage).setItem(key,value); } catch { /* In-memory fallback for this page. */ }
}
const day=(time:number)=>new Date(time+9*3_600_000).toISOString().slice(0,10);
function savedVisit(key:string):Visit|undefined {
  try {
    const v=JSON.parse(read(key)??'null');
    if(v && typeof v.id==='string' && Number.isFinite(v.ms) && Number.isFinite(v.lastInput))return v;
  } catch { /* A stale storage record starts a new visit. */ }
}
function visitorId() {
  const key='cb.traffic.browser';
  const [old,stamp]=(read(key,true)??'').split('/');
  if(old && Date.now()-Number(stamp)<90*86_400_000)return old;
  const id=crypto.randomUUID();
  write(key,id+'/'+Date.now(),true);
  return id;
}
function source() {
  try {
    const params=new URL(location.href).searchParams;
    const campaign=params.get('utm_source')?.toLowerCase();
    const medium=params.get('utm_medium')?.toLowerCase();
    const paid=params.has('gclid') || params.has('n_ad') || ['cpc','ppc','paid','paidsearch','display'].includes(medium??'');
    if(campaign==='ig') return 'instagram';
    if((campaign==='google' || campaign==='naver') && medium==='organic' && !paid)return campaign+'_search';
    if(campaign) return ['naver','instagram','google','youtube','tiktok'].includes(campaign)?campaign:'other';
    if(!document.referrer)return 'direct';
    const url=new URL(document.referrer);
    if(url.origin===location.origin)return 'direct';
    const host=url.hostname;
    if(!paid && /^((m|s)\.)?search\.naver\.com$/.test(host))return 'naver_search';
    if(!paid && /^(www\.)?google\.(com|co\.kr)$/.test(host) && ['/', '/search','/webhp'].includes(url.pathname))return 'google_search';
    for(const [name,domains] of Object.entries({naver:['naver.com','naver.me'],instagram:['instagram.com'],google:['google.com','google.co.kr'],youtube:['youtube.com','youtu.be'],tiktok:['tiktok.com']})) {
      if(domains.some(domain=>url.hostname===domain || url.hostname.endsWith('.'+domain)))return name;
    }
  } catch { /* Unrecognized referrer. */ }
  return 'other';
}
const landingKey='cb.traffic.landing';
export function signupTrafficVisit() {
  const v=savedVisit(landingKey);
  return v && Date.now()-v.lastInput<sessionGap ? v.id : undefined;
}
let markDemo:(()=>void)|undefined;
export const recordLandingGame=()=>markDemo?.();

export function useTrafficVisit(surface:Surface, member?:string, token?:string, entry?:LandingEntry, enabled=true) {
  const channel=entry?.channel, post=entry?.post, profile=entry?.profile;
  useEffect(()=>{
    if(!enabled || (surface==='member' && (!member || !token)))return;
    const key=surface==='landing'?landingKey:'cb.traffic.member.'+member;
    const visitor=surface==='landing'?visitorId():member!;
    let visit=savedVisit(key);
    let cursor=Date.now(), foreground=false, lastSnapshot='';
    const visible=()=>!document.hidden && document.hasFocus();
    function send() {
      if(!visit)return;
      const tagged=!!visit.entry || ['youtube','tiktok','google_search','naver_search'].includes(visit.source);
      const snapshot=JSON.stringify({p_visit:visit.id,p_visitor:visitor,p_surface:surface,
        ...(tagged?{p_post:visit.entry?.post??null,p_profile:visit.entry?.profile??false}:{}),
        p_seconds:Math.min(86400,Math.floor(visit.ms/1000)),p_demo:visit.demo,p_source:visit.source});
      write(key,JSON.stringify(visit));
      if(snapshot===lastSnapshot)return;
      lastSnapshot=snapshot;
      const headers:Record<string,string>={apikey:import.meta.env.VITE_SUPABASE_ANON_KEY,'Content-Type':'application/json'};
      if(token)headers.Authorization='Bearer '+token;
      const rpc=tagged?'record_post_visit':'record_traffic_visit';
      void fetch(import.meta.env.VITE_SUPABASE_URL+'/rest/v1/rpc/'+rpc,{
        method:'POST',headers,body:snapshot,keepalive:true,
      }).then(r=>{if(!r.ok && lastSnapshot===snapshot)lastSnapshot='';})
        .catch(()=>{if(lastSnapshot===snapshot)lastSnapshot='';});
    }
    function accrue(now:number) {
      if(visit && foreground) {
        const midnight=Date.parse(visit.day+'T00:00:00+09:00')+86_400_000;
        visit.ms+=Math.max(0,Math.min(now,visit.lastInput+idleMs,midnight)-cursor);
      }
      cursor=now;
    }
    function activity() {
      if(!visible())return;
      const now=Date.now();
      if(foreground && visit && now-visit.lastInput<1000 && visit.day===day(now))return;
      accrue(now);
      const entryChanged=channel && (visit?.entry?.channel!==channel || visit?.entry?.post!==post || visit?.entry?.profile!==profile);
      const fresh=!visit || entryChanged || visit.day!==day(now) || now-visit.lastInput>=sessionGap;
      if(fresh) {
        if(foreground && visit)send();
        visit={id:crypto.randomUUID(),day:day(now),lastInput:now,ms:0,demo:false,source:channel??(surface==='landing'?source():'direct'),
          entry:channel?{channel,post,profile}:undefined};
      }
      visit!.lastInput=now;
      foreground=true;
      if(fresh || !lastSnapshot)send();
    }
    function flush() { accrue(Date.now()); if(foreground)send(); }
    function pause() { flush();foreground=false; }
    function visibility() { if(visible())activity();else pause(); }
    function heartbeat() {
      const now=Date.now();
      if(visible() && foreground && visit && visit.day!==day(now) && now-visit.lastInput<idleMs) activity();
      flush();
    }
    const demo=()=>{
      activity();
      if(visit && !visit.demo){visit.demo=true;send();}
    };
    if(surface==='landing')markDemo=demo;
    visibility();
    const timer=window.setInterval(heartbeat,20_000);
    const inputs=['pointerdown','keydown','scroll','pointermove'] as const;
    for(const event of inputs)window.addEventListener(event,activity,{capture:true,passive:true});
    window.addEventListener('focus',visibility);
    window.addEventListener('pageshow',visibility);
    window.addEventListener('blur',pause);
    window.addEventListener('pagehide',pause);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      pause();window.clearInterval(timer);
      for(const event of inputs)window.removeEventListener(event,activity,true);
      window.removeEventListener('focus',visibility);window.removeEventListener('pageshow',visibility);
      window.removeEventListener('blur',pause);window.removeEventListener('pagehide',pause);
      document.removeEventListener('visibilitychange',visibility);
      if(markDemo===demo)markDemo=undefined;
    };
  },[surface,member,token,channel,post,profile,enabled]);
}
