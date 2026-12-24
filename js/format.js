// Sangría de un archivo .rt. Solo cambia los espacios al principio de cada línea: no parte líneas,
// no toca cadenas de varias líneas y mueve en bloque los comentarios y las cláusulas de varias líneas.
import { tokenize } from './tokens.js';

const OPENERS = new Set(['{', '(', '[']);
const CLOSERS = new Set(['}', ')', ']']);
const ITEM_HEADS = new Set(['fn', 'impl', 'struct', 'enum', 'trait', 'union']);
const ENDS_A_LINE = new Set([';', '{', '}', ',', '(', '[']);
const CLAUSES = new Set(['requires', 'ensures', 'total_if', 'panics_only_if']);

const leading = (line) => /^[ \t]*/.exec(line)[0];
const width = (lead) => lead.replace(/\t/g, '    ').length;

/** Devuelve el texto con la sangría rehecha, a `size` espacios por nivel. */
export function reindent(src, size = 4) {
  const { toks, sc } = tokenize(src);
  const lines = src.split('\n');
  const count = lines.length;
  const lineOf = (offset) => sc.where(offset).line - 1;
  const firstAt = new Array(count).fill(-1);  // índice del primer token que empieza en la línea
  const anchor = new Array(count).fill(-1);   // -1 línea normal, -2 intocable, o la línea con la que se mueve en bloque
  toks.forEach((tok, k) => {
    const a = lineOf(tok.s), b = lineOf(Math.max(tok.s, tok.e - 1));
    if (firstAt[a] < 0 && anchor[a] === -1) firstAt[a] = k;
    for (let l = a + 1; l <= b; l++) anchor[l] = tok.t === 'str' ? -2 : a;
  });
  for (const [s, e] of sc.comments) {
    const a = lineOf(s), b = lineOf(Math.max(s, e - 1));
    for (let l = a + 1; l <= b; l++) if (anchor[l] === -1) anchor[l] = a;
  }

  const stack = [];          // por cada paréntesis o llave abierto: el nivel de su línea, qué abre y si lleva texto detrás
  const level = new Array(count).fill(-1);
  let header = -1;           // tamaño de la pila al empezar la cabecera de una declaración, o -1
  let prevFirst = null, prevLast = null, prevLevel = 0, prevContinued = false;
  let k = 0;
  // Deja la pila como la verá el siguiente token; `lvl` es el nivel de la línea `line` del token.
  const feed = (tok, lvl, line) => {
    if (tok.t === 'id' && ITEM_HEADS.has(tok.v) && header < 0 && (toks[k + 1]?.t === 'id' || toks[k + 1]?.v === '<')) header = stack.length;
    if (tok.t === 'punct' && OPENERS.has(tok.v)) {
      if (tok.v === '{' && header === stack.length) header = -1;
      stack.push({ level: lvl, kind: tok.v, line, trailing: false });
      return;
    }
    const open = stack[stack.length - 1];
    if (open && open.line === line) open.trailing = true;
    if (tok.t !== 'punct') return;
    if (CLOSERS.has(tok.v)) stack.pop();
    else if (tok.v === ';' && header === stack.length) header = -1;
  };
  // ¿Llega un `=>` antes de que acabe la sentencia? Así se reconoce lo que pertenece al patrón de una rama de `match`.
  // Unas llaves tras un nombre con mayúscula son un patrón de struct, no el bloque de un `if`.
  const reachesArrow = (at) => {
    let depth = 0;
    for (let j = at + 1; j < toks.length && j < at + 400; j++) {
      const v = toks[j].v;
      if (toks[j].t !== 'punct') continue;
      if (OPENERS.has(v)) {
        if (v === '{' && depth === 0 && !(toks[j - 1]?.t === 'id' && /^[A-Z]/.test(toks[j - 1].v))) return false;
        depth++;
      } else if (CLOSERS.has(v)) { if (depth === 0) return false; depth--; }
      else if (depth === 0 && v === '=>') return true;
      else if (depth === 0 && v === ';') return false;
    }
    return false;
  };
  // Un `|` al principio de línea separa alternativas de una rama; `||` y un `|` entre paréntesis continúan una expresión.
  const isAlternative = (at, top) => {
    const tok = toks[at];
    if (tok.v !== '|' || top?.kind !== '{') return false;
    if (toks[at + 1]?.v === '|' && toks[at + 1].s === tok.e) return false;
    return reachesArrow(at);
  };
  for (let l = 0; l < count; l++) {
    if (anchor[l] !== -1) continue;
    // Tokens de líneas que se mueven en bloque (el final de una cadena o de una cláusula larga).
    for (; k < toks.length && lineOf(toks[k].s) < l; k++) {
      const at = lineOf(toks[k].s);
      feed(toks[k], Math.max(0, level[anchor[at] >= 0 ? anchor[at] : at]), at);
      prevLast = toks[k];
    }
    const top = stack[stack.length - 1];
    const base = top ? top.level + 1 : 0;
    if (firstAt[l] < 0) {
      // Línea de comentario: va con el bloque en que está, o con las cláusulas si está en una cabecera.
      if (lines[l].trim()) level[l] = base + (header === stack.length ? 1 : 0);
      continue;
    }
    const first = toks[k];
    let closers = 0;
    while (toks[k + closers] && CLOSERS.has(toks[k + closers].v) && lineOf(toks[k + closers].s) === l) closers++;
    let lvl, continued = false, guard = false;
    if (closers) lvl = stack[Math.max(0, stack.length - closers)]?.level ?? 0;
    else {
      lvl = base;
      const inHeader = header === stack.length;
      const continues = prevLast && prevFirst?.v !== '#' && prevLast.t !== 'antt' && !ENDS_A_LINE.has(prevLast.v);
      // Dentro de un paréntesis que lleva texto detrás en su línea, lo que sigue no añade otra sangría.
      const inRunOnParen = top && top.kind !== '{' && top.trailing;
      // La guarda `if` de una rama va un nivel dentro, y lo que abra esa línea se sangra desde la rama.
      if (first.v === 'if' && top?.kind === '{' && prevLast && !['{', ',', ';'].includes(prevLast.v) && reachesArrow(k)) { lvl += 1; guard = true; }
      else if (first.v === '{' || first.v === 'where' || first.v === 'else' || isAlternative(k, top)) { /* se alinea con lo que continúa */ }
      else if (first.v === '.') {
        // Una cadena de llamadas: a la altura de la línea anterior si esta ya era de la cadena o cerraba un paréntesis.
        if (prevFirst && (prevFirst.v === '.' || CLOSERS.has(prevFirst.v))) lvl = prevLevel;
        else if (prevContinued) lvl = prevLevel + 1;
        else lvl = base + 1;
      } else if (inHeader) lvl += 1;
      else if (first.clause === 'keyword' && CLAUSES.has(first.v)) lvl += 1;
      else if (continues && !inRunOnParen) { lvl += 1; continued = true; }
    }
    level[l] = lvl;
    prevLevel = lvl;
    prevContinued = continued;
    let last = first;
    for (; k < toks.length && lineOf(toks[k].s) === l; k++) {
      last = toks[k];
      feed(toks[k], guard ? lvl - 1 : lvl, l);
    }
    prevFirst = first;
    prevLast = last;
  }

  const out = new Array(count);
  const newLead = new Array(count);
  for (let l = 0; l < count; l++) {
    const lead = leading(lines[l]);
    if (anchor[l] === -2 || (anchor[l] === -1 && level[l] < 0)) { out[l] = lines[l]; newLead[l] = width(lead); continue; }
    let target;
    if (anchor[l] >= 0) {
      const a = anchor[l];
      if (!lines[l].trim()) { out[l] = lines[l]; newLead[l] = width(lead); continue; }
      target = Math.max(0, width(lead) + newLead[a] - width(leading(lines[a])));
    } else target = level[l] * size;
    newLead[l] = target;
    out[l] = ' '.repeat(target) + lines[l].slice(lead.length);
  }
  return out.join('\n');
}
