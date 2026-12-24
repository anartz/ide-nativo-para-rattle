// Measures automatic indentation against Rattle's own code, which is already formatted:
// the fewer lines it changes, the better it follows the official style.
// Usage: node test_format.mjs PATH/TO/rattle/rattle
import fs from 'node:fs';
import path from 'node:path';
import { reindent } from '../js/format.js';

const root = process.argv[2];
if (!root) { console.error('Usage: node test_format.mjs PATH/TO/rattle/rattle'); process.exit(2); }
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!['third_party', '.git', 'errors'].includes(entry.name)) walk(full); } else if (entry.name.endsWith('.rt')) files.push(full);
  }
})(root);
let total = 0, changed = 0, touched = 0, crashes = 0, unstable = 0;
const samples = [];
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  let out;
  try { out = reindent(src); } catch (error) { crashes++; if (samples.length < 12) samples.push(`CRASH ${file}: ${error.message}`); continue; }
  if (reindent(out) !== out) unstable++;
  const a = src.split('\n'), b = out.split('\n');
  let here = 0;
  for (let k = 0; k < a.length; k++) {
    total++;
    if (a[k] !== b[k]) { here++; if (samples.length < Number(process.argv[3] || 12)) samples.push(`${file.replace(root, '')}:${k + 1}\n   - ${a[k]}\n   + ${b[k]}`); }
  }
  changed += here;
  if (here) touched++;
}
console.log(JSON.stringify({ files: files.length, lines: total, changed, percent: (100 * changed / total).toFixed(3), filesTouched: touched, crashes, unstable }));
console.log(samples.join('\n'));
process.exitCode = crashes || unstable ? 1 : 0;
