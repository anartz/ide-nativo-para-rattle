// Utilidades de interfaz: elementos, iconos, avisos y diálogos.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Crea un elemento. Las cadenas hijas entran siempre como texto, nunca como HTML. */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === false || value == null) continue;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key === 'style') el.style.cssText = value;
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else if (value === true) el.setAttribute(key, '');
      else el.setAttribute(key, value);
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

// Trazos de 24×24, línea de 1.8. Solo constantes escritas aquí.
const ICONS = {
  files: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H10l2 2.5h5.5A2.5 2.5 0 0 1 20 9v8.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/>',
  folder: '<path d="M3.5 7A2 2 0 0 1 5.5 5h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  folderOpen: '<path d="M3.5 17V7a2 2 0 0 1 2-2h4l2 2.5h6.5a2 2 0 0 1 2 2V11"/><path d="M3.6 18.2 6 11.5h15.5l-2.3 6.3a1.8 1.8 0 0 1-1.7 1.2H5.2a1.7 1.7 0 0 1-1.6-.8z"/>',
  file: '<path d="M7 3.5h6.5L18 8v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5A1.5 1.5 0 0 1 7.5 3.5z"/><path d="M13.5 3.5V8H18"/>',
  book: '<path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18"/><path d="M9 8.5h5"/>',
  tools: '<path d="M14.5 6.5a3.5 3.5 0 0 0 4.6 4.6l-8.6 8.4a2 2 0 0 1-2.9-2.8z"/><path d="M14.5 6.5 17 4l3 3-2.4 2.6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18"/>',
  save: '<path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H16l4 4v10.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 18.5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6z"/><path d="m9 12 2.2 2.2L15 10.4"/>',
  shieldOff: '<path d="M12 3.5 19 6v5.5c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6z"/>',
  alert: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  x: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  xCircle: '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.3"/>',
  chevron: '<path d="m9.5 6 6 6-6 6"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  folderPlus: '<path d="M3.5 7A2 2 0 0 1 5.5 5h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M12 10.5v5M9.5 13h5"/>',
  refresh: '<path d="M19 12a7 7 0 1 1-2.3-5.2"/><path d="M19.5 4.5v4h-4"/>',
  download: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14"/>',
  terminal: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="m7.5 10 3 2.5-3 2.5M12.5 15h4"/>',
  list: '<path d="M8.5 7h11M8.5 12h11M8.5 17h11"/><circle cx="4.8" cy="7" r=".9"/><circle cx="4.8" cy="12" r=".9"/><circle cx="4.8" cy="17" r=".9"/>',
  grid: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 10h16M4 15h16M10 4v16M15 4v16"/>',
  eye: '<path d="M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z"/><circle cx="12" cy="12" r="2.6"/>',
  spark: '<path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z"/>',
  copy: '<rect x="8" y="8" width="11.5" height="11.5" rx="2"/><path d="M5 15.5V6.5A1.5 1.5 0 0 1 6.5 5h9"/>',
  home: '<path d="M4 11 12 4.5 20 11v8a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  up: '<path d="M12 19V5.5M6.5 11 12 5.5 17.5 11"/>',
  monitor: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16v4"/>',
  external: '<path d="M10 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5V14"/><path d="M13.5 4.5h6v6M19.5 4.5 11 13"/>',
  panelLeft: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
  panelBottom: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 14.5h17"/>',
  panelRight: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4.5 4.5"/>',
};

export function icon(name, size = 18) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name] || ICONS.file;
  return svg;
}

/** Rellena un botón con icono y etiqueta. */
export function setButton(button, iconName, label, title) {
  clear(button);
  if (iconName) button.append(icon(iconName, 16));
  if (label) button.append(h('span', { class: 'lbl', text: label }));
  if (title || label) button.title = title || label;
  if (!label && title) button.setAttribute('aria-label', title);
  return button;
}

export function toast(message, kind = '', ms = 4200) {
  const el = h('div', { class: `toast ${kind}`, role: 'status', text: message });
  $('#toasts').append(el);
  setTimeout(() => el.remove(), ms);
}

export function debounce(fn, ms) {
  let timer = 0;
  const run = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  run.flush = (...args) => { clearTimeout(timer); fn(...args); };
  return run;
}

let closeCurrent = null;

/**
 * Abre un diálogo propio (confirm y prompt no existen en un artefacto).
 * `build(body, close)` rellena el cuerpo; `actions` son botones del pie.
 * Resuelve con el valor que se pase a `close`.
 */
export function modal({ title, build, actions = [], className = '' }) {
  closeCurrent?.(undefined);
  const root = $('#modal-root');
  return new Promise((resolve) => {
    const close = (value) => {
      if (closeCurrent !== close) return;
      closeCurrent = null;
      clear(root);
      document.removeEventListener('keydown', onKey, true);
      resolve(value);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') { event.stopPropagation(); close(undefined); }
    };
    closeCurrent = close;
    const body = h('div', { class: 'modal-body' });
    const foot = h('div', { class: 'modal-foot' });
    for (const action of actions) {
      foot.append(h('button', {
        class: `btn ${action.kind || 'ghost'}`, type: 'button', id: action.id,
        onclick: () => (action.run ? action.run(close) : close(action.value)),
      }, action.label));
    }
    const card = h('div', { class: `card modal ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Diálogo' },
      title ? h('div', { class: 'modal-head' }, h('h2', { text: title }),
        h('button', { class: 'btn icon ghost', type: 'button', title: 'Cerrar', 'aria-label': 'Cerrar', onclick: () => close(undefined) }, icon('x', 16))) : null,
      body,
      actions.length ? foot : null);
    root.append(card);
    root.onpointerdown = (event) => { if (event.target === root) close(undefined); };
    document.addEventListener('keydown', onKey, true);
    build?.(body, close);
    const first = card.querySelector('input, textarea, select') || card.querySelector('.modal-foot .btn:last-child');
    first?.focus();
  });
}

export function confirmBox(title, message, okLabel = 'Aceptar', kind = 'green') {
  return modal({
    title,
    build: (body) => body.append(h('p', { text: message })),
    actions: [
      { label: 'Cancelar', value: false },
      { label: okLabel, kind, value: true, id: 'dlg-ok' },
    ],
  }).then((value) => value === true);
}

export function promptBox(title, label, initial = '', okLabel = 'Crear') {
  let input;
  return modal({
    title,
    build: (body, close) => {
      input = h('input', { type: 'text', class: 'input', id: 'dlg-input', value: initial, spellcheck: 'false', autocomplete: 'off' });
      input.addEventListener('keydown', (event) => { if (event.key === 'Enter') close(input.value.trim()); });
      body.append(h('div', { class: 'field' }, h('label', { for: 'dlg-input', text: label }), input));
    },
    actions: [
      { label: 'Cancelar', value: undefined },
      { label: okLabel, kind: 'green', id: 'dlg-ok', run: (close) => close(input.value.trim()) },
    ],
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copiado al portapapeles', 'good', 1800);
    return true;
  } catch {
    toast('No se pudo copiar: selecciona el texto y usa Ctrl+C', 'bad');
    return false;
  }
}

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
