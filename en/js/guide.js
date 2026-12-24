// Quick guide to Rattle, in Spanish, condensed from rattle/docs/GUIDE.md.
import { app } from './app.js';
import { $, h, clear, icon, toast } from './ui.js';

const SAMPLES = {
  contract: `#[total]
pub fn max(x: u8, y: u8) -> u8
    ensures { result ≡ specs.larger x y }
{
    if x < y { y } else { x }
}`,
  spec: `from Prim.Native.Nat use ℕ
from native.Bool use ltb
from std.Bool use cond

abbrev pub larger : ℕ → ℕ → ℕ
larger x y = cond (ltb x y) y x`,
  push: `pub fn push(&mut self, value: T)
    ensures { self.new ≡ self.old ++ [ value ] }`,
  dialect: `#![dialect(Rust)]

fn normalize(word: &str) -> String {
    word.chars()
        .filter(|c| c.is_alphabetic())
        .collect::<String>()
        .to_lowercase()
}`,
  model: `use std::marker::Model;

#[derive(Drop)]
pub struct Even {
    n: u8,
    ghost even: { n % 2 ≡ 0 },
}

impl Model for Even {
    ghost Value = { ℕ };
    ghost Even = { λ n. n };
}`,
  prove: `let (left, right) = (a / 2, b / 2);
prove! { left + right < 256 };
left + right`,
  build: `load("@rattle//bazel:rules.bzl", "rattle_binary")

rattle_binary(
    name = "program",
    deps = ["@rattle//library/std"],
)`,
  proof: `pub max {𝓁} : needs.max-needs {𝓁}
max = record { returns = λ known. elim known.if-x-y.branch [ inl way ↦ grind_qf | inr way ↦ grind_qf ] }`,
};

const codeBlocks = [];

function code(key, lang = 'rattle', insertable = false) {
  const pre = h('pre', { text: SAMPLES[key] });
  codeBlocks.push([pre, SAMPLES[key], lang]);
  if (!insertable) return pre;
  return [pre, h('button', {
    class: 'btn small ghost', type: 'button', id: `guide-insert-${key}`,
    onclick: () => {
      const doc = app.doc;
      if (!doc || doc.lang !== lang) { toast(`First open a ${lang === 'rattle' ? '.rt' : '.antt'} file and put the cursor where you want it.`); return; }
      const editor = app.editor;
      editor.focus();
      editor.executeEdits('guide', [{ range: editor.getSelection(), text: `${SAMPLES[key]}\n`, forceMoveMarkers: true }]);
    },
  }, icon('plus', 14), 'Insert at the cursor')];
}

function table(head, rows) {
  return h('table', {},
    h('thead', {}, h('tr', {}, head.map((text) => h('th', { text })))),
    h('tbody', {}, rows.map((row) => h('tr', {}, row.map((text) => h('td', { text }))))));
}

async function colorize() {
  if (!app.monaco) return;
  for (const [pre, text, lang] of codeBlocks) {
    try {
      // Monaco generates this HTML from the fixed samples in this file.
      pre.innerHTML = await app.monaco.editor.colorize(text, lang, { tabSize: 4 });
    } catch { /* stays as plain text */ }
  }
}

export function initGuide() {
  const view = clear($('#view-guide'));
  view.append(h('div', { class: 'pane-head' }, h('h2', { class: 'pane-title', text: 'Rattle guide' })));
  const g = h('div', { class: 'guide pane-scroll' });
  view.append(g);
  const P = (...parts) => h('p', {}, ...parts);
  const C = (text) => h('code', { text });

  const parts = [
    h('h3', { text: 'Rattle in one minute' }),
    P('Rattle resembles Rust: every value has one owner, who lends it with ', C('&'), ' or ', C('&mut'), '. The difference is that, wherever the types are not enough to show that code is safe, Rattle asks for a proof. With that same machinery you can prove that your code does what it should.'),
    P('Contracts and proofs are written in AnTT, a proof assistant similar to Agda or Lean.'),

    h('h3', { text: 'A contract' }),
    code('contract', 'rattle', true),
    P('What sits between the braces of a clause is an AnTT proposition, and it never runs. AnTT applies functions without parentheses: ', C('specs.larger x y'), ' is like ', C('specs::larger(x, y)'), '.'),
    h('ul', {},
      h('li', {}, C('result'), ' is the return value, inside an ', C('ensures'), '.'),
      h('li', {}, C('specs'), ' is the crate\'s AnTT library, in its folder ', C('specs/'), '. Clauses cannot call Rattle functions.'),
      h('li', {}, C('types'), ' holds the definitions the compiler generates for your types and constants.')),
    P('The definition of ', C('larger'), ', in ', C('specs/Lib.antt'), ':'),
    code('spec', 'antt'),

    h('h3', { text: 'Clauses and marks' }),
    table(['You write', 'It means'], [
      ['no contract', 'No undefined behavior and no I/O beyond its arguments; it may panic or never return.'],
      ['requires { P }', 'Every verified caller proves P. Nothing checks it at run time.'],
      ['ensures { Q }', 'Q holds if the function returns.'],
      ['#[never_panics]', 'It never panics.'],
      ['#[total]', 'It never panics and it terminates. Total code does no I/O.'],
      ['#[unconfined]', 'It may exit and do any I/O, such as println!.'],
    ]),
    P(C('#![total]'), ' or ', C('#![never_panics]'), ' at the top set the crate\'s default, and ', C('#[partial]'), ' opts a function out of it. A ', C('main'), ' that prints has to be unconfined: it cannot be total or carry an ', C('ensures'), '.'),

    h('h3', { text: 'Reading a clause' }),
    P('Clauses work with mathematical values: a ', C('u8'), ' is a natural number and a ', C('Vec'), ' is a list.'),
    table(['Symbol', 'Reads as'], [
      ['≡', 'equal to'],
      ['×', 'and'],
      ['⊎', 'or'],
      ['→', 'implies'],
      ['x.now', 'the value a & points to'],
      ['x.old', 'on a &mut, the value before the call'],
      ['x.new', 'on a &mut, the value when the borrow ends'],
      ['x <ℤ pos 100', 'signed integers have operators of their own'],
    ]),
    code('push'),
    P('In the editor, type a backslash to get the symbols: ', C('\\equiv'), ' gives ≡, ', C('\\to'), ' gives →, ', C('\\lam'), ' gives λ. They are also in the symbol bar.'),

    h('h3', { text: 'Starting without proofs' }),
    P('With ', C('#![dialect(Rust)]'), ' or a ', C('.rs'), ' file, overflows and out-of-bounds indices panic, and every type can be dropped. Rattle proves this safe without a single contract:'),
    code('dialect'),
    P('That only says the program is safe: it may still panic, never return, or print something wrong.'),

    h('h3', { text: 'What you have to prove' }),
    P('Plain Rattle checks neither overflows nor indices at run time. Each operator creates a proof obligation:'),
    table(['You write', 'You prove'], [
      ['a + b, a - b, a * b', 'that it does not overflow'],
      ['a / b, a % b', 'that b is not zero and the quotient does not overflow'],
      ['a << n, a >> n', 'that n fits within the bits of a'],
      ['a[i]', 'that i is in bounds'],
      ['n as u8', 'that the number fits'],
      ['f32, f64', 'that the result is not NaN'],
    ]),
    P('For wrapping arithmetic use methods such as ', C('wrapping_add'), '. If several goals need the same fact, state it once:'),
    code('prove'),

    h('h3', { text: 'Linear types' }),
    P('A type is linear by default: each value is consumed exactly once, and letting it go out of scope is an error. With ', C('#[derive(Drop)]'), ' it behaves as in Rust. Type parameters are linear too, so generic code that drops a ', C('T'), ' needs ', C('T: Drop'), '.'),

    h('h3', { text: 'Invariants and models' }),
    code('model', 'rattle', true),
    P('A ', C('ghost'), ' field is an invariant: whoever creates or changes the value proves it, and whoever holds one may take it for granted. The ', C('impl Model'), ' says which mathematical value contracts see.'),

    h('h3', { text: 'Proofs' }),
    P('For most safe code, the compiler reasons about memory and leaves you a list of named goals. Proving a function means filling in a record with one field per goal:'),
    code('proof', 'antt'),
    P('A ', C('?'), ' marks an unfinished part, and the build prints what is needed there. In ', C('proofs/Lib.antt'), ' you can set a default tactic that tries the goals you have not proved yourself.'),

    h('h3', { text: 'A crate' }),
    table(['Path', 'Holds'], [
      ['src/', 'The code and its contracts, in .rt files'],
      ['specs/', 'The definitions contracts use, in AnTT'],
      ['proofs/', 'The proofs, in AnTT'],
      ['lemmas/', 'Proofs other crates may import'],
      ['BUILD.bazel', 'A rattle_library or rattle_binary rule'],
    ]),
    code('build', 'python'),

    h('h3', { text: 'Build' }),
    table(['Command', 'Does'], [
      ['bazel run //PACKAGE:NAME.dev', 'Rechecks only what changed. It gives no verdict.'],
      ['bazel build //PACKAGE:NAME', 'Builds and verifies the whole crate.'],
      ['rattle build --unproved', 'Builds without proofs and without Bazel. No guarantees at all.'],
    ]),
    P('Rattle only builds on x86-64 Linux. On Windows, the IDE runs the commands inside WSL.'),

    h('h3', { text: 'Editing aids' }),
    P('The editor suggests according to where you are: after ', C('specs.'), ' it offers the definitions in your specs/ folder; inside a clause, ', C('result'), ' and the parameters; after ', C('Tipo::'), ' or a dot, its functions and fields. When you open the parenthesis of a call you see the function\'s signature and its contract: what you will have to prove.'),
    P('Each name is colored by what it is: parameters in pink, fields in blue, methods and calls in light green, and variants and constants in amber. A ', C('mut'), ' variable is underlined. This is a reading of the text, with no compiler behind it: where it is unsure, it applies no color.'),

    h('h3', { text: 'Starting a project' }),
    P('In the explorer, "New project" creates a whole crate: ', C('BUILD.bazel'), ', the code with a contract, its definition in ', C('specs/'), ' and its proof in ', C('proofs/'), ', with the default tactic already in place. If you do not have the compiler yet, the "Setup wizard" in the Build view checks what is missing and installs each piece with a button.'),

    h('h3', { text: 'When the build fails' }),
    P('Each build error in the Problems panel comes with a button. It says "Explanation" when Rattle\'s table of messages covers that error: then you see the cause and what to write. Otherwise, "Help" lets you search the table with other words or ask Claude.'),

    h('h3', { text: 'Debug' }),
    P('Rattle keeps the names of functions in the executable, but not lines or variables. The debugger works with that: mark a function with ', C('F9'), ' or with a click in the margin, press "Debug" in the bottom panel, and the program will stop on entering it. You will see who called it, the registers and the machine code, and "Until it returns" runs to its return.'),
    P('It needs the desktop app and ', C('gdb'), '. A function that is inlined into its caller does not appear in the executable: set ', C('fuel = 0'), ' in the rule of the program to be able to mark them all.'),

    h('h3', { text: 'IDE shortcuts' }),
    table(['Key', 'Does'], [
      ['Ctrl+S', 'Save'],
      ['Ctrl+P', 'Go to file'],
      ['Ctrl+Shift+F', 'Find and replace across all files'],
      ['F1', 'All editor commands'],
      ['F5', 'Check the crate'],
      ['Ctrl+Space', 'Suggestions for where you are'],
      ['Ctrl+Shift+Space', 'Parameters and contract of the function you are calling'],
      ['F12', 'Go to definition'],
      ['Shift+Alt+F', 'Redo the file\'s indentation'],
      ['F9', 'Toggle a breakpoint on the function'],
      ['Ctrl+Shift+O', 'Go to a function in the file'],
      ['Ctrl+B / Ctrl+J', 'Show or hide the panels'],
      ['\\', 'AnTT symbols'],
    ]),
    h('button', { class: 'btn small ghost', type: 'button', id: 'guide-open-official', onclick: async () => {
      if (app.store !== app.examples && !(await app.setStore(app.examples))) return;
      app.openPath('docs/GUIDE.md');
    } }, icon('book', 14), 'Open the official guide'),
  ];
  g.append(...parts.flat());

  let done = false;
  app.on('store', () => { if (!done) { done = true; colorize(); } });
}
