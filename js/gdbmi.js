// Conversación con gdb por su interfaz para máquinas (gdb/MI) y emparejado de funciones con símbolos.
// Sin interfaz: lo usan el depurador del IDE y las pruebas.

const decoder = new TextDecoder();

/** Lee un valor de gdb/MI en `text[i]`: "cadena", {tupla} o [lista]. Devuelve [valor, índice siguiente]. */
export function miValue(text, i = 0) {
  const c = text[i];
  if (c === '"') {
    let out = '', bytes = [], k = i + 1;
    const flush = () => { if (bytes.length) { out += decoder.decode(new Uint8Array(bytes)); bytes = []; } };
    for (; k < text.length && text[k] !== '"'; k++) {
      if (text[k] !== '\\') { flush(); out += text[k]; continue; }
      const octal = /^[0-7]{3}/.exec(text.slice(k + 1, k + 4));
      if (octal) { bytes.push(parseInt(octal[0], 8)); k += 3; continue; }
      flush();
      const next = text[++k];
      out += next === 'n' ? '\n' : next === 't' ? '\t' : next === 'r' ? '\r' : next === 'e' ? '\x1b' : next ?? '';
    }
    flush();
    return [out, k + 1];
  }
  if (c === '{' || c === '[') {
    const close = c === '{' ? '}' : ']';
    const tuple = {}, list = [];
    let k = i + 1;
    while (k < text.length && text[k] !== close) {
      if (text[k] === ',') { k++; continue; }
      const name = /^[A-Za-z_][\w-]*(?==)/.exec(text.slice(k, k + 80));
      const [value, next] = miValue(text, name ? k + name[0].length + 1 : k);
      if (c === '[' || !name) list.push(value);
      else tuple[name[0]] = value;
      k = next;
    }
    return [c === '[' ? list : tuple, k + 1];
  }
  // Algo inesperado: hasta la siguiente coma o cierre.
  let k = i;
  while (k < text.length && !',}]'.includes(text[k])) k++;
  return [text.slice(i, k), k];
}

/**
 * Una línea de la salida de gdb. Devuelve null si no es suya (entonces es salida del programa), o
 *  { kind: '^' | '*' | '=', token, cls, data }  para resultados y avisos,
 *  { kind: '~' | '@' | '&', text }               para texto de consola, del programa o de registro,
 *  { kind: 'prompt' }                            para el `(gdb)` que cierra cada respuesta.
 */
export function parseRecord(line) {
  if (/^\(gdb\)\s*$/.test(line)) return { kind: 'prompt' };
  const m = /^(\d*)([\^*=~@&])(.*)$/.exec(line);
  if (!m) return null;
  const [, token, kind, rest] = m;
  if ('~@&'.includes(kind)) return rest[0] === '"' ? { kind, text: miValue(rest, 0)[0] } : null;
  const comma = rest.indexOf(',');
  const cls = comma < 0 ? rest : rest.slice(0, comma);
  if (!/^[a-z][a-z-]*$/.test(cls)) return null;
  return { kind, token: token ? Number(token) : null, cls, data: comma < 0 ? {} : miValue(`{${rest.slice(comma + 1)}}`, 0)[0] };
}

// Un aviso de gdb pegado detrás de texto del programa que no acabó en salto de línea.
const GLUED = /^(.+?)((?:\d+\^(?:done|running|error|exit)|\*(?:stopped|running)|=(?:thread|library|breakpoint|cmd-param)-)\b.*)$/;

/**
 * Un gdb en marcha. `child` es el proceso (con stdin, stdout y stderr); `on` recibe:
 *  output(texto) con lo que escribe el programa, stopped(datos), running(), notify(clase, datos) y closed(motivo).
 */
export class Gdb {
  constructor(child, on = {}) {
    this.child = child;
    this.on = on;
    this.buffer = '';
    this.pending = new Map();
    this.token = 1;
    this.capture = null;
    this.stopWaiters = [];
    this.closed = false;
    this.flushTimer = 0;
    child.stdout.on('data', (chunk) => this.feed(String(chunk)));
    child.stderr.on('data', (chunk) => this.on.output?.(String(chunk), 'err'));
    child.on('error', (error) => this.close(String(error?.message || error)));
    child.on('exit', (code) => this.close(`gdb terminó (código ${code ?? '?'})`));
  }

  feed(chunk) {
    clearTimeout(this.flushTimer);
    this.buffer += chunk;
    let at;
    while ((at = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, at).replace(/\r$/, '');
      this.buffer = this.buffer.slice(at + 1);
      this.line(line);
    }
    // Lo que el programa escribe sin salto de línea (una pregunta, por ejemplo) no se queda esperando.
    if (this.buffer && !/^\d*[\^*=~@&(]/.test(this.buffer)) {
      this.flushTimer = setTimeout(() => { const rest = this.buffer; this.buffer = ''; if (rest) this.on.output?.(rest); }, 200);
    }
  }

  line(line) {
    let record = parseRecord(line);
    if (!record) {
      const glued = GLUED.exec(line);
      if (glued && parseRecord(glued[2])) { this.on.output?.(glued[1]); record = parseRecord(glued[2]); }
      else { this.on.output?.(`${line}\n`); return; }
    }
    if (record.kind === 'prompt') return;
    if (record.kind === '~') { if (this.capture) this.capture.push(record.text); return; }
    if (record.kind === '@') { this.on.output?.(record.text); return; }
    if (record.kind === '&') return;
    if (record.kind === '^') {
      const waiting = this.pending.get(record.token);
      if (waiting) {
        this.pending.delete(record.token);
        const text = this.capture ? this.capture.join('') : '';
        this.capture = null;
        waiting({ cls: record.cls, data: record.data, console: text });
      }
      return;
    }
    if (record.kind === '*') {
      if (record.cls === 'stopped') {
        const waiter = this.stopWaiters.shift();
        if (waiter) waiter(record.data);
        else this.on.stopped?.(record.data);
      } else if (record.cls === 'running') this.on.running?.();
      return;
    }
    this.on.notify?.(record.cls, record.data);
  }

  /** Envía una orden y espera su respuesta: { cls: 'done' | 'running' | 'error' | 'exit', data, console }. */
  send(command, { capture = false } = {}) {
    if (this.closed) return Promise.resolve({ cls: 'error', data: { msg: 'gdb ya no está en marcha' }, console: '' });
    const token = this.token++;
    if (capture) this.capture = [];
    return new Promise((resolve) => {
      this.pending.set(token, resolve);
      Promise.resolve(this.child.stdin.write(`${token}${command}\n`)).catch(() => {});
    });
  }

  /** La próxima parada del programa, que entonces no pasa por `on.stopped`. Hay que pedirla antes de reanudar. */
  nextStop() {
    return new Promise((resolve) => { this.stopWaiters.push(resolve); });
  }

  close(reason = '') {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.flushTimer);
    for (const resolve of this.pending.values()) resolve({ cls: 'error', data: { msg: reason || 'gdb se cerró' }, console: '' });
    this.pending.clear();
    for (const resolve of this.stopWaiters) resolve({ reason: 'gdb-closed' });
    this.stopWaiters = [];
    this.on.closed?.(reason);
  }

  async quit() {
    if (this.closed) return;
    this.send('-gdb-exit');
    setTimeout(() => { if (!this.closed) Promise.resolve(this.child.kill()).catch(() => {}); }, 1200);
  }
}

// ---------- Símbolos ----------

/** Las funciones que lista `info functions`: [{ address (BigInt), name }]. */
export function parseFunctions(text) {
  const list = [];
  for (const line of text.split('\n')) {
    const m = /^(0x[0-9a-fA-F]+)\s+(\S.*)$/.exec(line.trim());
    if (m) list.push({ address: BigInt(m[1]), name: m[2] });
  }
  return list;
}

/** Parte un nombre por `::`, sin entrar en lo que va entre `<` y `>`. */
export function splitSymbol(symbol) {
  const parts = [];
  let depth = 0, from = 0;
  for (let k = 0; k < symbol.length; k++) {
    const c = symbol[k];
    if (c === '<') depth++;
    else if (c === '>' && symbol[k - 1] !== '-') depth = Math.max(0, depth - 1);
    else if (c === ':' && symbol[k + 1] === ':' && depth === 0) { parts.push(symbol.slice(from, k)); from = k + 2; k++; }
  }
  parts.push(symbol.slice(from));
  return parts;
}

const bare = (segment) => segment.replace(/<.*$/, '').trim();
const isHelper = (symbol) => /\.(thunk|shortcut)$/.test(symbol);

/** Nombre y tipo dueño que dice un símbolo: `demo::Bank::open` → { name: 'open', owner: 'Bank' }. */
export function describeSymbol(symbol) {
  const parts = splitSymbol(symbol.replace(/\.(thunk|shortcut)$/, ''));
  const prev = parts.length > 1 ? parts[parts.length - 2] : '';
  const owner = /(?:^|[^\w])([A-Z]\w*)/.exec(prev);
  return { name: bare(parts[parts.length - 1]), owner: owner ? owner[1] : '', crate: parts.length > 1 ? bare(parts[0]) : '' };
}

/**
 * Cuánto se parece un símbolo a una función del código ({ name, owner }): 0 si no es ella.
 * Rattle no documenta la forma exacta de sus nombres, así que se compara por segmentos:
 * el último ha de ser el nombre, y el anterior el tipo si la función es de un `impl`.
 */
export function symbolScore(symbol, fn, crate = '') {
  if (isHelper(symbol)) return 0;
  const parts = splitSymbol(symbol);
  if (bare(parts[parts.length - 1]) !== fn.name) return 0;
  const prev = parts.length > 1 ? parts[parts.length - 2] : '';
  let score;
  if (fn.owner) {
    if (!new RegExp(`(^|[^\\w])${fn.owner}([^\\w]|$)`).test(prev)) return 0;
    score = 4;
  } else score = /^[<A-Z]/.test(prev) ? 1 : 3;
  if (crate && parts.length > 1 && bare(parts[0]) === crate) score += 1;
  return score;
}

/** Los símbolos que mejor casan con una función, o [] si ninguno. */
export function matchSymbols(symbols, fn, crate = '') {
  let best = 0, found = [];
  for (const symbol of symbols) {
    const score = symbolScore(symbol.name, fn, crate);
    if (!score || score < best) continue;
    if (score > best) { best = score; found = []; }
    found.push(symbol);
  }
  return found;
}

/** El código de salida que da gdb/MI, que viene en octal. */
export const exitCode = (text) => (text ? parseInt(text, 8) : 0);
