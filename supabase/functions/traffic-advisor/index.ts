import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.109.0';
import { buildFacts, method, sections, validHistory, type Fact } from './analysis.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const finding = {
  type:'object', additionalProperties:false, required:['text','evidence'],
  properties:{ text:{type:'string'}, evidence:{type:'array',items:{type:'string'}} },
};

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'POST') return json({ error:'method' },405);
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({error:'unauthorized'},401);
  const body = await request.json().catch(()=>null);
  if (!body || ![1,7,30].includes(body.days) || !['ko','en'].includes(body.language) ||
      typeof body.question !== 'string' || body.question.length > 1000 || !validHistory(body.history))
    return json({error:'invalid_request'},400);
  const question = body.question.trim();
  const keys = question ? ['reply'] : [...sections];
  try {
    // Both RPCs enforce platform admin access using the caller's JWT, before any model call.
    const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{
      global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false},
    });
    const [overview, acquisition] = await Promise.all(['admin_traffic_overview','admin_acquisition_with_views']
      .map(name=>db.rpc(name,{p_days:body.days})));
    const dbError = overview.error ?? acquisition.error;
    if (dbError) return json({error:'metrics_unavailable'},dbError.code==='42501' ? 403 : 503);
    const facts = buildFacts(overview.data,acquisition.data,body.language==='en');
    const attributionNote = facts.find(f=>f.id==='attribution_note')?.text;
    const input = JSON.stringify({ days:body.days, asOf:overview.data.asOf, trackingSince:overview.data.since,
      facts, conversation:body.history, question });
    // Do not silently drop posts or generate partial advice if this report outgrows one request.
    if (input.length>200000) return json({error:'report_too_large'},413);
    const apiKey = Deno.env.get('OPENAI_API_KEY');
    if (!apiKey) return json({error:'not_configured'},503);
    const result = await fetch('https://api.openai.com/v1/responses', {
      method:'POST',signal:AbortSignal.timeout(55_000),
      headers:{authorization:'Bearer '+apiKey,'content-type':'application/json'},
      body:JSON.stringify({
        model:Deno.env.get('ADMIN_AI_MODEL') || 'gpt-4.1-mini',store:false,max_output_tokens:2600,
        instructions:method+' Output in '+(body.language==='en'?'English.':'Korean.')+
          (attributionNote ? ' An attribution_note is present. Treat incomplete attribution as the first diagnostic priority. In the briefing cite attribution_note under bottleneck. Never say every visitor abandoned, that signup is broken, or that confirmed accounts belong to the arriving browsers. In the experiment specify a trace from a tagged arrival through email confirmation before changing the UI. In follow-ups apply these distinctions when relevant.' : '')+
          ' Be concise. Each field needs 1–3 exact fact IDs. For bottleneck give count lost, denominator, possible reason and how to distinguish tracking loss. For experiment specify one action and how to judge the result.',
        input, text:{format:{type:'json_schema',name:'traffic_advice',strict:true,schema:{
          type:'object',additionalProperties:false,required:keys,properties:Object.fromEntries(keys.map(k=>[k,finding])),
        }}},
      }),
    });
    if (!result.ok) return json({error:'model_unavailable'},result.status===429?429:502);
    const data = await result.json();
    const message = data.output?.find((item: {type:string})=>item.type==='message');
    const output = message?.content?.find((part:{type:string})=>part.type==='output_text')?.text;
    if (data.status!=='completed' || !output) return json({error:'incomplete'},502);
    const parsed = JSON.parse(output);
    const lookup = new Map(facts.map(f=>[f.id,f]));
    const items = keys.map(key=>{
      const item = parsed[key];
      if (typeof item?.text!=='string' || !item.text.trim() || !Array.isArray(item.evidence) ||
          !item.evidence.length || item.evidence.some((id:unknown)=>typeof id!=='string'||!lookup.has(id))) throw Error('Invalid evidence');
      const ids = [...new Set<string>(item.evidence)].slice(0,3);
      return {key,text:item.text,evidence:ids.map(id=>(lookup.get(id) as Fact).text)};
    });
    return json({asOf:overview.data.asOf,days:body.days,attributionNote,items});
  } catch {
    return json({error:'analysis_failed'},502);
  }
});
