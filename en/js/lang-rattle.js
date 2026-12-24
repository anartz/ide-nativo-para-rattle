// Rattle for Monaco: highlighting, bracket pairs, hover help, snippets and symbols.
import { analyze } from './analyze.js';
import { LEGEND, semanticData } from './semantic.js';
import { reindent } from './format.js';

/** The AnTT symbols most common in Rattle contracts, with their backslash shortcuts. */
export const SYMBOLS = [
  { ch: '≡', keys: ['equiv', '=='], name: 'equal to' },
  { ch: '×', keys: ['x', 'and', 'times'], name: 'and (conjunction, product)' },
  { ch: '⊎', keys: ['or', 'uplus'], name: 'or (disjunction)' },
  { ch: '→', keys: ['to', '->'], name: 'implies / function' },
  { ch: '↦', keys: ['mapsto', '|->'], name: 'branch: gives' },
  { ch: 'λ', keys: ['lam', 'fun'], name: 'anonymous function' },
  { ch: '≤', keys: ['le', '<='], name: 'less than or equal' },
  { ch: '≢', keys: ['ne', '!='], name: 'not equal to' },
  { ch: 'ℕ', keys: ['N', 'nat'], name: 'natural numbers' },
  { ch: 'ℤ', keys: ['Z', 'int'], name: 'signed integers' },
  { ch: '⊤', keys: ['top', 'true'], name: 'true' },
  { ch: '⊥', keys: ['bot', 'false'], name: 'false' },
  { ch: '↔', keys: ['iff', '<->'], name: 'if and only if' },
  { ch: '¬', keys: ['not', 'neg'], name: 'negation' },
  { ch: '∷', keys: ['cons', '::'], name: 'prepends to a list' },
  { ch: '𝓁', keys: ['ell', 'l'], name: 'universe level' },
  { ch: '⦃', keys: ['{{'], name: 'opens an instance argument' },
  { ch: '⦄', keys: ['}}'], name: 'closes an instance argument' },
  { ch: '◌', keys: ['o', 'hole'], name: 'operand slot in an operator name' },
];

const KEYWORDS = [
  'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'do', 'dyn', 'else', 'enum', 'extern', 'final',
  'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self',
  'static', 'struct', 'super', 'trait', 'type', 'use', 'where', 'while', 'pin', 'asm',
  // reserved
  'abstract', 'become', 'box', 'gen', 'macro', 'override', 'priv', 'try', 'typeof', 'unsized', 'virtual', 'yield',
];
const TYPE_KEYWORDS = ['Self', 'u8', 'u16', 'u32', 'u64', 'u128', 'usize', 'i8', 'i16', 'i32', 'i64', 'i128', 'isize', 'f32', 'f64', 'bool', 'char', 'str'];
const MARKS = ['total', 'never_panics', 'unconfined', 'partial', 'dialect', 'targets'];

const WORD = '[^\\s"(),.;@{}«»⦃⦄\\[\\]]';

export const rattleMonarch = {
  defaultToken: '',
  tokenPostfix: '.rattle',
  keywords: KEYWORDS,
  typeKeywords: TYPE_KEYWORDS,
  marks: MARKS,
  anttKeywords: ['λ', 'elim', 'let', 'in', 'record', 'data', 'where', 'Type', 'do', 'as', 'from', 'use', 'open'],
  anttOperators: ['≡', '≢', '×', '⊎', '→', '↦', '↔', '≤', '≥', '¬', '∷', '⊤', '⊥', '∈', '⊆', '++', '+', '-', '*', '/', '%', '<', '>', '=', ':', '|', '^', '<ℤ', '≤ℤ', '+ℤ', '-ℤ', '*ℤ'],
  anttSpecial: ['result', 'specs', 'types', 'self', 'io', 'this-call', 'this-clauses', 'panic'],
  symbols: /[=><!~?:&|+\-*/^%@]+/,
  escapes: /\\(?:[nrt\\"'0]|x[0-9A-Fa-f]{2}|u\{[0-9A-Fa-f]{1,6}\})/,
  brackets: [
    { open: '{', close: '}', token: 'delimiter.curly' },
    { open: '[', close: ']', token: 'delimiter.square' },
    { open: '(', close: ')', token: 'delimiter.parenthesis' },
  ],
  tokenizer: {
    root: [
      // Clauses: what sits between their braces is AnTT and never runs.
      [/^(\s*)(always|canceled|spec)(?=\*?\s*(?:[A-Za-z_]\w*\s*)?\{)/, ['white', { token: 'keyword.contract', next: '@clauseHead' }]],
      [/(?:requires|ensures|total_if|panics_only_if)\b/, { token: 'keyword.contract', next: '@clauseHead' }],
      [/ghost\b(?=\s*\{)/, { token: 'keyword.contract', next: '@clauseHead' }],
      [/ghost\b/, { token: 'keyword.contract', next: '@ghostHead' }],
      [/prove(?=!\s*\{)/, { token: 'keyword.contract', next: '@proveHead' }],

      { include: '@whitespace' },
      [/#!?\[/, { token: 'attribute', next: '@attribute' }],

      [/b?'(?:[^'\\]|@escapes)'/, 'string.char'],
      [/'[a-zA-Z_]\w*/, 'lifetime'],
      [/[bc]?r(#*)"/, { token: 'string', next: '@rawstring.$1' }],
      [/[bc]?"/, { token: 'string', next: '@string' }],

      [/0x[\da-fA-F_]+(?:[iu](?:8|16|32|64|128|size))?/, 'number'],
      [/0b[01_]+(?:[iu](?:8|16|32|64|128|size))?/, 'number'],
      [/0o[0-7_]+(?:[iu](?:8|16|32|64|128|size))?/, 'number'],
      [/\d[\d_]*\.\d[\d_]*(?:[eE][+-]?\d+)?(?:f32|f64)?/, 'number'],
      [/\d[\d_]*(?:[iu](?:8|16|32|64|128|size)|f32|f64)?/, 'number'],

      [/(fn)(\s+)([a-zA-Z_]\w*)/, ['keyword', 'white', 'function']],
      [/macro_rules!/, 'macro'],
      [/[a-zA-Z_]\w*!(?=\s*[(\[{])/, 'macro'],
      [/[A-Z][A-Z0-9_]+\b/, 'constant'],
      [/[A-Z]\w*/, 'type'],
      [/[a-z_]\w*(?=\s*\()/, {
        cases: {
          'unsafe': 'keyword.unsafe', '@keywords': 'keyword', '@typeKeywords': 'type', '@default': 'function.call',
        },
      }],
      [/[a-z_]\w*/, {
        cases: {
          'unsafe': 'keyword.unsafe', 'true|false': 'constant', '@keywords': 'keyword', '@typeKeywords': 'type', '@default': 'identifier',
        },
      }],

      [/[{}()\[\]]/, '@brackets'],
      [/->|=>|::|\.\.=?/, 'operator'],
      [/[;,.]/, 'delimiter'],
      [/@symbols/, 'operator'],
    ],

    whitespace: [
      [/[ \t\r\n]+/, 'white'],
      [/\/\*/, 'comment', '@comment'],
      [/\/\/[/!].*$/, 'comment.doc'],
      [/\/\/.*$/, 'comment'],
    ],
    comment: [
      [/[^/*]+/, 'comment'],
      [/\/\*/, 'comment', '@push'],
      [/\*\//, 'comment', '@pop'],
      [/[/*]/, 'comment'],
    ],
    string: [
      [/[^\\"]+/, 'string'],
      [/@escapes/, 'string.escape'],
      [/\\./, 'string.escape'],
      [/"/, { token: 'string', next: '@pop' }],
    ],
    rawstring: [
      [/"(#*)/, { cases: { '$1==$S2': { token: 'string', next: '@pop' }, '@default': 'string' } }],
      [/[^"]+/, 'string'],
    ],
    attribute: [
      [/"(?:[^"\\]|\\.)*"/, 'string'],
      [/\[/, { token: 'attribute', next: '@push' }],
      [/\]/, { token: 'attribute', next: '@pop' }],
      [/[a-zA-Z_]\w*/, { cases: { '@marks': 'attribute.mark', '@default': 'attribute' } }],
      [/[^\[\]"a-zA-Z_]+/, 'attribute'],
    ],

    clauseHead: [
      [/[ \t]+/, 'white'],
      [/\*/, 'keyword.contract'],
      [/[a-zA-Z_]\w*(?=\s*\{)/, 'antt.name'],
      [/\{/, { token: 'antt.brace', switchTo: '@antt' }],
      [/(?=.)/, { token: '', next: '@pop' }],
    ],
    ghostHead: [
      [/[ \t]+/, 'white'],
      [/[a-zA-Z_]\w*/, 'antt.name'],
      [/[:=]/, 'delimiter'],
      [/\{/, { token: 'antt.brace', switchTo: '@antt' }],
      [/(?=.)/, { token: '', next: '@pop' }],
    ],
    proveHead: [
      [/!/, 'keyword.contract'],
      [/[ \t]+/, 'white'],
      [/\{/, { token: 'antt.brace', switchTo: '@antt' }],
      [/(?=.)/, { token: '', next: '@pop' }],
    ],
    antt: [
      [/\{/, { token: 'antt.delim', next: '@anttInner' }],
      [/\}/, { token: 'antt.brace', next: '@pop' }],
      { include: '@anttCommon' },
    ],
    anttInner: [
      [/\{/, { token: 'antt.delim', next: '@push' }],
      [/\}/, { token: 'antt.delim', next: '@pop' }],
      { include: '@anttCommon' },
    ],
    anttCommon: [
      [/\s+/, 'white'],
      [/"(?:[^"\\]|\\.)*"/, 'antt.string'],
      [/(\.)(now|old|new|log)(?![^\s"(),.;@{}«»⦃⦄\[\]])/, ['antt.delim', 'antt.field']],
      [/\d[\d_]*(?![^\s"(),.;@{}«»⦃⦄\[\]])/, 'antt.number'],
      [/[A-Zℕℤℚℝ][^\s"(),.;@{}«»⦃⦄\[\]]*/, 'antt.type'],
      [new RegExp(`${WORD}+`), {
        cases: {
          '@anttKeywords': 'antt.keyword', '@anttOperators': 'antt.operator', '@anttSpecial': 'antt.special', '@default': 'antt',
        },
      }],
      [/[()\[\],.;@«»⦃⦄]/, 'antt.delim'],
    ],
  },
};

export const rattleConfig = {
  comments: { lineComment: '//', blockComment: ['/*', '*/'] },
  brackets: [['{', '}'], ['[', ']'], ['(', ')'], ['⦃', '⦄'], ['⟦', '⟧']],
  autoClosingPairs: [
    { open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' },
    { open: '"', close: '"', notIn: ['string', 'comment'] },
    { open: '⦃', close: '⦄' }, { open: '⟦', close: '⟧' },
    { open: '/*', close: ' */', notIn: ['string'] },
  ],
  surroundingPairs: [
    { open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }, { open: '"', close: '"' }, { open: '<', close: '>' },
  ],
  onEnterRules: [
    { beforeText: /^\s*\/\/\/.*$/, action: { indentAction: 0, appendText: '/// ' } },
    { beforeText: /^\s*\/\/!.*$/, action: { indentAction: 0, appendText: '//! ' } },
    // After a signature with no body, the clauses go one level in.
    { beforeText: /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:(?:const|async|unsafe|asm|extern(?:\s+"[^"]*")?)\s+)*fn\s+\w+[^{;]*[^{;\s]\s*$/, action: { indentAction: 1 } },
  ],
  indentationRules: {
    increaseIndentPattern: /^.*\{[^}"']*$|^.*\([^)"']*$|^.*\[[^\]"']*$/,
    // A closer, or the lone brace that opens the body after the clauses, goes back one level.
    decreaseIndentPattern: /^\s*[})\]].*$|^\s*\{\s*$/,
  },
  folding: { markers: { start: /^\s*\/\/\s*#?region\b/, end: /^\s*\/\/\s*#?endregion\b/ } },
};

/** Hover explanations, taken from Rattle's guide. */
export const DOCS = {
  requires: ['requires { P }', 'Every verified caller has to prove `P`. Nothing checks it at run time.'],
  ensures: ['ensures { Q }', '`Q` holds if the function returns. Inside the clause, `result` is the return value. It can be named: `ensures sum { .. }`.'],
  ghost: ['ghost', 'Exists only in proofs. In a struct it declares an invariant; after a signature, a parameter only clauses can see; and `ghost { from .. use .. };` imports AnTT definitions.'],
  prove: ['prove! { P }', 'States a fact once so that several goals can use it as `known.prove`. It never runs and is not part of the contract.'],
  total_if: ['total_if { P }', 'The function terminates if `P` holds.'],
  panics_only_if: ['panics_only_if { P }', 'If the function panics, `P` holds. With `⊥`, it never does.'],
  always: ['always io { P }', '`P` holds after each system call the function makes.'],
  canceled: ['canceled { P }', 'On an `async fn`: `P` holds if the future is dropped before it is ready.'],
  spec: ['spec { .. }', 'A limit on what the function may do.'],
  result: ['result', 'The return value, inside an `ensures`.'],
  specs: ['specs', 'This crate\'s AnTT library, in its `specs/` folder. Clauses cannot call Rattle functions: the vocabulary of contracts is defined there.'],
  types: ['types', 'The AnTT definitions the compiler generates for your types and constants, such as `types.LIMIT`.'],
  now: ['x.now', 'The value a `&` reference points to.'],
  old: ['x.old', 'On a `&mut`: the value before the call.'],
  new: ['x.new', 'On a `&mut`: the value when the borrow ends.'],
  total: ['#[total]', 'The function never panics, and it terminates if no thread is starved. A system call may block, so total code does no I/O.'],
  never_panics: ['#[never_panics]', 'The function never panics.'],
  unconfined: ['#[unconfined]', 'The function may exit and do any I/O, such as `println!`. A `main` that prints has to be unconfined, so it cannot be total or carry an `ensures`.'],
  partial: ['#[partial]', 'Opts a function out of its crate\'s `#![total]`.'],
  dialect: ['#![dialect(Rust)]', 'Rust dialect: overflows and out-of-bounds indices panic, floats may be NaN, and every declared type can be dropped. Rattle proves the code safe without contracts or handwritten proofs.'],
  targets: ['#![targets("x86_64-linux")]', 'The targets the crate supports. Without this line, every goal also has to hold for a 32-bit `usize`.'],
  unsafe: ['unsafe', 'Marks the places where the borrow checker is not enough. There, safety is proved in the logic, with a handwritten proof in separation logic.'],
  Drop: ['Drop', 'In Rattle a type is linear by default: each value is consumed exactly once. With `#[derive(Drop)]` it behaves as in Rust and may go out of scope.'],
  Model: ['impl Model', 'Says which mathematical value stands for the type in contracts. `ghost Value` is the type of that value, and the other line computes it from the fields.'],
  '≡': ['≡', 'Equality.'],
  '×': ['×', '"And": both parts hold.'],
  '⊎': ['⊎', '"Or": one of the two parts holds.'],
  '→': ['→', '"Implies", and also the type of a function.'],
  '↦': ['↦', 'Separates the pattern from the result in an `elim` branch.'],
  'λ': ['λ', 'Anonymous function. `λ n. n` is like `|n| n`.'],
  'ℕ': ['ℕ', 'Natural numbers. In a clause, a `u8` is a natural and a `Vec` is a list.'],
  'ℤ': ['ℤ', 'Signed integers, with operators of their own, as in `x <ℤ pos 100`.'],
  '⊤': ['⊤', 'True.'],
  '⊥': ['⊥', 'False.'],
  '≤': ['≤', 'Less than or equal.'],
  '≢': ['≢', 'Not equal to.'],
  '↔': ['↔', 'If and only if.'],
  '¬': ['¬', 'Negation.'],
  '∷': ['∷', 'Prepends an element to a list.'],
  elim: ['elim', 'Like `match`: one branch per case, `elim x [ A ↦ .. | B ↦ .. ]`.'],
};

const SNIPPETS = [
  ['fn with contract', 'Total function with a guarantee', '#[total]\npub fn ${1:name}(${2:x}: ${3:u8}) -> ${4:u8}\n    ensures { result ≡ ${5:x} }\n{\n    ${0:x}\n}'],
  ['requires', 'A condition the caller must prove', 'requires { ${1:x < 10} }'],
  ['ensures', 'A guarantee about the return value', 'ensures { result ≡ ${1:x} }'],
  ['named ensures', 'A named guarantee, to cite it in proofs', 'ensures ${1:name} { ${2:result ≡ x} }'],
  ['panics_only_if', 'When it may panic', 'panics_only_if { ${1:⊥} }'],
  ['total_if', 'When it terminates', 'total_if { ${1:⊤} }'],
  ['ghost import', 'Imports AnTT definitions for the clauses', 'ghost { from ${1:native.List} use ${2:length} };'],
  ['prove!', 'States a fact for several goals', 'prove! { ${1:left + right < 256} };'],
  ['struct with invariant', 'A type with a ghost invariant', '#[derive(Drop)]\npub struct ${1:Even} {\n    ${2:n}: ${3:u8},\n    ghost ${4:even}: { ${2:n} % 2 ≡ 0 },\n}'],
  ['impl Model', 'The mathematical value that stands for the type', 'impl Model for ${1:Even} {\n    ghost Value = { ${2:ℕ} };\n    ghost ${1:Even} = { λ ${3:n}. ${3:n} };\n}'],
  ['main unconfined', 'A main that can print', '#[unconfined]\n#[partial]\nfn main() {\n    ${0}\n}'],
  ['#[total]', 'Never panics and terminates', '#[total]'],
  ['#[never_panics]', 'Never panics', '#[never_panics]'],
  ['#[unconfined]', 'May do I/O', '#[unconfined]'],
  ['#[derive(Drop)]', 'The type may go out of scope', '#[derive(Drop)]'],
  ['#![dialect(Rust)]', 'Start without proofs, under Rust\'s rules', '#![dialect(Rust)]'],
  ['#![targets]', 'x86-64 Linux only: 64-bit usize', '#![targets("x86_64-linux")]'],
];

/** Symbol completions: `\equiv` → ≡. Used for both Rattle and AnTT. */
export function symbolCompletions(monaco, model, position) {
  const before = model.getValueInRange({ startLineNumber: position.lineNumber, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column });
  const m = /\\[^\s\\]*$/.exec(before);
  if (!m) return null;
  const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: position.column - m[0].length, endColumn: position.column };
  const suggestions = [];
  SYMBOLS.forEach((sym, order) => {
    for (const key of sym.keys) {
      suggestions.push({
        label: { label: `\\${key}`, description: `${sym.ch}  ${sym.name}` },
        kind: monaco.languages.CompletionItemKind.Operator,
        insertText: sym.ch,
        filterText: `\\${key}`,
        sortText: String(order).padStart(2, '0') + key,
        range,
      });
    }
  });
  return { suggestions };
}

export function hoverAt(monaco, model, position, docs = DOCS) {
  const lineText = model.getLineContent(position.lineNumber);
  const col = position.column - 1;
  const re = /[A-Za-z_][A-Za-z0-9_]*|[^\sA-Za-z0-9_]/gu;
  let m;
  while ((m = re.exec(lineText))) {
    if (m.index <= col && col < m.index + m[0].length) {
      const doc = docs[m[0]];
      if (!doc) return null;
      // `.now`, `.old` and `.new` only after a dot; `total` and friends only inside an attribute.
      if (['now', 'old', 'new'].includes(m[0]) && lineText[m.index - 1] !== '.') return null;
      if (['total', 'never_panics', 'unconfined', 'partial', 'dialect', 'targets'].includes(m[0]) && !/#!?\[[^\]]*$/.test(lineText.slice(0, m.index))) return null;
      return {
        range: new monaco.Range(position.lineNumber, m.index + 1, position.lineNumber, m.index + 1 + m[0].length),
        contents: [{ value: `**${doc[0].replace(/[`*_]/g, '\\$&')}**` }, { value: doc[1] }],
      };
    }
  }
  return null;
}

const SYMBOL_KINDS = { fn: 'Function', struct: 'Struct', enum: 'Enum', trait: 'Interface', impl: 'Class', mod: 'Module', const: 'Constant', static: 'Variable', type: 'TypeParameter', macro: 'Function' };

/** Snippets and keywords: what is offered while writing code when no more specific context applies. */
export function baseCompletions(monaco, model, position) {
  const word = model.getWordUntilPosition(position);
  const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
  const lineBefore = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
  const hashAt = /#!?\[?$/.exec(lineBefore);
  const suggestions = SNIPPETS.map(([label, detail, body], order) => {
    const isAttr = label.startsWith('#');
    return {
      label: { label, description: detail },
      kind: monaco.languages.CompletionItemKind.Snippet,
      insertText: body,
      insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
      filterText: label,
      sortText: `d${String(order).padStart(2, '0')}`,
      range: isAttr && hashAt ? { ...range, startColumn: word.startColumn - hashAt[0].length } : range,
    };
  });
  for (const kw of [...KEYWORDS.slice(0, 38), 'unsafe', 'requires', 'ensures', 'ghost']) {
    suggestions.push({ label: kw, kind: monaco.languages.CompletionItemKind.Keyword, insertText: kw, sortText: `e${kw}`, range });
  }
  return suggestions;
}

export function registerRattle(monaco) {
  monaco.languages.register({ id: 'rattle', extensions: ['.rt'], aliases: ['Rattle', 'rattle'] });
  monaco.languages.setLanguageConfiguration('rattle', rattleConfig);
  monaco.languages.setMonarchTokensProvider('rattle', rattleMonarch);

  monaco.languages.registerHoverProvider('rattle', {
    provideHover: (model, position) => hoverAt(monaco, model, position),
  });

  // Semantic colors: parameters, variables, fields, methods, calls and kinds of types.
  monaco.languages.registerDocumentSemanticTokensProvider('rattle', {
    getLegend: () => LEGEND,
    provideDocumentSemanticTokens: (model) => ({ data: semanticData(model.getValue()) }),
    releaseDocumentSemanticTokens() {},
  });

  // "Format Document" redoes the indentation; it neither splits nor joins lines.
  monaco.languages.registerDocumentFormattingEditProvider('rattle', {
    displayName: 'Rattle IDE',
    provideDocumentFormattingEdits(model, options) {
      const before = model.getValue();
      const after = reindent(before, options.tabSize || 4);
      if (after === before) return [];
      const a = before.split('\n'), b = after.split('\n');
      const edits = [];
      for (let k = 0; k < a.length; k++) {
        if (a[k] === b[k]) continue;
        const oldLead = /^[ \t]*/.exec(a[k])[0].length, newLead = /^[ \t]*/.exec(b[k])[0];
        edits.push({ range: new monaco.Range(k + 1, 1, k + 1, oldLead + 1), text: newLead });
      }
      return edits;
    },
  });

  monaco.languages.registerDocumentSymbolProvider('rattle', {
    displayName: 'Rattle',
    provideDocumentSymbols(model) {
      const result = analyze(model.getValue());
      const lineCount = model.getLineCount();
      const roots = [];
      const stack = [];
      for (const s of result.symbols) {
        const endLine = Math.min(Math.max(s.endLine, s.line), lineCount);
        const node = {
          name: s.name,
          detail: s.kind === 'fn' ? '' : s.kind,
          kind: monaco.languages.SymbolKind[SYMBOL_KINDS[s.kind] || 'Variable'],
          tags: [],
          range: new monaco.Range(s.line, 1, endLine, model.getLineMaxColumn(endLine)),
          selectionRange: new monaco.Range(s.line, 1, s.line, model.getLineMaxColumn(Math.min(s.line, lineCount))),
          children: [],
        };
        stack.length = Math.min(stack.length, s.depth);
        if (stack.length) stack[stack.length - 1].children.push(node); else roots.push(node);
        stack[s.depth] = node;
      }
      return roots;
    },
  });
}
