// AnTT para Monaco: el lenguaje de las specs y de las pruebas de Rattle.
// Las palabras y delimitadores salen de antt/tools/words/words.json del repositorio de Rattle.
import { symbolCompletions, hoverAt, DOCS } from './lang-rattle.js';

const KEYWORDS = [
  'data', 'record', 'where', 'module', 'mutual', 'deriving', 'use', 'mod', 'pub', 'package', 'unfoldable', 'abbrev',
  'axiom', 'unfold', 'open', 'unfolding', 'ruleset', 'let', 'in', 'do', 'elim', 'as', 'infix', 'infixl', 'infixr',
  'Type', 'coe', 'fcoe', 'tcoe', 'hcom', 'com', 'λ', 'from', 'instance', 'instances', 'pattern',
];
const SIGNS = ['→', '×', ':', '=', '↦', '|', '[', ']', '_', '..', '≡', '≢', '⊎', '↔', '≤', '≥', '¬', '∷', '⊤', '⊥'];
const TACTICS = ['grind', 'grind_qf', 'omega', 'rw', 'auto', 'refl', 'tt', 'search'];

// Una palabra de AnTT es cualquier tramo sin espacios ni delimitadores: `x≡y` es un solo nombre.
const WORD = '[^\\s"(),.;@{}«»⦃⦄]';

export const anttMonarch = {
  defaultToken: '',
  tokenPostfix: '.antt',
  keywords: KEYWORDS,
  signs: SIGNS,
  tactics: TACTICS,
  brackets: [
    { open: '{', close: '}', token: 'delimiter.curly' },
    { open: '(', close: ')', token: 'delimiter.parenthesis' },
    { open: '⦃', close: '⦄', token: 'delimiter.instance' },
  ],
  tokenizer: {
    root: [
      [/[ \t\r\n]+/, 'white'],
      [/\{-/, 'comment', '@blockComment'],
      [/--.*$/, 'comment'],
      [/"(?:[^"\\\n]|\\.)*"/, 'string'],
      [/b'(?:\\x[0-9a-fA-F]{2}|\\[\\"'nrt0]|[^'\\])'/, 'number'],
      [/«[^\s"(),.;@{}«»⦃⦄]+»/, 'identifier'],
      [/\{!|!\}/, 'antt.hole'],
      [new RegExp(`\\?${WORD}*`), 'antt.hole'],
      // Una declaración empieza en la primera columna: su nombre va destacado.
      [new RegExp(`^(?:(?:pub|abbrev|unfoldable|axiom|instance|pattern)[ \\t]+)+`), { token: 'keyword', next: '@declName' }],
      [new RegExp(`^${WORD}+`), {
        cases: {
          '@keywords': 'keyword', '~0x[0-9a-fA-F_]+|\\d[\\d_]*': 'number', '@default': 'antt.decl',
        },
      }],
      [new RegExp(`${WORD}+`), {
        cases: {
          '@keywords': 'keyword',
          '@signs': 'operator',
          '@tactics': 'antt.tactic',
          '~0x[0-9a-fA-F_]+|0o[0-7_]+|0b[01_]+|\\d[\\d_]*': 'number',
          '𝕀|𝔽': 'type',
          '~[A-Zℕℤℚℝ].*': 'type',
          '@default': 'identifier',
        },
      }],
      [/[(){}⦃⦄]/, '@brackets'],
      [/[,.;@]/, 'delimiter'],
    ],
    declName: [
      [/[ \t]+/, 'white'],
      [new RegExp(`${WORD}+`), { cases: { '@keywords': { token: 'keyword', next: '@pop' }, '@default': { token: 'antt.decl', next: '@pop' } } }],
      [/(?=.)/, { token: '', next: '@pop' }],
    ],
    blockComment: [
      [/[^{}-]+/, 'comment'],
      [/\{-/, 'comment', '@push'],
      [/-\}/, 'comment', '@pop'],
      [/[{}-]/, 'comment'],
    ],
  },
};

export const anttConfig = {
  comments: { lineComment: '--', blockComment: ['{-', '-}'] },
  brackets: [['{', '}'], ['(', ')'], ['[', ']'], ['⦃', '⦄'], ['⟦', '⟧']],
  autoClosingPairs: [
    { open: '{', close: '}' }, { open: '(', close: ')' }, { open: '[', close: ']' },
    { open: '"', close: '"', notIn: ['string', 'comment'] }, { open: '⦃', close: '⦄' }, { open: '⟦', close: '⟧' },
  ],
  surroundingPairs: [{ open: '{', close: '}' }, { open: '(', close: ')' }, { open: '[', close: ']' }, { open: '"', close: '"' }],
  wordPattern: /[^\s"(),.;@{}«»⦃⦄]+/,
};

const ANTT_DOCS = {
  ...DOCS,
  abbrev: ['abbrev', 'Las pruebas ven a través del nombre hasta su definición.'],
  pub: ['pub', 'Visible fuera de este archivo.'],
  from: ['from M use a, b', 'Trae nombres de un módulo. `use M as m` trae el módulo entero.'],
  record: ['record { campo = valor }', 'Un valor con campos. Demostrar una función es rellenar el registro de sus objetivos.'],
  grind_qf: ['grind_qf', 'Táctica que busca una prueba con igualdades y aritmética.'],
  grind: ['grind', 'Táctica de búsqueda. No hace inducción: para eso, casos y una llamada recursiva.'],
  omega: ['omega', 'Táctica de aritmética lineal sobre enteros y naturales.'],
  refl: ['refl', 'Los dos lados son iguales por cálculo.'],
  known: ['known', 'Los hechos que puedes usar en este objetivo: ramas tomadas, garantías de las llamadas, invariantes.'],
  '?': ['?', 'Parte de la prueba sin terminar. La compilación imprime lo que hace falta ahí.'],
};

export function registerAntt(monaco) {
  monaco.languages.register({ id: 'antt', extensions: ['.antt'], aliases: ['AnTT', 'antt'] });
  monaco.languages.setLanguageConfiguration('antt', anttConfig);
  monaco.languages.setMonarchTokensProvider('antt', anttMonarch);
  monaco.languages.registerCompletionItemProvider('antt', {
    triggerCharacters: ['\\'],
    provideCompletionItems(model, position) {
      const symbols = symbolCompletions(monaco, model, position);
      if (symbols) return symbols;
      const word = model.getWordUntilPosition(position);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      return {
        suggestions: [...KEYWORDS, ...TACTICS].map((kw) => ({
          label: kw, kind: monaco.languages.CompletionItemKind.Keyword, insertText: kw, range,
        })),
      };
    },
  });
  monaco.languages.registerHoverProvider('antt', {
    provideHover: (model, position) => hoverAt(monaco, model, position, ANTT_DOCS),
  });
}
