// Semantic coloring for Rattle: it tells apart parameters, local variables, fields, methods,
// calls and kinds of types. It goes by the shape of the code, with no compiler, so it is a
// good approximation and not the truth: where it is unsure, it applies no color.
import { tokenize } from './tokens.js';

export const LEGEND = {
  tokenTypes: ['parameter', 'variable', 'variableMutable', 'property', 'method', 'functionCall', 'functionDecl',
    'struct', 'enum', 'interface', 'typeParameter', 'enumMember', 'namespace', 'selfKeyword', 'type'],
  tokenModifiers: [],
};
const TYPE_INDEX = Object.fromEntries(LEGEND.tokenTypes.map((name, k) => [name, k]));

const KEYWORDS = new Set(['as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'do', 'dyn', 'else', 'enum', 'extern',
  'false', 'final', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return',
  'static', 'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while', 'pin', 'asm', 'union',
  'requires', 'ensures', 'ghost', 'abstract', 'become', 'box', 'gen', 'macro', 'override', 'priv', 'try', 'typeof',
  'unsized', 'virtual', 'yield', '_']);
const PRIMITIVES = new Set(['u8', 'u16', 'u32', 'u64', 'u128', 'usize', 'i8', 'i16', 'i32', 'i64', 'i128', 'isize', 'f32', 'f64', 'bool', 'char', 'str', 'Self']);
const PRELUDE_VARIANTS = new Set(['Some', 'None', 'Ok', 'Err']);
const OPEN = new Set(['{', '(', '[']);
const CLOSE = new Set(['}', ')', ']']);
// After one of these, a `|` opens the parameters of a closure instead of being an "or".
const BEFORE_CLOSURE = new Set(['(', ',', '=', '{', ';', '=>', '[', ':', 'return', 'move', '|', '&', '!']);
const ANTT_WORD = /[^\s"(),.;@{}«»⦃⦄\[\]]+/g;

/**
 * Walks the file and returns:
 *  - `tokens`: [{ s, e, type }] to color, in order;
 *  - `fns`: the function scopes, with their parameters and local variables, for completion;
 *  - `sc`: the scanner, to turn an offset into a line and a column.
 */
export function analyzeTokens(src) {
  const { toks, sc } = tokenize(src);
  const out = [];
  const done = new Set();
  const emit = (k, type) => { if (!done.has(k)) { done.add(k); out.push({ s: toks[k].s, e: toks[k].e, type }); } };

  const structs = new Set(), enums = new Set(), traits = new Set();
  toks.forEach((t, k) => {
    if (t.t !== 'id' || toks[k + 1]?.t !== 'id') return;
    if (t.v === 'struct' || t.v === 'union') structs.add(toks[k + 1].v);
    else if (t.v === 'enum') enums.add(toks[k + 1].v);
    else if (t.v === 'trait') traits.add(toks[k + 1].v);
  });

  const fns = [];
  const fnStack = [];       // { depth, scope } of the functions whose body is open
  const genericStack = [];  // { depth, names }
  const ctxStack = [];      // { depth, kind, fields, antt }
  let depth = 0, parens = 0;
  let pending = null, pendingGenerics = null, pendingCtx = null;

  const scopeNow = () => pending || fnStack[fnStack.length - 1]?.scope || null;
  const isGeneric = (name) => !!(pending?.generics.has(name) || pendingGenerics?.has(name)
    || fnStack.some((f) => f.scope.generics.has(name)) || genericStack.some((g) => g.names.has(name)));
  const typeKind = (name) => (isGeneric(name) ? 'typeParameter' : structs.has(name) ? 'struct' : enums.has(name) ? 'enum' : traits.has(name) ? 'interface' : 'type');

  /** Names between `<` and `>` starting at `at` (which points at the `<`). Returns the index of the closing `>`. */
  const generics = (at, into) => {
    let angle = 0, k = at;
    for (; k < toks.length; k++) {
      const t = toks[k];
      if (t.v === '<') angle++;
      else if (t.v === '>') { angle--; if (angle === 0) break; }
      else if (t.v === '{' || t.v === ';' || (t.v === '(' && angle === 0)) break;
      else if (angle === 1 && t.t === 'id' && /^[A-Z]/.test(t.v) && (toks[k - 1].v === '<' || toks[k - 1].v === ',')) { into.add(t.v); emit(k, 'typeParameter'); }
    }
    return k;
  };

  /**
   * Declares the names of a pattern from `from` up to where `stop(token)` says, or up to the closer
   * of a bracket the pattern did not open. Returns the index where it stopped.
   */
  const bind = (from, stop, scope, { asParameter = false, skipTypes = false } = {}) => {
    const open = [];
    let mutable = false, inType = false, k = from;
    for (; k < toks.length; k++) {
      const t = toks[k];
      if (!open.length && stop(t)) break;
      if (t.t === 'antt' || t.t === 'str') continue;
      if (t.t === 'punct') {
        if (OPEN.has(t.v)) open.push(t.v);
        else if (CLOSE.has(t.v)) { if (!open.length) break; open.pop(); }
        else if (skipTypes && !open.length && t.v === ':') inType = true;
        else if (skipTypes && !open.length && t.v === ',') inType = false;
        continue;
      }
      if (t.t !== 'id' || inType) continue;
      if (t.v === 'mut') { mutable = true; continue; }
      const next = toks[k + 1]?.v, prev = toks[k - 1]?.v;
      if (next === ':' && open[open.length - 1] === '{') { emit(k, 'property'); mutable = false; continue; }
      const binding = /^[a-z_]/.test(t.v) && !KEYWORDS.has(t.v) && next !== '(' && next !== '::' && next !== '{' && next !== '!' && prev !== '::' && prev !== '.';
      if (binding && scope) {
        if (asParameter) { scope.params.set(t.v, {}); emit(k, 'parameter'); }
        else { scope.locals.set(t.v, { mutable }); emit(k, mutable ? 'variableMutable' : 'variable'); }
      }
      mutable = false;
    }
    return k;
  };

  /** Colors, inside an AnTT text, the names that come from the code: parameters, locals or fields. */
  const antt = (tok, scope, fields) => {
    const text = src.slice(tok.s, tok.e);
    for (const m of text.matchAll(ANTT_WORD)) {
      const word = m[0];
      let type = null;
      if (scope?.params.has(word)) type = word === 'self' ? 'selfKeyword' : 'parameter';
      else if (scope?.locals.has(word)) type = scope.locals.get(word).mutable ? 'variableMutable' : 'variable';
      else if (fields?.has(word)) type = 'property';
      if (type) out.push({ s: tok.s + m.index, e: tok.s + m.index + word.length, type });
    }
  };

  /** Index where the pattern of the arm whose `=>` is at `arrow` starts. */
  const armStart = (arrow) => {
    let d = 0, p = arrow - 1;
    for (; p >= 0; p--) {
      const t = toks[p];
      if (t.t !== 'punct') continue;
      if (CLOSE.has(t.v)) {
        if (t.v === '}' && d === 0) {
          let q = p - 1, inner = 1;
          for (; q >= 0 && inner; q--) {
            if (toks[q].t !== 'punct') continue;
            if (toks[q].v === '}') inner++;
            else if (toks[q].v === '{') inner--;
          }
          q++;
          const before = toks[q - 1];
          if (!(before && before.t === 'id' && /^[A-Z]/.test(before.v))) break; // it was a block: the arm starts after it
          p = q;
          continue;
        }
        d++;
      } else if (OPEN.has(t.v)) { if (d === 0) break; d--; }
      else if (d === 0 && (t.v === ',' || t.v === ';')) break;
    }
    return p + 1;
  };

  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    const prev = toks[k - 1]?.v, next = toks[k + 1]?.v;

    if (t.t === 'antt') {
      const ctx = ctxStack[ctxStack.length - 1];
      if (!scopeNow() && ctx?.kind === 'struct') ctx.antt.push(t);
      else antt(t, scopeNow(), null);
      continue;
    }

    if (t.t === 'punct') {
      if (t.v === '#' && (next === '[' || (next === '!' && toks[k + 2]?.v === '['))) {
        // An attribute: the regular highlighting colors it.
        let d = 0;
        for (k += 1; k < toks.length; k++) {
          if (toks[k].v === '[') d++;
          else if (toks[k].v === ']') { d--; if (d === 0) break; }
        }
        continue;
      }
      if (t.v === '(' || t.v === '[') parens++;
      else if (t.v === ')' || t.v === ']') parens = Math.max(0, parens - 1);
      else if (t.v === '{') {
        if (pending && parens === 0) { fnStack.push({ depth, scope: pending }); pending.body = t.s; pending = null; }
        else if (pendingCtx) { ctxStack.push({ ...pendingCtx, depth }); pendingCtx = null; }
        if (pendingGenerics) { genericStack.push({ depth, names: pendingGenerics }); pendingGenerics = null; }
        depth++;
      } else if (t.v === '}') {
        depth = Math.max(0, depth - 1);
        while (fnStack.length && fnStack[fnStack.length - 1].depth >= depth) fnStack.pop().scope.end = t.e;
        while (genericStack.length && genericStack[genericStack.length - 1].depth >= depth) genericStack.pop();
        while (ctxStack.length && ctxStack[ctxStack.length - 1].depth >= depth) {
          const ctx = ctxStack.pop();
          for (const range of ctx.antt) antt(range, null, ctx.fields);
        }
      } else if (t.v === ';' && parens === 0) {
        if (pending) { pending.end = t.e; pending = null; }
        pendingGenerics = null;
        pendingCtx = null;
      } else if (t.v === '|' && fnStack.length && next !== '|' && (prev === undefined || BEFORE_CLOSURE.has(prev))) {
        // Parameters of a closure.
        k = bind(k + 1, (x) => x.v === '|', scopeNow(), { asParameter: true, skipTypes: true });
      } else if (t.v === '=>' && fnStack.length) {
        const from = armStart(k);
        bind(from, (x) => x === t || x.v === 'if', scopeNow());
      }
      continue;
    }

    if (t.t !== 'id' || done.has(k)) continue;

    if (t.v === 'fn' && toks[k + 1]?.t === 'id') {
      emit(k + 1, 'functionDecl');
      const scope = { name: toks[k + 1].v, start: t.s, end: toks[k + 1].e, body: -1, params: new Map(), locals: new Map(), generics: new Set() };
      fns.push(scope);
      pending = scope;
      let at = k + 2;
      if (toks[at]?.v === '<') at = generics(at, scope.generics) + 1;
      if (toks[at]?.v === '(') {
        // The names of the parameters; the general pass classifies their types.
        let d = 0, inType = false;
        for (let j = at; j < toks.length; j++) {
          const p = toks[j];
          if (p.t === 'punct') {
            if (OPEN.has(p.v)) d++;
            else if (CLOSE.has(p.v)) { d--; if (d === 0) break; }
            else if (d === 1 && p.v === ':') inType = true;
            else if (d === 1 && p.v === ',') inType = false;
            continue;
          }
          if (p.t !== 'id' || inType) continue;
          if (p.v === 'self') { scope.params.set('self', {}); emit(j, 'selfKeyword'); }
          else if (/^[a-z_]/.test(p.v) && !KEYWORDS.has(p.v) && toks[j + 1]?.v !== '(') { scope.params.set(p.v, {}); emit(j, 'parameter'); }
        }
      }
      k += 1;
      continue;
    }
    if ((t.v === 'struct' || t.v === 'union' || t.v === 'enum' || t.v === 'trait') && toks[k + 1]?.t === 'id') {
      emit(k + 1, t.v === 'enum' ? 'enum' : t.v === 'trait' ? 'interface' : 'struct');
      if (t.v !== 'trait') pendingCtx = { kind: t.v === 'enum' ? 'enum' : 'struct', fields: new Set(), antt: [] };
      if (toks[k + 2]?.v === '<') { pendingGenerics = new Set(); generics(k + 2, pendingGenerics); }
      k += 1;
      continue;
    }
    if (t.v === 'impl' && next === '<') { pendingGenerics = new Set(); k = generics(k + 1, pendingGenerics); continue; }
    if (t.v === 'let' && fnStack.length) {
      bind(k + 1, (x) => x.v === '=' || x.v === ':' || x.v === ';' || x.v === 'else', scopeNow());
      continue;
    }
    if (t.v === 'for' && fnStack.length && next !== '<') {
      bind(k + 1, (x) => x.v === 'in', scopeNow());
      continue;
    }
    if (t.v === 'self') { if (scopeNow()) emit(k, 'selfKeyword'); continue; }
    if (KEYWORDS.has(t.v) || next === '!') continue;

    // Declarations of fields and of variants.
    const ctx = ctxStack[ctxStack.length - 1];
    if (ctx && !fnStack.length && depth === ctx.depth + 1 && parens === 0) {
      if (ctx.kind === 'struct' && next === ':' && ['{', ',', 'pub', ')', ']', 'pin'].includes(prev)) { ctx.fields.add(t.v); emit(k, 'property'); continue; }
      if (ctx.kind === 'enum' && /^[A-Z]/.test(t.v) && ['{', ',', ']'].includes(prev)) { emit(k, 'enumMember'); continue; }
    }

    const scope = scopeNow();
    const upper = /^[A-Z]/.test(t.v);
    const constant = /^[A-Z][A-Z0-9_]+$/.test(t.v);
    if (prev === '.') emit(k, next === '(' ? 'method' : 'property');
    else if (next === '::') emit(k, upper ? typeKind(t.v) : 'namespace');
    else if (prev === '::') {
      if (next === '(' && !upper) emit(k, 'functionCall');
      else if (constant) emit(k, 'enumMember');
      else if (upper) {
        const owner = toks[k - 2];
        emit(k, owner && /^[A-Z]/.test(owner.v) && !isGeneric(owner.v) && (enums.has(owner.v) || !structs.has(owner.v) && !traits.has(owner.v) && (next === '(' || next === '{' || next === '=>' || next === ',' || next === ')' || next === '|')) ? 'enumMember' : typeKind(t.v));
      } else if (next !== '(' && next !== '<') emit(k, 'namespace');
    } else if (next === ':' && (prev === '{' || prev === ',') && fnStack.length) emit(k, 'property'); // a field in a struct literal
    else if (scope?.params.has(t.v)) emit(k, 'parameter');
    else if (scope?.locals.has(t.v)) emit(k, scope.locals.get(t.v).mutable ? 'variableMutable' : 'variable');
    else if (PRIMITIVES.has(t.v)) { /* the regular highlighting colors it */ }
    else if (next === '(') emit(k, upper ? (PRELUDE_VARIANTS.has(t.v) ? 'enumMember' : typeKind(t.v)) : 'functionCall');
    else if (constant) emit(k, 'enumMember');
    else if (upper) emit(k, PRELUDE_VARIANTS.has(t.v) ? 'enumMember' : typeKind(t.v));
  }
  for (const f of fnStack) f.scope.end = src.length;
  if (pending) pending.end = src.length;

  out.sort((a, b) => a.s - b.s || b.e - a.e);
  const tokens = [];
  let last = -1;
  for (const tok of out) {
    if (tok.s < last) continue;
    tokens.push(tok);
    last = tok.e;
  }
  return { tokens, fns, sc };
}

/** The data Monaco asks for: five numbers per token, with line and column relative to the previous one. */
export function semanticData(src) {
  const { tokens, sc } = analyzeTokens(src);
  const data = new Uint32Array(tokens.length * 5);
  let line = 0, col = 0, at = 0;
  for (const tok of tokens) {
    const where = sc.where(tok.s);
    const l = where.line - 1, c = where.col - 1;
    data[at++] = l - line;
    data[at++] = l === line ? c - col : c;
    data[at++] = tok.e - tok.s;
    data[at++] = TYPE_INDEX[tok.type];
    data[at++] = 0;
    line = l;
    col = c;
  }
  return data;
}

/** Parameters and local variables of the function that contains `offset`. */
export function namesAt(src, offset) {
  const { fns } = analyzeTokens(src);
  let found = null;
  for (const f of fns) if (f.start <= offset && offset <= f.end && (!found || f.start >= found.start)) found = f;
  return found ? { params: [...found.params.keys()], locals: [...found.locals.keys()], generics: [...found.generics] } : { params: [], locals: [], generics: [] };
}
