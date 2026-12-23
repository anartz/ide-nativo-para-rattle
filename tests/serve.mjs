// Servidor estático para probar la página, y utilidades de Playwright compartidas.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { VENDOR } from './paths.mjs';
const TYPES = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.ttf':'font/ttf', '.svg':'image/svg+xml' };
export function serve(root, port) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      const file = path.join(root, url === '/' ? 'index.html' : url);
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}
/** Sirve desde tests/node_modules lo que la página pide a jsDelivr: es el mismo contenido que el paquete de npm. */
export async function routeCdn(page) {
  await page.route('https://cdn.jsdelivr.net/npm/**', (route) => {
    const u = new URL(route.request().url());
    const m = /^\/npm\/((?:@[^/]+\/)?[^@/]+)@[^/]+\/(.*)$/.exec(u.pathname);
    const file = m && path.join(VENDOR, m[1], m[2]);
    if (!file || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'missing ' + u.pathname });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file), headers: { 'access-control-allow-origin': '*' } });
  });
}
