// Editing aids for Rattle: context-aware completion, parameter help showing the contract
// of the called function, its contract on hover, and "go to definition".
// Everything comes from reading the files of the workspace; there is no compiler behind it.
import { app } from './app.js';
import { debounce } from './ui.js';
import { analyze, promise } from './analyze.js';
import { namesAt } from './semantic.js';
import { symbolCompletions, baseCompletions } from './lang-rattle.js';

const MAX_FILES = 400;
const index = new Map();      // `${store.id}|${path}` → { store, path, analysis }
const specsCache = new Map(); // `${store.id}|${crate folder}` → { at, names }
let building = 0;

const STD = [
  ['Vec', 'Struct'], ['Option', 'Enum'], ['Some', 'EnumMember'], ['None', 'EnumMember'], ['Result', 'Enum'],
  ['Ok', 'EnumMember'], ['Err', 'EnumMember'], ['String', 'Struct'], ['Box', 'Struct'],
];
const MARKS = [
  ['total', 'Never panics and terminates'], ['never_panics', 'Never panics'], ['unconfined', 'May do I/O'],
  ['partial', 'Outside the crate\'s #![total]'], ['derive(Drop)', 'The type may go out of scope'], ['inline', ''], ['test', ''],
];
const CRATE_MARKS = [
  ['dialect(Rust)', 'Start without proofs, under Rust\'s rules'], ['targets("x86_64-linux")', 'x86-64 Linux only: 64-bit usize'],
  ['total', 'The whole crate, total by default'], ['never_panics', 'The whole crate, panic-free by default'],
];
const ANTT_SKIP = new Set(['from', 'use', 'mod', 'data', 'record', 'infix', 'infixl', 'infixr', 'open', 'module', 'mutual', 'where', 'unfolding', 'instances']);

const keyOf = (store, path) => `${store.id}|${path}`;
const docOf = (model) => [...app.docs.values()].find((doc) => doc.model === model) || null;

// ---------- Workspace index ----------

function remember(store, path, text) {
  try { index.set(keyOf(store, path), { store, path, analysis: analyze(text) }); } catch { /* a file that cannot be read stays out */ }
}

async function buildIndex() {
  const store = app.store;
  const token = ++building;
  if (!store) return;
  const paths = app.fileIndex.filter((path) => path.endsWith('.rt')).slice(0, MAX_FILES);
  for (const path of paths) {
    if (token !== building || app.store !== store) return;
    const open = app.docs.get(keyOf(store, path));
    if (open) { remember(store, path, open.model.getValue()); continue; }
    try { remember(store, path, await store.read(path)); } catch { /* unreadable: skipped */ }
  }
}

/** Brings the entry of the file being edited up to date and returns its document. */
function fresh(model) {
  const doc = docOf(model);
  if (doc?.lang === 'rattle') remember(doc.store, doc.path, model.getValue());
  return doc;
}

const refreshDoc = debounce((doc) => {
  if (doc.lang === 'rattle') remember(doc.store, doc.path, doc.model.getValue());
  else if (doc.lang === 'antt') specsCache.clear();
}, 350);

function entries() {
  const current = app.doc;
  const list = [...index.values()].filter((entry) => entry.store === app.store);
  // The open file first.
  return list.sort((a, b) => (current && a.path === current.path ? -1 : 0) - (current && b.path === current.path ? -1 : 0));
}

export function findFunctions(name, { owner = '', method = false } = {}) {
  const found = [];
  for (const entry of entries()) {
    for (const f of entry.analysis.functions) {
      if (f.name !== name) continue;
      if (owner && f.container?.name !== owner) continue;
      if (method && !f.params.some((p) => p.self)) continue;
      found.push({ f, entry });
    }
  }
  return found;
}

function findTypes(name) {
  const found = [];
  for (const entry of entries()) for (const t of entry.analysis.types) if (t.name === name) found.push({ t, entry });
  return found;
}

// ---------- Definitions from specs/ ----------

function parseAntt(text, path) {
  const names = [];
  text.split('\n').forEach((line, k) => {
    if (!line || /^\s/.test(line) || line.startsWith('--')) return;
    const m = /^((?:(?:pub|abbrev|unfoldable|axiom|instance|pattern)[ \t]+)*)([^\s"(),.;@{}«»⦃⦄:=|]+)[ \t]*(?:\{[^}]*\}[ \t]*)?:[ \t]*(.+)$/.exec(line);
    if (m && !ANTT_SKIP.has(m[2])) names.push({ name: m[2], type: m[3].trim(), pub: /\bpub\b/.test(m[1]), path, line: k + 1 });
    const d = /^(?:pub[ \t]+)?(data|record)[ \t]+([^\s"(),.;@{}«»⦃⦄:=|]+)/.exec(line);
    if (d) names.push({ name: d[2], type: d[1], pub: line.startsWith('pub'), path, line: k + 1 });
  });
  return names;
}

function crateDir(path) {
  const at = path.lastIndexOf('/src/');
  if (at >= 0) return path.slice(0, at);
  return path.startsWith('src/') ? '' : null;
}

async function specsOf(doc) {
  const dir = doc ? crateDir(doc.path) : null;
  if (dir === null) return [];
  const key = keyOf(doc.store, dir);
  const cached = specsCache.get(key);
  if (cached && performance.now() - cached.at < 20000) return cached.names;
  const names = [];
  const root = dir ? `${dir}/specs` : 'specs';
  const visit = async (folder, depth) => {
    let list;
    try { list = await doc.store.list(folder); } catch { return; }
    for (const entry of list) {
      if (entry.dir) { if (depth < 2) await visit(entry.path, depth + 1); continue; }
      if (!entry.name.endsWith('.antt')) continue;
      const open = app.docs.get(keyOf(doc.store, entry.path));
      try { names.push(...parseAntt(open ? open.model.getValue() : await doc.store.read(entry.path), entry.path)); } catch { /* unreadable */ }
    }
  };
  await visit(root, 0);
  specsCache.set(key, { at: performance.now(), names });
  return names;
}

// ---------- Texts ----------

function contractMarkdown(f, crate) {
  const marks = ['total', 'never_panics', 'unconfined', 'partial'].filter((mark) => f.marks[mark]).map((mark) => `#[${mark}]`);
  const clauses = f.clauses.map((c) => `    ${c.kind}${c.star ? '*' : ''}${c.name ? ` ${c.name}` : ''} { ${c.text.replace(/\s+/g, ' ')} }`);
  const code = [...marks, f.signature, ...clauses].join('\n');
  const parts = [`\`\`\`rattle\n${code}\n\`\`\``, `Promises: ${promise(f, crate)}.`];
  if (f.clauses.some((c) => c.kind === 'requires')) parts.push('The caller has to prove every `requires`.');
  if (f.docs) parts.push(f.docs);
  return parts.join('\n\n');
}

// ---------- Completion ----------

function register(monaco) {
  const Kind = monaco.languages.CompletionItemKind;
  const asSnippet = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;

  const functionItem = (f, entry, range, { nextIsParen, sort, owner = '' }) => {
    const method = f.params.some((p) => p.self);
    const item = {
      label: { label: f.name, description: owner || (entry.path === app.doc?.path ? '' : entry.path) },
      kind: method ? Kind.Method : Kind.Function,
      detail: f.signature.replace(/^fn\s+/, ''),
      documentation: { value: contractMarkdown(f, entry.analysis.crate) },
      insertText: nextIsParen ? f.name : `${f.name}($0)`,
      sortText: `${sort}${f.name}`,
      range,
    };
    if (!nextIsParen) {
      item.insertTextRules = asSnippet;
      item.command = { id: 'editor.action.triggerParameterHints', title: '' };
    }
    return item;
  };

  monaco.languages.registerCompletionItemProvider('rattle', {
    triggerCharacters: ['\\', '.', ':', '['],
    async provideCompletionItems(model, position) {
      const symbols = symbolCompletions(monaco, model, position);
      if (symbols) return symbols;
      const doc = fresh(model);
      const text = model.getValue();
      const offset = model.getOffsetAt(position);
      const line = model.getLineContent(position.lineNumber);
      const before = line.slice(0, position.column - 1);
      const nextIsParen = line[position.column - 1] === '(';
      const word = model.getWordUntilPosition(position);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      const analysis = analyze(text);
      const fn = analysis.functions.filter((f) => f.start <= offset && offset <= f.end).sort((a, b) => b.start - a.start)[0] || null;
      const clause = fn?.clauses.find((c) => c.start < offset && offset < c.end) || null;
      const suggestions = [];
      const plain = (label, kind, detail, sort, more = {}) => suggestions.push({ label, kind, detail, insertText: label, sortText: `${sort}${label}`, range, ...more });

      // 1. specs.name: the definitions in the crate's specs/ folder.
      const spec = /(?:^|[^\w.])specs\.([^\s"(),.;@{}]*)$/.exec(before);
      if (spec) {
        const specRange = { ...range, startColumn: position.column - spec[1].length, endColumn: position.column };
        for (const s of await specsOf(doc)) {
          suggestions.push({ label: { label: s.name, description: s.path }, kind: Kind.Function, detail: s.type, insertText: s.name, sortText: `${s.pub ? 'a' : 'b'}${s.name}`, range: specRange });
        }
        return { suggestions };
      }

      // 2. types.Name: the types and constants of this file.
      if (/(?:^|[^\w.])types\.[\w-]*$/.test(before)) {
        for (const t of analysis.types) plain(t.name, Kind.Struct, t.kind, 'a');
        for (const s of analysis.symbols) if (s.kind === 'const' || s.kind === 'static') plain(s.name, Kind.Constant, s.kind, 'b');
        return { suggestions };
      }

      // 3. Inside a clause: what a clause can name.
      if (clause) {
        const access = /([A-Za-z_]\w*)\.(\w*)$/.exec(before);
        const param = access && fn.params.find((p) => p.name === access[1]);
        if (param) {
          if (param.ref !== '&mut') plain('now', Kind.Property, 'the value it points to', 'a');
          if (param.ref !== '&') { plain('old', Kind.Property, 'the value before the call', 'b'); plain('new', Kind.Property, 'the value when the borrow ends', 'c'); }
          return { suggestions };
        }
        if (access) return { suggestions };
        if (clause.kind !== 'requires') plain('result', Kind.Variable, 'the returned value', 'a');
        for (const p of fn.params) plain(p.name, Kind.Variable, p.self ? 'parameter' : `parameter: ${p.type}`, 'b');
        plain('specs', Kind.Module, 'the crate\'s AnTT library', 'c');
        plain('types', Kind.Module, 'the crate\'s types and constants', 'c');
        plain('length', Kind.Function, 'length of a list', 'd');
        plain('elim', Kind.Keyword, 'like match', 'd');
        return { suggestions };
      }

      // 4. Inside an attribute.
      const attribute = /#(!?)\[[^\]]*$/.exec(before);
      if (attribute) {
        for (const [label, detail] of attribute[1] ? CRATE_MARKS : MARKS) plain(label, Kind.Property, detail, 'a');
        return { suggestions };
      }

      // 5. Type::name: associated functions and variants.
      const path = /([A-Z]\w*)::\w*$/.exec(before);
      if (path) {
        const seen = new Set();
        for (const entry of entries()) {
          for (const f of entry.analysis.functions) {
            if (f.container?.name !== path[1] || seen.has(f.name)) continue;
            seen.add(f.name);
            suggestions.push(functionItem(f, entry, range, { nextIsParen, sort: f.params.some((p) => p.self) ? 'b' : 'a', owner: path[1] }));
          }
        }
        for (const { t } of findTypes(path[1])) for (const v of t.variants || []) plain(v.name, Kind.EnumMember, `variant of ${t.name}`, 'a');
        return { suggestions };
      }

      // 6. value.name: known fields and methods.
      const member = /([A-Za-z_]\w*|[)\]?])\.(\w*)$/.exec(before);
      if (member && !/^\d/.test(member[1])) {
        const own = member[1] === 'self' ? fn?.container?.name : '';
        const seen = new Set();
        for (const entry of entries()) {
          for (const t of entry.analysis.types) {
            for (const field of t.fields || []) {
              if (seen.has(`f:${field.name}`)) continue;
              seen.add(`f:${field.name}`);
              plain(field.name, Kind.Field, `field of ${t.name}`, own && t.name === own ? 'a' : 'c', { label: { label: field.name, description: t.name } });
            }
          }
          for (const f of entry.analysis.functions) {
            if (!f.container || !f.params.some((p) => p.self) || seen.has(`m:${f.name}`)) continue;
            seen.add(`m:${f.name}`);
            suggestions.push(functionItem(f, entry, range, { nextIsParen, sort: own && f.container.name === own ? 'b' : 'd', owner: f.container.name }));
          }
        }
        plain('await', Kind.Keyword, '', 'z');
        return { suggestions };
      }

      // 7. Anywhere else in the code.
      const names = namesAt(text, offset);
      for (const name of names.locals) plain(name, Kind.Variable, 'local variable', 'a');
      for (const name of names.params) if (name !== 'self') plain(name, Kind.Variable, 'parameter', 'a');
      for (const name of names.generics) plain(name, Kind.TypeParameter, 'type parameter', 'a');
      const seen = new Set();
      for (const entry of entries()) {
        const here = entry.path === doc?.path;
        for (const f of entry.analysis.functions) {
          if (f.container || seen.has(`f:${f.name}`) || (!here && !f.vis)) continue;
          seen.add(`f:${f.name}`);
          suggestions.push(functionItem(f, entry, range, { nextIsParen, sort: here ? 'b' : 'c' }));
        }
        for (const t of entry.analysis.types) {
          if (seen.has(`t:${t.name}`)) continue;
          seen.add(`t:${t.name}`);
          plain(t.name, t.kind === 'enum' ? Kind.Enum : t.kind === 'trait' ? Kind.Interface : Kind.Struct, here ? t.kind : `${t.kind} · ${entry.path}`, here ? 'b' : 'c');
        }
        if (here) for (const s of entry.analysis.symbols) if (s.kind === 'const' || s.kind === 'static') plain(s.name, Kind.Constant, s.kind, 'b');
      }
      for (const [name, kind] of STD) if (!seen.has(`t:${name}`)) plain(name, Kind[kind], 'std', 'f');
      suggestions.push(...baseCompletions(monaco, model, position));
      return { suggestions };
    },
  });

  // ---------- Parameter help ----------

  /** Searches backwards for the call around the cursor: { name, owner, method, argument }. */
  const callAt = (model, position) => {
    const offset = model.getOffsetAt(position);
    const from = Math.max(0, offset - 3000);
    const text = model.getValue().slice(from, offset);
    let depth = 0, argument = 0;
    for (let k = text.length - 1; k >= 0; k--) {
      const c = text[k];
      if (c === ')' || c === ']' || c === '}') depth++;
      else if (c === '[' || c === '{') { if (depth === 0) return null; depth--; }
      else if (c === ',' && depth === 0) argument++;
      else if (c === ';' && depth === 0) return null;
      else if (c === '(') {
        if (depth > 0) { depth--; continue; }
        const head = /(?:([A-Z]\w*)::|(\.))?\s*([A-Za-z_]\w*)\s*$/.exec(text.slice(0, k));
        if (!head) return null;
        return { name: head[3], owner: head[1] || '', method: !!head[2], argument };
      }
    }
    return null;
  };

  monaco.languages.registerSignatureHelpProvider('rattle', {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [')'],
    provideSignatureHelp(model, position) {
      const call = callAt(model, position);
      if (!call) return null;
      fresh(model);
      let found = findFunctions(call.name, { owner: call.owner, method: call.method });
      if (!found.length && !call.owner) found = findFunctions(call.name);
      if (!found.length) return null;
      const signatures = found.slice(0, 4).map(({ f, entry }) => {
        const shown = f.params.filter((p) => !(call.method && p.self));
        const label = f.signature;
        let at = label.indexOf('(');
        const parameters = shown.map((p) => {
          const text = p.self ? p.type : `${p.name}: ${p.type}`;
          const start = label.indexOf(p.self ? 'self' : `${p.name}:`, at);
          if (start < 0) return { label: text };
          const begin = p.self ? label.lastIndexOf('&', start) >= at && label.slice(label.lastIndexOf('&', start), start).trim().length <= 8 ? label.lastIndexOf('&', start) : start : start;
          let end = begin, depth = 0;
          for (; end < label.length; end++) {
            const c = label[end];
            if (c === '(' || c === '[' || c === '<') depth++;
            else if ((c === ')' || c === ']' || c === '>') && label[end - 1] !== '-') { if (depth === 0) break; depth--; }
            else if (c === ',' && depth === 0) break;
          }
          at = end;
          return { label: [begin, end] };
        });
        return { label, documentation: { value: contractMarkdown(f, entry.analysis.crate) }, parameters };
      });
      return {
        value: { signatures, activeSignature: 0, activeParameter: Math.min(call.argument, Math.max(0, signatures[0].parameters.length - 1)) },
        dispose() {},
      };
    },
  });

  // ---------- Contract on hover, and go to definition ----------

  const wordAt = (model, position) => {
    const word = model.getWordAtPosition(position);
    if (!word) return null;
    const line = model.getLineContent(position.lineNumber);
    const before = line.slice(0, word.startColumn - 1);
    const owner = /([A-Z]\w*)::$/.exec(before);
    return { word, name: word.word, owner: owner ? owner[1] : '', method: before.endsWith('.'), call: /^\s*\(/.test(line.slice(word.endColumn - 1)) };
  };

  monaco.languages.registerHoverProvider('rattle', {
    provideHover(model, position) {
      const at = wordAt(model, position);
      if (!at || !/^[a-z_]/.test(at.name)) return null;
      const doc = fresh(model);
      // Inside a clause the names are AnTT names, not function calls.
      const offset = model.getOffsetAt(position);
      const here = index.get(doc ? keyOf(doc.store, doc.path) : '');
      if (here?.analysis.functions.some((f) => f.clauses.some((c) => c.start < offset && offset < c.end))) return null;
      let found = findFunctions(at.name, { owner: at.owner, method: at.method });
      if (!found.length && (at.call || at.owner)) found = findFunctions(at.name);
      if (!found.length) return null;
      const { f, entry } = found[0];
      const where = entry.path === doc?.path ? '' : `\n\n*${entry.path}*`;
      return {
        range: new monaco.Range(position.lineNumber, at.word.startColumn, position.lineNumber, at.word.endColumn),
        contents: [{ value: contractMarkdown(f, entry.analysis.crate) + where }],
      };
    },
  });

  monaco.languages.registerDefinitionProvider('rattle', {
    provideDefinition(model, position) {
      const at = wordAt(model, position);
      if (!at) return null;
      const doc = fresh(model);
      const locate = (entry, line, col, length) => ({
        uri: entry.path === doc?.path ? model.uri : monaco.Uri.parse(entry.store.uri(entry.path)),
        range: new monaco.Range(line, col, line, col + length),
      });
      const out = [];
      if (/^[A-Z]/.test(at.name)) {
        for (const { t, entry } of findTypes(at.name)) out.push(locate(entry, t.line, t.col || 1, t.name.length));
        if (!out.length && at.owner) {
          for (const { t, entry } of findTypes(at.owner)) for (const v of t.variants || []) if (v.name === at.name) out.push(locate(entry, v.line, v.col, v.name.length));
        }
      } else {
        let found = findFunctions(at.name, { owner: at.owner, method: at.method });
        if (!found.length) found = findFunctions(at.name);
        for (const { f, entry } of found) out.push(locate(entry, f.line, f.col || 1, f.name.length));
      }
      return out.length ? out : null;
    },
  });
}

export function initComplete() {
  register(app.monaco);
  app.on('store', () => { building++; index.clear(); specsCache.clear(); });
  app.on('index', buildIndex);
  app.on('docOpen', (doc) => { if (doc.lang === 'rattle') remember(doc.store, doc.path, doc.model.getValue()); });
  app.on('docChange', refreshDoc);
  app.on('saved', (doc) => { if (doc.lang === 'antt') specsCache.clear(); });
}
