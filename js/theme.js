// Tema Aoratos para Monaco: verdes profundos, menta para el lenguaje y crema para los contratos.

export const TERMINAL_THEME = {
  background: '#00000000', foreground: '#dfe9e0', cursor: '#f1efd4', cursorAccent: '#16231c',
  selectionBackground: '#3b6b5399',
  black: '#101915', red: '#f39a8e', green: '#a9e6ca', yellow: '#e6c684', blue: '#8fd6c9', magenta: '#e0b3c8', cyan: '#9fded2', white: '#dfe9e0',
  brightBlack: '#6f8578', brightRed: '#ffb3a8', brightGreen: '#c9f1de', brightYellow: '#f1efd4', brightBlue: '#b4e8de', brightMagenta: '#f0cade', brightCyan: '#c2efe6', brightWhite: '#ffffff',
};

export function defineTheme(monaco) {
  monaco.editor.defineTheme('aoratos', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: 'dfe9e0' },
      { token: 'identifier', foreground: 'dfe9e0' },
      { token: 'comment', foreground: '6f8578', fontStyle: 'italic' },
      { token: 'comment.doc', foreground: '8aa594', fontStyle: 'italic' },
      { token: 'string', foreground: 'e6c684' },
      { token: 'string.escape', foreground: 'f1efd4' },
      { token: 'number', foreground: 'f0b98a' },
      { token: 'constant', foreground: 'f0b98a' },
      { token: 'keyword', foreground: 'a9e6ca' },
      { token: 'keyword.unsafe', foreground: 'f39a8e', fontStyle: 'bold' },
      { token: 'keyword.contract', foreground: 'f1efd4', fontStyle: 'bold' },
      { token: 'type', foreground: '8fd6c9' },
      { token: 'function', foreground: 'ffffff', fontStyle: 'bold' },
      { token: 'function.call', foreground: 'cfe8d8' },
      { token: 'macro', foreground: 'c5e39a' },
      { token: 'attribute', foreground: '8fa697' },
      { token: 'attribute.mark', foreground: 'a9e6ca', fontStyle: 'bold' },
      { token: 'lifetime', foreground: 'e6c684', fontStyle: 'italic' },
      { token: 'operator', foreground: 'b9c9be' },
      { token: 'delimiter', foreground: '9fb0a5' },
      { token: 'antt', foreground: 'e9e6bd' },
      { token: 'antt.brace', foreground: 'f1efd4', fontStyle: 'bold' },
      { token: 'antt.delim', foreground: 'cfcba0' },
      { token: 'antt.name', foreground: 'f1efd4', fontStyle: 'italic' },
      { token: 'antt.keyword', foreground: 'f0b98a' },
      { token: 'antt.operator', foreground: 'ffffff', fontStyle: 'bold' },
      { token: 'antt.special', foreground: 'a9e6ca', fontStyle: 'italic' },
      { token: 'antt.field', foreground: 'a9e6ca' },
      { token: 'antt.type', foreground: '8fd6c9' },
      { token: 'antt.number', foreground: 'f0b98a' },
      { token: 'antt.string', foreground: 'e6c684' },
      { token: 'antt.hole', foreground: 'f39a8e', fontStyle: 'bold' },
      { token: 'antt.decl', foreground: 'ffffff', fontStyle: 'bold' },
      { token: 'antt.tactic', foreground: 'c5e39a' },
    ],
    colors: {
      'editor.background': '#16231c',
      'editor.foreground': '#dfe9e0',
      'editorLineNumber.foreground': '#4f6457',
      'editorLineNumber.activeForeground': '#a9e6ca',
      'editor.lineHighlightBackground': '#1c2d24',
      'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': '#3b6b5399',
      'editor.inactiveSelectionBackground': '#3b6b5355',
      'editor.selectionHighlightBackground': '#a9e6ca22',
      'editor.wordHighlightBackground': '#a9e6ca1c',
      'editor.findMatchBackground': '#f1efd455',
      'editor.findMatchHighlightBackground': '#f1efd42a',
      'editorCursor.foreground': '#f1efd4',
      'editorWhitespace.foreground': '#2c4135',
      'editorIndentGuide.background1': '#24372c',
      'editorIndentGuide.activeBackground1': '#3f5d4c',
      'editorBracketMatch.background': '#a9e6ca22',
      'editorBracketMatch.border': '#a9e6ca88',
      'editorBracketHighlight.foreground1': '#b9c9be',
      'editorBracketHighlight.foreground2': '#a9e6ca',
      'editorBracketHighlight.foreground3': '#e6c684',
      'editorBracketHighlight.unexpectedBracket.foreground': '#f39a8e',
      'editorWidget.background': '#1f3228',
      'editorWidget.border': '#3d5a49',
      'editorSuggestWidget.background': '#1f3228',
      'editorSuggestWidget.border': '#3d5a49',
      'editorSuggestWidget.selectedBackground': '#34553f',
      'editorSuggestWidget.highlightForeground': '#a9e6ca',
      'editorSuggestWidget.focusHighlightForeground': '#c9f1de',
      'editorHoverWidget.background': '#1f3228',
      'editorHoverWidget.border': '#3d5a49',
      'editorGutter.background': '#16231c',
      'editorError.foreground': '#f39a8e',
      'editorWarning.foreground': '#e6c684',
      'editorInfo.foreground': '#a9e6ca',
      'editorStickyScroll.background': '#1a2a22',
      'editorStickyScrollHover.background': '#213529',
      'editorOverviewRuler.border': '#00000000',
      'scrollbar.shadow': '#00000000',
      'scrollbarSlider.background': '#a9e6ca22',
      'scrollbarSlider.hoverBackground': '#a9e6ca44',
      'scrollbarSlider.activeBackground': '#a9e6ca66',
      'minimap.background': '#16231c',
      'input.background': '#14201a',
      'input.border': '#3d5a49',
      'input.foreground': '#f1f5f0',
      'inputOption.activeBorder': '#a9e6ca',
      'inputOption.activeBackground': '#34553f',
      'focusBorder': '#a9e6ca88',
      'list.hoverBackground': '#2a4234',
      'list.activeSelectionBackground': '#34553f',
      'list.inactiveSelectionBackground': '#2a4234',
      'list.focusBackground': '#34553f',
      'list.highlightForeground': '#a9e6ca',
      'quickInput.background': '#1f3228',
      'quickInput.foreground': '#f1f5f0',
      'quickInputList.focusBackground': '#34553f',
      'quickInputTitle.background': '#24392c',
      'pickerGroup.foreground': '#a9e6ca',
      'pickerGroup.border': '#3d5a49',
      'menu.background': '#1f3228',
      'menu.foreground': '#f1f5f0',
      'menu.selectionBackground': '#34553f',
      'menu.selectionForeground': '#ffffff',
      'menu.separatorBackground': '#3d5a49',
      'menu.border': '#3d5a49',
      'widget.shadow': '#00000066',
      'textLink.foreground': '#a9e6ca',
      'textCodeBlock.background': '#121d17',
      'peekView.border': '#3d5a49',
      'peekViewEditor.background': '#14201a',
      'peekViewResult.background': '#1a2a22',
      'peekViewTitle.background': '#24392c',
      'keybindingLabel.foreground': '#c9f1de',
    },
  });
}

/** Lenguaje de Monaco para un nombre de archivo. */
export function languageFor(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.rt')) return 'rattle';
  if (lower.endsWith('.antt')) return 'antt';
  if (lower.endsWith('.rs')) return 'rust';
  if (lower.endsWith('.bazel') || lower.endsWith('.bzl') || lower === 'build' || lower === 'workspace') return 'python';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.toml') || lower.endsWith('.ini') || lower.endsWith('.bazelrc')) return 'ini';
  if (lower.endsWith('.sh')) return 'shell';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.c') || lower.endsWith('.h')) return 'c';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  return 'plaintext';
}

export const LANGUAGE_LABEL = {
  rattle: 'Rattle', antt: 'AnTT', rust: 'Rust (dialecto)', python: 'Bazel', markdown: 'Markdown', json: 'JSON', ini: 'Config', shell: 'Shell', plaintext: 'Texto', c: 'C', yaml: 'YAML',
};
