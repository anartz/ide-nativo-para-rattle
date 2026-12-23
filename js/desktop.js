// Puente con la app de escritorio (capacidad `desktop`): archivos, procesos y rutas.
// Fuera de la app instalada solo existe `install`; todo lo demás se enciende cuando hay `fs`.

export const env = {
  desktop: null,
  platform: 'browser', // 'win32' | 'darwin' | 'linux' | 'browser'
  home: '',
  resolved: false,
};

export async function initDesktop() {
  let desktop = null;
  try { desktop = (await self.claude?.use?.('desktop')) || null; } catch { desktop = null; }
  env.desktop = desktop;
  if (desktop?.os) {
    try { env.platform = await desktop.os.platform(); } catch { /* se queda en browser */ }
  }
  env.resolved = true;
  return env;
}

export const hasFs = () => !!env.desktop?.fs;
export const isWindows = () => env.platform === 'win32';

export async function accessState() {
  if (!env.desktop?.permissions) return 'unavailable';
  try { return await env.desktop.permissions.state('full-access'); } catch { return 'unavailable'; }
}

/** Pide acceso a archivos y programas. Llamar solo desde un clic. */
export async function requestAccess() {
  const state = await accessState();
  if (state === 'granted') return 'granted';
  if (state === 'prompt') {
    try {
      const result = await env.desktop.permissions.request(['full-access']);
      return result['full-access'] || 'denied';
    } catch (error) {
      return String(error.message || error).startsWith('ENOTSUP') ? 'hidden' : 'denied';
    }
  }
  return state;
}

export async function loadHome() {
  if (env.home || !hasFs()) return env.home;
  try { env.home = await env.desktop.os.homedir(); } catch { env.home = ''; }
  return env.home;
}

// ---------- Rutas ----------

export const isWinPath = (p) => /^[a-zA-Z]:[\\/]|^\\\\/.test(p);
export const sepOf = (p) => (isWinPath(p) ? '\\' : '/');

export function trimEnd(p) {
  if (/^[a-zA-Z]:[\\/]?$/.test(p)) return p.slice(0, 2) + '\\';
  if (p === '/') return p;
  return p.replace(/[\\/]+$/, '');
}

export function joinPath(base, rel) {
  if (!rel) return base;
  const sep = sepOf(base);
  const tail = rel.split('/').filter(Boolean).join(sep);
  return /[\\/]$/.test(base) ? base + tail : base + sep + tail;
}

export function parentPath(p) {
  const clean = trimEnd(p);
  if (/^[a-zA-Z]:\\$/.test(clean) || clean === '/') return clean;
  const unc = /^\\\\[^\\]+\\[^\\]+$/.exec(clean);
  if (unc) return clean;
  const at = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
  if (at <= 0) return clean.startsWith('/') ? '/' : clean;
  const up = clean.slice(0, at);
  return /^[a-zA-Z]:$/.test(up) ? up + '\\' : up;
}

export function baseName(p) {
  const clean = trimEnd(p);
  const at = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
  return at < 0 ? clean : clean.slice(at + 1) || clean;
}

/** Trozos de una ruta para pintar migas: [{label, path}]. */
export function crumbs(p) {
  const clean = trimEnd(p);
  const out = [];
  let cur = clean;
  for (let guard = 0; guard < 64; guard++) {
    out.unshift({ label: baseName(cur) || cur, path: cur });
    const up = parentPath(cur);
    if (up === cur) break;
    cur = up;
  }
  return out;
}

/**
 * Traduce una ruta de Windows a la que ve Linux dentro de WSL.
 * `\\wsl.localhost\Ubuntu\home\ana` → { distro: 'Ubuntu', path: '/home/ana' }
 * `C:\proyectos\x` → { distro: '', path: '/mnt/c/proyectos/x' }
 */
export function wslPath(p) {
  const unc = /^\\\\(?:wsl\.localhost|wsl\$)\\([^\\]+)(.*)$/i.exec(p);
  if (unc) return { distro: unc[1], path: unc[2].replace(/\\/g, '/') || '/' };
  const drive = /^([a-zA-Z]):[\\/]?(.*)$/.exec(p);
  if (drive) return { distro: '', path: `/mnt/${drive[1].toLowerCase()}/${drive[2].replace(/\\/g, '/')}`.replace(/\/$/, '') };
  return null;
}

/** La ruta que usa un programa de Linux para este archivo (la misma, salvo en Windows). */
export function linuxPath(p) {
  if (!isWinPath(p)) return p;
  return wslPath(p)?.path || p;
}

/** Inversa de `linuxPath`, dada una ruta de referencia del mismo sistema de archivos. */
export function nativePath(linux, reference) {
  if (!reference || !isWinPath(reference)) return linux;
  const unc = /^(\\\\(?:wsl\.localhost|wsl\$)\\[^\\]+)/i.exec(reference);
  if (unc) return unc[1] + linux.replace(/\//g, '\\');
  const mnt = /^\/mnt\/([a-z])(\/.*)?$/.exec(linux);
  if (mnt) return `${mnt[1].toUpperCase()}:${(mnt[2] || '/').replace(/\//g, '\\')}`;
  return linux;
}

export function shellQuote(text) {
  return `'${String(text).replace(/'/g, `'\\''`)}'`;
}

// ---------- Procesos ----------

export async function listDistros() {
  if (!isWindows() || !env.desktop?.childProcess) return [];
  try {
    const result = await env.desktop.childProcess.exec('wsl.exe -l -q', { timeout: 8000 });
    // wsl.exe escribe UTF-16: llegan caracteres nulos intercalados.
    return result.stdout.replace(/\u0000/g, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  } catch { return []; }
}

/**
 * Cómo lanzar una orden de shell de Linux en `cwd`.
 * En Windows pasa por WSL, porque Rattle solo corre en Linux x86-64.
 */
export function linuxSpawn(command, cwd, distro = '') {
  if (isWindows()) {
    const mapped = cwd ? wslPath(cwd) : null;
    const args = [];
    const useDistro = distro || mapped?.distro || '';
    if (useDistro) args.push('-d', useDistro);
    if (mapped?.path) args.push('--cd', mapped.path);
    args.push('--', 'bash', '-lc', command);
    return { file: 'wsl.exe', args, options: {} };
  }
  return { file: 'bash', args: ['-lc', command], options: cwd ? { cwd } : {} };
}

/** Ejecuta una orden corta de Linux y devuelve { ok, stdout, stderr, code }. */
export async function linuxExec(command, cwd, distro = '', timeout = 15000) {
  if (!env.desktop?.childProcess) return { ok: false, stdout: '', stderr: 'sin acceso a programas', code: null };
  const spec = linuxSpawn(command, cwd, distro);
  return new Promise((resolve) => {
    let stdout = '', stderr = '', done = false;
    const finish = (code, extra = '') => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ ok: code === 0, stdout: stdout.replace(/\u0000/g, ''), stderr: (stderr + extra).replace(/\u0000/g, ''), code });
    };
    let child;
    try { child = env.desktop.childProcess.spawn(spec.file, spec.args, spec.options); } catch (error) { finish(null, String(error.message || error)); return; }
    const timer = setTimeout(() => { child.kill().catch(() => {}); finish(null, 'tiempo agotado'); }, timeout);
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => finish(null, String(error.message || error)));
    child.on('exit', (code) => finish(code));
  });
}

// ---------- Icono ----------

/** El cascabel: cuatro segmentos que se estrechan, que también se leen como un ≡. */
export function drawIcon(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const round = (x, y, w, h, r) => {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r);
    else g.rect(x, y, w, h);
  };
  round(0, 0, size, size, size * 0.22);
  const grad = g.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#3f6350');
  grad.addColorStop(1, '#14211a');
  g.fillStyle = grad;
  g.fill();
  g.save();
  g.clip();
  for (const [radius, alpha] of [[0.3, 0.09], [0.52, 0.06], [0.78, 0.04]]) {
    g.beginPath();
    g.arc(size * 0.84, size * 0.18, size * radius, 0, Math.PI * 2);
    g.fillStyle = `rgba(255,255,255,${alpha})`;
    g.fill();
  }
  g.restore();
  const widths = [0.58, 0.47, 0.36, 0.23];
  const colors = ['#a9e6ca', '#a9e6ca', '#c9f1de', '#f1efd4'];
  const bar = size * 0.105, gap = size * 0.055;
  let y = (size - (bar * 4 + gap * 3)) / 2;
  widths.forEach((w, k) => {
    const width = size * w;
    round((size - width) / 2, y, width, bar, bar / 2);
    g.fillStyle = colors[k];
    g.fill();
    y += bar + gap;
  });
  return canvas.toDataURL('image/png');
}

export const BRAND_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="bm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f6350"/><stop offset="1" stop-color="#14211a"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#bm)"/><rect x=".5" y=".5" width="63" height="63" rx="13.5" fill="none" stroke="rgba(196,228,208,.3)"/><rect x="13.5" y="13.6" width="37" height="6.7" rx="3.35" fill="#a9e6ca"/><rect x="17" y="23.8" width="30" height="6.7" rx="3.35" fill="#a9e6ca"/><rect x="20.5" y="34" width="23" height="6.7" rx="3.35" fill="#c9f1de"/><rect x="24.6" y="44.2" width="14.8" height="6.7" rx="3.35" fill="#f1efd4"/></svg>`;
