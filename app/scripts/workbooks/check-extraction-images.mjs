import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from '../../node_modules/typescript/lib/typescript.js';

const transpile = source => ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(transpile(source)).toString('base64');
function loadModule(path) {
  return moduleUrl(readFileSync(path,'utf8').replace(/from '([.][^']+\.ts)'/g,
    (_,dep)=>'from '+JSON.stringify(loadModule(new URL(dep,path)))));
}
const originalFetch = globalThis.fetch;
const originalDeno = globalThis.Deno;
const config = { OPENAI_API_KEY: 'test-key', SUPABASE_URL: 'https://extraction.invalid', SUPABASE_ANON_KEY: 'test-anon', SUPABASE_SERVICE_ROLE_KEY:'test-service' };
let handler;
let reservations = 0;
const providerRequests = [];
const meter=[];
const settlements=[];
let pagesAvailable=true;
try {
  globalThis.Deno = { env: { get: key => config[key] }, serve: callback => { handler = callback; } };
  globalThis.fetch = async (url, options) => {
    if (url.includes('/academy_material_ai_jobs?')) {
      assert.equal(options.headers.apikey,'test-service');
      meter.push(JSON.parse(options.body));return new Response(null,{status:204});
    }
    if (url.endsWith('/rpc/tier_vocab_scan_available')) return Response.json(true);
    if (url.endsWith('/rpc/reserve_vocab_pages')) {
      assert.equal(options.headers.apikey,'test-service');
      return Response.json(pagesAvailable);
    }
    if (url.endsWith('/rpc/finish_vocab_scan')) {
      settlements.push(JSON.parse(options.body));
      return new Response(null,{status:204});
    }
    if (url.endsWith('/rpc/reserve_textbook_extraction')) {
      reservations++;
      return Response.json(true);
    }
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body);
    providerRequests.push(body);
    assert.ok(body.input[0].content.every(part => ['input_text', 'input_image'].includes(part.type)));
    return Response.json({ model:'gpt-4.1-mini-2025-04-14',usage:{input_tokens:1000,input_tokens_details:{cached_tokens:200},output_tokens:100},status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text',
      text: JSON.stringify({ words: [{ text: 'river', meaning: '강', page: 1, meaningSuggested: true }], sentences: [], unclearPages: [] }),
    }] }] });
  };
  await import(loadModule(new URL('../../../supabase/functions/extract-textbook/index.ts',import.meta.url)));
  const request = files => {
    const form = new FormData();
    form.set('academy', '10000000-0000-4000-8000-000000000001');
    for (const file of files) form.append('files', file);
    return new Request('https://extraction.invalid/extract-textbook', { method: 'POST', headers: { authorization: 'Bearer test' }, body: form });
  };
  assert.equal((await handler(request([new File(['%PDF-1.4'], 'book.pdf', { type: 'application/pdf' })]))).status, 400);
  assert.equal((await handler(request([new File(['%PDF-1.4'], 'fake.jpg', { type: 'image/jpeg' })]))).status, 400);
  assert.equal(reservations, 0);
  assert.equal(providerRequests.length, 0);
  const image = () => new File([new Uint8Array([255, 216, 255, 224, 0, 0, 0, 0, 0, 0, 0, 0])], 'page.jpg', { type: 'image/jpeg' });
  assert.equal((await handler(request(Array.from({ length: 7 }, image)))).status, 400);
  const response = await handler(request(Array.from({ length: 3 }, image)));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).words[0].text, 'river');
  assert.equal(reservations, 1);
  assert.equal(providerRequests[0].input[0].content.filter(part => part.type === 'input_image').length, 3);
  assert.equal(providerRequests[0].store, false);
  const last=meter.at(-1);
  assert.deepEqual([last.state,last.pages,last.delivered_pages,last.kind],['completed',3,1,'scan']);
  assert.equal(last.attempts[0].usd,0.0005);
  assert.equal(new Set(meter.map(j=>j.id)).size,1);
  assert.deepEqual(settlements.map(s=>s.p_delivered),[1]);
  pagesAvailable=false;
  const blocked=await handler(request([image()]));
  assert.equal(blocked.status,429);
  assert.equal((await blocked.json()).error,'pageAllowanceExceeded');
  assert.equal(providerRequests.length,1);
  console.log('PASS image-only provider requests, PDF rejection before quota reservation, signature validation, and file count limits');
} finally {
  globalThis.fetch = originalFetch;
  if (originalDeno === undefined) delete globalThis.Deno; else globalThis.Deno = originalDeno;
}
