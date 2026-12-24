// Lightweight static analysis of a .rt file: functions, contracts, types and syntax slips.
// It proves nothing and does not replace the compiler: it only reads the shape of the code.

const CLAUSE_WORDS = new Set(['requires', 'ensures', 'always', 'canceled', 'total_if', 'panics_only_if', 'spec']);
const BODY_CLAUSE_WORDS = new Set(['requires', 'ensures', 'total_if', 'panics_only_if']);
const MODIFIERS = new Set(['pub', 'async', 'unsafe', 'extern', 'asm', 'default', 'final']);
const OPEN = { '(': ')', '[': ']', '{': '}' };
const CLOSE = { ')': '(', ']': '[', '}': '{' };
const ID_START = /[\p{L}_]/u;
const ID_PART = /[\p{L}\p{N}_]/u;
const ANTT_DELIMS = new Set([' ', '\t', '\n', '\r', '"', '(', ')', ',', '.', ';', '@', '{', '}', '»', '⦃', '⦄']);

export class Scanner {
  constructor(src) {
    this.src = src;
    this.comments = []; // [start, end) ranges of the block comments
    this.i = 0;
    this.buffer = [];
    this.problems = [];
    this.stack = [];
    this.docs = [];
    this.lineStarts = [0];
    for (let k = 0; k < src.length; k++) if (src.charCodeAt(k) === 10) this.lineStarts.push(k + 1);
  }

  where(offset) {
    let lo = 0, hi = this.lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.lineStarts[mid] <= offset) lo = mid; else hi = mid - 1;
    }
    return { line: lo + 1, col: offset - this.lineStarts[lo] + 1 };
  }

  problem(start, end, message, severity = 'error') {
    const a = this.where(start), b = this.where(Math.max(end, start + 1));
    this.problems.push({ line: a.line, col: a.col, endLine: b.line, endCol: b.col, message, severity, source: 'local' });
  }

  /** Reads one token from `this.i`, skipping whitespace and comments. */
  read() {
    const src = this.src, n = src.length;
    let i = this.i;
    for (;;) {
      while (i < n && /\s/.test(src[i])) i++;
      if (src[i] === '/' && src[i + 1] === '/') {
        const end = src.indexOf('\n', i);
        const stop = end < 0 ? n : end;
        if (src[i + 2] === '/' && src[i + 3] !== '/') this.docs.push(src.slice(i + 3, stop).trim());
        i = stop;
        continue;
      }
      if (src[i] === '/' && src[i + 1] === '*') {
        const start = i;
        let depth = 1;
        i += 2;
        while (i < n && depth > 0) {
          if (src[i] === '/' && src[i + 1] === '*') { depth++; i += 2; }
          else if (src[i] === '*' && src[i + 1] === '/') { depth--; i += 2; }
          else i++;
        }
        if (depth > 0) this.problem(start, start + 2, 'Unclosed `/*` comment');
        this.comments.push([start, i]);
        continue;
      }
      break;
    }
    if (i >= n) { this.i = n; return null; }
    const s = i, c = src[i];
    const tok = (t, e) => { this.i = e; return { t, v: src.slice(s, e), s, e }; };

    // Strings, with the prefixes b, c, r, br, cr
    const prefix = /^(?:br|cr|b|c|r)?(#*)"/.exec(src.slice(i, i + 40));
    if (prefix && (c === '"' || /[bcr]/.test(c))) {
      const raw = /^(?:br|cr|r)/.test(prefix[0]);
      if (prefix[1] && !raw) { /* b#"…" does not exist: it falls through as an identifier */ } else {
        i += prefix[0].length;
        if (raw) {
          const close = '"' + prefix[1];
          const end = src.indexOf(close, i);
          if (end < 0) { this.problem(s, s + prefix[0].length, 'Unclosed string'); return tok('str', n); }
          return tok('str', end + close.length);
        }
        while (i < n && src[i] !== '"') i += src[i] === '\\' ? 2 : 1;
        if (i >= n) { this.problem(s, s + 1, 'Unclosed string'); return tok('str', n); }
        return tok('str', i + 1);
      }
    }
    // Character or lifetime
    if (c === "'" || (c === 'b' && src[i + 1] === "'")) {
      const q = c === 'b' ? i + 1 : i;
      if (src[q + 1] === '\\') {
        let k = q + 2;
        while (k < n && src[k] !== "'" && src[k] !== '\n') k++;
        if (src[k] === "'") return tok('char', k + 1);
      } else {
        const cp = src.codePointAt(q + 1);
        const len = cp > 0xffff ? 2 : 1;
        if (cp !== undefined && src[q + 1 + len] === "'" && src[q + 1] !== "'") return tok('char', q + 2 + len);
      }
      if (c === "'") {
        let k = i + 1;
        while (k < n && ID_PART.test(src[k])) k++;
        if (k > i + 1) return tok('life', k);
        return tok('punct', i + 1);
      }
    }
    if (ID_START.test(c)) {
      let k = i + 1;
      if (c === 'r' && src[k] === '#' && ID_START.test(src[k + 1] || '')) k += 1;
      while (k < n && ID_PART.test(src[k])) k++;
      return tok('id', k);
    }
    if (/[0-9]/.test(c)) {
      let k = i + 1;
      while (k < n && /[0-9a-zA-Z_]/.test(src[k])) k++;
      if (src[k] === '.' && /[0-9]/.test(src[k + 1] || '')) {
        k++;
        while (k < n && /[0-9a-zA-Z_]/.test(src[k])) k++;
      }
      return tok('num', k);
    }
    for (const op of ['..=', '...', '->', '=>', '::', '..']) {
      if (src.startsWith(op, i)) return tok('punct', i + op.length);
    }
    const cp = src.codePointAt(i);
    return tok('punct', i + (cp > 0xffff ? 2 : 1));
  }

  peek(k = 0) {
    while (this.buffer.length <= k) {
      const t = this.read();
      if (!t) return null;
      this.buffer.push(t);
    }
    return this.buffer[k];
  }

  take() {
    const t = this.buffer.length ? this.buffer.shift() : this.read();
    if (!t) return null;
    if (t.t === 'punct') {
      if (OPEN[t.v]) this.stack.push(t);
      else if (CLOSE[t.v]) {
        const top = this.stack[this.stack.length - 1];
        if (top && top.v === CLOSE[t.v]) this.stack.pop();
        else if (top) {
          this.problem(t.s, t.e, `Found \`${t.v}\`, but the \`${top.v}\` from line ${this.where(top.s).line} is still open`);
          // Recovery: if a match exists further down the stack, close everything up to it.
          const at = this.stack.map((o) => o.v).lastIndexOf(CLOSE[t.v]);
          if (at >= 0) this.stack.length = at;
        } else this.problem(t.s, t.e, `Stray \`${t.v}\`: there is nothing to close`);
      }
    }
    return t;
  }

  is(value, k = 0) { const t = this.peek(k); return !!t && t.v === value; }

  /** Skips to the end of a braced AnTT text that starts at `open`, leaving the reader right after it. */
  raw(open) {
    const src = this.src, n = src.length;
    const local = [];
    let i = open;
    for (; i < n; i++) {
      const c = src[i];
      if (c === '"') {
        i++;
        while (i < n && src[i] !== '"' && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1;
        continue;
      }
      if (c === '-' && src[i + 1] === '-' && (i === 0 || ANTT_DELIMS.has(src[i - 1]))) {
        const end = src.indexOf('\n', i);
        i = end < 0 ? n : end;
        continue;
      }
      if (c === 'b' && src[i + 1] === "'" && (i === 0 || ANTT_DELIMS.has(src[i - 1]))) {
        let k = i + 2;
        while (k < n && src[k] !== "'" && src[k] !== '\n') k += src[k] === '\\' ? 2 : 1;
        i = k;
        continue;
      }
      if (c === '{' || c === '(' || c === '[') local.push({ v: c, s: i });
      else if (c === '}' || c === ')' || c === ']') {
        const top = local[local.length - 1];
        if (top && top.v === CLOSE[c]) local.pop();
        else if (c === '}') {
          // A brace that does not match the open bracket: report it and close the clause.
          if (top) this.problem(top.s, top.s + 1, `\`${top.v}\` is not closed inside the clause`);
          local.length = 0;
        } else this.problem(i, i + 1, `Stray \`${c}\` inside the clause`);
        if (!local.length) { i++; break; }
      }
    }
    if (local.length) this.problem(open, open + 1, 'Unclosed clause: missing `}`');
    this.i = Math.min(i, n);
    this.buffer.length = 0;
    return { start: open, end: this.i, text: src.slice(open + 1, Math.max(open + 1, this.i - 1)).trim() };
  }

  finish() {
    for (const t of this.stack) this.problem(t.s, t.e, `Unclosed \`${t.v}\``);
  }
}

/**
 * The parameters of a function, from the text between its parentheses.
 * Devuelve [{ name, type, ref }], donde `ref` es '', '&' o '&mut'.
 */
export function parseParams(text) {
  const parts = [];
  let depth = 0, from = 0;
  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (c === '(' || c === '[' || c === '{' || c === '<') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === '>' && text[k - 1] !== '-') depth--;
    else if (c === ',' && depth === 0) { parts.push(text.slice(from, k)); from = k + 1; }
  }
  parts.push(text.slice(from));
  const out = [];
  for (const raw of parts) {
    const part = raw.replace(/\/\/[^\n]*/g, ' ').replace(/#\[[^\]]*\]/g, ' ').trim();
    if (!part) continue;
    const self = /^(&\s*(?:'\w+\s+)?(?:pin\s+)?(mut\s+)?|mut\s+)?self\b/.exec(part);
    if (self) {
      out.push({ name: 'self', type: part, ref: !part.startsWith('&') ? '' : self[2] ? '&mut' : '&', self: true });
      continue;
    }
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    const type = part.slice(colon + 1).trim().replace(/\s+/g, ' ');
    const ref = /^&\s*(?:'\w+\s+)?(?:pin\s+)?mut\b/.test(type) ? '&mut' : type.startsWith('&') ? '&' : '';
    for (const m of part.slice(0, colon).matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) {
      if (m[0] !== 'mut' && m[0] !== 'ref' && m[0] !== '_') out.push({ name: m[0], type, ref });
    }
  }
  return out;
}

function firstWord(text) {
  const m = /[\p{L}_][\p{L}\p{N}_]*/u.exec(text);
  return m ? m[0] : '';
}

export function analyze(src) {
  const sc = new Scanner(src);
  const out = {
    crate: { dialect: null, total: false, totalDerives: false, neverPanics: false, targets: [], attrs: [] },
    functions: [],
    types: [],
    symbols: [],
    imports: [],
    problems: sc.problems,
  };
  const line = (offset) => sc.where(offset).line;
  const symbol = (kind, name, start, depth, detail = '') => {
    const item = { kind, name, line: line(start), endLine: line(start), depth, detail };
    out.symbols.push(item);
    return item;
  };

  /** Reads `#[...]` or `#![...]`. Returns {inner, name, text}. */
  function attribute() {
    sc.take();
    const inner = sc.is('!');
    if (inner) sc.take();
    if (!sc.is('[')) return null;
    const open = sc.take();
    let depth = 1, end = open.e;
    while (depth > 0) {
      const t = sc.take();
      if (!t) break;
      if (t.v === '[') depth++;
      else if (t.v === ']') depth--;
      end = t.e;
    }
    const text = src.slice(open.e, Math.max(open.e, end - 1)).trim();
    return { inner, name: firstWord(text), text };
  }

  function crateAttribute(attr) {
    out.crate.attrs.push(attr.text);
    if (attr.name === 'dialect') out.crate.dialect = (/\(\s*(\w+)/.exec(attr.text) || [])[1] || null;
    else if (attr.name === 'total') { if (/derives/.test(attr.text)) out.crate.totalDerives = true; else out.crate.total = true; }
    else if (attr.name === 'never_panics') out.crate.neverPanics = true;
    else if (attr.name === 'targets') out.crate.targets = [...attr.text.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  }

  function skipAngles() {
    let depth = 0;
    for (;;) {
      const t = sc.peek();
      if (!t) return;
      if (t.v === '<') depth++;
      else if (t.v === '>') depth--;
      else if ((t.v === '{' || t.v === ';') && depth > 0) return; // broken header: do not swallow the body
      sc.take();
      if (depth <= 0) return;
    }
  }

  function skipGroup() {
    const open = sc.take();
    if (!open || !OPEN[open.v]) return open ? open.e : src.length;
    let depth = 1, end = open.e;
    while (depth > 0) {
      const t = sc.take();
      if (!t) break;
      if (OPEN[t.v]) depth++;
      else if (CLOSE[t.v]) depth--;
      end = t.e;
    }
    return end;
  }

  /** Reads a clause whose keyword is the next token. */
  function clause(into) {
    const word = sc.take();
    let star = false, name = '';
    if (sc.is('*')) { sc.take(); star = true; }
    if (sc.peek()?.t === 'id' && sc.is('{', 1)) name = sc.take().v;
    if (!sc.is('{')) {
      sc.problem(word.s, word.e, `After \`${word.v}\`, a clause in braces is expected`);
      return;
    }
    const body = sc.raw(sc.peek().s);
    into?.push({ kind: word.v, name, star, text: body.text, line: line(word.s), start: body.start, end: body.end });
    if (!body.text) sc.problem(word.s, body.end, `The \`${word.v}\` clause is empty`, 'warning');
  }

  /** Skips a `{ ... }` code block, counting what matters in the body. */
  function block(stats) {
    const open = sc.take();
    let depth = 1, end = open.e;
    while (depth > 0) {
      const t = sc.peek();
      if (!t) break;
      if (t.t === 'id') {
        if (t.v === 'unsafe' && sc.is('{', 1)) { if (stats) stats.unsafeBlocks++; }
        else if (t.v === 'prove' && sc.is('!', 1) && sc.is('{', 2)) {
          sc.take(); sc.take();
          end = sc.raw(sc.peek().s).end;
          if (stats) stats.proves++;
          continue;
        } else if (BODY_CLAUSE_WORDS.has(t.v) && (sc.is('{', 1) || (sc.peek(1)?.t === 'id' && sc.is('{', 2)))) {
          clause(null);
          continue;
        } else if (t.v === 'ghost' && sc.is('{', 1)) {
          sc.take();
          end = sc.raw(sc.peek().s).end;
          continue;
        }
      }
      sc.take();
      if (t.v === '{') depth++;
      else if (t.v === '}') depth--;
      end = t.e;
    }
    return end;
  }

  function skipToSemicolon() {
    let end = sc.i;
    for (;;) {
      const t = sc.peek();
      if (!t || t.v === '}') return end;
      if (OPEN[t.v]) { end = t.v === '{' ? block(null) : skipGroup(); continue; }
      sc.take();
      end = t.e;
      if (t.v === ';') return end;
    }
  }

  function fn(container, attrs, mods, start, docs, depth) {
    const kw = sc.take();
    const nameTok = sc.peek();
    if (!nameTok || nameTok.t !== 'id') return;
    sc.take();
    if (sc.is('<')) skipAngles();
    let headerEnd = nameTok.e;
    const paramsStart = sc.is('(') ? sc.peek().s : -1;
    if (sc.is('(')) headerEnd = skipGroup();
    const info = {
      name: nameTok.v, col: sc.where(nameTok.s).col, start, end: nameTok.e, body: null,
      params: paramsStart < 0 ? [] : parseParams(src.slice(paramsStart + 1, Math.max(paramsStart + 1, headerEnd - 1))),
      qual: container?.name ? `${container.name}::${nameTok.v}` : nameTok.v,
      line: line(nameTok.s), endLine: line(nameTok.s), startLine: line(start),
      vis: mods.vis, async: !!mods.async, unsafeFn: !!mods.unsafe, asm: !!mods.asm, constFn: !!mods.const,
      attrs: attrs.map((a) => a.text), marks: {}, clauses: [], hasBody: false,
      unsafeBlocks: 0, proves: 0, signature: '', docs, container: container ? { kind: container.kind, name: container.name, trait: container.trait || '' } : null,
    };
    for (const a of attrs) {
      if (['total', 'never_panics', 'unconfined', 'partial', 'test', 'inline'].includes(a.name)) info.marks[a.name] = true;
    }
    let sawClause = false;
    for (;;) {
      const t = sc.peek();
      if (!t || t.v === '}') break;
      if (t.v === ';') { sc.take(); info.endLine = line(t.s); info.end = t.e; break; }
      if (t.v === '{') {
        const end = block(info);
        info.hasBody = true;
        info.body = [t.s, end];
        info.end = end;
        info.endLine = line(Math.max(0, end - 1));
        break;
      }
      if (t.t === 'id' && CLAUSE_WORDS.has(t.v) && (sc.is('{', 1) || sc.is('*', 1) || (sc.peek(1)?.t === 'id' && sc.is('{', 2)))) {
        sawClause = true;
        clause(info.clauses);
        continue;
      }
      if (t.v === 'ghost' && sc.peek(1)?.t === 'id' && sc.is(':', 2)) {
        sawClause = true;
        sc.take();
        const ghostName = sc.take().v;
        sc.take();
        if (sc.is('{')) {
          const body = sc.raw(sc.peek().s);
          info.clauses.push({ kind: 'ghost', name: ghostName, star: false, text: body.text, line: line(t.s), start: body.start, end: body.end });
        }
        continue;
      }
      sc.take();
      if (!sawClause) headerEnd = t.e;
    }
    info.signature = src.slice(kw.s, headerEnd).replace(/\s+/g, ' ').trim();
    out.functions.push(info);
    const sym = symbol('fn', nameTok.v, nameTok.s, depth, info.signature);
    sym.endLine = info.endLine;
    sym.fn = info;
  }

  function struct(attrs, start, depth) {
    sc.take();
    const nameTok = sc.take();
    if (!nameTok || nameTok.t !== 'id') return;
    const type = { kind: 'struct', name: nameTok.v, line: line(nameTok.s), col: sc.where(nameTok.s).col, invariants: [], fields: [], model: false, attrs: attrs.map((a) => a.text) };
    out.types.push(type);
    const sym = symbol('struct', nameTok.v, nameTok.s, depth);
    if (sc.is('<')) skipAngles();
    for (;;) {
      const t = sc.peek();
      if (!t || t.v === '}') break;
      if (t.v === ';') { sc.take(); break; }
      if (t.v === '(') { skipGroup(); continue; }
      if (t.v === '{') {
        sc.take();
        let depthIn = 1, before = '{';
        while (depthIn > 0) {
          const f = sc.peek();
          if (!f) break;
          if (f.v === 'ghost' && sc.peek(1)?.t === 'id' && sc.is(':', 2) && sc.is('{', 3)) {
            sc.take();
            const ghostName = sc.take().v;
            sc.take();
            const body = sc.raw(sc.peek().s);
            type.invariants.push({ name: ghostName, text: body.text, line: line(f.s), start: body.start, end: body.end });
            before = '}';
            continue;
          }
          // A field: `name: Type` at the start of the body, after a comma or after `pub`.
          if (depthIn === 1 && f.t === 'id' && sc.is(':', 1) && ['{', ',', 'pub', ')', ']', 'pin'].includes(before)) {
            type.fields.push({ name: f.v, line: line(f.s), col: sc.where(f.s).col });
          }
          before = f.v;
          sc.take();
          if (f.v === '{') depthIn++;
          else if (f.v === '}') depthIn--;
          sym.endLine = line(f.s);
        }
        break;
      }
      sc.take();
    }
  }

  function ghostMember(container) {
    // `ghost { from .. use .. };` · `ghost Name = { .. };` · `ghost name: { .. };`
    const word = sc.take();
    if (sc.is('{')) {
      const body = sc.raw(sc.peek().s);
      out.imports.push({ text: body.text, line: line(word.s) });
    } else if (sc.peek()?.t === 'id') {
      const nameTok = sc.take();
      if ((sc.is('=') || sc.is(':')) && sc.is('{', 1)) {
        sc.take();
        const body = sc.raw(sc.peek().s);
        if (container) (container.ghosts ||= []).push({ name: nameTok.v, text: body.text, line: line(word.s) });
      }
    }
    if (sc.is(';')) sc.take();
  }

  function implHeader() {
    // Returns { type, trait }, reading up to the brace.
    const parts = [];
    for (;;) {
      const t = sc.peek();
      if (!t || t.v === '{' || t.v === ';' || t.v === '}') break;
      sc.take();
      parts.push(t);
    }
    let angle = 0, forAt = -1, whereAt = parts.length;
    parts.forEach((t, k) => {
      if (t.v === '<') angle++;
      else if (t.v === '>') angle--;
      else if (angle === 0 && t.v === 'for' && forAt < 0) forAt = k;
      else if (angle === 0 && t.v === 'where' && whereAt === parts.length) whereAt = k;
    });
    const nameOf = (list) => {
      let depth = 0, last = '';
      for (const t of list) {
        if (t.v === '<') { if (last) break; depth++; continue; }
        if (t.v === '>') { depth--; continue; }
        if (depth > 0) continue;
        if (t.v === 'as') break;
        if (t.t === 'id' && !['dyn', 'mut', 'const', 'pin', 'impl', 'unsafe'].includes(t.v)) last = t.v;
      }
      return last;
    };
    const head = parts.slice(0, whereAt);
    if (forAt >= 0) return { trait: nameOf(head.slice(0, forAt)), type: nameOf(head.slice(forAt + 1)) };
    // Without `for`: skip the leading `<T>` of `impl<T> Type<T>`.
    let from = 0;
    if (head[0]?.v === '<') {
      let depth = 0;
      for (let k = 0; k < head.length; k++) {
        if (head[k].v === '<') depth++;
        else if (head[k].v === '>') { depth--; if (depth === 0) { from = k + 1; break; } }
      }
    }
    return { trait: '', type: nameOf(head.slice(from)) };
  }

  function items(container, depth) {
    let attrs = [];
    for (;;) {
      const t = sc.peek();
      if (!t) return;
      if (t.v === '}') return;
      if (t.v === '#') {
        const attr = attribute();
        if (attr) { if (attr.inner) { if (!container) crateAttribute(attr); } else attrs.push(attr); }
        sc.docs = sc.docs.slice();
        continue;
      }
      const docs = sc.docs.join(' ');
      sc.docs = [];
      const start = t.s;
      const mods = { vis: '' };
      for (;;) {
        const m = sc.peek();
        if (!m || m.t !== 'id') break;
        if (m.v === 'const' && !(sc.peek(1) && ['fn', 'unsafe', 'async', 'extern'].includes(sc.peek(1).v))) break;
        if (m.v !== 'const' && !MODIFIERS.has(m.v)) break;
        if (m.v === 'asm' && !sc.is('fn', 1)) break;
        if (m.v === 'unsafe' && sc.is('{', 1)) break;
        sc.take();
        if (m.v === 'pub') {
          mods.vis = 'pub';
          if (sc.is('(')) { const end = skipGroup(); mods.vis = src.slice(m.s, end).replace(/\s+/g, ''); }
        } else if (m.v === 'extern') { mods.extern = true; if (sc.peek()?.t === 'str') sc.take(); }
        else mods[m.v] = true;
      }
      const k = sc.peek();
      if (!k) return;
      if (k.v === 'fn' && sc.peek(1)?.t === 'id') fn(container, attrs, mods, start, docs, depth);
      else if (k.v === 'struct') struct(attrs, start, depth);
      else if (k.v === 'enum' || k.v === 'union') {
        sc.take();
        const nameTok = sc.take();
        if (nameTok?.t === 'id') {
          const type = { kind: 'enum', name: nameTok.v, line: line(nameTok.s), col: sc.where(nameTok.s).col, invariants: [], variants: [], model: false, attrs: attrs.map((a) => a.text) };
          out.types.push(type);
          const sym = symbol('enum', nameTok.v, nameTok.s, depth);
          while (sc.peek() && !sc.is('{') && !sc.is(';') && !sc.is('}')) sc.take();
          if (sc.is('{')) {
            // Variants: a name at the start of the body, after a comma or after an attribute.
            sc.take();
            let depthIn = 1, before = '{';
            while (depthIn > 0) {
              const v = sc.take();
              if (!v) break;
              if (depthIn === 1 && v.t === 'id' && /^[A-Z]/.test(v.v) && ['{', ',', ']'].includes(before)) type.variants.push({ name: v.v, line: line(v.s), col: sc.where(v.s).col });
              if (OPEN[v.v]) depthIn++;
              else if (CLOSE[v.v]) depthIn--;
              before = v.v;
              sym.endLine = line(v.s);
            }
          }
        }
      } else if (k.v === 'trait') {
        sc.take();
        const nameTok = sc.take();
        if (nameTok?.t === 'id') {
          const inner = { kind: 'trait', name: nameTok.v };
          out.types.push({ kind: 'trait', name: nameTok.v, line: line(nameTok.s), col: sc.where(nameTok.s).col, invariants: [], model: false, attrs: attrs.map((a) => a.text), container: inner });
          const sym = symbol('trait', nameTok.v, nameTok.s, depth);
          while (sc.peek() && !sc.is('{') && !sc.is(';') && !sc.is('}')) sc.take();
          if (sc.is('{')) { sc.take(); items(inner, depth + 1); const close = sc.take(); if (close) sym.endLine = line(close.s); }
        }
      } else if (k.v === 'impl') {
        sc.take();
        const head = implHeader();
        const inner = { kind: 'impl', name: head.type, trait: head.trait };
        const label = head.trait ? `${head.trait} for ${head.type}` : head.type;
        const sym = symbol('impl', label || 'impl', k.s, depth);
        if (sc.is('{')) { sc.take(); items(inner, depth + 1); const close = sc.take(); if (close) sym.endLine = line(close.s); }
        if (head.trait === 'Model') {
          const type = out.types.find((x) => x.name === head.type);
          if (type) { type.model = true; type.modelGhosts = inner.ghosts || []; }
        }
      } else if (k.v === 'mod') {
        sc.take();
        const nameTok = sc.take();
        if (nameTok?.t === 'id') {
          const sym = symbol('mod', nameTok.v, nameTok.s, depth);
          if (sc.is('{')) { sc.take(); items({ kind: 'mod', name: container?.kind === 'mod' ? `${container.name}::${nameTok.v}` : nameTok.v }, depth + 1); const close = sc.take(); if (close) sym.endLine = line(close.s); }
          else if (sc.is(';')) sc.take();
        }
      } else if (k.v === 'ghost') ghostMember(container);
      else if (k.v === 'const' || k.v === 'static' || k.v === 'type') {
        sc.take();
        if (sc.is('mut')) sc.take();
        const nameTok = sc.peek();
        if (nameTok?.t === 'id') symbol(k.v, nameTok.v, nameTok.s, depth);
        skipToSemicolon();
      } else if (k.v === 'use' || k.v === 'extern') skipToSemicolon();
      else if (k.v === 'macro_rules' && sc.is('!', 1)) {
        sc.take(); sc.take();
        const nameTok = sc.peek();
        if (nameTok?.t === 'id') { sc.take(); symbol('macro', nameTok.v, nameTok.s, depth); }
        if (sc.peek() && OPEN[sc.peek().v]) skipGroup();
        if (sc.is(';')) sc.take();
      } else if (k.t === 'id' && sc.is('!', 1)) {
        sc.take(); sc.take();
        if (sc.peek() && OPEN[sc.peek().v]) { if (sc.is('{')) block(null); else skipGroup(); }
        if (sc.is(';')) sc.take();
      } else if (k.v === '{') block(null);
      else sc.take();
      attrs = [];
    }
  }

  for (;;) {
    items(null, 0);
    const t = sc.take(); // a stray `}` at the top level
    if (!t) break;
  }
  sc.finish();

  for (const f of out.functions) classify(f, out.crate);
  return out;
}

/** Decides which group a function falls into, by what it promises. */
function classify(f, crate) {
  const total = f.marks.total || (crate.total && !f.marks.partial);
  const neverPanics = f.marks.never_panics || crate.neverPanics;
  const real = f.clauses.filter((c) => c.kind !== 'ghost');
  f.total = !!total;
  f.neverPanics = !!(total || neverPanics);
  f.hasUnsafe = f.unsafeFn || f.unsafeBlocks > 0 || f.asm;
  f.byHand = f.hasUnsafe || f.clauses.some((c) => c.star);
  if (f.hasUnsafe) f.status = 'unsafe';
  else if (total) f.status = 'total';
  else if (real.length || neverPanics) f.status = 'contract';
  else f.status = 'bare';
}

export const STATUS_LABEL = {
  total: 'total',
  contract: 'with contract',
  unsafe: 'with unsafe',
  bare: 'no contract',
};

/** One sentence, in Spanish, on what the function promises, following Rattle's guide. */
export function promise(f, crate) {
  const parts = [];
  if (f.hasUnsafe) parts.push(f.asm ? 'machine code verified against its contract' : 'uses unsafe: its safety is proved by hand');
  if (f.total) parts.push('never panics and terminates');
  else if (f.neverPanics) parts.push('never panics');
  if (f.marks.unconfined) parts.push('may do I/O and exit');
  const req = f.clauses.filter((c) => c.kind === 'requires').length;
  const ens = f.clauses.filter((c) => c.kind === 'ensures').length;
  if (req) parts.push(`${req} ${req === 1 ? 'precondition' : 'preconditions'}`);
  if (ens) parts.push(`${ens} ${ens === 1 ? 'guarantee' : 'guarantees'}`);
  if (!parts.length) {
    return crate?.dialect === 'Rust'
      ? 'safe; may panic or never return'
      : 'no undefined behavior; may panic or never return';
  }
  return parts.join(' · ');
}

export const CLAUSE_HELP = {
  requires: 'What every verified caller must prove before calling. Nothing checks it at run time.',
  ensures: 'What holds if the function returns.',
  always: 'Holds after each system call the function makes.',
  canceled: 'On an async fn: holds if the future is dropped before it is ready.',
  total_if: 'The function terminates if this holds.',
  panics_only_if: 'If it panics, this holds. With ⊥, it never panics.',
  spec: 'A limit on what the function may do.',
  ghost: 'A parameter only clauses can see; the caller\'s Invariants.antt supplies it.',
};
