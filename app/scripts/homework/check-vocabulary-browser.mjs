import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const {chromium,expect}=await import(process.env.PLAYWRIGHT_TEST_MODULE || '../../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs');
const gamesQA=process.env.HOMEWORK_GAMES_QA==='1';
const port=5522,origin='http://127.0.0.1:'+port;
const out=new URL('../../../tmp/vocabulary-schedules-20261213/',import.meta.url);await fs.mkdir(out,{recursive:true});
const server=spawn(process.execPath,[fileURLToPath(new URL('./material-server.mjs',import.meta.url))],{
 env:{...process.env,HOMEWORK_QA_PORT:String(port),HOMEWORK_VOCABULARY_QA:'1',HOMEWORK_SPEECH_QA:'1',HOMEWORK_REVIEW_QA:'1',HOMEWORK_PREF_QA:'1',HOMEWORK_STAMP_QA:'1',VITE_LEARNING_SENSORS_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
let browser;const errors=[];
try{
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Fixture startup timeout')),90000);
  server.stdout.on('data',b=>{if(String(b).includes('Local homework QA')){clearTimeout(timer);resolve();}});
  server.stderr.on('data',b=>process.stderr.write(b));server.once('exit',c=>{clearTimeout(timer);reject(Error('Fixture exited '+c));});});
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1280,height:1000}});
 page.setDefaultNavigationTimeout(50000);page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto(origin+'/homework');await page.getByRole('button',{name:'새 숙제 내기',exact:true}).click();
 await page.getByRole('tab',{name:'빈출 단어',exact:true}).click();
 await page.getByRole('checkbox',{name:'초등 필수 800 선택',exact:true}).check();
 await page.getByRole('button',{name:'숙제 구성으로'}).click();await page.getByRole('checkbox',{name:/단어 익히기/}).check();
 const regular=page.getByRole('button',{name:/일반 학습/}),personal=page.getByRole('button',{name:/맞춤 학습/});
 await expect(regular).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'학생에게 보내기 단계로'}).click();
 await expect(page.getByRole('radio',{name:'한 번만',exact:true})).toBeChecked();
 await page.getByRole('radio',{name:'매일',exact:true}).check();
 await expect(page.getByRole('radio',{name:'마감일까지',exact:true})).toBeChecked();
 await page.getByRole('button',{name:'이전',exact:true}).click();
 await personal.click();
 await expect(personal).toHaveAttribute('aria-pressed','true');
 await expect(page.getByText(/맞춤 학습 · 총/)).toBeVisible();
 await page.getByRole('button',{name:'2일',exact:true}).click();
 await expect(page.getByText(/맞춤 학습 · 총/)).toContainText('오늘부터 2일');
 await page.getByRole('button',{name:'학생에게 보내기 단계로'}).click();
 await expect(page.getByText(/맞춤 학습 · 총/)).toContainText('오늘부터 2일');
 await page.getByRole('button',{name:'이전',exact:true}).click();
 await regular.click();
 await page.getByRole('checkbox',{name:'하루 새 단어 수를 정해서 나누기'}).check();
 if(gamesQA){await page.getByRole('button',{name:'복습 게임 추가',exact:true}).click();const option=page.getByRole('dialog').getByRole('button',{name:/메모리 매치/});await expect(option).toBeEnabled();await option.click();await page.getByRole('dialog').getByRole('button',{name:'적용',exact:true}).click();}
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
 if(gamesQA){await page.getByRole('radio',{name:'외울 때까지',exact:true}).check();await page.getByRole('spinbutton',{name:'하루 새 단어 상한'}).fill('2');}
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
 const request=await issued;assert.equal(request.request().postDataJSON().args.p_draft.dailySchedule,gamesQA?'mastery':'target');assert.equal((await request.json()).error,null);
 assert.deepEqual(request.request().postDataJSON(),original);
 await page.evaluate(async()=>{
  const {saveDispatchReceipt,readDispatchReceipt,clearDispatchReceipt}=await import('/src/lib/homework/dispatchReceipt.ts');
  const value={request:crypto.randomUUID(),classId:'synthetic',studentIds:['synthetic'],project:null,due:'',draft:{id:'synthetic',revision:0,template:false,items:[],title:'x'.repeat(6000000),vocabulary:{version:1,dailyLimit:10}}};
  await saveDispatchReceipt('qa-large-receipt',value);const restored=await readDispatchReceipt('qa-large-receipt');
  if(restored.draft.title.length!==6000000)throw Error('Large receipt truncated');await clearDispatchReceipt('qa-large-receipt');
 });
 await page.goto(origin+'/s');await page.locator('input:not([type=tel]):not([type=checkbox])').first().fill('하늘');await page.locator('input[type=tel]').fill('01000000000');await page.locator('button[type=submit]').click();
 const card=page.getByRole('link').filter({hasText:'초등 필수 800'});await expect(card).toHaveCount(1);await expect(card).toContainText('확인 완료 0 /');await page.getByRole('dialog',{name:'음성 인식 설정'}).getByRole('button',{name:'닫기',exact:true}).click();await card.click();await page.waitForURL(/\/hw\/\d{6}/);
 await expect(page.getByText(/오늘 새 단어 \d+개 · 복습/)).toBeVisible();
 await page.screenshot({path:fileURLToPath(new URL('student-mobile.png',out)),fullPage:true});
 const gameRounds=await page.evaluate(async(gameMode)=>{
  const {hwOpenFromPortal,hwState,hwFinish}=await import('/src/lib/homework/studentApi.ts');const {savedToken}=await import('/src/lib/studentPortal.ts');const {supabase}=await import('/src/lib/supabase.ts');
  const token=await hwOpenFromPortal(savedToken(),location.pathname.split('/').pop());const state=await hwState(token);
  if(state.vocabulary.new>10||state.vocabulary.review>20)throw Error('Unbounded daily load');
  const words=new Map(state.items.filter(i=>i.config.block?.method==='material:learn').map(i=>[i.config.block.materialEntryId,i.config.block.text]));
  for(const i of state.items){if(gameMode && i.kind==='game')continue;if(i.content.questions.length){const r=await supabase.rpc('hw_submit',{p_token:token,p_item_id:i.id,p_q_index:0,p_response:words.get(i.content.questions[0].contentId),p_ms:1600,p_client_id:crypto.randomUUID()});if(r.error)throw Error(r.error.message);}
   const r=await supabase.rpc('hw_progress',{p_token:token,p_item_id:i.id,p_event:'item_complete',p_meta:{confirmed:true,meaningSeen:true,listenCount:2},p_client_id:crypto.randomUUID()});if(r.error)throw Error(r.error.message);}
  if(gameMode){const g=state.items.find(i=>i.kind==='game');if(!g)throw Error('Missing vocabulary game');return g.config.reviewPlay.rounds;}
  if(!(await hwFinish(token)).today_done)throw Error('Expected daily completion');return [];
 },gamesQA);
 if(gamesQA){await page.reload();await page.locator('.hw-native-memory').waitFor();
  await page.screenshot({path:fileURLToPath(new URL('vocabulary-game-mobile.png',out)),fullPage:true});
  const saved=page.waitForResponse(r=>r.url().endsWith('/test-rpc')&&r.request().postDataJSON().name==='hw_progress'&&r.request().postDataJSON().args.p_meta?.missedRounds);
  for(const q of gameRounds){const tile=page.locator('[data-left="'+q.id+'"]');await tile.click();await page.locator('[data-right="'+q.id+'"]').click();await expect.poll(async()=>!(await tile.count())||await tile.isDisabled()).toBe(true);}
  assert.equal((await (await saved).json()).error,null);
  await page.evaluate(async()=>{const {hwOpenFromPortal,hwFinish}=await import('/src/lib/homework/studentApi.ts');const {savedToken}=await import('/src/lib/studentPortal.ts');const token=await hwOpenFromPortal(savedToken(),location.pathname.split('/').pop());if(!(await hwFinish(token)).today_done)throw Error('Game completion not accepted');});
 }
 await page.reload();await expect(page.getByRole('heading',{name:'오늘 완료',exact:true})).toBeVisible();
 await page.goto(origin+'/s');await expect(card).toHaveCount(1);await expect(card).toContainText('오늘 완료');await expect(card).toContainText('확인 완료 0 /');assert.deepEqual(errors,[]);
 const speech=page.getByRole('dialog',{name:'음성 인식 설정'});
 if(await speech.isVisible())await speech.getByRole('button',{name:'닫기',exact:true}).click();
 await page.getByRole('button',{name:'내 기록',exact:true}).click();
 await expect(page.getByText('완료 · 초등 필수 800',{exact:false}).first()).toBeVisible();
 await expect(page.getByText('미완료 0',{exact:true})).toBeVisible();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:fileURLToPath(new URL('student-stamp.png',out)),fullPage:true});
 // Separate teacher storage for each dispatch. All requests go to the isolated PGlite fixture.
 for(const personalized of [false,true]) {
  const teacher=await browser.newPage({viewport:{width:1280,height:1000}});
  await teacher.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await teacher.goto(origin+'/homework');
  await teacher.getByRole('button',{name:'새 숙제 내기',exact:true}).click();
  await teacher.getByRole('tab',{name:'빈출 단어',exact:true}).click();
  await teacher.getByRole('checkbox',{name:'초등 필수 800 선택',exact:true}).check();
  await teacher.getByRole('button',{name:'숙제 구성으로'}).click();
  await teacher.getByRole('checkbox',{name:/단어 익히기/}).check();
  if(personalized) await teacher.getByRole('button',{name:/맞춤 학습/}).click();
  await teacher.getByRole('button',{name:'학생에게 보내기 단계로'}).click();
  await teacher.getByRole('checkbox',{name:'하늘',exact:true}).check();
  const result=teacher.waitForResponse(r=>r.url().endsWith('/test-rpc')&&r.request().postDataJSON().name==='hw_assign_draft');
  await teacher.getByRole('button',{name:'숙제 보내기',exact:true}).click();
  const response=await result;
  assert.equal((await response.json()).error,null);
  const sent=response.request().postDataJSON().args.p_draft;
  assert.equal(sent.vocabulary?.version,personalized?2:undefined);
  assert.equal(sent.dailySchedule,personalized?'deadline':undefined);
  await teacher.close();
 }
 console.log('PASS student stamp calendar after daily completion; frequent words regular / personalized / daily limit; three vocabulary choices/default; deadline validation; dispatch; lost-response reload/idempotent retry; 6MB durable receipt; mobile layout; bounded student day; reload and independent-recall status.'+(gamesQA?' Frequent-word picker enabled; actual memory game played and saved.':''));
}catch(error){console.log((await browser?.contexts()[0].pages()[0].locator('body').innerText())?.slice(-630));throw error;}finally{await browser?.close();server.kill();}
