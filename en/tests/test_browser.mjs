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

// 1. Highlighting: contract tokens
const tok = await page.evaluate(() => {
  const m = monaco.editor.getModels().find(x => x.uri.path.endsWith('lib.rt'));
  const lines = monaco.editor.tokenize(m.getValue(), 'rattle');
  const at = (n) => lines[n-1].map(t => t.type).filter(Boolean);
  return { l12: at(12), l9: at(9), l24: at(24), l17: at(17) };
});
check('ensures is a contract keyword', tok.l12.includes('keyword.contract.rattle') && tok.l12.includes('antt.operator.rattle') && tok.l12.includes('antt.field.rattle'), JSON.stringify(tok.l12));
check('ghost with a clause', tok.l9.includes('keyword.contract.rattle') && tok.l9.includes('antt.brace.rattle'), JSON.stringify(tok.l9));
check('#[total] attribute', tok.l24.includes('attribute.mark.rattle'), JSON.stringify(tok.l24));
check('total_if', tok.l17.includes('keyword.contract.rattle'), JSON.stringify(tok.l17.slice(0,6)));

// 2. Contracts panel
const tiles = await page.$$eval('.tile', (els) => els.map(e => e.className.replace('tile ', '')));
check('7 tiles with their states', tiles.length === 7 && tiles.filter(t => t.includes('total')).length === 5, tiles.join(','));

// 3. Click a tile → cursor on the function, and its detail
await page.click('.tile >> nth=2');
await page.waitForTimeout(300);
const detail = await page.textContent('#fn-detail');
check('function detail', /max/.test(detail) && /ensures/.test(detail) && /specs\.larger/.test(detail), detail.slice(0, 120));

// 4. Backslash symbols
await page.evaluate(() => { const e = window.monaco.editor.getEditors()[0]; e.setPosition({ lineNumber: 26, column: 43 }); e.focus(); });
await page.keyboard.type(' \\equiv');
await page.waitForSelector('.suggest-widget.visible', { timeout: 5000 }).catch(() => {});
const sug = await page.$$eval('.suggest-widget .monaco-list-row', (els) => els.map(e => e.textContent).slice(0, 3));
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const line26 = await page.evaluate(() => window.monaco.editor.getEditors()[0].getModel().getLineContent(26));
check('\\equiv inserts ≡', / ≡ ≡$|≡$/.test(line26.trim().slice(-3)) || line26.includes('y ≡'), `${JSON.stringify(sug)} → ${line26}`);
await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');

// 5. Symbol bar
await page.click('.sym >> nth=5');
const afterSym = await page.evaluate(() => window.monaco.editor.getEditors()[0].getModel().getLineContent(26));
check('symbol button inserts λ', afterSym.includes('λ'), afterSym);
await page.keyboard.press('Control+z');

// 6. Local errors: remove a brace
await page.evaluate(() => { const e = window.monaco.editor.getEditors()[0]; const m = e.getModel(); e.executeEdits('t', [{ range: new monaco.Range(28, 1, 28, 100), text: '    if x < y { y } else { x ' }]); });
await page.waitForTimeout(700);
const probs = await page.$$eval('#pane-problems .problem', (els) => els.map(e => e.textContent));
const markers = await page.evaluate(() => monaco.editor.getModelMarkers({}).length);
check('unclosed brace shows up in Problems', probs.length > 0 && markers > 0, JSON.stringify(probs).slice(0, 200));
await page.screenshot({ path: `${OUT}/shot-problem.png` });
await page.keyboard.press('Control+z');
await page.waitForTimeout(600);
check('undo makes it go away', (await page.$$('#pane-problems .problem')).length === 0);

// 7. Hover
const hover = await page.evaluate(async () => {
  const m = monaco.editor.getEditors()[0].getModel();
  const mod = await import('/js/lang-rattle.js');
  const h1 = mod.hoverAt(monaco, m, { lineNumber: 26, column: 6 });
  const h2 = mod.hoverAt(monaco, m, { lineNumber: 26, column: 22 });
  const h3 = mod.hoverAt(monaco, m, { lineNumber: 24, column: 4 });
  return [h1?.contents[1].value, h2?.contents[1].value, h3?.contents[1].value];
});
check('hover help', hover.every(Boolean), JSON.stringify(hover).slice(0, 220));

// 8. Open a .antt file from the tree
await page.click('.tree .row.file[data-path="contracts/proofs/Lib.antt"]');
await page.waitForTimeout(600);
const antt = await page.evaluate(() => {
  const m = monaco.editor.getEditors()[0].getModel();
  const lines = monaco.editor.tokenize(m.getValue(), 'antt');
  return { lang: m.getLanguageId(), l4: lines[3].map(t => t.type), l12: lines[11].map(t => t.type), l1: lines[0].map(t => t.type), sym: !document.querySelector('#symbols').hidden, hero: document.querySelector('.hero')?.textContent };
});
check('AnTT: language and tokens', antt.lang === 'antt' && antt.l1.includes('comment.antt') && antt.l4.includes('keyword.antt') && antt.l12.includes('antt.decl.antt'), JSON.stringify(antt).slice(0, 300));
await page.screenshot({ path: `${OUT}/shot-antt.png` });

// 9. Tabs: two open, close one
check('two tabs', (await page.$$('.tab')).length === 2);
await page.click('.tab[aria-selected="true"] .tclose');
await page.waitForTimeout(300);
check('closing the tab returns to lib.rt', (await page.$$('.tab')).length === 1 && (await page.textContent('.tab[aria-selected="true"] .tname')) === 'lib.rt');

// 10. Guide
await page.click('#rail-guide');
await page.waitForTimeout(500);
const guide = await page.evaluate(() => ({ shown: !document.querySelector('#view-guide').hidden, colored: document.querySelectorAll('#view-guide pre span[class^="mtk"]').length, h: document.querySelectorAll('#view-guide h3').length }));
check('guide visible and colorized', guide.shown && guide.colored > 20 && guide.h >= 10, JSON.stringify(guide));
await page.screenshot({ path: `${OUT}/shot-guide.png` });

// 11. Tools in the browser
await page.click('#rail-tools');
await page.waitForTimeout(500);
const toolsText = await page.textContent('#view-tools');
check('commands for the example crate', toolsText.includes('bazel run //tests/programs/separate/a:a.dev') && toolsText.includes('bazel build //tests/programs/separate/a:a'), toolsText.slice(0, 200));
await page.screenshot({ path: `${OUT}/shot-tools.png` });

// 12. F5 in the browser: it does not run, it tells you
await page.keyboard.press('F5');
await page.waitForTimeout(300);
check('F5 explains itself in the browser', (await page.textContent('#toasts')).includes('browser'));

// 13. Settings
await page.click('#rail-settings');
await page.fill('#set-font', '16');
await page.waitForTimeout(200);
const fs16 = await page.evaluate(() => monaco.editor.getEditors()[0].getOption(monaco.editor.EditorOption.fontSize));
check('font size', fs16 === 16, String(fs16));
await page.fill('#set-font', '13.5');

// 14. Go to file
await page.click('#rail-explorer');
await page.keyboard.press('Control+p');
await page.waitForSelector('#quick-input');
await page.keyboard.type('main');
await page.waitForTimeout(200);
const quick = await page.$$eval('.palette .row', (els) => els.map(e => e.textContent));
await page.keyboard.press('Enter');
await page.waitForTimeout(600);
const afterQuick = await page.textContent('.tab[aria-selected="true"]');
check('Ctrl+P opens main.rt', /main\.rt/.test(afterQuick), JSON.stringify(quick));

// 15. Outline
await page.click('#right-tab-outline');
const outline = await page.$$eval('#view-outline .row', (els) => els.length);
check('outline has items', outline > 3, String(outline));
await page.click('#right-tab-claude');
check('missing Claude is explained', /It is not available|Looking for/.test(await page.textContent('#view-claude')));
await page.click('#right-tab-contracts');

// 16. Edits survive a reload
await page.click('.tab >> nth=0');
await page.evaluate(() => { const e = monaco.editor.getEditors()[0]; e.executeEdits('t', [{ range: new monaco.Range(1, 1, 1, 1), text: '// EDITED\n' }]); });
await page.waitForTimeout(900);
await load();
const persisted = await page.evaluate(() => ({ first: monaco.editor.getModels().find(x => x.uri.path.endsWith('contracts/src/lib.rt'))?.getLineContent(1), tabs: [...document.querySelectorAll('.tab .tname')].map(e => e.textContent) }));
check('edits and tabs survive a reload', persisted.first === '// EDITED' && persisted.tabs.length === 2, JSON.stringify(persisted));

// 17. New file
await page.click('#btn-new-file');
await page.fill('#dlg-input', 'mine/src/lib.rt');
await page.click('#dlg-ok');
await page.waitForTimeout(600);
await page.keyboard.type('fn double(x: u8) -> u8\n    requires { x < 128 }\n    ensures { result ≡ x + x }\n{\n    x + x');
await page.waitForTimeout(700);
const mine = await page.evaluate(() => ({ tab: document.querySelector('.tab[aria-selected="true"] .tname').textContent, tiles: [...document.querySelectorAll('.tile')].map(e => e.className), detail: document.querySelector('#fn-detail')?.textContent }));
check('new file with a contract is analyzed', mine.tab === 'lib.rt' && mine.tiles.length === 1 && mine.tiles[0].includes('contract') && /requires/.test(mine.detail || ''), JSON.stringify(mine).slice(0, 260));
await page.screenshot({ path: `${OUT}/shot-new.png` });

// 18. Open a file from disk (file input)
await page.setInputFiles('#file-input', { name: 'loose.rt', mimeType: 'text/plain', buffer: Buffer.from('#![dialect(Rust)]\nfn main() { unsafe { } }\n') });
await page.waitForTimeout(700);
const picked = await page.evaluate(() => ({ tab: document.querySelector('.tab[aria-selected="true"] .tname').textContent, tile: document.querySelector('.tile')?.className, eyebrow: document.querySelector('.eyebrow')?.textContent }));
check('picked file opens and is analyzed', picked.tab === 'loose.rt' && picked.tile.includes('unsafe') && /Rust dialect/.test(picked.eyebrow), JSON.stringify(picked));

// 19. Monaco in English
const label = await page.evaluate(() => monaco.editor.getEditors()[0].getAction('editor.action.commentLine')?.label);
check('editor commands in English', /comment/i.test(label || ''), String(label));
const mineLabel = await page.evaluate(() => monaco.editor.getEditors()[0].getAction('rattle.save')?.label);
check('own commands in the palette', /save/.test(mineLabel || ''), String(mineLabel));

// 20. The pinned note of the contracts panel
check('specification note in view', /Be explicit/.test(await page.textContent('#spec-tip')));

// 21. Semantic colors: each kind of name with its own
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
check('parameters, methods and calls classified', sem.call.join(' ') === 'max:functionCall x:parameter score:method y:parameter score:method' && sem.clause.join(' ') === 'x:parameter y:parameter', JSON.stringify(sem.call));
check('the parameter is painted in its color', sem.colors.length === 4 && sem.colors.every((c) => c === 'rgb(230, 183, 208)'), JSON.stringify(sem.colors));

// 22. Context-aware completion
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
check('after specs. it offers the definitions from specs/', inSpecs.some((r) => r.startsWith('larger')) && inSpecs.every((r) => !/^fn with contract/.test(r)), JSON.stringify(inSpecs).slice(0, 160));
const inClause = await suggestAt('ensures { result ≡ specs.larger x y }', 'ensures { ');
check('inside a clause it offers result and the parameters', inClause[0].startsWith('result') && inClause.some((r) => r.startsWith('x')) && inClause.some((r) => r.startsWith('specs')) && inClause.every((r) => !r.startsWith('fn ')), JSON.stringify(inClause).slice(0, 200));
const afterType = await suggestAt('max(x.score(), y.score())', 'end', '\n    Tally::');
check('after Type:: it offers its functions', afterType.some((r) => r.startsWith('new')) && afterType.some((r) => r.startsWith('count')), JSON.stringify(afterType).slice(0, 200));
const afterDot = await suggestAt('        self.count', 'self.');
check('after self. it offers fields and methods', afterDot.filter((r) => r.startsWith('count')).length >= 1 && afterDot.some((r) => /field of Tally|Tally/.test(r)), JSON.stringify(afterDot).slice(0, 200));
const inBody = await suggestAt('max(x.score(), y.score())', 'end', '\n    ');
check('in code it offers the parameters and the file\'s functions', inBody.slice(0, 6).some((r) => r.startsWith('x')) && inBody.some((r) => r.startsWith('max')), JSON.stringify(inBody.slice(0, 8)));

// 23. Parameter help with the contract of the called function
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
check('parameter help shows the signature and the contract', hints.includes('fn max(x: u8, y: u8) -> u8') && hints.includes('ensures') && /Promises/.test(hints), hints.replace(/\s+/g, ' ').slice(0, 200));
await page.keyboard.press('Escape');
await page.evaluate(() => monaco.editor.getEditors()[0].trigger('t', 'undo', null));

// 24. Go to definition
const def = await page.evaluate(async () => {
  const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
  const line = model.getLinesContent().findIndex((l) => l.includes('max(x.score(), y.score())')) + 1;
  editor.setPosition({ lineNumber: line, column: model.getLineContent(line).indexOf('max') + 2 }); editor.focus();
  editor.trigger('t', 'editor.action.revealDefinition', null);
  await new Promise((r) => setTimeout(r, 900));
  return model.getLineContent(editor.getPosition().lineNumber);
});
check('go to a function\'s definition', def.includes('pub fn max(x: u8, y: u8) -> u8'), def);

// 25. Formatting redoes the indentation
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
check('formatting restores the original indentation', formatted.changed && formatted.same, JSON.stringify(formatted.sample));

// 26. Indentation while typing: clauses in, the body brace out
await page.click('#btn-new-file');
await page.fill('#dlg-input', 'mine/src/other.rt');
await page.click('#dlg-ok');
await page.waitForTimeout(600);
// With pauses, the way a person types: the editor indents once it has read the line.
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
check('while typing, the clause indents and the body returns', JSON.stringify(typed) === JSON.stringify(['pub fn f(x: u8) -> u8', '    ensures { result ≡ x }', '{', '    x', '}']), JSON.stringify(typed));
await page.screenshot({ path: `${OUT}/shot-assist.png` });

// 27. The debugger in the browser: breakpoints can be marked, but debugging asks for the desktop app
await page.click('.tab >> nth=0');
await page.waitForTimeout(500);
await page.click('#bottom-tab-debug');
await page.waitForTimeout(300);
await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; const model = editor.getModel(); const line = model.getLinesContent().findIndex((l) => l.includes('if x < y { y } else { x }')) + 1; editor.setPosition({ lineNumber: line, column: 6 }); editor.revealLineInCenter(line); editor.focus(); });
await page.keyboard.press('F9');
await page.waitForTimeout(300);
const dbg = await page.evaluate(() => ({ text: document.querySelector('#pane-debug').textContent, glyphs: document.querySelectorAll('.bp-glyph').length, list: [...document.querySelectorAll('.dbg-bp-name strong')].map((el) => el.textContent), start: !!document.querySelector('#btn-dbg-start') }));
check('debugger in the browser: breakpoints yes, debugging in the app', dbg.glyphs === 1 && dbg.list.join() === 'max' && !dbg.start && /desktop app/.test(dbg.text) && /not lines or variables/.test(dbg.text), JSON.stringify({ ...dbg, text: dbg.text.length }));
await page.keyboard.press('F9');
await page.waitForTimeout(300);
check('F9 again removes the breakpoint', (await page.evaluate(() => document.querySelectorAll('.bp-glyph').length)) === 0);

await browser.close(); server.close();
finish(results, logs);
