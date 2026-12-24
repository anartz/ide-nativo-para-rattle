// Bottom panel: problems, command output and terminal.
import { app, persist } from './app.js';
import { $, h, clear, icon, setButton } from './ui.js';
import { hasFs, isWindows } from './desktop.js';
import { startTerminal, fitTerminal, hasTerminal } from './terminal.js';
import { explanation, hasExplanation, showMessages } from './explain.js';

const BOTTOM_VIEWS = [
  ['problems', 'Problems'],
  ['output', 'Output'],
  ['terminal', 'Terminal'],
  ['debug', 'Debugger'],
];
const SEVERITY_ICON = { error: 'xCircle', warning: 'alert', info: 'info' };
const SOURCE_LABEL = { local: 'editor', build: 'build', antt: 'antt' };
const MAX_OUTPUT = 400000;

let outputEl;
let outputSize = 0;
let explained = new Set();   // build errors whose explanation is open
let lastBuild = null;
const idOf = (p) => `${p.name}|${p.line}|${p.col}|${p.message}`;

export function allProblems() {
  const list = [];
  for (const items of app.problems.local.values()) list.push(...items);
  list.push(...app.problems.build);
  for (const items of app.problems.lsp.values()) list.push(...items);
  const rank = { error: 0, warning: 1, info: 2 };
  return list.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

function openProblem(p) {
  if (p.key && app.docs.has(p.key)) { app.activate(p.key); if (p.line) app.reveal(p.line, p.col); }
  else if (p.path != null && p.line) app.openPath(p.path, { line: p.line, col: p.col });
  else if (p.path != null) app.openPath(p.path);
}

function renderProblems() {
  const pane = clear($('#pane-problems'));
  const list = allProblems();
  const errors = list.filter((p) => p.severity === 'error').length;
  const warnings = list.filter((p) => p.severity === 'warning').length;
  const tab = $('#bottom-tab-problems');
  if (tab) {
    clear(tab).append('Problems');
    if (errors) tab.append(h('span', { class: 'count bad', text: String(errors) }));
    else if (warnings) tab.append(h('span', { class: 'count warn', text: String(warnings) }));
  }
  const status = clear($('#st-problems'));
  status.append(h('span', { class: `dot${errors ? ' bad' : warnings ? ' warn' : ''}` }),
    errors || warnings ? `${errors} ${errors === 1 ? 'error' : 'errors'}, ${warnings} ${warnings === 1 ? 'warning' : 'warnings'}` : 'No problems in sight');
  if (!list.length) {
    pane.append(h('div', { class: 'quiet', text: 'Nothing to report. This is where the syntax slips the editor sees and the errors of the last build show up.' }));
    return;
  }
  // After each build the explanation of the first error opens by itself.
  if (lastBuild !== app.problems.build) {
    lastBuild = app.problems.build;
    const first = lastBuild.find((p) => p.severity === 'error');
    explained = new Set(first ? [idOf(first)] : []);
  }
  for (const p of list.slice(0, 400)) {
    const where = p.name ? `${p.name}${p.line ? `:${p.line}${p.col ? `:${p.col}` : ''}` : ''}` : '';
    const row = h('button', { class: `problem ${p.severity}`, type: 'button', onclick: () => openProblem(p) },
      h('span', { class: 'pi' }, icon(SEVERITY_ICON[p.severity] || 'info', 16)),
      h('span', { class: 'pm', text: p.message }),
      h('span', { class: 'ps' }, where, h('span', { class: 'psrc', text: SOURCE_LABEL[p.source] || p.source || '' })));
    if (p.source !== 'build') { pane.append(row); continue; }
    const id = idOf(p);
    const open = explained.has(id);
    const known = hasExplanation(p);
    const why = h('button', { class: `btn small ghost why${known ? ' known' : ''}`, type: 'button', 'aria-expanded': String(open), title: known ? 'Rattle\'s table of messages explains this error' : 'Options for understanding this error',
      onclick: () => { if (open) explained.delete(id); else explained.add(id); renderProblems(); } }, icon('info', 14), known ? 'Explanation' : 'Help');
    pane.append(h('div', { class: 'problem-line' }, row, why));
    if (open) pane.append(explanation(p));
  }
  if (list.length > 400) pane.append(h('div', { class: 'quiet', text: `…and ${list.length - 400} more.` }));
}

function showBottom(id, reveal = true) {
  app.views.bottom = id;
  if (reveal && app.layout.noBottom) app.toggleLayout('noBottom', false);
  for (const [view] of BOTTOM_VIEWS) $(`#pane-${view}`).hidden = view !== id;
  for (const button of $('#bottom-tabs').children) button.setAttribute('aria-selected', String(button.dataset.view === id));
  renderTools();
  if (id === 'terminal') openTerminal();
  if (id === 'debug') app.debug?.show();
  persist();
}

function openTerminal(kind) {
  const pane = $('#pane-terminal');
  if (!hasFs()) {
    clear(pane).append(h('div', { class: 'quiet' }, 'The terminal works in the desktop app. ',
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => app.showInstallHelp() }, 'How to install it')));
    return;
  }
  if (hasTerminal() && !kind) { fitTerminal(); return; }
  app.ensureAccess().then((ok) => { if (ok) startTerminal(pane, kind); });
}

function renderTools() {
  const tools = clear($('#bottom-tools'));
  const view = app.views.bottom;
  if (view === 'output') {
    const input = h('input', { type: 'text', id: 'cmd-input', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Command', placeholder: hasFs() ? 'A command to run at the module root, such as bazel build //…' : 'Commands run in the desktop app', value: app.lastCommand || '' });
    input.disabled = !hasFs();
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && input.value.trim()) app.runCommand(input.value.trim()); });
    input.addEventListener('input', () => { app.lastCommand = input.value; });
    const run = h('button', { class: 'btn small green', type: 'button', id: 'btn-run', onclick: () => input.value.trim() && app.runCommand(input.value.trim()) });
    setButton(run, 'play', 'Run');
    run.disabled = !hasFs() || !!app.run;
    const stop = h('button', { class: 'btn small danger', type: 'button', id: 'btn-stop', onclick: () => app.stopCommand() });
    setButton(stop, 'stop', 'Stop');
    stop.hidden = !app.run;
    const wipe = h('button', { class: 'btn small ghost', type: 'button', id: 'btn-clear-output', onclick: () => app.output.clear() }, 'Clear');
    tools.append(h('div', { class: 'cmdline' }, input, run, stop, wipe));
  } else if (view === 'problems') {
    tools.append(h('button', { class: 'btn small ghost', type: 'button', id: 'btn-messages', title: 'The table of messages of Rattle\'s compiler, with a search box', onclick: () => showMessages() }, icon('list', 14), 'Table of messages'));
  } else if (view === 'terminal' && hasFs()) {
    tools.append(h('button', { class: 'btn small ghost', type: 'button', id: 'btn-new-terminal', onclick: () => openTerminal('shell') }, icon('refresh', 14), 'New terminal'));
    if (isWindows()) tools.append(h('button', { class: 'btn small ghost', type: 'button', id: 'btn-wsl-terminal', title: 'Opens a Linux terminal in the folder', onclick: () => openTerminal('wsl') }, icon('terminal', 14), 'WSL terminal'));
  }
}

function write(text, kind = '') {
  if (!text) return;
  const pane = $('#pane-output');
  const stick = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 40;
  outputEl.append(kind ? h('span', { class: kind, text }) : document.createTextNode(text));
  outputSize += text.length;
  while (outputSize > MAX_OUTPUT && outputEl.firstChild) {
    outputSize -= outputEl.firstChild.textContent.length;
    outputEl.firstChild.remove();
  }
  if (stick) pane.scrollTop = pane.scrollHeight;
}

export function initBottom() {
  const bar = clear($('#bottom-tabs'));
  for (const [id, label] of BOTTOM_VIEWS) {
    bar.append(h('button', { type: 'button', role: 'tab', id: `bottom-tab-${id}`, dataset: { view: id }, onclick: () => showBottom(id) }, label));
  }
  outputEl = h('pre', { class: 'output', id: 'output' });
  $('#pane-output').append(outputEl);
  app.output = {
    write,
    clear() { clear(outputEl); outputSize = 0; write('Command output appears here.\n', 'o-dim'); },
    /** A piece of text that opens a file when clicked. */
    link(text, onClick) { outputEl.append(h('button', { class: 'o-link', type: 'button', text, onclick: onClick })); },
  };
  app.output.clear();
  app.showBottom = showBottom;
  app.openTerminal = (kind) => { showBottom('terminal'); if (kind) openTerminal(kind); };
  showBottom(BOTTOM_VIEWS.some(([id]) => id === app.views.bottom) && app.views.bottom !== 'terminal' ? app.views.bottom : 'problems', false);
  renderProblems();
  app.on('problems', renderProblems);
  app.on('run', renderTools);
  app.on('desktop', renderTools);
  app.on('layout', () => { if (app.views.bottom === 'terminal') fitTerminal(); });
}
