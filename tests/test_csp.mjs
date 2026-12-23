// Carga la página bajo una política como la que describe la plataforma y dentro de un iframe aislado.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { routeCdn } from './serve.mjs';
import { ROOT, playwright, finish } from './paths.mjs';
const { chromium } = playwright();
const results = [];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const HOSTS = 'https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com';
const CSP = [`default-src 'none'`, `script-src 'self' 'unsafe-inline' ${HOSTS}`, `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com ${HOSTS}`, `font-src https://fonts.gstatic.com ${HOSTS} data:`, `img-src data: blob:`, `worker-src 'self' blob:`, `connect-src 'self'`].join('; ');
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/frame.html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!DOCTYPE html><title>marco</title><body style="margin:0"><iframe sandbox="allow-scripts" src="/index.html" style="border:0;width:100vw;height:100vh"></iframe>'); return; }
  const file = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-security-policy': CSP, 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(4175, '127.0.0.1');
const browser = await chromium.launch();
for (const [name, url] of [['política estricta', 'http://127.0.0.1:4175/'], ['iframe aislado', 'http://127.0.0.1:4175/frame.html']]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await routeCdn(page);
  await page.goto(url, { waitUntil: 'load' });
  const frame = name === 'iframe aislado' ? page.frames()[1] : page.mainFrame();
  await frame.waitForSelector('.view-line', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const state = await frame.evaluate(() => ({
    lines: document.querySelectorAll('.view-line').length, tiles: document.querySelectorAll('.tile').length,
    colored: document.querySelectorAll('.view-line span[class*="mtk"]').length,
    storage: (() => { try { localStorage.setItem('x', '1'); return 'ok'; } catch (e) { return e.name; } })(),
    origin: location.origin,
  }));
  // escribir sigue funcionando, y los símbolos también
  await frame.click('.view-lines');
  await page.keyboard.type('// hola');
  await page.waitForTimeout(500);
  const typed = await frame.evaluate(() => monaco.editor.getEditors()[0].getModel().getValue().includes('// hola'));
  const ok = state.lines > 5 && state.tiles === 7 && state.colored > 50 && typed && !logs.length;
  results.push(`${ok ? 'OK  ' : 'FAIL'} ${name} — ${JSON.stringify(state)} escribe: ${typed}${logs.length ? ` consola: ${logs.join(' | ')}` : ''}`);
  await page.close();
}
await browser.close(); server.close();
finish(results);
