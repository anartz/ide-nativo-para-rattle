// Runs the analyzer over every .rt file in a checkout of Rattle's repository.
// Usage: node test_analyze.mjs PATH/TO/rattle/rattle
import { analyze } from '../js/analyze.js';
import fs from 'node:fs'; import path from 'node:path';
const root = process.argv[2];
if (!root) { console.error('Usage: node test_analyze.mjs PATH/TO/rattle/rattle'); process.exit(2); }
const files = [];
(function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { const p=path.join(d,e.name); if (e.isDirectory()) { if (!['third_party','.git'].includes(e.name)) walk(p);} else if (e.name.endsWith('.rt')) files.push(p);} })(root);
let fns=0, withErr=0, crashes=0, clauses=0; const stat={}; const samples=[]; const t0=Date.now();
for (const f of files) {
  const src = fs.readFileSync(f,'utf8');
  try {
    const a = analyze(src);
    fns += a.functions.length;
    for (const x of a.functions) { stat[x.status]=(stat[x.status]||0)+1; clauses+=x.clauses.length; }
    const errs = a.problems.filter(p=>p.severity==='error');
    if (errs.length) { withErr++; if (samples.length<25) samples.push(f.replace(root,'')+':'+errs[0].line+':'+errs[0].col+' '+errs[0].message+' (+'+(errs.length-1)+')'); }
  } catch (e) { crashes++; if (samples.length<25) samples.push('CRASH '+f+' '+e.stack.split('\n').slice(0,3).join(' | ')); }
}
console.log({files:files.length, fns, clauses, stat, withErr, crashes, ms: Date.now()-t0});
console.log(samples.join('\n'));
// In Rattle's repository only the files under tests/errors/ should report errors: they are wrong on purpose.
process.exitCode = crashes ? 1 : 0;
