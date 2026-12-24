// «Nuevo proyecto»: crea un crate entero a partir de una plantilla que sigue los ejemplos oficiales de Rattle
// (rattle/tests/programs/separate/a para el contrato y su prueba, rattle/tests/outside para el módulo de Bazel).
import { app, persist } from './app.js';
import { h, modal, toast } from './ui.js';
import { env, joinPath, linuxPath } from './desktop.js';

const NAME = /^[a-z][a-z0-9_]*$/;

const CONTRACT_FN = `/// El mayor de dos números. El contrato dice qué devuelve; su prueba está en proofs/Lib.antt.
#[total]
pub fn max(x: u8, y: u8) -> u8
    ensures { result ≡ specs.larger x y }
{
    if x < y { y } else { x }
}
`;

const CONTRACT_MAIN = `
// \`println!\` escribe en la salida, así que \`main\` no puede prometer nada: el contrato va en lo que llama.
#[unconfined]
#[partial]
fn main() {
    println!("{}", max(3, 7));
}
`;

const SPECS = `-- Las definiciones que usan los contratos. Un archivo AnTT no importa nada por sí solo.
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

-- La táctica por defecto intenta cada objetivo que no demuestres a mano.
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic

-- La prueba de \`max\`: un caso por cada rama del \`if\`.
pub max {𝓁} : needs.max-needs {𝓁}
max = record { returns = λ known. elim known.if-x-y.branch [ inl way ↦ grind_qf | inr way ↦ grind_qf ] }
`;

const RUST_NOTE = `// El dialecto Rust no pide contratos ni pruebas. Rattle demuestra que el código es seguro,
// pero aún puede entrar en pánico, no terminar o dar un resultado equivocado.
`;

/**
 * Los archivos de un crate nuevo: [{ path, text }], con rutas relativas a la carpeta de trabajo.
 *  kind: 'binary' | 'library'; proofs: con contrato y prueba, o dialecto Rust sin pruebas;
 *  inRattle: el crate va dentro del propio repositorio de Rattle; module: { rattlePath, bazelVersion } para crear también el módulo.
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
    files.push({ path: 'MODULE.bazel', text: `"""Módulo de Bazel de ${name}. Sigue el ejemplo oficial rattle/tests/outside."""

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

/** Qué hay en la raíz de la carpeta abierta: { hasModule, inRattle }. */
async function rootState(store) {
  for (const file of ['MODULE.bazel', 'WORKSPACE.bazel', 'WORKSPACE']) {
    if (!(await store.exists(file).catch(() => false))) continue;
    let text = '';
    try { text = await store.read(file); } catch { /* ilegible: se toma como un módulo cualquiera */ }
    return { hasModule: true, inRattle: /module\(\s*name\s*=\s*"rattle"/.test(text) };
  }
  return { hasModule: false, inRattle: false };
}

async function create(store, files) {
  for (const file of files) {
    if (await store.exists(file.path).catch(() => false)) throw new Error(`ya existe ${file.path}`);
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
    if (!spec.name) return 'Ponle un nombre al crate.';
    if (!NAME.test(spec.name)) return 'El nombre va en minúsculas, sin espacios: letras, cifras y _, empezando por letra.';
    if (spec.module && !spec.module.rattlePath) return 'Indica dónde está la carpeta rattle del repositorio, para que Bazel la encuentre.';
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
    title: 'Nuevo proyecto',
    className: 'project',
    build: (body) => {
      nameInput = h('input', { type: 'text', class: 'input', id: 'project-name', value: 'mi_crate', spellcheck: 'false', autocomplete: 'off' });
      kindGroup = choice('project-kind', 'Qué es', [['binary', 'Un programa'], ['library', 'Una biblioteca']], 'binary');
      proofGroup = choice('project-proofs', 'Con pruebas o sin ellas', [['proofs', 'Con contrato y prueba'], ['rust', 'Sin pruebas (dialecto Rust)']], 'proofs');
      preview = h('pre', { class: 'project-preview', id: 'project-preview' });
      problemEl = h('div', { class: 'project-problem', id: 'project-problem', role: 'alert' });
      body.append(
        h('p', { text: disk ? `Se crea una carpeta con el crate dentro de ${store.label}.` : 'Se crea junto a los ejemplos, en este navegador. Para compilarlo, instala la app y crea el proyecto en una carpeta de tu disco.' }),
        h('div', { class: 'field' }, h('label', { for: 'project-name', text: 'Nombre del crate' }), nameInput,
          h('small', { text: 'Es el nombre de la carpeta, el de la regla de Bazel y el que usan las pruebas: Rattle.NOMBRE.crate.needs.' })),
        h('div', { class: 'field' }, h('label', { text: 'Qué es' }), kindGroup),
        h('div', { class: 'field' }, h('label', { text: 'Con pruebas o sin ellas' }), proofGroup,
          h('small', { text: 'Con contrato: una función con su ensures, su definición en specs/ y su prueba en proofs/, con la táctica por defecto ya puesta. Sin pruebas: Rattle solo demuestra que el código es seguro.' })));
      if (disk && !state.hasModule) {
        moduleCheck = h('input', { type: 'checkbox', id: 'project-module', checked: true });
        rattleInput = h('input', { type: 'text', class: 'input', id: 'project-rattle', value: savedRattle, placeholder: '/home/tú/rattle/rattle', spellcheck: 'false', autocomplete: 'off' });
        body.append(
          h('label', { class: 'check', for: 'project-module' }, moduleCheck, h('span', { text: 'Esta carpeta no es un módulo de Bazel: crear también MODULE.bazel' })),
          h('div', { class: 'field' }, h('label', { for: 'project-rattle', text: 'Carpeta rattle del repositorio de Rattle' }), rattleInput,
            h('small', { text: 'Ruta completa en Linux. Bazel busca ahí las reglas y la biblioteca estándar.' })));
        moduleCheck.addEventListener('change', refresh);
        rattleInput.addEventListener('input', refresh);
      }
      body.append(h('div', { class: 'field' }, h('label', { text: 'Se crearán' }), preview), problemEl);
      nameInput.addEventListener('input', refresh);
      kindGroup.addEventListener('change', refresh);
      proofGroup.addEventListener('change', refresh);
      refresh();
      problemEl.textContent = '';
      nameInput.select();
    },
    actions: [
      { label: 'Cancelar', value: undefined },
      { label: 'Crear proyecto', kind: 'green', id: 'project-create', run: (close) => { if (!refresh()) close(read()); } },
    ],
  });
  if (!spec) return;

  if (spec.module) {
    // La versión de Bazel que pide Rattle, para que Bazelisk use la misma.
    let bazelVersion = '';
    try { bazelVersion = await env.desktop.fs.readFile(joinPath(spec.module.rattlePath, '.bazelversion'), 'utf8'); } catch { /* no está o no es una ruta de este sistema: se deja sin fijar */ }
    spec.module.bazelVersion = bazelVersion;
    app.settings.rattleRepo = spec.module.rattlePath.replace(/\/+$/, '').replace(/\/rattle$/, '');
    persist();
  }
  const files = projectFiles(spec);
  try { await create(store, files); } catch (error) { toast(`No se pudo crear el proyecto: ${error.message || error}`, 'bad', 6000); return; }
  app.fileIndex = [...new Set([...app.fileIndex, ...files.map((file) => file.path)])];
  app.emit('index');
  for (const folder of [spec.name, `${spec.name}/src`]) app.expanded.add(folder);
  await app.refreshTree?.();
  const main = files.find((file) => /\/src\/(main|lib)\.rt$/.test(file.path));
  await app.openPath(main.path);
  toast(spec.proofs ? `Proyecto ${spec.name} creado. El contrato está en ${main.path.split('/').slice(1).join('/')}, y su prueba en proofs/Lib.antt.` : `Proyecto ${spec.name} creado.`, 'good', 5200);
}

export function initProject() {
  app.newProject = newProject;
}
