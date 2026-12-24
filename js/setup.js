// Asistente de instalación: comprueba qué falta para compilar Rattle y ejecuta cada paso con un botón.
// Los pasos son los del README de Rattle: Linux x86-64, gcc, Bazelisk como `bazel`, rustup, clonar y ./bootstrap.sh.
import { app, persist } from './app.js';
import { h, clear, icon, modal, toast, copyText, setButton } from './ui.js';
import { env, hasFs, isWindows, listDistros, linuxSpawn, linuxExec, accessState } from './desktop.js';
import { hasTerminal, typeInTerminal } from './terminal.js';

export const REPO_URL = 'https://github.com/anthropics/rattle';
const BAZELISK_URL = 'https://github.com/bazelbuild/bazelisk/releases/latest/download/bazelisk-linux-amd64';
// Donde dejan sus programas Bazelisk (instalado aquí) y rustup.
const PATHS = 'export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"';
const MAX_LOG = 60000;

/** Una carpeta escrita como `~/rattle`, lista para una orden de shell: `"$HOME"/'rattle'`. */
export function shellDir(dir) {
  const clean = String(dir || '').trim().replace(/\/+$/, '') || '~/rattle';
  const quote = (text) => `'${text.replace(/'/g, `'\\''`)}'`;
  if (clean === '~') return '"$HOME"';
  if (clean.startsWith('~/')) return `"$HOME"/${quote(clean.slice(2))}`;
  return quote(clean);
}

/** La orden que mira, de una vez, todo lo que el asistente necesita saber. Escribe líneas `clave=valor`. */
export function probeScript(dir) {
  const repo = shellDir(dir);
  return [
    PATHS,
    'echo "system=$(uname -sm)"',
    'grep -qw avx2 /proc/cpuinfo 2>/dev/null && echo avx2=yes',
    'echo "memory=$(awk \'/MemTotal/ {print $2}\' /proc/meminfo 2>/dev/null)"',
    'echo "disk=$(df -Pk "$HOME" 2>/dev/null | awk \'NR==2 {print $4}\')"',
    'echo "home=$HOME"',
    'for tool in gcc git curl bazel rustup; do echo "$tool=$(command -v $tool)"; done',
    `repo=${repo}`,
    'echo "repo=$repo"',
    '[ -f "$repo/rattle/bootstrap.sh" ] && echo cloned=yes',
    '[ -x "$repo/rattle/build/rattle" ] && echo compiler=yes',
    'pid=$(cat "$repo/rattle/bootstrap.pid" 2>/dev/null)',
    'if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then echo "running=$pid"; echo "started=$(stat -c %Y "$repo/rattle/bootstrap.pid")"; echo "now=$(date +%s)"; fi',
    '[ -f "$repo/rattle/bootstrap.log" ] && echo logged=yes',
    'true',
  ].join('\n');
}

/** Lo que dijo la comprobación, ya en números y nombres. */
export function parseProbe(text) {
  const raw = {};
  for (const line of String(text).split(/\r?\n/)) {
    const at = line.indexOf('=');
    if (at > 0) raw[line.slice(0, at)] = line.slice(at + 1).trim();
  }
  const gib = (kilobytes) => (Number(kilobytes) > 0 ? Number(kilobytes) / 1048576 : 0);
  return {
    system: raw.system || '', linux: /^Linux x86_64$/.test(raw.system || ''),
    avx2: raw.avx2 === 'yes', memory: gib(raw.memory), disk: gib(raw.disk), home: raw.home || '',
    tools: Object.fromEntries(['gcc', 'git', 'curl', 'bazel', 'rustup'].map((tool) => [tool, raw[tool] || ''])),
    repo: raw.repo || '', cloned: raw.cloned === 'yes', compiler: raw.compiler === 'yes',
    running: raw.running || '', elapsed: raw.running ? Math.max(0, Number(raw.now) - Number(raw.started)) : 0, logged: raw.logged === 'yes',
  };
}

export function duration(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return 'menos de un minuto';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/**
 * Los pasos, con su estado y lo que se puede hacer en cada uno.
 *  state: 'ok' | 'todo' | 'bad' | 'running' | 'wait' (depende de uno anterior).
 *  action: { label, command, mode } con mode 'run' (se ejecuta aquí), 'terminal' (pide contraseña: va a la terminal) o 'background'.
 */
export function stepsFor(s, { platform = 'linux', distros = [], dir = '~/rattle', checked = false } = {}) {
  const repo = shellDir(dir);
  const steps = [];
  const add = (step) => { steps.push(step); return step.state === 'ok'; };

  let linux;
  if (platform === 'darwin') linux = add({ id: 'linux', title: 'Linux x86-64', state: 'bad', detail: 'Esto es un Mac. Rattle solo compila y se ejecuta en Linux x86-64: hace falta una máquina o una máquina virtual con Linux.' });
  else if (platform === 'win32' && !distros.length) linux = add({ id: 'linux', title: 'Linux x86-64, con WSL 2', state: 'todo', detail: 'No hay ninguna distribución de WSL. Abre PowerShell como administrador, ejecuta esta orden y reinicia el equipo.', manual: 'wsl --install -d Ubuntu' });
  else if (!s) linux = add({ id: 'linux', title: platform === 'win32' ? 'Linux x86-64, con WSL 2' : 'Linux x86-64', state: 'todo', detail: 'Sin comprobar todavía.' });
  else linux = add({ id: 'linux', title: platform === 'win32' ? 'Linux x86-64, con WSL 2' : 'Linux x86-64', state: s.linux ? 'ok' : 'bad', detail: s.linux ? (platform === 'win32' ? `WSL: ${distros.join(', ')}` : s.system) : `Esto es ${s.system || 'un sistema que no reconozco'}: hace falta Linux x86_64.` });
  const blocked = (id, title) => add({ id, title, state: 'wait', detail: 'Antes hay que resolver los pasos de arriba.' });
  if (!linux || !s) {
    for (const [id, title] of [['machine', 'Una máquina suficiente'], ['basics', 'gcc, git y curl'], ['bazel', 'Bazelisk, con el nombre bazel'], ['rustup', 'rustup'], ['repo', 'El código de Rattle'], ['compiler', 'El compilador'], ['check', 'Primera comprobación']]) blocked(id, title);
    return steps;
  }

  const facts = `${s.avx2 ? 'AVX2' : 'sin AVX2'} · ${s.memory.toFixed(0)} GiB de memoria · ${s.disk.toFixed(0)} GB libres`;
  const machineOk = s.avx2 && s.memory >= 15 && s.disk >= 10;
  add({ id: 'machine', title: 'Una máquina suficiente', state: machineOk ? 'ok' : 'bad',
    detail: !machineOk ? `${facts}. Rattle pide AVX2, 16 GiB de memoria y unos 10 GB de disco.`
      : s.memory < 30 && !s.compiler ? `${facts}. Para usar Rattle basta; construir el compilador pide 32 GiB, y con menos puede quedarse sin memoria.` : facts });

  const missing = ['gcc', 'git', 'curl'].filter((tool) => !s.tools[tool]);
  const basics = add({ id: 'basics', title: 'gcc, git y curl', state: missing.length ? 'todo' : 'ok',
    detail: missing.length ? `Falta ${missing.join(', ')}. Instalarlo pide tu contraseña, así que la orden va a la terminal. En Debian y Ubuntu es esta.` : 'Están los tres.',
    action: missing.length ? { label: 'Llevar a la terminal', mode: 'terminal', command: `sudo apt-get update && sudo apt-get install -y ${missing.join(' ')}` } : null });

  const bazel = add({ id: 'bazel', title: 'Bazelisk, con el nombre bazel', state: s.tools.bazel ? 'ok' : basics ? 'todo' : 'wait',
    detail: s.tools.bazel || 'Dirige la compilación y descarga la versión de Bazel que pide Rattle. Se instala en ~/.local/bin, sin contraseña.',
    action: s.tools.bazel ? null : { label: 'Instalar', mode: 'run', command: `mkdir -p "$HOME/.local/bin" && curl -fsSL -o "$HOME/.local/bin/bazel" ${BAZELISK_URL} && chmod +x "$HOME/.local/bin/bazel"` } });

  const rustup = add({ id: 'rustup', title: 'rustup', state: s.tools.rustup ? 'ok' : basics ? 'todo' : 'wait',
    detail: s.tools.rustup || 'Hace falta para construir AnTT, que es quien compila el primer compilador. Se instala en ~/.cargo, sin contraseña.',
    action: s.tools.rustup ? null : { label: 'Instalar', mode: 'run', command: "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y" } });

  const cloned = add({ id: 'repo', title: 'El código de Rattle', state: s.cloned ? 'ok' : basics ? 'todo' : 'wait',
    detail: s.cloned ? s.repo : `Se clona de GitHub en ${dir}.`,
    action: s.cloned ? null : { label: 'Clonar', mode: 'run', command: `git clone ${REPO_URL} ${repo}` } });

  const ready = basics && bazel && rustup && cloned;
  const compiler = add({ id: 'compiler', title: 'El compilador', state: s.compiler && !s.running ? 'ok' : s.running ? 'running' : ready ? 'todo' : 'wait',
    detail: s.running ? `Compilando: lleva ${duration(s.elapsed)}. Una compilación sana puede pasar una hora sin escribir nada.`
      : s.compiler ? `${s.repo}/rattle/build/rattle`
      : `./bootstrap.sh tarda de 4 a 6 horas con 12 núcleos. Sigue aunque cierres el asistente${platform === 'win32' ? '; en Windows deja el IDE abierto para que WSL no se detenga' : ''}.`,
    action: s.compiler || s.running ? null : { label: 'Empezar a compilar', mode: 'background',
      command: `cd ${repo}/rattle && (cd ../antt && rustup target add x86_64-unknown-linux-musl) && { nohup setsid ./bootstrap.sh > bootstrap.log 2>&1 < /dev/null & echo $! > bootstrap.pid; }` } });

  add({ id: 'check', title: 'Primera comprobación', state: checked ? 'ok' : compiler ? 'todo' : 'wait',
    detail: checked ? 'El programa de ejemplo se demostró y se ejecutó.' : 'Demuestra y ejecuta un programa de ejemplo que copia su entrada. La primera vez comprueba la lógica y la biblioteca estándar: unos 5 minutos con 12 núcleos.',
    action: checked || !compiler ? null : { label: 'Comprobar', mode: 'run', command: `cd ${repo}/rattle && echo hello | bazel run //tests/programs/cat` } });
  return steps;
}

// ---------- Estado ----------

let state = null;        // la última comprobación
let distros = [];
let probing = false;
let running = null;      // { id, child } del paso en marcha
let checked = false;
let logText = '';
let tail = null;         // el proceso que sigue bootstrap.log
let watcher = 0;
let host = null;         // el cuerpo del diálogo, si está abierto
let closeDialog = null;

const dirOf = () => app.settings.setupDir || '~/rattle';

function log(text) {
  logText = (logText + text).slice(-MAX_LOG);
  const box = host?.querySelector('#setup-log');
  if (!box) return;
  const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.textContent = logText;
  if (stick) box.scrollTop = box.scrollHeight;
}

async function probe() {
  if (!hasFs() || probing) return state;
  probing = true;
  render();
  try {
    distros = isWindows() ? await listDistros() : [];
    if (env.platform === 'darwin' || (isWindows() && !distros.length)) state = null;
    else {
      const result = await linuxExec(probeScript(dirOf()), '', app.settings.distro, 30000);
      state = result.stdout.trim() ? parseProbe(result.stdout) : null;
      if (!state && result.stderr.trim()) log(`${result.stderr.trim()}\n`);
    }
  } finally { probing = false; }
  if (state?.cloned) rememberRepo();
  if (state?.running) { follow(); watch(); }
  render();
  return state;
}

/** Guarda dónde quedó Rattle, para «Nuevo proyecto» y para abrir su carpeta. */
function rememberRepo() {
  const distro = app.settings.distro || distros[0] || '';
  const native = isWindows() ? (distro ? `\\\\wsl.localhost\\${distro}${state.repo.replace(/\//g, '\\')}` : '') : state.repo;
  if (native && app.settings.rattleRepo !== native) { app.settings.rattleRepo = native; persist(); }
}

function spawnShell(command) {
  const spec = linuxSpawn(`${PATHS}\n${command}`, '', app.settings.distro);
  return env.desktop.childProcess.spawn(spec.file, spec.args, spec.options);
}

/** Sigue bootstrap.log mientras la compilación esté viva. */
function follow() {
  if (tail || !state?.running) return;
  let child;
  try { child = spawnShell(`tail --pid=${state.running} -n 200 -f ${shellDir(dirOf())}/rattle/bootstrap.log`); } catch { return; }
  tail = child;
  child.stdout.on('data', (chunk) => log(chunk));
  child.on('error', () => { if (tail === child) tail = null; });
  child.on('exit', () => { if (tail === child) { tail = null; probe().then(finished); } });
}

/** Vigila la compilación larga aunque el asistente esté cerrado, y avisa al terminar. */
function watch() {
  clearInterval(watcher);
  watcher = setInterval(async () => {
    if (probing || running) return;
    const before = state?.running;
    await probe();
    if (before && !state?.running) finished();
  }, 60000);
}

let announced = false;
function finished() {
  if (!state || state.running || announced) return;
  clearInterval(watcher);
  announced = true;
  if (app.settings.setupWatching) { app.settings.setupWatching = false; persist(); }
  const text = state.compiler ? 'El compilador de Rattle está listo.' : 'La compilación de Rattle se paró sin dejar el compilador. Mira bootstrap.log.';
  toast(text, state.compiler ? 'good' : 'bad', 12000);
  env.desktop?.notification?.show({ body: text }).catch(() => {});
  app.emit('setup');
}

async function runStep(step) {
  if (running || !step.action || !(await app.ensureAccess())) return;
  const { mode, command } = step.action;
  if (mode === 'terminal') {
    app.openTerminal?.(isWindows() ? 'wsl' : undefined);
    for (let tries = 0; tries < 40 && !hasTerminal(); tries++) await new Promise((resolve) => setTimeout(resolve, 150));
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (!typeInTerminal(command)) { copyText(command); toast('No pude escribir en la terminal: la orden está copiada, pégala tú.', 'bad', 6000); return; }
    toast('La orden está escrita en la terminal. Pulsa Intro allí, y vuelve aquí a «Comprobar» cuando acabe.', '', 8000);
    closeDialog?.(true);
    return;
  }
  if (mode === 'background') {
    // El aviso del final necesita permiso, y hay que pedirlo ahora que la persona ha pulsado.
    env.desktop?.permissions?.request?.(['notifications']).catch(() => {});
    announced = false;
    app.settings.setupWatching = true;
    persist();
  }
  log(`\n$ ${command.split('\n')[0].slice(0, 160)}\n`);
  let child;
  try { child = spawnShell(command); } catch (error) { log(`${error.message || error}\n`); return; }
  running = { id: step.id, child };
  render();
  child.stdout.on('data', (chunk) => log(chunk.replace(/\u0000/g, '')));
  child.stderr.on('data', (chunk) => log(chunk.replace(/\u0000/g, '')));
  const done = async (code, failure = '') => {
    if (running?.child !== child) return;
    running = null;
    if (failure) log(`${failure}\n`);
    log(code !== 0 ? `✗ Terminó con código ${code ?? '?'}\n` : mode === 'background' ? '✓ Compilación en marcha. Su salida va a bootstrap.log.\n' : '✓ Hecho\n');
    if (step.id === 'check' && code === 0) checked = true;
    await probe();
  };
  child.on('error', (error) => done(null, String(error.message || error)));
  child.on('exit', (code) => done(code));
}

function stopStep() {
  running?.child.kill().catch(() => {});
}

// ---------- Vista ----------

const LABEL = { ok: 'listo', todo: 'falta', bad: 'no vale', running: 'en marcha', wait: 'después' };

function render() {
  if (!host) return;
  const steps = stepsFor(state, { platform: env.platform || 'linux', distros, dir: dirOf(), checked });
  const list = h('div', { class: 'steps setup-steps', id: 'setup-steps' });
  steps.forEach((step, k) => {
    const busy = running?.id === step.id;
    const side = h('div', { class: 'setup-side' }, h('div', { class: 'ss', text: busy ? 'en marcha' : LABEL[step.state] }));
    if (step.action && hasFs() && !busy) {
      const button = h('button', { class: `btn small ${step.state === 'todo' ? 'green' : 'ghost'}`, type: 'button', id: `setup-run-${step.id}`, onclick: () => runStep(step) });
      setButton(button, step.action.mode === 'terminal' ? 'terminal' : 'play', step.action.label);
      button.disabled = !!running || probing;
      side.append(button);
    }
    if (busy) side.append(h('button', { class: 'btn small danger', type: 'button', id: 'setup-stop', onclick: stopStep }, icon('stop', 14), 'Detener'));
    const text = h('div', { style: 'min-width:0' }, h('div', { class: 'st', text: step.title }), h('div', { class: 'sd', text: step.detail }));
    const order = step.manual || (!hasFs() && step.action?.command);
    if (order) {
      text.append(h('div', { class: 'setup-command' }, h('code', { text: order }),
        h('button', { class: 'btn icon small ghost', type: 'button', title: 'Copiar la orden', 'aria-label': 'Copiar la orden', onclick: () => copyText(order) }, icon('copy', 13))));
    }
    list.append(h('div', { class: `step ${step.state === 'ok' ? 'ok' : step.state === 'bad' ? 'bad' : ''}${busy || step.state === 'running' ? ' busy' : ''}`, dataset: { step: step.id, state: step.state } },
      h('div', { class: 'sn', text: String(k + 1) }), text, side));
  });

  const where = h('input', { type: 'text', class: 'input', id: 'setup-dir', value: dirOf(), spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Carpeta donde poner Rattle' });
  where.disabled = !hasFs() || !!running || !!state?.running;
  where.addEventListener('change', () => { app.settings.setupDir = where.value.trim() || '~/rattle'; persist(); probe(); });
  const again = h('button', { class: 'btn small ghost', type: 'button', id: 'setup-probe', onclick: () => probe() }, icon('refresh', 14), probing ? 'Comprobando…' : 'Comprobar');
  again.disabled = probing || !hasFs();
  const all = steps.every((step) => step.state === 'ok' || step.id === 'check');
  const openRepo = h('button', { class: 'btn small ghost', type: 'button', id: 'setup-open', onclick: () => { closeDialog?.(true); app.openFolder?.(app.settings.rattleRepo); } }, icon('folderOpen', 14), 'Abrir la carpeta de Rattle');

  clear(host).append(
    h('p', { text: hasFs()
      ? 'Cada paso se comprueba solo. Lo que falte se instala con su botón, y aquí abajo ves lo que va escribiendo.'
      : 'Estos son los pasos y sus órdenes. Instalado como app, el asistente los comprueba y los ejecuta por ti.' }),
    h('div', { class: 'field setup-where' }, h('label', { for: 'setup-dir', text: 'Dónde poner Rattle' }), h('div', { class: 'setup-row' }, where, again)),
    list,
    hasFs() ? h('pre', { class: 'output setup-log', id: 'setup-log', 'aria-label': 'Salida de los pasos', text: logText }) : null,
    all && state?.cloned && app.settings.rattleRepo ? h('div', { class: 'setup-done' }, h('strong', { text: 'Todo listo. ' }), 'Ya puedes abrir la carpeta de Rattle o crear tu proyecto con «Nuevo proyecto».', openRepo) : null);
  const box = host.querySelector('#setup-log');
  if (box) box.scrollTop = box.scrollHeight;
}

export function showSetup() {
  const opened = modal({
    title: 'Instalar Rattle paso a paso',
    className: 'setup',
    build: (body, close) => { host = body; closeDialog = close; render(); if (hasFs()) app.ensureAccess().then((ok) => { if (ok && host === body) probe(); }); },
    actions: [{ label: 'Cerrar', kind: 'green', value: true }],
  });
  opened.then(() => { host = null; closeDialog = null; });
  return opened;
}

export function initSetup() {
  app.showSetup = showSetup;
  // Si se dejó una compilación en marcha, se vuelve a vigilar sin preguntar nada.
  app.on('desktop', async () => {
    if (!app.settings.setupWatching || !hasFs()) return;
    if ((await accessState().catch(() => '')) !== 'granted') return;
    await probe();
    if (!state?.running) finished();
  });
}
