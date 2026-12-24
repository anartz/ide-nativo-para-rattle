// Simula la capacidad `desktop` de la plataforma con archivos y procesos reales de esta máquina.
import fs from 'node:fs'; import fsp from 'node:fs/promises'; import { spawn, exec } from 'node:child_process'; import { StringDecoder } from 'node:string_decoder';

export const makeInit = (home) => `(() => {
  const procs = new Map(); let nextId = 1;
  window.__procEvent = (id, type, payload) => { const p = procs.get(id); if (!p) return; (p.listeners[type] || []).forEach((fn) => fn(...payload)); };
  const mkChild = (kind, file, args, options) => {
    const id = nextId++; const p = { listeners: {} }; procs.set(id, p);
    const on = (type) => (fn) => { (p.listeners[type] ||= []).push(fn); };
    const started = window.__spawn(id, kind, file ?? null, args || [], options || {});
    return {
      pid: started.then(() => 1000 + id),
      stdout: { on: (_e, fn) => on('stdout')(fn) }, stderr: { on: (_e, fn) => on('stderr')(fn) },
      stdin: { write: (d) => started.then(() => window.__stdin(id, d)), end: () => started.then(() => window.__stdinEnd(id)) },
      on: (ev, fn) => on(ev)(fn), kill: () => started.then(() => window.__kill(id)),
      onData: on('stdout'), onExit: on('ptyexit'), onError: on('error'),
      write: (d) => started.then(() => window.__stdin(id, d)), resize: async (c, r) => { window.__ptySize = [c, r]; },
    };
  };
  const fsop = (op) => (...args) => window.__fs(op, args).then((r) => { if (r && r.__error) throw new Error(r.__error); return r; });
  window.__perm = sessionStorage.getItem('__perm') || 'prompt';
  const desktop = {
    install: { state: async () => 'installed' },
    permissions: { state: async (n) => (n ? window.__perm : { 'full-access': window.__perm }), request: async () => { window.__perm = 'granted'; sessionStorage.setItem('__perm', 'granted'); return { 'full-access': 'granted' }; }, manage: async () => {} },
    window: { getOptions: async () => ({ options: {}, applied: {} }), setOptions: async (o) => { window.__winOptions = o; return { applied: 'now', reloading: false, options: o }; } },
    Menu: { popup: async () => {}, setApplicationMenu: async () => {} },
    app: { dock: { setIcon: async (png) => { window.__icon = png; return { written: true }; } } },
    os: { platform: async () => window.__platform || 'linux', arch: async () => 'x64', homedir: async () => ${JSON.stringify(home)} },
    fs: Object.fromEntries(['readFile', 'writeFile', 'readdir', 'stat', 'exists', 'mkdir'].map((op) => [op, fsop(op)])),
    childProcess: { spawn: (file, args, options) => mkChild('proc', file, args, options), exec: (command, options) => window.__exec(command, options || {}) },
    pty: { spawn: (file, args, options) => mkChild('pty', file, args, options) },
    shell: {},
    notification: { show: async (options) => { (window.__notes ||= []).push(options.body); } },
  };
  window.__sample = async (input, opts) => {
    window.__lastPrompt = input;
    const text = 'La función devuelve el doble.\\n\`\`\`rattle\\nensures { result ≡ x + x }\\n\`\`\`\\nCompruébalo con Bazel.';
    await new Promise((r) => setTimeout(r, 30));
    opts?.onText?.({ text: text.slice(0, 12), delta: text.slice(0, 12) });
    await new Promise((r) => setTimeout(r, 30));
    opts?.onText?.({ text, delta: text.slice(12) });
    return { text, truncated: false, modelTierApplied: 'default' };
  };
  window.claude = { use: async (name) => (name === 'desktop' ? (window.__noDesktop ? null : desktop) : name === 'downloads' ? { save: async (req) => { window.__saved = { filename: req.filename, size: req.data.length }; return { status: 'saved' }; } } : name === 'sample' ? window.__sample : null) };
})();`;

export async function attach(page, { binDir, home = '', path: searchPath = '' }) {
  const children = new Map();
  await page.exposeFunction('__fs', async (op, args) => {
    try {
      switch (op) {
        case 'readFile': { const data = await fsp.readFile(args[0]); return args[1] === 'utf8' ? data.toString('utf8') : [...data]; }
        case 'writeFile': await fsp.writeFile(args[0], args[1]); return null;
        case 'readdir': return (await fsp.readdir(args[0], { withFileTypes: true })).map((e) => ({ name: e.name, isFile: e.isFile(), isDirectory: e.isDirectory(), isSymbolicLink: e.isSymbolicLink() }));
        case 'stat': { const s = await fsp.stat(args[0]); return { size: s.size, isFile: s.isFile(), isDirectory: s.isDirectory(), isSymbolicLink: false, mtimeMs: s.mtimeMs }; }
        case 'exists': return fs.existsSync(args[0]);
        case 'mkdir': await fsp.mkdir(args[0], args[1]); return null;
      }
    } catch (e) { return { __error: `${e.code || 'EIO'}: ${e.message}` }; }
  });
  const env = { ...process.env, PATH: searchPath || `${binDir}:${process.env.PATH}`, TERM: 'xterm-256color' };
  if (home) env.HOME = home;
  await page.exposeFunction('__spawn', (id, kind, file, args, options) => {
    const child = kind === 'pty'
      ? spawn('script', ['-qfc', 'bash --norc --noprofile -i', '/dev/null'], { cwd: options.cwd || undefined, env: { ...env, PS1: 'ide$ ' } })
      : spawn(file, args, { cwd: options.cwd || undefined, env: { ...env, ...(options.env || {}) } });
    children.set(id, child);
    const emit = (type, ...payload) => page.evaluate(([i, t, p]) => window.__procEvent(i, t, p), [id, type, payload]).catch(() => {});
    const out = new StringDecoder('utf8'), err = new StringDecoder('utf8');
    child.stdout.on('data', (d) => { const s = out.write(d); if (s) emit('stdout', s); });
    child.stderr.on('data', (d) => { const s = err.write(d); if (s) emit('stderr', s); });
    child.on('error', (e) => emit('error', { message: `${e.code || ''}: ${e.message}` }));
    child.on('exit', (code, signal) => { emit('exit', code, signal); emit('ptyexit', { exitCode: code ?? 0 }); });
  });
  await page.exposeFunction('__stdin', (id, data) => { children.get(id)?.stdin.write(data); });
  await page.exposeFunction('__stdinEnd', (id) => { children.get(id)?.stdin.end(); });
  await page.exposeFunction('__kill', (id) => { children.get(id)?.kill('SIGKILL'); });
  await page.exposeFunction('__exec', (command, options) => new Promise((resolve) => {
    exec(command, { cwd: options.cwd, env, timeout: options.timeout }, (error, stdout, stderr) => resolve({ stdout, stderr, code: error ? (error.code ?? 1) : 0, signal: null, truncated: false }));
  }));
  return { killAll: () => { for (const c of children.values()) c.kill('SIGKILL'); } };
}
