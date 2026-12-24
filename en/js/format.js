// Indentation of a .rt file. It only changes the whitespace at the start of each line: it never splits lines,
// never touches multi-line strings, and moves multi-line comments and clauses as a block.
import { tokenize } from './tokens.js';

const OPENERS = new Set(['{', '(', '[']);
const CLOSERS = new Set(['}', ')', ']']);
const ITEM_HEADS = new Set(['fn', 'impl', 'struct', 'enum', 'trait', 'union']);
const ENDS_A_LINE = new Set([';', '{', '}', ',', '(', '[']);
const CLAUSES = new Set(['requires', 'ensures', 'total_if', 'panics_only_if']);

const leading = (line) => /^[ \t]*/.exec(line)[0];
const width = (lead) => lead.replace(/\t/g, '    ').length;

/** Returns the text re-indented, with `size` spaces per level. */
export function reindent(src, size = 4) {
  const { toks, sc } = tokenize(src);
  const lines = src.split('\n');
  const count = lines.length;
  const lineOf = (offset) => sc.where(offset).line - 1;
  const firstAt = new Array(count).fill(-1);  // index of the first token that starts on the line
  const anchor = new Array(count).fill(-1);   // -1 ordinary line, -2 untouchable, or the line it moves together with
  toks.forEach((tok, k) => {
    const a = lineOf(tok.s), b = lineOf(Math.max(tok.s, tok.e - 1));
    if (firstAt[a] < 0 && anchor[a] === -1) firstAt[a] = k;
    for (let l = a + 1; l <= b; l++) anchor[l] = tok.t === 'str' ? -2 : a;
  });
  for (const [s, e] of sc.comments) {
    const a = lineOf(s), b = lineOf(Math.max(s, e - 1));
    for (let l = a + 1; l <= b; l++) if (anchor[l] === -1) anchor[l] = a;
  }

  const stack = [];          // for each open bracket: the level of its line, what it opens, and whether text follows it
  const level = new Array(count).fill(-1);
  let header = -1;           // size of the stack when the header of a declaration starts, or -1
  let prevFirst = null, prevLast = null, prevLevel = 0, prevContinued = false;
  let k = 0;
  // Leaves the stack as the next token will see it; `lvl` is the level of the token's line `line`.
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
  // Does a `=>` arrive before the statement ends? That is how the pattern of a `match` arm is recognized.
  // Braces after a capitalized name are a struct pattern, not the block of an `if`.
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
  // A `|` at the start of a line separates the alternatives of an arm; `||` and a `|` inside parentheses continue an expression.
  const isAlternative = (at, top) => {
    const tok = toks[at];
    if (tok.v !== '|' || top?.kind !== '{') return false;
    if (toks[at + 1]?.v === '|' && toks[at + 1].s === tok.e) return false;
    return reachesArrow(at);
  };
  for (let l = 0; l < count; l++) {
    if (anchor[l] !== -1) continue;
    // Tokens of lines that move as a block (the end of a string or of a long clause).
    for (; k < toks.length && lineOf(toks[k].s) < l; k++) {
      const at = lineOf(toks[k].s);
      feed(toks[k], Math.max(0, level[anchor[at] >= 0 ? anchor[at] : at]), at);
      prevLast = toks[k];
    }
    const top = stack[stack.length - 1];
    const base = top ? top.level + 1 : 0;
    if (firstAt[l] < 0) {
      // A comment line: it goes with the block it is in, or with the clauses when it sits in a header.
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
      // Inside a bracket followed by text on its own line, what comes next adds no further indentation.
      const inRunOnParen = top && top.kind !== '{' && top.trailing;
      // The `if` guard of an arm goes one level in, and whatever that line opens is indented from the arm.
      if (first.v === 'if' && top?.kind === '{' && prevLast && !['{', ',', ';'].includes(prevLast.v) && reachesArrow(k)) { lvl += 1; guard = true; }
      else if (first.v === '{' || first.v === 'where' || first.v === 'else' || isAlternative(k, top)) { /* aligned with what it continues */ }
      else if (first.v === '.') {
        // A call chain: level with the previous line when that line was already part of the chain or closed a bracket.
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
