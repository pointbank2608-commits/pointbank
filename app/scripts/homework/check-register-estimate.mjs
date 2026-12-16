// Check the teacher list against the local PGlite assignment fixture.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '../../node_modules/homework-test-tools/node_modules/@playwright/test/index.mjs';
const port = 5526;
const fixture = spawn(process.execPath, [fileURLToPath(new URL('./material-server.mjs', import.meta.url))], {
  env: { ...process.env, HOMEWORK_PICKER_QA: '1', HOMEWORK_QA_PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'],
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
  const row = page.locator('tr.hw-register-entry').filter({hasText:'활동 추가 검수'}).first();
  await expect(row.locator('.hw-estimate')).toHaveText('전체 예상 1분',{timeout:15000});
  const title = row.locator('strong');
  const badge = row.locator('.hw-estimate');
  assert.ok((await badge.boundingBox()).x>(await title.boundingBox()).x);
  await row.locator('.hw-result').click();
  const report = page.locator('[data-tour=report]').first();
  await expect(report).toContainText('반 전체 피드백');
  await expect(report).toContainText('학생별 결과');
  await expect(report).not.toContainText(/평균 시간|학습 시간/);
  await row.locator('.hw-result').click();
  await page.setViewportSize({width:390,height:844});
  await expect(badge).toBeVisible();
  assert.ok((await badge.boundingBox()).x+(await badge.boundingBox()).width <= (await row.locator('td').nth(1).boundingBox()).x);
  await row.locator('summary').click();
  await row.getByRole('button',{name:'수정',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('전체 예상 시간 · 약 1분');
  assert.deepEqual(errors,[]);
  console.log('PASS register estimate, student and class results, mobile fit and edit dialog');
} finally {
  await browser?.close();
  fixture.kill();
}
