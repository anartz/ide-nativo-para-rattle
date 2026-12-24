// Rattle IDE: arranque, editor, pestañas, guardado y atajos.
import { app, loadSaved, persist, snapshot } from './app.js';
import { $, h, clear, icon, setButton, toast, debounce, modal } from './ui.js';
import { env, initDesktop, hasFs, drawIcon, BRAND_SVG, accessState, requestAccess, parentPath, baseName } from './desktop.js';
import { MemoryStore, DiskStore } from './store.js';
import { registerRattle, SYMBOLS } from './lang-rattle.js';
import { registerAntt } from './lang-antt.js';
import { defineTheme, languageFor, LANGUAGE_LABEL } from './theme.js';
import { analyze } from './analyze.js';
import { initExplorer, pickPath, quickOpen } from './explorer.js';
import { initRight } from './contracts.js';
import { initBottom } from './bottom.js';
import { initTools } from './tools.js';
import { initGuide } from './guide.js';
import { initClaude } from './claude.js';
import { initLsp } from './lsp.js';
import { initComplete } from './complete.js';
import { initDebug } from './debug.js';
import { initSearch } from './search.js';
import { initProject } from './project.js';
import { initExplain } from './explain.js';
import { initSetup } from './setup.js';

const MONACO = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min';
const DOWNLOADABLE = new Set(['txt', 'json', 'md', 'csv', 'html', 'svg']);
const bootTime = performance.now();
const message = (error) => String(error?.message || error);

// ---------- Monaco ----------

function loadMonaco() {
  return new Promise((resolve, reject) => {
    if (!window.require?.config) { reject(new Error('El editor no se pudo descargar')); return; }
    window.MonacoEnvironment = {
      getWorkerUrl: () => URL.createObjectURL(new Blob(
        [`self.MonacoEnvironment={baseUrl:'${MONACO}/'};importScripts('${MONACO}/vs/base/worker/workerMain.js');`],
        { type: 'text/javascript' },
      )),
    };
    window.require.config({ paths: { vs: `${MONACO}/vs` }, 'vs/nls': { availableLanguages: { '*': 'es' } } });
    window.require(['vs/editor/editor.main'], () => resolve(window.monaco), reject);
  });
}

function setupEditor(monaco) {
  app.monaco = monaco;
  defineTheme(monaco);
  registerRattle(monaco);
  registerAntt(monaco);
  const host = h('div', { class: 'monaco-host' });
  $('#editor-host').append(host);
  $('#editor-loading').remove();
  const editor = monaco.editor.create(host, {
    model: null,
    theme: 'aoratos',
    automaticLayout: true,
    fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-code').trim(),
    fontSize: app.settings.fontSize,
    lineHeight: Math.round(app.settings.fontSize * 1.58),
    fontLigatures: false,
    minimap: { enabled: app.settings.minimap },
    wordWrap: app.settings.wordWrap ? 'on' : 'off',
    padding: { top: 12, bottom: 12 },
    smoothScrolling: true,
    cursorBlinking: 'smooth',
    cursorSmoothCaretAnimation: 'on',
    renderLineHighlight: 'all',
    roundedSelection: true,
    scrollBeyondLastLine: false,
    lineNumbersMinChars: 4,
    lineDecorationsWidth: 14,
    tabSize: 4,
    insertSpaces: true,
    bracketPairColorization: { enabled: true },
    guides: { bracketPairs: 'active', indentation: true },
    stickyScroll: { enabled: true },
    'semanticHighlighting.enabled': app.settings.semantic !== false,
    autoIndent: 'full',
    formatOnPaste: false,
    // Los contratos se escriben con ≡, ×, → y λ: no son caracteres sospechosos.
    unicodeHighlight: { ambiguousCharacters: false, invisibleCharacters: false, nonBasicASCII: false },
    scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
    suggest: { showWords: true, snippetsPreventQuickSuggestions: false },
    quickSuggestions: { other: true, comments: false, strings: false },
  });
  app.editor = editor;
  app.marks = editor.createDecorationsCollection([]);
  app.flash = editor.createDecorationsCollection([]);

  editor.onDidChangeCursorPosition(() => { updateCurrentFn(); renderStatus(); });
  editor.onDidChangeModel(() => renderStatus());

  const action = (id, label, keybindings, run) => editor.addAction({ id, label, keybindings, run });
  const { KeyMod, KeyCode } = monaco;
  action('rattle.save', 'Rattle IDE: guardar el archivo', [KeyMod.CtrlCmd | KeyCode.KeyS], () => saveDoc());
  action('rattle.quickOpen', 'Rattle IDE: ir a un archivo', [KeyMod.CtrlCmd | KeyCode.KeyP], () => quickOpen());
  action('rattle.check', 'Rattle IDE: comprobar el crate', [KeyCode.F5], () => app.emit('check'));
  action('rattle.toggleSide', 'Rattle IDE: mostrar u ocultar el panel izquierdo', [KeyMod.CtrlCmd | KeyCode.KeyB], () => toggleLayout('noSide'));
  action('rattle.toggleBottom', 'Rattle IDE: mostrar u ocultar el panel inferior', [KeyMod.CtrlCmd | KeyCode.KeyJ], () => toggleLayout('noBottom'));
  action('rattle.closeTab', 'Rattle IDE: cerrar la pestaña', [KeyMod.Alt | KeyCode.KeyW], () => app.active && closeDoc(app.active));

  // «Ir a la definición» hacia otro archivo: lo abre en una pestaña propia.
  monaco.editor.registerEditorOpener({
    openCodeEditor(_source, resource, selectionOrPosition) {
      const line = selectionOrPosition?.startLineNumber || selectionOrPosition?.lineNumber;
      const col = selectionOrPosition?.startColumn || selectionOrPosition?.column;
      return app.openUri(resource, line, col);
    },
  });
}

// ---------- Documentos ----------

const docKey = (store, path) => `${store.id}|${path}`;

async function openPath(path, { store = app.store, line, col, quiet = false } = {}) {
  if (!store || !app.monaco) return null;
  const key = docKey(store, path);
  let doc = app.docs.get(key);
  if (!doc) {
    let text;
    try { text = await store.read(path); } catch (error) {
      if (!quiet) toast(`No se pudo abrir ${path}: ${message(error)}`, 'bad');
      return null;
    }
    const name = path.split('/').pop();
    const lang = languageFor(name);
    const uri = app.monaco.Uri.parse(store.uri(path));
    let model = app.monaco.editor.getModel(uri);
    if (model) model.setValue(text); else model = app.monaco.editor.createModel(text, lang, uri);
    model.setEOL(app.monaco.editor.EndOfLineSequence.LF);
    doc = { key, store, path, name, lang, model, dirty: false, savedId: model.getAlternativeVersionId(), viewState: null };
    const draft = app.saved.sessions?.[store.id]?.drafts?.[path];
    if (store.kind === 'disk' && typeof draft === 'string' && draft !== text) {
      model.setValue(draft);
      doc.dirty = true;
    }
    model.onDidChangeContent(() => onDocChanged(doc));
    app.docs.set(key, doc);
    app.order.push(key);
    app.emit('docOpen', doc);
  }
  activate(key);
  if (line) reveal(line, col);
  else if (!quiet) app.editor.focus();
  return doc;
}

function activate(key) {
  const doc = app.docs.get(key);
  if (!doc) return;
  const current = app.doc;
  if (current && current !== doc) current.viewState = app.editor.saveViewState();
  app.active = key;
  if (app.editor.getModel() !== doc.model) {
    app.editor.setModel(doc.model);
    if (doc.viewState) app.editor.restoreViewState(doc.viewState);
  }
  $('#empty-state').hidden = true;
  renderTabs();
  renderSymbols();
  runAnalysis();
  renderStatus();
  app.emit('active', doc);
  persist();
}

function reveal(line, col = 1, flash = true) {
  const model = app.editor.getModel();
  if (!model) return;
  const safeLine = Math.min(Math.max(1, line), model.getLineCount());
  app.editor.setPosition({ lineNumber: safeLine, column: Math.max(1, col) });
  app.editor.revealLineInCenterIfOutsideViewport(safeLine);
  app.editor.focus();
  if (flash) {
    app.flash.set([{ range: new app.monaco.Range(safeLine, 1, safeLine, 1), options: { isWholeLine: true, className: 'fn-flash' } }]);
    setTimeout(() => app.flash.clear(), 900);
  }
}

function onDocChanged(doc) {
  const wasDirty = doc.dirty;
  if (doc.store.kind === 'disk') doc.dirty = doc.model.getAlternativeVersionId() !== doc.savedId;
  else writeThrough(doc);
  if (wasDirty !== doc.dirty) renderTabs();
  if (doc === app.doc) scheduleAnalysis();
  app.emit('docChange', doc);
  persist();
}

// En el navegador no hay «guardar»: cada cambio queda en el espacio en memoria y en este navegador.
const writeThrough = (doc) => { doc.store.write(doc.path, doc.model.getValue()); };

async function saveDoc(doc = app.doc) {
  if (!doc) return false;
  if (doc.store.kind !== 'disk') return exportDoc(doc);
  try {
    await doc.store.write(doc.path, doc.model.getValue());
    doc.savedId = doc.model.getAlternativeVersionId();
    doc.dirty = false;
    renderTabs();
    persist();
    flashStatus(`Guardado ${doc.name}`);
    app.emit('saved', doc);
    return true;
  } catch (error) {
    toast(`No se pudo guardar ${doc.name}: ${message(error)}`, 'bad', 7000);
    return false;
  }
}

async function exportDoc(doc) {
  const text = doc.model.getValue();
  if (!app.downloads) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Aquí no se pueden descargar archivos: he copiado el contenido al portapapeles.', 'good');
    } catch { toast('Tus cambios ya están guardados en este navegador. Para llevarlos al disco, instala la app.', ''); }
    return false;
  }
  const ext = doc.name.includes('.') ? doc.name.split('.').pop().toLowerCase() : '';
  // La plataforma solo deja descargar ciertos tipos: los .rt y .antt salen con .txt añadido.
  const filename = DOWNLOADABLE.has(ext) ? doc.name : `${doc.name}.txt`;
  try {
    await app.downloads.save({ filename, data: text || '\n' });
    if (filename !== doc.name) toast(`Descargado como ${filename}: quita el «.txt» del nombre al guardarlo.`, 'good', 7000);
    return true;
  } catch (error) {
    if (error?.code !== 'declined') toast(`No se pudo descargar: ${error?.code || message(error)}`, 'bad');
    return false;
  }
}

async function closeDoc(key, { force = false } = {}) {
  const doc = app.docs.get(key);
  if (!doc) return true;
  if (doc.dirty && !force) {
    const choice = await modal({
      title: `¿Guardar ${doc.name}?`,
      build: (body) => body.append(h('p', { text: 'Tiene cambios sin guardar. Si lo cierras sin guardar, se pierden.' })),
      actions: [
        { label: 'Cancelar', value: 'cancel' },
        { label: 'Cerrar sin guardar', kind: 'danger', value: 'discard', id: 'dlg-discard' },
        { label: 'Guardar y cerrar', kind: 'green', value: 'save', id: 'dlg-ok' },
      ],
    });
    if (choice === 'save') { if (!(await saveDoc(doc))) return false; }
    else if (choice !== 'discard') return false;
  }
  const at = app.order.indexOf(key);
  app.order.splice(at, 1);
  app.docs.delete(key);
  app.problems.local.delete(key);
  app.emit('docClose', doc);
  if (app.active === key) {
    app.active = null;
    const next = app.order[Math.min(at, app.order.length - 1)];
    if (next) activate(next);
    else {
      app.editor.setModel(null);
      app.analysis = null;
      app.currentFn = null;
      $('#empty-state').hidden = false;
      renderTabs();
      renderSymbols();
      renderStatus();
      app.emit('active', null);
      app.emit('analysis');
    }
  } else renderTabs();
  doc.model.dispose();
  app.emit('problems');
  persist();
  return true;
}

async function closeAll() {
  for (const key of [...app.order]) {
    if (!(await closeDoc(key))) return false;
  }
  return true;
}

// ---------- Análisis ----------

const scheduleAnalysis = debounce(() => runAnalysis(), 220);

function runAnalysis() {
  const doc = app.doc;
  const monaco = app.monaco;
  if (!doc || doc.lang !== 'rattle') {
    app.analysis = null;
    app.currentFn = null;
    app.marks.clear();
    app.emit('analysis');
    app.emit('problems');
    return;
  }
  const result = analyze(doc.model.getValue());
  app.analysis = result;
  monaco.editor.setModelMarkers(doc.model, 'local', result.problems.map((p) => ({
    severity: p.severity === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
    message: p.message, source: 'Rattle IDE',
    startLineNumber: p.line, startColumn: p.col, endLineNumber: p.endLine, endColumn: p.endCol,
  })));
  app.problems.local.set(doc.key, result.problems.map((p) => ({ ...p, key: doc.key, path: doc.path, name: doc.name })));
  renderMarks();
  updateCurrentFn(true);
  app.emit('analysis');
  app.emit('problems');
}

function renderMarks() {
  if (!app.analysis || !app.settings.gutterMarks) { app.marks.clear(); return; }
  const lines = app.doc.model.getLineCount();
  app.marks.set(app.analysis.functions.map((f) => ({
    range: new app.monaco.Range(Math.min(f.line, lines), 1, Math.min(Math.max(f.endLine, f.line), lines), 1),
    options: { linesDecorationsClassName: `gutter-mark-${f.status}` },
  })));
}

function updateCurrentFn(force = false) {
  const position = app.editor?.getPosition();
  let found = null;
  if (app.analysis && position) {
    for (const f of app.analysis.functions) {
      if (f.startLine <= position.lineNumber && position.lineNumber <= f.endLine && (!found || f.startLine >= found.startLine)) found = f;
    }
  }
  if (found !== app.currentFn || force) {
    app.currentFn = found;
    app.emit('cursor');
  }
}

// ---------- Espacio de trabajo ----------

async function setStore(store) {
  if (app.store && app.store !== store && !(await closeAll())) return false;
  app.store = store;
  const session = app.saved.sessions?.[store.id];
  app.expanded = new Set(session?.expanded || (store.kind === 'memory' ? ['contratos', 'contratos/src', 'contratos/specs', 'contratos/proofs'] : []));
  app.fileIndex = [];
  app.problems.build = [];
  app.emit('store', store);
  const tabs = session?.tabs?.length ? session.tabs : (store.kind === 'memory' ? ['contratos/src/lib.rt'] : []);
  for (const path of tabs) await openPath(path, { store, quiet: true });
  const active = session?.active && app.docs.get(docKey(store, session.active));
  if (active) activate(active.key);
  if (!app.order.length) {
    $('#empty-state').hidden = false;
    renderTabs();
    renderSymbols();
    app.emit('active', null);
    app.emit('analysis');
  }
  renderStatus();
  renderWorkspacePill();
  store.walk().then((list) => { if (app.store === store) { app.fileIndex = list; app.emit('index'); } }).catch(() => {});
  persist();
  return true;
}

async function openFolder(root) {
  const store = new DiskStore(root);
  try { await store.list(''); } catch (error) {
    toast(`No se pudo abrir ${root}: ${message(error)}`, 'bad', 7000);
    return false;
  }
  app.settings.lastFolder = root;
  app.settings.recents = [root, ...app.settings.recents.filter((r) => r !== root)].slice(0, 8);
  return setStore(store);
}

async function ensureAccess() {
  if (!hasFs()) { app.showInstallHelp(); return false; }
  const state = await requestAccess();
  if (state === 'granted') return true;
  if (state === 'denied') {
    toast('El acceso a archivos está denegado para esta app. Actívalo en sus permisos.', 'bad', 7000);
    env.desktop.permissions.manage().catch(() => {});
  } else toast('Esta ventana no puede acceder a tus archivos ahora mismo. Inténtalo de nuevo en unos segundos.', 'bad', 7000);
  return false;
}

async function openFolderFlow() {
  if (!(await ensureAccess())) return;
  const root = await pickPath({ mode: 'folder' });
  if (root) await openFolder(root);
}

async function openFileFlow() {
  if (hasFs() && (await accessState()) === 'granted') {
    const file = await pickPath({ mode: 'file' });
    if (!file) return;
    const dir = parentPath(file);
    if (app.store?.kind !== 'disk' || app.store.root !== dir) { if (!(await openFolder(dir))) return; }
    await openPath(baseName(file));
    return;
  }
  $('#file-input').click();
}

async function addPickedFiles(files) {
  if (app.store !== app.examples && !(await setStore(app.examples))) return;
  let last = null;
  for (const file of files) {
    if (file.size > 3 * 1024 * 1024) { toast(`${file.name} pesa demasiado para abrirlo aquí`, 'bad'); continue; }
    const text = await file.text();
    if (text.includes('\u0000')) { toast(`${file.name} parece un archivo binario`, 'bad'); continue; }
    const path = `abiertos/${file.name}`;
    await app.examples.write(path, text);
    const existing = app.docs.get(docKey(app.examples, path));
    if (existing) existing.model.setValue(text);
    last = path;
  }
  app.expanded.add('abiertos');
  app.emit('tree');
  if (last) await openPath(last);
  persist();
}

/** Abre un recurso `file://` que no tiene por qué estar en la carpeta abierta. */
async function openUri(resource, line, col) {
  for (const doc of app.docs.values()) {
    if (doc.model.uri.toString() === resource.toString()) { activate(doc.key); if (line) reveal(line, col); return true; }
  }
  if (app.store?.kind === 'disk' && resource.scheme === 'file') {
    const rel = app.relativeFromUri?.(resource);
    if (rel != null) { await openPath(rel, { line, col }); return true; }
  }
  if (app.store?.kind === 'memory' && resource.scheme === 'inmemory') {
    const rel = decodeURIComponent(resource.path).replace(/^\//, '');
    if (app.store.files.has(rel)) { await openPath(rel, { line, col }); return true; }
  }
  return false;
}

// ---------- Interfaz fija ----------

function renderTabs() {
  const bar = clear($('#tabs'));
  const names = new Map();
  for (const key of app.order) {
    const doc = app.docs.get(key);
    names.set(doc.name, (names.get(doc.name) || 0) + 1);
  }
  for (const key of app.order) {
    const doc = app.docs.get(key);
    const selected = key === app.active;
    const dir = names.get(doc.name) > 1 ? doc.path.split('/').slice(-2, -1)[0] : '';
    const tab = h('div', {
      class: `tab${doc.dirty ? ' dirty' : ''}`, role: 'tab', tabindex: selected ? '0' : '-1', 'aria-selected': String(selected), title: doc.store.abs(doc.path),
      onclick: () => activate(key),
      onauxclick: (event) => { if (event.button === 1) closeDoc(key); },
      onkeydown: (event) => { if (event.key === 'Enter' || event.key === ' ') activate(key); },
    },
    h('span', { class: `ficon ${doc.lang === 'rattle' ? 'rt' : doc.lang}` }, icon('file', 15)),
    h('span', { class: 'tname', text: doc.name }),
    dir ? h('span', { class: 'tdir', text: dir }) : null,
    h('button', {
      class: 'tclose', type: 'button', title: doc.dirty ? 'Sin guardar: cerrar' : 'Cerrar', 'aria-label': `Cerrar ${doc.name}`,
      onclick: (event) => { event.stopPropagation(); closeDoc(key); },
    }, h('span', { class: 'dot' }), h('span', { class: 'x' }, icon('x', 13))));
    bar.append(tab);
    if (selected) queueMicrotask(() => tab.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
  bar.hidden = !app.order.length;
  renderSaveButton();
}

function renderSymbols() {
  const bar = $('#symbols');
  const lang = app.doc?.lang;
  bar.hidden = lang !== 'rattle' && lang !== 'antt';
  if (bar.childElementCount) return;
  bar.append(h('span', { class: 'symbols-label', text: 'Símbolos' }));
  for (const sym of SYMBOLS) {
    bar.append(h('button', {
      class: 'sym', type: 'button', title: `${sym.name} · escribe \\${sym.keys[0]}`, 'aria-label': sym.name,
      onclick: () => { app.editor.focus(); app.editor.trigger('symbols', 'type', { text: sym.ch }); },
    }, sym.ch));
  }
  bar.append(h('span', { class: 'symbols-hint' }, 'o escribe ', h('kbd', { text: '\\equiv' }), ' en el editor'));
}

function renderSaveButton() {
  const disk = app.doc?.store.kind === 'disk';
  setButton($('#btn-save'), disk ? 'save' : 'download', disk ? 'Guardar' : 'Descargar', disk ? 'Guardar (Ctrl+S)' : 'Descargar el archivo');
  $('#btn-save').disabled = !app.doc;
}

function renderWorkspacePill() {
  const pill = $('#workspace-pill');
  pill.textContent = app.store ? (app.store.kind === 'disk' ? app.store.root : app.store.label) : '';
  pill.title = app.store?.kind === 'disk' ? app.store.root : 'Ejemplos incluidos; tus cambios se guardan en este navegador';
}

let statusFlash = '';
let statusTimer = 0;
function flashStatus(text) {
  statusFlash = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { statusFlash = ''; renderStatus(); }, 2600);
  renderStatus();
}

function renderStatus() {
  const mode = clear($('#st-mode'));
  mode.append(h('span', { class: `dot${hasFs() ? '' : ' off'}` }));
  if (statusFlash) mode.append(statusFlash);
  else if (app.store?.kind === 'disk') mode.append(`App de escritorio · ${app.store.label}`);
  else mode.append(hasFs() ? 'App de escritorio · ejemplos en memoria' : 'Navegador · los cambios se guardan en este navegador');
  const position = app.editor?.getPosition();
  $('#st-pos').textContent = app.doc && position ? `Lín. ${position.lineNumber}, col. ${position.column}` : '';
  $('#st-lang').textContent = app.doc ? (LANGUAGE_LABEL[app.doc.lang] || app.doc.lang) : '';
}

// En una ventana estrecha los paneles laterales se pliegan solos. Ese plegado es pasajero:
// `auto` manda mientras dura y no se guarda; lo elegido con la ventana ancha queda en `app.layout`.
const auto = { noSide: null, noRight: null };
let widthState = null;
const hiddenNow = (flag) => auto[flag] ?? app.layout[flag];

function fitToWidth() {
  const width = document.documentElement.clientWidth;
  const state = width < 820 ? 'tiny' : width < 1040 ? 'narrow' : 'wide';
  if (state === widthState) return;
  widthState = state;
  auto.noRight = state === 'wide' ? null : true;
  auto.noSide = state === 'tiny' ? true : null;
  applyLayout();
  renderRail();
}

function applyLayout() {
  const root = document.documentElement.style;
  root.setProperty('--side-w', `${app.layout.side}px`);
  root.setProperty('--right-w', `${app.layout.right}px`);
  root.setProperty('--bottom-h', `${app.layout.bottom}px`);
  $('#shell').classList.toggle('no-side', !!hiddenNow('noSide'));
  $('#shell').classList.toggle('no-right', !!hiddenNow('noRight'));
  $('#center').classList.toggle('no-bottom', app.layout.noBottom);
  app.emit('layout');
}

function setHidden(flag, value) {
  if (flag in auto && auto[flag] !== null) auto[flag] = value; else app.layout[flag] = value;
}

function toggleLayout(flag, value) {
  setHidden(flag, value ?? !hiddenNow(flag));
  applyLayout();
  renderRail();
  persist();
}

function dragGutter(gutter, onMove) {
  gutter.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    gutter.setPointerCapture(event.pointerId);
    gutter.classList.add('dragging');
    const move = (e) => { onMove(e); applyLayout(); };
    const up = () => {
      gutter.classList.remove('dragging');
      gutter.removeEventListener('pointermove', move);
      gutter.removeEventListener('pointerup', up);
      persist();
    };
    gutter.addEventListener('pointermove', move);
    gutter.addEventListener('pointerup', up);
  });
}

const SIDE_VIEWS = [
  ['explorer', 'files', 'Explorador'],
  ['search', 'search', 'Buscar en los archivos (Ctrl+Mayús+F)'],
  ['guide', 'book', 'Guía de Rattle'],
  ['tools', 'tools', 'Compilar y herramientas'],
  ['settings', 'gear', 'Ajustes'],
];

function renderRail() {
  const rail = clear($('#rail'));
  for (const [id, iconName, label] of SIDE_VIEWS) {
    const on = !hiddenNow('noSide') && app.views.side === id;
    rail.append(h('button', {
      class: 'chip', type: 'button', id: `rail-${id}`, title: label, 'aria-label': label, 'aria-pressed': String(on),
      onclick: () => showSide(id, true),
    }, icon(iconName, 19)));
  }
  rail.append(h('span', { class: 'rail-spacer' }));
  rail.append(h('button', {
    class: 'chip', type: 'button', id: 'rail-bottom', title: 'Panel inferior (Ctrl+J)', 'aria-label': 'Panel inferior', 'aria-pressed': String(!app.layout.noBottom),
    onclick: () => toggleLayout('noBottom'),
  }, icon('panelBottom', 19)));
  rail.append(h('button', {
    class: 'chip', type: 'button', id: 'rail-right', title: 'Panel de contratos', 'aria-label': 'Panel de contratos', 'aria-pressed': String(!hiddenNow('noRight')),
    onclick: () => toggleLayout('noRight'),
  }, icon('panelRight', 19)));
}

function showSide(id, toggle = false, reveal = true) {
  if (toggle && !hiddenNow('noSide') && app.views.side === id) setHidden('noSide', true);
  else { app.views.side = id; if (reveal) setHidden('noSide', false); }
  for (const [view] of SIDE_VIEWS) $(`#view-${view}`).hidden = view !== app.views.side;
  applyLayout();
  renderRail();
  app.emit('side', app.views.side);
  persist();
}

function showInstallHelp() {
  modal({
    title: 'Instalar como app de escritorio',
    build: (body) => {
      body.append(
        h('p', { text: 'En el navegador, Rattle IDE edita los ejemplos y los archivos que le des, y lo guarda todo en este navegador.' }),
        h('p', { text: 'Instalado como app tiene ventana e icono propios y además abre carpetas de tu disco, guarda en ellas, compila con Bazel y trae una terminal.' }),
        h('p', {}, 'Para instalarlo, abre este artefacto en la ', h('strong', { text: 'app de escritorio de Claude' }), ' y elige ', h('strong', { text: 'Instalar como app' }), ' en su menú. Si aquí ves el botón «Instalar app», también vale.'),
      );
    },
    actions: [{ label: 'Entendido', kind: 'green', value: true }],
  });
}

function buildChrome() {
  $('#brand-mark').innerHTML = BRAND_SVG;
  setButton($('#btn-open-folder'), 'folderOpen', 'Abrir carpeta', 'Abrir una carpeta de tu disco');
  setButton($('#btn-open-file'), 'file', 'Abrir archivo', 'Abrir un archivo');
  setButton($('#btn-check'), 'shield', 'Comprobar', 'Comprobar el crate (F5)');
  renderSaveButton();
  $('#btn-open-folder').onclick = () => (hasFs() ? openFolderFlow() : showInstallHelp());
  $('#btn-open-file').onclick = openFileFlow;
  $('#btn-save').onclick = () => saveDoc();
  $('#btn-check').onclick = () => app.emit('check');
  $('#file-input').addEventListener('change', (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    if (files.length) addPickedFiles(files);
  });

  const empty = $('#empty-state');
  empty.append(
    h('h2', { text: 'Nada abierto' }),
    h('p', { text: 'Elige un archivo en el explorador, o pulsa Ctrl+P para buscarlo por nombre.' }),
    h('div', { class: 'empty-actions' },
      h('button', { class: 'btn green', type: 'button', id: 'empty-quick', onclick: () => quickOpen() }, icon('search', 16), 'Ir a un archivo'),
      h('button', { class: 'btn ghost', type: 'button', id: 'empty-examples', onclick: () => setStore(app.examples) }, icon('book', 16), 'Ver los ejemplos')),
  );

  dragGutter($('#gutter-side'), (e) => { app.layout.side = Math.round(Math.min(520, Math.max(180, e.clientX - $('#side').getBoundingClientRect().left))); });
  dragGutter($('#gutter-right'), (e) => { app.layout.right = Math.round(Math.min(620, Math.max(260, document.documentElement.clientWidth - 10 - e.clientX))); });
  dragGutter($('#gutter-bottom'), (e) => {
    const box = $('#center').getBoundingClientRect();
    app.layout.bottom = Math.round(Math.min(box.height - 120, Math.max(96, box.bottom - e.clientY)));
  });

  window.addEventListener('keydown', (event) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    let handled = true;
    if (mod && !event.altKey && key === 's') saveDoc();
    else if (mod && !event.altKey && !event.shiftKey && key === 'p') quickOpen();
    else if (mod && !event.altKey && key === 'o') (hasFs() ? openFolderFlow : openFileFlow)();
    else if (mod && !event.altKey && event.shiftKey && key === 'f') app.showSearch?.();
    else if (mod && !event.altKey && !event.shiftKey && key === 'b') toggleLayout('noSide');
    else if (mod && !event.altKey && !event.shiftKey && key === 'j') toggleLayout('noBottom');
    else if (event.key === 'F5') app.emit('check');
    else handled = false;
    // Se para aquí para que el editor no repita la misma orden con su propio atajo.
    if (handled) { event.preventDefault(); event.stopPropagation(); }
  }, true);

  // Al cerrar la pestaña del navegador con cambios en disco sin guardar.
  window.addEventListener('beforeunload', (event) => {
    if ([...app.docs.values()].some((doc) => doc.dirty)) event.preventDefault();
  });
}

// ---------- Escritorio ----------

async function onDesktop() {
  const desktop = env.desktop;
  renderStatus();
  app.emit('desktop');
  const install = desktop?.install;
  const button = $('#btn-install');
  if (hasFs()) {
    desktop.app?.dock?.setIcon(drawIcon()).catch(() => {});
    try {
      const { options } = await desktop.window.getOptions();
      // Siempre las mismas opciones: si cambiaran, la ventana se reconstruiría en cada carga.
      if (options?.minWidth !== 880) await desktop.window.setOptions({ width: 1380, height: 860, minWidth: 880, minHeight: 560, backgroundColor: '#0b110e' });
    } catch { /* la ventana se queda como está */ }
    const fresh = performance.now() - bootTime < 6000 && app.store === app.examples && ![...app.docs.values()].some((doc) => doc.dirty);
    if (fresh && app.settings.lastFolder && (await accessState()) === 'granted') await openFolder(app.settings.lastFolder);
    return;
  }
  // Fuera de la app: el icono se guarda para la instalación y se ofrece instalar.
  desktop?.app?.dock?.setIcon?.(drawIcon()).catch(() => {});
  if (!install) return;
  const offer = (state) => {
    if (state === 'available') {
      setButton(button, 'monitor', 'Instalar app', 'Instalar Rattle IDE como app de escritorio');
      button.hidden = false;
      button.onclick = () => install.request().then((result) => { if (result === 'installed') button.hidden = true; }).catch(() => {});
    } else if (state === 'installed' && install.open) {
      setButton(button, 'external', 'Abrir la app', 'Abrir Rattle IDE en su propia ventana');
      button.hidden = false;
      button.onclick = () => install.open().catch(() => {});
    } else button.hidden = true;
  };
  install.state().then(offer).catch(() => {});
}

// ---------- Arranque ----------

async function loadExamples() {
  const response = await fetch('examples/examples.json');
  const data = await response.json();
  const store = new MemoryStore('Ejemplos de Rattle', data.files);
  app.guideText = data.files.find((file) => file.path === 'docs/GUIDE.md')?.text || '';
  const leeme = [
    '# Ejemplos de Rattle',
    '',
    'Estos archivos vienen del repositorio de Rattle y están aquí sin cambios.',
    data.notice,
    'Texto de la licencia: https://www.apache.org/licenses/LICENSE-2.0',
    '',
    '| Carpeta | Origen en el repositorio | Qué enseña |',
    '|---|---|---|',
    '| `contratos/` | `rattle/tests/programs/separate/a` | Contratos, un tipo con modelo, y sus specs y pruebas en AnTT |',
    '| `hola/` | `rattle/tests/programs/hello` | El programa mínimo, en el dialecto Rust |',
    '| `banco/` | `rattle/tests/first_programs/bank` | Un programa sin contratos, demostrado seguro |',
    '| `cat/` | `rattle/tests/programs/cat` | Contratos sobre entrada y salida |',
    '',
    'Puedes editarlos: los cambios se guardan en este navegador.',
    'Para compilarlos hace falta el repositorio de Rattle en Linux x86-64 (mira «Compilar y herramientas»).',
    '',
  ].join('\n');
  store.files.set('LEEME.md', leeme);
  store.pristine = new Map(store.files);
  for (const [path, text] of Object.entries(app.saved.memory || {})) store.files.set(path, text);
  return store;
}

async function start(hot) {
  loadSaved(hot?.state);
  app.openPath = openPath;
  app.activate = activate;
  app.reveal = reveal;
  app.saveDoc = saveDoc;
  app.closeDoc = closeDoc;
  app.setStore = setStore;
  app.openFolder = openFolder;
  app.openFolderFlow = openFolderFlow;
  app.ensureAccess = ensureAccess;
  app.openUri = openUri;
  app.showSide = showSide;
  app.toggleLayout = toggleLayout;
  app.applyLayout = applyLayout;
  app.showInstallHelp = showInstallHelp;
  app.renderMarks = renderMarks;
  app.docKey = docKey;
  app.flashStatus = flashStatus;

  buildChrome();
  fitToWidth();
  window.addEventListener('resize', fitToWidth);
  applyLayout();
  renderRail();
  renderStatus();
  initExplorer();
  initRight();
  initBottom();
  initTools();
  initGuide();
  initClaude();
  showSide(SIDE_VIEWS.some(([id]) => id === app.views.side) ? app.views.side : 'explorer', false, false);

  let monaco;
  try {
    [monaco, app.examples] = await Promise.all([loadMonaco(), loadExamples()]);
  } catch (error) {
    $('#editor-loading').textContent = `No se pudo cargar el editor: ${message(error)}. Comprueba la conexión y recarga.`;
    return;
  }
  setupEditor(monaco);
  initLsp();
  initComplete();
  initDebug();
  initSearch();
  initProject();
  initExplain();
  initSetup();
  await setStore(app.examples);

  self.claude?.hot?.snapshot?.(() => ({ state: snapshot() }));
  initDesktop().then(onDesktop);
  Promise.resolve(self.claude?.use?.('downloads')).then((downloads) => { app.downloads = downloads || null; }).catch(() => {});
}

// Monaco cancela peticiones en curso al cerrar un archivo y deja promesas rechazadas con «Canceled»: no son fallos.
window.addEventListener('unhandledrejection', (event) => {
  if (event.reason?.name === 'Canceled' || event.reason?.message === 'Canceled') event.preventDefault();
});

const hot = self.claude?.hot;
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
