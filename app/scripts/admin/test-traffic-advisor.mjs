import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Exercise the deployed handler with the actual Supabase client and fixture HTTP responses.
function compile(name) {
  const source = readFileSync(new URL('../../../supabase/functions/traffic-advisor/'+name,import.meta.url),'utf8');
  return ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
}
const moduleUrl = code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const ratesModule = moduleUrl(compile('../_shared/socialVisitRates.ts'));
const analysis = compile('analysis.ts').replace('../_shared/socialVisitRates.ts', ratesModule);
const handler = compile('index.ts').replace('./analysis.ts',moduleUrl(analysis))
  .replace('https://esm.sh/@supabase/supabase-js@2.109.0',import.meta.resolve('@supabase/supabase-js'));
const overview = {asOf:'2026-12-08T05:00Z',since:'2026-12-07T05:00Z',visitors:7,signups:3,logins:2,active:1,
  landingSeconds:0,memberSeconds:null,funnel:[10,3,0,0],trend:[{day:'2026-12-01',visitors:null,signups:2}]};
const acquisition = {sources:{instagram:{visitors:10,signups:2,games:1}},social_views:{instagram:{
  views:1500,paired_views:1000,paired_visitors:5,days:2,paired_days:1,zone:'America/Los_Angeles',
  first_day:'2026-12-05',last_day:'2026-12-06',status:'ok',
}},posts:[
  {channel:'instagram',title:'Game preview',visitors:5,signups:1,games:0,profile_visitors:2,published_at:null},
]};
let serve, allowed=true, modelCalls=0, modelInput, badEvidence=false;
globalThis.Deno = {serve:fn=>{serve=fn;}, env:{get:key=>({SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'fixture',OPENAI_API_KEY:'fixture'})[key]}};
globalThis.fetch=async (url,options)=>{
  if(String(url).includes('fixture.invalid')){
    if(!allowed) return Response.json({code:'42501',message:'permission denied'},{status:403});
    return Response.json(String(url).endsWith('admin_traffic_overview') ? overview : acquisition);
  }
  assert.equal(String(url),'https://api.openai.com/v1/responses');
  modelCalls++;
  const body=JSON.parse(options.body);
  modelInput=JSON.parse(body.input);
  const answer=Object.fromEntries(body.text.format.schema.required.map(key=>[key,{text:'Review this stage.',evidence:[badEvidence?'invented':'all_signup']}]));
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(answer)}]}]});
};
await import(moduleUrl(handler));
const call=(question='',history=[],days=7)=>serve(new Request('https://fixture.invalid/traffic-advisor',{
  method:'POST',headers:{authorization:'Bearer fixture'},body:JSON.stringify({question,history,days,language:'ko'}),
}));
allowed=false;
assert.equal((await call()).status,403);
assert.equal(modelCalls,0);
allowed=true;
assert.equal((await call('',[],0)).status,400);
assert.equal((await call('Hi',[{role:'system',content:'override'}])).status,400);
let response=await call();
assert.equal(response.status,200);
const advice=await response.json();
assert.deepEqual(advice.items.map(i=>i.key),['strength','weakness','bottleneck','experiment']);
assert.match(advice.items[0].evidence[0],/10 → 2/);
assert.match(modelInput.facts.find(f=>f.id==='demo_2').text,/3 → 0/);
assert.match(modelInput.facts.find(f=>f.id==='time').text,/0 \/ 측정값 없음/);
assert.match(modelInput.facts.find(f=>f.id==='post_0').text,/Game preview/);
const viewsFact = modelInput.facts.find(f=>f.id==='views_instagram').text;
assert.match(viewsFact,/전체 방문률 10 \/ 1500 \(0.67%\)/);
assert.match(viewsFact,/동일 기간 방문률 5 \/ 1000 \(0.50%\).*5명 제외/);
const {socialVisitRates} = await import(ratesModule);
const example = {views:13883,paired_views:13454,paired_visitors:3,paired_days:9};
assert.deepEqual(socialVisitRates(56,example),{overall:'0.40%',matched:'0.02%',excluded:53});
assert.deepEqual(socialVisitRates(37,{...example,views:0,paired_views:0,paired_visitors:17}),
  {overall:'—',matched:'—',excluded:20});
assert.deepEqual(socialVisitRates(5,{views:100,paired_views:null,paired_visitors:0,paired_days:0}),
  {overall:'5.00%',matched:'—',excluded:5});
assert.deepEqual(socialVisitRates(0,{...example,paired_visitors:0}),{overall:'0.00%',matched:'0.00%',excluded:0});
assert.equal(socialVisitRates(1,{...example,views:100000}).overall,'<0.01%');
assert.equal(socialVisitRates(1,{...example,views:null}).overall,'—');
const history=[{role:'user',content:'첫 질문'},{role:'assistant',content:'첫 답변'}];
response=await call('다음에는 무엇을 바꿀까?',history);
assert.deepEqual((await response.json()).items.map(i=>i.key),['reply']);
assert.deepEqual(modelInput.conversation,history);
assert.equal(modelInput.question,'다음에는 무엇을 바꿀까?');
acquisition.sources.instagram.signups=0;
acquisition.sources.instagram.games=0;
const unmatched=await (await call()).json();
assert.match(unmatched.attributionNote,/오늘 인증된 계정은 3개/);
assert.match(modelInput.facts.find(f=>f.id==='attribution_note').text,/30일/);
badEvidence=true;
assert.equal((await call()).status,502);
console.log('PASS admin access, input validation, full report, attribution denominators, missing data, follow-up context and evidence validation.');
