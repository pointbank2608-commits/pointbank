import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium,expect} from '../../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs';

const port=5519;
const origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,[fileURLToPath(new URL('./material-server.mjs',import.meta.url))],{
  env:{...process.env,HOMEWORK_QA_PORT:String(port)},stdio:['ignore','pipe','pipe']});
let browser;
try {
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Fixture startup timeout')),90000);
    server.stdout.on('data',b=>{if(String(b).includes('Local homework QA')) {clearTimeout(timer);resolve();}});
    server.stderr.on('data',b=>process.stderr.write(b));
    server.once('exit',code=>{clearTimeout(timer);reject(Error('Fixture exited '+code));});
  });
  browser=await chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const page=await context.newPage();
  await page.goto(origin+'/homework');
  await page.getByRole('button',{name:'새 숙제 내기',exact:true}).click();
  await page.getByRole('checkbox',{name:'단어',exact:true}).check();
  await page.getByRole('button',{name:/단어장 · Family Road Trip/}).click();
  await page.getByRole('button',{name:'전체 해제',exact:true}).click();
  await page.getByRole('checkbox',{name:/road.*길/}).check();
  await page.getByRole('button',{name:'숙제 구성으로'}).click();
  await page.getByRole('checkbox',{name:/가리고 쓰기/}).check();
  await page.getByRole('button',{name:'학생에게 보내기 단계로'}).click();
  await expect(page.getByRole('radio',{name:'한 번만'})).toBeChecked();
  await page.getByRole('checkbox',{name:'하늘',exact:true}).check();
  const send=page.getByRole('button',{name:'숙제 보내기',exact:true});
  await page.getByRole('radio',{name:'매일',exact:true}).check();
  await expect(send).toBeDisabled();
  await page.getByRole('button',{name:'마감일 · 필수'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'완료',exact:true}).click();
  await expect(send).toBeEnabled();
  await page.getByRole('radio',{name:'다 외울 때까지'}).check();
  await expect(send).toBeEnabled();
  await page.getByRole('button',{name:'지우기',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'마감일 없이'})).toContainText('단어 1개');
  const issued=page.waitForResponse(r=>r.url().endsWith('/test-rpc') && r.request().postDataJSON().name==='hw_assign_draft');
  await send.click();
  assert.equal((await (await issued).json()).error,null);
  await page.goto(origin+'/s');
  await page.locator('input:not([type=tel]):not([type=checkbox])').first().fill('하늘');
  await page.locator('input[type=tel]').fill('01000000000');
  await page.locator('button[type=submit]').click();
  const card=page.getByRole('link').filter({hasText:'Family Road Trip'});
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('단어 확인 1개');
  await card.click();
  // Exercise the same local RPCs as the player, then reopen the card on a fresh page.
  await page.waitForURL(/\/hw\/\d{6}/);
  await page.evaluate(async()=>{
    const {hwOpenFromPortal,hwState,hwFinish}=await import('/src/lib/homework/studentApi.ts');
    const {savedToken}=await import('/src/lib/studentPortal.ts');
    const {supabase}=await import('/src/lib/supabase.ts');
    const token=await hwOpenFromPortal(savedToken(),location.pathname.split('/').pop());
    for (const item of (await hwState(token)).items) {
      const args={p_token:token,p_item_id:item.id};
      const r=await supabase.rpc('hw_submit',{...args,p_q_index:0,p_response:'road',p_ms:1600,p_client_id:crypto.randomUUID()});
      if(r.error) throw Error(r.error.message);
      const progress=await supabase.rpc('hw_progress',{...args,p_event:'item_complete',p_meta:{},p_client_id:crypto.randomUUID()});
      if(progress.error) throw Error(progress.error.message);
    }
    if(!(await hwFinish(token)).today_done) throw Error('Expected a daily completion');
  });
  await page.goto(origin+'/s');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('오늘 완료');
  await card.click();
  await expect(page.getByRole('heading',{name:'오늘 완료',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'학생 홈으로'}).click();
  await expect(card).toBeVisible();
  console.log('PASS mobile schedule selection, dispatch, one portal card, today’s workload and daily completion.');
} finally {await browser?.close();server.kill();}
