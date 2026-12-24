// El depurador, contra un gdb de verdad y un programa de ensayo con la forma de un ejecutable de Rattle:
// funciones con nombres como `demo::doble` y ninguna tabla de líneas. La parte de gdb necesita gdb, gcc y objcopy.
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

// 1. Lo que dice gdb
const stopped = parseRecord('*stopped,reason="breakpoint-hit",bkptno="2",frame={addr="0x0000555555555191",func="demo::Tally::twice",args=[]},thread-id="1"');
check('aviso de parada', stopped.kind === '*' && stopped.cls === 'stopped' && stopped.data.frame.func === 'demo::Tally::twice' && same(stopped.data.frame.args, []) && stopped.data.bkptno === '2', JSON.stringify(stopped));
const done = parseRecord('12^done,register-values=[{number="0",value="0x2a"},{number="5",value="0x15"}]');
check('respuesta con número de orden y lista', done.token === 12 && done.cls === 'done' && done.data['register-values'][1].value === '0x15', JSON.stringify(done));
check('texto de consola con escapes', parseRecord('~"0x1189  demo::add\\n"').text === '0x1189  demo::add\n' && miValue('"na\\303\\257f \\"x\\""')[0] === 'naïf "x"');
check('lo que no es de gdb es salida del programa', parseRecord('result 42') === null && parseRecord('(gdb) ').kind === 'prompt' && parseRecord('*** fin ***') === null);
check('código de salida en octal', exitCode('03') === 3 && exitCode('012') === 10 && exitCode(undefined) === 0);

// 2. Símbolos y funciones
const listing = 'All defined functions:\n\nNon-debugging symbols:\n0x0000000000001189  demo::add\n0x0000000000001191  demo::Tally::twice\n0x00000000000011a0  other::Tally::add\n0x00000000000011b0  demo::add.thunk\n0x00000000000011c0  <demo::BankError as core::fmt::Display>::fmt\n';
const symbols = parseFunctions(listing);
check('lista de funciones del ejecutable', symbols.length === 5 && symbols[0].address === 0x1189n && symbols[4].name.endsWith('::fmt'), String(symbols.length));
check('nombres partidos sin entrar en <…>', same(splitSymbol('<demo::BankError as core::fmt::Display>::fmt'), ['<demo::BankError as core::fmt::Display>', 'fmt']) && same(splitSymbol('a::b::c'), ['a', 'b', 'c']));
check('una función libre casa con su símbolo, no con un método ni con su ayudante', same(matchSymbols(symbols, { name: 'add', owner: '' }, 'demo').map((s) => s.name), ['demo::add']));
check('un método casa por su tipo', same(matchSymbols(symbols, { name: 'twice', owner: 'Tally' }).map((s) => s.name), ['demo::Tally::twice']) && symbolScore('demo::Tally::twice', { name: 'twice', owner: 'Bank' }) === 0);
check('un método de un impl de trait', same(matchSymbols(symbols, { name: 'fmt', owner: 'BankError' }).map((s) => s.name), ['<demo::BankError as core::fmt::Display>::fmt']));
check('lo que no está no casa', matchSymbols(symbols, { name: 'nada', owner: '' }).length === 0);
check('de símbolo a función', same(describeSymbol('demo::Tally::twice'), { name: 'twice', owner: 'Tally', crate: 'demo' }) && same(describeSymbol('<demo::BankError as core::fmt::Display>::fmt'), { name: 'fmt', owner: 'BankError', crate: '' }) && describeSymbol('main').owner === '');

// 3. En la app, con gdb
const has = (tool) => spawnSync('bash', ['-lc', `command -v ${tool}`]).status === 0;
if (!(has('gdb') && has('gcc') && has('objcopy'))) {
  results.push('SKIP depurador en la app: faltan gdb, gcc u objcopy');
  finish(results);
} else {
  const { chromium } = playwright();
  const S = path.join(OUT, 'debug');
  fs.rmSync(S, { recursive: true, force: true });
  fs.mkdirSync(path.join(S, 'home'), { recursive: true });
  const WS = freshCopy('debug/ws', path.join(FIXTURES, 'ws'));
  // El programa de ensayo: sin información de depuración y con los nombres que tendría el crate `demo`.
  fs.mkdirSync(path.join(WS, 'bazel-bin', 'demo'), { recursive: true });
  execFileSync('gcc', ['-O1', '-g0', '-c', path.join(FIXTURES, 'debug', 'stand_in.c'), '-o', path.join(S, 'demo.o')]);
  execFileSync('objcopy', ['--redefine-sym', 'stand_in_fn=demo::doble', '--redefine-sym', 'rattle_main=demo::main', path.join(S, 'demo.o')]);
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

    // 3a. La pestaña, la nota y el ejecutable propuesto
    await page.click('#bottom-tab-debug');
    await page.waitForTimeout(300);
    const idle = await page.evaluate(() => ({ note: document.querySelector('#dbg-note')?.textContent || '', binary: document.querySelector('#dbg-binary')?.value, status: document.querySelector('#dbg-status').textContent }));
    check('pestaña del depurador con su aviso y el ejecutable del crate', /no las líneas ni las variables/.test(idle.note) && idle.binary === 'bazel-bin/demo/demo' && /Sin depurar/.test(idle.status), JSON.stringify(idle).slice(0, 200));

    // 3b. Paradas: un clic en el margen y F9
    const dobleLine = await lineOf('pub fn doble');
    const spot = await page.evaluate((line) => { const editor = monaco.editor.getEditors()[0]; const box = editor.getDomNode().getBoundingClientRect(); return { x: box.left + 9, y: box.top + editor.getTopForLineNumber(line) - editor.getScrollTop() + 9 }; }, dobleLine);
    await page.mouse.click(spot.x, spot.y);
    await page.waitForTimeout(300);
    await page.evaluate((line) => { const editor = monaco.editor.getEditors()[0]; editor.setPosition({ lineNumber: line, column: 5 }); editor.focus(); }, (await lineOf('println!')));
    await page.keyboard.press('F9');
    await page.waitForTimeout(300);
    const marked = await page.evaluate(() => ({ glyphs: document.querySelectorAll('.bp-glyph').length, list: [...document.querySelectorAll('.dbg-bp-name strong')].map((el) => el.textContent) }));
    check('paradas con un clic en el margen y con F9', marked.glyphs === 2 && same(marked.list, ['doble', 'main']), JSON.stringify(marked));

    // 3c. Depurar: para al entrar en main
    await page.click('#btn-dbg-start');
    const atMain = await waitStatus(/Parado al entrar en demo::main/);
    const first = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.dbg-chip')].map((el) => el.textContent), here: document.querySelectorAll('.dbg-here').length, caller: document.querySelector('#dbg-caller')?.textContent || '', asm: document.querySelectorAll('#dbg-asm > div').length, line: monaco.editor.getEditors()[0].getPosition().lineNumber }));
    check('para al entrar en la función marcada', /Parado al entrar en demo::main/.test(atMain) && same(first.chips, ['puesta', 'puesta']), `${atMain} ${JSON.stringify(first.chips)}`);
    check('dice quién la llamó y enseña registros y código máquina', /La llamó main/.test(first.caller) && /^0x[0-9a-f]+$/.test(await register('rip')) && first.asm >= 3, JSON.stringify(first));
    check('el editor va a la función y la señala', first.here >= 1 && first.line === (await lineOf('fn main()')), JSON.stringify(first));

    // 3d. Continuar hasta doble, con su argumento en un registro
    await page.click('#btn-dbg-continue');
    const atDoble = await waitStatus(/Parado al entrar en demo::doble/);
    check('continuar llega a la siguiente parada', /demo::doble/.test(atDoble) && (await register('rdi')) === '0x15' && /La llamó demo::main/.test(await page.textContent('#dbg-caller')), `${atDoble} rdi=${await register('rdi')}`);

    // 3e. Hasta que vuelva: el resultado queda en rax
    await page.click('#btn-dbg-return');
    const back = await waitStatus(/Volvió de demo::doble/);
    check('«Hasta que vuelva» para a la vuelta, con el resultado', /Volvió de demo::doble/.test(back) && (await register('rax')) === '0x2a', `${back} rax=${await register('rax')}`);

    // 3f. Un paso de una instrucción
    const ripBefore = await register('rip');
    await page.click('#btn-dbg-step');
    const stepped = await waitStatus(/Parado en demo::main \+ \d+/);
    check('un paso avanza una instrucción', /Parado en demo::main \+ \d+/.test(stepped) && (await register('rip')) !== ripBefore, stepped);
    await page.screenshot({ path: `${S}/shot-debug.png` });
    await page.click('#rail-right').catch(() => {}); await page.waitForTimeout(400); await page.screenshot({ path: `${S}/shot-debug-wide.png` }); await page.click('#rail-right').catch(() => {}); await page.waitForTimeout(300);

    // 3g. Hasta el final: salida del programa y código
    await page.click('#btn-dbg-continue');
    const ended = await waitStatus(/El programa terminó/);
    const after = await page.evaluate(() => ({ out: document.querySelector('#dbg-output').textContent, start: !!document.querySelector('#btn-dbg-start'), here: document.querySelectorAll('.dbg-here').length }));
    check('el programa acaba: salida y vuelta al reposo', /terminó bien/.test(ended) && after.out.includes('42') && after.start && after.here === 0, `${ended} ${JSON.stringify(after)}`);

    // 3h. Una función que no está en el ejecutable
    await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; const model = editor.getModel(); const last = model.getLineCount(); editor.executeEdits('t', [{ range: new monaco.Range(last, model.getLineMaxColumn(last), last, model.getLineMaxColumn(last)), text: '\nfn fantasma() {\n}\n' }]); });
    await page.waitForTimeout(700);
    await page.evaluate((line) => { const editor = monaco.editor.getEditors()[0]; editor.setPosition({ lineNumber: line, column: 4 }); editor.focus(); }, (await lineOf('fn fantasma')));
    await page.keyboard.press('F9');
    await page.waitForTimeout(300);
    await page.click('#btn-dbg-start');
    await waitStatus(/Parado al entrar en demo::main/);
    const ghost = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.dbg-chip')].map((el) => el.textContent), text: document.querySelector('#pane-debug').textContent }));
    check('avisa de la función que no está en el ejecutable', same(ghost.chips, ['puesta', 'puesta', 'no está en el ejecutable']) && /fuel = 0/.test(ghost.text), JSON.stringify(ghost.chips));
    await page.click('#btn-dbg-stop');
    check('Detener termina la depuración', /Depuración detenida/.test(await waitStatus(/Depuración detenida/)) && (await page.$('#btn-dbg-start')) !== null);

    // 3i. Pausar un programa que no acaba
    for (let k = 0; k < 3; k++) await page.click('.dbg-bp .btn.icon >> nth=0');
    await page.waitForTimeout(300);
    await page.fill('#dbg-args', 'wait');
    await page.click('#btn-dbg-start');
    await waitStatus(/en marcha/);
    await page.waitForFunction(() => document.querySelector('#dbg-output').textContent.includes('waiting'), null, { timeout: 15000 }).catch(() => {});
    await page.click('#btn-dbg-pause');
    const paused = await waitStatus(/Señal SIGINT/);
    check('Pausar detiene un programa en marcha', /Señal SIGINT/.test(paused) && (await page.textContent('#dbg-output')).includes('waiting') && (await page.evaluate(() => document.querySelectorAll('.bp-glyph').length)) === 0, paused);
    await page.click('#btn-dbg-stop');
    await waitStatus(/Depuración detenida/);

    // 3j. Un ejecutable que no existe
    await page.fill('#dbg-args', '');
    await page.fill('#dbg-binary', 'bazel-bin/demo/nada');
    await page.click('#btn-dbg-start');
    const missing = await waitStatus(/No encuentro el ejecutable/);
    check('explica que falta el ejecutable', /No encuentro el ejecutable bazel-bin\/demo\/nada/.test(missing) && /Demostrar/.test(missing), missing);
  } catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${S}/shot-abort.png` }); }
  desk.killAll(); await browser.close(); server.close();
  finish(results, logs.filter((line) => !/Canceled/.test(line.split('\n')[0])));
}
