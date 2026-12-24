// Depurador por funciones, sobre gdb. Rattle guarda en el ejecutable los nombres de las funciones,
// pero no las líneas ni las variables: aquí se para al entrar en una función y se enseñan
// los registros, el código máquina y la salida del programa.
import { app, persist } from './app.js';
import { $, h, clear, icon, setButton, toast } from './ui.js';
import { env, hasFs, linuxSpawn, linuxExec, shellQuote } from './desktop.js';
import { Gdb, parseFunctions, matchSymbols, describeSymbol, exitCode } from './gdbmi.js';
import { findFunctions } from './complete.js';

const REGISTERS = ['rax', 'rbx', 'rcx', 'rdx', 'rsi', 'rdi', 'rbp', 'rsp', 'r8', 'r9', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15', 'rip', 'eflags'];
const MAX_OUTPUT = 200000;
const NOTE = 'Rattle guarda en el ejecutable los nombres de las funciones, pero no las líneas ni las variables. Por eso aquí se para al entrar en una función y se ven los registros y el código máquina, no las variables.';

let session = null;     // la depuración en marcha
let starting = false;
let status = { kind: '', text: 'Sin depurar.' };
let lastRegisters = new Map();
let outputEl = null, outputSize = 0;
let bpMarks = null, hereMarks = null;

const keyOf = (bp) => `${bp.path}|${bp.qual}`;
const hex = (address) => `0x${address.toString(16)}`;

// ---------- Paradas ----------

/** Las paradas del espacio de trabajo abierto: [{ path, qual, name, owner }]. */
function breakpoints() {
  const all = (app.settings.breakpoints ||= {});
  const id = app.store?.id || 'mem';
  return (all[id] ||= []);
}

function target() {
  const all = (app.settings.debug ||= {});
  const id = app.store?.id || 'mem';
  const saved = (all[id] ||= { binary: '', args: '' });
  const crate = app.crate;
  const guess = crate?.runnable && crate.rule !== 'rattle_library' ? ['bazel-bin', crate.pkgRel, crate.name].filter(Boolean).join('/') : '';
  return { saved, binary: saved.binary || guess, args: saved.args || '', guess };
}

const workDir = () => app.crate?.moduleAbs || (app.store?.kind === 'disk' ? app.store.root : '');

async function toggle(path, f) {
  const list = breakpoints();
  const at = list.findIndex((bp) => bp.path === path && bp.qual === f.qual);
  if (at >= 0) list.splice(at, 1);
  else list.push({ path, qual: f.qual, name: f.name, owner: f.container?.name || '' });
  // Con el programa en marcha, gdb no puede tocar sus paradas: se ponen al día en cuanto pare.
  if (session?.symbols && session.state === 'stopped') await reconcile(session);
  persist();
  renderMarks();
  render();
}

function toggleAtLine(line) {
  const doc = app.doc;
  if (!doc || doc.lang !== 'rattle' || !app.analysis) return;
  const f = app.analysis.functions.filter((x) => x.line <= line && line <= Math.max(x.endLine, x.line)).sort((a, b) => b.line - a.line)[0];
  if (!f) { app.flashStatus?.('Las paradas van en funciones: pulsa dentro de una.'); return; }
  if (!f.hasBody) { app.flashStatus?.(`${f.qual} no tiene cuerpo: no hay dónde parar.`); return; }
  toggle(doc.path, f);
}

async function place(s, bp) {
  const placed = [];
  for (const symbol of matchSymbols(s.symbols, bp, s.crate)) {
    const result = await s.gdb.send(`-break-insert *${hex(symbol.address)}`);
    if (result.cls !== 'done') continue;
    placed.push({ number: result.data.bkpt?.number, address: symbol.address, symbol: symbol.name });
    s.entries.set(symbol.address, symbol.name);
  }
  s.placed.set(keyOf(bp), placed);
}

/** Deja en gdb las mismas paradas que hay marcadas: quita las que sobran y pone las que faltan. */
async function reconcile(s) {
  const wanted = new Map(breakpoints().map((bp) => [keyOf(bp), bp]));
  for (const [key, items] of [...s.placed]) {
    if (wanted.has(key)) continue;
    for (const item of items) {
      await s.gdb.send(`-break-delete ${item.number}`);
      s.entries.delete(item.address);
    }
    s.placed.delete(key);
  }
  for (const [key, bp] of wanted) if (!s.placed.has(key)) await place(s, bp);
}

// ---------- Sesión ----------

function setStatus(kind, text) {
  status = { kind, text };
  render();
}

function write(text, kind = '') {
  if (!text || !outputEl) return;
  const box = outputEl.parentElement;
  const stick = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  outputEl.append(kind ? h('span', { class: kind === 'err' ? 'o-err' : kind, text }) : document.createTextNode(text));
  outputSize += text.length;
  while (outputSize > MAX_OUTPUT && outputEl.firstChild) {
    outputSize -= outputEl.firstChild.textContent.length;
    outputEl.firstChild.remove();
  }
  if (stick && box) box.scrollTop = box.scrollHeight;
}

function fail(text) {
  starting = false;
  setStatus('bad', text);
}

async function start() {
  if (session || starting) return;
  if (!hasFs() || app.store?.kind !== 'disk') { toast('El depurador funciona en la app de escritorio, con una carpeta del disco abierta.'); return; }
  if (!(await app.ensureAccess())) return;
  const { binary, args } = target();
  if (!binary) { setStatus('bad', 'Escribe la ruta del ejecutable que quieres depurar.'); return; }
  starting = true;
  const cwd = workDir();
  const distro = app.settings.distro;
  const quoted = shellQuote(binary);
  clear(outputEl);
  outputSize = 0;
  lastRegisters = new Map();
  setStatus('busy', 'Arrancando gdb…');
  const probe = await linuxExec(`command -v gdb >/dev/null 2>&1 || exit 41; test -f ${quoted} || exit 42; test -x ${quoted} || exit 43`, cwd, distro);
  if (probe.code === 41) return fail('Falta gdb, el depurador de GNU. En Linux se instala con: sudo apt install gdb');
  if (probe.code === 42) return fail(`No encuentro el ejecutable ${binary}. Compila antes con «Demostrar», o escribe su ruta.`);
  if (probe.code === 43) return fail(`${binary} no es un programa ejecutable.`);
  if (!probe.ok) return fail(probe.stderr.trim() || 'No pude comprobar el ejecutable.');

  const spec = linuxSpawn(`exec gdb --interpreter=mi2 -q -nx ${quoted}`, cwd, distro);
  let child;
  try { child = env.desktop.childProcess.spawn(spec.file, spec.args, spec.options); } catch (error) { return fail(String(error.message || error)); }
  const s = {
    gdb: null, state: 'starting', binary, crate: app.crate?.name || '',
    symbols: null, registers: [], libraries: [],
    placed: new Map(),    // parada → dónde quedó puesta en el ejecutable
    entries: new Map(),   // dirección de entrada → símbolo
    stop: null, until: null, ended: null,
  };
  s.gdb = new Gdb(child, {
    output: (text, kind) => write(text, kind),
    stopped: (data) => onStop(s, data),
    notify: (cls, data) => { if (cls === 'library-loaded') s.libraries.push(...(data.ranges || [])); },
    closed: () => onClosed(s),
  });
  session = s;
  starting = false;
  for (const setting of ['confirm off', 'pagination off', 'mi-async on', 'disassembly-flavor intel']) await s.gdb.send(`-gdb-set ${setting}`);
  if (args.trim()) await s.gdb.send(`-exec-arguments ${args.trim()}`);
  // Se arranca hasta la primera instrucción: ahí las direcciones ya son las definitivas.
  const first = s.gdb.nextStop();
  const started = await s.gdb.send('-interpreter-exec console "starti"');
  if (started.cls === 'error') { s.ended = ['bad', `gdb no pudo arrancar el programa: ${started.data.msg || ''}`]; s.gdb.quit(); return; }
  const stop = await first;
  if (session !== s || stop.reason === 'gdb-closed') return;
  if (/^exited/.test(stop.reason || '')) { onStop(s, stop); return; }

  const listing = await s.gdb.send('-interpreter-exec console "info functions"', { capture: true });
  const inLibrary = (address) => s.libraries.some((range) => address >= BigInt(range.from) && address < BigInt(range.to));
  s.symbols = parseFunctions(listing.console).filter((f) => !inLibrary(f.address));
  const names = (await s.gdb.send('-data-list-register-names')).data['register-names'] || [];
  s.registers = REGISTERS.map((name) => ({ name, number: names.indexOf(name) })).filter((r) => r.number >= 0);
  await reconcile(s);
  if (session !== s) return;
  await resume('-exec-continue');
}

async function resume(command) {
  const s = session;
  if (!s || s.state === 'running') return;
  s.state = 'running';
  s.stop = null;
  renderMarks();
  setStatus('busy', 'El programa está en marcha…');
  const result = await s.gdb.send(command);
  if (result.cls === 'error' && session === s) { s.state = 'stopped'; setStatus('bad', result.data.msg || 'gdb rechazó la orden.'); }
}

async function untilReturn() {
  const s = session;
  if (!s?.stop?.caller) return;
  const result = await s.gdb.send(`-break-insert -t *${hex(s.stop.caller.address)}`);
  if (result.cls !== 'done') { setStatus('bad', result.data.msg || 'No pude poner la parada de vuelta.'); return; }
  s.until = { number: result.data.bkpt?.number, func: s.stop.func };
  resume('-exec-continue');
}

/** Dónde está en el código la función de un símbolo: { path, line, qual } o null. */
function locate(symbol) {
  const { name, owner } = describeSymbol(symbol);
  let found = findFunctions(name, { owner });
  if (!owner) found = found.filter(({ f }) => !f.container).concat(found.filter(({ f }) => f.container));
  if (!found.length) return null;
  const marked = new Set(breakpoints().map(keyOf));
  const best = found.find(({ f, entry }) => marked.has(`${entry.path}|${f.qual}`)) || found[0];
  return { path: best.entry.path, line: best.f.line, qual: best.f.qual };
}

async function onStop(s, data) {
  if (session !== s) return;
  const reason = data.reason || '';
  if (/^exited/.test(reason)) {
    const code = reason === 'exited' ? exitCode(data['exit-code']) : 0;
    s.ended = reason === 'exited-signalled'
      ? ['bad', `El programa murió por la señal ${data['signal-name'] || '?'} (${data['signal-meaning'] || 'sin descripción'}).`]
      : code ? ['warn', `El programa terminó con código ${code}.`] : ['ok', 'El programa terminó bien.'];
    s.gdb.quit();
    return;
  }
  if (s.symbols) await reconcile(s);
  const frame = data.frame || {};
  const address = frame.addr ? BigInt(frame.addr) : 0n;
  const until = s.until;
  s.until = null;
  const returned = reason === 'breakpoint-hit' && until && data.bkptno === until.number ? until : null;
  if (until && !returned) s.gdb.send(`-break-delete ${until.number}`);
  const stop = {
    reason, func: frame.func && frame.func !== '??' ? frame.func : '', address, returned,
    atEntry: reason === 'breakpoint-hit' && !returned && s.entries.has(address),
    registers: [], asm: [], caller: null, where: null,
  };
  if (s.registers.length) {
    const values = await s.gdb.send(`-data-list-register-values x ${s.registers.map((r) => r.number).join(' ')}`);
    const byNumber = new Map((values.data['register-values'] || []).map((r) => [Number(r.number), r.value]));
    stop.registers = s.registers.map((r) => ({ name: r.name, value: byNumber.get(r.number) || '' }));
  }
  if (stop.atEntry) {
    // Recién entrada la función, lo que hay en la cima de la pila es adónde vuelve: así se sabe quién la llamó.
    const back = await s.gdb.send('-data-evaluate-expression "(void*)*(unsigned long*)$rsp"');
    const m = /^(0x[0-9a-f]+)(?:\s+<(.+?)(?:\+\d+)?>)?/i.exec(back.data.value || '');
    if (m) stop.caller = { address: BigInt(m[1]), func: m[2] || '' };
  }
  const asm = await s.gdb.send('-data-disassemble -s $pc -e "$pc + 56" -- 0');
  stop.asm = (asm.data.asm_insns || []).slice(0, 14);
  if (session !== s) return;
  const offset = Number(stop.asm[0]?.offset || 0);
  const place = stop.func ? `${stop.func}${offset && !stop.atEntry ? ` + ${offset}` : ''}` : hex(address);
  s.state = 'stopped';
  s.stop = stop;
  if (stop.func) stop.where = locate(stop.func);
  if (returned) setStatus('ok', `Volvió de ${returned.func}. En x86-64 el valor devuelto suele quedar en rax.`);
  else if (stop.atEntry) setStatus('ok', `Parado al entrar en ${stop.func}.`);
  else if (reason === 'signal-received') setStatus(data['signal-name'] === 'SIGINT' ? 'ok' : 'bad', `Señal ${data['signal-name']} (${data['signal-meaning'] || 'sin descripción'}) en ${place}.`);
  else setStatus('ok', `Parado en ${place}.`);
  if (stop.where) await app.openPath(stop.where.path, { line: stop.where.line });
  renderMarks();
}

function onClosed(s) {
  if (session !== s) return;
  session = null;
  starting = false;
  const [kind, text] = s.ended || ['', 'Depuración terminada.'];
  renderMarks();
  setStatus(kind, text);
}

function stop() {
  if (!session) return;
  session.ended = ['', 'Depuración detenida.'];
  session.gdb.quit();
}

// ---------- Editor ----------

function renderMarks() {
  if (!bpMarks) return;
  const doc = app.doc;
  const marks = [], here = [];
  if (doc?.lang === 'rattle' && app.analysis && doc.store === app.store) {
    const lines = doc.model.getLineCount();
    const lineOf = (qual) => { const f = app.analysis.functions.find((x) => x.qual === qual); return f ? Math.min(f.line, lines) : 0; };
    for (const bp of breakpoints()) {
      const line = bp.path === doc.path ? lineOf(bp.qual) : 0;
      if (line) marks.push({ range: new app.monaco.Range(line, 1, line, 1), options: { glyphMarginClassName: 'bp-glyph', glyphMarginHoverMessage: { value: `Parada al entrar en \`${bp.qual}\`` } } });
    }
    const where = session?.stop?.where;
    const line = where && where.path === doc.path ? lineOf(where.qual) : 0;
    if (line) here.push({ range: new app.monaco.Range(line, 1, line, 1), options: { isWholeLine: true, className: 'dbg-here', glyphMarginClassName: 'dbg-here-glyph' } });
  }
  bpMarks.set(marks);
  hereMarks.set(here);
}

// ---------- Vista ----------

function button(id, iconName, label, title, onclick, { kind = 'ghost', disabled = false } = {}) {
  const el = h('button', { class: `btn small ${kind}`, type: 'button', id, title, onclick });
  setButton(el, iconName, label);
  el.disabled = disabled;
  return el;
}

/** La fila de controles: qué depurar cuando está en reposo, y cómo avanzar durante una depuración. */
function controls() {
  if (!hasFs()) return null;
  const row = h('div', { class: 'cmdline dbg-bar', id: 'dbg-bar' });
  if (!session) {
    const { saved, binary, args, guess } = target();
    const file = h('input', { type: 'text', id: 'dbg-binary', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Ejecutable', placeholder: 'Ejecutable, como bazel-bin/demo/demo', value: binary });
    const extra = h('input', { type: 'text', id: 'dbg-args', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Argumentos del programa', placeholder: 'Argumentos', value: args, style: 'max-width:170px' });
    file.addEventListener('input', () => { saved.binary = file.value.trim() === guess ? '' : file.value.trim(); persist(); });
    extra.addEventListener('input', () => { saved.args = extra.value; persist(); });
    const go = button('btn-dbg-start', 'play', 'Depurar', 'Arranca el programa con gdb y para en las funciones marcadas', start, { kind: 'green', disabled: starting });
    file.addEventListener('keydown', (event) => { if (event.key === 'Enter') start(); });
    row.append(file, extra, go);
  } else {
    const stopped = session.state === 'stopped';
    row.append(
      button('btn-dbg-continue', 'play', 'Continuar', 'Sigue hasta la próxima parada', () => resume('-exec-continue'), { kind: 'green', disabled: !stopped }),
      button('btn-dbg-step', 'chevron', 'Paso', 'Ejecuta una instrucción de máquina', () => resume('-exec-step-instruction'), { disabled: !stopped }),
      button('btn-dbg-next', 'chevron', 'Sin entrar', 'Ejecuta una instrucción; una llamada entera cuenta como una', () => resume('-exec-next-instruction'), { disabled: !stopped }),
      button('btn-dbg-return', 'up', 'Hasta que vuelva', 'Sigue hasta que esta función vuelva a quien la llamó', untilReturn, { disabled: !(stopped && session.stop?.caller) }),
      button('btn-dbg-pause', 'stop', 'Pausar', 'Detiene el programa donde esté', () => session?.gdb.send('-exec-interrupt'), { disabled: session.state !== 'running' }),
      button('btn-dbg-stop', 'x', 'Detener', 'Termina la depuración', stop, { kind: 'danger' }));
  }
  return row;
}

function renderBreakpoints(host) {
  const list = breakpoints();
  host.append(h('div', { class: 'dbg-head', text: 'Paradas' }));
  if (!list.length) {
    host.append(h('div', { class: 'dbg-quiet', text: 'Ninguna. Pulsa en el margen del editor, a la izquierda del número de línea, o F9 dentro de una función.' }));
    return;
  }
  let missing = false;
  for (const bp of list) {
    const placed = session?.symbols ? session.placed.get(keyOf(bp)) || null : null;
    if (placed && !placed.length) missing = true;
    host.append(h('div', { class: 'dbg-bp' },
      h('span', { class: `bp-dot${placed && !placed.length ? ' off' : ''}` }),
      h('button', { class: 'dbg-bp-name', type: 'button', title: placed?.length ? placed.map((p) => p.symbol).join(', ') : bp.path, onclick: () => goTo(bp) },
        h('strong', { text: bp.qual }), h('span', { text: ` · ${bp.path}` })),
      placed ? h('span', { class: `dbg-chip${placed.length ? '' : ' off'}`, text: placed.length ? 'puesta' : 'no está en el ejecutable' }) : null,
      h('button', { class: 'btn icon small ghost', type: 'button', title: 'Quitar la parada', 'aria-label': `Quitar la parada de ${bp.qual}`, onclick: () => toggle(bp.path, bp) }, icon('x', 13))));
  }
  if (missing) host.append(h('div', { class: 'dbg-quiet', text: 'Una función que no aparece en el ejecutable se integró en quien la llama. Pon fuel = 0 en la regla del programa, en su BUILD.bazel, para que no ocurra.' }));
}

async function goTo(bp) {
  await app.openPath(bp.path);
  const f = app.analysis?.functions.find((x) => x.qual === bp.qual);
  if (f) app.reveal(f.line, 1);
}

function render() {
  const pane = $('#pane-debug');
  if (!pane) return;
  const main = h('div', { class: 'dbg-col dbg-main' });
  main.append(h('div', { class: `dbg-status ${status.kind}`, id: 'dbg-status' }, h('span', { class: 'dot' }), h('span', { text: status.text })));
  const stopInfo = session?.stop;
  if (stopInfo?.caller?.func) main.append(h('div', { class: 'dbg-quiet', id: 'dbg-caller', text: `La llamó ${stopInfo.caller.func}.` }));
  if (stopInfo && !stopInfo.where && stopInfo.func) main.append(h('div', { class: 'dbg-quiet', text: 'Esa función no está en los archivos .rt de esta carpeta.' }));
  if (!hasFs()) {
    main.append(h('div', { class: 'dbg-quiet' }, 'El depurador funciona en la app de escritorio. ',
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => app.showInstallHelp() }, 'Cómo instalarla')));
  }
  renderBreakpoints(main);
  if (!session) main.append(h('div', { class: 'dbg-note', id: 'dbg-note', text: NOTE }));

  const regs = h('div', { class: 'dbg-col dbg-regs' }, h('div', { class: 'dbg-head', text: 'Registros' }));
  if (stopInfo?.registers.length) {
    const grid = h('div', { class: 'dbg-reg-grid', id: 'dbg-registers' });
    for (const r of stopInfo.registers) {
      const changed = lastRegisters.has(r.name) && lastRegisters.get(r.name) !== r.value;
      let decimal = '';
      try { const n = BigInt(r.value); if (n < 1000000n) decimal = String(n); } catch { /* no es un número */ }
      grid.append(h('span', { class: 'rn', text: r.name }), h('span', { class: `rv${changed ? ' changed' : ''}`, title: decimal ? `${decimal} en decimal` : '', text: r.value }),
        h('span', { class: 'rd', text: decimal }));
    }
    regs.append(grid);
    lastRegisters = new Map(stopInfo.registers.map((r) => [r.name, r.value]));
  } else regs.append(h('div', { class: 'dbg-quiet', text: 'Se ven cuando el programa está parado.' }));

  const asm = h('div', { class: 'dbg-col dbg-asm' }, h('div', { class: 'dbg-head', text: 'Código máquina' }));
  if (stopInfo?.asm.length) {
    const lines = h('div', { class: 'dbg-asm-lines', id: 'dbg-asm' });
    stopInfo.asm.forEach((line, k) => lines.append(h('div', { class: k === 0 ? 'now' : '' },
      h('span', { class: 'ao', text: `${line['func-name'] ? `+${line.offset}` : line.address}` }), h('span', { class: 'ai', text: line.inst.replace(/\s+/, ' ') }))));
    asm.append(lines);
  } else asm.append(h('div', { class: 'dbg-quiet', text: 'Las instrucciones desde donde está parado.' }));

  const out = h('div', { class: 'dbg-col dbg-out' }, h('div', { class: 'dbg-head', text: 'Salida del programa' }), h('div', { class: 'dbg-out-box' }, outputEl));
  // Si se está escribiendo la ruta o los argumentos, la fila de controles se queda como está.
  const focused = document.activeElement;
  const typing = pane.contains(focused) && focused.tagName === 'INPUT' && !session && !starting;
  const bar = typing ? $('#dbg-bar') : controls();
  clear(pane).append(h('div', { class: 'dbg-wrap' }, bar, h('div', { class: 'dbg' }, main, regs, asm, out)));
  if (typing) focused.focus();
}

/** Al abrir la pestaña, el panel crece lo justo para que quepan los registros. */
function show() {
  if (app.layout.bottom < 280) { app.layout.bottom = 280; app.applyLayout?.(); persist(); }
  render();
}

export function initDebug() {
  const editor = app.editor, monaco = app.monaco;
  outputEl = h('pre', { class: 'output', id: 'dbg-output' });
  bpMarks = editor.createDecorationsCollection([]);
  hereMarks = editor.createDecorationsCollection([]);
  editor.updateOptions({ glyphMargin: true });
  editor.onMouseDown((event) => {
    if (event.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN && event.target.position) toggleAtLine(event.target.position.lineNumber);
  });
  editor.addAction({
    id: 'rattle.toggleBreakpoint', label: 'Poner o quitar una parada en esta función', keybindings: [monaco.KeyCode.F9],
    run: (ed) => toggleAtLine(ed.getPosition().lineNumber),
  });
  app.debug = { render, show, start, stop, toggleAtLine, get session() { return session; } };
  app.on('active', renderMarks);
  app.on('analysis', renderMarks);
  app.on('crate', render);
  app.on('desktop', render);
  app.on('store', () => { if (session) stop(); renderMarks(); render(); });
  renderMarks();
  render();
}
