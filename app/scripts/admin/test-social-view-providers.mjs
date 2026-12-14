import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source=readFileSync(new URL('../../../supabase/functions/sync-social-views/providers.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {fetchChannelViews}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const now=new Date('2027-11-10T02:15:00Z');
const config=k=>k==='SOCIAL_INSTAGRAM_ENGLISH_ACCOUNT_ID'?'123':'fixture';
await assert.rejects(fetchChannelViews('instagram',()=>undefined,now),/not_connected/);
const windows=[];
globalThis.fetch=async raw=>{
  const u=new URL(raw);
  if(u.host==='oauth2.googleapis.com') return Response.json({access_token:'fixture'});
  if(u.host==='youtubeanalytics.googleapis.com'){
    assert.equal(u.searchParams.get('endDate'),'2027-11-08');
    return Response.json({columnHeaders:[{name:'day'},{name:'views'}],rows:[['2027-11-06',0]]});
  }
  if(u.host==='business-api.tiktok.com'){
    assert.equal(u.searchParams.get('end_date'),'2027-11-09');
    return Response.json({code:0,data:{metrics:[{date:'2027-11-07',video_views:'310'},{date:'2027-11-08'}]}});
  }
  assert.equal(u.host,'graph.facebook.com');
  if(u.pathname==='/v24.0/123') return Response.json({id:'123',username:'classddak_english'});
  assert.equal(u.pathname,'/v24.0/123/insights');
  const since=Number(u.searchParams.get('since')),until=Number(u.searchParams.get('until'));
  windows.push([since,until]);
  return Response.json({data:new Date(since*1000).toISOString().startsWith('2027-11-07')?[{name:'views',total_value:{value:101}}]:[]});
};
assert.deepEqual(await fetchChannelViews('youtube',config,now),[{day:'2027-11-06',views:0}]);
assert.deepEqual(await fetchChannelViews('tiktok',config,now),[{day:'2027-11-07',views:310}]);
assert.deepEqual(await fetchChannelViews('instagram',config,now),[{day:'2027-11-07',views:101}]);
assert.equal(windows.length,30);
assert.ok(windows.some(([s,e])=>e-s===25*3600));
windows.length=0;
await fetchChannelViews('instagram',config,new Date('2026-12-14T19:20:00Z'));
assert.equal(windows.length,4);
assert.equal(windows[0][0],Date.parse('2026-12-10T08:00:00Z')/1000);
await assert.rejects(fetchChannelViews('instagram',k=>k.includes('ENGLISH')?undefined:'legacy',now),/not_connected/);
let requests=0;
globalThis.fetch=async()=>{requests++;return Response.json({id:'123',username:'classddak'});};
await assert.rejects(fetchChannelViews('instagram',config,now),/wrong_account/);
assert.equal(requests,1);
globalThis.fetch=async()=>Response.json({error:{code:190}},{status:400});
await assert.rejects(fetchChannelViews('instagram',config,now),/auth/);
globalThis.fetch=async()=>Response.json({},{status:429});
await assert.rejects(fetchChannelViews('instagram',config,now),/rate_limit/);
globalThis.fetch=async()=>Response.json({code:40002});
await assert.rejects(fetchChannelViews('tiktok',config,now),/provider_error/);
console.log('PASS provider intervals, OAuth reporting query, account metrics, missing and zero views, DST and provider errors.');
