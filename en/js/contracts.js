// Right panel: the file's contracts (tiles, like the challenges of an epoch) and the outline.
import { app, persist } from './app.js';
import { $, h, clear, icon } from './ui.js';
import { STATUS_LABEL, CLAUSE_HELP, promise } from './analyze.js';

const RIGHT_VIEWS = [
  ['contracts', 'Contracts'],
  ['outline', 'Outline'],
  ['claude', 'Claude'],
];
const STATUS_ICON = { total: 'shield', contract: 'check', unsafe: 'alert', bare: 'shieldOff' };
const STATUS_ORDER = ['total', 'contract', 'unsafe', 'bare'];

function showRight(id) {
  app.views.right = id;
  for (const [view] of RIGHT_VIEWS) $(`#view-${view}`).hidden = view !== id;
  for (const button of $('#right-tabs').children) button.setAttribute('aria-selected', String(button.dataset.view === id));
  app.emit('right', id);
  persist();
}

function renderTabs() {
  const bar = clear($('#right-tabs'));
  for (const [id, label] of RIGHT_VIEWS) {
    bar.append(h('button', { type: 'button', role: 'tab', id: `right-tab-${id}`, dataset: { view: id }, 'aria-selected': String(app.views.right === id), onclick: () => showRight(id) }, label));
  }
}

function stat(key, value, detail) {
  return h('div', { class: 'stat' }, h('div', { class: 'k', text: key }), h('div', { class: 'v', text: value }), h('div', { class: 'd', text: detail, title: detail }));
}

function crateLine(crate) {
  const bits = [];
  if (crate.dialect) bits.push(`${crate.dialect} dialect`);
  if (crate.total) bits.push('#![total]');
  if (crate.neverPanics) bits.push('#![never_panics]');
  if (crate.targets.length) bits.push(crate.targets.join(', '));
  return bits.join(' · ');
}

let detailHost = null;

function renderContracts() {
  const view = clear($('#view-contracts'));
  detailHost = null;
  const doc = app.doc;
  const a = app.analysis;
  if (!doc || !a) {
    const isAntt = doc?.lang === 'antt';
    const holes = isAntt ? (doc.model.getValue().match(/(^|[\s(])\?(?=[\s)]|$)/gm) || []).length : 0;
    view.append(h('div', { class: 'hero' },
      h('div', { class: 'eyebrow' }, h('span', { text: doc ? doc.name : 'No file' })),
      h('div', { class: 'bignum' }, h('b', { text: isAntt ? String(holes) : '—' }), h('span', { text: isAntt ? (holes === 1 ? 'hole left to prove' : 'holes left to prove') : 'contracts' })),
      h('p', { style: 'margin:0;color:var(--muted);font-size:13px' },
        isAntt
          ? 'AnTT file: this is where the definitions contracts use (specs/) and the proofs (proofs/) live. A ? marks an unfinished part.'
          : 'Open a .rt file to see what each of its functions promises.')));
    return;
  }

  const fns = a.functions;
  const counts = { total: 0, contract: 0, unsafe: 0, bare: 0 };
  for (const f of fns) counts[f.status]++;
  const promised = fns.filter((f) => f.status === 'total' || f.status === 'contract' || f.clauses.some((c) => c.kind !== 'ghost')).length;
  const invariants = a.types.reduce((sum, t) => sum + t.invariants.length, 0);
  const typed = a.types.filter((t) => t.invariants.length).length;
  const modeled = a.types.filter((t) => t.model).length;
  const byHand = fns.filter((f) => f.byHand).length;
  const crateInfo = crateLine(a.crate);

  view.append(h('div', { class: 'hero' },
    h('div', { class: 'eyebrow' }, h('span', { text: `${doc.name}${crateInfo ? ` · ${crateInfo}` : ''}`, title: crateInfo })),
    h('div', { class: 'bignum' }, h('b', { text: String(fns.length) }), h('span', { text: fns.length === 1 ? 'function' : 'functions' })),
    h('div', { class: 'stats' },
      stat('With contract', `${promised} / ${fns.length}`, 'promise something more'),
      stat('Total', String(counts.total), 'never panic and end'),
      stat('Invariants', String(invariants), typed ? `in ${typed} ${typed === 1 ? 'type' : 'types'}` : modeled ? `${modeled} ${modeled === 1 ? 'type' : 'types'} with a model` : 'no type declares any'),
      stat('Proof by hand', String(byHand), byHand ? 'unsafe or raw memory' : 'nothing with unsafe'))));

  if (!fns.length) {
    view.append(h('div', { class: 'card block' }, h('div', { class: 'quiet', text: 'This file declares no functions.' })));
    return;
  }

  // Tiles: one per function, in file order.
  const tiles = h('div', { class: 'tiles', id: 'fn-tiles' });
  fns.forEach((f, k) => {
    tiles.append(h('button', {
      class: `tile ${f.status}`, type: 'button', dataset: { k: String(k) },
      title: `${f.qual} · ${STATUS_LABEL[f.status]}`, 'aria-label': `${f.qual}, ${STATUS_LABEL[f.status]}`,
      onclick: () => app.reveal(f.line, 1),
    }, String(k + 1)));
  });
  const legend = h('div', { class: 'legend' });
  for (const status of STATUS_ORDER) legend.append(h('span', {}, h('i', { class: status }), `${STATUS_LABEL[status]} (${counts[status]})`));
  const rustDialect = a.crate.dialect === 'Rust';
  view.append(h('div', { class: 'card block' },
    h('div', { class: 'block-head' },
      h('div', { class: 'block-icon' }, icon('grid', 18)),
      h('div', {}, h('div', { class: 'block-title', text: 'What each function promises' }), h('div', { class: 'block-sub', text: 'One tile per function, in file order' })),
      h('span', { class: 'pill', text: `${counts.total + counts.contract} with contract` })),
    tiles, legend,
    h('div', { class: 'fine', text: rustDialect
      ? 'In the Rust dialect, Rattle proves the code safe without contracts. Even so, it may panic, never return or give a wrong result.'
      : 'This is a reading of the text, not a proof: it is the Bazel build that checks the proofs.' })));

  detailHost = h('div', { id: 'fn-detail' });
  view.append(detailHost);

  const list = h('div', {});
  fns.slice(0, 300).forEach((f, k) => {
    list.append(h('button', { class: 'fn-row', type: 'button', dataset: { k: String(k) }, title: f.signature, onclick: () => app.reveal(f.line, 1) },
      h('span', { class: `fn-badge ${f.status}` }, icon(STATUS_ICON[f.status], 16)),
      h('span', { style: 'min-width:0' }, h('div', { class: 'fn-name', text: f.qual }), h('div', { class: 'fn-what', text: promise(f, a.crate) })),
      h('span', { class: `fn-state ${f.status}`, text: STATUS_LABEL[f.status] })));
  });
  if (fns.length > 300) list.append(h('div', { class: 'quiet', text: `…and ${fns.length - 300} more. Use the outline or Ctrl+Shift+O to reach them.` }));
  view.append(h('div', { class: 'card block' },
    h('div', { class: 'block-head' },
      h('div', { class: 'block-icon' }, icon('eye', 18)),
      h('div', {}, h('div', { class: 'block-title', text: 'Functions' }), h('div', { class: 'block-sub', text: 'Click one to go to its code' }))),
    list));
  renderDetail();
}

function renderDetail() {
  if (!detailHost) return;
  clear(detailHost);
  const a = app.analysis;
  const f = app.currentFn;
  const tiles = $('#fn-tiles');
  if (tiles) {
    const at = f ? a.functions.indexOf(f) : -1;
    [...tiles.children].forEach((tile, k) => tile.classList.toggle('current', k === at));
  }
  if (!f) return;
  const card = h('div', { class: 'card detail' });
  card.append(h('h3', { text: f.qual }), h('div', { class: 'sig', text: f.signature }));
  if (f.docs) card.append(h('div', { class: 'cx', style: 'color:var(--muted);font-size:12.5px;margin-bottom:6px', text: f.docs }));
  const marks = h('div', { class: 'marks' });
  const mark = (text, kind = '') => marks.append(h('span', { class: `mark ${kind}`, text }));
  if (f.total) mark(f.marks.total ? '#[total]' : 'total by crate default', 'good');
  else if (f.neverPanics) mark(f.marks.never_panics ? '#[never_panics]' : 'never_panics by crate default', 'good');
  if (f.marks.partial) mark('#[partial]');
  if (f.marks.unconfined) mark('#[unconfined]');
  if (f.marks.test) mark('#[test]');
  if (f.async) mark('async');
  if (f.asm) mark('asm fn', 'warn');
  if (f.unsafeFn) mark('unsafe fn', 'warn');
  if (f.unsafeBlocks) mark(`${f.unsafeBlocks} unsafe ${f.unsafeBlocks === 1 ? 'block' : 'blocks'}`, 'warn');
  if (f.proves) mark(`${f.proves} prove!`);
  if (!f.hasBody) mark('no body');
  if (marks.childElementCount) card.append(marks);
  card.append(h('div', { class: 'cx', style: 'color:var(--muted);font-size:12.5px;margin-top:8px', text: `Promises: ${promise(f, a.crate)}.` }));
  for (const c of f.clauses) {
    const head = `${c.kind}${c.star ? '*' : ''}${c.name ? ` ${c.name}` : ''}`;
    card.append(h('button', {
      class: 'clause', type: 'button', style: 'display:block;width:100%;text-align:left', title: 'Go to the clause',
      onclick: () => app.reveal(c.line, 1),
    }, h('div', { class: 'ck', text: head }), h('div', { class: 'ct', text: c.text || '(empty)' }), h('div', { class: 'cx', text: CLAUSE_HELP[c.kind] || '' })));
  }
  detailHost.append(card);
}

const KIND_LABEL = { fn: 'fn', struct: 'struct', enum: 'enum', trait: 'trait', impl: 'impl', mod: 'mod', const: 'const', static: 'static', type: 'type', macro: 'macro' };

function renderOutline() {
  const view = clear($('#view-outline'));
  const a = app.analysis;
  if (!a) {
    view.append(h('div', { class: 'card block' }, h('div', { class: 'quiet', text: app.doc ? 'The outline is available for .rt files. Elsewhere, use Ctrl+F.' : 'Open a file to see its outline.' })));
    return;
  }
  const card = h('div', { class: 'card outline' });
  card.append(h('div', { class: 'block-head', style: 'padding:8px 6px 0' },
    h('div', { class: 'block-icon' }, icon('list', 18)),
    h('div', {}, h('div', { class: 'block-title', text: 'Outline' }), h('div', { class: 'block-sub', text: `${a.symbols.length} items in ${app.doc.name}` }))));
  if (!a.symbols.length) card.append(h('div', { class: 'quiet', text: 'No declarations.' }));
  for (const s of a.symbols.slice(0, 600)) {
    card.append(h('button', { class: 'row', type: 'button', style: `--depth:${s.depth}`, title: s.detail || s.name, onclick: () => app.reveal(s.line, 1) },
      h('span', { class: 'okind', text: KIND_LABEL[s.kind] || s.kind }),
      h('span', { class: 'fname', text: s.name }),
      s.fn ? h('span', { class: 'ftag', text: STATUS_LABEL[s.fn.status] }) : null));
  }
  view.append(card);
}

export function initRight() {
  renderTabs();
  app.showRight = showRight;
  showRight(RIGHT_VIEWS.some(([id]) => id === app.views.right) ? app.views.right : 'contracts');
  renderContracts();
  renderOutline();
  app.on('analysis', () => { renderContracts(); renderOutline(); });
  app.on('cursor', renderDetail);
}
