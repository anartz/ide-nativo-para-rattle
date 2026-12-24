// Explorador de archivos, selector de carpetas propio y búsqueda rápida de archivos.
import { app, persist } from './app.js';
import { $, h, clear, icon, toast, modal, promptBox } from './ui.js';
import { env, hasFs, loadHome, joinPath, parentPath, crumbs, listDistros, isWindows, trimEnd } from './desktop.js';
import { languageFor } from './theme.js';

const cache = new Map(); // carpeta → entradas
let treeRoot;

const iconClass = (name) => {
  const lang = languageFor(name);
  return lang === 'rattle' ? 'rt' : lang === 'antt' ? 'antt' : '';
};

async function entriesOf(dir) {
  if (cache.has(dir)) return cache.get(dir);
  const list = await app.store.list(dir);
  cache.set(dir, list);
  return list;
}

async function renderDir(dir, depth, into) {
  let entries;
  try { entries = await entriesOf(dir); } catch (error) {
    into.append(h('li', { class: 'quiet', text: `No se puede leer: ${error.message || error}` }));
    return;
  }
  if (!entries.length && depth === 0) into.append(h('li', { class: 'quiet', text: 'Carpeta vacía' }));
  for (const entry of entries) {
    const li = h('li');
    if (entry.dir) {
      const open = app.expanded.has(entry.path);
      const row = h('button', {
        class: 'row dir', type: 'button', style: `--depth:${depth}`, 'aria-expanded': String(open), title: entry.path,
        dataset: { path: entry.path },
        onclick: async () => {
          if (app.expanded.has(entry.path)) app.expanded.delete(entry.path); else app.expanded.add(entry.path);
          persist();
          await renderTree();
        },
      }, h('span', { class: 'twist' }, icon('chevron', 12)), h('span', { class: 'ficon' }, icon(open ? 'folderOpen' : 'folder', 16)), h('span', { class: 'fname', text: entry.name }));
      li.append(row);
      if (open) {
        const ul = h('ul');
        li.append(ul);
        await renderDir(entry.path, depth + 1, ul);
      }
    } else {
      const active = app.doc && app.doc.store === app.store && app.doc.path === entry.path;
      li.append(h('button', {
        class: `row file${active ? ' active' : ''}`, type: 'button', style: `--depth:${depth}`, title: entry.path,
        dataset: { path: entry.path },
        onclick: () => app.openPath(entry.path),
      }, h('span', { class: 'twist' }), h('span', { class: `ficon ${iconClass(entry.name)}` }, icon('file', 16)), h('span', { class: 'fname', text: entry.name })));
    }
    into.append(li);
  }
}

let rendering = Promise.resolve();
function renderTree() {
  rendering = rendering.then(async () => {
    if (!app.store || !treeRoot) return;
    const fresh = h('ul', { class: 'tree', role: 'tree' });
    await renderDir('', 0, fresh);
    treeRoot.replaceWith(fresh);
    treeRoot = fresh;
  }).catch((error) => console.error(error));
  return rendering;
}

function markActive() {
  for (const row of treeRoot.querySelectorAll('.row.file')) {
    row.classList.toggle('active', !!app.doc && app.doc.store === app.store && app.doc.path === row.dataset.path);
  }
}

async function newFile() {
  if (!app.store) return;
  const here = app.doc && app.doc.store === app.store && app.doc.path.includes('/') ? `${app.doc.path.slice(0, app.doc.path.lastIndexOf('/'))}/` : '';
  const path = await promptBox('Nuevo archivo', 'Ruta dentro de la carpeta (por ejemplo src/lib.rt)', `${here}nuevo.rt`, 'Crear');
  if (!path) return;
  const clean = path.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/');
  if (!clean || clean.endsWith('/') || clean.split('/').includes('..')) { toast('Esa ruta no vale: tiene que ser un archivo dentro de la carpeta', 'bad'); return; }
  try {
    if (await app.store.exists(clean)) { toast(`Ya existe ${clean}`, 'bad'); return; }
    if (app.store.create) await app.store.create(clean, '');
    else await app.store.write(clean, '');
  } catch (error) { toast(`No se pudo crear: ${error.message || error}`, 'bad'); return; }
  const parts = clean.split('/');
  for (let k = 1; k < parts.length; k++) app.expanded.add(parts.slice(0, k).join('/'));
  cache.clear();
  await renderTree();
  await app.openPath(clean);
  app.fileIndex = [...new Set([...app.fileIndex, clean])];
}

function renderHead() {
  const view = $('#view-explorer');
  clear(view);
  const disk = app.store?.kind === 'disk';
  view.append(
    h('div', { class: 'pane-head' },
      h('h2', { class: 'pane-title', text: disk ? app.store.label : 'Ejemplos de Rattle' }),
      h('button', { class: 'btn icon small ghost', type: 'button', id: 'btn-new-file', title: 'Nuevo archivo', 'aria-label': 'Nuevo archivo', onclick: newFile }, icon('plus', 15)),
      h('button', { class: 'btn icon small ghost', type: 'button', id: 'btn-refresh', title: 'Volver a leer la carpeta', 'aria-label': 'Volver a leer la carpeta', onclick: () => { cache.clear(); renderTree(); } }, icon('refresh', 15))),
  );
  const scroll = h('div', { class: 'pane-scroll' });
  treeRoot = h('ul', { class: 'tree', role: 'tree' });
  scroll.append(treeRoot);
  scroll.append(h('button', { class: 'btn small ghost new-project', type: 'button', id: 'btn-new-project', title: 'Crea un crate entero: BUILD.bazel, código, specs y pruebas', onclick: () => app.newProject?.() }, icon('folderPlus', 15), 'Nuevo proyecto'));
  const note = h('div', { class: 'note', id: 'explorer-note' });
  scroll.append(note);
  view.append(scroll);
  renderNote();
}

function renderNote() {
  const note = $('#explorer-note');
  if (!note) return;
  clear(note);
  if (app.store?.kind === 'disk') {
    note.append('Carpeta de tu disco. ', h('strong', { text: 'Ctrl+S' }), ' guarda el archivo.',
      h('div', {}, h('button', { class: 'btn small ghost', type: 'button', id: 'btn-back-examples', onclick: () => app.setStore(app.examples) }, icon('book', 14), 'Ver los ejemplos')));
  } else if (hasFs()) {
    note.append('Estos ejemplos viven en memoria. Abre una carpeta para trabajar con tus archivos.',
      h('div', {}, h('button', { class: 'btn small green', type: 'button', id: 'btn-note-open', onclick: () => app.openFolderFlow() }, icon('folderOpen', 14), 'Abrir carpeta')));
    if (app.settings.recents.length) {
      const list = h('div', { class: 'shortcuts', style: 'margin-top:8px' });
      for (const root of app.settings.recents.slice(0, 4)) {
        list.append(h('button', { class: 'btn small ghost', type: 'button', title: root, onclick: async () => { if (await app.ensureAccess()) app.openFolder(root); } }, icon('folder', 14), root.split(/[\\/]/).filter(Boolean).pop() || root));
      }
      note.append(list);
    }
  } else {
    note.append(h('strong', { text: 'Modo navegador. ' }), 'Tus cambios se guardan en este navegador. Instalado como app, abre carpetas de tu disco, compila y tiene terminal.',
      h('div', {}, h('button', { class: 'btn small ghost', type: 'button', id: 'btn-note-install', onclick: () => app.showInstallHelp() }, icon('monitor', 14), 'Cómo instalarlo')));
  }
}

export function initExplorer() {
  app.on('store', () => { cache.clear(); renderHead(); renderTree(); });
  app.on('tree', () => { cache.clear(); renderTree(); });
  app.on('active', () => { if (treeRoot) markActive(); });
  app.on('desktop', renderNote);
  app.refreshTree = () => { cache.clear(); return renderTree(); };
}

// ---------- Selector de carpeta o archivo (solo en la app de escritorio) ----------

export async function pickPath({ mode = 'folder' } = {}) {
  const fs = env.desktop.fs;
  const home = await loadHome();
  let current = app.store?.kind === 'disk' ? app.store.root : (app.settings.lastFolder ? parentPath(app.settings.lastFolder) : home);
  let listEl, crumbEl, input, shortcutEl;

  const go = async (path, close) => {
    const target = trimEnd(path.trim());
    if (!target) return;
    let info;
    try { info = await fs.stat(target); } catch (error) { toast(`No existe o no se puede leer: ${target}`, 'bad'); return; }
    if (!info.isDirectory) {
      if (mode === 'file') close(target); else toast('Eso es un archivo: elige una carpeta', 'bad');
      return;
    }
    current = target;
    input.value = current;
    clear(crumbEl);
    for (const part of crumbs(current)) crumbEl.append(h('button', { type: 'button', onclick: () => go(part.path, close) }, part.label), h('span', { class: 'o-dim', text: '›' }));
    crumbEl.lastChild?.remove();
    clear(listEl);
    listEl.append(h('div', { class: 'quiet', text: 'Leyendo…' }));
    let entries;
    try { entries = await fs.readdir(current); } catch (error) {
      clear(listEl).append(h('div', { class: 'quiet', text: `No se puede leer: ${error.message || error}` }));
      return;
    }
    clear(listEl);
    const up = parentPath(current);
    if (up !== current) listEl.append(h('button', { class: 'row dir', type: 'button', onclick: () => go(up, close) }, h('span', { class: 'ficon' }, icon('up', 16)), h('span', { class: 'fname', text: '..' })));
    const sorted = entries
      .filter((e) => e.isDirectory || e.isSymbolicLink || (mode === 'file' && e.isFile))
      .sort((a, b) => (a.isFile === b.isFile ? a.name.localeCompare(b.name, 'es', { numeric: true }) : a.isFile ? 1 : -1));
    for (const entry of sorted.slice(0, 600)) {
      const full = joinPath(current, entry.name);
      const isFile = entry.isFile;
      listEl.append(h('button', {
        class: `row ${isFile ? 'file' : 'dir'}`, type: 'button', title: full,
        onclick: () => (isFile ? close(full) : go(full, close)),
      }, h('span', { class: `ficon ${isFile ? iconClass(entry.name) : ''}` }, icon(isFile ? 'file' : 'folder', 16)), h('span', { class: 'fname', text: entry.name })));
    }
    if (!sorted.length) listEl.append(h('div', { class: 'quiet', text: mode === 'file' ? 'Aquí no hay nada' : 'Aquí no hay subcarpetas' }));
  };

  return modal({
    title: mode === 'file' ? 'Abrir archivo' : 'Abrir carpeta',
    build: (body, close) => {
      shortcutEl = h('div', { class: 'shortcuts' });
      const add = (label, path, iconName = 'folder') => shortcutEl.append(h('button', { class: 'btn small ghost', type: 'button', title: path, onclick: () => go(path, close) }, icon(iconName, 14), label));
      if (home) add('Inicio', home, 'home');
      for (const root of app.settings.recents.slice(0, 4)) add(root.split(/[\\/]/).filter(Boolean).pop() || root, root);
      if (isWindows()) {
        listDistros().then((distros) => { for (const name of distros) add(`WSL · ${name}`, `\\\\wsl.localhost\\${name}\\home`, 'terminal'); });
        for (const letter of ['C', 'D', 'E']) fs.exists(`${letter}:\\`).then((ok) => { if (ok) add(`${letter}:`, `${letter}:\\`, 'monitor'); }).catch(() => {});
      }
      input = h('input', { type: 'text', class: 'input', id: 'picker-path', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Ruta', placeholder: 'Pega aquí una ruta y pulsa Intro' });
      input.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); go(input.value, close); } });
      crumbEl = h('div', { class: 'crumbs' });
      listEl = h('div', { class: 'picker-list', id: 'picker-list' });
      body.append(shortcutEl, h('div', { class: 'field', style: 'margin-bottom:8px' }, input), crumbEl, listEl);
      go(current || home || '/', close);
    },
    actions: mode === 'folder'
      ? [{ label: 'Cancelar', value: undefined }, { label: 'Abrir esta carpeta', kind: 'green', id: 'picker-ok', run: (close) => close(current) }]
      : [{ label: 'Cancelar', value: undefined }],
  });
}

// ---------- Ir a un archivo ----------

function score(path, query) {
  const lower = path.toLowerCase();
  const name = lower.slice(lower.lastIndexOf('/') + 1);
  if (!query) return 1;
  if (name.startsWith(query)) return 1000 - path.length;
  if (name.includes(query)) return 800 - path.length;
  if (lower.includes(query)) return 600 - path.length;
  let at = 0;
  for (const ch of query) { at = lower.indexOf(ch, at); if (at < 0) return -1; at++; }
  return 200 - path.length;
}

export function quickOpen() {
  if (!app.store) return;
  let selected = 0, shown = [], listEl, input;
  const draw = () => {
    const query = input.value.trim().toLowerCase();
    shown = app.fileIndex.map((path) => [score(path, query), path]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1])).slice(0, 60).map(([, path]) => path);
    selected = Math.min(selected, Math.max(0, shown.length - 1));
    clear(listEl);
    if (!shown.length) listEl.append(h('div', { class: 'quiet', text: app.fileIndex.length ? 'Ningún archivo coincide' : 'Todavía estoy leyendo la carpeta…' }));
    shown.forEach((path, k) => {
      const slash = path.lastIndexOf('/');
      listEl.append(h('button', {
        class: `row file${k === selected ? ' active' : ''}`, type: 'button', dataset: { k: String(k) },
      }, h('span', { class: `ficon ${iconClass(path)}` }, icon('file', 16)), h('span', { class: 'fname', text: path.slice(slash + 1) }), h('span', { class: 'fdir', text: slash > 0 ? path.slice(0, slash) : '' })));
    });
    listEl.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  };
  modal({
    className: 'palette',
    build: (body, close) => {
      body.style.padding = '0';
      input = h('input', { type: 'text', id: 'quick-input', placeholder: 'Ir a un archivo…', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Ir a un archivo' });
      listEl = h('div', { class: 'picker-list' });
      input.addEventListener('input', () => { selected = 0; draw(); });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown') { event.preventDefault(); selected = Math.min(shown.length - 1, selected + 1); draw(); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); selected = Math.max(0, selected - 1); draw(); }
        else if (event.key === 'Enter') { event.preventDefault(); if (shown[selected]) close(shown[selected]); }
      });
      listEl.addEventListener('click', (event) => { const row = event.target.closest('.row'); if (row) close(shown[Number(row.dataset.k)]); });
      body.append(input, listEl);
      draw();
    },
  }).then((path) => { if (path) app.openPath(path); else app.editor?.focus(); });
}
