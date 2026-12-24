import { serve, routeCdn } from './serve.mjs';
import { ROOT, OUT, playwright, finish } from './paths.mjs';
const { chromium } = playwright();
const server = await serve(ROOT, 4173);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (['error','warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack?.split('\n').slice(0,5).join('\n')}`));
await routeCdn(page);
const results = [];
const check = (name, ok, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const load = async () => { await page.goto('http://127.0.0.1:4173/', { waitUntil: 'load' }); await page.waitForSelector('.view-line', { timeout: 20000 }); await page.waitForTimeout(800); };
await load();

// 1. Resaltado: tokens del contrato
const tok = await page.evaluate(() => {
  const m = monaco.editor.getModels().find(x => x.uri.path.endsWith('lib.rt'));
  const lines = monaco.editor.tokenize(m.getValue(), 'rattle');
  const at = (n) => lines[n-1].map(t => t.type).filter(Boolean);
  return { l12: at(12), l9: at(9), l24: at(24), l17: at(17) };
});
check('ensures es palabra de contrato', tok.l12.includes('keyword.contract.rattle') && tok.l12.includes('antt.operator.rattle') && tok.l12.includes('antt.field.rattle'), JSON.stringify(tok.l12));
check('ghost con cláusula', tok.l9.includes('keyword.contract.rattle') && tok.l9.includes('antt.brace.rattle'), JSON.stringify(tok.l9));
check('atributo #[total]', tok.l24.includes('attribute.mark.rattle'), JSON.stringify(tok.l24));
check('total_if', tok.l17.includes('keyword.contract.rattle'), JSON.stringify(tok.l17.slice(0,6)));

// 2. Panel de contratos
const tiles = await page.$$eval('.tile', (els) => els.map(e => e.className.replace('tile ', '')));
check('7 teselas con estados', tiles.length === 7 && tiles.filter(t => t.includes('total')).length === 5, tiles.join(','));

// 3. Clic en tesela → cursor en la función y detalle
await page.click('.tile >> nth=2');
await page.waitForTimeout(300);
const detail = await page.textContent('#fn-detail');
check('detalle de la función', /max/.test(detail) && /ensures/.test(detail) && /specs\.larger/.test(detail), detail.slice(0, 120));

// 4. Símbolos con barra invertida
await page.evaluate(() => { const e = window.monaco.editor.getEditors()[0]; e.setPosition({ lineNumber: 26, column: 43 }); e.focus(); });
await page.keyboard.type(' \\equiv');
await page.waitForSelector('.suggest-widget.visible', { timeout: 5000 }).catch(() => {});
const sug = await page.$$eval('.suggest-widget .monaco-list-row', (els) => els.map(e => e.textContent).slice(0, 3));
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const line26 = await page.evaluate(() => window.monaco.editor.getEditors()[0].getModel().getLineContent(26));
check('\\equiv inserta ≡', / ≡ ≡$|≡$/.test(line26.trim().slice(-3)) || line26.includes('y ≡'), `${JSON.stringify(sug)} → ${line26}`);
await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');

// 5. Barra de símbolos
await page.click('.sym >> nth=5');
const afterSym = await page.evaluate(() => window.monaco.editor.getEditors()[0].getModel().getLineContent(26));
check('botón de símbolo inserta λ', afterSym.includes('λ'), afterSym);
await page.keyboard.press('Control+z');

// 6. Errores locales: quitar una llave
await page.evaluate(() => { const e = window.monaco.editor.getEditors()[0]; const m = e.getModel(); e.executeEdits('t', [{ range: new monaco.Range(28, 1, 28, 100), text: '    if x < y { y } else { x ' }]); });
await page.waitForTimeout(700);
const probs = await page.$$eval('#pane-problems .problem', (els) => els.map(e => e.textContent));
const markers = await page.evaluate(() => monaco.editor.getModelMarkers({}).length);
check('llave sin cerrar aparece en Problemas', probs.length > 0 && markers > 0, JSON.stringify(probs).slice(0, 200));
await page.screenshot({ path: `${OUT}/shot-problem.png` });
await page.keyboard.press('Control+z');
await page.waitForTimeout(600);
check('al deshacer, desaparece', (await page.$$('#pane-problems .problem')).length === 0);

// 7. Hover
const hover = await page.evaluate(async () => {
  const m = monaco.editor.getEditors()[0].getModel();
  const mod = await import('/js/lang-rattle.js');
  const h1 = mod.hoverAt(monaco, m, { lineNumber: 26, column: 6 });
  const h2 = mod.hoverAt(monaco, m, { lineNumber: 26, column: 22 });
  const h3 = mod.hoverAt(monaco, m, { lineNumber: 24, column: 4 });
  return [h1?.contents[1].value, h2?.contents[1].value, h3?.contents[1].value];
});
check('ayuda al pasar el cursor', hover.every(Boolean), JSON.stringify(hover).slice(0, 220));

// 8. Abrir un .antt desde el árbol
await page.click('.tree .row.file[data-path="contratos/proofs/Lib.antt"]');
await page.waitForTimeout(600);
const antt = await page.evaluate(() => {
  const m = monaco.editor.getEditors()[0].getModel();
  const lines = monaco.editor.tokenize(m.getValue(), 'antt');
  return { lang: m.getLanguageId(), l4: lines[3].map(t => t.type), l12: lines[11].map(t => t.type), l1: lines[0].map(t => t.type), sym: !document.querySelector('#symbols').hidden, hero: document.querySelector('.hero')?.textContent };
});
check('AnTT: lenguaje y tokens', antt.lang === 'antt' && antt.l1.includes('comment.antt') && antt.l4.includes('keyword.antt') && antt.l12.includes('antt.decl.antt'), JSON.stringify(antt).slice(0, 300));
await page.screenshot({ path: `${OUT}/shot-antt.png` });

// 9. Pestañas: dos abiertas, cerrar una
check('dos pestañas', (await page.$$('.tab')).length === 2);
await page.click('.tab[aria-selected="true"] .tclose');
await page.waitForTimeout(300);
check('cerrar pestaña vuelve a lib.rt', (await page.$$('.tab')).length === 1 && (await page.textContent('.tab[aria-selected="true"] .tname')) === 'lib.rt');

// 10. Guía
await page.click('#rail-guide');
await page.waitForTimeout(500);
const guide = await page.evaluate(() => ({ shown: !document.querySelector('#view-guide').hidden, colored: document.querySelectorAll('#view-guide pre span[class^="mtk"]').length, h: document.querySelectorAll('#view-guide h3').length }));
check('guía visible y coloreada', guide.shown && guide.colored > 20 && guide.h >= 10, JSON.stringify(guide));
await page.screenshot({ path: `${OUT}/shot-guide.png` });

// 11. Herramientas en navegador
await page.click('#rail-tools');
await page.waitForTimeout(500);
const toolsText = await page.textContent('#view-tools');
check('órdenes del crate de ejemplo', toolsText.includes('bazel run //tests/programs/separate/a:a.dev') && toolsText.includes('bazel build //tests/programs/separate/a:a'), toolsText.slice(0, 200));
await page.screenshot({ path: `${OUT}/shot-tools.png` });

// 12. F5 en navegador: no ejecuta, avisa
await page.keyboard.press('F5');
await page.waitForTimeout(300);
check('F5 avisa en navegador', (await page.textContent('#toasts')).includes('navegador'));

// 13. Ajustes
await page.click('#rail-settings');
await page.fill('#set-font', '16');
await page.waitForTimeout(200);
const fs16 = await page.evaluate(() => monaco.editor.getEditors()[0].getOption(monaco.editor.EditorOption.fontSize));
check('tamaño de letra', fs16 === 16, String(fs16));
await page.fill('#set-font', '13.5');

// 14. Ir a un archivo
await page.click('#rail-explorer');
await page.keyboard.press('Control+p');
await page.waitForSelector('#quick-input');
await page.keyboard.type('main');
await page.waitForTimeout(200);
const quick = await page.$$eval('.palette .row', (els) => els.map(e => e.textContent));
await page.keyboard.press('Enter');
await page.waitForTimeout(600);
const afterQuick = await page.textContent('.tab[aria-selected="true"]');
check('Ctrl+P abre main.rt', /main\.rt/.test(afterQuick), JSON.stringify(quick));

// 15. Esquema
await page.click('#right-tab-outline');
const outline = await page.$$eval('#view-outline .row', (els) => els.length);
check('esquema con elementos', outline > 3, String(outline));
await page.click('#right-tab-claude');
check('Claude ausente se explica', /No está disponible|Buscando/.test(await page.textContent('#view-claude')));
await page.click('#right-tab-contracts');

// 16. Edición persistente tras recargar
await page.click('.tab >> nth=0');
await page.evaluate(() => { const e = monaco.editor.getEditors()[0]; e.executeEdits('t', [{ range: new monaco.Range(1, 1, 1, 1), text: '// EDITADO\n' }]); });
await page.waitForTimeout(900);
await load();
const persisted = await page.evaluate(() => ({ first: monaco.editor.getModels().find(x => x.uri.path.endsWith('contratos/src/lib.rt'))?.getLineContent(1), tabs: [...document.querySelectorAll('.tab .tname')].map(e => e.textContent) }));
check('los cambios y las pestañas sobreviven a recargar', persisted.first === '// EDITADO' && persisted.tabs.length === 2, JSON.stringify(persisted));

// 17. Nuevo archivo
await page.click('#btn-new-file');
await page.fill('#dlg-input', 'mio/src/lib.rt');
await page.click('#dlg-ok');
await page.waitForTimeout(600);
await page.keyboard.type('fn doble(x: u8) -> u8\n    requires { x < 128 }\n    ensures { result ≡ x + x }\n{\n    x + x');
await page.waitForTimeout(700);
const mine = await page.evaluate(() => ({ tab: document.querySelector('.tab[aria-selected="true"] .tname').textContent, tiles: [...document.querySelectorAll('.tile')].map(e => e.className), detail: document.querySelector('#fn-detail')?.textContent }));
check('archivo nuevo con contrato analizado', mine.tab === 'lib.rt' && mine.tiles.length === 1 && mine.tiles[0].includes('contract') && /requires/.test(mine.detail || ''), JSON.stringify(mine).slice(0, 260));
await page.screenshot({ path: `${OUT}/shot-new.png` });

// 18. Abrir archivo desde el disco (input de archivo)
await page.setInputFiles('#file-input', { name: 'suelto.rt', mimeType: 'text/plain', buffer: Buffer.from('#![dialect(Rust)]\nfn main() { unsafe { } }\n') });
await page.waitForTimeout(700);
const picked = await page.evaluate(() => ({ tab: document.querySelector('.tab[aria-selected="true"] .tname').textContent, tile: document.querySelector('.tile')?.className, eyebrow: document.querySelector('.eyebrow')?.textContent }));
check('archivo elegido se abre y se analiza', picked.tab === 'suelto.rt' && picked.tile.includes('unsafe') && /dialecto Rust/.test(picked.eyebrow), JSON.stringify(picked));

// 19. Monaco en español
const label = await page.evaluate(() => monaco.editor.getEditors()[0].getAction('editor.action.commentLine')?.label);
check('órdenes del editor en español', /comentario/i.test(label || ''), String(label));
const mineLabel = await page.evaluate(() => monaco.editor.getEditors()[0].getAction('rattle.save')?.label);
check('órdenes propias en la paleta', /guardar/.test(mineLabel || ''), String(mineLabel));

// 20. La nota fija del panel de contratos
check('nota de especificación a la vista', /Sé explícito/.test(await page.textContent('#spec-tip')));

// 21. Colores semánticos: cada clase de nombre con el suyo
await page.click('.tab >> nth=0');
await page.waitForTimeout(1800);
const sem = await page.evaluate(async () => {
  const { analyzeTokens } = await import('/js/semantic.js');
  const model = monaco.editor.getEditors()[0].getModel();
  const src = model.getValue();
  const { tokens, sc } = analyzeTokens(src);
  const at = (line) => tokens.filter((t) => sc.where(t.s).line === line).map((t) => `${src.slice(t.s, t.e)}:${t.type}`);
  const line = model.getLinesContent().findIndex((l) => l.includes('if x < y { y } else { x }')) + 1;
  monaco.editor.getEditors()[0].revealLineInCenter(line);
  await new Promise((r) => setTimeout(r, 600));
  const row = [...document.querySelectorAll('.view-line')].find((el) => el.textContent.replace(/\u00a0/g, ' ').includes('if x < y'));
  const colors = [...row.querySelectorAll('span span')].filter((el) => el.textContent.trim() === 'x' || el.textContent.trim() === 'y').map((el) => getComputedStyle(el).color);
  return { call: at(model.getLinesContent().findIndex((l) => l.includes('max(x.score(), y.score())')) + 1), clause: at(line - 2), colors };
});
check('parámetros, métodos y llamadas clasificados', sem.call.join(' ') === 'max:functionCall x:parameter score:method y:parameter score:method' && sem.clause.join(' ') === 'x:parameter y:parameter', JSON.stringify(sem.call));
check('el parámetro se pinta con su color', sem.colors.length === 4 && sem.colors.every((c) => c === 'rgb(230, 183, 208)'), JSON.stringify(sem.colors));

// 22. Autocompletado según el contexto
const suggestAt = async (find, column, insert = '') => {
  await page.evaluate(([find, column, insert]) => {
    const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
    const line = model.getLinesContent().findIndex((l) => l.includes(find)) + 1;
    const col = column === 'end' ? model.getLineMaxColumn(line) : model.getLineContent(line).indexOf(column) + column.length + 1;
    editor.setPosition({ lineNumber: line, column: col }); editor.revealLineInCenter(line); editor.focus();
    if (insert) editor.executeEdits('t', [{ range: new monaco.Range(line, col, line, col), text: insert }]);
    if (insert) { const lines = insert.split('\n'); editor.setPosition({ lineNumber: line + lines.length - 1, column: lines.length > 1 ? lines[lines.length - 1].length + 1 : col + insert.length }); }
    editor.trigger('t', 'editor.action.triggerSuggest', null);
  }, [find, column, insert]);
  await page.waitForSelector('.suggest-widget.visible .monaco-list-row', { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(350);
  const rows = await page.$$eval('.suggest-widget.visible .monaco-list-row', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  await page.keyboard.press('Escape');
  if (insert) await page.evaluate(() => monaco.editor.getEditors()[0].trigger('t', 'undo', null));
  return rows;
};
const inSpecs = await suggestAt('ensures { result ≡ specs.larger x y }', 'specs.');
check('tras specs. ofrece las definiciones de specs/', inSpecs.some((r) => r.startsWith('larger')) && inSpecs.every((r) => !/^fn con contrato/.test(r)), JSON.stringify(inSpecs).slice(0, 160));
const inClause = await suggestAt('ensures { result ≡ specs.larger x y }', 'ensures { ');
check('en una cláusula ofrece result y los parámetros', inClause[0].startsWith('result') && inClause.some((r) => r.startsWith('x')) && inClause.some((r) => r.startsWith('specs')) && inClause.every((r) => !r.startsWith('fn ')), JSON.stringify(inClause).slice(0, 200));
const afterType = await suggestAt('max(x.score(), y.score())', 'end', '\n    Tally::');
check('tras Tipo:: ofrece sus funciones', afterType.some((r) => r.startsWith('new')) && afterType.some((r) => r.startsWith('count')), JSON.stringify(afterType).slice(0, 200));
const afterDot = await suggestAt('        self.count', 'self.');
check('tras self. ofrece campos y métodos', afterDot.filter((r) => r.startsWith('count')).length >= 1 && afterDot.some((r) => /campo de Tally|Tally/.test(r)), JSON.stringify(afterDot).slice(0, 200));
const inBody = await suggestAt('max(x.score(), y.score())', 'end', '\n    ');
check('en el código ofrece parámetros y funciones del archivo', inBody.slice(0, 6).some((r) => r.startsWith('x')) && inBody.some((r) => r.startsWith('max')), JSON.stringify(inBody.slice(0, 8)));

// 23. Ayuda de parámetros con el contrato de la función llamada
await page.evaluate(() => {
  const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
  const line = model.getLinesContent().findIndex((l) => l.includes('max(x.score(), y.score())')) + 1;
  const col = model.getLineMaxColumn(line);
  editor.executeEdits('t', [{ range: new monaco.Range(line, col, line, col), text: '\n    max(' }]);
  editor.setPosition({ lineNumber: line + 1, column: 9 }); editor.focus();
  editor.trigger('t', 'editor.action.triggerParameterHints', null);
});
await page.waitForSelector('.parameter-hints-widget.visible', { timeout: 6000 }).catch(() => {});
await page.waitForTimeout(400);
const hints = await page.evaluate(() => document.querySelector('.parameter-hints-widget.visible')?.textContent || '');
check('ayuda de parámetros enseña la firma y el contrato', hints.includes('fn max(x: u8, y: u8) -> u8') && hints.includes('ensures') && /Promete/.test(hints), hints.replace(/\s+/g, ' ').slice(0, 200));
await page.keyboard.press('Escape');
await page.evaluate(() => monaco.editor.getEditors()[0].trigger('t', 'undo', null));

// 24. Ir a la definición
const def = await page.evaluate(async () => {
  const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
  const line = model.getLinesContent().findIndex((l) => l.includes('max(x.score(), y.score())')) + 1;
  editor.setPosition({ lineNumber: line, column: model.getLineContent(line).indexOf('max') + 2 }); editor.focus();
  editor.trigger('t', 'editor.action.revealDefinition', null);
  await new Promise((r) => setTimeout(r, 900));
  return model.getLineContent(editor.getPosition().lineNumber);
});
check('ir a la definición de una función', def.includes('pub fn max(x: u8, y: u8) -> u8'), def);

// 25. Dar formato rehace la sangría
const formatted = await page.evaluate(async () => {
  const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
  const original = model.getValue();
  const lines = original.split('\n');
  const at = lines.findIndex((l) => l.includes('pub fn max(x: u8, y: u8) -> u8'));
  const messy = lines.map((l, k) => (k > at && k <= at + 4 ? `      ${l.trim()}` : k === at + 9 ? `\t\t${l.trim()}` : l)).join('\n');
  model.setValue(messy);
  await editor.getAction('editor.action.formatDocument').run();
  await new Promise((r) => setTimeout(r, 500));
  const after = model.getValue();
  if (after !== original) model.setValue(original);
  return { changed: messy !== original, same: after === original, sample: after.split('\n').slice(at, at + 5) };
});
check('dar formato devuelve la sangría original', formatted.changed && formatted.same, JSON.stringify(formatted.sample));

// 26. Sangría al escribir: cláusulas dentro, la llave del cuerpo fuera
await page.click('#btn-new-file');
await page.fill('#dlg-input', 'mio/src/otro.rt');
await page.click('#dlg-ok');
await page.waitForTimeout(600);
// Con pausas, como escribe una persona: el editor sangra cuando ya ha leído la línea.
const slowly = async (text) => { await page.keyboard.type(text); await page.waitForTimeout(350); };
await slowly('pub fn f(x: u8) -> u8');
await page.keyboard.press('Enter');
await slowly('ensures { result ≡ x }');
await page.keyboard.press('Enter');
await page.waitForTimeout(350);
await slowly('{');
await page.keyboard.press('Enter');
await slowly('x');
const typed = await page.evaluate(() => monaco.editor.getEditors()[0].getModel().getLinesContent());
check('al escribir, la cláusula entra y el cuerpo vuelve', JSON.stringify(typed) === JSON.stringify(['pub fn f(x: u8) -> u8', '    ensures { result ≡ x }', '{', '    x', '}']), JSON.stringify(typed));
await page.screenshot({ path: `${OUT}/shot-assist.png` });

// 27. El depurador en el navegador: se marcan paradas, pero depurar pide la app de escritorio
await page.click('.tab >> nth=0');
await page.waitForTimeout(500);
await page.click('#bottom-tab-debug');
await page.waitForTimeout(300);
await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; const model = editor.getModel(); const line = model.getLinesContent().findIndex((l) => l.includes('if x < y { y } else { x }')) + 1; editor.setPosition({ lineNumber: line, column: 6 }); editor.revealLineInCenter(line); editor.focus(); });
await page.keyboard.press('F9');
await page.waitForTimeout(300);
const dbg = await page.evaluate(() => ({ text: document.querySelector('#pane-debug').textContent, glyphs: document.querySelectorAll('.bp-glyph').length, list: [...document.querySelectorAll('.dbg-bp-name strong')].map((el) => el.textContent), start: !!document.querySelector('#btn-dbg-start') }));
check('depurador en el navegador: paradas sí, depurar en la app', dbg.glyphs === 1 && dbg.list.join() === 'max' && !dbg.start && /app de escritorio/.test(dbg.text) && /no las líneas ni las variables/.test(dbg.text), JSON.stringify({ ...dbg, text: dbg.text.length }));
await page.keyboard.press('F9');
await page.waitForTimeout(300);
check('F9 otra vez quita la parada', (await page.evaluate(() => document.querySelectorAll('.bp-glyph').length)) === 0);

await browser.close(); server.close();
finish(results, logs);
