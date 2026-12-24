// The "Claude" tab: questions about the open file, with Rattle's guide as context.
// It uses the viewer's own Claude account; each question is independent.
import { app } from './app.js';
import { $, h, clear, icon, setButton, toast } from './ui.js';

const ERRORS = {
  not_granted: 'You have not allowed this page to ask Claude.',
  sampling_disabled: 'Claude is not available for this account.',
  not_declared: 'This page no longer has the assistant enabled.',
  capability_disabled: 'The assistant cannot be used in this view.',
  rate_limited: 'Too many questions in a row, or you have reached your usage limit. Try again later.',
  session_expired: 'Your session has expired: sign in to Claude again.',
  refused: 'Claude declined to answer this. Try asking it another way.',
  prompt_too_large: 'The file is too large to send whole. Select only the part you care about.',
  empty_completion: 'Claude wrote nothing. Try a more specific question.',
  upstream_error: 'The connection to Claude was cut. You can try again.',
};
const HIDE = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);

let sample = null;
let controller = null;
let answerEl, noteEl, askButton, stopButton, questionEl;

const QUICK = [
  ['explain', 'Explain the function', 'Explain what the function at the cursor does and what it promises. Read its contract clause by clause, in plain words.'],
  ['contract', 'Propose a contract', 'Propose a contract (requires, ensures and marks) for the function at the cursor. Write the function with its clauses and, if needed, the specs/ definitions in AnTT. Say what you cannot guarantee.'],
  ['goals', 'What will I have to prove?', 'Say which proof obligations the code at the cursor creates (operators, indexing, casts, calls with requires) and which fact each one would need.'],
];

function context() {
  const doc = app.doc;
  if (!doc) return null;
  const model = doc.model;
  const selection = app.editor.getSelection();
  const selected = selection && !selection.isEmpty() ? model.getValueInRange(selection) : '';
  let focus = '';
  if (selected) focus = `Selected text:\n<selection>\n${selected.slice(0, 12000)}\n</selection>`;
  else if (app.currentFn) {
    const f = app.currentFn;
    focus = `Function at the cursor (${f.qual}, lines ${f.startLine}-${f.endLine}):\n<function>\n${model.getValueInRange({ startLineNumber: f.startLine, startColumn: 1, endLineNumber: f.endLine, endColumn: model.getLineMaxColumn(f.endLine) })}\n</function>`;
  } else focus = `The cursor is on line ${app.editor.getPosition()?.lineNumber || 1}.`;
  const text = model.getValue();
  const file = text.length > 60000 ? `${text.slice(0, 60000)}\n… (file truncated)` : text;
  return { name: doc.name, path: doc.path, file, focus };
}

function buildPrompt(question) {
  const ctx = context();
  return [
    'You are the assistant of a development environment for Rattle, a verified Rust-like language whose contracts and proofs are written in AnTT.',
    'Rattle was released in December 2026 and you do not know it beforehand: rely only on the guide and the code that follow. If something is not in the guide, say so instead of making it up, and never claim that a proof passes: only the build decides that.',
    'Answer in English, briefly and concretely. Put code inside triple-backtick fences.',
    '',
    '<rattle_guide>',
    app.guideText,
    '</rattle_guide>',
    '',
    ctx ? `Open file: ${ctx.path}\n<file>\n${ctx.file}\n</file>\n\n${ctx.focus}` : 'No file is open.',
    '',
    `Question: ${question}`,
  ].join('\n');
}

/** Renders the answer as text, with code blocks in <pre>. Never as HTML. */
function renderAnswer(text) {
  clear(answerEl);
  answerEl.append(h('div', { class: 'who', text: 'Claude' }));
  const parts = text.split('```');
  parts.forEach((part, k) => {
    if (k % 2 === 1) answerEl.append(h('pre', { text: part.replace(/^[A-Za-z0-9_-]*\n/, '').replace(/\n$/, '') }));
    else if (part.trim()) answerEl.append(h('div', { text: part.replace(/^\n+|\n+$/g, '') }));
  });
}

function setBusy(busy) {
  askButton.disabled = busy;
  stopButton.hidden = !busy;
  for (const [id] of QUICK) { const b = $(`#claude-quick-${id}`); if (b) b.disabled = busy; }
}

async function ask(question) {
  if (!sample || !question.trim()) return;
  controller?.abort();
  const mine = new AbortController();
  controller = mine;
  setBusy(true);
  noteEl.textContent = '';
  answerEl.hidden = false;
  clear(answerEl).append(h('div', { class: 'who', text: 'Claude' }), h('div', { class: 'o-dim', text: 'Thinking…' }));
  try {
    const { truncated } = await sample(buildPrompt(question), {
      signal: mine.signal,
      onText: ({ text }) => { if (controller === mine) renderAnswer(text); },
    });
    if (truncated) noteEl.textContent = 'The answer was cut short: ask about fewer things at a time.';
  } catch (error) {
    if (controller !== mine) return;
    if (error?.text) renderAnswer(error.text); else answerEl.hidden = true;
    if (error?.code !== 'cancelled') noteEl.textContent = ERRORS[error?.code] || ERRORS.upstream_error;
    if (HIDE.has(error?.code)) { sample = null; renderUnavailable(noteEl.textContent); }
  } finally {
    if (controller === mine) { controller = null; setBusy(false); }
  }
}

function renderUnavailable(reason) {
  const view = clear($('#view-claude'));
  view.append(h('div', { class: 'card block' },
    h('div', { class: 'block-head' }, h('div', { class: 'block-icon' }, icon('spark', 18)),
      h('div', {}, h('div', { class: 'block-title', text: 'Ask Claude' }), h('div', { class: 'block-sub', text: reason }))),
    h('div', { class: 'fine', style: 'border-top:0;padding-top:0;margin-top:0', text: 'The rest of the IDE works the same without the assistant.' })));
}

function renderPanel() {
  const view = clear($('#view-claude'));
  const quick = h('div', { class: 'quick' });
  for (const [id, label, prompt] of QUICK) quick.append(h('button', { class: 'btn small ghost', type: 'button', id: `claude-quick-${id}`, onclick: () => ask(prompt) }, label));
  questionEl = h('textarea', { id: 'claude-question', placeholder: 'Ask about the open file, the selection, or Rattle in general…', 'aria-label': 'Question for Claude' });
  questionEl.addEventListener('keydown', (event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) ask(questionEl.value); });
  askButton = h('button', { class: 'btn small green', type: 'button', id: 'claude-ask', onclick: () => ask(questionEl.value) });
  setButton(askButton, 'spark', 'Ask', 'Ask (Ctrl+Enter)');
  stopButton = h('button', { class: 'btn small danger', type: 'button', id: 'claude-stop', hidden: true, onclick: () => controller?.abort() });
  setButton(stopButton, 'stop', 'Stop');
  noteEl = h('div', { class: 'fine', style: 'border-top:0;padding-top:0;margin-top:8px;color:var(--coral-text)', role: 'status' });
  view.append(h('div', { class: 'card block' },
    h('div', { class: 'block-head' }, h('div', { class: 'block-icon' }, icon('spark', 18)),
      h('div', {}, h('div', { class: 'block-title', text: 'Ask Claude' }), h('div', { class: 'block-sub', text: 'It reads Rattle\'s guide and your file before answering' }))),
    quick,
    h('div', { class: 'field', style: 'margin-top:10px' }, questionEl),
    h('div', { style: 'display:flex;gap:6px;margin-top:8px' }, askButton, stopButton),
    noteEl,
    h('div', { class: 'fine', text: 'Each question sends Rattle\'s guide and the open file to Claude, and spends usage from your account. Claude neither builds nor checks proofs: whatever it proposes, check it with Bazel.' })));
  answerEl = h('div', { class: 'card answer', id: 'claude-answer', hidden: true, 'aria-live': 'polite' });
  view.append(answerEl);
}

/** Opens the Claude tab and asks the question. If the assistant is not there, it says so. */
function askFromElsewhere(text) {
  app.toggleLayout?.('noRight', false);
  app.showRight?.('claude');
  if (!sample) { toast('Claude is not available in this view.', 'bad'); return; }
  if (questionEl) questionEl.value = text;
  ask(text);
}

export function initClaude() {
  app.askClaude = askFromElsewhere;
  renderUnavailable('Looking for the assistant…');
  Promise.resolve(self.claude?.use?.('sample')).then((fn) => {
    sample = typeof fn === 'function' ? fn : null;
    if (sample) renderPanel(); else renderUnavailable('It is not available in this view.');
  }).catch(() => renderUnavailable('It is not available in this view.'));
}
