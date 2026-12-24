// The usability aids: find and replace in files, "New project", explained errors and the setup wizard.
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

// 1. Search: the text
const sample = 'fn max(x: u8) {\n    Max::max(x)\n}\nlet maximum = max;\n';
const plain = findInText(sample, buildMatcher({ query: 'max' }));
check('searches ignoring case', plain.length === 5 && same([plain[0].line, plain[0].col, plain[1].line, plain[1].col], [1, 4, 2, 5]) && plain[1].text === 'Max::max(x)' && plain[1].at === 0, JSON.stringify(plain.map((hit) => [hit.line, hit.col])));
check('matches case and whole words', findInText(sample, buildMatcher({ query: 'max', caseSensitive: true })).length === 4 && findInText(sample, buildMatcher({ query: 'max', caseSensitive: true, wholeWord: true })).length === 3);
check('symbols are searched literally', findInText('a.b a+b a.b', buildMatcher({ query: 'a.b' })).length === 2 && findInText('f(x) ≡ y', buildMatcher({ query: '≡' }))[0].col === 6);
check('regular expression, valid or not', findInText(sample, buildMatcher({ query: 'm[a-z]+m', regex: true })).length === 1 && buildMatcher({ query: '(', regex: true }) instanceof Error && buildMatcher({ query: '' }) === null);
check('literal replacement and with groups', same(replaceInText('a.b a+b', buildMatcher({ query: 'a.b' }), '$1'), { text: '$1 a+b', count: 1 }) && same(replaceInText('fn one() fn two()', buildMatcher({ query: 'fn (\\w+)', regex: true }), 'pub fn $1_v2', true), { text: 'pub fn one_v2() pub fn two_v2()', count: 2 }));

// 2. New project: the template's files
const full = projectFiles({ name: 'calc', kind: 'binary', proofs: true });
const text = (files, path) => files.find((file) => file.path === path)?.text || '';
check('template with a contract: the whole crate', same(full.map((file) => file.path), ['calc/BUILD.bazel', 'calc/src/main.rt', 'calc/specs/Lib.antt', 'calc/proofs/Lib.antt'])
  && text(full, 'calc/BUILD.bazel').includes('load("@rattle//bazel:rules.bzl", "rattle_binary")') && text(full, 'calc/BUILD.bazel').includes('name = "calc"')
  && text(full, 'calc/proofs/Lib.antt').includes('use Rattle.calc.crate.needs as needs') && text(full, 'calc/proofs/Lib.antt').includes('use auto as default_tactic')
  && text(full, 'calc/specs/Lib.antt').includes('abbrev pub larger : ℕ → ℕ → ℕ'), JSON.stringify(full.map((file) => file.path)));
const read = analyze(text(full, 'calc/src/main.rt'));
check('the template\'s code reads without slips', read.problems.length === 0 && same(read.functions.map((f) => [f.name, f.status]), [['max', 'total'], ['main', 'bare']]) && read.functions[0].clauses[0].text === 'result ≡ specs.larger x y', JSON.stringify(read.functions.map((f) => [f.name, f.status])));
const rust = projectFiles({ name: 'util', kind: 'library', proofs: false, inRattle: true });
check('template without proofs, inside Rattle\'s repository', same(rust.map((file) => file.path), ['util/BUILD.bazel', 'util/src/lib.rt']) && text(rust, 'util/BUILD.bazel').includes('load("//bazel:rules.bzl", "rattle_library")') && text(rust, 'util/BUILD.bazel').includes('deps = ["//library/std"]')
  && text(rust, 'util/src/lib.rt').startsWith('#![dialect(Rust)]') && text(rust, 'util/src/lib.rt').includes('pub fn larger') && analyze(text(rust, 'util/src/lib.rt')).problems.length === 0);
const withModule = projectFiles({ name: 'calc', module: { rattlePath: '/home/ana/rattle/rattle', bazelVersion: '9.3.1\n' } });
check('template with a Bazel module', same(withModule.map((file) => file.path).slice(-3), ['MODULE.bazel', '.gitignore', '.bazelversion']) && text(withModule, 'MODULE.bazel').includes('path = "/home/ana/rattle/rattle",') && text(withModule, 'MODULE.bazel').includes('bazel_dep(name = "rattle")') && text(withModule, '.bazelversion') === '9.3.1\n');

// 3. Explained errors: the official table of messages
const rowOf = (text) => { const found = explain(text); return found.length ? found[0].index + 1 : 0; };
check('the table has its 36 rows, with cause and what to write', MESSAGES.length === 36 && MESSAGES.every((row) => row.seen && row.cause && row.write && Array.isArray(row.match)));
check('recognizes real compiler messages', rowOf("a value that can't be dropped is lost here; pass it on, or give its type `Drop` by a derive or a bound") === 29
  && rowOf('`loop-i` is not a field of record `count-given`') === 5 && rowOf('mark the function `#[unconfined]`') === 15
  && rowOf('expected type ℕ, but this has type ℤ') === 28 && rowOf('list a lemma about the terms that it did not look into — grind found no proof') === 21
  && rowOf('module Rattle.app.specs has no Sizes that can be named from here') === 27 && rowOf('module Rattle.app.types has no E that can be named from here') === 26,
  [29, 5, 15, 28, 21, 27, 26].join());
check('what the table does not cover gets no explanation', rowOf("comparisons can't be chained") === 0 && rowOf('') === 0 && rowOf('expected `u8`, found `bool`') === 0);
check('the table is searched by words', searchMessages('grind zzz').length === 0 && searchMessages('grind induction')[0].index === 20 && searchMessages('not a field')[0].index === 4 && searchMessages('').length === 36, JSON.stringify(searchMessages('grind induction').map((item) => item.index)));
const diagnostics = parseDiagnostics("error: a borrowed value doesn't live long enough\n  --> bodies.rt:23:1\n   |\n23 | }\n   | ^\nnote: the borrow is at bodies.rt:22:5\n   |\n22 |     &local\n\nerror: expected `u8`, found `bool`\n  --> bodies.rt:11:5\n");
check('the compiler\'s notes go with their error', diagnostics.length === 2 && same(diagnostics[0].notes, ['the borrow is at bodies.rt:22:5']) && diagnostics[0].line === 23 && same(diagnostics[1].notes, []), JSON.stringify(diagnostics));

// 4. Setup wizard: what is checked and which steps come out
check('the folder is written correctly for the shell', shellDir('~/rattle') === `"$HOME"/'rattle'` && shellDir('/opt/my rattle/') === `'/opt/my rattle'` && shellDir('') === `"$HOME"/'rattle'` && probeScript('~/x').includes(`repo="$HOME"/'x'`));
const fresh = parseProbe('system=Linux x86_64\navx2=yes\nmemory=33554432\ndisk=209715200\nhome=/home/ana\ngcc=/usr/bin/gcc\ngit=/usr/bin/git\ncurl=\nbazel=\nrustup=\nrepo=/home/ana/rattle\n');
const states = (steps) => Object.fromEntries(steps.map((step) => [step.id, step.state]));
const first = stepsFor(fresh, { dir: '~/rattle' });
check('on a new machine: curl is missing, and the rest waits', fresh.linux && fresh.memory === 32 && fresh.disk === 200 && same(states(first), { linux: 'ok', machine: 'ok', basics: 'todo', bazel: 'wait', rustup: 'wait', repo: 'wait', compiler: 'wait', check: 'wait' })
  && first[2].action.mode === 'terminal' && first[2].action.command === 'sudo apt-get update && sudo apt-get install -y curl', JSON.stringify(states(first)));
const ready = parseProbe('system=Linux x86_64\navx2=yes\nmemory=33554432\ndisk=209715200\ngcc=/usr/bin/gcc\ngit=/usr/bin/git\ncurl=/usr/bin/curl\nbazel=/home/ana/.local/bin/bazel\nrustup=/home/ana/.cargo/bin/rustup\nrepo=/home/ana/rattle\ncloned=yes\n');
const second = stepsFor(ready, { dir: '~/rattle' });
check('with everything installed: time to build, in the background', same(states(second), { linux: 'ok', machine: 'ok', basics: 'ok', bazel: 'ok', rustup: 'ok', repo: 'ok', compiler: 'todo', check: 'wait' }) && second[6].action.mode === 'background'
  && second[6].action.command.includes('rustup target add x86_64-unknown-linux-musl') && second[6].action.command.includes('nohup setsid ./bootstrap.sh > bootstrap.log'), JSON.stringify(states(second)));
const going = stepsFor(parseProbe('system=Linux x86_64\navx2=yes\nmemory=33554432\ndisk=209715200\ngcc=a\ngit=a\ncurl=a\nbazel=a\nrustup=a\nrepo=/r\ncloned=yes\nrunning=4242\nstarted=1000\nnow=4900\n'), {});
check('a build in progress says how long it has been', states(going).compiler === 'running' && going[6].detail.includes('1 h 5 min') && !going[6].action && duration(30) === 'less than a minute' && duration(600) === '10 min');
check('on a Mac, or on Windows without WSL, it says so', stepsFor(null, { platform: 'darwin' })[0].state === 'bad' && stepsFor(null, { platform: 'win32', distros: [] })[0].manual === 'wsl --install -d Ubuntu' && stepsFor(null, { platform: 'win32', distros: [] }).slice(1).every((step) => step.state === 'wait'));
const small = stepsFor(parseProbe('system=Linux x86_64\nmemory=8388608\ndisk=209715200\ngcc=a\ngit=a\ncurl=a\nbazel=a\nrustup=a\nrepo=/r\ncloned=yes\n'), {});
check('a small machine is flagged, but does not block going on', states(small).machine === 'bad' && /AVX2/.test(small[1].detail) && states(small).compiler === 'todo');

const { chromium } = playwright();
const server = await serve(ROOT, 4179);
const browser = await chromium.launch();
const logs = [];
const watch = (page) => {
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack?.split('\n').slice(0, 4).join('\n')}`));
};

// 5. In the browser, over the examples
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(page);
  await routeCdn(page);
  try {
    await page.goto('http://127.0.0.1:4179/', { waitUntil: 'load' });
    await page.waitForSelector('.view-line', { timeout: 20000 });
    await page.waitForTimeout(900);

    // 5a. Ctrl+Shift+F searches every file
    await page.keyboard.press('Control+Shift+F');
    await page.waitForSelector('#search-query:focus');
    await page.keyboard.type('specs.larger');
    await page.waitForFunction(() => /result/.test(document.querySelector('#search-status').textContent), null, { timeout: 8000 }).catch(() => {});
    const first = await page.evaluate(() => ({ status: document.querySelector('#search-status').textContent, files: [...document.querySelectorAll('.search-file-name')].map((el) => el.textContent), hits: document.querySelectorAll('.search-hit').length, marks: [...document.querySelectorAll('.search-hit mark')].map((el) => el.textContent) }));
    check('Ctrl+Shift+F searches the whole folder', /^\d+ results in \d+ files$/.test(first.status) && first.files.some((f) => f.startsWith('lib.rt')) && first.files.length >= 2 && first.hits >= 3 && first.marks.every((m) => m === 'specs.larger'), JSON.stringify(first).slice(0, 260));
    await page.locator('.search-hit', { hasText: 'result ≡' }).first().click();
    await page.waitForTimeout(600);
    const jumped = await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; return { tab: document.querySelector('.tab[aria-selected="true"]').textContent, selected: editor.getModel().getValueInRange(editor.getSelection()) }; });
    check('a result opens the file and selects the match', jumped.tab.startsWith('lib.rt') && jumped.selected === 'specs.larger', JSON.stringify(jumped));
    await page.screenshot({ path: `${OUT}/shot-search.png` });

    // 5b. Options and regular expression
    await page.fill('#search-query', 'Tally');
    await page.click('#search-case');
    await page.click('#search-word');
    await page.waitForTimeout(900);
    const exact = await page.evaluate(() => [...document.querySelectorAll('.search-hit mark')].map((el) => el.textContent));
    check('match case and whole word', exact.length >= 3 && exact.every((m) => m === 'Tally'), JSON.stringify(exact));
    await page.click('#search-regex');
    await page.fill('#search-query', 'fn (max|best');
    await page.waitForTimeout(900);
    const broken = await page.textContent('#search-status');
    await page.fill('#search-query', 'fn (max|best)\\b');
    await page.waitForTimeout(900);
    const regex = await page.evaluate(() => [...document.querySelectorAll('.search-hit mark')].map((el) => el.textContent));
    check('regular expression, and a notice when it is malformed', /is not valid/.test(broken) && regex.includes('fn max') && regex.includes('fn best'), `${broken} ${JSON.stringify(regex)}`);

    // 5c. Replace in an open file and in a closed one
    await page.click('#search-regex');
    await page.fill('#search-query', 'larger');
    await page.fill('#search-replace', 'bigger');
    await page.waitForTimeout(900);
    const before = await page.evaluate(() => ({ count: document.querySelectorAll('.search-hit').length, files: document.querySelectorAll('.search-file').length }));
    await page.click('#btn-replace-all');
    await page.waitForSelector('.modal');
    const question = await page.textContent('.modal');
    await page.click('.modal .btn.green');
    await page.waitForTimeout(1200);
    await page.fill('#search-query', 'bigger');
    await page.waitForTimeout(900);
    const after = await page.evaluate(() => ({ count: document.querySelectorAll('.search-hit').length, open: monaco.editor.getEditors()[0].getModel().getValue().includes('specs.bigger x y'), none: null }));
    await page.fill('#search-query', 'larger');
    await page.waitForTimeout(900);
    after.none = await page.textContent('#search-status');
    check('replace all, with confirmation', before.count >= 4 && before.files >= 2 && question.includes(`${before.count} occurrences`) && after.count === before.count && after.open && /Nothing matches/.test(after.none), JSON.stringify({ before, after, question: question.slice(0, 120) }));

    // 5d. New project from the explorer
    await page.click('#rail-explorer');
    await page.click('#btn-new-project');
    await page.waitForSelector('#project-name');
    await page.fill('#project-name', 'My Crate');
    await page.click('#project-create');
    const refused = await page.textContent('#project-problem');
    await page.fill('#project-name', 'calc');
    const preview = await page.textContent('#project-preview');
    await page.screenshot({ path: `${OUT}/shot-project.png` });
    await page.click('#project-create');
    await page.waitForFunction(() => document.querySelector('.tab[aria-selected="true"]')?.textContent.startsWith('main.rt'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(900);
    const made = await page.evaluate(() => ({ tree: [...document.querySelectorAll('.tree .row')].map((el) => el.dataset.path), tab: document.querySelector('.tab[aria-selected="true"]').textContent, tiles: [...document.querySelectorAll('.tile')].map((el) => el.className), first: monaco.editor.getEditors()[0].getModel().getLineContent(1), modal: !!document.querySelector('.modal') }));
    check('a name that will not do is explained', /lowercase/.test(refused), refused);
    check('New project creates the crate and opens its code', preview.split('\n').length === 4 && made.tree.includes('calc/src/main.rt') && made.tree.includes('calc/BUILD.bazel') && made.tab.startsWith('main.rt') && made.first === '#![targets("x86_64-linux")]' && made.tiles.length === 2 && made.tiles[0].includes('total') && !made.modal, JSON.stringify(made).slice(0, 300));
    await page.keyboard.press('Control+Shift+F');
    await page.fill('#search-query', 'Rattle.calc.crate.needs');
    await page.waitForTimeout(900);
    check('what was created shows up in search', (await page.evaluate(() => [...document.querySelectorAll('.search-file-name')].map((el) => el.textContent))).some((f) => f.startsWith('Lib.antt') && f.includes('calc/proofs')));

    // 5e. The table of messages, with its search box
    await page.click('#bottom-tab-problems');
    await page.click('#btn-messages');
    await page.waitForSelector('#messages-query');
    const whole = await page.evaluate(() => ({ rows: document.querySelectorAll('.messages-list .explain-row').length, count: document.querySelector('#messages-count').textContent }));
    await page.fill('#messages-query', 'not a field');
    await page.waitForTimeout(300);
    const narrowed = await page.evaluate(() => ({ rows: document.querySelectorAll('.messages-list .explain-row').length, count: document.querySelector('#messages-count').textContent, text: document.querySelector('.messages-list .explain-row').textContent, code: document.querySelectorAll('.messages-list .explain-row code').length }));
    check('the table of messages opens and filters', whole.rows === 36 && /^36 rows/.test(whole.count) && narrowed.rows >= 1 && narrowed.rows < 12 && /of 36 rows/.test(narrowed.count) && narrowed.text.includes('Label loops') && narrowed.code > 3, JSON.stringify({ whole, narrowed: { ...narrowed, text: narrowed.text.slice(0, 80) } }));
    await page.keyboard.press('Escape');

    // 5f. The wizard in the browser: the steps and their commands, running nothing
    await page.click('#rail-tools');
    await page.click('#btn-setup');
    await page.waitForSelector('#setup-steps');
    const browserSteps = await page.evaluate(() => ({ steps: document.querySelectorAll('#setup-steps .step').length, buttons: document.querySelectorAll('#setup-steps .btn.green').length, text: document.querySelector('.modal').textContent, log: !!document.querySelector('#setup-log') }));
    check('the wizard in the browser shows the steps without running them', browserSteps.steps === 8 && browserSteps.buttons === 0 && !browserSteps.log && /Installed as an app/.test(browserSteps.text), JSON.stringify({ ...browserSteps, text: browserSteps.text.slice(0, 90) }));
    await page.keyboard.press('Escape');
  } catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${OUT}/shot-workflow-abort.png` }); }
  await page.close();
}

// 6. In the simulated desktop app
const S = path.join(OUT, 'workflow');
fs.rmSync(S, { recursive: true, force: true });
const HOME = path.join(S, 'home');
fs.mkdirSync(path.join(HOME, 'projects'), { recursive: true });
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

// 6a. The wizard installs each piece: here with a fake curl and a fake git, and in a throwaway home folder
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
    check('the wizard checks the machine when it opens', start.linux === 'ok' && start.basics === 'ok' && start.bazel === 'todo' && start.rustup === 'todo' && start.repo === 'todo' && start.compiler === 'wait' && start.check === 'wait', JSON.stringify(start));
    await page.fill('#setup-dir', '~/rattle-src');
    await page.press('#setup-dir', 'Enter');
    await page.waitForTimeout(1200);
    await page.click('#setup-run-bazel');
    const bazelOk = await waitStep(page, 'bazel', 'ok');
    await page.click('#setup-run-rustup');
    const rustupOk = await waitStep(page, 'rustup', 'ok');
    check('Bazelisk and rustup are installed with a button', bazelOk && rustupOk && fs.existsSync(path.join(HOME, '.local/bin/bazel')) && fs.existsSync(path.join(HOME, '.cargo/bin/rustup')) && /rustup is installed now/.test(await page.textContent('#setup-log')), JSON.stringify(await stepStates(page)));
    await page.click('#setup-run-repo');
    const cloned = await waitStep(page, 'repo', 'ok');
    check('clones Rattle into the chosen folder', cloned && fs.existsSync(path.join(HOME, 'rattle-src/rattle/bootstrap.sh')) && (await stepStates(page)).compiler === 'todo', JSON.stringify(await stepStates(page)));
    await page.click('#setup-run-compiler');
    const began = await page.waitForFunction(() => document.querySelector('#setup-steps .step[data-step="compiler"]')?.dataset.state === 'running', null, { timeout: 15000 }).then(() => true, () => false);
    const during = began ? await page.evaluate(() => document.querySelector('#setup-steps .step[data-step="compiler"] .sd').textContent) : '';
    await page.screenshot({ path: `${S}/shot-setup.png` });
    const built = await waitStep(page, 'compiler', 'ok', 30000);
    await page.waitForTimeout(600);
    const end = await page.evaluate(() => ({ log: document.querySelector('#setup-log').textContent, notes: window.__notes || [], toasts: [...document.querySelectorAll('.toast')].map((el) => el.textContent) }));
    check('the build runs in the background and its output is followed', began && /Building: /.test(during) && built && end.log.includes('building antt') && end.log.includes('the last two builds match') && fs.existsSync(path.join(HOME, 'rattle-src/rattle/build/rattle')), `${during} | ${end.log.slice(-120)}`);
    check('when it finishes it tells you, also with a system notification', end.notes.length === 1 && /Rattle's compiler is ready/.test(end.notes[0]) && end.toasts.some((t) => /is ready/.test(t)), JSON.stringify({ notes: end.notes, toasts: end.toasts }));
    await page.click('#setup-run-check');
    const verified = await waitStep(page, 'check', 'ok');
    const done = await page.evaluate(() => ({ log: document.querySelector('#setup-log').textContent, done: document.querySelector('.setup-done')?.textContent || '' }));
    check('the first check runs the example program', verified && /\nhello\n/.test(done.log) && /All set/.test(done.done), done.log.slice(-80));
    await page.keyboard.press('Escape');

    // 6b. New project in a folder on disk that is not a Bazel module yet
    await openFolder(page, HOME, 'projects');
    await page.click('#rail-explorer');
    await page.click('#btn-new-project');
    await page.waitForSelector('#project-rattle');
    const offered = await page.evaluate(() => ({ rattle: document.querySelector('#project-rattle').value, module: document.querySelector('#project-module').checked }));
    await page.fill('#project-name', 'calc');
    await page.click('#project-create');
    await page.waitForFunction(() => document.querySelector('.tab[aria-selected="true"]')?.textContent.startsWith('main.rt'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(900);
    const base = path.join(HOME, 'projects');
    const moduleText = fs.existsSync(`${base}/MODULE.bazel`) ? fs.readFileSync(`${base}/MODULE.bazel`, 'utf8') : '';
    check('offers to create the module, with Rattle\'s folder left by the wizard', offered.module && offered.rattle === `${HOME}/rattle-src/rattle`, JSON.stringify(offered));
    check('creates the crate and the module on disk', ['calc/BUILD.bazel', 'calc/src/main.rt', 'calc/specs/Lib.antt', 'calc/proofs/Lib.antt', '.gitignore'].every((file) => fs.existsSync(`${base}/${file}`))
      && moduleText.includes(`path = "${HOME}/rattle-src/rattle",`) && fs.readFileSync(`${base}/.bazelversion`, 'utf8') === '9.3.1\n' && fs.readFileSync(`${base}/calc/proofs/Lib.antt`, 'utf8').includes('Rattle.calc.crate.needs'), moduleText.slice(0, 160));
    await page.click('#rail-tools');
    await page.waitForTimeout(600);
    check('the new crate is recognized for building', /\/\/calc:calc/.test(await page.textContent('#view-tools')) && /rattle_binary/.test(await page.textContent('#view-tools')));
  } catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${S}/shot-abort-a.png` }); }
  desk.killAll();
  await ctx.close();
}

// 6c. A build error, explained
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
    check('the build error comes with its explanation', shown.problems.length === 1 && shown.problems[0].startsWith("a value that can't be dropped is lost here") && shown.chip === 'Explanation' && shown.text.includes('These are linear too') && shown.code.includes('Box<dyn S + Drop>') && shown.text.includes('the value is made at demo/src/main.rt:7:1') && shown.text.includes('From Rattle\'s official table of messages'), JSON.stringify(shown).slice(0, 300));
    await page.screenshot({ path: `${S}/shot-explain.png` });
    await page.locator('.explain .btn', { hasText: 'Ask Claude' }).click();
    await page.waitForSelector('#claude-answer pre', { timeout: 8000 });
    const asked = await page.evaluate(() => ({ prompt: window.__lastPrompt, tab: document.querySelector('#right-tabs [aria-selected="true"]').textContent }));
    check('"Ask Claude" sends the error, its notes and the row of the table', asked.tab === 'Claude' && asked.prompt.includes("a value that can't be dropped is lost here") && asked.prompt.includes('the value is made at') && asked.prompt.includes('Rattle\'s official table of messages says') && asked.prompt.includes('Box<dyn S + Drop>'), asked.prompt.slice(-260));
    await page.locator('.explain .btn', { hasText: 'See the table' }).click();
    await page.waitForSelector('#messages-query');
    check('"See the table" opens the whole table', (await page.evaluate(() => document.querySelectorAll('.messages-list .explain-row').length)) === 36);
    await page.keyboard.press('Escape');

    // An error the table does not cover
    await page.evaluate(() => { const editor = monaco.editor.getEditors()[0]; const model = editor.getModel(); const line = model.getLinesContent().findIndex((l) => l.includes('LINEAR')) + 1; editor.executeEdits('t', [{ range: new monaco.Range(line, 1, line, model.getLineMaxColumn(line)), text: '    // FAILS' }]); editor.focus(); });
    await page.keyboard.press('F5');
    await page.waitForFunction(() => /needs a proof/.test(document.querySelector('#pane-problems').textContent), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
    const other = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.why')].map((el) => el.textContent), text: document.querySelector('.explain')?.textContent || '' }));
    check('what the table does not cover offers to search or ask', same(other.chips, ['Help', 'Help']) && /does not cover this error/.test(other.text) && other.text.includes('Ask Claude'), JSON.stringify(other).slice(0, 200));
  } catch (error) { results.push('ABORT ' + error.message.split('\n')[0]); await page.screenshot({ path: `${S}/shot-abort-b.png` }); }
  desk.killAll();
  await ctx.close();
}

await browser.close(); server.close();
finish(results, logs.filter((line) => !/Canceled/.test(line.split('\n')[0])));
