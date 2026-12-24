// Panel derecho: contratos del archivo (teselas, como los retos de una época) y esquema.
import { app, persist } from './app.js';
import { $, h, clear, icon } from './ui.js';
import { STATUS_LABEL, CLAUSE_HELP, promise } from './analyze.js';

const RIGHT_VIEWS = [
  ['contracts', 'Contratos'],
  ['outline', 'Esquema'],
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
  if (crate.dialect) bits.push(`dialecto ${crate.dialect}`);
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
      h('div', { class: 'eyebrow' }, h('span', { text: doc ? doc.name : 'Sin archivo' })),
      h('div', { class: 'bignum' }, h('b', { text: isAntt ? String(holes) : '—' }), h('span', { text: isAntt ? (holes === 1 ? 'hueco por probar' : 'huecos por probar') : 'contratos' })),
      h('p', { style: 'margin:0;color:var(--muted);font-size:13px' },
        isAntt
          ? 'Archivo AnTT: aquí viven las definiciones que usan los contratos (specs/) y las pruebas (proofs/). Un ? marca una parte sin terminar.'
          : 'Abre un archivo .rt para ver qué promete cada una de sus funciones.')));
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
    h('div', { class: 'bignum' }, h('b', { text: String(fns.length) }), h('span', { text: fns.length === 1 ? 'función' : 'funciones' })),
    h('div', { class: 'stats' },
      stat('Con contrato', `${promised} / ${fns.length}`, 'prometen algo más'),
      stat('Totales', String(counts.total), 'no fallan y terminan'),
      stat('Invariantes', String(invariants), typed ? `en ${typed} ${typed === 1 ? 'tipo' : 'tipos'}` : modeled ? `${modeled} ${modeled === 1 ? 'tipo' : 'tipos'} con modelo` : 'ningún tipo los declara'),
      stat('Prueba a mano', String(byHand), byHand ? 'unsafe o memoria en bruto' : 'nada con unsafe'))));

  if (!fns.length) {
    view.append(h('div', { class: 'card block' }, h('div', { class: 'quiet', text: 'Este archivo no declara funciones.' })));
    return;
  }

  // Teselas: una por función, en el orden del archivo.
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
      h('div', {}, h('div', { class: 'block-title', text: 'Lo que promete cada función' }), h('div', { class: 'block-sub', text: 'Una tesela por función, en el orden del archivo' })),
      h('span', { class: 'pill', text: `${counts.total + counts.contract} con contrato` })),
    tiles, legend,
    h('div', { class: 'fine', text: rustDialect
      ? 'En el dialecto Rust, Rattle demuestra que el código es seguro sin contratos. Aun así puede entrar en pánico, no terminar o dar un resultado equivocado.'
      : 'Esto es una lectura del texto, no una demostración: quien comprueba las pruebas es la compilación con Bazel.' })));

  detailHost = h('div', { id: 'fn-detail' });
  view.append(detailHost);

  const list = h('div', {});
  fns.slice(0, 300).forEach((f, k) => {
    list.append(h('button', { class: 'fn-row', type: 'button', dataset: { k: String(k) }, title: f.signature, onclick: () => app.reveal(f.line, 1) },
      h('span', { class: `fn-badge ${f.status}` }, icon(STATUS_ICON[f.status], 16)),
      h('span', { style: 'min-width:0' }, h('div', { class: 'fn-name', text: f.qual }), h('div', { class: 'fn-what', text: promise(f, a.crate) })),
      h('span', { class: `fn-state ${f.status}`, text: STATUS_LABEL[f.status] })));
  });
  if (fns.length > 300) list.append(h('div', { class: 'quiet', text: `…y ${fns.length - 300} más. Usa el esquema o Ctrl+Mayús+O para llegar a ellas.` }));
  view.append(h('div', { class: 'card block' },
    h('div', { class: 'block-head' },
      h('div', { class: 'block-icon' }, icon('eye', 18)),
      h('div', {}, h('div', { class: 'block-title', text: 'Funciones' }), h('div', { class: 'block-sub', text: 'Pulsa una para ir a su código' }))),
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
  if (f.total) mark(f.marks.total ? '#[total]' : 'total por el crate', 'good');
  else if (f.neverPanics) mark(f.marks.never_panics ? '#[never_panics]' : 'never_panics por el crate', 'good');
  if (f.marks.partial) mark('#[partial]');
  if (f.marks.unconfined) mark('#[unconfined]');
  if (f.marks.test) mark('#[test]');
  if (f.async) mark('async');
  if (f.asm) mark('asm fn', 'warn');
  if (f.unsafeFn) mark('unsafe fn', 'warn');
  if (f.unsafeBlocks) mark(`${f.unsafeBlocks} ${f.unsafeBlocks === 1 ? 'bloque' : 'bloques'} unsafe`, 'warn');
  if (f.proves) mark(`${f.proves} prove!`);
  if (!f.hasBody) mark('sin cuerpo');
  if (marks.childElementCount) card.append(marks);
  card.append(h('div', { class: 'cx', style: 'color:var(--muted);font-size:12.5px;margin-top:8px', text: `Promete: ${promise(f, a.crate)}.` }));
  for (const c of f.clauses) {
    const head = `${c.kind}${c.star ? '*' : ''}${c.name ? ` ${c.name}` : ''}`;
    card.append(h('button', {
      class: 'clause', type: 'button', style: 'display:block;width:100%;text-align:left', title: 'Ir a la cláusula',
      onclick: () => app.reveal(c.line, 1),
    }, h('div', { class: 'ck', text: head }), h('div', { class: 'ct', text: c.text || '(vacía)' }), h('div', { class: 'cx', text: CLAUSE_HELP[c.kind] || '' })));
  }
  detailHost.append(card);
}

const KIND_LABEL = { fn: 'fn', struct: 'struct', enum: 'enum', trait: 'trait', impl: 'impl', mod: 'mod', const: 'const', static: 'static', type: 'type', macro: 'macro' };

function renderOutline() {
  const view = clear($('#view-outline'));
  const a = app.analysis;
  if (!a) {
    view.append(h('div', { class: 'card block' }, h('div', { class: 'quiet', text: app.doc ? 'El esquema está disponible para los archivos .rt. En el resto, usa Ctrl+F.' : 'Abre un archivo para ver su esquema.' })));
    return;
  }
  const card = h('div', { class: 'card outline' });
  card.append(h('div', { class: 'block-head', style: 'padding:8px 6px 0' },
    h('div', { class: 'block-icon' }, icon('list', 18)),
    h('div', {}, h('div', { class: 'block-title', text: 'Esquema' }), h('div', { class: 'block-sub', text: `${a.symbols.length} elementos en ${app.doc.name}` }))));
  if (!a.symbols.length) card.append(h('div', { class: 'quiet', text: 'No hay declaraciones.' }));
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
