// Buscar y reemplazar en todos los archivos del espacio de trabajo, esté en memoria o en disco.
import { app } from './app.js';
import { $, h, clear, icon, toast, debounce, confirmBox } from './ui.js';

const MAX_MATCHES = 2000;
const MAX_FILE = 1000000;
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tgz|xz|bz2|7z|tar|o|a|so|rlib|rti|bin|exe|dll|class|jar|wasm|woff2?|ttf|otf|mp[34]|mov|lock)$/i;

const options = { query: '', replace: '', caseSensitive: false, wholeWord: false, regex: false };
let found = [];          // [{ path, hits: [{ line, col, length, text, at }] }]
let total = 0, capped = false, running = 0, searching = false, problem = '';
const collapsed = new Set();

// ---------- Texto ----------

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** La expresión que busca lo pedido, o un Error si la expresión regular no es válida. Devuelve null sin consulta. */
export function buildMatcher({ query, caseSensitive = false, wholeWord = false, regex = false }) {
  if (!query) return null;
  let source = regex ? query : escapeRegex(query);
  if (wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  try { return new RegExp(source, `gmu${caseSensitive ? '' : 'i'}`); } catch (error) { return new Error(String(error.message || error)); }
}

/** Las apariciones en un texto: [{ line, col, length, text, at }], con `at` la posición dentro de la línea mostrada. */
export function findInText(text, matcher, limit = MAX_MATCHES) {
  const hits = [];
  if (!matcher || limit <= 0) return hits;
  matcher.lastIndex = 0;
  let line = 1, lineStart = 0, scanned = 0, m;
  while ((m = matcher.exec(text))) {
    if (m[0] === '') { matcher.lastIndex++; continue; }
    for (let k = text.indexOf('\n', scanned); k >= 0 && k < m.index; k = text.indexOf('\n', k + 1)) { line++; lineStart = k + 1; }
    scanned = m.index;
    let lineEnd = text.indexOf('\n', m.index);
    if (lineEnd < 0) lineEnd = text.length;
    const col = m.index - lineStart;
    const length = Math.min(m[0].length, lineEnd - m.index);
    // Una ventana de la línea que empieza poco antes de lo encontrado, en un principio de palabra.
    const full = text.slice(lineStart, lineEnd);
    const indent = /^\s*/.exec(full)[0].length;
    let from = Math.max(Math.min(indent, col), col - 18);
    if (from > indent) { const space = full.indexOf(' ', from); if (space >= 0 && space < col) from = space + 1; }
    hits.push({ line, col: col + 1, length, text: full.slice(from, from + 200), at: col - from });
    if (hits.length >= limit) break;
  }
  return hits;
}

/** El texto con cada aparición reemplazada y cuántas eran. Con expresión regular valen `$1`, `$2`…; sin ella el reemplazo es literal. */
export function replaceInText(text, matcher, replacement, regex = false) {
  let count = 0;
  matcher.lastIndex = 0;
  const out = text.replace(matcher, (...args) => {
    const whole = args[0];
    if (whole === '') return whole;
    count++;
    if (!regex) return replacement;
    const groups = args.slice(1, typeof args[args.length - 1] === 'object' ? -3 : -2);
    return replacement.replace(/\$(\$|&|\d{1,2})/g, (mark, what) => (what === '$' ? '$' : what === '&' ? whole : groups[Number(what) - 1] ?? ''));
  });
  return { text: out, count };
}

// ---------- Búsqueda ----------

const docOf = (store, path) => app.docs.get(`${store.id}|${path}`) || null;

async function textOf(store, path) {
  const open = docOf(store, path);
  if (open) return open.model.getValue();
  return store.read(path);
}

async function run() {
  const token = ++running;
  const store = app.store;
  const matcher = buildMatcher(options);
  found = [];
  total = 0;
  capped = false;
  problem = matcher instanceof Error ? `La expresión regular no es válida: ${matcher.message}` : '';
  if (!store || !matcher || problem) { searching = false; renderResults(); return; }
  searching = true;
  renderResults();
  let paths = app.fileIndex;
  if (!paths.length) { try { paths = await store.walk(); } catch { paths = []; } }
  let step = 0;
  for (const path of paths) {
    if (token !== running) return;
    if (BINARY.test(path)) continue;
    let text;
    try { text = await textOf(store, path); } catch { continue; }
    if (text.length > MAX_FILE) continue;
    const hits = findInText(text, matcher, MAX_MATCHES - total);
    if (hits.length) { found.push({ path, hits }); total += hits.length; }
    if (total >= MAX_MATCHES) { capped = true; break; }
    if (++step % 40 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (token !== running) return;
  searching = false;
  renderResults();
}

const runSoon = debounce(run, 280);

async function openHit(path, hit) {
  await app.openPath(path, { line: hit.line, col: hit.col });
  app.editor.setSelection(new app.monaco.Range(hit.line, hit.col, hit.line, hit.col + hit.length));
}

async function replaceAll(only = null) {
  const store = app.store;
  const matcher = buildMatcher(options);
  if (!store || !matcher || matcher instanceof Error || !found.length) return;
  const files = only ? found.filter((file) => file.path === only) : found;
  const count = files.reduce((sum, file) => sum + file.hits.length, 0);
  const sure = await confirmBox('Reemplazar', `Se van a cambiar ${count} ${count === 1 ? 'aparición' : 'apariciones'} de «${options.query}» por «${options.replace}» en ${files.length} ${files.length === 1 ? 'archivo' : 'archivos'}.`, 'Reemplazar');
  if (!sure) return;
  let changed = 0, changedFiles = 0, unsaved = 0;
  for (const file of files) {
    try {
      const open = docOf(store, file.path);
      const before = await textOf(store, file.path);
      const result = replaceInText(before, matcher, options.replace, options.regex);
      if (!result.count || result.text === before) continue;
      if (open) {
        // En un archivo abierto el cambio se puede deshacer con Ctrl+Z, y queda sin guardar.
        open.model.pushEditOperations([], [{ range: open.model.getFullModelRange(), text: result.text }], () => null);
        if (store.kind === 'disk') unsaved++;
      } else await store.write(file.path, result.text);
      changed += result.count;
      changedFiles++;
    } catch (error) { toast(`No se pudo cambiar ${file.path}: ${error.message || error}`, 'bad'); }
  }
  toast(`${changed} ${changed === 1 ? 'cambio' : 'cambios'} en ${changedFiles} ${changedFiles === 1 ? 'archivo' : 'archivos'}.${unsaved ? ' Los que tenías abiertos quedan sin guardar: revísalos y guarda.' : ''}`, 'good', 5200);
  run();
}

// ---------- Vista ----------

function excerpt(hit) {
  const before = hit.text.slice(0, hit.at), match = hit.text.slice(hit.at, hit.at + hit.length), after = hit.text.slice(hit.at + hit.length);
  return [before, h('mark', { text: match }), after];
}

function renderResults() {
  const status = $('#search-status'), list = $('#search-results');
  if (!status || !list) return;
  clear(list);
  const replaceButton = $('#btn-replace-all');
  if (replaceButton) replaceButton.disabled = !found.length || searching;
  status.className = `search-status${problem ? ' bad' : ''}`;
  if (problem) status.textContent = problem;
  else if (!options.query) status.textContent = 'Escribe lo que buscas. Se mira en todos los archivos de la carpeta.';
  else if (searching) status.textContent = 'Buscando…';
  else if (!found.length) status.textContent = 'Nada coincide.';
  else status.textContent = `${capped ? 'Los primeros ' : ''}${total} ${total === 1 ? 'resultado' : 'resultados'} en ${found.length} ${found.length === 1 ? 'archivo' : 'archivos'}`;
  for (const file of found) {
    const slash = file.path.lastIndexOf('/');
    const closed = collapsed.has(file.path);
    const head = h('div', { class: 'search-file' },
      h('button', { class: 'search-file-name', type: 'button', 'aria-expanded': String(!closed), onclick: () => { if (closed) collapsed.delete(file.path); else collapsed.add(file.path); renderResults(); } },
        h('span', { class: `twist${closed ? '' : ' open'}` }, icon('chevron', 13)),
        h('strong', { text: file.path.slice(slash + 1) }), slash > 0 ? h('span', { class: 'search-dir', text: file.path.slice(0, slash) }) : null),
      h('span', { class: 'count', text: String(file.hits.length) }),
      h('button', { class: 'btn icon small ghost', type: 'button', title: 'Reemplazar en este archivo', 'aria-label': `Reemplazar en ${file.path}`, onclick: () => replaceAll(file.path) }, icon('refresh', 13)));
    list.append(head);
    if (closed) continue;
    for (const hit of file.hits) {
      list.append(h('button', { class: 'search-hit', type: 'button', title: `${file.path}:${hit.line}`, onclick: () => openHit(file.path, hit) },
        h('span', { class: 'search-line', text: String(hit.line) }), h('span', { class: 'search-text' }, excerpt(hit))));
    }
  }
}

function toggleButton(id, label, title, key) {
  const button = h('button', { class: 'btn small ghost search-toggle', type: 'button', id, title, 'aria-label': title, 'aria-pressed': String(options[key]), text: label });
  button.addEventListener('click', () => {
    options[key] = !options[key];
    button.setAttribute('aria-pressed', String(options[key]));
    run();
  });
  return button;
}

function render() {
  const view = clear($('#view-search'));
  const query = h('input', { type: 'text', id: 'search-query', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Buscar', placeholder: 'Buscar en los archivos', value: options.query });
  const replace = h('input', { type: 'text', id: 'search-replace', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Reemplazar por', placeholder: 'Reemplazar por', value: options.replace });
  query.addEventListener('input', () => { options.query = query.value; runSoon(); });
  query.addEventListener('keydown', (event) => { if (event.key === 'Enter') run(); });
  replace.addEventListener('input', () => { options.replace = replace.value; });
  const all = h('button', { class: 'btn small ghost', type: 'button', id: 'btn-replace-all', onclick: () => replaceAll() }, 'Reemplazar todo');
  all.disabled = true;
  view.append(
    h('div', { class: 'pane-head' }, h('h2', { class: 'pane-title', text: 'Buscar' })),
    h('div', { class: 'search-form' },
      h('div', { class: 'search-row' }, query,
        toggleButton('search-case', 'Aa', 'Distinguir mayúsculas de minúsculas', 'caseSensitive'),
        toggleButton('search-word', 'ab', 'Solo palabras completas', 'wholeWord'),
        toggleButton('search-regex', '.*', 'Expresión regular', 'regex')),
      h('div', { class: 'search-row' }, replace, all),
      h('div', { class: 'search-status', id: 'search-status' })),
    h('div', { class: 'pane-scroll', id: 'search-results' }));
  renderResults();
}

/** Abre la vista con lo que haya seleccionado en el editor. */
function show() {
  const editor = app.editor;
  const selection = editor?.getModel() && !editor.getSelection().isEmpty() ? editor.getModel().getValueInRange(editor.getSelection()) : '';
  app.showSide('search');
  const input = $('#search-query');
  if (selection && !selection.includes('\n') && selection.length < 200) {
    options.query = selection;
    input.value = selection;
    run();
  }
  input.focus();
  input.select();
}

export function initSearch() {
  render();
  app.showSearch = show;
  app.on('store', () => { running++; found = []; total = 0; searching = false; collapsed.clear(); renderResults(); if (options.query) runSoon(); });
}
