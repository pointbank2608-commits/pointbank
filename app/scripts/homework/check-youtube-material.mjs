// Teacher composer regression using local synthetic accounts and SQL.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '../../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs';
const port = 5508;
const fixture = spawn(process.execPath, [fileURLToPath(new URL('./material-server.mjs', import.meta.url))], {
  env: { ...process.env, HOMEWORK_QA_PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('Fixture startup timed out')), 120000);
    fixture.stdout.on('data', data => { if (String(data).includes('Local homework QA')) { clearTimeout(timeout); resolve(); } });
    fixture.stderr.on('data', data => process.stderr.write(data));
    fixture.once('exit', code => { clearTimeout(timeout); reject(Error('Fixture exited: ' + code)); });
  });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors=[];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto(`http://127.0.0.1:${port}/homework`);
  await page.getByRole('button', { name: '새 숙제 내기', exact: true }).click();
  await page.getByRole('checkbox', { name: '애니메이션', exact: true }).check();
  const source = page.getByRole('region', { name: '유튜브 영상으로 숙제 내기' });
  await source.waitFor();
  const episode = page.getByRole('heading', { name: '에피소드 선택', exact: true });
  assert((await source.boundingBox()).y < (await episode.boundingBox()).y);
  const add = source.getByRole('button', { name: '숙제 자료에 추가' });
  await add.click();
  await source.getByRole('alert').waitFor();
  await source.getByLabel('유튜브 영상 주소').fill('https://youtu.be/dQw4w9WgXcQ\nhttps://www.youtube.com/watch?v=DhKIqYVB_Ws');
  await source.getByLabel('숙제 자료 이름 (선택)').fill('영상 2개 시청');
  await add.click();
  await expect(source.getByRole('alert')).toHaveCount(0);
  await page.getByRole('checkbox', { name: '장면 · 영상 2개 시청 선택', exact: true }).waitFor();
  assert.equal(await page.locator('.hw-youtube-list iframe').count(),2);
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole('button', { name: '숙제 구성으로' }).click();
  assert(await page.getByRole('checkbox', { name: '장면 보고 듣기', exact: true }).isChecked());
  await page.getByRole('button', { name: '학생 화면 미리보기', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS YouTube section above episodes, URL validation, two ordered video previews, mobile layout and homework configuration.');
} finally {
  await browser?.close();
  fixture.kill();
}
