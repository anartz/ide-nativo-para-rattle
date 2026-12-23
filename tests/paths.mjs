// Rutas compartidas por las pruebas, todas relativas a este repositorio.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const TESTS = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.dirname(TESTS);
export const OUT = path.join(TESTS, 'out');
// Las bibliotecas del editor se instalan una sola vez, en tests/ de la raíz; la edición en/ las toma de ahí.
export const VENDOR = [path.join(TESTS, 'node_modules'), path.join(ROOT, '..', 'tests', 'node_modules')].find((dir) => fs.existsSync(dir)) || path.join(TESTS, 'node_modules');
export const FIXTURES = path.join(TESTS, 'fixtures');
fs.mkdirSync(OUT, { recursive: true });

const require = createRequire(import.meta.url);

/** Playwright, instalado aquí o de forma global. */
export function playwright() {
  try { return require('playwright'); } catch {
    console.error('Falta Playwright. En tests/: npm install && npx playwright install chromium');
    process.exit(2);
  }
}

/** Copia limpia de una carpeta en out/, para que las pruebas no toquen los originales. */
export function freshCopy(name, from) {
  const to = path.join(OUT, name);
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
  return to;
}

/** Termina con código 1 si alguna comprobación falló. */
export function finish(results, logs = []) {
  console.log(results.join('\n'));
  if (logs.length) console.log(`--- consola ---\n${logs.join('\n')}`);
  const bad = results.filter((r) => /^(FAIL|ABORT)/.test(r)).length;
  const skipped = results.filter((r) => r.startsWith('SKIP')).length;
  const total = results.length - skipped;
  console.log(`${total - bad} de ${total} comprobaciones pasan${skipped ? ` (${skipped} parte sin ejecutar)` : ''}`);
  process.exitCode = bad ? 1 : 0;
}
