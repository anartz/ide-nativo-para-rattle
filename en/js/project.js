// "New project": creates a whole crate from a template that follows Rattle's official examples
// (rattle/tests/programs/separate/a for the contract and its proof, rattle/tests/outside for the Bazel module).
import { app, persist } from './app.js';
import { h, modal, toast } from './ui.js';
import { env, joinPath, linuxPath } from './desktop.js';

const NAME = /^[a-z][a-z0-9_]*$/;

const CONTRACT_FN = `/// The larger of two numbers. The contract says what it returns; its proof is in proofs/Lib.antt.
#[total]
pub fn max(x: u8, y: u8) -> u8
    ensures { result ≡ specs.larger x y }
{
    if x < y { y } else { x }
}
`;

const CONTRACT_MAIN = `
// \`println!\` writes to the output, so \`main\` cannot promise anything: the contract goes on what it calls.
#[unconfined]
#[partial]
fn main() {
    println!("{}", max(3, 7));
}
`;

const SPECS = `-- The definitions that contracts use. An AnTT file imports nothing by itself.
from Prim.Native.Nat use ℕ
from native.Bool use ltb
from std.Bool use cond

abbrev pub larger : ℕ → ℕ → ℕ
larger x y = cond (ltb x y) y x
`;

const proofs = (name) => `from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where

use Rattle.${name}.crate.needs as needs
from std.Logic use inl, inr

-- The default tactic tries every goal that you do not prove by hand.
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic

-- The proof of \`max\`: one case for each branch of the \`if\`.
pub max {𝓁} : needs.max-needs {𝓁}
max = record { returns = λ known. elim known.if-x-y.branch [ inl way ↦ grind_qf | inr way ↦ grind_qf ] }
`;

const RUST_NOTE = `// The Rust dialect asks for no contracts or proofs. Rattle proves that the code is safe,
// but it can still panic, run forever or give the wrong answer.
`;

/**
 * The files of a new crate: [{ path, text }], with paths relative to the workspace folder.
 *  kind: 'binary' | 'library'; proofs: with a contract and its proof, or the Rust dialect without proofs;
 *  inRattle: the crate goes inside Rattle's own repository; module: { rattlePath, bazelVersion } to create the module too.
 */
export function projectFiles({ name, kind = 'binary', proofs: withProofs = true, inRattle = false, module = null }) {
  const binary = kind === 'binary';
  const rule = binary ? 'rattle_binary' : 'rattle_library';
  const files = [];
  const add = (path, text) => files.push({ path: `${name}/${path}`, text });
  add('BUILD.bazel', `load("${inRattle ? '' : '@rattle'}//bazel:rules.bzl", "${rule}")

${rule}(
    name = "${name}",
    deps = ["${inRattle ? '' : '@rattle'}//library/std"],
)
`);
  const root = binary ? 'src/main.rt' : 'src/lib.rt';
  if (withProofs) {
    add(root, `#![targets("x86_64-linux")]\n\n${CONTRACT_FN}${binary ? CONTRACT_MAIN : ''}`);
    add('specs/Lib.antt', SPECS);
    add('proofs/Lib.antt', proofs(name));
  } else {
    add(root, `#![dialect(Rust)]\n\n${RUST_NOTE}\n${binary ? '' : 'pub '}fn larger(x: u8, y: u8) -> u8 {\n    if x < y { y } else { x }\n}\n${binary ? '\nfn main() {\n    println!("{}", larger(3, 7));\n}\n' : ''}`);
  }
  if (module) {
    files.push({ path: 'MODULE.bazel', text: `"""Bazel module of ${name}. It follows the official example rattle/tests/outside."""

bazel_dep(name = "rattle")
local_path_override(
    module_name = "rattle",
    path = ${JSON.stringify(module.rattlePath)},
)
` });
    files.push({ path: '.gitignore', text: '/bazel-*\n/MODULE.bazel.lock\n' });
    if (module.bazelVersion) files.push({ path: '.bazelversion', text: `${module.bazelVersion.trim()}\n` });
  }
  return files;
}

/** What sits at the root of the open folder: { hasModule, inRattle }. */
async function rootState(store) {
  for (const file of ['MODULE.bazel', 'WORKSPACE.bazel', 'WORKSPACE']) {
    if (!(await store.exists(file).catch(() => false))) continue;
    let text = '';
    try { text = await store.read(file); } catch { /* unreadable: taken as any other module */ }
    return { hasModule: true, inRattle: /module\(\s*name\s*=\s*"rattle"/.test(text) };
  }
  return { hasModule: false, inRattle: false };
}

async function create(store, files) {
  for (const file of files) {
    if (await store.exists(file.path).catch(() => false)) throw new Error(`${file.path} already exists`);
  }
  for (const file of files) {
    if (store.create) await store.create(file.path, file.text);
    else await store.write(file.path, file.text);
  }
}

function choice(id, label, entries, value) {
  const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label, id });
  for (const [key, text] of entries) {
    const button = h('button', { type: 'button', role: 'radio', 'aria-selected': String(key === value), 'aria-checked': String(key === value), dataset: { value: key }, text });
    button.addEventListener('click', () => {
      for (const other of group.children) { other.setAttribute('aria-selected', String(other === button)); other.setAttribute('aria-checked', String(other === button)); }
      group.dispatchEvent(new Event('change'));
    });
    group.append(button);
  }
  return group;
}
const chosen = (group) => [...group.children].find((b) => b.getAttribute('aria-selected') === 'true')?.dataset.value;

export async function newProject() {
  const store = app.store;
  if (!store) return;
  const disk = store.kind === 'disk';
  if (disk && !(await app.ensureAccess())) return;
  const state = disk ? await rootState(store) : { hasModule: true, inRattle: false };
  const savedRattle = app.settings.rattleRepo ? `${linuxPath(app.settings.rattleRepo).replace(/\/+$/, '')}/rattle` : '';

  let nameInput, kindGroup, proofGroup, moduleCheck, rattleInput, preview, problemEl;
  const read = () => {
    const withModule = !!moduleCheck?.checked;
    return {
      name: nameInput.value.trim(), kind: chosen(kindGroup), proofs: chosen(proofGroup) === 'proofs', inRattle: state.inRattle,
      module: withModule ? { rattlePath: rattleInput.value.trim() } : null,
    };
  };
  const problemOf = (spec) => {
    if (!spec.name) return 'Give the crate a name.';
    if (!NAME.test(spec.name)) return 'The name is lowercase, with no spaces: letters, digits and _, starting with a letter.';
    if (spec.module && !spec.module.rattlePath) return 'Say where the repository\'s rattle folder is, so that Bazel can find it.';
    return '';
  };
  const refresh = () => {
    const spec = read();
    const problem = problemOf(spec);
    problemEl.textContent = problem;
    if (rattleInput) rattleInput.closest('.field').hidden = !spec.module;
    preview.textContent = NAME.test(spec.name) ? projectFiles(spec).map((file) => file.path).join('\n') : '';
    return problem;
  };

  const spec = await modal({
    title: 'New project',
    className: 'project',
    build: (body) => {
      nameInput = h('input', { type: 'text', class: 'input', id: 'project-name', value: 'mi_crate', spellcheck: 'false', autocomplete: 'off' });
      kindGroup = choice('project-kind', 'What it is', [['binary', 'A program'], ['library', 'A library']], 'binary');
      proofGroup = choice('project-proofs', 'With or without proofs', [['proofs', 'With a contract and its proof'], ['rust', 'Without proofs (Rust dialect)']], 'proofs');
      preview = h('pre', { class: 'project-preview', id: 'project-preview' });
      problemEl = h('div', { class: 'project-problem', id: 'project-problem', role: 'alert' });
      body.append(
        h('p', { text: disk ? `A folder with the crate is created inside ${store.label}.` : 'It is created next to the examples, in this browser. To build it, install the app and create the project in a folder on your disk.' }),
        h('div', { class: 'field' }, h('label', { for: 'project-name', text: 'Crate name' }), nameInput,
          h('small', { text: 'It is the name of the folder, of the Bazel rule, and the one the proofs use: Rattle.NAME.crate.needs.' })),
        h('div', { class: 'field' }, h('label', { text: 'What it is' }), kindGroup),
        h('div', { class: 'field' }, h('label', { text: 'With or without proofs' }), proofGroup,
          h('small', { text: 'With a contract: a function with its ensures, its definition in specs/ and its proof in proofs/, with the default tactic already in place. Without proofs: Rattle only proves that the code is safe.' })));
      if (disk && !state.hasModule) {
        moduleCheck = h('input', { type: 'checkbox', id: 'project-module', checked: true });
        rattleInput = h('input', { type: 'text', class: 'input', id: 'project-rattle', value: savedRattle, placeholder: '/home/you/rattle/rattle', spellcheck: 'false', autocomplete: 'off' });
        body.append(
          h('label', { class: 'check', for: 'project-module' }, moduleCheck, h('span', { text: 'This folder is not a Bazel module: also create MODULE.bazel' })),
          h('div', { class: 'field' }, h('label', { for: 'project-rattle', text: 'The rattle folder of Rattle\'s repository' }), rattleInput,
            h('small', { text: 'Full path in Linux. Bazel looks there for the rules and the standard library.' })));
        moduleCheck.addEventListener('change', refresh);
        rattleInput.addEventListener('input', refresh);
      }
      body.append(h('div', { class: 'field' }, h('label', { text: 'Will be created' }), preview), problemEl);
      nameInput.addEventListener('input', refresh);
      kindGroup.addEventListener('change', refresh);
      proofGroup.addEventListener('change', refresh);
      refresh();
      problemEl.textContent = '';
      nameInput.select();
    },
    actions: [
      { label: 'Cancel', value: undefined },
      { label: 'Create project', kind: 'green', id: 'project-create', run: (close) => { if (!refresh()) close(read()); } },
    ],
  });
  if (!spec) return;

  if (spec.module) {
    // The version of Bazel that Rattle asks for, so that Bazelisk uses the same one.
    let bazelVersion = '';
    try { bazelVersion = await env.desktop.fs.readFile(joinPath(spec.module.rattlePath, '.bazelversion'), 'utf8'); } catch { /* missing, or not a path of this system: left unpinned */ }
    spec.module.bazelVersion = bazelVersion;
    app.settings.rattleRepo = spec.module.rattlePath.replace(/\/+$/, '').replace(/\/rattle$/, '');
    persist();
  }
  const files = projectFiles(spec);
  try { await create(store, files); } catch (error) { toast(`The project could not be created: ${error.message || error}`, 'bad', 6000); return; }
  app.fileIndex = [...new Set([...app.fileIndex, ...files.map((file) => file.path)])];
  app.emit('index');
  for (const folder of [spec.name, `${spec.name}/src`]) app.expanded.add(folder);
  await app.refreshTree?.();
  const main = files.find((file) => /\/src\/(main|lib)\.rt$/.test(file.path));
  await app.openPath(main.path);
  toast(spec.proofs ? `Project ${spec.name} created. The contract is in ${main.path.split('/').slice(1).join('/')}, and its proof in proofs/Lib.antt.` : `Project ${spec.name} created.`, 'good', 5200);
}

export function initProject() {
  app.newProject = newProject;
}
