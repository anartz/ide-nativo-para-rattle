// Setup wizard: checks what is missing to build Rattle and runs each step with a button.
// The steps are those of Rattle's README: x86-64 Linux, gcc, Bazelisk as `bazel`, rustup, clone and ./bootstrap.sh.
import { app, persist } from './app.js';
import { h, clear, icon, modal, toast, copyText, setButton } from './ui.js';
import { env, hasFs, isWindows, listDistros, linuxSpawn, linuxExec, accessState } from './desktop.js';
import { hasTerminal, typeInTerminal } from './terminal.js';

export const REPO_URL = 'https://github.com/anthropics/rattle';
const BAZELISK_URL = 'https://github.com/bazelbuild/bazelisk/releases/latest/download/bazelisk-linux-amd64';
// Where Bazelisk (installed here) and rustup leave their programs.
const PATHS = 'export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"';
const MAX_LOG = 60000;

/** A folder written as `~/rattle`, ready for a shell command: `"$HOME"/'rattle'`. */
export function shellDir(dir) {
  const clean = String(dir || '').trim().replace(/\/+$/, '') || '~/rattle';
  const quote = (text) => `'${text.replace(/'/g, `'\\''`)}'`;
  if (clean === '~') return '"$HOME"';
  if (clean.startsWith('~/')) return `"$HOME"/${quote(clean.slice(2))}`;
  return quote(clean);
}

/** The command that looks, in one go, at everything the wizard needs to know. It prints `key=value` lines. */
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

/** What the check said, already as numbers and names. */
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
  if (minutes < 1) return 'less than a minute';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/**
 * The steps, with their state and what can be done in each.
 *  state: 'ok' | 'todo' | 'bad' | 'running' | 'wait' (it depends on an earlier one).
 *  action: { label, command, mode } with mode 'run' (it runs here), 'terminal' (it asks for a password: it goes to the terminal) or 'background'.
 */
export function stepsFor(s, { platform = 'linux', distros = [], dir = '~/rattle', checked = false } = {}) {
  const repo = shellDir(dir);
  const steps = [];
  const add = (step) => { steps.push(step); return step.state === 'ok'; };

  let linux;
  if (platform === 'darwin') linux = add({ id: 'linux', title: 'Linux x86-64', state: 'bad', detail: 'This is a Mac. Rattle only builds and runs on x86-64 Linux: you need a machine or a virtual machine with Linux.' });
  else if (platform === 'win32' && !distros.length) linux = add({ id: 'linux', title: 'x86-64 Linux, with WSL 2', state: 'todo', detail: 'There is no WSL distribution. Open PowerShell as administrator, run this command and restart the computer.', manual: 'wsl --install -d Ubuntu' });
  else if (!s) linux = add({ id: 'linux', title: platform === 'win32' ? 'x86-64 Linux, with WSL 2' : 'Linux x86-64', state: 'todo', detail: 'Not checked yet.' });
  else linux = add({ id: 'linux', title: platform === 'win32' ? 'x86-64 Linux, with WSL 2' : 'Linux x86-64', state: s.linux ? 'ok' : 'bad', detail: s.linux ? (platform === 'win32' ? `WSL: ${distros.join(', ')}` : s.system) : `This is ${s.system || 'a system I do not recognize'}: x86_64 Linux is needed.` });
  const blocked = (id, title) => add({ id, title, state: 'wait', detail: 'The steps above have to be settled first.' });
  if (!linux || !s) {
    for (const [id, title] of [['machine', 'A machine that is enough'], ['basics', 'gcc, git and curl'], ['bazel', 'Bazelisk, under the name bazel'], ['rustup', 'rustup'], ['repo', 'Rattle\'s source'], ['compiler', 'The compiler'], ['check', 'First check']]) blocked(id, title);
    return steps;
  }

  const facts = `${s.avx2 ? 'AVX2' : 'no AVX2'} · ${s.memory.toFixed(0)} GiB of memory · ${s.disk.toFixed(0)} GB free`;
  const machineOk = s.avx2 && s.memory >= 15 && s.disk >= 10;
  add({ id: 'machine', title: 'A machine that is enough', state: machineOk ? 'ok' : 'bad',
    detail: !machineOk ? `${facts}. Rattle asks for AVX2, 16 GiB of memory and about 10 GB of disk.`
      : s.memory < 30 && !s.compiler ? `${facts}. That is enough to use Rattle; building the compiler asks for 32 GiB, and with less it may run out of memory.` : facts });

  const missing = ['gcc', 'git', 'curl'].filter((tool) => !s.tools[tool]);
  const basics = add({ id: 'basics', title: 'gcc, git and curl', state: missing.length ? 'todo' : 'ok',
    detail: missing.length ? `${missing.join(', ')} is missing. Installing it asks for your password, so the command goes to the terminal. On Debian and Ubuntu it is this one.` : 'All three are there.',
    action: missing.length ? { label: 'Send to the terminal', mode: 'terminal', command: `sudo apt-get update && sudo apt-get install -y ${missing.join(' ')}` } : null });

  const bazel = add({ id: 'bazel', title: 'Bazelisk, under the name bazel', state: s.tools.bazel ? 'ok' : basics ? 'todo' : 'wait',
    detail: s.tools.bazel || 'It drives the build and downloads the version of Bazel that Rattle asks for. It is installed in ~/.local/bin, with no password.',
    action: s.tools.bazel ? null : { label: 'Install', mode: 'run', command: `mkdir -p "$HOME/.local/bin" && curl -fsSL -o "$HOME/.local/bin/bazel" ${BAZELISK_URL} && chmod +x "$HOME/.local/bin/bazel"` } });

  const rustup = add({ id: 'rustup', title: 'rustup', state: s.tools.rustup ? 'ok' : basics ? 'todo' : 'wait',
    detail: s.tools.rustup || 'It is needed to build AnTT, which is what compiles the first compiler. It is installed in ~/.cargo, with no password.',
    action: s.tools.rustup ? null : { label: 'Install', mode: 'run', command: "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y" } });

  const cloned = add({ id: 'repo', title: 'Rattle\'s source', state: s.cloned ? 'ok' : basics ? 'todo' : 'wait',
    detail: s.cloned ? s.repo : `It is cloned from GitHub into ${dir}.`,
    action: s.cloned ? null : { label: 'Clone', mode: 'run', command: `git clone ${REPO_URL} ${repo}` } });

  const ready = basics && bazel && rustup && cloned;
  const compiler = add({ id: 'compiler', title: 'The compiler', state: s.compiler && !s.running ? 'ok' : s.running ? 'running' : ready ? 'todo' : 'wait',
    detail: s.running ? `Building: ${duration(s.elapsed)} so far. A healthy build can go an hour without printing anything.`
      : s.compiler ? `${s.repo}/rattle/build/rattle`
      : `./bootstrap.sh takes 4 to 6 hours on 12 cores. It goes on even if you close the wizard${platform === 'win32' ? '; on Windows keep the IDE open so that WSL does not stop' : ''}.`,
    action: s.compiler || s.running ? null : { label: 'Start building', mode: 'background',
      command: `cd ${repo}/rattle && (cd ../antt && rustup target add x86_64-unknown-linux-musl) && { nohup setsid ./bootstrap.sh > bootstrap.log 2>&1 < /dev/null & echo $! > bootstrap.pid; }` } });

  add({ id: 'check', title: 'First check', state: checked ? 'ok' : compiler ? 'todo' : 'wait',
    detail: checked ? 'The example program was proved and run.' : 'It proves and runs an example program that copies its input. The first time it checks the logic and the standard library: about 5 minutes on 12 cores.',
    action: checked || !compiler ? null : { label: 'Check', mode: 'run', command: `cd ${repo}/rattle && echo hello | bazel run //tests/programs/cat` } });
  return steps;
}

// ---------- State ----------

let state = null;        // the last check
let distros = [];
let probing = false;
let running = null;      // { id, child } of the running step
let checked = false;
let logText = '';
let tail = null;         // the process that follows bootstrap.log
let watcher = 0;
let host = null;         // the body of the dialog, when it is open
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

/** Remembers where Rattle ended up, for "New project" and for opening its folder. */
function rememberRepo() {
  const distro = app.settings.distro || distros[0] || '';
  const native = isWindows() ? (distro ? `\\\\wsl.localhost\\${distro}${state.repo.replace(/\//g, '\\')}` : '') : state.repo;
  if (native && app.settings.rattleRepo !== native) { app.settings.rattleRepo = native; persist(); }
}

function spawnShell(command) {
  const spec = linuxSpawn(`${PATHS}\n${command}`, '', app.settings.distro);
  return env.desktop.childProcess.spawn(spec.file, spec.args, spec.options);
}

/** Follows bootstrap.log while the build is alive. */
function follow() {
  if (tail || !state?.running) return;
  let child;
  try { child = spawnShell(`tail --pid=${state.running} -n 200 -f ${shellDir(dirOf())}/rattle/bootstrap.log`); } catch { return; }
  tail = child;
  child.stdout.on('data', (chunk) => log(chunk));
  child.on('error', () => { if (tail === child) tail = null; });
  child.on('exit', () => { if (tail === child) { tail = null; probe().then(finished); } });
}

/** Watches the long build even when the wizard is closed, and tells you when it ends. */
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
  const text = state.compiler ? 'Rattle\'s compiler is ready.' : 'The build of Rattle stopped without leaving the compiler. Look at bootstrap.log.';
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
    if (!typeInTerminal(command)) { copyText(command); toast('I could not type into the terminal: the command is copied, paste it yourself.', 'bad', 6000); return; }
    toast('The command is typed into the terminal. Press Enter there, and come back here to "Check" when it finishes.', '', 8000);
    closeDialog?.(true);
    return;
  }
  if (mode === 'background') {
    // The final notification needs permission, and it has to be asked now that the person has clicked.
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
    log(code !== 0 ? `✗ Exited with code ${code ?? '?'}\n` : mode === 'background' ? '✓ The build is under way. Its output goes to bootstrap.log.\n' : '✓ Done\n');
    if (step.id === 'check' && code === 0) checked = true;
    await probe();
  };
  child.on('error', (error) => done(null, String(error.message || error)));
  child.on('exit', (code) => done(code));
}

function stopStep() {
  running?.child.kill().catch(() => {});
}

// ---------- View ----------

const LABEL = { ok: 'ready', todo: 'missing', bad: 'not enough', running: 'running', wait: 'later' };

function render() {
  if (!host) return;
  const steps = stepsFor(state, { platform: env.platform || 'linux', distros, dir: dirOf(), checked });
  const list = h('div', { class: 'steps setup-steps', id: 'setup-steps' });
  steps.forEach((step, k) => {
    const busy = running?.id === step.id;
    const side = h('div', { class: 'setup-side' }, h('div', { class: 'ss', text: busy ? 'running' : LABEL[step.state] }));
    if (step.action && hasFs() && !busy) {
      const button = h('button', { class: `btn small ${step.state === 'todo' ? 'green' : 'ghost'}`, type: 'button', id: `setup-run-${step.id}`, onclick: () => runStep(step) });
      setButton(button, step.action.mode === 'terminal' ? 'terminal' : 'play', step.action.label);
      button.disabled = !!running || probing;
      side.append(button);
    }
    if (busy) side.append(h('button', { class: 'btn small danger', type: 'button', id: 'setup-stop', onclick: stopStep }, icon('stop', 14), 'Stop'));
    const text = h('div', { style: 'min-width:0' }, h('div', { class: 'st', text: step.title }), h('div', { class: 'sd', text: step.detail }));
    const order = step.manual || (!hasFs() && step.action?.command);
    if (order) {
      text.append(h('div', { class: 'setup-command' }, h('code', { text: order }),
        h('button', { class: 'btn icon small ghost', type: 'button', title: 'Copy the command', 'aria-label': 'Copy the command', onclick: () => copyText(order) }, icon('copy', 13))));
    }
    list.append(h('div', { class: `step ${step.state === 'ok' ? 'ok' : step.state === 'bad' ? 'bad' : ''}${busy || step.state === 'running' ? ' busy' : ''}`, dataset: { step: step.id, state: step.state } },
      h('div', { class: 'sn', text: String(k + 1) }), text, side));
  });

  const where = h('input', { type: 'text', class: 'input', id: 'setup-dir', value: dirOf(), spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Folder where Rattle goes' });
  where.disabled = !hasFs() || !!running || !!state?.running;
  where.addEventListener('change', () => { app.settings.setupDir = where.value.trim() || '~/rattle'; persist(); probe(); });
  const again = h('button', { class: 'btn small ghost', type: 'button', id: 'setup-probe', onclick: () => probe() }, icon('refresh', 14), probing ? 'Checking…' : 'Check');
  again.disabled = probing || !hasFs();
  const all = steps.every((step) => step.state === 'ok' || step.id === 'check');
  const openRepo = h('button', { class: 'btn small ghost', type: 'button', id: 'setup-open', onclick: () => { closeDialog?.(true); app.openFolder?.(app.settings.rattleRepo); } }, icon('folderOpen', 14), 'Open Rattle\'s folder');

  clear(host).append(
    h('p', { text: hasFs()
      ? 'Each step is checked automatically. Whatever is missing is installed with its button, and below you see what it prints.'
      : 'These are the steps and their commands. Installed as an app, the wizard checks them and runs them for you.' }),
    h('div', { class: 'field setup-where' }, h('label', { for: 'setup-dir', text: 'Where to put Rattle' }), h('div', { class: 'setup-row' }, where, again)),
    list,
    hasFs() ? h('pre', { class: 'output setup-log', id: 'setup-log', 'aria-label': 'Output of the steps', text: logText }) : null,
    all && state?.cloned && app.settings.rattleRepo ? h('div', { class: 'setup-done' }, h('strong', { text: 'All set. ' }), 'You can now open Rattle\'s folder or create your project with "New project".', openRepo) : null);
  const box = host.querySelector('#setup-log');
  if (box) box.scrollTop = box.scrollHeight;
}

export function showSetup() {
  const opened = modal({
    title: 'Install Rattle step by step',
    className: 'setup',
    build: (body, close) => { host = body; closeDialog = close; render(); if (hasFs()) app.ensureAccess().then((ok) => { if (ok && host === body) probe(); }); },
    actions: [{ label: 'Close', kind: 'green', value: true }],
  });
  opened.then(() => { host = null; closeDialog = null; });
  return opened;
}

export function initSetup() {
  app.showSetup = showSetup;
  // If a build was left running, it is watched again without asking anything.
  app.on('desktop', async () => {
    if (!app.settings.setupWatching || !hasFs()) return;
    if ((await accessState().catch(() => '')) !== 'granted') return;
    await probe();
    if (!state?.running) finished();
  });
}
