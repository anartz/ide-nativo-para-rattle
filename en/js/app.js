// Shared application state and a minimal event bus.

const STORAGE_KEY = 'rattle-ide:en:v1';

export const app = {
  monaco: null,
  editor: null,
  store: null,          // current workspace
  examples: null,       // MemoryStore holding the examples and loose files
  guideText: '',        // the official guide, as context for Claude
  docs: new Map(),      // key → open document
  order: [],            // tab order
  active: null,         // key of the active document
  expanded: new Set(),
  analysis: null,       // analysis of the active document, if it is Rattle
  currentFn: null,
  problems: { local: new Map(), build: [], lsp: new Map() },
  fileIndex: [],
  run: null,            // running process
  crate: null,          // crate of the active document
  views: { side: 'explorer', right: 'contracts', bottom: 'problems' },
  layout: { side: 264, right: 348, bottom: 208, noSide: false, noRight: false, noBottom: false },
  settings: {
    fontSize: 13.5,
    minimap: false,
    wordWrap: false,
    gutterMarks: true,
    semantic: true,
    distro: '',
    anttPath: 'antt',
    lsp: true,
    lastFolder: '',
    recents: [],
  },
  saved: {},            // what was read from localStorage
  listeners: new Map(),

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
  },
  emit(event, ...args) {
    for (const fn of this.listeners.get(event) || []) {
      try { fn(...args); } catch (error) { console.error(`[${event}]`, error); }
    }
  },
  get doc() { return this.docs.get(this.active) || null; },
};

export function loadSaved(fromHot) {
  let saved = null;
  if (fromHot && typeof fromHot === 'object' && fromHot.v === 1) saved = fromHot;
  if (!saved) {
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { saved = null; }
  }
  if (!saved || typeof saved !== 'object') saved = {};
  app.saved = saved;
  Object.assign(app.settings, saved.settings || {});
  Object.assign(app.layout, saved.layout || {});
  Object.assign(app.views, saved.views || {});
  return saved;
}

/** What must be remembered between visits. Unsaved drafts of disk files go here too. */
export function snapshot() {
  const sessions = { ...(app.saved.sessions || {}) };
  if (app.store) {
    const mine = app.order.map((key) => app.docs.get(key)).filter((doc) => doc && doc.store === app.store);
    sessions[app.store.id] = {
      tabs: mine.map((doc) => doc.path),
      active: app.doc && app.doc.store === app.store ? app.doc.path : '',
      expanded: [...app.expanded],
      drafts: Object.fromEntries(mine.filter((doc) => doc.dirty && doc.store.kind === 'disk').map((doc) => [doc.path, doc.model.getValue()])),
    };
  }
  // Only the sessions of recent folders are kept.
  const keep = new Set(['mem', ...app.settings.recents.map((root) => `disk:${root}`)]);
  for (const id of Object.keys(sessions)) if (!keep.has(id)) delete sessions[id];
  const memory = {};
  if (app.examples) {
    for (const [path, text] of app.examples.files) {
      if (app.examples.pristine.get(path) !== text) memory[path] = text;
    }
  }
  return { v: 1, settings: app.settings, layout: app.layout, views: app.views, sessions, memory };
}

let persistTimer = 0;
export function persist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    const data = snapshot();
    app.saved = data;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* no storage: carry on in memory */ }
  }, 400);
}
