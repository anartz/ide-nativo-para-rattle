// Las ayudas de uso: buscar y reemplazar en los archivos, «Nuevo proyecto», errores explicados y asistente de instalación.
import fs from 'node:fs';
import path from 'node:path';
import { serve, routeCdn } from './serve.mjs';
import { makeInit, attach } from './mockdesk.mjs';
import { ROOT, OUT, FIXTURES, playwright, freshCopy, finish } from './paths.mjs';
import { buildMatcher, findInText, replaceInText } from '../js/search.js';
import { projectFiles } from '../js/project.js';
import { analyze } from '../js/analyze.js';
import { explain, searchMessages } from '../js/explain.js';
import { MESSAGES } from '../js/errors-table.js';
import { parseDiagnostics } from '../js/build.js';
import { shellDir, probeScript, parseProbe, stepsFor, duration } from '../js/setup.js';

const results = [];
const check = (name, ok, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 1. Buscar: el texto
const sample = 'fn max(x: u8) {\n    Max::max(x)\n}\nlet maximum = max;\n';
const plain = findInText(sample, buildMatcher({ query: 'max' }));
check('busca sin distinguir mayúsculas', plain.length === 5 && same([plain[0].line, plain[0].col, plain[1].line, plain[1].col], [1, 4, 2, 5]) && plain[1].text === 'Max::max(x)' && plain[1].at === 0, JSON.stringify(plain.map((hit) => [hit.line, hit.col])));
check('distingue mayúsculas y palabras completas', findInText(sample, buildMatcher({ query: 'max', caseSensitive: true })).length === 4 && findInText(sample, buildMatcher({ query: 'max', caseSensitive: true, wholeWord: true })).length === 3);
check('los signos se buscan tal cual', findInText('a.b a+b a.b', buildMatcher({ query: 'a.b' })).length === 2 && findInText('f(x) ≡ y', buildMatcher({ query: '≡' }))[0].col === 6);
check('expresión regular, válida o no', findInText(sample, buildMatcher({ query: 'm[a-z]+m', regex: true })).length === 1 && buildMatcher({ query: '(', regex: true }) instanceof Error && buildMatcher({ query: '' }) === null);
check('reemplazo literal y con grupos', same(replaceInText('a.b a+b', buildMatcher({ query: 'a.b' }), '$1'), { text: '$1 a+b', count: 1 }) && same(replaceInText('fn uno() fn dos()', buildMatcher({ query: 'fn (\\w+)', regex: true }), 'pub fn $1_v2', true), { text: 'pub fn uno_v2() pub fn dos_v2()', count: 2 }));

// 2. Nuevo proyecto: los archivos de la plantilla
const full = projectFiles({ name: 'calc', kind: 'binary', proofs: true });
const text = (files, path) => files.find((file) => file.path === path)?.text || '';
check('plantilla con contrato: el crate entero', same(full.map((file) => file.path), ['calc/BUILD.bazel', 'calc/src/main.rt', 'calc/specs/Lib.antt', 'calc/proofs/Lib.antt'])
  && text(full, 'calc/BUILD.bazel').includes('load("@rattle//bazel:rules.bzl", "rattle_binary")') && text(full, 'calc/BUILD.bazel').includes('name = "calc"')
  && text(full, 'calc/proofs/Lib.antt').includes('use Rattle.calc.crate.needs as needs') && text(full, 'calc/proofs/Lib.antt').includes('use auto as default_tactic')
  && text(full, 'calc/specs/Lib.antt').includes('abbrev pub larger : ℕ → ℕ → ℕ'), JSON.stringify(full.map((file) => file.path)));
const read = analyze(text(full, 'calc/src/main.rt'));
check('el código de la plantilla se lee sin fallos', read.problems.length === 0 && same(read.functions.map((f) => [f.name, f.status]), [['max', 'total'], ['main', 'bare']]) && read.functions[0].clauses[0].text === 'result ≡ specs.larger x y', JSON.stringify(read.functions.map((f) => [f.name, f.status])));
const rust = projectFiles({ name: 'util', kind: 'library', proofs: false, inRattle: true });
check('plantilla sin pruebas, dentro del repositorio de Rattle', same(rust.map((file) => file.path), ['util/BUILD.bazel', 'util/src/lib.rt']) && text(rust, 'util/BUILD.bazel').includes('load("//bazel:rules.bzl", "rattle_library")') && text(rust, 'util/BUILD.bazel').includes('deps = ["//library/std"]')
  && text(rust, 'util/src/lib.rt').startsWith('#![dialect(Rust)]') && text(rust, 'util/src/lib.rt').includes('pub fn larger') && analyze(text(rust, 'util/src/lib.rt')).problems.length === 0);
const withModule = projectFiles({ name: 'calc', module: { rattlePath: '/home/ana/rattle/rattle', bazelVersion: '9.3.1\n' } });
check('plantilla con módulo de Bazel', same(withModule.map((file) => file.path).slice(-3), ['MODULE.bazel', '.gitignore', '.bazelversion']) && text(withModule, 'MODULE.bazel').includes('path = "/home/ana/rattle/rattle",') && text(withModule, 'MODULE.bazel').includes('bazel_dep(name = "rattle")') && text(withModule, '.bazelversion') === '9.3.1\n');

// 3. Errores explicados: la tabla oficial de mensajes
const rowOf = (text) => { const found = explain(text); return found.length ? found[0].index + 1 : 0; };
check('la tabla tiene sus 36 filas, con causa y qué escribir', MESSAGES.length === 36 && MESSAGES.every((row) => row.seen && row.cause && row.write && Array.isArray(row.match)));
check('reconoce mensajes reales del compilador', rowOf("a value that can't be dropped is lost here; pass it on, or give its type `Drop` by a derive or a bound") === 29
  && rowOf('`loop-i` is not a field of record `count-given`') === 5 && rowOf('mark the function `#[unconfined]`') === 15
  && rowOf('expected type ℕ, but this has type ℤ') === 28 && rowOf('list a lemma about the terms that it did not look into — grind found no proof') === 21
  && rowOf('module Rattle.app.specs has no Sizes that can be named from here') === 27 && rowOf('module Rattle.app.types has no E that can be named from here') === 26,
  [29, 5, 15, 28, 21, 27, 26].join());
check('lo que la tabla no recoge se queda sin explicación', rowOf("comparisons can't be chained") === 0 && rowOf('') === 0 && rowOf('expected `u8`, found `bool`') === 0);
check('la tabla se busca por palabras', searchMessages('grind zzz').length === 0 && searchMessages('grind inducción')[0].index === 20 && searchMessages('not a field')[0].index === 4 && searchMessages('').length === 36, JSON.stringify(searchMessages('grind inducción').map((item) => item.index)));
const diagnostics = parseDiagnostics("error: a borrowed value doesn't live long enough\n  --> bodies.rt:23:1\n   |\n23 | }\n   | ^\nnote: the borrow is at bodies.rt:22:5\n   |\n22 |     &local\n\nerror: expected `u8`, found `bool`\n  --> bodies.rt:11:5\n");
check('las notas del compilador acompañan a su error', diagnostics.length === 2 && same(diagnostics[0].notes, ['the borrow is at bodies.rt:22:5']) && diagnostics[0].line === 23 && same(diagnostics[1].notes, []), JSON.stringify(diagnostics));

// 4. Asistente de instalación: qué se comprueba y qué pasos salen
check('la carpeta se escribe bien para la shell', shellDir('~/rattle') === `"$HOME"/'rattle'` && shellDir('/opt/mi rattle/') === `'/opt/mi rattle'` && shellDir('') === `"$HOME"/'rattle'` && probeScript('~/x').includes(`repo="$HOME"/'x'`));
const fresh = parseProbe('system=Linux x86_64\navx2=yes\nmemory=33554432\ndisk=209715200\nhome=/home/ana\ngcc=/usr/bin/gcc\ngit=/usr/bin/git\ncurl=\nbazel=\nrustup=\nrepo=/home/ana/rattle\n');
const states = (steps) => Object.fromEntries(steps.map((step) => [step.id, step.state]));
const first = stepsFor(fresh, { dir: '~/rattle' });
check('con una máquina nueva: falta curl, y lo demás espera', fresh.linux && fresh.memory === 32 && fresh.disk === 200 && same(states(first), { linux: 'ok', machine: 'ok', basics: 'todo', bazel: 'wait', rustup: 'wait', repo: 'wait', compiler: 'wait', check: 'wait' })
  && first[2].action.mode === 'terminal' && first[2].action.command === 'sudo apt-get update && sudo apt-get install -y curl', JSON.stringify(states(first)));
const ready = parseProbe('system=Linux x86_64\navx2=yes\nmemory=33554432\ndisk=209715200\ngcc=/usr/bin/gcc\ngit=/usr/bin/git\ncurl=/usr/bin/curl\nbazel=/home/ana/.local/bin/bazel\nrustup=/home/ana/.cargo/bin/rustup\nrepo=/home/ana/rattle\ncloned=yes\n');
const second = stepsFor(ready, { dir: '~/rattle' });
check('con todo instalado: toca compilar, en segundo plano', same(states(second), { linux: 'ok', machine: 'ok', basics: 'ok', bazel: 'ok', rustup: 'ok', repo: 'ok', compiler: 'todo', check: 'wait' }) && second[6].action.mode === 'background'
  && second[6].action.command.includes('rustup target add x86_64-unknown-linux-musl') && second[6].action.command.includes('nohup setsid ./bootstrap.sh > bootstrap.log'), JSON.stringify(states(second)));
const going = stepsFor(parseProbe('system=Linux x86_64\navx2=yes\nmemory=33554432\ndisk=209715200\ngcc=a\ngit=a\ncurl=a\nbazel=a\nrustup=a\nrepo=/r\ncloned=yes\nrunning=4242\nstarted=1000\nnow=4900\n'), {});
check('una compilación en marcha dice cuánto lleva', states(going).compiler === 'running' && going[6].detail.includes('1 h 5 min') && !going[6].action && duration(30) === 'menos de un minuto' && duration(600) === '10 min');
check('en un Mac, o en Windows sin WSL, lo dice', stepsFor(null, { platform: 'darwin' })[0].state === 'bad' && stepsFor(null, { platform: 'win32', distros: [] })[0].manual === 'wsl --install -d Ubuntu' && stepsFor(null, { platform: 'win32', distros: [] }).slice(1).every((step) => step.state === 'wait'));
const small = stepsFor(parseProbe('system=Linux x86_64\nmemory=8388608\ndisk=209715200\ngcc=a\ngit=a\ncurl=a\nbazel=a\nrustup=a\nrepo=/r\ncloned=yes\n'), {});
check('una máquina corta se avisa, pero no impide seguir', states(small).machine === 'bad' && /AVX2/.test(small[1].detail) && states(small).compiler === 'todo');

const { chromium } = playwright();
const server = await serve(ROOT, 4179);
const browser = await chromium.launch();
const logs = [];
const watch = (page) => {
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack?.split('\n').slice(0, 4).join('\n')}`));
};

// 5. En el navegador, sobre los ejemplos
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(page);
  await routeCdn(page);
  try {
    await page.goto('http://127.0.0.1:4179/', { waitUntil: 'load' });
    await page.waitForSelector('.view-line', { timeout: 20000 });
    await page.waitForTimeout(900);

    // 5a. Ctrl+Mayús+F busca en todos los archivos
    await page.keyboard.press('Control+Shift+F');
    await page.waitForSelector('#search-query:focus');
    await page.keyboard.type('specs.larger');
    await page.waitForFunction(() => /resultado/.test(document.querySelector('#search-status').textContent), null, { timeout: 8000 }).catch(() => {});
    const first = await page.evaluate(() => ({ status: document.querySelector('#search-status').textContent, files: [...document.querySelectorAll('.search-file-name')].map((el) => el.textContent), hits: document.querySelectorAll('.search-hit').length, marks: [...document.querySelectorAll('.search-hit mark')].map((el) => el.textContent) }));
    check('Ctrl+Mayús+F busca en toda la carpeta', /^\d+ resultados en \d+ archivos$/.test(first.status) && first.files.some((f) => f.startsWith('lib.rt')) && first.files.length >= 2 && first.hits >= 3 && first.marks.every((m) => m === 'specs.larger'), JSON.stringify(first).slice(0, 260));
    await page.locator('.search-hit', { hasText: 'result ≡' }).first().click();
    await page.waitForTimeout(600);
    const jumped = await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; return { tab: document.querySelector('.tab[aria-selected="true"]').textContent, selected: editor.getModel().getValueInRange(editor.getSelection()) }; });
    check('un resultado abre el archivo y selecciona lo encontrado', jumped.tab.startsWith('lib.rt') && jumped.selected === 'specs.larger', JSON.stringify(jumped));
    await page.screenshot({ path: `${OUT}/shot-search.png` });

    // 5b. Opciones y expresión regular
    await page.fill('#search-query', 'Tally');
    await page.click('#search-case');
    await page.click('#search-word');
    await page.waitForTimeout(900);
    const exact = await page.evaluate(() => [...document.querySelectorAll('.search-hit mark')].map((el) => el.textContent));
    check('mayúsculas y palabra completa', exact.length >= 3 && exact.every((m) => m === 'Tally'), JSON.stringify(exact));
    await page.click('#search-regex');
    await page.fill('#search-query', 'fn (max|best');
    await page.waitForTimeout(900);
    const broken = await page.textContent('#search-status');
    await page.fill('#search-query', 'fn (max|best)\\b');
    await page.waitForTimeout(900);
    const regex = await page.evaluate(() => [...document.querySelectorAll('.search-hit mark')].map((el) => el.textContent));
    check('expresión regular, y aviso si está mal escrita', /no es válida/.test(broken) && regex.includes('fn max') && regex.includes('fn best'), `${broken} ${JSON.stringify(regex)}`);

    // 5c. Reemplazar en un archivo abierto y en otro cerrado
    await page.click('#search-regex');
    await page.fill('#search-query', 'larger');
    await page.fill('#search-replace', 'mayor');
    await page.waitForTimeout(900);
    const before = await page.evaluate(() => ({ count: document.querySelectorAll('.search-hit').length, files: document.querySelectorAll('.search-file').length }));
    await page.click('#btn-replace-all');
    await page.waitForSelector('.modal');
    const question = await page.textContent('.modal');
    await page.click('.modal .btn.green');
    await page.waitForTimeout(1200);
    await page.fill('#search-query', 'mayor');
    await page.waitForTimeout(900);
    const after = await page.evaluate(() => ({ count: document.querySelectorAll('.search-hit').length, open: monaco.editor.getEditors()[0].getModel().getValue().includes('specs.mayor x y'), none: null }));
    await page.fill('#search-query', 'larger');
    await page.waitForTimeout(900);
    after.none = await page.textContent('#search-status');
    check('reemplazar todo, con confirmación', before.count >= 4 && before.files >= 2 && question.includes(`${before.count} apariciones`) && after.count === before.count && after.open && /Nada coincide/.test(after.none), JSON.stringify({ before, after, question: question.slice(0, 120) }));

    // 5d. Nuevo proyecto desde el explorador
    await page.click('#rail-explorer');
    await page.click('#btn-new-project');
    await page.waitForSelector('#project-name');
    await page.fill('#project-name', 'Mi Crate');
    await page.click('#project-create');
    const refused = await page.textContent('#project-problem');
    await page.fill('#project-name', 'calc');
    const preview = await page.textContent('#project-preview');
    await page.screenshot({ path: `${OUT}/shot-project.png` });
    await page.click('#project-create');
    await page.waitForFunction(() => document.querySelector('.tab[aria-selected="true"]')?.textContent.startsWith('main.rt'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(900);
    const made = await page.evaluate(() => ({ tree: [...document.querySelectorAll('.tree .row')].map((el) => el.dataset.path), tab: document.querySelector('.tab[aria-selected="true"]').textContent, tiles: [...document.querySelectorAll('.tile')].map((el) => el.className), first: monaco.editor.getEditors()[0].getModel().getLineContent(1), modal: !!document.querySelector('.modal') }));
    check('un nombre que no vale se explica', /minúsculas/.test(refused), refused);
    check('Nuevo proyecto crea el crate y abre su código', preview.split('\n').length === 4 && made.tree.includes('calc/src/main.rt') && made.tree.includes('calc/BUILD.bazel') && made.tab.startsWith('main.rt') && made.first === '#![targets("x86_64-linux")]' && made.tiles.length === 2 && made.tiles[0].includes('total') && !made.modal, JSON.stringify(made).slice(0, 300));
    await page.keyboard.press('Control+Shift+F');
    await page.fill('#search-query', 'Rattle.calc.crate.needs');
    await page.waitForTimeout(900);
    check('lo creado entra en la búsqueda', (await page.evaluate(() => [...document.querySelectorAll('.search-file-name')].map((el) => el.textContent))).some((f) => f.startsWith('Lib.antt') && f.includes('calc/proofs')));

    // 5e. La tabla de mensajes, con su buscador
    await page.click('#bottom-tab-problems');
    await page.click('#btn-messages');
    await page.waitForSelector('#messages-query');
    const whole = await page.evaluate(() => ({ rows: document.querySelectorAll('.messages-list .explain-row').length, count: document.querySelector('#messages-count').textContent }));
    await page.fill('#messages-query', 'not a field');
    await page.waitForTimeout(300);
    const narrowed = await page.evaluate(() => ({ rows: document.querySelectorAll('.messages-list .explain-row').length, count: document.querySelector('#messages-count').textContent, text: document.querySelector('.messages-list .explain-row').textContent, code: document.querySelectorAll('.messages-list .explain-row code').length }));
    check('la tabla de mensajes se abre y se filtra', whole.rows === 36 && /^36 filas/.test(whole.count) && narrowed.rows >= 1 && narrowed.rows < 12 && /de 36 filas/.test(narrowed.count) && narrowed.text.includes('Etiqueta los bucles') && narrowed.code > 3, JSON.stringify({ whole, narrowed: { ...narrowed, text: narrowed.text.slice(0, 80) } }));
    await page.keyboard.press('Escape');

    // 5f. El asistente en el navegador: los pasos y sus órdenes, sin ejecutar nada
    await page.click('#rail-tools');
    await page.click('#btn-setup');
    await page.waitForSelector('#setup-steps');
    const browserSteps = await page.evaluate(() => ({ steps: document.querySelectorAll('#setup-steps .step').length, buttons: document.querySelectorAll('#setup-steps .btn.green').length, text: document.querySelector('.modal').textContent, log: !!document.querySelector('#setup-log') }));
    check('el asistente en el navegador enseña los pasos sin ejecutarlos', browserSteps.steps === 8 && browserSteps.buttons === 0 && !browserSteps.log && /Instalado como app/.test(browserSteps.text), JSON.stringify({ ...browserSteps, text: browserSteps.text.slice(0, 90) }));
    await page.keyboard.press('Escape');
  } catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${OUT}/shot-workflow-abort.png` }); }
  await page.close();
}

// 6. En la app de escritorio simulada
const S = path.join(OUT, 'workflow');
fs.rmSync(S, { recursive: true, force: true });
const HOME = path.join(S, 'home');
fs.mkdirSync(path.join(HOME, 'proyectos'), { recursive: true });
const openFolder = async (page, parent, name) => {
  await page.click('#btn-open-folder');
  await page.waitForSelector('#picker-path');
  await page.waitForTimeout(400);
  await page.fill('#picker-path', parent);
  await page.press('#picker-path', 'Enter');
  await page.waitForTimeout(500);
  await page.locator('#picker-list .row', { hasText: new RegExp(`^${name}$`) }).click();
  await page.waitForTimeout(400);
  await page.click('#picker-ok');
  await page.waitForTimeout(900);
};
const stepStates = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#setup-steps .step')].map((el) => [el.dataset.step, el.dataset.state])));
const waitStep = (page, id, state, ms = 20000) => page.waitForFunction(([step, wanted]) => document.querySelector(`#setup-steps .step[data-step="${step}"]`)?.dataset.state === wanted && !document.querySelector('#setup-stop'), [id, state], { timeout: ms }).then(() => true, () => false);

// 6a. El asistente instala cada cosa: aquí con un curl y un git de mentira, y en una carpeta personal de pruebas
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  await routeCdn(page);
  await page.addInitScript(makeInit(HOME));
  const desk = await attach(page, { binDir: '', home: HOME, path: `${path.join(FIXTURES, 'setupbin')}:/usr/bin:/bin` });
  try {
    await page.goto('http://127.0.0.1:4179/', { waitUntil: 'load' });
    await page.waitForSelector('.view-line', { timeout: 20000 });
    await page.waitForTimeout(900);
    await page.click('#rail-tools');
    await page.click('#btn-setup');
    await page.waitForSelector('#setup-run-bazel', { timeout: 20000 });
    const start = await stepStates(page);
    check('el asistente comprueba la máquina al abrirse', start.linux === 'ok' && start.basics === 'ok' && start.bazel === 'todo' && start.rustup === 'todo' && start.repo === 'todo' && start.compiler === 'wait' && start.check === 'wait', JSON.stringify(start));
    await page.fill('#setup-dir', '~/rattle-src');
    await page.press('#setup-dir', 'Enter');
    await page.waitForTimeout(1200);
    await page.click('#setup-run-bazel');
    const bazelOk = await waitStep(page, 'bazel', 'ok');
    await page.click('#setup-run-rustup');
    const rustupOk = await waitStep(page, 'rustup', 'ok');
    check('Bazelisk y rustup se instalan con un botón', bazelOk && rustupOk && fs.existsSync(path.join(HOME, '.local/bin/bazel')) && fs.existsSync(path.join(HOME, '.cargo/bin/rustup')) && /rustup is installed now/.test(await page.textContent('#setup-log')), JSON.stringify(await stepStates(page)));
    await page.click('#setup-run-repo');
    const cloned = await waitStep(page, 'repo', 'ok');
    check('clona Rattle en la carpeta elegida', cloned && fs.existsSync(path.join(HOME, 'rattle-src/rattle/bootstrap.sh')) && (await stepStates(page)).compiler === 'todo', JSON.stringify(await stepStates(page)));
    await page.click('#setup-run-compiler');
    const began = await page.waitForFunction(() => document.querySelector('#setup-steps .step[data-step="compiler"]')?.dataset.state === 'running', null, { timeout: 15000 }).then(() => true, () => false);
    const during = began ? await page.evaluate(() => document.querySelector('#setup-steps .step[data-step="compiler"] .sd').textContent) : '';
    await page.screenshot({ path: `${S}/shot-setup.png` });
    const built = await waitStep(page, 'compiler', 'ok', 30000);
    await page.waitForTimeout(600);
    const end = await page.evaluate(() => ({ log: document.querySelector('#setup-log').textContent, notes: window.__notes || [], toasts: [...document.querySelectorAll('.toast')].map((el) => el.textContent) }));
    check('la compilación va en segundo plano y se sigue su salida', began && /Compilando: lleva/.test(during) && built && end.log.includes('building antt') && end.log.includes('the last two builds match') && fs.existsSync(path.join(HOME, 'rattle-src/rattle/build/rattle')), `${during} | ${end.log.slice(-120)}`);
    check('al terminar avisa, también con una notificación del sistema', end.notes.length === 1 && /El compilador de Rattle está listo/.test(end.notes[0]) && end.toasts.some((t) => /está listo/.test(t)), JSON.stringify({ notes: end.notes, toasts: end.toasts }));
    await page.click('#setup-run-check');
    const verified = await waitStep(page, 'check', 'ok');
    const done = await page.evaluate(() => ({ log: document.querySelector('#setup-log').textContent, done: document.querySelector('.setup-done')?.textContent || '' }));
    check('la primera comprobación ejecuta el programa de ejemplo', verified && /\nhello\n/.test(done.log) && /Todo listo/.test(done.done), done.log.slice(-80));
    await page.keyboard.press('Escape');

    // 6b. Nuevo proyecto en una carpeta del disco que aún no es un módulo de Bazel
    await openFolder(page, HOME, 'proyectos');
    await page.click('#rail-explorer');
    await page.click('#btn-new-project');
    await page.waitForSelector('#project-rattle');
    const offered = await page.evaluate(() => ({ rattle: document.querySelector('#project-rattle').value, module: document.querySelector('#project-module').checked }));
    await page.fill('#project-name', 'calc');
    await page.click('#project-create');
    await page.waitForFunction(() => document.querySelector('.tab[aria-selected="true"]')?.textContent.startsWith('main.rt'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(900);
    const base = path.join(HOME, 'proyectos');
    const moduleText = fs.existsSync(`${base}/MODULE.bazel`) ? fs.readFileSync(`${base}/MODULE.bazel`, 'utf8') : '';
    check('propone crear el módulo, con la carpeta de Rattle que dejó el asistente', offered.module && offered.rattle === `${HOME}/rattle-src/rattle`, JSON.stringify(offered));
    check('crea el crate y el módulo en el disco', ['calc/BUILD.bazel', 'calc/src/main.rt', 'calc/specs/Lib.antt', 'calc/proofs/Lib.antt', '.gitignore'].every((file) => fs.existsSync(`${base}/${file}`))
      && moduleText.includes(`path = "${HOME}/rattle-src/rattle",`) && fs.readFileSync(`${base}/.bazelversion`, 'utf8') === '9.3.1\n' && fs.readFileSync(`${base}/calc/proofs/Lib.antt`, 'utf8').includes('Rattle.calc.crate.needs'), moduleText.slice(0, 160));
    await page.click('#rail-tools');
    await page.waitForTimeout(600);
    check('el crate nuevo se reconoce para compilar', /\/\/calc:calc/.test(await page.textContent('#view-tools')) && /rattle_binary/.test(await page.textContent('#view-tools')));
  } catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${S}/shot-abort-a.png` }); }
  desk.killAll();
  await ctx.close();
}

// 6c. Un error de compilación, explicado
{
  const WS = freshCopy('workflow/ws', path.join(FIXTURES, 'ws'));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  await routeCdn(page);
  await page.addInitScript(makeInit(HOME));
  const desk = await attach(page, { binDir: path.join(FIXTURES, 'fakebin') });
  try {
    await page.goto('http://127.0.0.1:4179/', { waitUntil: 'load' });
    await page.waitForSelector('.view-line', { timeout: 20000 });
    await page.waitForTimeout(900);
    await openFolder(page, S, 'ws');
    await page.click('.tree .row.dir[data-path="demo"]');
    await page.waitForTimeout(300);
    await page.click('.tree .row.dir[data-path="demo/src"]');
    await page.waitForTimeout(300);
    await page.click('.tree .row.file[data-path="demo/src/main.rt"]');
    await page.waitForTimeout(800);
    await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; editor.executeEdits('t', [{ range: new monaco.Range(8, 1, 8, 1), text: '    // LINEAR\n' }]); editor.focus(); });
    await page.keyboard.press('F5');
    await page.waitForSelector('.explain', { timeout: 15000 });
    const shown = await page.evaluate(() => ({ problems: [...document.querySelectorAll('.problem .pm')].map((el) => el.textContent), chip: document.querySelector('.why').textContent, text: document.querySelector('.explain').textContent, code: [...document.querySelectorAll('.explain code')].map((el) => el.textContent) }));
    check('el error de compilación sale con su explicación', shown.problems.length === 1 && shown.problems[0].startsWith("a value that can't be dropped is lost here") && shown.chip === 'Explicación' && shown.text.includes('Estos también son lineales') && shown.code.includes('Box<dyn S + Drop>') && shown.text.includes('the value is made at demo/src/main.rt:7:1') && shown.text.includes('De la tabla oficial de mensajes de Rattle'), JSON.stringify(shown).slice(0, 300));
    await page.screenshot({ path: `${S}/shot-explain.png` });
    await page.locator('.explain .btn', { hasText: 'Preguntar a Claude' }).click();
    await page.waitForSelector('#claude-answer pre', { timeout: 8000 });
    const asked = await page.evaluate(() => ({ prompt: window.__lastPrompt, tab: document.querySelector('#right-tabs [aria-selected="true"]').textContent }));
    check('«Preguntar a Claude» envía el error, sus notas y la fila de la tabla', asked.tab === 'Claude' && asked.prompt.includes("a value that can't be dropped is lost here") && asked.prompt.includes('the value is made at') && asked.prompt.includes('La tabla oficial de mensajes de Rattle dice') && asked.prompt.includes('Box<dyn S + Drop>'), asked.prompt.slice(-260));
    await page.locator('.explain .btn', { hasText: 'Ver la tabla' }).click();
    await page.waitForSelector('#messages-query');
    check('«Ver la tabla» abre la tabla entera', (await page.evaluate(() => document.querySelectorAll('.messages-list .explain-row').length)) === 36);
    await page.keyboard.press('Escape');

    // Un error que la tabla no recoge
    await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; const model = editor.getModel(); const line = model.getLinesContent().findIndex((l) => l.includes('LINEAR')) + 1; editor.executeEdits('t', [{ range: new monaco.Range(line, 1, line, model.getLineMaxColumn(line)), text: '    // FALLA' }]); editor.focus(); });
    await page.keyboard.press('F5');
    await page.waitForFunction(() => /needs a proof/.test(document.querySelector('#pane-problems').textContent), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
    const other = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.why')].map((el) => el.textContent), text: document.querySelector('.explain')?.textContent || '' }));
    check('lo que la tabla no recoge ofrece buscar o preguntar', same(other.chips, ['Ayuda', 'Ayuda']) && /no recoge este error/.test(other.text) && other.text.includes('Preguntar a Claude'), JSON.stringify(other).slice(0, 200));
  } catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${S}/shot-abort-b.png` }); }
  desk.killAll();
  await ctx.close();
}

await browser.close(); server.close();
finish(results, logs.filter((line) => !/Canceled/.test(line.split('\n')[0])));
