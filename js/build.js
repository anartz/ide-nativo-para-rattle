// Compilación: de qué crate es un archivo, qué órdenes le tocan y cómo leer los errores.
import { env, joinPath, parentPath, baseName, nativePath } from './desktop.js';

const BUILD_FILES = ['BUILD.bazel', 'BUILD'];
const MODULE_FILES = ['MODULE.bazel', 'WORKSPACE.bazel', 'WORKSPACE'];

function ruleOf(text) {
  const first = /^[ \t]*([A-Za-z_]\w*)\s*\(\s*(?:#[^\n]*\n\s*)*name\s*=\s*"([^"]+)"/m.exec(text);
  if (first) return { rule: first[1], name: first[2] };
  const any = /name\s*=\s*"([^"]+)"/.exec(text);
  return any ? { rule: '', name: any[1] } : null;
}

const toSlash = (p) => p.replace(/\\/g, '/');

/** Busca hacia arriba el BUILD.bazel del archivo y la raíz del módulo de Bazel. */
export async function findCrate(store, path) {
  if (store.kind === 'memory') {
    const folder = path.split('/')[0];
    const build = `${folder}/BUILD.bazel`;
    if (!store.files.has(build)) return null;
    const info = ruleOf(store.files.get(build));
    const origin = store.origin(build);
    if (!info || !origin) return null;
    const pkgRel = origin.replace(/^rattle\//, '').replace(/\/BUILD\.bazel$/, '');
    return { ...info, pkgRel, pkgAbs: '', moduleAbs: '', runnable: false, origin: origin.replace(/\/BUILD\.bazel$/, '') };
  }
  const fs = env.desktop.fs;
  let dir = parentPath(store.abs(path));
  let pkgAbs = '', buildFile = '', moduleAbs = '';
  for (let guard = 0; guard < 40; guard++) {
    if (!pkgAbs) {
      for (const name of BUILD_FILES) {
        if (await fs.exists(joinPath(dir, name)).catch(() => false)) { pkgAbs = dir; buildFile = joinPath(dir, name); break; }
      }
    }
    let isModule = false;
    for (const name of MODULE_FILES) {
      if (await fs.exists(joinPath(dir, name)).catch(() => false)) { isModule = true; break; }
    }
    if (isModule) { moduleAbs = dir; break; }
    const up = parentPath(dir);
    if (up === dir) break;
    dir = up;
  }
  if (!pkgAbs) return null;
  let info = null;
  try { info = ruleOf(await fs.readFile(buildFile, 'utf8')); } catch { /* sin permiso de lectura */ }
  if (!info) info = { rule: '', name: baseName(pkgAbs) };
  const pkgRel = moduleAbs ? toSlash(pkgAbs.slice(moduleAbs.length)).replace(/^\/+/, '') : '';
  return { ...info, pkgRel, pkgAbs, moduleAbs, buildFile, runnable: !!moduleAbs };
}

export function labelOf(crate) {
  return `//${crate.pkgRel}:${crate.name}`;
}

/** Las tres órdenes habituales de la guía de Rattle para un crate. */
export function commandsFor(crate) {
  const label = labelOf(crate);
  const binary = crate.rule !== 'rattle_library';
  const list = [
    { id: 'check', label: 'Comprobar', icon: 'shield', cmd: `bazel run ${label}.dev`, help: 'Solo vuelve a comprobar lo que cambió. Es rápido, pero no da veredicto.' },
    { id: 'build', label: 'Demostrar', icon: 'check', cmd: `bazel build ${label}`, help: 'Compila y comprueba todas las pruebas. Falla si alguna no pasa.' },
  ];
  if (binary) list.push({ id: 'run', label: 'Ejecutar', icon: 'play', cmd: `bazel run ${label}`, help: 'Demuestra, compila y ejecuta el programa.' });
  return list;
}

const stripAnsi = (text) => text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');

/** Saca de la salida los errores con forma `error: …` + `--> archivo:línea:col` y `archivo:línea:col: …`. */
export function parseDiagnostics(output) {
  const lines = stripAnsi(output).split(/\r?\n/);
  const found = [];
  const seen = new Set();
  const push = (item) => {
    const id = `${item.file}|${item.line}|${item.col}|${item.message}`;
    if (seen.has(id)) return;
    seen.add(id);
    found.push(item);
  };
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k];
    let m = /^(error|warning)(?:\[[^\]]*\])?: (.+)$/.exec(line);
    if (m) {
      const item = { severity: m[1], message: m[2], file: '', line: 0, col: 0, notes: [] };
      for (let j = k + 1; j < Math.min(lines.length, k + 7); j++) {
        const at = /^\s*--> (.+?):(\d+):(\d+)/.exec(lines[j]);
        if (at) { item.file = at[1]; item.line = Number(at[2]); item.col = Number(at[3]); break; }
        if (/^(error|warning)[:[]/.test(lines[j])) break;
      }
      // Las notas y ayudas que el compilador añade debajo, hasta el siguiente error.
      for (let j = k + 1; j < Math.min(lines.length, k + 40); j++) {
        if (/^(error|warning)[:[]/.test(lines[j]) || /^found \d+ errors?/.test(lines[j])) break;
        const note = /^(note|help): (.+)$/.exec(lines[j]);
        if (note && item.notes.length < 4) item.notes.push(note[2]);
      }
      push(item);
      continue;
    }
    m = /^ERROR: (.+?):(\d+):(\d+): (.+)$/.exec(line);
    if (m) { push({ severity: 'error', message: m[4], file: m[1], line: Number(m[2]), col: Number(m[3]) }); continue; }
    m = /^(\S+\.(?:rt|rs|antt|bazel|bzl)):(\d+):(\d+)(?:-\d+:\d+)?: (.+)$/.exec(line);
    if (m) push({ severity: /warning/i.test(m[4]) ? 'warning' : 'error', message: m[4], file: m[1], line: Number(m[2]), col: Number(m[3]) });
  }
  return found;
}

/** Convierte el archivo que nombra un error en una ruta dentro de la carpeta abierta, si se puede. */
export async function resolveFile(file, store, crate, index) {
  if (!file) return null;
  const clean = toSlash(file);
  const rootSlash = toSlash(store.root).replace(/\/$/, '');
  const exists = (native) => env.desktop.fs.exists(native).catch(() => false);
  const relOf = (native) => {
    const slash = toSlash(native);
    return slash.startsWith(`${rootSlash}/`) ? slash.slice(rootSlash.length + 1) : null;
  };
  if (clean.startsWith('/')) {
    // Ruta absoluta de Linux, tal como la imprime el compilador (dentro de WSL en Windows).
    const native = nativePath(clean, store.root);
    const rel = relOf(native);
    if (rel && await exists(native)) return rel;
  } else {
    const bases = [crate?.moduleAbs, crate?.pkgAbs, crate?.pkgAbs && joinPath(crate.pkgAbs, 'src'), store.root].filter(Boolean);
    for (const base of bases) {
      const native = joinPath(base, clean);
      const rel = relOf(native);
      if (rel && await exists(native)) return rel;
    }
  }
  const suffix = `/${clean.replace(/^\.\//, '')}`;
  const hits = index.filter((p) => `/${p}`.endsWith(suffix));
  if (hits.length === 1) return hits[0];
  if (hits.length > 1 && crate?.pkgAbs) {
    const pkg = toSlash(crate.pkgAbs).slice(rootSlash.length + 1);
    return hits.find((p) => p.startsWith(pkg)) || hits[0];
  }
  return hits[0] || null;
}
