import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source=readFileSync(new URL('../../../supabase/functions/sync-social-views/providers.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {fetchChannelViews}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const now=new Date('2026-11-09T02:15:00Z');
const config=()=> 'fixture';
await assert.rejects(fetchChannelViews('instagram',()=>undefined,now),/not_connected/);
const windows=[];
globalThis.fetch=async raw=>{
  const u=new URL(raw);
  if(u.host==='oauth2.googleapis.com') return Response.json({access_token:'fixture'});
  if(u.host==='youtubeanalytics.googleapis.com'){
    assert.equal(u.searchParams.get('endDate'),'2026-11-07');
    return Response.json({columnHeaders:[{name:'day'},{name:'views'}],rows:[['2026-11-06',0]]});
  }
  if(u.host==='business-api.tiktok.com'){
    assert.equal(u.searchParams.get('end_date'),'2026-11-08');
    return Response.json({code:0,data:{metrics:[{date:'2026-11-07',video_views:'310'},{date:'2026-11-08'}]}});
  }
  assert.equal(u.host,'graph.facebook.com');
  const since=Number(u.searchParams.get('since')),until=Number(u.searchParams.get('until'));
  windows.push([since,until]);
  return Response.json({data:new Date(since*1000).toISOString().startsWith('2026-11-01')?[{name:'views',total_value:{value:101}}]:[]});
};
assert.deepEqual(await fetchChannelViews('youtube',config,now),[{day:'2026-11-06',views:0}]);
assert.deepEqual(await fetchChannelViews('tiktok',config,now),[{day:'2026-11-07',views:310}]);
assert.deepEqual(await fetchChannelViews('instagram',config,now),[{day:'2026-11-01',views:101}]);
assert.equal(windows.length,30);
assert.ok(windows.some(([s,e])=>e-s===25*3600));
globalThis.fetch=async()=>Response.json({code:40002});
await assert.rejects(fetchChannelViews('tiktok',config,now),/provider_error/);
console.log('PASS provider intervals, OAuth reporting query, account metrics, missing and zero views, DST and provider errors.');
