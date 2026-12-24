// Lista plana de tokens de un archivo .rt, con cada texto AnTT entre llaves como un solo token `antt`.
// La usan el coloreado semántico y la sangría, que necesitan posiciones y no solo la forma del archivo.
import { Scanner } from './analyze.js';

const CLAUSE_ANYWHERE = new Set(['requires', 'ensures', 'total_if', 'panics_only_if']);
const CLAUSE_IN_HEADER = new Set(['always', 'canceled', 'spec']);

export function tokenize(src) {
  const sc = new Scanner(src);
  const toks = [];
  let depth = 0;
  let header = -1; // profundidad de llaves a la que se abrió la cabecera de una `fn`, o -1
  const raw = () => {
    const r = sc.raw(sc.peek().s);
    toks.push({ t: 'antt', v: '', s: r.start, e: r.end });
  };
  for (;;) {
    const t = sc.peek();
    if (!t) break;
    if (t.t === 'id') {
      if (CLAUSE_ANYWHERE.has(t.v) || (header === depth && CLAUSE_IN_HEADER.has(t.v))) {
        let k = 1;
        if (sc.is('*', k)) k++;
        if (sc.peek(k)?.t === 'id' && sc.is('{', k + 1)) k++;
        if (sc.is('{', k)) {
          for (let j = 0; j < k; j++) toks.push({ ...sc.take(), clause: j === 0 ? 'keyword' : 'name' });
          raw();
          continue;
        }
      }
      if (t.v === 'ghost' && sc.is('{', 1)) { toks.push({ ...sc.take(), clause: 'keyword' }); raw(); continue; }
      if (t.v === 'ghost' && sc.peek(1)?.t === 'id' && (sc.is(':', 2) || sc.is('=', 2)) && sc.is('{', 3)) {
        toks.push({ ...sc.take(), clause: 'keyword' }, { ...sc.take(), clause: 'name' }, sc.take());
        raw();
        continue;
      }
      if (t.v === 'prove' && sc.is('!', 1) && sc.is('{', 2)) {
        toks.push({ ...sc.take(), clause: 'keyword' }, sc.take());
        raw();
        continue;
      }
      if (t.v === 'fn' && sc.peek(1)?.t === 'id') header = depth;
    }
    const tok = sc.take();
    if (tok.t === 'punct') {
      if (tok.v === '{' || tok.v === '(' || tok.v === '[') {
        if (tok.v === '{' && header === depth) header = -1;
        depth++;
      } else if (tok.v === '}' || tok.v === ')' || tok.v === ']') depth = Math.max(0, depth - 1);
      else if (tok.v === ';' && header === depth) header = -1;
    }
    toks.push(tok);
  }
  return { toks, sc };
}
