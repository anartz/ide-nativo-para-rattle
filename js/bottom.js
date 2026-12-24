// Panel inferior: problemas, salida de las órdenes y terminal.
import { app, persist } from './app.js';
import { $, h, clear, icon, setButton } from './ui.js';
import { hasFs, isWindows } from './desktop.js';
import { startTerminal, fitTerminal, hasTerminal } from './terminal.js';
import { explanation, hasExplanation, showMessages } from './explain.js';

const BOTTOM_VIEWS = [
  ['problems', 'Problemas'],
  ['output', 'Salida'],
  ['terminal', 'Terminal'],
  ['debug', 'Depurador'],
];
const SEVERITY_ICON = { error: 'xCircle', warning: 'alert', info: 'info' };
const SOURCE_LABEL = { local: 'editor', build: 'compilación', antt: 'antt' };
const MAX_OUTPUT = 400000;

let outputEl;
let outputSize = 0;
let explained = new Set();   // errores de compilación con la explicación abierta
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
    clear(tab).append('Problemas');
    if (errors) tab.append(h('span', { class: 'count bad', text: String(errors) }));
    else if (warnings) tab.append(h('span', { class: 'count warn', text: String(warnings) }));
  }
  const status = clear($('#st-problems'));
  status.append(h('span', { class: `dot${errors ? ' bad' : warnings ? ' warn' : ''}` }),
    errors || warnings ? `${errors} ${errors === 1 ? 'error' : 'errores'}, ${warnings} ${warnings === 1 ? 'aviso' : 'avisos'}` : 'Sin problemas a la vista');
  if (!list.length) {
    pane.append(h('div', { class: 'quiet', text: 'Nada que señalar. Aquí salen los fallos de escritura que ve el editor y los errores de la última compilación.' }));
    return;
  }
  // Tras cada compilación se abre sola la explicación del primer error.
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
    const why = h('button', { class: `btn small ghost why${known ? ' known' : ''}`, type: 'button', 'aria-expanded': String(open), title: known ? 'La tabla de mensajes de Rattle explica este error' : 'Opciones para entender este error',
      onclick: () => { if (open) explained.delete(id); else explained.add(id); renderProblems(); } }, icon('info', 14), known ? 'Explicación' : 'Ayuda');
    pane.append(h('div', { class: 'problem-line' }, row, why));
    if (open) pane.append(explanation(p));
  }
  if (list.length > 400) pane.append(h('div', { class: 'quiet', text: `…y ${list.length - 400} más.` }));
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
    clear(pane).append(h('div', { class: 'quiet' }, 'La terminal funciona en la app de escritorio. ',
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => app.showInstallHelp() }, 'Cómo instalarla')));
    return;
  }
  if (hasTerminal() && !kind) { fitTerminal(); return; }
  app.ensureAccess().then((ok) => { if (ok) startTerminal(pane, kind); });
}

function renderTools() {
  const tools = clear($('#bottom-tools'));
  const view = app.views.bottom;
  if (view === 'output') {
    const input = h('input', { type: 'text', id: 'cmd-input', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Orden', placeholder: hasFs() ? 'Una orden para ejecutar en la raíz del módulo, como bazel build //…' : 'Las órdenes se ejecutan en la app de escritorio', value: app.lastCommand || '' });
    input.disabled = !hasFs();
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && input.value.trim()) app.runCommand(input.value.trim()); });
    input.addEventListener('input', () => { app.lastCommand = input.value; });
    const run = h('button', { class: 'btn small green', type: 'button', id: 'btn-run', onclick: () => input.value.trim() && app.runCommand(input.value.trim()) });
    setButton(run, 'play', 'Ejecutar');
    run.disabled = !hasFs() || !!app.run;
    const stop = h('button', { class: 'btn small danger', type: 'button', id: 'btn-stop', onclick: () => app.stopCommand() });
    setButton(stop, 'stop', 'Detener');
    stop.hidden = !app.run;
    const wipe = h('button', { class: 'btn small ghost', type: 'button', id: 'btn-clear-output', onclick: () => app.output.clear() }, 'Limpiar');
    tools.append(h('div', { class: 'cmdline' }, input, run, stop, wipe));
  } else if (view === 'problems') {
    tools.append(h('button', { class: 'btn small ghost', type: 'button', id: 'btn-messages', title: 'La tabla de mensajes del compilador de Rattle, con buscador', onclick: () => showMessages() }, icon('list', 14), 'Tabla de mensajes'));
  } else if (view === 'terminal' && hasFs()) {
    tools.append(h('button', { class: 'btn small ghost', type: 'button', id: 'btn-new-terminal', onclick: () => openTerminal('shell') }, icon('refresh', 14), 'Nueva terminal'));
    if (isWindows()) tools.append(h('button', { class: 'btn small ghost', type: 'button', id: 'btn-wsl-terminal', title: 'Abre una terminal de Linux en la carpeta', onclick: () => openTerminal('wsl') }, icon('terminal', 14), 'Terminal WSL'));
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
    clear() { clear(outputEl); outputSize = 0; write('La salida de las órdenes aparece aquí.\n', 'o-dim'); },
    /** Un trozo de texto que abre un archivo al pulsarlo. */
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
