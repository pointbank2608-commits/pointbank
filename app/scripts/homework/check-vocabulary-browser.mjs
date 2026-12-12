import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const {chromium,expect}=await import(process.env.PLAYWRIGHT_TEST_MODULE || '../../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs');
const port=5522,origin='http://127.0.0.1:'+port;
const out=new URL('../../../tmp/vocabulary-schedules-20261213/',import.meta.url);await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,[fileURLToPath(new URL('./material-server.mjs',import.meta.url))],{
 env:{...process.env,HOMEWORK_QA_PORT:String(port),HOMEWORK_VOCABULARY_QA:'1',HOMEWORK_SPEECH_QA:'1',VITE_LEARNING_SENSORS_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
let browser;const errors=[];
try{
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Fixture startup timeout')),90000);
  server.stdout.on('data',b=>{if(String(b).includes('Local homework QA')){clearTimeout(timer);resolve();}});
  server.stderr.on('data',b=>process.stderr.write(b));server.once('exit',c=>{clearTimeout(timer);reject(Error('Fixture exited '+c));});});
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1280,height:1000}});
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto(origin+'/homework');await page.getByRole('button',{name:'새 숙제 내기',exact:true}).click();
 await page.getByRole('checkbox',{name:'빈출 단어',exact:true}).check();
 await page.getByRole('checkbox',{name:'이 단어집 선택',exact:true}).check();
 const title=await page.locator('.hw-frequent-book h3').boundingBox(),check=await page.locator('.hw-frequent-book input').boundingBox();assert.equal(title.x,check.x);
 await page.getByRole('button',{name:'숙제 구성으로'}).click();await page.getByRole('checkbox',{name:/단어 익히기/}).check();
 await page.getByRole('button',{name:'학생에게 보내기 단계로'}).click();
 await expect(page.getByRole('radio',{name:'외울 때까지',exact:true})).toBeChecked();
 await expect(page.getByRole('radio',{name:'한 번만',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'마감일 · 필수'})).toHaveCount(0);
 await page.getByRole('checkbox',{name:'하늘',exact:true}).check();const send=page.getByRole('button',{name:'숙제 보내기',exact:true});await expect(send).toBeEnabled();
 await page.getByRole('radio',{name:'마감일까지',exact:true}).check();await expect(send).toBeDisabled();
 await page.getByRole('button',{name:'마감일 · 필수'}).click();await page.getByRole('dialog').getByRole('button',{name:'완료',exact:true}).click();await expect(send).toBeEnabled();
 await page.getByRole('radio',{name:'마감일까지 외우도록',exact:true}).check();await expect(send).toBeDisabled();await expect(page.getByRole('alert')).toContainText('최소');
 await page.getByRole('button',{name:'마감일 · 필수'}).click();await page.getByRole('button',{name:'다음 달',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/^\d{4}-\d{2}-15$/}).click();await page.getByRole('dialog').getByRole('button',{name:'완료',exact:true}).click();await expect(send).toBeEnabled();
 await page.locator('.hw-studio').screenshot({path:fileURLToPath(new URL('teacher-desktop.png',out))});
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('.hw-studio').screenshot({path:fileURLToPath(new URL('teacher-mobile.png',out))});
 let loseResponse=true;
 await page.route('**/test-rpc',async route=>{
  if(route.request().postDataJSON().name==='hw_assign_draft'&&loseResponse){loseResponse=false;await route.fetch();await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({error:{message:'simulated response loss'}})});}
  else await route.continue();
 });
 const lost=page.waitForResponse(r=>r.url().endsWith('/test-rpc')&&r.request().postDataJSON().name==='hw_assign_draft');await send.click();
 const original=(await lost).request().postDataJSON();await expect(page.getByRole('alert')).toContainText('simulated response loss');
 assert.equal(await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([key])=>key.endsWith('.sending'))[1]).storage),'indexedDB');
 await page.reload();await page.getByRole('button',{name:'새 숙제 내기',exact:true}).click();await page.getByRole('button',{name:'이전 발송 요청 확인',exact:true}).click();await expect(send).toBeEnabled();
 const issued=page.waitForResponse(r=>r.url().endsWith('/test-rpc')&&r.request().postDataJSON().name==='hw_assign_draft');await send.click();
 const request=await issued;assert.equal(request.request().postDataJSON().args.p_draft.dailySchedule,'target');assert.equal((await request.json()).error,null);
 assert.deepEqual(request.request().postDataJSON(),original);
 await page.evaluate(async()=>{
  const {saveDispatchReceipt,readDispatchReceipt,clearDispatchReceipt}=await import('/src/lib/homework/dispatchReceipt.ts');
  const value={request:crypto.randomUUID(),classId:'synthetic',studentIds:['synthetic'],project:null,due:'',draft:{id:'synthetic',revision:0,template:false,items:[],title:'x'.repeat(6000000),vocabulary:{version:1,dailyLimit:10}}};
  await saveDispatchReceipt('qa-large-receipt',value);const restored=await readDispatchReceipt('qa-large-receipt');
  if(restored.draft.title.length!==6000000)throw Error('Large receipt truncated');await clearDispatchReceipt('qa-large-receipt');
 });
 await page.goto(origin+'/s');await page.locator('input:not([type=tel]):not([type=checkbox])').first().fill('하늘');await page.locator('input[type=tel]').fill('01000000000');await page.locator('button[type=submit]').click();
 const card=page.getByRole('link').filter({hasText:'초등 필수 800'});await expect(card).toHaveCount(1);await expect(card).toContainText('확인 완료 0 /');await card.click();await page.waitForURL(/\/hw\/\d{6}/);
 await expect(page.getByText(/오늘 새 단어 \d+개 · 복습/)).toBeVisible();
 await page.screenshot({path:fileURLToPath(new URL('student-mobile.png',out)),fullPage:true});
 await page.evaluate(async()=>{
  const {hwOpenFromPortal,hwState,hwFinish}=await import('/src/lib/homework/studentApi.ts');const {savedToken}=await import('/src/lib/studentPortal.ts');const {supabase}=await import('/src/lib/supabase.ts');
  const token=await hwOpenFromPortal(savedToken(),location.pathname.split('/').pop());const state=await hwState(token);
  if(state.vocabulary.new>10||state.vocabulary.review>20)throw Error('Unbounded daily load');
  const words=new Map(state.items.filter(i=>i.config.block?.method==='material:learn').map(i=>[i.config.block.materialEntryId,i.config.block.text]));
  for(const i of state.items){if(i.content.questions.length){const r=await supabase.rpc('hw_submit',{p_token:token,p_item_id:i.id,p_q_index:0,p_response:words.get(i.content.questions[0].contentId),p_ms:1600,p_client_id:crypto.randomUUID()});if(r.error)throw Error(r.error.message);}
   const r=await supabase.rpc('hw_progress',{p_token:token,p_item_id:i.id,p_event:'item_complete',p_meta:{confirmed:true,meaningSeen:true,listenCount:2},p_client_id:crypto.randomUUID()});if(r.error)throw Error(r.error.message);}
  if(!(await hwFinish(token)).today_done)throw Error('Expected daily completion');
 });
 await page.reload();await expect(page.getByRole('heading',{name:'오늘 완료',exact:true})).toBeVisible();
 await page.goto(origin+'/s');await expect(card).toHaveCount(1);await expect(card).toContainText('오늘 완료');await expect(card).toContainText('확인 완료 0 /');assert.deepEqual(errors,[]);
 console.log('PASS checkbox alignment; three vocabulary choices/default; deadline validation; target plan dispatch; lost-response reload/idempotent retry; 6MB durable receipt; mobile layout; bounded student day; reload and independent-recall status.');
}finally{await browser?.close();server.kill();}
