// Cliente del servidor de lenguaje de AnTT (`antt lsp`): errores, tipos al pasar el cursor,
// ir a la definición, colores semánticos y formato. Solo en la app de escritorio.
import { app } from './app.js';
import { $, clear, h } from './ui.js';
import { env, hasFs, accessState, linuxSpawn, shellQuote, nativePath } from './desktop.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
// La leyenda que anuncia `antt lsp`; se sustituye por la real al conectar.
let legend = { tokenTypes: ['keyword', 'comment', 'number', 'string', 'variable', 'parameter', 'function', 'enumMember', 'type', 'struct', 'property', 'property', 'typeParameter', 'interval', 'cofibration', 'hole', 'operator', 'namespace', 'macro'], tokenModifiers: [] };

let client = null;
let state = 'off'; // off | starting | ready | failed
let failure = '';
let tokensChanged = null;

const pathOfUri = (uri) => { try { return decodeURIComponent(new URL(uri).pathname); } catch { return ''; } };
const uriOfModel = (model) => `file://${encodeURI(model.uri.path).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;
const modelOfUri = (uri) => {
  const path = pathOfUri(uri);
  return app.monaco.editor.getModels().find((m) => m.uri.scheme === 'file' && m.uri.path === path) || null;
};

class Client {
  constructor(child) {
    this.child = child;
    this.buffer = new Uint8Array(0);
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
    this.versions = new Map();
    this.alive = true;
    child.stdout.on('data', (chunk) => this.feed(chunk));
    child.stderr.on('data', () => { /* el servidor anota aquí cada análisis */ });
    child.on('error', (error) => this.close(String(error.message || error)));
    child.on('exit', (code) => this.close(`antt lsp terminó (código ${code ?? '?'})`));
  }

  feed(chunk) {
    const bytes = encoder.encode(chunk);
    const joined = new Uint8Array(this.buffer.length + bytes.length);
    joined.set(this.buffer);
    joined.set(bytes, this.buffer.length);
    this.buffer = joined;
    for (;;) {
      let headerEnd = -1;
      for (let k = 0; k + 3 < this.buffer.length; k++) {
        if (this.buffer[k] === 13 && this.buffer[k + 1] === 10 && this.buffer[k + 2] === 13 && this.buffer[k + 3] === 10) { headerEnd = k; break; }
      }
      if (headerEnd < 0) return;
      const header = decoder.decode(this.buffer.subarray(0, headerEnd));
      const length = Number((/content-length:\s*(\d+)/i.exec(header) || [])[1]);
      if (!Number.isFinite(length)) { this.buffer = this.buffer.subarray(headerEnd + 4); continue; }
      const start = headerEnd + 4;
      if (this.buffer.length < start + length) return;
      const body = decoder.decode(this.buffer.subarray(start, start + length));
      this.buffer = this.buffer.slice(start + length);
      let msg;
      try { msg = JSON.parse(body); } catch { continue; }
      this.dispatch(msg);
    }
  }

  dispatch(msg) {
    if (msg.id != null && (msg.result !== undefined || msg.error !== undefined) && !msg.method) {
      const waiter = this.pending.get(msg.id);
      if (!waiter) return;
      this.pending.delete(msg.id);
      clearTimeout(waiter.timer);
      if (msg.error) waiter.reject(new Error(msg.error.message || 'error del servidor')); else waiter.resolve(msg.result);
    } else if (msg.method) {
      this.handlers.get(msg.method)?.(msg.params);
      // Una petición del servidor que no atendemos: se responde vacío para no dejarlo esperando.
      if (msg.id != null) this.send({ jsonrpc: '2.0', id: msg.id, result: null });
    }
  }

  send(msg) {
    if (!this.alive) return;
    const body = JSON.stringify(msg);
    this.child.stdin.write(`Content-Length: ${encoder.encode(body).length}\r\n\r\n${body}`).catch(() => {});
  }

  request(method, params, timeout = 30000) {
    if (!this.alive) return Promise.reject(new Error('sin servidor'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('el servidor no respondió a tiempo')); }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }

  notify(method, params) { this.send({ jsonrpc: '2.0', method, params }); }
  on(method, handler) { this.handlers.set(method, handler); }

  close(reason) {
    if (!this.alive) return;
    this.alive = false;
    for (const waiter of this.pending.values()) { clearTimeout(waiter.timer); waiter.reject(new Error(reason)); }
    this.pending.clear();
    this.onClose?.(reason);
  }

  stop() {
    if (!this.alive) return;
    this.onClose = null;
    this.notify('exit');
    this.alive = false;
    this.child.kill().catch(() => {});
  }
}

function renderStatus() {
  const el = $('#st-lsp');
  if (!el) return;
  const antt = app.doc?.lang === 'antt' && app.doc.store.kind === 'disk';
  el.hidden = !antt || !app.settings.lsp || state === 'off';
  if (el.hidden) return;
  clear(el);
  const text = { starting: 'antt: arrancando…', ready: 'antt: conectado', failed: `antt: ${failure || 'no arrancó'}` }[state];
  el.append(h('span', { class: `dot${state === 'failed' ? ' bad' : state === 'starting' ? ' warn' : ''}` }), text);
  el.title = state === 'failed' ? 'Revisa la ruta de antt en Ajustes. En Windows se ejecuta dentro de WSL.' : 'Servidor de lenguaje de AnTT';
}

function setState(next, why = '') {
  state = next;
  failure = why;
  renderStatus();
}

function anttDocs() {
  return [...app.docs.values()].filter((doc) => doc.lang === 'antt' && doc.store.kind === 'disk');
}

function didOpen(doc) {
  if (!client?.ready) return;
  const uri = uriOfModel(doc.model);
  if (client.versions.has(uri)) return;
  client.versions.set(uri, 1);
  client.notify('textDocument/didOpen', { textDocument: { uri, languageId: 'antt', version: 1, text: doc.model.getValue() } });
}

function translate(diagnostic) {
  // Un archivo suelto no es un error del usuario: en un crate de Rattle, las specs y las pruebas se comprueban al compilar.
  if (diagnostic.code === 'NoModule') {
    return { severity: 'info', message: 'antt no comprueba este archivo suelto: no hay un antt-project.json por encima. En un crate de Rattle, las specs y las pruebas se comprueban al compilar con Bazel.', line: 1, col: 1, endLine: 1, endCol: 2 };
  }
  const { start, end } = diagnostic.range;
  return {
    severity: diagnostic.severity === 1 ? 'error' : diagnostic.severity === 2 ? 'warning' : 'info',
    message: diagnostic.message, line: start.line + 1, col: start.character + 1, endLine: end.line + 1, endCol: end.character + 1,
  };
}

function onDiagnostics(params) {
  const monaco = app.monaco;
  const model = modelOfUri(params.uri);
  if (!model) return;
  const doc = [...app.docs.values()].find((d) => d.model === model);
  const items = params.diagnostics.map(translate);
  monaco.editor.setModelMarkers(model, 'antt', items.map((p) => ({
    severity: p.severity === 'error' ? monaco.MarkerSeverity.Error : p.severity === 'warning' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Hint,
    message: p.message, source: 'antt', startLineNumber: p.line, startColumn: p.col, endLineNumber: p.endLine, endColumn: p.endCol,
  })));
  app.problems.lsp.set(params.uri, items.map((p) => ({ ...p, source: 'antt', key: doc?.key, path: doc?.path, name: doc?.name || params.uri.split('/').pop() })));
  app.emit('problems');
}

async function start() {
  if (client || state === 'starting') return;
  if (!hasFs() || !app.settings.lsp || app.store?.kind !== 'disk' || !anttDocs().length) return;
  if ((await accessState()) !== 'granted') return;
  setState('starting');
  const spec = linuxSpawn(`exec ${shellQuote(app.settings.anttPath || 'antt')} lsp`, app.store.root, app.settings.distro);
  let child;
  try { child = env.desktop.childProcess.spawn(spec.file, spec.args, spec.options); } catch (error) {
    setState('failed', String(error.message || error));
    return;
  }
  const mine = new Client(child);
  client = mine;
  mine.onClose = (reason) => {
    if (client !== mine) return;
    client = null;
    for (const model of app.monaco.editor.getModels()) app.monaco.editor.setModelMarkers(model, 'antt', []);
    app.problems.lsp.clear();
    app.emit('problems');
    setState('failed', reason.includes('127') ? 'no encuentro el programa antt' : reason);
  };
  mine.on('textDocument/publishDiagnostics', onDiagnostics);
  mine.on('window/showMessage', (params) => { if (params?.type === 1) app.flashStatus?.(`antt: ${String(params.message).slice(0, 120)}`); });
  try {
    const result = await mine.request('initialize', {
      processId: null, rootUri: null,
      clientInfo: { name: 'Rattle IDE' },
      capabilities: { textDocument: { hover: { contentFormat: ['markdown', 'plaintext'] }, publishDiagnostics: {}, semanticTokens: { requests: { full: true }, formats: ['relative'], tokenTypes: legend.tokenTypes, tokenModifiers: [] } } },
    }, 20000);
    if (client !== mine) return;
    const served = result?.capabilities?.semanticTokensProvider?.legend;
    if (served?.tokenTypes) legend = { tokenTypes: served.tokenTypes, tokenModifiers: served.tokenModifiers || [] };
    mine.notify('initialized', {});
    mine.ready = true;
    setState('ready');
    for (const doc of anttDocs()) didOpen(doc);
    tokensChanged?.fire();
  } catch (error) {
    if (client === mine) { mine.stop(); client = null; setState('failed', String(error.message || error)); }
  }
}

function stop() {
  client?.stop();
  client = null;
  if (app.monaco) for (const model of app.monaco.editor.getModels()) app.monaco.editor.setModelMarkers(model, 'antt', []);
  app.problems.lsp.clear();
  app.emit('problems');
  setState('off');
}

const position = (p) => ({ line: p.lineNumber - 1, character: p.column - 1 });
const range = (monaco, r) => new monaco.Range(r.start.line + 1, r.start.character + 1, r.end.line + 1, r.end.character + 1);
const ready = (model) => client?.ready && client.versions.has(uriOfModel(model));

export function initLsp() {
  const monaco = app.monaco;
  tokensChanged = new monaco.Emitter();

  monaco.languages.registerHoverProvider('antt', {
    async provideHover(model, pos) {
      if (!ready(model)) return null;
      const result = await client.request('textDocument/hover', { textDocument: { uri: uriOfModel(model) }, position: position(pos) }).catch(() => null);
      if (!result?.contents) return null;
      const list = Array.isArray(result.contents) ? result.contents : [result.contents];
      const contents = list.map((c) => (typeof c === 'string' ? { value: c } : c.language ? { value: `\`\`\`${c.language}\n${c.value}\n\`\`\`` } : c.kind === 'plaintext' ? { value: `\`\`\`\n${c.value}\n\`\`\`` } : { value: String(c.value ?? '') }));
      return { contents, range: result.range ? range(monaco, result.range) : undefined };
    },
  });

  monaco.languages.registerDefinitionProvider('antt', {
    async provideDefinition(model, pos) {
      if (!ready(model)) return null;
      const result = await client.request('textDocument/definition', { textDocument: { uri: uriOfModel(model) }, position: position(pos) }).catch(() => null);
      if (!result) return null;
      return (Array.isArray(result) ? result : [result]).map((loc) => ({
        uri: monaco.Uri.file(pathOfUri(loc.uri || loc.targetUri)),
        range: range(monaco, loc.range || loc.targetSelectionRange),
      }));
    },
  });

  monaco.languages.registerDocumentFormattingEditProvider('antt', {
    displayName: 'antt fmt',
    async provideDocumentFormattingEdits(model) {
      if (!ready(model)) return [];
      const edits = await client.request('textDocument/formatting', { textDocument: { uri: uriOfModel(model) }, options: { tabSize: 2, insertSpaces: true } }).catch(() => null);
      return (edits || []).map((edit) => ({ range: range(monaco, edit.range), text: edit.newText }));
    },
  });

  monaco.languages.registerDocumentSemanticTokensProvider('antt', {
    onDidChange: tokensChanged.event,
    getLegend: () => legend,
    async provideDocumentSemanticTokens(model) {
      if (!ready(model)) return null;
      const result = await client.request('textDocument/semanticTokens/full', { textDocument: { uri: uriOfModel(model) } }).catch(() => null);
      return result?.data ? { data: new Uint32Array(result.data) } : null;
    },
    releaseDocumentSemanticTokens() {},
  });

  /** Ruta relativa a la carpeta abierta de un recurso `file://` que devuelve el servidor. */
  app.relativeFromUri = (resource) => {
    if (app.store?.kind !== 'disk') return null;
    const native = nativePath(resource.path, app.store.root).replace(/\\/g, '/');
    const root = app.store.root.replace(/\\/g, '/').replace(/\/$/, '');
    return native.startsWith(`${root}/`) ? native.slice(root.length + 1) : null;
  };

  app.on('docOpen', (doc) => {
    if (doc.lang !== 'antt' || doc.store.kind !== 'disk') return;
    if (client?.ready) didOpen(doc); else start();
  });
  app.on('docChange', (doc) => {
    if (doc.lang !== 'antt' || !client?.ready) return;
    const uri = uriOfModel(doc.model);
    if (!client.versions.has(uri)) return;
    const version = client.versions.get(uri) + 1;
    client.versions.set(uri, version);
    client.notify('textDocument/didChange', { textDocument: { uri, version }, contentChanges: [{ text: doc.model.getValue() }] });
  });
  app.on('saved', (doc) => {
    if (doc.lang === 'antt' && client?.ready) client.notify('textDocument/didSave', { textDocument: { uri: uriOfModel(doc.model) } });
  });
  app.on('docClose', (doc) => {
    if (doc.lang !== 'antt' || !client?.ready) return;
    const uri = uriOfModel(doc.model);
    if (!client.versions.delete(uri)) return;
    client.notify('textDocument/didClose', { textDocument: { uri } });
    app.problems.lsp.delete(uri);
  });
  app.on('store', stop);
  app.on('active', renderStatus);
  let lastKey = `${app.settings.lsp}|${app.settings.anttPath}|${app.settings.distro}`;
  app.on('settings', () => {
    const key = `${app.settings.lsp}|${app.settings.anttPath}|${app.settings.distro}`;
    if (key === lastKey) return;
    lastKey = key;
    stop();
    if (app.settings.lsp) start();
  });
  app.restartLsp = () => { stop(); start(); };
}
