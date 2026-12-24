// Explained errors: matches each build error against Rattle's official table of messages
// and shows the cause and what to write. What the table does not cover can be put to Claude.
import { app } from './app.js';
import { h, modal, icon } from './ui.js';
import { MESSAGES } from './errors-table.js';

const compiled = MESSAGES.map((row) => row.match.map((source) => new RegExp(source, 'i')));
const plain = (text) => String(text || '').replace(/`/g, '').replace(/\s+/g, ' ');

/** The rows of the table that recognize this text, best first: [{ row, index, score }]. */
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

/** The rows where every word of the query appears, in what is seen, the cause or what to write. */
export function searchMessages(query) {
  const words = plain(query).toLowerCase().split(' ').filter(Boolean);
  if (!words.length) return MESSAGES.map((row, index) => ({ row, index }));
  const phrase = words.join(' ');
  // First the rows where the phrase is in what is seen, which is what the person has in front of them.
  const rank = (item) => (item.seen.includes(phrase) ? 2 : words.every((word) => item.seen.includes(word)) ? 1 : 0);
  return MESSAGES.map((row, index) => ({ row, index, seen: plain(row.seen).toLowerCase(), text: plain(`${row.seen} ${row.cause} ${row.write}`).toLowerCase() }))
    .filter((item) => words.every((word) => item.text.includes(word)))
    .sort((a, b) => rank(b) - rank(a) || a.index - b.index);
}

/** Everything the compiler said about a problem: the message and its notes. */
export const fullText = (problem) => [problem.message, ...(problem.notes || [])].join('\n');

/** Text with `code` between backticks, as nodes. */
export function rich(text) {
  return String(text).split('`').map((part, k) => (k % 2 ? h('code', { text: part }) : part));
}

function rowBlock(row) {
  return h('div', { class: 'explain-row' },
    h('div', { class: 'explain-seen' }, h('span', { class: 'explain-label', text: 'Seen' }), h('div', {}, rich(row.seen))),
    h('div', {}, h('span', { class: 'explain-label', text: 'Cause' }), h('div', {}, rich(row.cause))),
    h('div', {}, h('span', { class: 'explain-label', text: 'What to write' }), h('div', {}, rich(row.write))));
}

function question(problem, matches) {
  const where = problem.name ? ` It is in ${problem.name}${problem.line ? `, line ${problem.line}` : ''}.` : '';
  const table = matches.length ? `\n\nRattle's official table of messages says of a similar case:\nCause: ${matches[0].row.cause}\nWhat to write: ${matches[0].row.write}` : '';
  return `Explain this error from Rattle's compiler and tell me what I have to change.${where}\n\n${fullText(problem)}${table}`;
}

/** The box that opens under a build error in the Problems panel. */
export function explanation(problem) {
  const matches = explain(fullText(problem));
  const box = h('div', { class: 'explain' });
  if (matches.length) {
    box.append(h('div', { class: 'explain-seen' }, h('span', { class: 'explain-label', text: 'The case in the table' }), h('div', {}, rich(matches[0].row.seen))),
      h('div', {}, h('span', { class: 'explain-label', text: 'Cause' }), h('div', {}, rich(matches[0].row.cause))),
      h('div', {}, h('span', { class: 'explain-label', text: 'What to write' }), h('div', {}, rich(matches[0].row.write))));
  } else box.append(h('div', { class: 'explain-none', text: 'Rattle\'s table of messages does not cover this error. You can search it with other words, or ask Claude.' }));
  for (const note of problem.notes || []) box.append(h('div', { class: 'explain-note', text: note }));
  const foot = h('div', { class: 'explain-foot' });
  if (matches.length) foot.append(h('span', { class: 'explain-source', text: 'From Rattle\'s official table of messages' }));
  foot.append(
    h('button', { class: 'btn small ghost', type: 'button', onclick: () => app.askClaude?.(question(problem, matches)) }, icon('spark', 14), 'Ask Claude'),
    h('button', { class: 'btn small ghost', type: 'button', onclick: () => showMessages(matches.length ? '' : problem.message.replace(/`[^`]*`/g, ' ').split(/\s+/).filter((w) => w.length > 3).slice(0, 2).join(' ')) }, icon('list', 14), 'See the table'));
  box.append(foot);
  return box;
}

/** Is there a row of the table for this problem? */
export const hasExplanation = (problem) => explain(fullText(problem)).length > 0;

/** The whole table, with a search box. */
export function showMessages(query = '') {
  let list, count;
  const render = (value) => {
    const found = searchMessages(value);
    count.textContent = value.trim() ? `${found.length} of ${MESSAGES.length} rows` : `${MESSAGES.length} rows. The most common come first.`;
    list.replaceChildren(...found.map((item) => rowBlock(item.row)));
    if (!found.length) list.append(h('div', { class: 'explain-none', text: 'No row has those words. Try fewer, or other words from the message.' }));
  };
  return modal({
    title: 'Compiler messages',
    className: 'messages',
    build: (body) => {
      const input = h('input', { type: 'text', class: 'input', id: 'messages-query', value: query, spellcheck: 'false', autocomplete: 'off', placeholder: 'A few words of what you see, such as "not a field" or "grind"', 'aria-label': 'Search the table' });
      count = h('div', { class: 'explain-source', id: 'messages-count' });
      list = h('div', { class: 'messages-list', id: 'messages-list' });
      input.addEventListener('input', () => render(input.value));
      body.append(
        h('p', { text: 'The table of messages that comes with Rattle: what you see in the output, why it happens and what to write. "Open" means a goal that the default tactic leaves unproved.' }),
        input, count, list);
      render(query);
    },
    actions: [{ label: 'Close', kind: 'green', value: true }],
  });
}

export function initExplain() {
  app.showMessages = showMessages;
}
