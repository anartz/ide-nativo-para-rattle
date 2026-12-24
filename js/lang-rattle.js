// Rattle para Monaco: resaltado, pares, ayudas al pasar el cursor, fragmentos y símbolos.
import { analyze } from './analyze.js';
import { LEGEND, semanticData } from './semantic.js';
import { reindent } from './format.js';

/** Símbolos de AnTT que más aparecen en los contratos de Rattle, con sus atajos tras una barra invertida. */
export const SYMBOLS = [
  { ch: '≡', keys: ['equiv', '=='], name: 'igual a' },
  { ch: '×', keys: ['x', 'and', 'times'], name: 'y (conjunción, producto)' },
  { ch: '⊎', keys: ['or', 'uplus'], name: 'o (disyunción)' },
  { ch: '→', keys: ['to', '->'], name: 'implica / función' },
  { ch: '↦', keys: ['mapsto', '|->'], name: 'rama: da' },
  { ch: 'λ', keys: ['lam', 'fun'], name: 'función anónima' },
  { ch: '≤', keys: ['le', '<='], name: 'menor o igual' },
  { ch: '≢', keys: ['ne', '!='], name: 'distinto de' },
  { ch: 'ℕ', keys: ['N', 'nat'], name: 'números naturales' },
  { ch: 'ℤ', keys: ['Z', 'int'], name: 'enteros con signo' },
  { ch: '⊤', keys: ['top', 'true'], name: 'verdadero' },
  { ch: '⊥', keys: ['bot', 'false'], name: 'falso' },
  { ch: '↔', keys: ['iff', '<->'], name: 'si y solo si' },
  { ch: '¬', keys: ['not', 'neg'], name: 'negación' },
  { ch: '∷', keys: ['cons', '::'], name: 'añade al frente de una lista' },
  { ch: '𝓁', keys: ['ell', 'l'], name: 'nivel de universo' },
  { ch: '⦃', keys: ['{{'], name: 'abre argumento de instancia' },
  { ch: '⦄', keys: ['}}'], name: 'cierra argumento de instancia' },
  { ch: '◌', keys: ['o', 'hole'], name: 'hueco de operando en el nombre de un operador' },
];

const KEYWORDS = [
  'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'do', 'dyn', 'else', 'enum', 'extern', 'final',
  'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self',
  'static', 'struct', 'super', 'trait', 'type', 'use', 'where', 'while', 'pin', 'asm',
  // reservadas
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
      // Cláusulas: lo que hay entre sus llaves es AnTT y nunca se ejecuta.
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
    // Tras una firma sin cuerpo, las cláusulas van un nivel dentro.
    { beforeText: /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:(?:const|async|unsafe|asm|extern(?:\s+"[^"]*")?)\s+)*fn\s+\w+[^{;]*[^{;\s]\s*$/, action: { indentAction: 1 } },
  ],
  indentationRules: {
    increaseIndentPattern: /^.*\{[^}"']*$|^.*\([^)"']*$|^.*\[[^\]"']*$/,
    // Un cierre, o la llave suelta que abre el cuerpo después de las cláusulas, vuelven un nivel atrás.
    decreaseIndentPattern: /^\s*[})\]].*$|^\s*\{\s*$/,
  },
  folding: { markers: { start: /^\s*\/\/\s*#?region\b/, end: /^\s*\/\/\s*#?endregion\b/ } },
};

/** Explicaciones al pasar el cursor, tomadas de la guía de Rattle. */
export const DOCS = {
  requires: ['requires { P }', 'Cada llamada verificada tiene que demostrar `P`. Nada lo comprueba al ejecutar.'],
  ensures: ['ensures { Q }', '`Q` se cumple si la función devuelve. Dentro de la cláusula, `result` es el valor devuelto. Puede llevar nombre: `ensures suma { .. }`.'],
  ghost: ['ghost', 'Solo existe en las pruebas. En un struct declara un invariante; tras una firma, un parámetro que solo ven las cláusulas; y `ghost { from .. use .. };` importa definiciones de AnTT.'],
  prove: ['prove! { P }', 'Enuncia un hecho una vez para que varios objetivos lo usen como `known.prove`. No se ejecuta ni forma parte del contrato.'],
  total_if: ['total_if { P }', 'La función termina si `P` se cumple.'],
  panics_only_if: ['panics_only_if { P }', 'Si la función entra en pánico, `P` se cumple. Con `⊥`, nunca lo hace.'],
  always: ['always io { P }', '`P` se cumple después de cada llamada al sistema que hace la función.'],
  canceled: ['canceled { P }', 'En una `async fn`: `P` se cumple si el futuro se descarta antes de estar listo.'],
  spec: ['spec { .. }', 'Un límite sobre lo que la función puede hacer.'],
  result: ['result', 'El valor devuelto, dentro de un `ensures`.'],
  specs: ['specs', 'La biblioteca AnTT de este crate, en su carpeta `specs/`. Las cláusulas no pueden llamar a funciones de Rattle: el vocabulario de los contratos se define ahí.'],
  types: ['types', 'Las definiciones AnTT que el compilador genera para tus tipos y constantes, como `types.LIMIT`.'],
  now: ['x.now', 'El valor al que apunta una referencia `&`.'],
  old: ['x.old', 'En un `&mut`: el valor antes de la llamada.'],
  new: ['x.new', 'En un `&mut`: el valor cuando termina el préstamo.'],
  total: ['#[total]', 'La función no entra en pánico y termina si ningún hilo se queda sin turno. Una llamada al sistema puede bloquear, así que el código total no hace E/S.'],
  never_panics: ['#[never_panics]', 'La función no entra en pánico.'],
  unconfined: ['#[unconfined]', 'La función puede salir y hacer cualquier E/S, como `println!`. Un `main` que imprime tiene que ser unconfined, así que no puede ser total ni llevar `ensures`.'],
  partial: ['#[partial]', 'Saca a una función del `#![total]` de su crate.'],
  dialect: ['#![dialect(Rust)]', 'Dialecto Rust: los desbordamientos y los índices fuera de rango entran en pánico, los flotantes pueden ser NaN y todo tipo declarado se puede descartar. Rattle demuestra que el código es seguro sin contratos ni pruebas a mano.'],
  targets: ['#![targets("x86_64-linux")]', 'Los destinos que admite el crate. Sin esta línea, cada objetivo tiene que cumplirse también con un `usize` de 32 bits.'],
  unsafe: ['unsafe', 'Marca los sitios donde el comprobador de préstamos no basta. Ahí la seguridad se demuestra en la lógica, con una prueba a mano en lógica de separación.'],
  Drop: ['Drop', 'En Rattle un tipo es lineal por defecto: cada valor se consume exactamente una vez. Con `#[derive(Drop)]` se comporta como en Rust y puede salir de ámbito.'],
  Model: ['impl Model', 'Dice qué valor matemático representa al tipo en los contratos. `ghost Value` es el tipo de ese valor y la otra línea lo calcula a partir de los campos.'],
  '≡': ['≡', 'Igualdad.'],
  '×': ['×', '«Y»: las dos partes se cumplen.'],
  '⊎': ['⊎', '«O»: se cumple una de las dos partes.'],
  '→': ['→', '«Implica», y también el tipo de una función.'],
  '↦': ['↦', 'Separa el patrón del resultado en una rama de `elim`.'],
  'λ': ['λ', 'Función anónima. `λ n. n` es como `|n| n`.'],
  'ℕ': ['ℕ', 'Números naturales. En una cláusula, un `u8` es un natural y un `Vec` es una lista.'],
  'ℤ': ['ℤ', 'Enteros con signo, con operadores propios, como en `x <ℤ pos 100`.'],
  '⊤': ['⊤', 'Verdadero.'],
  '⊥': ['⊥', 'Falso.'],
  '≤': ['≤', 'Menor o igual.'],
  '≢': ['≢', 'Distinto de.'],
  '↔': ['↔', 'Si y solo si.'],
  '¬': ['¬', 'Negación.'],
  '∷': ['∷', 'Añade un elemento al frente de una lista.'],
  elim: ['elim', 'Como `match`: una rama por cada caso, `elim x [ A ↦ .. | B ↦ .. ]`.'],
};

const SNIPPETS = [
  ['fn con contrato', 'Función total con garantía', '#[total]\npub fn ${1:nombre}(${2:x}: ${3:u8}) -> ${4:u8}\n    ensures { result ≡ ${5:x} }\n{\n    ${0:x}\n}'],
  ['requires', 'Condición que debe demostrar quien llama', 'requires { ${1:x < 10} }'],
  ['ensures', 'Garantía sobre el valor devuelto', 'ensures { result ≡ ${1:x} }'],
  ['ensures con nombre', 'Garantía con nombre, para citarla en las pruebas', 'ensures ${1:nombre} { ${2:result ≡ x} }'],
  ['panics_only_if', 'Cuándo puede entrar en pánico', 'panics_only_if { ${1:⊥} }'],
  ['total_if', 'Cuándo termina', 'total_if { ${1:⊤} }'],
  ['ghost import', 'Importa definiciones de AnTT para las cláusulas', 'ghost { from ${1:native.List} use ${2:length} };'],
  ['prove!', 'Enuncia un hecho para varios objetivos', 'prove! { ${1:left + right < 256} };'],
  ['struct con invariante', 'Tipo con un invariante ghost', '#[derive(Drop)]\npub struct ${1:Par} {\n    ${2:n}: ${3:u8},\n    ghost ${4:par}: { ${2:n} % 2 ≡ 0 },\n}'],
  ['impl Model', 'Valor matemático que representa al tipo', 'impl Model for ${1:Par} {\n    ghost Value = { ${2:ℕ} };\n    ghost ${1:Par} = { λ ${3:n}. ${3:n} };\n}'],
  ['main unconfined', 'Un main que puede imprimir', '#[unconfined]\n#[partial]\nfn main() {\n    ${0}\n}'],
  ['#[total]', 'No entra en pánico y termina', '#[total]'],
  ['#[never_panics]', 'No entra en pánico', '#[never_panics]'],
  ['#[unconfined]', 'Puede hacer E/S', '#[unconfined]'],
  ['#[derive(Drop)]', 'El tipo puede salir de ámbito', '#[derive(Drop)]'],
  ['#![dialect(Rust)]', 'Empieza sin pruebas, con las reglas de Rust', '#![dialect(Rust)]'],
  ['#![targets]', 'Solo x86-64 Linux: usize de 64 bits', '#![targets("x86_64-linux")]'],
];

/** Sugerencias de símbolos: `\equiv` → ≡. Sirve para Rattle y para AnTT. */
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
      // `.now`, `.old` y `.new` solo cuando van tras un punto; `total` y compañía, dentro de un atributo.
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

/** Fragmentos y palabras clave: lo que se ofrece al escribir código cuando no hay un contexto más concreto. */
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

  // Colores semánticos: parámetros, variables, campos, métodos, llamadas y clases de tipos.
  monaco.languages.registerDocumentSemanticTokensProvider('rattle', {
    getLegend: () => LEGEND,
    provideDocumentSemanticTokens: (model) => ({ data: semanticData(model.getValue()) }),
    releaseDocumentSemanticTokens() {},
  });

  // «Dar formato al documento» rehace la sangría; no parte ni junta líneas.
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
