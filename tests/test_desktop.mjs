// Modo app de escritorio, contra una simulación de la capacidad `desktop` con archivos y procesos reales.
// La parte del servidor de lenguaje solo corre si se dan ANTT_BIN (el programa antt) y RATTLE_REPO (una copia
// del repositorio de Rattle):  ANTT_BIN=…/antt/target/release/antt RATTLE_REPO=…/rattle node test_desktop.mjs
import fs from 'node:fs';
import path from 'node:path';
import { serve, routeCdn } from './serve.mjs';
import { makeInit, attach } from './mockdesk.mjs';
import { ROOT, OUT, FIXTURES, playwright, freshCopy, finish } from './paths.mjs';
const { chromium } = playwright();
// Todo lo que la prueba escribe queda en out/desktop: los originales de fixtures/ no se tocan.
const S = path.join(OUT, 'desktop');
fs.rmSync(S, { recursive: true, force: true });
fs.mkdirSync(path.join(S, 'home'), { recursive: true });
const WS = freshCopy('desktop/ws', path.join(FIXTURES, 'ws'));
const ANTT = process.env.ANTT_BIN || '';
const PRIMER_SOURCE = process.env.RATTLE_REPO ? path.join(process.env.RATTLE_REPO, 'antt', 'docs', 'primer') : '';
const withLsp = !!ANTT && fs.existsSync(ANTT) && !!PRIMER_SOURCE && fs.existsSync(PRIMER_SOURCE);
const server = await serve(ROOT, 4174);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror tras ${results.length} comprobaciones: ${results[results.length - 1]?.slice(0, 60)}] ${e.message}\n${e.stack?.split('\n').slice(0, 5).join('\n')}`));
await routeCdn(page);
await page.addInitScript(makeInit(path.join(S, 'home')));
const desk = await attach(page, { binDir: path.join(FIXTURES, 'fakebin') });
const results = [];
const check = (name, ok, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const load = async () => { await page.goto('http://127.0.0.1:4174/', { waitUntil: 'load' }); await page.waitForSelector('.view-line', { timeout: 20000 }); await page.waitForTimeout(900); };
await load();
try {
// 1. La app reconoce el escritorio: icono, ventana, botones
const boot = await page.evaluate(() => ({ icon: (window.__icon || '').slice(0, 22), win: window.__winOptions, mode: document.querySelector('#st-mode').textContent, install: document.querySelector('#btn-install').hidden, note: document.querySelector('#explorer-note').textContent }));
check('icono propio y ventana', boot.icon === 'data:image/png;base64,' && boot.win?.minWidth === 880, JSON.stringify(boot.win));
check('estado de app de escritorio', /App de escritorio/.test(boot.mode) && boot.install && /Abrir carpeta/.test(boot.note), boot.mode);
fs.writeFileSync(`${S}/icon.png`, Buffer.from((await page.evaluate(() => window.__icon)).split(',')[1], 'base64'));

// 2. Abrir carpeta con el selector propio
await page.click('#btn-open-folder');
await page.waitForSelector('#picker-path');
await page.waitForTimeout(400);
const homeShown = await page.inputValue('#picker-path');
await page.fill('#picker-path', S);
await page.press('#picker-path', 'Enter');
await page.waitForTimeout(500);
const listed = await page.$$eval('#picker-list .row', (els) => els.map((e) => e.textContent));
await page.locator('#picker-list .row', { hasText: /^ws$/ }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${S}/shot-picker.png` });
await page.click('#picker-ok');
await page.waitForTimeout(900);
const tree = await page.$$eval('.tree .row', (els) => els.map((e) => e.textContent));
check('selector de carpeta', homeShown.endsWith('/home') && listed.includes('ws') && tree.includes('demo') && tree.includes('MODULE.bazel'), JSON.stringify(tree));
check('permiso pedido al abrir', (await page.evaluate(() => window.__perm)) === 'granted');

// 3. Abrir archivo del disco, editar, punto de «sin guardar», Ctrl+S
await page.click('.tree .row.dir[data-path="demo"]');
await page.waitForTimeout(300);
await page.click('.tree .row.dir[data-path="demo/src"]');
await page.waitForTimeout(300);
await page.click('.tree .row.file[data-path="demo/src/main.rt"]');
await page.waitForTimeout(700);
const opened = await page.evaluate(() => ({ uri: monaco.editor.getEditors()[0].getModel().uri.toString(), tiles: [...document.querySelectorAll('.tile')].map((e) => e.className), save: document.querySelector('#btn-save').textContent }));
check('archivo de disco abierto y analizado', opened.uri === `file://${WS}/demo/src/main.rt` && opened.tiles.length === 2 && opened.tiles[0].includes('total') && opened.save === 'Guardar', JSON.stringify(opened));
await page.evaluate(() => { const e = monaco.editor.getEditors()[0]; e.executeEdits('t', [{ range: new monaco.Range(8, 1, 8, 1), text: '    // FALLA a propósito\n' }]); });
await page.waitForTimeout(400);
check('pestaña marcada sin guardar', await page.evaluate(() => document.querySelector('.tab[aria-selected="true"]').classList.contains('dirty')));
check('el disco aún no cambia', !fs.readFileSync(`${WS}/demo/src/main.rt`, 'utf8').includes('FALLA'));

// 3b. Un borrador sin guardar sobrevive a una recarga
await page.waitForTimeout(700);
await load();
await page.waitForTimeout(1200);
const afterReload = await page.evaluate(() => ({ ws: document.querySelector('#workspace-pill').textContent, dirty: document.querySelector('.tab[aria-selected="true"]')?.classList.contains('dirty'), has: monaco.editor.getEditors()[0].getModel()?.getValue().includes('FALLA') }));
check('reabre la carpeta y conserva el borrador', afterReload.ws === WS && afterReload.dirty && afterReload.has, JSON.stringify(afterReload));

// 4. F5: guarda y compila con el bazel de mentira; los errores van a Problemas
await page.click('.view-lines');
await page.keyboard.press('F5');
await page.waitForSelector('#output .o-err', { timeout: 15000, state: 'attached' });
await page.waitForTimeout(600);
const built = await page.evaluate(() => ({ out: document.querySelector('#output').textContent, probs: [...document.querySelectorAll('#pane-problems .problem')].map((e) => e.textContent), view: !document.querySelector('#pane-problems').hidden, dirty: document.querySelector('.tab[aria-selected="true"]').classList.contains('dirty') }));
check('F5 guarda antes de compilar', fs.readFileSync(`${WS}/demo/src/main.rt`, 'utf8').includes('FALLA') && !built.dirty);
check('una sola ejecución por F5', (built.out.match(/Terminó con código/g) || []).length === 1, String((built.out.match(/Terminó con código/g) || []).length));
check('orden y salida', built.out.includes('$ bazel run //demo:demo.dev') && built.out.includes(`en ${WS}`) && built.out.includes('Terminó con código 1'), built.out.slice(-260));
check('errores de compilación en Problemas', built.view && built.probs.length === 2 && built.probs[0].includes('needs a proof') && built.probs[0].includes('main.rt:8:5') && built.probs[1].includes('≡'), JSON.stringify(built.probs));
await page.screenshot({ path: `${S}/shot-build.png` });
await page.click('.tab >> nth=0');
await page.evaluate(() => monaco.editor.getEditors()[0].setPosition({ lineNumber: 1, column: 1 }));
await page.click('#pane-problems .problem >> nth=0');
await page.waitForTimeout(400);
check('clic en el error lleva a su línea', (await page.evaluate(() => monaco.editor.getEditors()[0].getPosition().lineNumber)) === 8);

// 5. Arreglar, «Demostrar» desde Herramientas, y orden libre
await page.evaluate(() => { const e = monaco.editor.getEditors()[0]; e.executeEdits('t', [{ range: new monaco.Range(8, 1, 9, 1), text: '' }]); });
await page.click('#rail-tools');
await page.waitForTimeout(500);
const toolsText = await page.textContent('#view-tools');
check('crate detectado en disco', toolsText.includes('//demo:demo') && toolsText.includes('rattle_binary') && toolsText.includes(`Módulo de Bazel: ${WS}`) && toolsText.includes('bazel run //demo:demo'), toolsText.slice(0, 160));
await page.click('#btn-cmd-run');
await page.waitForSelector('#output .o-ok', { timeout: 15000, state: 'attached' });
await page.waitForTimeout(400);
const ran = await page.evaluate(() => ({ out: document.querySelector('#output').textContent, probs: document.querySelectorAll('#pane-problems .problem').length }));
check('Ejecutar muestra la salida del programa', /\$ bazel run \/\/demo:demo\n[\s\S]*42\n✓ Terminó bien/.test(ran.out) && ran.probs === 0, ran.out.slice(-200));
await page.fill('#cmd-input', 'echo "áéí ≡ λ" && pwd');
await page.press('#cmd-input', 'Enter');
await page.waitForFunction(() => (document.querySelector('#output').textContent.match(/Terminó bien/g) || []).length >= 2, null, { timeout: 15000 });
const free = await page.textContent('#output');
check('orden libre con Unicode y en la raíz del módulo', free.includes('áéí ≡ λ') && free.trimEnd().includes(`${WS}\n✓`), free.slice(-120));

// 6. Detener una orden larga
await page.fill('#cmd-input', 'sleep 30');
await page.press('#cmd-input', 'Enter');
await page.waitForSelector('#btn-stop:not([hidden])');
await page.click('#btn-stop');
await page.waitForFunction(() => /Terminó con código/.test(document.querySelector('#output').textContent.slice(-80)), null, { timeout: 10000 });
check('Detener corta la orden', await page.evaluate(() => document.querySelector('#btn-stop').hidden && !document.querySelector('#btn-run').disabled));

// 7. Comprobación de herramientas
await page.click('#btn-check-tools');
await page.waitForFunction(() => document.querySelectorAll('#view-tools .step.ok, #view-tools .step.bad').length === 5, null, { timeout: 30000 });
const steps = await page.$$eval('#view-tools .step', (els) => els.map((e) => `${e.className.replace('step ', '')}:${e.querySelector('.st').textContent}:${e.querySelector('.sd').textContent}`));
check('herramientas: Linux y bazel listos, rattle falta', steps[0].startsWith('ok:') && steps[1].startsWith('ok:') && steps[1].includes('fakebin/bazel') && steps[3].startsWith('bad:'), JSON.stringify(steps));
await page.screenshot({ path: `${S}/shot-tools-desktop.png` });

// 8. Nuevo archivo en disco
await page.click('#rail-explorer');
await page.click('#btn-new-file');
await page.fill('#dlg-input', 'demo/src/extra/nuevo.rt');
await page.click('#dlg-ok');
await page.waitForTimeout(700);
await page.keyboard.type('pub fn uno() -> u8 { 1 }');
await page.keyboard.press('Control+s');
await page.waitForTimeout(500);
check('archivo nuevo creado y guardado en disco', fs.existsSync(`${WS}/demo/src/extra/nuevo.rt`) && fs.readFileSync(`${WS}/demo/src/extra/nuevo.rt`, 'utf8').includes('pub fn uno'));

// 9. Terminal
await page.click('#bottom-tab-terminal');
await page.waitForSelector('#pane-terminal .xterm', { timeout: 10000 });
await page.waitForTimeout(1200);
await page.click('#pane-terminal .xterm');
await page.keyboard.type('echo TERMINAL-$((6*7)) && pwd\n');
await page.waitForTimeout(1500);
const termText = await page.evaluate(() => [...document.querySelectorAll('#pane-terminal .xterm-rows > div')].map((d) => d.textContent).join('\n'));
check('terminal integrada en la carpeta', termText.includes('TERMINAL-42') && termText.includes(WS), termText.replace(/\s+/g, ' ').slice(0, 200));
await page.screenshot({ path: `${S}/shot-terminal.png` });

// 10. Claude (simulado)
await page.click('.tab:has-text("main.rt")');
await page.evaluate(() => monaco.editor.getEditors()[0].setPosition({ lineNumber: 7, column: 3 }));
await page.click('#right-tab-claude');
await page.click('#claude-quick-explain');
await page.waitForSelector('#claude-answer pre', { timeout: 5000 });
const claude = await page.evaluate(() => ({ pre: document.querySelector('#claude-answer pre').textContent, prompt: window.__lastPrompt }));
check('Claude: respuesta con bloque de código', claude.pre === 'ensures { result ≡ x + x }');
check('Claude: el contexto lleva guía, archivo y función', claude.prompt.includes('# A guide to Rattle') && claude.prompt.includes('Archivo abierto: demo/src/main.rt') && claude.prompt.includes('<funcion>') && claude.prompt.includes('requires { x < 128 }'));
await page.click('#right-tab-contracts');

if (withLsp) {
// 11. Servidor de lenguaje real: antt lsp sobre el proyecto de ejemplo del manual de AnTT
// Copia del proyecto de ejemplo del manual, con su biblioteca std montada por ruta absoluta.
const PRIMER = freshCopy('desktop/primer', PRIMER_SOURCE);
fs.writeFileSync(path.join(PRIMER, 'antt-project.json'), JSON.stringify({ name: 'toy', mounts: { std: path.join(process.env.RATTLE_REPO, 'antt', 'lib') } }));
await page.click('#rail-settings');
await page.fill('#set-antt', ANTT);
await page.dispatchEvent('#set-antt', 'change');
await page.click('#btn-open-folder');
await page.waitForSelector('#picker-path');
await page.fill('#picker-path', PRIMER);
await page.press('#picker-path', 'Enter');
await page.waitForTimeout(500);
await page.click('#picker-ok');
await page.waitForTimeout(900);
await page.click('#rail-explorer');
await page.click('.tree .row.dir[data-path="src"]');
await page.waitForTimeout(300);
await page.click('.tree .row.file[data-path="src/Toy.antt"]');
await page.waitForFunction(() => /conectado/.test(document.querySelector('#st-lsp').textContent), null, { timeout: 30000 });
check('antt lsp conectado', true, await page.textContent('#st-lsp'));
await page.waitForTimeout(2500);
const spot = await page.evaluate(() => {
  const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
  const line = model.getLinesContent().findIndex((l) => l.startsWith('  iter zero a = a')) + 1;
  editor.setPosition({ lineNumber: line, column: 1 }); editor.revealLineInCenter(line);
  const pos = editor.getScrolledVisiblePosition({ lineNumber: line, column: 4 });
  const rect = editor.getDomNode().getBoundingClientRect();
  return { line, x: rect.left + pos.left + 4, y: rect.top + pos.top + pos.height / 2 };
});
await page.waitForTimeout(400);
const spot2 = await page.evaluate((line) => { const editor = monaco.editor.getEditors()[0]; const pos = editor.getScrolledVisiblePosition({ lineNumber: line, column: 4 }); const rect = editor.getDomNode().getBoundingClientRect(); return { x: rect.left + pos.left + 4, y: rect.top + pos.top + pos.height / 2 }; }, spot.line);
await page.mouse.move(spot2.x - 30, spot2.y - 30);
await page.mouse.move(spot2.x, spot2.y, { steps: 5 });
await page.waitForSelector('.monaco-hover:not(.hidden) .monaco-hover-content', { timeout: 8000 }).catch(() => {});
await page.waitForTimeout(600);
const lsp1 = await page.evaluate(() => ({
  hover: document.querySelector('.monaco-hover:not(.hidden) .monaco-hover-content')?.textContent || '',
  sem: [...new Set([...document.querySelectorAll('.view-line span span')].map((e) => e.className))].length,
  markers: monaco.editor.getModelMarkers({ owner: 'antt' }).length,
}));
check('hover con el tipo, del servidor', /ℕ|→|iter/.test(lsp1.hover) && lsp1.markers === 0, JSON.stringify(lsp1).slice(0, 300));
await page.screenshot({ path: `${S}/shot-lsp.png` });
// definición: desde un uso de `iter` a su declaración
const def = await page.evaluate(async () => {
  const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
  const lines = model.getLinesContent();
  const use = lines.findIndex((l) => l.startsWith('  iter (suc n) a = a ⊓ iter n a')) + 1;
  const col = lines[use - 1].lastIndexOf('iter') + 2;
  editor.setPosition({ lineNumber: use, column: col });
  editor.focus(); editor.trigger('test', 'editor.action.revealDefinition', null);
  await new Promise((r) => setTimeout(r, 1500));
  return { use, at: editor.getPosition().lineNumber, text: model.getLineContent(editor.getPosition().lineNumber) };
});
check('ir a la definición', def.at !== def.use && /iter : ℕ → A → A/.test(def.text), JSON.stringify(def));
// un error de tipos escrito a mano aparece como problema
await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; const model = editor.getModel(); const line = model.getLinesContent().findIndex((l) => l.startsWith('  iter zero a = a')) + 1; editor.executeEdits('t', [{ range: new monaco.Range(line, 1, line, 100), text: '  iter zero a = zero' }]); });
await page.waitForFunction(() => monaco.editor.getModelMarkers({ owner: 'antt' }).some((m) => m.severity === monaco.MarkerSeverity.Error), null, { timeout: 20000 });
const diag = await page.evaluate(() => ({ msg: monaco.editor.getModelMarkers({ owner: 'antt' })[0].message.slice(0, 140), probs: [...document.querySelectorAll('#pane-problems .problem')].map((e) => e.textContent.slice(0, 80)) }));
check('error de AnTT en vivo, en Problemas', diag.probs.some((p) => p.includes('is checked against')), JSON.stringify(diag).slice(0, 200));
await page.screenshot({ path: `${S}/shot-lsp-error.png` });
await page.keyboard.press('Control+z');
await page.evaluate(() => monaco.editor.getEditors()[0].trigger('t', 'undo', null));
await page.waitForFunction(() => monaco.editor.getModelMarkers({ owner: 'antt' }).length === 0, null, { timeout: 20000 }).catch(() => {});
check('al deshacer, el error se va', (await page.evaluate(() => monaco.editor.getModelMarkers({ owner: 'antt' }).length)) === 0);
// formato
const fmt = await page.evaluate(async () => {
  const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
  const line = model.getLinesContent().findIndex((l) => l.startsWith('  iter zero a = a')) + 1;
  editor.executeEdits('t', [{ range: new monaco.Range(line, 1, line, 100), text: '  iter   zero   a   =   a' }]);
  await new Promise((r) => setTimeout(r, 800));
  await editor.getAction('editor.action.formatDocument').run();
  await new Promise((r) => setTimeout(r, 1500));
  return model.getLineContent(line);
});
check('formato con antt fmt', fmt === '  iter zero a = a', fmt);
// un archivo .antt de un crate de Rattle (sin antt-project.json) no se marca como error
await page.click('#btn-open-folder');
await page.waitForSelector('#picker-path');
await page.fill('#picker-path', WS);
await page.press('#picker-path', 'Enter');
await page.waitForTimeout(500);
await page.click('#picker-ok');
const closeDlg = await page.waitForSelector('#dlg-discard', { timeout: 3000 }).catch(() => null);
if (closeDlg) await closeDlg.click();
await page.waitForTimeout(900);
await page.keyboard.press('Control+p');
await page.waitForSelector('#quick-input');
await page.keyboard.type('Lib.antt');
await page.waitForTimeout(300);
await page.keyboard.press('Enter');
await page.waitForFunction(() => /conectado/.test(document.querySelector('#st-lsp').textContent), null, { timeout: 30000 });
await page.waitForTimeout(2500);
const loose = await page.evaluate(() => ({ markers: monaco.editor.getModelMarkers({ owner: 'antt' }).map((m) => [m.severity, m.message.slice(0, 60)]), probs: [...document.querySelectorAll('#pane-problems .problem')].map((e) => e.className + ' ' + e.textContent.slice(0, 70)), status: document.querySelector('#st-problems').textContent }));
check('archivo suelto de un crate: aviso informativo, no error', loose.probs.length === 1 && loose.probs[0].includes('info') && /Sin problemas/.test(loose.status), JSON.stringify(loose).slice(0, 300));
} else results.push('SKIP servidor de lenguaje: da ANTT_BIN y RATTLE_REPO para probarlo');

// 12. Volver a los ejemplos y descargar
await page.click('#btn-back-examples');
await page.waitForTimeout(900);
await page.click('#btn-save');
await page.waitForTimeout(400);
check('descarga en modo memoria', JSON.stringify(await page.evaluate(() => window.__saved)).includes('lib.rt.txt'), JSON.stringify(await page.evaluate(() => window.__saved)));

} catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${S}/shot-abort.png` }); }
desk.killAll(); await browser.close(); server.close();
// Monaco deja una promesa «Canceled» al cerrar un archivo con peticiones en curso: no es un fallo de la app.
finish(results, logs.filter((line) => !/Canceled/.test(line.split('\n')[0])));
