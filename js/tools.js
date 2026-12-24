// Vistas «Compilar y herramientas» y «Ajustes», y la ejecución de órdenes.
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

let toolState = null; // resultado de la última comprobación de herramientas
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
    h('button', { class: 'btn icon small ghost', type: 'button', id, title: 'Copiar la orden', 'aria-label': 'Copiar la orden', onclick: () => copyText(text) }, icon('copy', 14)));
}

function step(n, state, title, detail, status) {
  return h('div', { class: `step ${state}` }, h('div', { class: 'sn', text: String(n) }),
    h('div', { style: 'min-width:0' }, h('div', { class: 'st', text: title }), h('div', { class: 'sd', text: detail })),
    h('div', { class: 'ss', text: status }));
}

function renderTools() {
  const view = clear($('#view-tools'));
  view.append(h('div', { class: 'pane-head' }, h('h2', { class: 'pane-title', text: 'Compilar' })));
  const scroll = h('div', { class: 'pane-scroll' });
  view.append(scroll);
  const crate = app.crate;
  const runnable = hasFs() && crate?.runnable;

  const card = h('div', { class: 'note', style: 'margin-top:0' });
  if (!app.doc) card.append('Abre un archivo para ver a qué crate pertenece.');
  else if (!crate) {
    card.append(h('strong', { text: `${app.doc.name} no está en un crate. ` }),
      hasFs() || app.doc.store.kind === 'memory' ? 'No hay ningún BUILD.bazel en su carpeta ni por encima.' : 'En el navegador solo se reconocen los crates de los ejemplos.');
  } else {
    card.append(h('div', {}, h('strong', { text: labelOf(crate) }), crate.rule ? ` · ${crate.rule}` : ''));
    if (crate.origin) card.append(h('div', { style: 'margin-top:4px', text: `En el repositorio de Rattle: ${crate.origin}` }));
    else if (crate.moduleAbs) card.append(h('div', { style: 'margin-top:4px;overflow-wrap:anywhere', text: `Módulo de Bazel: ${crate.moduleAbs}` }));
    else card.append(h('div', { style: 'margin-top:4px', text: 'No encuentro un MODULE.bazel por encima: las órdenes de Bazel no sabrían desde dónde ejecutarse.' }));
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
      setButton(debug, 'eye', 'Depurar');
      card.append(h('div', { style: 'margin-top:12px' }, debug,
        h('div', { style: 'margin-top:5px', text: 'Para al entrar en las funciones que marques y enseña los registros. Necesita gdb.' })));
    }
    if (!hasFs()) card.append(h('div', { style: 'margin-top:12px' }, 'En el navegador no se pueden ejecutar órdenes: cópialas o ',
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => app.showInstallHelp() }, 'instala la app')));
    else if (crate.origin) card.append(h('div', { style: 'margin-top:12px', text: 'Este ejemplo vive en memoria. Para compilarlo, abre la carpeta del repositorio de Rattle.' }));
  }
  scroll.append(card);

  scroll.append(h('div', { class: 'pane-head', style: 'padding-left:7px' }, h('h2', { class: 'pane-title', text: 'Herramientas' }),
    hasFs() ? h('button', { class: 'btn small ghost', type: 'button', id: 'btn-check-tools', onclick: checkTools }, icon('refresh', 14), 'Comprobar') : null));
  const steps = h('div', { class: 'steps', style: 'padding:0 0 12px' });
  const s = toolState;
  const show = (n, key, title, hint) => {
    const r = s?.[key];
    steps.append(step(n, r ? (r.ok ? 'ok' : 'bad') : '', title, r?.detail || hint, r ? (r.ok ? 'listo' : 'falta') : (s === 'checking' ? '…' : 'sin mirar')));
  };
  show(1, 'linux', 'Linux x86-64', isWindows() ? 'En Windows, a través de WSL 2' : 'Rattle solo compila y ejecuta ahí');
  show(2, 'bazel', 'Bazel (Bazelisk)', 'Dirige la compilación y las pruebas');
  show(3, 'gcc', 'gcc', 'Lo pide la compilación del repositorio');
  show(4, 'rattle', 'Compilador rattle', 'Sale de ./bootstrap.sh, en build/rattle');
  show(5, 'antt', 'antt', 'Comprueba las pruebas y da el servidor de lenguaje');
  scroll.append(steps);

  const wizard = h('button', { class: 'btn small green', type: 'button', id: 'btn-setup', onclick: () => app.showSetup?.() });
  setButton(wizard, 'play', 'Asistente de instalación', 'Comprueba qué falta e instala cada cosa con un botón');
  scroll.append(h('div', { style: 'padding:0 8px 12px' }, wizard));

  scroll.append(h('div', { class: 'note' },
    h('strong', { text: 'Cómo conseguir el compilador. ' }),
    'Hace falta Linux x86-64 con AVX2, gcc, Bazelisk como bazel y rustup. Construirlo desde el código tarda de 4 a 6 horas con 12 núcleos y pide 32 GiB de memoria.',
    h('pre', { class: 'output', style: 'margin:8px 0 6px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:#121d17', text: SETUP }),
    h('button', { class: 'btn small ghost', type: 'button', id: 'btn-copy-setup', onclick: () => copyText(SETUP) }, icon('copy', 14), 'Copiar'),
    h('div', { style: 'margin-top:8px' }, h('a', { href: 'https://github.com/anthropics/rattle', target: '_blank', rel: 'noopener', text: 'Repositorio de Rattle en GitHub' }))));
}

async function checkTools() {
  if (!(await app.ensureAccess())) return;
  toolState = 'checking';
  renderTools();
  const distro = app.settings.distro;
  const cwd = app.crate?.moduleAbs || (app.store?.kind === 'disk' ? app.store.root : '');
  const state = {};
  if (env.platform === 'darwin') {
    state.linux = { ok: false, detail: 'Esto es un Mac: Rattle necesita Linux x86-64 (una máquina o una VM).' };
  } else if (isWindows()) {
    const distros = await listDistros();
    state.linux = distros.length ? { ok: true, detail: `WSL: ${distros.join(', ')}` } : { ok: false, detail: 'No hay ninguna distribución de WSL. Instala una con «wsl --install».' };
  }
  const probe = async (command) => linuxExec(command, cwd, distro, 20000);
  if (!state.linux || state.linux.ok) {
    const arch = await probe('uname -sm');
    const text = arch.stdout.trim();
    if (!state.linux) state.linux = { ok: /Linux x86_64/.test(text), detail: text || arch.stderr.trim() || 'No pude ejecutar uname' };
    else if (text && !/x86_64/.test(text)) state.linux = { ok: false, detail: `WSL es ${text}: hace falta x86_64` };
    const which = async (name) => {
      const r = await probe(`command -v ${shellQuote(name)}`);
      return r.ok && r.stdout.trim() ? { ok: true, detail: r.stdout.trim().split('\n')[0] } : { ok: false, detail: `No está en el PATH de la shell${r.stderr.trim() && !r.ok && r.code == null ? ` (${r.stderr.trim()})` : ''}` };
    };
    state.bazel = await which('bazel');
    state.gcc = await which('gcc');
    const rattle = await probe('if [ -x build/rattle ]; then echo "$PWD/build/rattle"; elif [ -x rattle/build/rattle ]; then echo "$PWD/rattle/build/rattle"; else command -v rattle; fi');
    state.rattle = rattle.stdout.trim() ? { ok: true, detail: rattle.stdout.trim().split('\n')[0] } : { ok: false, detail: 'No hay build/rattle en esta carpeta ni rattle en el PATH' };
    state.antt = await which(app.settings.anttPath || 'antt');
  } else {
    for (const key of ['bazel', 'gcc', 'rattle', 'antt']) state[key] = { ok: false, detail: 'Primero hace falta Linux' };
  }
  toolState = state;
  renderTools();
}

// ---------- Ejecutar ----------

async function saveAll() {
  for (const doc of app.docs.values()) {
    if (doc.dirty && !(await app.saveDoc(doc))) return false;
  }
  return true;
}

let launching = false;

async function runCommand(command) {
  if (app.run || launching) { toast('Ya hay una orden en marcha. Detenla antes de lanzar otra.', 'bad'); return; }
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
  if (cwd) out.write(`  en ${cwd}${isWindows() ? ' (WSL)' : ''}\n`, 'o-dim');
  const spec = linuxSpawn(command, cwd, app.settings.distro);
  const crate = app.crate;
  const store = app.store;
  let text = '';
  const started = performance.now();
  let child;
  try { child = env.desktop.childProcess.spawn(spec.file, spec.args, spec.options); } catch (error) {
    out.write(`No se pudo lanzar: ${error.message || error}\n`, 'o-err');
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
    else if (code === 0) out.write(`✓ Terminó bien en ${seconds} s\n`, 'o-ok');
    else out.write(`✗ Terminó con código ${code ?? '?'} en ${seconds} s\n`, 'o-err');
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
  child.on('error', (error) => finish(null, `No se pudo ejecutar: ${error.message || error}`));
  child.on('exit', (code) => finish(code));
  renderTools();
}

function stopCommand() {
  if (!app.run) return;
  app.output.write('Deteniendo…\n', 'o-dim');
  app.run.child.kill().catch(() => {});
}

// ---------- Ajustes ----------

function renderSettings() {
  const view = clear($('#view-settings'));
  view.append(h('div', { class: 'pane-head' }, h('h2', { class: 'pane-title', text: 'Ajustes' })));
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
    h('div', { class: 'field' }, h('label', { for: 'set-font' }, 'Tamaño de letra · ', sizeLabel), size),
    check('set-wrap', 'Ajustar las líneas largas', 'wordWrap'),
    check('set-minimap', 'Mostrar el minimapa', 'minimap'),
    check('set-marks', 'Marcar cada función en el margen según lo que promete', 'gutterMarks'),
    check('set-semantic', 'Dar un color a cada clase de nombre: parámetros, variables, campos, llamadas', 'semantic'),
  );
  const antt = h('input', { type: 'text', id: 'set-antt', value: s.anttPath, spellcheck: 'false', autocomplete: 'off' });
  antt.addEventListener('change', () => { s.anttPath = antt.value.trim() || 'antt'; apply(); });
  form.append(
    check('set-lsp', 'Usar el servidor de lenguaje de AnTT en los archivos .antt', 'lsp'),
    h('div', { class: 'field' }, h('label', { for: 'set-antt', text: 'Ruta del programa antt' }), antt,
      h('small', { text: 'En Linux. Si no está en el PATH, pon la ruta completa, como ~/rattle/antt/target/release/antt.' })),
  );
  if (isWindows()) {
    const select = h('select', { id: 'set-distro' }, h('option', { value: '', text: 'La predeterminada, o la de la carpeta' }));
    listDistros().then((distros) => {
      for (const name of distros) select.append(h('option', { value: name, text: name }));
      select.value = s.distro;
    });
    select.addEventListener('change', () => { s.distro = select.value; apply(); });
    form.append(h('div', { class: 'field' }, h('label', { for: 'set-distro', text: 'Distribución de WSL' }), select,
      h('small', { text: 'Las órdenes de compilación y antt se ejecutan dentro de WSL.' })));
  }
  if (hasFs()) {
    form.append(h('button', { class: 'btn small ghost', type: 'button', id: 'btn-permissions', style: 'align-self:flex-start', onclick: () => env.desktop.permissions.manage().catch(() => {}) }, icon('gear', 14), 'Permisos de la app'));
  }
  form.append(h('div', { class: 'note', style: 'margin:6px 0 0' },
    h('strong', { text: 'Rattle IDE ' }), 'es de ', h('a', { href: 'https://github.com/anartz', target: '_blank', rel: 'noopener', text: 'anartz' }), ', bajo licencia ',
    h('a', { href: 'https://github.com/anartz/ide-nativo-para-rattle/blob/main/LICENSE', target: '_blank', rel: 'noopener', text: 'MIT' }), '. No es un producto de Anthropic. Los ejemplos y la guía vienen del repositorio de Rattle (Apache 2.0, © 2026 Anthropic PBC). Rattle es una vista previa de investigación, sin auditar y sin mantenimiento.'));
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
    if (!app.doc) { toast('Abre primero un archivo de un crate.'); return; }
    await refreshCrate();
    if (!hasFs() || !app.crate?.runnable) {
      app.showSide('tools');
      toast(hasFs() ? 'Este archivo no está en un crate que se pueda compilar desde aquí.' : 'En el navegador no se puede compilar: aquí tienes las órdenes para copiarlas.', '', 5200);
      return;
    }
    runCommand(commandsFor(app.crate)[0].cmd);
  });
}
