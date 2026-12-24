// Errores explicados: cruza cada error de compilación con la tabla oficial de mensajes de Rattle
// y enseña la causa y lo que hay que escribir. Lo que la tabla no cubre se le puede preguntar a Claude.
import { app } from './app.js';
import { h, modal, icon } from './ui.js';
import { MESSAGES } from './errors-table.js';

const compiled = MESSAGES.map((row) => row.match.map((source) => new RegExp(source, 'i')));
const plain = (text) => String(text || '').replace(/`/g, '').replace(/\s+/g, ' ');

/** Las filas de la tabla que reconocen este texto, la mejor primero: [{ row, index, score }]. */
export function explain(text) {
  const clean = plain(text);
  if (!clean.trim()) return [];
  const found = [];
  MESSAGES.forEach((row, index) => {
    let score = 0;
    for (const matcher of compiled[index]) if (matcher.test(clean)) score += 2 + matcher.source.length / 40;
    if (score) found.push({ row, index, score });
  });
  return found.sort((a, b) => b.score - a.score || a.index - b.index);
}

/** Las filas donde aparecen todas las palabras de la consulta, en lo que se ve, la causa o lo que hay que escribir. */
export function searchMessages(query) {
  const words = plain(query).toLowerCase().split(' ').filter(Boolean);
  if (!words.length) return MESSAGES.map((row, index) => ({ row, index }));
  const phrase = words.join(' ');
  // Primero las filas donde la frase está en lo que se ve, que es lo que la persona tiene delante.
  const rank = (item) => (item.seen.includes(phrase) ? 2 : words.every((word) => item.seen.includes(word)) ? 1 : 0);
  return MESSAGES.map((row, index) => ({ row, index, seen: plain(row.seen).toLowerCase(), text: plain(`${row.seen} ${row.cause} ${row.write}`).toLowerCase() }))
    .filter((item) => words.every((word) => item.text.includes(word)))
    .sort((a, b) => rank(b) - rank(a) || a.index - b.index);
}

/** Todo lo que el compilador dijo de un problema: el mensaje y sus notas. */
export const fullText = (problem) => [problem.message, ...(problem.notes || [])].join('\n');

/** Texto con `código` entre acentos graves, como nodos. */
export function rich(text) {
  return String(text).split('`').map((part, k) => (k % 2 ? h('code', { text: part }) : part));
}

function rowBlock(row) {
  return h('div', { class: 'explain-row' },
    h('div', { class: 'explain-seen' }, h('span', { class: 'explain-label', text: 'Se ve' }), h('div', {}, rich(row.seen))),
    h('div', {}, h('span', { class: 'explain-label', text: 'Causa' }), h('div', {}, rich(row.cause))),
    h('div', {}, h('span', { class: 'explain-label', text: 'Qué escribir' }), h('div', {}, rich(row.write))));
}

function question(problem, matches) {
  const where = problem.name ? ` Está en ${problem.name}${problem.line ? `, línea ${problem.line}` : ''}.` : '';
  const table = matches.length ? `\n\nLa tabla oficial de mensajes de Rattle dice de un caso parecido:\nCausa: ${matches[0].row.cause}\nQué escribir: ${matches[0].row.write}` : '';
  return `Explícame este error del compilador de Rattle y dime qué tengo que cambiar.${where}\n\n${fullText(problem)}${table}`;
}

/** El cuadro que se abre bajo un error de compilación en el panel de Problemas. */
export function explanation(problem) {
  const matches = explain(fullText(problem));
  const box = h('div', { class: 'explain' });
  if (matches.length) {
    box.append(h('div', { class: 'explain-seen' }, h('span', { class: 'explain-label', text: 'El caso de la tabla' }), h('div', {}, rich(matches[0].row.seen))),
      h('div', {}, h('span', { class: 'explain-label', text: 'Causa' }), h('div', {}, rich(matches[0].row.cause))),
      h('div', {}, h('span', { class: 'explain-label', text: 'Qué escribir' }), h('div', {}, rich(matches[0].row.write))));
  } else box.append(h('div', { class: 'explain-none', text: 'La tabla de mensajes de Rattle no recoge este error. Puedes buscar en ella con otras palabras, o preguntarle a Claude.' }));
  for (const note of problem.notes || []) box.append(h('div', { class: 'explain-note', text: note }));
  const foot = h('div', { class: 'explain-foot' });
  if (matches.length) foot.append(h('span', { class: 'explain-source', text: 'De la tabla oficial de mensajes de Rattle' }));
  foot.append(
    h('button', { class: 'btn small ghost', type: 'button', onclick: () => app.askClaude?.(question(problem, matches)) }, icon('spark', 14), 'Preguntar a Claude'),
    h('button', { class: 'btn small ghost', type: 'button', onclick: () => showMessages(matches.length ? '' : problem.message.replace(/`[^`]*`/g, ' ').split(/\s+/).filter((w) => w.length > 3).slice(0, 2).join(' ')) }, icon('list', 14), 'Ver la tabla'));
  box.append(foot);
  return box;
}

/** ¿Hay una fila de la tabla para este problema? */
export const hasExplanation = (problem) => explain(fullText(problem)).length > 0;

/** La tabla entera, con un buscador. */
export function showMessages(query = '') {
  let list, count;
  const render = (value) => {
    const found = searchMessages(value);
    count.textContent = value.trim() ? `${found.length} de ${MESSAGES.length} filas` : `${MESSAGES.length} filas. Lo más frecuente va primero.`;
    list.replaceChildren(...found.map((item) => rowBlock(item.row)));
    if (!found.length) list.append(h('div', { class: 'explain-none', text: 'Ninguna fila tiene esas palabras. Prueba con menos, o con otras del mensaje.' }));
  };
  return modal({
    title: 'Mensajes del compilador',
    className: 'messages',
    build: (body) => {
      const input = h('input', { type: 'text', class: 'input', id: 'messages-query', value: query, spellcheck: 'false', autocomplete: 'off', placeholder: 'Unas palabras de lo que ves, como «not a field» o «grind»', 'aria-label': 'Buscar en la tabla' });
      count = h('div', { class: 'explain-source', id: 'messages-count' });
      list = h('div', { class: 'messages-list', id: 'messages-list' });
      input.addEventListener('input', () => render(input.value));
      body.append(
        h('p', { text: 'La tabla de mensajes que acompaña a Rattle: qué se ve en la salida, por qué pasa y qué escribir. «Abierto» quiere decir un objetivo que la táctica por defecto deja sin demostrar.' }),
        input, count, list);
      render(query);
    },
    actions: [{ label: 'Cerrar', kind: 'green', value: true }],
  });
}

export function initExplain() {
  app.showMessages = showMessages;
}
