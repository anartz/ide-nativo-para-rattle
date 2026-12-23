// Paths shared by the tests, all relative to this repository.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const TESTS = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.dirname(TESTS);
export const OUT = path.join(TESTS, 'out');
// The editor libraries are installed once, in the root's tests/; the en/ edition takes them from there.
export const VENDOR = [path.join(TESTS, 'node_modules'), path.join(ROOT, '..', 'tests', 'node_modules')].find((dir) => fs.existsSync(dir)) || path.join(TESTS, 'node_modules');
export const FIXTURES = path.join(TESTS, 'fixtures');
fs.mkdirSync(OUT, { recursive: true });

const require = createRequire(import.meta.url);

/** Playwright, installed here or globally. */
export function playwright() {
  try { return require('playwright'); } catch {
    console.error('Playwright is missing. In tests/: npm install && npx playwright install chromium');
    process.exit(2);
  }
}

/** A clean copy of a folder in out/, so tests never touch the originals. */
export function freshCopy(name, from) {
  const to = path.join(OUT, name);
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
  return to;
}

/** Exits with code 1 if any check failed. */
export function finish(results, logs = []) {
  console.log(results.join('\n'));
  if (logs.length) console.log(`--- console ---\n${logs.join('\n')}`);
  const bad = results.filter((r) => /^(FAIL|ABORT)/.test(r)).length;
  const skipped = results.filter((r) => r.startsWith('SKIP')).length;
  const total = results.length - skipped;
  console.log(`${total - bad} of ${total} checks pass${skipped ? ` (${skipped} part skipped)` : ''}`);
  process.exitCode = bad ? 1 : 0;
}
