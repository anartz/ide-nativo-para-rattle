// Desktop-app mode, against a simulation of the `desktop` capability with real files and processes.
// The language-server part only runs when ANTT_BIN (the antt program) and RATTLE_REPO (a checkout
// of Rattle's repository) are given:  ANTT_BIN=…/antt/target/release/antt RATTLE_REPO=…/rattle node test_desktop.mjs
import fs from 'node:fs';
import path from 'node:path';
import { serve, routeCdn } from './serve.mjs';
import { makeInit, attach } from './mockdesk.mjs';
import { ROOT, OUT, FIXTURES, playwright, freshCopy, finish } from './paths.mjs';
const { chromium } = playwright();
// Everything the test writes lands in out/desktop: the originals in fixtures/ are never touched.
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
page.on('pageerror', (e) => logs.push(`[pageerror after ${results.length} checks: ${results[results.length - 1]?.slice(0, 60)}] ${e.message}\n${e.stack?.split('\n').slice(0, 5).join('\n')}`));
await routeCdn(page);
await page.addInitScript(makeInit(path.join(S, 'home')));
const desk = await attach(page, { binDir: path.join(FIXTURES, 'fakebin') });
const results = [];
const check = (name, ok, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const load = async () => { await page.goto('http://127.0.0.1:4174/', { waitUntil: 'load' }); await page.waitForSelector('.view-line', { timeout: 20000 }); await page.waitForTimeout(900); };
await load();
try {
// 1. The app recognizes the desktop: icon, window, buttons
const boot = await page.evaluate(() => ({ icon: (window.__icon || '').slice(0, 22), win: window.__winOptions, mode: document.querySelector('#st-mode').textContent, install: document.querySelector('#btn-install').hidden, note: document.querySelector('#explorer-note').textContent }));
check('own icon and window', boot.icon === 'data:image/png;base64,' && boot.win?.minWidth === 880, JSON.stringify(boot.win));
check('desktop-app status', /Desktop app/.test(boot.mode) && boot.install && /Open folder/.test(boot.note), boot.mode);
fs.writeFileSync(`${S}/icon.png`, Buffer.from((await page.evaluate(() => window.__icon)).split(',')[1], 'base64'));

// 2. Open a folder with the in-page picker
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
check('folder picker', homeShown.endsWith('/home') && listed.includes('ws') && tree.includes('demo') && tree.includes('MODULE.bazel'), JSON.stringify(tree));
check('permission requested on open', (await page.evaluate(() => window.__perm)) === 'granted');

// 3. Open a file from disk, edit, the "unsaved" dot, Ctrl+S
await page.click('.tree .row.dir[data-path="demo"]');
await page.waitForTimeout(300);
await page.click('.tree .row.dir[data-path="demo/src"]');
await page.waitForTimeout(300);
await page.click('.tree .row.file[data-path="demo/src/main.rt"]');
await page.waitForTimeout(700);
const opened = await page.evaluate(() => ({ uri: monaco.editor.getEditors()[0].getModel().uri.toString(), tiles: [...document.querySelectorAll('.tile')].map((e) => e.className), save: document.querySelector('#btn-save').textContent }));
check('disk file opened and analyzed', opened.uri === `file://${WS}/demo/src/main.rt` && opened.tiles.length === 2 && opened.tiles[0].includes('total') && opened.save === 'Save', JSON.stringify(opened));
await page.evaluate(() => { const e = monaco.editor.getEditors()[0]; e.executeEdits('t', [{ range: new monaco.Range(8, 1, 8, 1), text: '    // FAILS on purpose\n' }]); });
await page.waitForTimeout(400);
check('tab marked as unsaved', await page.evaluate(() => document.querySelector('.tab[aria-selected="true"]').classList.contains('dirty')));
check('disk not changed yet', !fs.readFileSync(`${WS}/demo/src/main.rt`, 'utf8').includes('FAILS'));

// 3b. An unsaved draft survives a reload
await page.waitForTimeout(700);
await load();
await page.waitForTimeout(1200);
const afterReload = await page.evaluate(() => ({ ws: document.querySelector('#workspace-pill').textContent, dirty: document.querySelector('.tab[aria-selected="true"]')?.classList.contains('dirty'), has: monaco.editor.getEditors()[0].getModel()?.getValue().includes('FAILS') }));
check('reopens the folder and keeps the draft', afterReload.ws === WS && afterReload.dirty && afterReload.has, JSON.stringify(afterReload));

// 4. F5: saves and builds with the fake bazel; errors go to Problems
await page.click('.view-lines');
await page.keyboard.press('F5');
await page.waitForSelector('#output .o-err', { timeout: 15000, state: 'attached' });
await page.waitForTimeout(600);
const built = await page.evaluate(() => ({ out: document.querySelector('#output').textContent, probs: [...document.querySelectorAll('#pane-problems .problem')].map((e) => e.textContent), view: !document.querySelector('#pane-problems').hidden, dirty: document.querySelector('.tab[aria-selected="true"]').classList.contains('dirty') }));
check('F5 saves before building', fs.readFileSync(`${WS}/demo/src/main.rt`, 'utf8').includes('FAILS') && !built.dirty);
check('a single run per F5', (built.out.match(/Exited with code/g) || []).length === 1, String((built.out.match(/Exited with code/g) || []).length));
check('command and output', built.out.includes('$ bazel run //demo:demo.dev') && built.out.includes(`in ${WS}`) && built.out.includes('Exited with code 1'), built.out.slice(-260));
check('build errors in Problems', built.view && built.probs.length === 2 && built.probs[0].includes('needs a proof') && built.probs[0].includes('main.rt:8:5') && built.probs[1].includes('≡'), JSON.stringify(built.probs));
await page.screenshot({ path: `${S}/shot-build.png` });
await page.click('.tab >> nth=0');
await page.evaluate(() => monaco.editor.getEditors()[0].setPosition({ lineNumber: 1, column: 1 }));
await page.click('#pane-problems .problem >> nth=0');
await page.waitForTimeout(400);
check('clicking the error goes to its line', (await page.evaluate(() => monaco.editor.getEditors()[0].getPosition().lineNumber)) === 8);

// 5. Fix it, run from Tools, and a free-form command
await page.evaluate(() => { const e = monaco.editor.getEditors()[0]; e.executeEdits('t', [{ range: new monaco.Range(8, 1, 9, 1), text: '' }]); });
await page.click('#rail-tools');
await page.waitForTimeout(500);
const toolsText = await page.textContent('#view-tools');
check('crate detected on disk', toolsText.includes('//demo:demo') && toolsText.includes('rattle_binary') && toolsText.includes(`Bazel module: ${WS}`) && toolsText.includes('bazel run //demo:demo'), toolsText.slice(0, 160));
await page.click('#btn-cmd-run');
await page.waitForSelector('#output .o-ok', { timeout: 15000, state: 'attached' });
await page.waitForTimeout(400);
const ran = await page.evaluate(() => ({ out: document.querySelector('#output').textContent, probs: document.querySelectorAll('#pane-problems .problem').length }));
check('Run shows the program output', /\$ bazel run \/\/demo:demo\n[\s\S]*42\n✓ Finished successfully/.test(ran.out) && ran.probs === 0, ran.out.slice(-200));
await page.fill('#cmd-input', 'echo "áéí ≡ λ" && pwd');
await page.press('#cmd-input', 'Enter');
await page.waitForFunction(() => (document.querySelector('#output').textContent.match(/Finished successfully/g) || []).length >= 2, null, { timeout: 15000 });
const free = await page.textContent('#output');
check('free-form command with Unicode, run at the module root', free.includes('áéí ≡ λ') && free.trimEnd().includes(`${WS}\n✓`), free.slice(-120));

// 6. Stop a long command
await page.fill('#cmd-input', 'sleep 30');
await page.press('#cmd-input', 'Enter');
await page.waitForSelector('#btn-stop:not([hidden])');
await page.click('#btn-stop');
await page.waitForFunction(() => /Exited with code/.test(document.querySelector('#output').textContent.slice(-80)), null, { timeout: 10000 });
check('Stop ends the command', await page.evaluate(() => document.querySelector('#btn-stop').hidden && !document.querySelector('#btn-run').disabled));

// 7. Toolchain check
await page.click('#btn-check-tools');
await page.waitForFunction(() => document.querySelectorAll('#view-tools .step.ok, #view-tools .step.bad').length === 5, null, { timeout: 30000 });
const steps = await page.$$eval('#view-tools .step', (els) => els.map((e) => `${e.className.replace('step ', '')}:${e.querySelector('.st').textContent}:${e.querySelector('.sd').textContent}`));
check('toolchain: Linux and bazel ready, rattle missing', steps[0].startsWith('ok:') && steps[1].startsWith('ok:') && steps[1].includes('fakebin/bazel') && steps[3].startsWith('bad:'), JSON.stringify(steps));
await page.screenshot({ path: `${S}/shot-tools-desktop.png` });

// 8. New file on disk
await page.click('#rail-explorer');
await page.click('#btn-new-file');
await page.fill('#dlg-input', 'demo/src/extra/new.rt');
await page.click('#dlg-ok');
await page.waitForTimeout(700);
await page.keyboard.type('pub fn one() -> u8 { 1 }');
await page.keyboard.press('Control+s');
await page.waitForTimeout(500);
check('new file created and saved to disk', fs.existsSync(`${WS}/demo/src/extra/new.rt`) && fs.readFileSync(`${WS}/demo/src/extra/new.rt`, 'utf8').includes('pub fn one'));

// 9. Terminal
await page.click('#bottom-tab-terminal');
await page.waitForSelector('#pane-terminal .xterm', { timeout: 10000 });
await page.waitForTimeout(1200);
await page.click('#pane-terminal .xterm');
await page.keyboard.type('echo TERMINAL-$((6*7)) && pwd\n');
await page.waitForTimeout(1500);
const termText = await page.evaluate(() => [...document.querySelectorAll('#pane-terminal .xterm-rows > div')].map((d) => d.textContent).join('\n'));
check('integrated terminal in the folder', termText.includes('TERMINAL-42') && termText.includes(WS), termText.replace(/\s+/g, ' ').slice(0, 200));
await page.screenshot({ path: `${S}/shot-terminal.png` });

// 10. Claude (simulated)
await page.click('.tab:has-text("main.rt")');
await page.evaluate(() => monaco.editor.getEditors()[0].setPosition({ lineNumber: 7, column: 3 }));
await page.click('#right-tab-claude');
await page.click('#claude-quick-explain');
await page.waitForSelector('#claude-answer pre', { timeout: 5000 });
const claude = await page.evaluate(() => ({ pre: document.querySelector('#claude-answer pre').textContent, prompt: window.__lastPrompt }));
check('Claude: answer with a code block', claude.pre === 'ensures { result ≡ x + x }');
check('Claude: context carries guide, file and function', claude.prompt.includes('# A guide to Rattle') && claude.prompt.includes('Open file: demo/src/main.rt') && claude.prompt.includes('<function>') && claude.prompt.includes('requires { x < 128 }'));
await page.click('#right-tab-contracts');

if (withLsp) {
// 11. The real language server: antt lsp on the sample project from AnTT's primer
// A copy of the primer's sample project, with its std library mounted by absolute path.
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
await page.waitForFunction(() => /connected/.test(document.querySelector('#st-lsp').textContent), null, { timeout: 30000 });
check('antt lsp connected', true, await page.textContent('#st-lsp'));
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
check('hover shows the type, from the server', /ℕ|→|iter/.test(lsp1.hover) && lsp1.markers === 0, JSON.stringify(lsp1).slice(0, 300));
await page.screenshot({ path: `${S}/shot-lsp.png` });
// definition: from a use of `iter` to its declaration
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
check('go to definition', def.at !== def.use && /iter : ℕ → A → A/.test(def.text), JSON.stringify(def));
// a type error typed by hand shows up as a problem
await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; const model = editor.getModel(); const line = model.getLinesContent().findIndex((l) => l.startsWith('  iter zero a = a')) + 1; editor.executeEdits('t', [{ range: new monaco.Range(line, 1, line, 100), text: '  iter zero a = zero' }]); });
await page.waitForFunction(() => monaco.editor.getModelMarkers({ owner: 'antt' }).some((m) => m.severity === monaco.MarkerSeverity.Error), null, { timeout: 20000 });
const diag = await page.evaluate(() => ({ msg: monaco.editor.getModelMarkers({ owner: 'antt' })[0].message.slice(0, 140), probs: [...document.querySelectorAll('#pane-problems .problem')].map((e) => e.textContent.slice(0, 80)) }));
check('live AnTT error, in Problems', diag.probs.some((p) => p.includes('is checked against')), JSON.stringify(diag).slice(0, 200));
await page.screenshot({ path: `${S}/shot-lsp-error.png` });
await page.keyboard.press('Control+z');
await page.evaluate(() => monaco.editor.getEditors()[0].trigger('t', 'undo', null));
await page.waitForFunction(() => monaco.editor.getModelMarkers({ owner: 'antt' }).length === 0, null, { timeout: 20000 }).catch(() => {});
check('undo clears the error', (await page.evaluate(() => monaco.editor.getModelMarkers({ owner: 'antt' }).length)) === 0);
// formatting
const fmt = await page.evaluate(async () => {
  const editor = monaco.editor.getEditors()[0]; const model = editor.getModel();
  const line = model.getLinesContent().findIndex((l) => l.startsWith('  iter zero a = a')) + 1;
  editor.executeEdits('t', [{ range: new monaco.Range(line, 1, line, 100), text: '  iter   zero   a   =   a' }]);
  await new Promise((r) => setTimeout(r, 800));
  await editor.getAction('editor.action.formatDocument').run();
  await new Promise((r) => setTimeout(r, 1500));
  return model.getLineContent(line);
});
check('formatting with antt fmt', fmt === '  iter zero a = a', fmt);
// a .antt file in a Rattle crate (no antt-project.json) is not flagged as an error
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
await page.waitForFunction(() => /connected/.test(document.querySelector('#st-lsp').textContent), null, { timeout: 30000 });
await page.waitForTimeout(2500);
const loose = await page.evaluate(() => ({ markers: monaco.editor.getModelMarkers({ owner: 'antt' }).map((m) => [m.severity, m.message.slice(0, 60)]), probs: [...document.querySelectorAll('#pane-problems .problem')].map((e) => e.className + ' ' + e.textContent.slice(0, 70)), status: document.querySelector('#st-problems').textContent }));
check('loose crate file: informational note, not an error', loose.probs.length === 1 && loose.probs[0].includes('info') && /No problems/.test(loose.status), JSON.stringify(loose).slice(0, 300));
} else results.push('SKIP language server: set ANTT_BIN and RATTLE_REPO to test it');

// 12. Back to the examples, and download
await page.click('#btn-back-examples');
await page.waitForTimeout(900);
await page.click('#btn-save');
await page.waitForTimeout(400);
check('download in memory mode', JSON.stringify(await page.evaluate(() => window.__saved)).includes('lib.rt.txt'), JSON.stringify(await page.evaluate(() => window.__saved)));

} catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${S}/shot-abort.png` }); }
desk.killAll(); await browser.close(); server.close();
// Monaco leaves a "Canceled" promise when a file closes with requests in flight: it is not an app failure.
finish(results, logs.filter((line) => !/Canceled/.test(line.split('\n')[0])));
