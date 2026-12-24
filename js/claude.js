// Pestaña «Claude»: preguntas sobre el archivo abierto, con la guía de Rattle como contexto.
// Usa la cuenta de Claude de quien mira la página; cada pregunta es independiente.
import { app } from './app.js';
import { $, h, clear, icon, setButton, toast } from './ui.js';

const ERRORS = {
  not_granted: 'No has dado permiso para que esta página pregunte a Claude.',
  sampling_disabled: 'Claude no está disponible para esta cuenta.',
  not_declared: 'Esta página ya no tiene activado el asistente.',
  capability_disabled: 'El asistente no se puede usar en esta vista.',
  rate_limited: 'Demasiadas preguntas seguidas, o has llegado a tu límite de uso. Prueba más tarde.',
  session_expired: 'Tu sesión ha caducado: vuelve a entrar en Claude.',
  refused: 'Claude no ha querido responder a esto. Prueba a preguntarlo de otra forma.',
  prompt_too_large: 'El archivo es demasiado grande para enviarlo entero. Selecciona solo la parte que te interesa.',
  empty_completion: 'Claude no ha escrito nada. Prueba con una pregunta más concreta.',
  upstream_error: 'Se cortó la conexión con Claude. Puedes volver a intentarlo.',
};
const HIDE = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);

let sample = null;
let controller = null;
let answerEl, noteEl, askButton, stopButton, questionEl;

const QUICK = [
  ['explain', 'Explicar la función', 'Explica qué hace y qué promete la función donde está el cursor. Lee su contrato cláusula a cláusula, en palabras llanas.'],
  ['contract', 'Proponer un contrato', 'Propón un contrato (requires, ensures y marcas) para la función donde está el cursor. Escribe la función con sus cláusulas y, si hace falta, las definiciones de specs/ en AnTT. Di qué no puedes asegurar.'],
  ['goals', '¿Qué tendré que demostrar?', 'Di qué obligaciones de prueba crea el código donde está el cursor (operadores, índices, conversiones, llamadas con requires) y qué hecho haría falta para cada una.'],
];

function context() {
  const doc = app.doc;
  if (!doc) return null;
  const model = doc.model;
  const selection = app.editor.getSelection();
  const selected = selection && !selection.isEmpty() ? model.getValueInRange(selection) : '';
  let focus = '';
  if (selected) focus = `Texto seleccionado:\n<seleccion>\n${selected.slice(0, 12000)}\n</seleccion>`;
  else if (app.currentFn) {
    const f = app.currentFn;
    focus = `Función donde está el cursor (${f.qual}, líneas ${f.startLine}-${f.endLine}):\n<funcion>\n${model.getValueInRange({ startLineNumber: f.startLine, startColumn: 1, endLineNumber: f.endLine, endColumn: model.getLineMaxColumn(f.endLine) })}\n</funcion>`;
  } else focus = `El cursor está en la línea ${app.editor.getPosition()?.lineNumber || 1}.`;
  const text = model.getValue();
  const file = text.length > 60000 ? `${text.slice(0, 60000)}\n… (archivo recortado)` : text;
  return { name: doc.name, path: doc.path, file, focus };
}

function buildPrompt(question) {
  const ctx = context();
  return [
    'Eres el asistente de un entorno de desarrollo para Rattle, un lenguaje verificado parecido a Rust cuyos contratos y pruebas se escriben en AnTT.',
    'Rattle se publicó en diciembre de 2026 y no lo conoces de antemano: básate solo en la guía y en el código que siguen. Si algo no está en la guía, dilo en vez de inventarlo, y no asegures que una prueba pasa: eso solo lo decide la compilación.',
    'Responde en español, breve y concreto. Pon el código entre vallas de tres acentos graves.',
    '',
    '<guia_de_rattle>',
    app.guideText,
    '</guia_de_rattle>',
    '',
    ctx ? `Archivo abierto: ${ctx.path}\n<archivo>\n${ctx.file}\n</archivo>\n\n${ctx.focus}` : 'No hay ningún archivo abierto.',
    '',
    `Pregunta: ${question}`,
  ].join('\n');
}

/** Pinta la respuesta como texto, con los bloques de código en <pre>. Nunca como HTML. */
function renderAnswer(text) {
  clear(answerEl);
  answerEl.append(h('div', { class: 'who', text: 'Claude' }));
  const parts = text.split('```');
  parts.forEach((part, k) => {
    if (k % 2 === 1) answerEl.append(h('pre', { text: part.replace(/^[A-Za-z0-9_-]*\n/, '').replace(/\n$/, '') }));
    else if (part.trim()) answerEl.append(h('div', { text: part.replace(/^\n+|\n+$/g, '') }));
  });
}

function setBusy(busy) {
  askButton.disabled = busy;
  stopButton.hidden = !busy;
  for (const [id] of QUICK) { const b = $(`#claude-quick-${id}`); if (b) b.disabled = busy; }
}

async function ask(question) {
  if (!sample || !question.trim()) return;
  controller?.abort();
  const mine = new AbortController();
  controller = mine;
  setBusy(true);
  noteEl.textContent = '';
  answerEl.hidden = false;
  clear(answerEl).append(h('div', { class: 'who', text: 'Claude' }), h('div', { class: 'o-dim', text: 'Pensando…' }));
  try {
    const { truncated } = await sample(buildPrompt(question), {
      signal: mine.signal,
      onText: ({ text }) => { if (controller === mine) renderAnswer(text); },
    });
    if (truncated) noteEl.textContent = 'La respuesta se cortó: pregunta por menos cosas a la vez.';
  } catch (error) {
    if (controller !== mine) return;
    if (error?.text) renderAnswer(error.text); else answerEl.hidden = true;
    if (error?.code !== 'cancelled') noteEl.textContent = ERRORS[error?.code] || ERRORS.upstream_error;
    if (HIDE.has(error?.code)) { sample = null; renderUnavailable(noteEl.textContent); }
  } finally {
    if (controller === mine) { controller = null; setBusy(false); }
  }
}

function renderUnavailable(reason) {
  const view = clear($('#view-claude'));
  view.append(h('div', { class: 'card block' },
    h('div', { class: 'block-head' }, h('div', { class: 'block-icon' }, icon('spark', 18)),
      h('div', {}, h('div', { class: 'block-title', text: 'Preguntar a Claude' }), h('div', { class: 'block-sub', text: reason }))),
    h('div', { class: 'fine', style: 'border-top:0;padding-top:0;margin-top:0', text: 'El resto del IDE funciona igual sin el asistente.' })));
}

function renderPanel() {
  const view = clear($('#view-claude'));
  const quick = h('div', { class: 'quick' });
  for (const [id, label, prompt] of QUICK) quick.append(h('button', { class: 'btn small ghost', type: 'button', id: `claude-quick-${id}`, onclick: () => ask(prompt) }, label));
  questionEl = h('textarea', { id: 'claude-question', placeholder: 'Pregunta sobre el archivo abierto, la selección o Rattle en general…', 'aria-label': 'Pregunta para Claude' });
  questionEl.addEventListener('keydown', (event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) ask(questionEl.value); });
  askButton = h('button', { class: 'btn small green', type: 'button', id: 'claude-ask', onclick: () => ask(questionEl.value) });
  setButton(askButton, 'spark', 'Preguntar', 'Preguntar (Ctrl+Intro)');
  stopButton = h('button', { class: 'btn small danger', type: 'button', id: 'claude-stop', hidden: true, onclick: () => controller?.abort() });
  setButton(stopButton, 'stop', 'Detener');
  noteEl = h('div', { class: 'fine', style: 'border-top:0;padding-top:0;margin-top:8px;color:var(--coral-text)', role: 'status' });
  view.append(h('div', { class: 'card block' },
    h('div', { class: 'block-head' }, h('div', { class: 'block-icon' }, icon('spark', 18)),
      h('div', {}, h('div', { class: 'block-title', text: 'Preguntar a Claude' }), h('div', { class: 'block-sub', text: 'Lee la guía de Rattle y tu archivo antes de responder' }))),
    quick,
    h('div', { class: 'field', style: 'margin-top:10px' }, questionEl),
    h('div', { style: 'display:flex;gap:6px;margin-top:8px' }, askButton, stopButton),
    noteEl,
    h('div', { class: 'fine', text: 'Cada pregunta envía a Claude la guía de Rattle y el archivo abierto, y gasta uso de tu cuenta. Claude no compila ni comprueba pruebas: lo que proponga, compruébalo con Bazel.' })));
  answerEl = h('div', { class: 'card answer', id: 'claude-answer', hidden: true, 'aria-live': 'polite' });
  view.append(answerEl);
}

/** Abre la pestaña de Claude y hace la pregunta. Si el asistente no está, lo dice. */
function askFromElsewhere(text) {
  app.toggleLayout?.('noRight', false);
  app.showRight?.('claude');
  if (!sample) { toast('Claude no está disponible en esta vista.', 'bad'); return; }
  if (questionEl) questionEl.value = text;
  ask(text);
}

export function initClaude() {
  app.askClaude = askFromElsewhere;
  renderUnavailable('Buscando el asistente…');
  Promise.resolve(self.claude?.use?.('sample')).then((fn) => {
    sample = typeof fn === 'function' ? fn : null;
    if (sample) renderPanel(); else renderUnavailable('No está disponible en esta vista.');
  }).catch(() => renderUnavailable('No está disponible en esta vista.'));
}
