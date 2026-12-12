import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
process.env.VITE_LEARNING_SENSORS_ENABLED='false';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
process.on('uncaughtException',e=>{console.error(JSON.stringify({message:e.message,position:e.position,where:e.where,stack:e.stack?.split('\n').slice(-4)}));process.exit(1);});
const root=fileURLToPath(new URL('../../',import.meta.url));
const repo=new URL('../../../',import.meta.url),out=new URL('tmp/ttukttak-voca-20261212/',repo);
await fs.mkdir(out,{recursive:true});
const book=JSON.parse(await fs.readFile(new URL('app/public/voca/ttukttak-v1.json',repo),'utf8'));
const bank=JSON.parse(await fs.readFile(process.env.VOCA_BANK_FIXTURE,'utf8')).rows;
const db=new PGlite(),uid='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select '${uid}'::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
await db.exec(await fs.readFile(new URL('supabase/142_ttukttak_voca.sql',repo),'utf8'));
await db.query('insert into voca_books values($1,$2,$3)',[book.id,book.title,book.version]);
await db.query(`insert into voca_entries select $1,$2,(x->>'no')::int,x from jsonb_array_elements($3::jsonb) x`,[book.id,book.version,JSON.stringify(book.items)]);
const calls=[];let loseResponse=true;
const params={voca_summary:['p_book'],voca_start:['p_book','p_band','p_new_limit'],voca_state:['p_run'],voca_act:['p_run','p_request','p_revision','p_action','p_value'],voca_expose:['p_book','p_version','p_no'],voca_sensor_report:['p_run','p_events']};
const server=await createServer({root,logLevel:'error',server:{host:'127.0.0.1',port:5549,strictPort:true},plugins:[{name:'voca-test',enforce:'pre',load(id){
 const p=id.replaceAll('\\','/');
 if(p.endsWith('/src/context/AuthContext.tsx'))return `export const useAuth=()=>({session:{user:{id:'${uid}'}},profile:{id:'${uid}'},academy:{id:'academy-a'},isStaff:true,isAdmin:false,hasFullAccess:true});`;
 if(p.endsWith('/src/lib/features.ts'))return 'export const useFeature=()=>true;';
 if(p.endsWith('/src/lib/supabase.ts'))return `export const supabase={rpc:async(name,args)=>{const r=await fetch('/__voca_rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,args})});return r.json();},from:()=>({select:()=>({eq:()=>Promise.resolve({data:[],error:null})})})};`;
 },configureServer(s){s.middlewares.use(async(req,res,next)=>{
 try{
  if(req.url==='/__bank'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(bank));return;}
  if(req.url?.startsWith('/__voca-test')){res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml(req.url,'<html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/scripts/voca/test-harness.tsx"></script></html>'));return;}
  if(req.url==='/__voca_rpc'){
   let body='';for await(const chunk of req)body+=chunk;const {name,args}=JSON.parse(body);assert.ok(params[name]);calls.push({name,args});
   const ordered=params[name].map(k=>k==='p_events'?JSON.stringify(args[k]):args[k]);
   const value=(await db.query(`select public.${name}(${ordered.map((_,i)=>'$'+(i+1)).join(',')}) as value`,ordered)).rows[0].value;
   res.setHeader('Content-Type','application/json');
   if(name==='voca_act'&&args.p_action==='answer'&&loseResponse){loseResponse=false;res.end(JSON.stringify({error:{message:'response lost'}}));return;}
   res.end(JSON.stringify({data:value,error:null}));return;
  }
 }catch(e){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:{message:e.message}}));return;}next();
 });}}]});
await server.listen();let browser;const errors=[];const checks=[];
try{
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:1000}});page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5549/__voca-test?panel');await page.getByRole('heading',{name:'초등 필수 800',exact:true}).waitFor();
 assert.match(await page.locator('.hw-frequent-book').innerText(),/800개/);
 const a=await page.locator('.hw-frequent-essential').boundingBox(),b=await page.locator('.hw-frequent-bands').boundingBox();assert.ok(a.y<b.y);checks.push('essential books precede levels and topics');
 await page.getByRole('checkbox',{name:'이 단어집 선택'}).check();assert.match(await page.locator('.hw-frequent-footer').innerText(),/선택한 자료 1개/);
 await page.getByRole('button',{name:'이 단어집 선택 단어 미리보기'}).click();assert.equal(await page.locator('.hw-frequent-book .hw-frequent-words li').count(),50);
 await page.locator('.hw-frequent-book').getByRole('button',{name:'다음',exact:true}).click();assert.match(await page.locator('.hw-frequent-page').innerText(),/51~100/);checks.push('whole-book selection; paginated preview');
 await page.getByRole('button',{name:'중등',exact:true}).click();await page.getByRole('heading',{name:'중등 필수 1,200'}).waitFor();assert.match(await page.locator('.hw-frequent-book').innerText(),/1,200개/);
 await page.getByRole('button',{name:'고등',exact:true}).click();assert.match(await page.locator('.hw-frequent-book').innerText(),/교육과정 핵심 1,000/);checks.push('three school levels and high-school extension');
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:fileURLToPath(new URL('school-books-mobile.png',out)),fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.goto('http://127.0.0.1:5549/__voca-test');await page.getByRole('button',{name:'오늘 학습 시작',exact:true}).waitFor();await page.getByRole('button',{name:'오늘 학습 시작',exact:true}).click();await page.getByRole('button',{name:'답 확인',exact:true}).waitFor();
 const run=calls.find(c=>c.name==='voca_start');assert.equal(run.args.p_new_limit,10);assert.equal(await page.locator('.voca-details').count(),0);
 const id=(await db.query('select id from voca_runs limit 1')).rows[0].id;const solution=(await db.query('select voca_question($1) q',[id])).rows[0].q.solution;
 await page.getByRole('textbox',{name:'영어 답'}).fill(solution);await page.getByRole('button',{name:'답 확인',exact:true}).click();await page.getByRole('alert').waitFor();
 await page.getByRole('button',{name:'답 확인',exact:true}).click();await page.getByRole('heading',{name:'맞았어요。'.replace('。','.')}).waitFor();assert.equal((await db.query('select count(*)::int n from voca_attempts')).rows[0].n,1);checks.push('server grading; lost response retry creates one answer');
 assert.match(await page.locator('.voca-details').innerText(),/미국식 발음/);assert.match(await page.locator('.voca-details').innerText(),/뜻별 유의어·반의어/);
 await page.reload();await page.getByRole('button',{name:'오늘 학습 이어서'}).click();await page.getByRole('heading',{name:'맞았어요.'}).waitFor();checks.push('account progress resumes after reload');
 await page.screenshot({path:fileURLToPath(new URL('personal-study-mobile.png',out)),fullPage:true});
 await page.getByRole('button',{name:'확인했어요 · 다음'}).click();await page.getByRole('button',{name:'힌트 보기'}).click();await page.getByText(/첫 글자:/).waitFor();checks.push('hint is displayed and tracked');
 await page.getByRole('button',{name:'단어장 홈'}).click();await page.getByRole('button',{name:'전체 단어장 둘러보기'}).click();await page.getByRole('textbox',{name:'검색'}).fill('abandon');await page.locator('.voca-word-list button').first().click();await page.locator('.voca-details').waitFor();checks.push('search and sense-aware reference');
 let referenceFetches=0;const referencePage=await browser.newPage();referencePage.on('request',r=>{if(r.url().includes('/voca/ttukttak-v1.json'))referenceFetches++;});
 await referencePage.goto('http://127.0.0.1:5549/__voca-test?reference');await referencePage.getByText('발음·유의어·반의어 더 보기').waitFor();assert.equal(referenceFetches,0);
 await referencePage.getByText('발음·유의어·반의어 더 보기').click();await referencePage.locator('.voca-details').waitFor();assert.equal(referenceFetches,1);assert.ok(!(await referencePage.locator('.voca-details').innerText()).includes('astir'));checks.push('student reference loads on request and preserves preposition sense');
 assert.deepEqual(errors,[]);await fs.writeFile(new URL('browser-checks.json',out),JSON.stringify({checks,passed:checks.length,errors},null,2));console.log(JSON.stringify({checks,errors}));
}finally{await browser?.close();await server.close();await db.close();}
