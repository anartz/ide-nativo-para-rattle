// AnTT for Monaco: the language of Rattle's specs and proofs.
// The keywords and delimiters come from antt/tools/words/words.json in Rattle's repository.
import { symbolCompletions, hoverAt, DOCS } from './lang-rattle.js';

const KEYWORDS = [
  'data', 'record', 'where', 'module', 'mutual', 'deriving', 'use', 'mod', 'pub', 'package', 'unfoldable', 'abbrev',
  'axiom', 'unfold', 'open', 'unfolding', 'ruleset', 'let', 'in', 'do', 'elim', 'as', 'infix', 'infixl', 'infixr',
  'Type', 'coe', 'fcoe', 'tcoe', 'hcom', 'com', 'λ', 'from', 'instance', 'instances', 'pattern',
];
const SIGNS = ['→', '×', ':', '=', '↦', '|', '[', ']', '_', '..', '≡', '≢', '⊎', '↔', '≤', '≥', '¬', '∷', '⊤', '⊥'];
const TACTICS = ['grind', 'grind_qf', 'omega', 'rw', 'auto', 'refl', 'tt', 'search'];

// An AnTT word is any run without whitespace or delimiters: `x≡y` is a single name.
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
      // A declaration starts in the first column: its name is highlighted.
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
  abbrev: ['abbrev', 'Proofs see through the name to its definition.'],
  pub: ['pub', 'Visible outside this file.'],
  from: ['from M use a, b', 'Brings names from a module. `use M as m` brings the whole module.'],
  record: ['record { field = value }', 'A value with fields. Proving a function means filling in the record of its goals.'],
  grind_qf: ['grind_qf', 'A tactic that searches for a proof using equalities and arithmetic.'],
  grind: ['grind', 'A search tactic. It does no induction: for that, use cases and a recursive call.'],
  omega: ['omega', 'A tactic for linear arithmetic over integers and naturals.'],
  refl: ['refl', 'Both sides are equal by computation.'],
  known: ['known', 'The facts you can use in this goal: branches taken, guarantees of calls, invariants.'],
  '?': ['?', 'An unfinished part of the proof. The build prints what is needed there.'],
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
