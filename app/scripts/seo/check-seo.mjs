import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { preview } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = path => readFile(resolve(root, path), 'utf8');
const home = await read('dist/index.html');
assert.match(home, /<h1[\s\S]*?오늘 수업/);
assert.match(home, /<h2/);
assert.match(home, /단어는 그대로/);
assert.match(home, /name="robots" content="index, follow, max-image-preview:large"/);
assert.equal((home.match(/rel="canonical"/g) ?? []).length, 1);
assert.match(home, /rel="canonical" href="https:\/\/classddak.com\/"/);
assert.match(home, /property="og:image" content="https:\/\/classddak.com\/brand\/share-card.jpg"/);
assert.equal(JSON.parse(home.match(/type="application\/ld\+json">(.*?)<\/script>/)[1]).url, 'https://classddak.com/');
for (const entry of ['app-entry.html', 'student-entry.html', 'parent-entry.html']) {
  const html = await read('dist/' + entry);
  assert.match(html, /name="robots" content="noindex, follow"/);
  assert.doesNotMatch(html, /rel="canonical"|application\/ld\+json|property="og:/);
  assert.match(html, /<div id="root"><\/div>/);
}
assert.match(await read('dist/student-entry.html'), /<title>수업뚝딱 학생<\/title>/);
assert.match(await read('dist/parent-entry.html'), /<title>수업뚝딱 학부모<\/title>/);
assert.match(await read('dist/robots.txt'), /Sitemap: https:\/\/classddak.com\/sitemap.xml/);
const sitemap = await read('dist/sitemap.xml');
assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), ['https://classddak.com/']);
const rules = JSON.parse(await read('vercel.json')).rewrites;
assert.equal(rules.find(rule => rule.source === '/').destination, '/index.html');
assert.equal(rules.at(-1).destination, '/app-entry.html');
console.log('PASS: initial HTML, public content, structured data, private entries, portal identities, sitemap and rewrites');

const server = await preview({ root, logLevel: 'error', preview: { host: '127.0.0.1', port: 5448, strictPort: true } });
let browser;
try {
  const origin = 'http://127.0.0.1:5448';
  for (const path of ['/login', '/dashboard', '/s/seo-test', '/p', '/share/test.token', '/admin', '/unknown']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /name="robots" content="noindex, follow"/, path);
  }
  for (const [path, type] of [['/robots.txt', 'text/plain'], ['/sitemap.xml', 'xml']]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('content-type').includes(type));
  }
  console.log('PASS: HTTP responses for private paths and crawler files');
  if (process.env.SEO_TEST_PLAYWRIGHT) {
    const { chromium } = await import(pathToFileURL(resolve(process.env.SEO_TEST_PLAYWRIGHT)).href);
    browser = await chromium.launch({ executablePath: process.env.SEO_TEST_CHROME, headless: true });
    const context = await browser.newContext({ locale: 'ko-KR' });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto(origin);
    await page.getByRole('link', { name: '로그인', exact: true }).waitFor();
    assert.equal(await page.locator('h1').count(), 1);
    const title = await page.title();
    assert.match(title, /수업뚝딱/);
    await page.getByRole('link', { name: '로그인', exact: true }).click();
    await page.waitForURL('**/login');
    await page.waitForFunction(() => document.querySelector('meta[name="robots"]')?.content === 'noindex, follow');
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, follow');
    assert.equal(await page.locator('link[rel="canonical"]').count(), 0);
    await page.goBack();
    await page.waitForURL(origin + '/');
    await page.waitForFunction(() => document.querySelector('meta[name="robots"]')?.content.startsWith('index,'));
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://classddak.com/');
    assert.equal(await page.locator('#search-site-data').count(), 1);
    const out = resolve(root, '../output/seo');
    await mkdir(out, { recursive: true });
    for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: resolve(out, name + '.png') });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
    const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 1000 } });
    const staticPage = await noJs.newPage();
    await staticPage.goto(origin);
    assert.equal(await staticPage.locator('h1').count(), 1);
    await staticPage.screenshot({ path: resolve(out, 'without-javascript.png') });
    console.log('PASS: browser navigation metadata, desktop/mobile layout, homepage without JavaScript');
  }
} finally {
  await browser?.close();
  await new Promise((done, reject) => server.httpServer.close(error => error ? reject(error) : done()));
}
