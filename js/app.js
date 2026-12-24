// Estado compartido de la aplicación y un bus de eventos mínimo.

const STORAGE_KEY = 'rattle-ide:v1';

export const app = {
  monaco: null,
  editor: null,
  store: null,          // espacio de trabajo actual
  examples: null,       // MemoryStore con los ejemplos y los archivos sueltos
  guideText: '',        // la guía oficial, como contexto para Claude
  docs: new Map(),      // clave → documento abierto
  order: [],            // orden de las pestañas
  active: null,         // clave del documento activo
  expanded: new Set(),
  analysis: null,       // análisis del documento activo, si es Rattle
  currentFn: null,
  problems: { local: new Map(), build: [], lsp: new Map() },
  fileIndex: [],
  run: null,            // proceso en marcha
  crate: null,          // crate del documento activo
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
  saved: {},            // lo leído de localStorage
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

/** Lo que hay que recordar entre visitas. Los borradores sin guardar de disco van aquí también. */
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
  // Solo se guardan las sesiones de las carpetas recientes.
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
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* sin almacenamiento: se sigue en memoria */ }
  }, 400);
}
