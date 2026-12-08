import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Render the real public page at build time. No browser, login or learning activity.
const root = fileURLToPath(new URL('../..', import.meta.url));
const server = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { renderHome } = await server.ssrLoadModule('/scripts/seo/render-home.tsx');
  const body = await renderHome();
  if (!body.includes('<h1') || !body.includes('수업뚝딱')) throw new Error('Public homepage did not render.');
  const target = new URL('../../dist/index.html', import.meta.url);
  const html = await readFile(target, 'utf8');
  if (!html.includes('<div id="root"></div>')) throw new Error('Missing homepage render target.');
  await writeFile(target, html.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`));
  console.log('[seo] Public homepage rendered into the initial HTML.');
} finally {
  await server.close();
}
