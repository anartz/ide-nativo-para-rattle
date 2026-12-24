// The debugger, against a real gdb and a stand-in program shaped like a Rattle executable:
// functions with names such as `demo::double` and no line tables. The gdb part needs gdb, gcc and objcopy.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { serve, routeCdn } from './serve.mjs';
import { makeInit, attach } from './mockdesk.mjs';
import { ROOT, OUT, FIXTURES, playwright, freshCopy, finish } from './paths.mjs';
import { miValue, parseRecord, parseFunctions, splitSymbol, describeSymbol, symbolScore, matchSymbols, exitCode } from '../js/gdbmi.js';

const results = [];
const check = (name, ok, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 1. What gdb says
const stopped = parseRecord('*stopped,reason="breakpoint-hit",bkptno="2",frame={addr="0x0000555555555191",func="demo::Tally::twice",args=[]},thread-id="1"');
check('stop record', stopped.kind === '*' && stopped.cls === 'stopped' && stopped.data.frame.func === 'demo::Tally::twice' && same(stopped.data.frame.args, []) && stopped.data.bkptno === '2', JSON.stringify(stopped));
const done = parseRecord('12^done,register-values=[{number="0",value="0x2a"},{number="5",value="0x15"}]');
check('reply with a command number and a list', done.token === 12 && done.cls === 'done' && done.data['register-values'][1].value === '0x15', JSON.stringify(done));
check('console text with escapes', parseRecord('~"0x1189  demo::add\\n"').text === '0x1189  demo::add\n' && miValue('"na\\303\\257f \\"x\\""')[0] === 'naïf "x"');
check('what is not from gdb is program output', parseRecord('result 42') === null && parseRecord('(gdb) ').kind === 'prompt' && parseRecord('*** fin ***') === null);
check('exit code in octal', exitCode('03') === 3 && exitCode('012') === 10 && exitCode(undefined) === 0);

// 2. Symbols and functions
const listing = 'All defined functions:\n\nNon-debugging symbols:\n0x0000000000001189  demo::add\n0x0000000000001191  demo::Tally::twice\n0x00000000000011a0  other::Tally::add\n0x00000000000011b0  demo::add.thunk\n0x00000000000011c0  <demo::BankError as core::fmt::Display>::fmt\n';
const symbols = parseFunctions(listing);
check('list of the executable\'s functions', symbols.length === 5 && symbols[0].address === 0x1189n && symbols[4].name.endsWith('::fmt'), String(symbols.length));
check('names split without entering <…>', same(splitSymbol('<demo::BankError as core::fmt::Display>::fmt'), ['<demo::BankError as core::fmt::Display>', 'fmt']) && same(splitSymbol('a::b::c'), ['a', 'b', 'c']));
check('a free function matches its symbol, not a method nor its helper', same(matchSymbols(symbols, { name: 'add', owner: '' }, 'demo').map((s) => s.name), ['demo::add']));
check('a method matches by its type', same(matchSymbols(symbols, { name: 'twice', owner: 'Tally' }).map((s) => s.name), ['demo::Tally::twice']) && symbolScore('demo::Tally::twice', { name: 'twice', owner: 'Bank' }) === 0);
check('a method of a trait impl', same(matchSymbols(symbols, { name: 'fmt', owner: 'BankError' }).map((s) => s.name), ['<demo::BankError as core::fmt::Display>::fmt']));
check('what is not there does not match', matchSymbols(symbols, { name: 'nada', owner: '' }).length === 0);
check('from symbol to function', same(describeSymbol('demo::Tally::twice'), { name: 'twice', owner: 'Tally', crate: 'demo' }) && same(describeSymbol('<demo::BankError as core::fmt::Display>::fmt'), { name: 'fmt', owner: 'BankError', crate: '' }) && describeSymbol('main').owner === '');

// 3. In the app, with gdb
const has = (tool) => spawnSync('bash', ['-lc', `command -v ${tool}`]).status === 0;
if (!(has('gdb') && has('gcc') && has('objcopy'))) {
  results.push('SKIP debugger in the app: gdb, gcc or objcopy is missing');
  finish(results);
} else {
  const { chromium } = playwright();
  const S = path.join(OUT, 'debug');
  fs.rmSync(S, { recursive: true, force: true });
  fs.mkdirSync(path.join(S, 'home'), { recursive: true });
  const WS = freshCopy('debug/ws', path.join(FIXTURES, 'ws'));
  // The stand-in program: no debug information, and the names the `demo` crate would have.
  fs.mkdirSync(path.join(WS, 'bazel-bin', 'demo'), { recursive: true });
  execFileSync('gcc', ['-O1', '-g0', '-c', path.join(FIXTURES, 'debug', 'stand_in.c'), '-o', path.join(S, 'demo.o')]);
  execFileSync('objcopy', ['--redefine-sym', 'stand_in_fn=demo::double', '--redefine-sym', 'rattle_main=demo::main', path.join(S, 'demo.o')]);
  execFileSync('gcc', [path.join(S, 'demo.o'), '-o', path.join(WS, 'bazel-bin', 'demo', 'demo')]);

  const server = await serve(ROOT, 4176);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack?.split('\n').slice(0, 4).join('\n')}`));
  await routeCdn(page);
  await page.addInitScript(makeInit(path.join(S, 'home')));
  const desk = await attach(page, { binDir: path.join(FIXTURES, 'fakebin') });
  const status = () => page.textContent('#dbg-status');
  const waitStatus = async (pattern, ms = 15000) => { await page.waitForFunction((source) => new RegExp(source).test(document.querySelector('#dbg-status')?.textContent || ''), pattern.source, { timeout: ms }).catch(() => {}); return status(); };
  const register = (name) => page.evaluate((wanted) => { const cells = [...document.querySelectorAll('#dbg-registers .rn')]; const cell = cells.find((el) => el.textContent === wanted); return cell ? cell.nextElementSibling.textContent : ''; }, name);
  const lineOf = (text) => page.evaluate((needle) => monaco.editor.getEditors()[0].getModel().getLinesContent().findIndex((l) => l.includes(needle)) + 1, text);
  try {
    await page.goto('http://127.0.0.1:4176/', { waitUntil: 'load' });
    await page.waitForSelector('.view-line', { timeout: 20000 });
    await page.waitForTimeout(900);
    await page.click('#btn-open-folder');
    await page.waitForSelector('#picker-path');
    await page.waitForTimeout(400);
    await page.fill('#picker-path', S);
    await page.press('#picker-path', 'Enter');
    await page.waitForTimeout(500);
    await page.locator('#picker-list .row', { hasText: /^ws$/ }).click();
    await page.waitForTimeout(400);
    await page.click('#picker-ok');
    await page.waitForTimeout(900);
    await page.click('.tree .row.dir[data-path="demo"]');
    await page.waitForTimeout(300);
    await page.click('.tree .row.dir[data-path="demo/src"]');
    await page.waitForTimeout(300);
    await page.click('.tree .row.file[data-path="demo/src/main.rt"]');
    await page.waitForTimeout(900);

    // 3a. The tab, the note and the suggested executable
    await page.click('#bottom-tab-debug');
    await page.waitForTimeout(300);
    const idle = await page.evaluate(() => ({ note: document.querySelector('#dbg-note')?.textContent || '', binary: document.querySelector('#dbg-binary')?.value, status: document.querySelector('#dbg-status').textContent }));
    check('the debugger tab with its note and the crate\'s executable', /not lines or variables/.test(idle.note) && idle.binary === 'bazel-bin/demo/demo' && /Not debugging/.test(idle.status), JSON.stringify(idle).slice(0, 200));

    // 3b. Breakpoints: a click in the margin, and F9
    const dobleLine = await lineOf('pub fn double');
    const spot = await page.evaluate((line) => { const editor = monaco.editor.getEditors()[0]; const box = editor.getDomNode().getBoundingClientRect(); return { x: box.left + 9, y: box.top + editor.getTopForLineNumber(line) - editor.getScrollTop() + 9 }; }, dobleLine);
    await page.mouse.click(spot.x, spot.y);
    await page.waitForTimeout(300);
    await page.evaluate((line) => { const editor = monaco.editor.getEditors()[0]; editor.setPosition({ lineNumber: line, column: 5 }); editor.focus(); }, (await lineOf('println!')));
    await page.keyboard.press('F9');
    await page.waitForTimeout(300);
    const marked = await page.evaluate(() => ({ glyphs: document.querySelectorAll('.bp-glyph').length, list: [...document.querySelectorAll('.dbg-bp-name strong')].map((el) => el.textContent) }));
    check('breakpoints with a click in the margin and with F9', marked.glyphs === 2 && same(marked.list, ['double', 'main']), JSON.stringify(marked));

    // 3c. Debug: it stops on entering main
    await page.click('#btn-dbg-start');
    const atMain = await waitStatus(/Stopped on entering demo::main/);
    const first = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.dbg-chip')].map((el) => el.textContent), here: document.querySelectorAll('.dbg-here').length, caller: document.querySelector('#dbg-caller')?.textContent || '', asm: document.querySelectorAll('#dbg-asm > div').length, line: monaco.editor.getEditors()[0].getPosition().lineNumber }));
    check('stops on entering the marked function', /Stopped on entering demo::main/.test(atMain) && same(first.chips, ['set', 'set']), `${atMain} ${JSON.stringify(first.chips)}`);
    check('says who called it and shows registers and machine code', /Called by main/.test(first.caller) && /^0x[0-9a-f]+$/.test(await register('rip')) && first.asm >= 3, JSON.stringify(first));
    check('the editor goes to the function and marks it', first.here >= 1 && first.line === (await lineOf('fn main()')), JSON.stringify(first));

    // 3d. Continue to double, with its argument in a register
    await page.click('#btn-dbg-continue');
    const atDoble = await waitStatus(/Stopped on entering demo::double/);
    check('continue reaches the next breakpoint', /demo::double/.test(atDoble) && (await register('rdi')) === '0x15' && /Called by demo::main/.test(await page.textContent('#dbg-caller')), `${atDoble} rdi=${await register('rdi')}`);

    // 3e. Until it returns: the result ends up in rax
    await page.click('#btn-dbg-return');
    const back = await waitStatus(/Returned from demo::double/);
    check('"Until it returns" stops at the return, with the result', /Returned from demo::double/.test(back) && (await register('rax')) === '0x2a', `${back} rax=${await register('rax')}`);

    // 3f. One step of one instruction
    const ripBefore = await register('rip');
    await page.click('#btn-dbg-step');
    const stepped = await waitStatus(/Stopped in demo::main \+ \d+/);
    check('one step advances one instruction', /Stopped in demo::main \+ \d+/.test(stepped) && (await register('rip')) !== ripBefore, stepped);
    await page.screenshot({ path: `${S}/shot-debug.png` });
    await page.click('#rail-right').catch(() => {}); await page.waitForTimeout(400); await page.screenshot({ path: `${S}/shot-debug-wide.png` }); await page.click('#rail-right').catch(() => {}); await page.waitForTimeout(300);

    // 3g. To the end: program output and exit code
    await page.click('#btn-dbg-continue');
    const ended = await waitStatus(/The program exited/);
    const after = await page.evaluate(() => ({ out: document.querySelector('#dbg-output').textContent, start: !!document.querySelector('#btn-dbg-start'), here: document.querySelectorAll('.dbg-here').length }));
    check('the program ends: output and back to idle', /exited normally/.test(ended) && after.out.includes('42') && after.start && after.here === 0, `${ended} ${JSON.stringify(after)}`);

    // 3h. A function that is not in the executable
    await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; const model = editor.getModel(); const last = model.getLineCount(); editor.executeEdits('t', [{ range: new monaco.Range(last, model.getLineMaxColumn(last), last, model.getLineMaxColumn(last)), text: '\nfn phantom() {\n}\n' }]); });
    await page.waitForTimeout(700);
    await page.evaluate((line) => { const editor = monaco.editor.getEditors()[0]; editor.setPosition({ lineNumber: line, column: 4 }); editor.focus(); }, (await lineOf('fn phantom')));
    await page.keyboard.press('F9');
    await page.waitForTimeout(300);
    await page.click('#btn-dbg-start');
    await waitStatus(/Stopped on entering demo::main/);
    const ghost = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.dbg-chip')].map((el) => el.textContent), text: document.querySelector('#pane-debug').textContent }));
    check('warns about the function that is not in the executable', same(ghost.chips, ['set', 'set', 'not in the executable']) && /fuel = 0/.test(ghost.text), JSON.stringify(ghost.chips));
    await page.click('#btn-dbg-stop');
    check('Stop ends the debugging session', /Debugging stopped/.test(await waitStatus(/Debugging stopped/)) && (await page.$('#btn-dbg-start')) !== null);

    // 3i. Pausing a program that never ends
    for (let k = 0; k < 3; k++) await page.click('.dbg-bp .btn.icon >> nth=0');
    await page.waitForTimeout(300);
    await page.fill('#dbg-args', 'wait');
    await page.click('#btn-dbg-start');
    await waitStatus(/is running/);
    await page.waitForFunction(() => document.querySelector('#dbg-output').textContent.includes('waiting'), null, { timeout: 15000 }).catch(() => {});
    await page.click('#btn-dbg-pause');
    const paused = await waitStatus(/Signal SIGINT/);
    check('Pause stops a running program', /Signal SIGINT/.test(paused) && (await page.textContent('#dbg-output')).includes('waiting') && (await page.evaluate(() => document.querySelectorAll('.bp-glyph').length)) === 0, paused);
    await page.click('#btn-dbg-stop');
    await waitStatus(/Debugging stopped/);

    // 3j. An executable that does not exist
    await page.fill('#dbg-args', '');
    await page.fill('#dbg-binary', 'bazel-bin/demo/nada');
    await page.click('#btn-dbg-start');
    const missing = await waitStatus(/I cannot find the executable/);
    check('explains that the executable is missing', /I cannot find the executable bazel-bin\/demo\/nada/.test(missing) && /Prove/.test(missing), missing);
  } catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${S}/shot-abort.png` }); }
  desk.killAll(); await browser.close(); server.close();
  finish(results, logs.filter((line) => !/Canceled/.test(line.split('\n')[0])));
}
