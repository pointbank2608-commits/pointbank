// Run against the loopback-only material-server with ISSUE/SCHEDULE/STAMP/VOCABULARY QA enabled.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium,expect} from '../../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs';
const origin='http://127.0.0.1:'+Number(process.env.HOMEWORK_QA_PORT||5528);
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1366,height:880}});
await context.route('**/*',r=>[origin,'https://fonts.googleapis.com','https://fonts.gstatic.com'].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
const page=await context.newPage();
page.setDefaultTimeout(9000);
page.on('pageerror',e=>console.error(e.message));
const studio=page.locator('.hw-studio');
const role=(name,type='button')=>page.getByRole(type,{name,exact:typeof name==='string'});
const click=name=>role(name).click();
const mode=name=>role(name,'radio').check();
const shot=async name=>{
 await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
 if(name==='once-word')console.log('icon font',await page.evaluate(()=>document.fonts.check('24px "Material Symbols Outlined"')));
 await page.screenshot({path:fileURLToPath(new URL('../../../tmp/issue-'+name+'.png',import.meta.url)),fullPage:true});
};
const day=n=>new Date(Date.now()+9*3600000+n*86400000).toISOString().slice(0,10);
async function date(label,n){
 await click(label);
 const dlg=page.getByRole('dialog');
 if(day(n).slice(0,7)!==day(0).slice(0,7)&&!await dlg.getByRole('button',{name:day(n)}).count())await click('다음 달');
 await click(day(n));await dlg.getByRole('button',{name:'완료',exact:true}).click();
}
const start=async kinds=>{
 await page.goto(origin+'/homework');
 await click('새 숙제 내기');
 for(const kind of kinds){
   await role(kind==='link'?'유튜브 영상':kind,'tab').click();
   if(kind==='애니메이션'){
     await page.locator('.hw-source-head button').first().click();
     await page.locator('.hw-episode-chapters label input').first().check();
   }else if(kind==='link'){
     await studio.locator('textarea').fill('https://youtu.be/abcdefghijk\nhttps://youtu.be/abcdefghijl');
     await click(/이번 숙제에 추가/);await expect(studio).toContainText('추가한 영상 2개');
   }else await role(/Family Road Trip.*선택/,'checkbox').check();
 }
 await click(/숙제 구성으로/);
 if(kinds.includes('애니메이션'))await role(/장면 보고 듣기/,'checkbox').check();
 await expect(studio.locator('.hw-watch-stepper')).toHaveCount(0);
 await click(/학생에게 보내기 단계로/);
 await role('하늘','checkbox').check();
 await expect(role('한 번만 발행','radio')).toBeChecked();
};
const send=role('숙제 보내기');
async function publish(){
 await expect(send).toBeEnabled();
 const received=page.waitForResponse(r=>r.url().endsWith('/test-rpc')&&r.request().postDataJSON().name==='hw_assign_draft',{timeout:8000});
 await send.click();
 const res=await received;
 const data=await res.json();
 assert.equal(data.error,null);
 await expect(studio).toHaveCount(0);
 return res.request().postDataJSON().args.p_draft;
}
const daily=async()=>{await mode('매일 자동 발행');await date('종료일',6);};
try{
 await start(['단어']);
 await expect(send).toBeDisabled();
 await date('마감일 · 필수',4);
 await expect(studio.locator('.hw-watch-stepper')).toHaveCount(0);
 await shot('once-word');
 await daily();
 await expect(studio).toContainText('총 5번');
 await shot('daily-word');
 for(const d of '월화수목금')await click(d);
 await expect(studio).toContainText('발행할 요일을 한 개 이상');
 await expect(send).toBeDisabled();
 for(const d of '월수금')await click(d);
 await expect(studio).toContainText('총 3번');
 await mode('학생별 자동 분할 학습');
 await expect(studio).toContainText('5일차');
 await shot('paced');
 await page.setViewportSize({width:390,height:844});
 for(const opt of ['학생별 자동 분할 학습','매일 자동 발행','한 번만 발행']){
   await mode(opt);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),opt);
 }
 await page.setViewportSize({width:1366,height:880});
 await mode('매일 자동 발행');
 assert.deepEqual((await publish()).issueDays.weekdays,[1,3,5]);
 console.log('PASS words, modes, mobile, weekdays, no videos');
 await start(['단어']);await mode('학생별 자동 분할 학습');
 assert.equal((await publish()).vocabulary.version,2);
 console.log('PASS paced publication');
 await start(['문장']);await daily();assert.ok((await publish()).issueDays);
 console.log('PASS sentences');
 await start(['애니메이션']);await date('마감일 · 필수',3);
 await expect(studio.locator('.hw-watch-stepper')).toHaveCount(2);
 await daily();await expect(studio.locator('.hw-watch-stepper')).toHaveCount(1);
 await mode('한 번만 발행');
 assert.ok((await publish()).items.some(i=>i.config.watchSegment));
 console.log('PASS standalone animation');
 await start(['단어','애니메이션']);
 await date('마감일 · 필수',2);
 const total=role('영상 한 편당 총 시청 횟수','spinbutton'),cap=role('하루 최대 시청 횟수','spinbutton');
 await total.fill('8');await cap.fill('2');
 await expect(studio).toContainText('최대 6회');await expect(send).toBeDisabled();
 await date('마감일 · 필수',6);await expect(send).toBeEnabled();await shot('once-video');
 await daily();await expect(studio.locator('.hw-watch-stepper')).toHaveCount(1);await shot('daily-video');
 await mode('한 번만 발행');await expect(total).toHaveValue('8');await expect(cap).toHaveValue('2');
 await mode('매일 자동 발행');await role('하루 영상 시청 횟수','spinbutton').fill('2');
 const mixed=await publish();
 assert.equal(mixed.items.find(i=>i.config.watchSegment).config.targetViews,2);
 assert.ok(mixed.items.some(i=>i.config.block.method==='material:learn'));
 console.log('PASS word + animation, capacity, restore, mixed issue');
 await start(['link']);await date('마감일 · 필수',6);
 await total.fill('8');await cap.fill('2');
 const links=await publish();assert.equal(links.items.length,2);
 assert.ok(links.items.every(i=>i.config.targetViews===8&&i.config.watchDailyMax===2));
 await start(['단어','애니메이션']);await date('마감일 · 필수',1);await total.fill('8');
 await expect(send).toBeDisabled();
 await click('이전');await click('이전');await role(/애니메이션/,'tab').click();
 await page.locator('.hw-episode-chapters label input').first().uncheck();
 await click(/숙제 구성으로/);await click(/학생에게 보내기 단계로/);
 await expect(studio.locator('.hw-watch-stepper')).toHaveCount(0);
 assert.ok((await publish()).items.every(i=>!i.config.watch));
 console.log('PASS two links, remove video, once words');
} catch(e){
 console.error((await page.locator('body').innerText()).slice(-580));throw e;
} finally{await browser.close();}
