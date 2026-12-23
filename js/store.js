// Espacios de trabajo: uno en memoria (navegador) y uno en disco (app de escritorio).
// Las rutas internas son relativas a la raíz y usan `/`.
import { env, joinPath, baseName, linuxPath } from './desktop.js';

const SKIP_DIRS = new Set(['.git', 'node_modules', 'target', '.cache']);
const sortEntries = (list) => list.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name, 'es', { numeric: true }) : a.dir ? -1 : 1));

export class MemoryStore {
  constructor(label, files = []) {
    this.kind = 'memory';
    this.id = 'mem';
    this.label = label;
    this.files = new Map();
    this.origins = new Map();
    for (const file of files) {
      this.files.set(file.path, file.text);
      if (file.origin) this.origins.set(file.path, file.origin);
    }
  }

  abs(path) { return path; }
  uri(path) { return `inmemory://ejemplos/${path.split('/').map(encodeURIComponent).join('/')}`; }
  origin(path) { return this.origins.get(path) || ''; }

  async list(dir) {
    const prefix = dir ? `${dir}/` : '';
    const seen = new Map();
    for (const path of this.files.keys()) {
      if (!path.startsWith(prefix)) continue;
      const rest = path.slice(prefix.length);
      const slash = rest.indexOf('/');
      const name = slash < 0 ? rest : rest.slice(0, slash);
      if (!seen.has(name)) seen.set(name, { name, path: prefix + name, dir: slash >= 0 });
    }
    return sortEntries([...seen.values()]);
  }

  async read(path) {
    if (!this.files.has(path)) throw new Error(`ENOENT: no existe ${path}`);
    return this.files.get(path);
  }

  async write(path, text) { this.files.set(path, text); }
  async exists(path) {
    if (this.files.has(path)) return true;
    const prefix = `${path}/`;
    for (const key of this.files.keys()) if (key.startsWith(prefix)) return true;
    return false;
  }

  async walk() { return [...this.files.keys()].sort(); }
}

export class DiskStore {
  constructor(root) {
    this.kind = 'disk';
    this.root = root;
    this.id = `disk:${root}`;
    this.label = baseName(root) || root;
  }

  get fs() { return env.desktop.fs; }
  abs(path) { return path ? joinPath(this.root, path) : this.root; }
  uri(path) { return `file://${encodeURI(linuxPath(this.abs(path)).replace(/\\/g, '/')).replace(/#/g, '%23').replace(/\?/g, '%3F')}`; }
  origin() { return ''; }

  async list(dir) {
    const entries = await this.fs.readdir(this.abs(dir));
    const out = [];
    for (const entry of entries) {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      let isDir = entry.isDirectory;
      if (entry.isSymbolicLink) {
        try { isDir = (await this.fs.stat(this.abs(path))).isDirectory; } catch { continue; }
      }
      out.push({ name: entry.name, path, dir: isDir, link: entry.isSymbolicLink });
    }
    return sortEntries(out);
  }

  async read(path) {
    const abs = this.abs(path);
    const info = await this.fs.stat(abs);
    if (info.size > 3 * 1024 * 1024) throw new Error(`EFBIG: el archivo pesa ${(info.size / 1048576).toFixed(1)} MB y no se abre aquí`);
    const text = await this.fs.readFile(abs, 'utf8');
    if (text.includes('\u0000')) throw new Error('EINVAL: parece un archivo binario');
    return text;
  }

  async write(path, text) { await this.fs.writeFile(this.abs(path), text, 'utf8'); }
  async exists(path) { return this.fs.exists(this.abs(path)); }

  async create(path, text = '') {
    const abs = this.abs(path);
    if (await this.fs.exists(abs)) throw new Error(`EEXIST: ya existe ${path}`);
    const slash = path.lastIndexOf('/');
    if (slash > 0) await this.fs.mkdir(this.abs(path.slice(0, slash)), { recursive: true });
    await this.fs.writeFile(abs, text, 'utf8');
  }

  /** Recorre la carpeta en anchura para la búsqueda de archivos. No sigue enlaces ni entra en salidas de compilación. */
  async walk(limit = 4000) {
    const found = [];
    const queue = [''];
    while (queue.length && found.length < limit) {
      const dir = queue.shift();
      let entries;
      try { entries = await this.fs.readdir(this.abs(dir)); } catch { continue; }
      for (const entry of entries) {
        if (entry.isSymbolicLink) continue;
        const path = dir ? `${dir}/${entry.name}` : entry.name;
        if (entry.isDirectory) {
          if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('bazel-') && queue.length < 2000) queue.push(path);
        } else if (entry.isFile) {
          found.push(path);
          if (found.length >= limit) break;
        }
      }
    }
    return found;
  }
}
