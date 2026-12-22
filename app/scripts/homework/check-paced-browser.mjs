import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium,expect} from '../../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs';

const port=5544;
const origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,[fileURLToPath(new URL('./material-server.mjs',import.meta.url))],{
  env:{...process.env,HOMEWORK_VOCABULARY_QA:'1',HOMEWORK_SPEECH_QA:'1',HOMEWORK_REVIEW_QA:'1',HOMEWORK_PREF_QA:'1',HOMEWORK_PACED_QA:'1',HOMEWORK_STAMP_QA:'1',HOMEWORK_SCHEDULE_QA:'1',HOMEWORK_ISSUE_QA:'1',HOMEWORK_QA_PORT:String(port)},stdio:['ignore','pipe','pipe']});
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
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(origin+'/scripts/homework/guided-fixture.html?go=/wordlists');
  const shortcut=page.getByRole('button',{name:'단어 숙제 내기',exact:true});
  await page.getByRole('button',{name:/Family Road Trip/}).first().click();
  await shortcut.first().click();
  await expect(page.getByRole('heading',{name:'숙제 구성',exact:true})).toBeVisible();
  await expect(page.locator('.hw-studio')).toContainText('단어 10개');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const buttons=page.locator('.hw-studio input[type=checkbox]');
  const defaults=await buttons.evaluateAll(list=>list.map(el=>el.checked));
  await page.getByRole('button',{name:'이전',exact:true}).click();
  await page.getByRole('button',{name:'숙제 구성으로'}).click();
  assert.deepEqual(await buttons.evaluateAll(list=>list.map(el=>el.checked)),defaults);
  await page.goto(origin+'/homework');
  await page.getByRole('button',{name:'새 숙제 내기',exact:true}).click();
  await page.getByRole('tab',{name:'단어',exact:true}).click();
  await page.getByRole('checkbox',{name:/Family Road Trip.*선택/}).check();
  await page.getByRole('button',{name:'숙제 구성으로'}).click();
  await expect(page.locator('.hw-studio')).toContainText('단어 10개');
  assert.deepEqual(await buttons.evaluateAll(list=>list.map(el=>el.checked)),defaults);
  await page.getByRole('button',{name:/학생에게 보내기 단계로/}).click();
  await page.getByRole('radio',{name:'학생별 자동 분할 학습'}).check();
  await expect(page.getByText('5일차',{exact:false})).toBeVisible();
  await page.getByRole('button',{name:'2일',exact:true}).click();
  await expect(page.locator('.hw-studio')).toContainText('진단 10개 · 새 단어 5개');
  await page.getByRole('button',{name:'5일',exact:true}).click();
  await expect(page.locator('.hw-studio')).toContainText('진단 10개 · 새 단어 3개');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const shot=name=>fileURLToPath(new URL('../../../tmp/paced-homework-'+name+'.png',import.meta.url));
  await page.setViewportSize({width:1280,height:1024});
  const sample=await context.newPage();
  await sample.setViewportSize({width:1440,height:1420});
  await sample.goto(origin+'/homework');
  await sample.getByRole('button',{name:'새 숙제 내기',exact:true}).click();
  await sample.getByRole('tab',{name:'단어',exact:true}).click();
  await sample.getByRole('checkbox',{name:/QA 82.*선택/}).check();
  await sample.getByRole('button',{name:'숙제 구성으로'}).click();
  await sample.getByRole('button',{name:/학생에게 보내기 단계로/}).click();
  await sample.getByRole('radio',{name:'학생별 자동 분할 학습'}).check();
  for(const [days,first] of [[2,41],[5,21]]){
    await sample.getByRole('button',{name:days+'일',exact:true}).click();
    const plan=sample.locator('[aria-live="polite"]').filter({hasText:'예상 학습 일정'});
    await expect(plan).toContainText('진단 82개 · 새 단어 '+first+'개');
    await plan.screenshot({path:shot(days+'days')});
  }
  await sample.close();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('checkbox',{name:'하늘',exact:true}).check();
  const send=page.getByRole('button',{name:'숙제 보내기',exact:true});
  const issued=page.waitForResponse(r=>r.url().endsWith('/test-rpc') && r.request().postDataJSON().name==='hw_assign_draft');
  await send.click();
  assert.equal((await (await issued).json()).error,null);
  await page.goto(origin+'/homework');
  await page.getByText('숙제 목록',{exact:true}).first().click();
  const row=page.locator('.hw-register-entry').filter({hasText:'Family Road Trip'}).first();
  const menu=row.locator('.hw-row-menu');
  await menu.locator('summary').click();
  const closeNow=menu.getByRole('button',{name:'강제 마감하기'});
  await closeNow.click();
  await expect(menu.getByRole('alert')).toContainText('미완료 도장');
  await menu.getByRole('button',{name:'취소'}).click();
  await menu.getByRole('button',{name:'수정',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('매일 · 마감일까지');
  await page.getByRole('dialog').getByRole('button',{name:'닫기',exact:true}).click();
  await menu.locator('summary').click();
  await row.getByRole('button',{name:'결과',exact:true}).click();
  const report=page.locator('[data-tour=report]');
  await expect(report).toContainText('매일 · 마감일까지');
  await report.getByText('숙제 확인 캘린더',{exact:true}).click();
  await expect(report).toContainText('제출 기록 없음');
  await report.locator('details[open]').first().screenshot({path:shot('calendar')});
  // Exercise the class calendar shortcut and the prior production schema without contacting real accounts.
  let closed=null;
  await page.route('**/test-rpc',async route=>{
    const {name,args}=route.request().postDataJSON();
    if(name==='hw_assignment_summary'){
      const response=await route.fetch();
      const json=await response.json();
      delete json.data.startDay;delete json.data.dailySchedule;
      return route.fulfill({json});
    }
    if(name==='hw_set_closed'){closed=args;return route.fulfill({json:{data:null,error:null}});}
    if(name==='hw_class_calendar') return route.fulfill({json:{data:[],error:null}});
    return route.fallback();
  });
  await page.reload();
  await page.getByRole('button',{name:'숙제 목록',exact:true}).click();
  await row.getByRole('button',{name:'결과',exact:true}).click();
  await expect(report).toContainText('매일 · 마감일까지');
  await expect(report.getByText('숙제 확인 캘린더',{exact:true})).toHaveCount(0);
  await menu.locator('summary').click();await closeNow.click();
  const assignment=await row.locator('[data-assignment]').getAttribute('data-assignment');
  await menu.getByRole('button',{name:'마감하기',exact:true}).click();
  await expect.poll(()=>closed).toEqual({p_assignment:assignment,p_closed:true});
  await report.getByRole('button',{name:'숙제 달력 보기'}).click();
  await expect(page.getByRole('button',{name:'숙제 달력',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.unroute('**/test-rpc');
  await page.goto(origin+'/s');
  await page.locator('input:not([type=tel]):not([type=checkbox])').first().fill('하늘');
  await page.locator('input[type=tel]').fill('01000000000');
  await page.locator('button[type=submit]').click();
  const card=page.getByRole('link').filter({hasText:'Family Road Trip'});
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('뜻 진단 10개');
  await page.getByRole('button',{name:'닫기',exact:true}).click();
  await card.click();
  await expect(page.getByText('먼저 뜻 확인하기',{exact:false}).first()).toBeVisible({timeout:12000});

  await expect(page.getByText('알맞은 뜻을 골라요').first()).toBeVisible();
  await page.screenshot({path:shot('student')});
  await page.getByRole('button',{name:/길/}).click();
  await expect(page.getByText('정답',{exact:true}).first()).toBeVisible();
  console.log('Word list shortcut, same defaults, 2/5 days, mobile, dispatch and student portal passed');
} catch(e) {
  console.error((await browser?.contexts()[0].pages()[0].locator('body').innerText())?.slice(-500));
  throw Error(e.message.slice(0,650).replace(/[\da-f-]{36}/gi,'[fixture]'));
} finally {
  await browser?.close();
  server.kill();
}
