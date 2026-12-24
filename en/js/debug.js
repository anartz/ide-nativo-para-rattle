// Function-level debugger, on top of gdb. Rattle keeps the names of functions in the executable,
// but not lines or variables: here execution stops on entering a function, and what is shown
// is the registers, the machine code and the output of the program.
import { app, persist } from './app.js';
import { $, h, clear, icon, setButton, toast } from './ui.js';
import { env, hasFs, linuxSpawn, linuxExec, shellQuote } from './desktop.js';
import { Gdb, parseFunctions, matchSymbols, describeSymbol, exitCode } from './gdbmi.js';
import { findFunctions } from './complete.js';

const REGISTERS = ['rax', 'rbx', 'rcx', 'rdx', 'rsi', 'rdi', 'rbp', 'rsp', 'r8', 'r9', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15', 'rip', 'eflags'];
const MAX_OUTPUT = 200000;
const NOTE = 'Rattle keeps the names of functions in the executable, but not lines or variables. So here execution stops on entering a function, and you see the registers and the machine code, not the variables.';

let session = null;     // the debugging session in progress
let starting = false;
let status = { kind: '', text: 'Not debugging.' };
let lastRegisters = new Map();
let outputEl = null, outputSize = 0;
let bpMarks = null, hereMarks = null;

const keyOf = (bp) => `${bp.path}|${bp.qual}`;
const hex = (address) => `0x${address.toString(16)}`;

// ---------- Breakpoints ----------

/** The breakpoints of the open workspace: [{ path, qual, name, owner }]. */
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
  // While the program runs, gdb cannot touch its breakpoints: they are brought up to date as soon as it stops.
  if (session?.symbols && session.state === 'stopped') await reconcile(session);
  persist();
  renderMarks();
  render();
}

function toggleAtLine(line) {
  const doc = app.doc;
  if (!doc || doc.lang !== 'rattle' || !app.analysis) return;
  const f = app.analysis.functions.filter((x) => x.line <= line && line <= Math.max(x.endLine, x.line)).sort((a, b) => b.line - a.line)[0];
  if (!f) { app.flashStatus?.('Breakpoints go on functions: click inside one.'); return; }
  if (!f.hasBody) { app.flashStatus?.(`${f.qual} has no body: there is nowhere to stop.`); return; }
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

/** Leaves gdb with the same breakpoints that are marked: removes the extra ones and sets the missing ones. */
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

// ---------- Session ----------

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
  if (!hasFs() || app.store?.kind !== 'disk') { toast('The debugger works in the desktop app, with a folder from your disk open.'); return; }
  if (!(await app.ensureAccess())) return;
  const { binary, args } = target();
  if (!binary) { setStatus('bad', 'Type the path of the executable you want to debug.'); return; }
  starting = true;
  const cwd = workDir();
  const distro = app.settings.distro;
  const quoted = shellQuote(binary);
  clear(outputEl);
  outputSize = 0;
  lastRegisters = new Map();
  setStatus('busy', 'Starting gdb…');
  const probe = await linuxExec(`command -v gdb >/dev/null 2>&1 || exit 41; test -f ${quoted} || exit 42; test -x ${quoted} || exit 43`, cwd, distro);
  if (probe.code === 41) return fail('gdb, the GNU debugger, is missing. On Linux, install it with: sudo apt install gdb');
  if (probe.code === 42) return fail(`I cannot find the executable ${binary}. Build it first with "Prove", or type its path.`);
  if (probe.code === 43) return fail(`${binary} is not an executable program.`);
  if (!probe.ok) return fail(probe.stderr.trim() || 'I could not check the executable.');

  const spec = linuxSpawn(`exec gdb --interpreter=mi2 -q -nx ${quoted}`, cwd, distro);
  let child;
  try { child = env.desktop.childProcess.spawn(spec.file, spec.args, spec.options); } catch (error) { return fail(String(error.message || error)); }
  const s = {
    gdb: null, state: 'starting', binary, crate: app.crate?.name || '',
    symbols: null, registers: [], libraries: [],
    placed: new Map(),    // breakpoint → where it was set in the executable
    entries: new Map(),   // entry address → symbol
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
  // The program is started up to its first instruction: from there on the addresses are final.
  const first = s.gdb.nextStop();
  const started = await s.gdb.send('-interpreter-exec console "starti"');
  if (started.cls === 'error') { s.ended = ['bad', `gdb could not start the program: ${started.data.msg || ''}`]; s.gdb.quit(); return; }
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
  setStatus('busy', 'The program is running…');
  const result = await s.gdb.send(command);
  if (result.cls === 'error' && session === s) { s.state = 'stopped'; setStatus('bad', result.data.msg || 'gdb rejected the command.'); }
}

async function untilReturn() {
  const s = session;
  if (!s?.stop?.caller) return;
  const result = await s.gdb.send(`-break-insert -t *${hex(s.stop.caller.address)}`);
  if (result.cls !== 'done') { setStatus('bad', result.data.msg || 'I could not set the return breakpoint.'); return; }
  s.until = { number: result.data.bkpt?.number, func: s.stop.func };
  resume('-exec-continue');
}

/** Where the function of a symbol is in the code: { path, line, qual } or null. */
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
      ? ['bad', `The program was killed by signal ${data['signal-name'] || '?'} (${data['signal-meaning'] || 'no description'}).`]
      : code ? ['warn', `The program exited with code ${code}.`] : ['ok', 'The program exited normally.'];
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
    // Right after entering the function, the top of the stack holds where it returns to: that tells who called it.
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
  if (returned) setStatus('ok', `Returned from ${returned.func}. On x86-64 the return value usually ends up in rax.`);
  else if (stop.atEntry) setStatus('ok', `Stopped on entering ${stop.func}.`);
  else if (reason === 'signal-received') setStatus(data['signal-name'] === 'SIGINT' ? 'ok' : 'bad', `Signal ${data['signal-name']} (${data['signal-meaning'] || 'no description'}) in ${place}.`);
  else setStatus('ok', `Stopped in ${place}.`);
  if (stop.where) await app.openPath(stop.where.path, { line: stop.where.line });
  renderMarks();
}

function onClosed(s) {
  if (session !== s) return;
  session = null;
  starting = false;
  const [kind, text] = s.ended || ['', 'Debugging finished.'];
  renderMarks();
  setStatus(kind, text);
}

function stop() {
  if (!session) return;
  session.ended = ['', 'Debugging stopped.'];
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
      if (line) marks.push({ range: new app.monaco.Range(line, 1, line, 1), options: { glyphMarginClassName: 'bp-glyph', glyphMarginHoverMessage: { value: `Breakpoint on entering \`${bp.qual}\`` } } });
    }
    const where = session?.stop?.where;
    const line = where && where.path === doc.path ? lineOf(where.qual) : 0;
    if (line) here.push({ range: new app.monaco.Range(line, 1, line, 1), options: { isWholeLine: true, className: 'dbg-here', glyphMarginClassName: 'dbg-here-glyph' } });
  }
  bpMarks.set(marks);
  hereMarks.set(here);
}

// ---------- View ----------

function button(id, iconName, label, title, onclick, { kind = 'ghost', disabled = false } = {}) {
  const el = h('button', { class: `btn small ${kind}`, type: 'button', id, title, onclick });
  setButton(el, iconName, label);
  el.disabled = disabled;
  return el;
}

/** The row of controls: what to debug when idle, and how to move forward during a session. */
function controls() {
  if (!hasFs()) return null;
  const row = h('div', { class: 'cmdline dbg-bar', id: 'dbg-bar' });
  if (!session) {
    const { saved, binary, args, guess } = target();
    const file = h('input', { type: 'text', id: 'dbg-binary', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Executable', placeholder: 'Executable, such as bazel-bin/demo/demo', value: binary });
    const extra = h('input', { type: 'text', id: 'dbg-args', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Program arguments', placeholder: 'Arguments', value: args, style: 'max-width:170px' });
    file.addEventListener('input', () => { saved.binary = file.value.trim() === guess ? '' : file.value.trim(); persist(); });
    extra.addEventListener('input', () => { saved.args = extra.value; persist(); });
    const go = button('btn-dbg-start', 'play', 'Debug', 'Starts the program under gdb and stops at the marked functions', start, { kind: 'green', disabled: starting });
    file.addEventListener('keydown', (event) => { if (event.key === 'Enter') start(); });
    row.append(file, extra, go);
  } else {
    const stopped = session.state === 'stopped';
    row.append(
      button('btn-dbg-continue', 'play', 'Continue', 'Runs to the next breakpoint', () => resume('-exec-continue'), { kind: 'green', disabled: !stopped }),
      button('btn-dbg-step', 'chevron', 'Step', 'Executes one machine instruction', () => resume('-exec-step-instruction'), { disabled: !stopped }),
      button('btn-dbg-next', 'chevron', 'Step over', 'Executes one instruction; a whole call counts as one', () => resume('-exec-next-instruction'), { disabled: !stopped }),
      button('btn-dbg-return', 'up', 'Until it returns', 'Runs until this function returns to its caller', untilReturn, { disabled: !(stopped && session.stop?.caller) }),
      button('btn-dbg-pause', 'stop', 'Pause', 'Stops the program wherever it is', () => session?.gdb.send('-exec-interrupt'), { disabled: session.state !== 'running' }),
      button('btn-dbg-stop', 'x', 'Stop', 'Ends the debugging session', stop, { kind: 'danger' }));
  }
  return row;
}

function renderBreakpoints(host) {
  const list = breakpoints();
  host.append(h('div', { class: 'dbg-head', text: 'Breakpoints' }));
  if (!list.length) {
    host.append(h('div', { class: 'dbg-quiet', text: 'None. Click the margin of the editor, to the left of the line number, or press F9 inside a function.' }));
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
      placed ? h('span', { class: `dbg-chip${placed.length ? '' : ' off'}`, text: placed.length ? 'set' : 'not in the executable' }) : null,
      h('button', { class: 'btn icon small ghost', type: 'button', title: 'Remove the breakpoint', 'aria-label': `Remove the breakpoint on ${bp.qual}`, onclick: () => toggle(bp.path, bp) }, icon('x', 13))));
  }
  if (missing) host.append(h('div', { class: 'dbg-quiet', text: 'A function that does not appear in the executable was inlined into its caller. Set fuel = 0 in the rule of the program, in its BUILD.bazel, to prevent that.' }));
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
  if (stopInfo?.caller?.func) main.append(h('div', { class: 'dbg-quiet', id: 'dbg-caller', text: `Called by ${stopInfo.caller.func}.` }));
  if (stopInfo && !stopInfo.where && stopInfo.func) main.append(h('div', { class: 'dbg-quiet', text: 'That function is not in the .rt files of this folder.' }));
  if (!hasFs()) {
    main.append(h('div', { class: 'dbg-quiet' }, 'The debugger works in the desktop app. ',
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => app.showInstallHelp() }, 'How to install it')));
  }
  renderBreakpoints(main);
  if (!session) main.append(h('div', { class: 'dbg-note', id: 'dbg-note', text: NOTE }));

  const regs = h('div', { class: 'dbg-col dbg-regs' }, h('div', { class: 'dbg-head', text: 'Registers' }));
  if (stopInfo?.registers.length) {
    const grid = h('div', { class: 'dbg-reg-grid', id: 'dbg-registers' });
    for (const r of stopInfo.registers) {
      const changed = lastRegisters.has(r.name) && lastRegisters.get(r.name) !== r.value;
      let decimal = '';
      try { const n = BigInt(r.value); if (n < 1000000n) decimal = String(n); } catch { /* not a number */ }
      grid.append(h('span', { class: 'rn', text: r.name }), h('span', { class: `rv${changed ? ' changed' : ''}`, title: decimal ? `${decimal} in decimal` : '', text: r.value }),
        h('span', { class: 'rd', text: decimal }));
    }
    regs.append(grid);
    lastRegisters = new Map(stopInfo.registers.map((r) => [r.name, r.value]));
  } else regs.append(h('div', { class: 'dbg-quiet', text: 'Shown while the program is stopped.' }));

  const asm = h('div', { class: 'dbg-col dbg-asm' }, h('div', { class: 'dbg-head', text: 'Machine code' }));
  if (stopInfo?.asm.length) {
    const lines = h('div', { class: 'dbg-asm-lines', id: 'dbg-asm' });
    stopInfo.asm.forEach((line, k) => lines.append(h('div', { class: k === 0 ? 'now' : '' },
      h('span', { class: 'ao', text: `${line['func-name'] ? `+${line.offset}` : line.address}` }), h('span', { class: 'ai', text: line.inst.replace(/\s+/, ' ') }))));
    asm.append(lines);
  } else asm.append(h('div', { class: 'dbg-quiet', text: 'The instructions from where it is stopped.' }));

  const out = h('div', { class: 'dbg-col dbg-out' }, h('div', { class: 'dbg-head', text: 'Program output' }), h('div', { class: 'dbg-out-box' }, outputEl));
  // While the path or the arguments are being typed, the row of controls stays as it is.
  const focused = document.activeElement;
  const typing = pane.contains(focused) && focused.tagName === 'INPUT' && !session && !starting;
  const bar = typing ? $('#dbg-bar') : controls();
  clear(pane).append(h('div', { class: 'dbg-wrap' }, bar, h('div', { class: 'dbg' }, main, regs, asm, out)));
  if (typing) focused.focus();
}

/** When the tab opens, the panel grows just enough for the registers to fit. */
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
    id: 'rattle.toggleBreakpoint', label: 'Toggle a breakpoint on this function', keybindings: [monaco.KeyCode.F9],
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
