// The "Build and tools" and "Settings" views, and running commands.
import { app, persist } from './app.js';
import { $, h, clear, icon, toast, copyText, setButton } from './ui.js';
import { env, hasFs, isWindows, linuxSpawn, linuxExec, listDistros, shellQuote } from './desktop.js';
import { findCrate, commandsFor, labelOf, parseDiagnostics, resolveFile } from './build.js';

const SETUP = [
  'git clone https://github.com/anthropics/rattle',
  'cd rattle/rattle',
  '(cd ../antt && rustup target add x86_64-unknown-linux-musl)',
  './bootstrap.sh',
].join('\n');

let toolState = null; // result of the last toolchain check
let crateToken = 0;

async function refreshCrate() {
  const doc = app.doc;
  const token = ++crateToken;
  let crate = null;
  if (doc && (doc.store.kind === 'memory' || hasFs())) {
    try { crate = await findCrate(doc.store, doc.path); } catch { crate = null; }
  }
  if (token !== crateToken) return;
  app.crate = crate;
  app.emit('crate');
  renderTools();
}

function codeLine(text, id) {
  return h('div', { style: 'display:flex;gap:6px;align-items:center;margin-top:6px' },
    h('code', { style: 'flex:1;min-width:0;overflow-wrap:anywhere;font-size:12px;color:var(--cream)', text }),
    h('button', { class: 'btn icon small ghost', type: 'button', id, title: 'Copy the command', 'aria-label': 'Copy the command', onclick: () => copyText(text) }, icon('copy', 14)));
}

function step(n, state, title, detail, status) {
  return h('div', { class: `step ${state}` }, h('div', { class: 'sn', text: String(n) }),
    h('div', { style: 'min-width:0' }, h('div', { class: 'st', text: title }), h('div', { class: 'sd', text: detail })),
    h('div', { class: 'ss', text: status }));
}

function renderTools() {
  const view = clear($('#view-tools'));
  view.append(h('div', { class: 'pane-head' }, h('h2', { class: 'pane-title', text: 'Build' })));
  const scroll = h('div', { class: 'pane-scroll' });
  view.append(scroll);
  const crate = app.crate;
  const runnable = hasFs() && crate?.runnable;

  const card = h('div', { class: 'note', style: 'margin-top:0' });
  if (!app.doc) card.append('Open a file to see which crate it belongs to.');
  else if (!crate) {
    card.append(h('strong', { text: `${app.doc.name} is not in a crate. ` }),
      hasFs() || app.doc.store.kind === 'memory' ? 'There is no BUILD.bazel in its folder or above it.' : 'In the browser only the crates of the examples are recognized.');
  } else {
    card.append(h('div', {}, h('strong', { text: labelOf(crate) }), crate.rule ? ` · ${crate.rule}` : ''));
    if (crate.origin) card.append(h('div', { style: 'margin-top:4px', text: `In Rattle's repository: ${crate.origin}` }));
    else if (crate.moduleAbs) card.append(h('div', { style: 'margin-top:4px;overflow-wrap:anywhere', text: `Bazel module: ${crate.moduleAbs}` }));
    else card.append(h('div', { style: 'margin-top:4px', text: 'I cannot find a MODULE.bazel above it: Bazel commands would not know where to run from.' }));
    for (const command of commandsFor(crate)) {
      const row = h('div', { style: 'margin-top:12px' });
      const button = h('button', { class: `btn small ${command.id === 'check' ? 'green' : 'ghost'}`, type: 'button', id: `btn-cmd-${command.id}`, onclick: () => runCommand(command.cmd) });
      setButton(button, command.icon, command.label);
      button.disabled = !runnable || !!app.run;
      row.append(button, h('div', { style: 'margin-top:5px', text: command.help }), codeLine(command.cmd, `copy-cmd-${command.id}`));
      card.append(row);
    }
    if (crate.rule !== 'rattle_library') {
      const debug = h('button', { class: 'btn small ghost', type: 'button', id: 'btn-cmd-debug', onclick: () => app.showBottom('debug') });
      setButton(debug, 'eye', 'Debug');
      card.append(h('div', { style: 'margin-top:12px' }, debug,
        h('div', { style: 'margin-top:5px', text: 'Stops on entering the functions you mark and shows the registers. It needs gdb.' })));
    }
    if (!hasFs()) card.append(h('div', { style: 'margin-top:12px' }, 'Commands cannot run in the browser: copy them or ',
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => app.showInstallHelp() }, 'install the app')));
    else if (crate.origin) card.append(h('div', { style: 'margin-top:12px', text: 'This example lives in memory. To build it, open the folder of Rattle\'s repository.' }));
  }
  scroll.append(card);

  scroll.append(h('div', { class: 'pane-head', style: 'padding-left:7px' }, h('h2', { class: 'pane-title', text: 'Tools' }),
    hasFs() ? h('button', { class: 'btn small ghost', type: 'button', id: 'btn-check-tools', onclick: checkTools }, icon('refresh', 14), 'Check') : null));
  const steps = h('div', { class: 'steps', style: 'padding:0 0 12px' });
  const s = toolState;
  const show = (n, key, title, hint) => {
    const r = s?.[key];
    steps.append(step(n, r ? (r.ok ? 'ok' : 'bad') : '', title, r?.detail || hint, r ? (r.ok ? 'ready' : 'missing') : (s === 'checking' ? '…' : 'not checked')));
  };
  show(1, 'linux', 'Linux x86-64', isWindows() ? 'On Windows, through WSL 2' : 'Rattle only builds and runs there');
  show(2, 'bazel', 'Bazel (Bazelisk)', 'Drives the build and the proofs');
  show(3, 'gcc', 'gcc', 'The repository\'s build requires it');
  show(4, 'rattle', 'rattle compiler', 'It comes out of ./bootstrap.sh, in build/rattle');
  show(5, 'antt', 'antt', 'Checks the proofs and provides the language server');
  scroll.append(steps);

  const wizard = h('button', { class: 'btn small green', type: 'button', id: 'btn-setup', onclick: () => app.showSetup?.() });
  setButton(wizard, 'play', 'Setup wizard', 'Checks what is missing and installs each piece with a button');
  scroll.append(h('div', { style: 'padding:0 8px 12px' }, wizard));

  scroll.append(h('div', { class: 'note' },
    h('strong', { text: 'How to get the compiler. ' }),
    'It needs x86-64 Linux with AVX2, gcc, Bazelisk as bazel, and rustup. Building it from source takes 4 to 6 hours on 12 cores and needs 32 GiB of memory.',
    h('pre', { class: 'output', style: 'margin:8px 0 6px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:#121d17', text: SETUP }),
    h('button', { class: 'btn small ghost', type: 'button', id: 'btn-copy-setup', onclick: () => copyText(SETUP) }, icon('copy', 14), 'Copy'),
    h('div', { style: 'margin-top:8px' }, h('a', { href: 'https://github.com/anthropics/rattle', target: '_blank', rel: 'noopener', text: 'Rattle\'s repository on GitHub' }))));
}

async function checkTools() {
  if (!(await app.ensureAccess())) return;
  toolState = 'checking';
  renderTools();
  const distro = app.settings.distro;
  const cwd = app.crate?.moduleAbs || (app.store?.kind === 'disk' ? app.store.root : '');
  const state = {};
  if (env.platform === 'darwin') {
    state.linux = { ok: false, detail: 'This is a Mac: Rattle needs x86-64 Linux (a machine or a VM).' };
  } else if (isWindows()) {
    const distros = await listDistros();
    state.linux = distros.length ? { ok: true, detail: `WSL: ${distros.join(', ')}` } : { ok: false, detail: 'There is no WSL distribution. Install one with "wsl --install".' };
  }
  const probe = async (command) => linuxExec(command, cwd, distro, 20000);
  if (!state.linux || state.linux.ok) {
    const arch = await probe('uname -sm');
    const text = arch.stdout.trim();
    if (!state.linux) state.linux = { ok: /Linux x86_64/.test(text), detail: text || arch.stderr.trim() || 'Could not run uname' };
    else if (text && !/x86_64/.test(text)) state.linux = { ok: false, detail: `WSL is ${text}: x86_64 is required` };
    const which = async (name) => {
      const r = await probe(`command -v ${shellQuote(name)}`);
      return r.ok && r.stdout.trim() ? { ok: true, detail: r.stdout.trim().split('\n')[0] } : { ok: false, detail: `Not on the shell's PATH${r.stderr.trim() && !r.ok && r.code == null ? ` (${r.stderr.trim()})` : ''}` };
    };
    state.bazel = await which('bazel');
    state.gcc = await which('gcc');
    const rattle = await probe('if [ -x build/rattle ]; then echo "$PWD/build/rattle"; elif [ -x rattle/build/rattle ]; then echo "$PWD/rattle/build/rattle"; else command -v rattle; fi');
    state.rattle = rattle.stdout.trim() ? { ok: true, detail: rattle.stdout.trim().split('\n')[0] } : { ok: false, detail: 'There is no build/rattle in this folder and no rattle on the PATH' };
    state.antt = await which(app.settings.anttPath || 'antt');
  } else {
    for (const key of ['bazel', 'gcc', 'rattle', 'antt']) state[key] = { ok: false, detail: 'Linux is needed first' };
  }
  toolState = state;
  renderTools();
}

// ---------- Running ----------

async function saveAll() {
  for (const doc of app.docs.values()) {
    if (doc.dirty && !(await app.saveDoc(doc))) return false;
  }
  return true;
}

let launching = false;

async function runCommand(command) {
  if (app.run || launching) { toast('A command is already running. Stop it before launching another.', 'bad'); return; }
  launching = true;
  try {
    if (!(await app.ensureAccess())) return;
    if (!(await saveAll())) return;
  } finally { launching = false; }
  const cwd = app.crate?.moduleAbs || (app.store?.kind === 'disk' ? app.store.root : '');
  app.lastCommand = command;
  app.showBottom('output');
  const out = app.output;
  const input = $('#cmd-input');
  if (input) input.value = command;
  out.write(`\n$ ${command}\n`, 'o-cmd');
  if (cwd) out.write(`  in ${cwd}${isWindows() ? ' (WSL)' : ''}\n`, 'o-dim');
  const spec = linuxSpawn(command, cwd, app.settings.distro);
  const crate = app.crate;
  const store = app.store;
  let text = '';
  const started = performance.now();
  let child;
  try { child = env.desktop.childProcess.spawn(spec.file, spec.args, spec.options); } catch (error) {
    out.write(`Could not launch: ${error.message || error}\n`, 'o-err');
    return;
  }
  app.run = { child, command };
  app.problems.build = [];
  app.emit('run');
  app.emit('problems');
  let finished = false;
  const finish = async (code, note) => {
    if (finished) return;
    finished = true;
    app.run = null;
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    if (note) out.write(`${note}\n`, 'o-err');
    else if (code === 0) out.write(`✓ Finished successfully in ${seconds} s\n`, 'o-ok');
    else out.write(`✗ Exited with code ${code ?? '?'} in ${seconds} s\n`, 'o-err');
    const problems = [];
    if (store?.kind === 'disk') {
      for (const d of parseDiagnostics(text).slice(0, 200)) {
        const path = await resolveFile(d.file, store, crate, app.fileIndex).catch(() => null);
        problems.push({ severity: d.severity, message: d.message, notes: d.notes || [], source: 'build', path, name: d.file ? d.file.split('/').pop() : '', line: d.line, col: d.col });
      }
    }
    app.problems.build = problems;
    app.emit('run');
    app.emit('problems');
    renderTools();
    if (problems.some((p) => p.severity === 'error')) app.showBottom('problems');
    app.refreshTree?.();
  };
  child.stdout.on('data', (chunk) => { const clean = chunk.replace(/\u0000/g, ''); text += clean; out.write(clean); });
  child.stderr.on('data', (chunk) => { const clean = chunk.replace(/\u0000/g, ''); text += clean; out.write(clean); });
  child.on('error', (error) => finish(null, `Could not run: ${error.message || error}`));
  child.on('exit', (code) => finish(code));
  renderTools();
}

function stopCommand() {
  if (!app.run) return;
  app.output.write('Stopping…\n', 'o-dim');
  app.run.child.kill().catch(() => {});
}

// ---------- Settings ----------

function renderSettings() {
  const view = clear($('#view-settings'));
  view.append(h('div', { class: 'pane-head' }, h('h2', { class: 'pane-title', text: 'Settings' })));
  const form = h('div', { class: 'form pane-scroll' });
  view.append(form);
  const s = app.settings;
  const apply = () => {
    app.editor?.updateOptions({
      fontSize: s.fontSize, lineHeight: Math.round(s.fontSize * 1.58),
      minimap: { enabled: s.minimap }, wordWrap: s.wordWrap ? 'on' : 'off',
      'semanticHighlighting.enabled': s.semantic !== false,
    });
    app.renderMarks?.();
    app.emit('settings');
    persist();
  };
  const check = (id, label, key) => {
    const input = h('input', { type: 'checkbox', id });
    input.checked = !!s[key];
    input.addEventListener('change', () => { s[key] = input.checked; apply(); });
    return h('label', { class: 'check', for: id }, input, label);
  };
  const size = h('input', { type: 'range', id: 'set-font', min: '11', max: '20', step: '0.5', value: String(s.fontSize), style: 'accent-color:var(--mint)' });
  const sizeLabel = h('span', { text: `${s.fontSize} px` });
  size.addEventListener('input', () => { s.fontSize = Number(size.value); sizeLabel.textContent = `${s.fontSize} px`; apply(); });
  form.append(
    h('div', { class: 'field' }, h('label', { for: 'set-font' }, 'Font size · ', sizeLabel), size),
    check('set-wrap', 'Wrap long lines', 'wordWrap'),
    check('set-minimap', 'Show the minimap', 'minimap'),
    check('set-marks', 'Mark each function in the margin by what it promises', 'gutterMarks'),
    check('set-semantic', 'Color each kind of name differently: parameters, variables, fields, calls', 'semantic'),
  );
  const antt = h('input', { type: 'text', id: 'set-antt', value: s.anttPath, spellcheck: 'false', autocomplete: 'off' });
  antt.addEventListener('change', () => { s.anttPath = antt.value.trim() || 'antt'; apply(); });
  form.append(
    check('set-lsp', 'Use AnTT\'s language server for .antt files', 'lsp'),
    h('div', { class: 'field' }, h('label', { for: 'set-antt', text: 'Path of the antt program' }), antt,
      h('small', { text: 'On Linux. If it is not on the PATH, give the full path, such as ~/rattle/antt/target/release/antt.' })),
  );
  if (isWindows()) {
    const select = h('select', { id: 'set-distro' }, h('option', { value: '', text: 'The default one, or the folder\'s' }));
    listDistros().then((distros) => {
      for (const name of distros) select.append(h('option', { value: name, text: name }));
      select.value = s.distro;
    });
    select.addEventListener('change', () => { s.distro = select.value; apply(); });
    form.append(h('div', { class: 'field' }, h('label', { for: 'set-distro', text: 'WSL distribution' }), select,
      h('small', { text: 'Build commands and antt run inside WSL.' })));
  }
  if (hasFs()) {
    form.append(h('button', { class: 'btn small ghost', type: 'button', id: 'btn-permissions', style: 'align-self:flex-start', onclick: () => env.desktop.permissions.manage().catch(() => {}) }, icon('gear', 14), 'App permissions'));
  }
  form.append(h('div', { class: 'note', style: 'margin:6px 0 0' },
    h('strong', { text: 'Rattle IDE ' }), 'is by ', h('a', { href: 'https://github.com/anartz', target: '_blank', rel: 'noopener', text: 'anartz' }), ', under the ',
    h('a', { href: 'https://github.com/anartz/ide-nativo-para-rattle/blob/main/LICENSE', target: '_blank', rel: 'noopener', text: 'MIT' }), ' license. It is not an Anthropic product. The examples and the guide come from Rattle\'s repository (Apache 2.0, © 2026 Anthropic PBC). Rattle is a research preview, unaudited and unmaintained.'));
}

export function initTools() {
  app.runCommand = runCommand;
  app.stopCommand = stopCommand;
  renderTools();
  renderSettings();
  app.on('active', refreshCrate);
  app.on('desktop', () => { refreshCrate(); renderSettings(); });
  app.on('run', renderTools);
  app.on('check', async () => {
    if (!app.doc) { toast('First open a file that belongs to a crate.'); return; }
    await refreshCrate();
    if (!hasFs() || !app.crate?.runnable) {
      app.showSide('tools');
      toast(hasFs() ? 'This file is not in a crate that can be built from here.' : 'Building is not possible in the browser: here are the commands to copy.', '', 5200);
      return;
    }
    runCommand(commandsFor(app.crate)[0].cmd);
  });
}
