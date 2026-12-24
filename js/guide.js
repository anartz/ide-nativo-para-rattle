// Guía rápida de Rattle en español, resumida de rattle/docs/GUIDE.md.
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
      if (!doc || doc.lang !== lang) { toast(`Abre primero un archivo ${lang === 'rattle' ? '.rt' : '.antt'} y pon el cursor donde lo quieras.`); return; }
      const editor = app.editor;
      editor.focus();
      editor.executeEdits('guia', [{ range: editor.getSelection(), text: `${SAMPLES[key]}\n`, forceMoveMarkers: true }]);
    },
  }, icon('plus', 14), 'Insertar en el cursor')];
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
      // El HTML lo genera Monaco a partir de los ejemplos fijos de este archivo.
      pre.innerHTML = await app.monaco.editor.colorize(text, lang, { tabSize: 4 });
    } catch { /* se queda en texto plano */ }
  }
}

export function initGuide() {
  const view = clear($('#view-guide'));
  view.append(h('div', { class: 'pane-head' }, h('h2', { class: 'pane-title', text: 'Guía de Rattle' })));
  const g = h('div', { class: 'guide pane-scroll' });
  view.append(g);
  const P = (...parts) => h('p', {}, ...parts);
  const C = (text) => h('code', { text });

  const parts = [
    h('h3', { text: 'Rattle en un minuto' }),
    P('Rattle se parece a Rust: cada valor tiene un dueño, que lo presta con ', C('&'), ' o ', C('&mut'), '. La diferencia es que, donde los tipos no bastan para mostrar que el código es seguro, Rattle pide una prueba. Con esa misma maquinaria puedes demostrar que tu código hace lo que debe.'),
    P('Los contratos y las pruebas se escriben en AnTT, un asistente de pruebas parecido a Agda o Lean.'),

    h('h3', { text: 'Un contrato' }),
    code('contract', 'rattle', true),
    P('Lo que va entre las llaves de una cláusula es una proposición de AnTT y nunca se ejecuta. AnTT aplica funciones sin paréntesis: ', C('specs.larger x y'), ' es como ', C('specs::larger(x, y)'), '.'),
    h('ul', {},
      h('li', {}, C('result'), ' es el valor devuelto, dentro de un ', C('ensures'), '.'),
      h('li', {}, C('specs'), ' es la biblioteca AnTT del crate, en su carpeta ', C('specs/'), '. Las cláusulas no pueden llamar a funciones de Rattle.'),
      h('li', {}, C('types'), ' tiene las definiciones que el compilador genera para tus tipos y constantes.')),
    P('La definición de ', C('larger'), ', en ', C('specs/Lib.antt'), ':'),
    code('spec', 'antt'),

    h('h3', { text: 'Cláusulas y marcas' }),
    table(['Escribes', 'Significa'], [
      ['sin contrato', 'Sin comportamiento indefinido ni E/S fuera de sus argumentos; puede entrar en pánico o no terminar.'],
      ['requires { P }', 'Cada llamada verificada demuestra P. Nada lo comprueba al ejecutar.'],
      ['ensures { Q }', 'Q se cumple si la función devuelve.'],
      ['#[never_panics]', 'No entra en pánico.'],
      ['#[total]', 'No entra en pánico y termina. El código total no hace E/S.'],
      ['#[unconfined]', 'Puede salir y hacer cualquier E/S, como println!.'],
    ]),
    P(C('#![total]'), ' o ', C('#![never_panics]'), ' al principio fijan el valor por defecto del crate, y ', C('#[partial]'), ' saca a una función de él. Un ', C('main'), ' que imprime tiene que ser unconfined: no puede ser total ni llevar ', C('ensures'), '.'),

    h('h3', { text: 'Leer una cláusula' }),
    P('Las cláusulas trabajan con valores matemáticos: un ', C('u8'), ' es un número natural y un ', C('Vec'), ' es una lista.'),
    table(['Símbolo', 'Se lee'], [
      ['≡', 'igual a'],
      ['×', 'y'],
      ['⊎', 'o'],
      ['→', 'implica'],
      ['x.now', 'el valor al que apunta un &'],
      ['x.old', 'en un &mut, el valor antes de la llamada'],
      ['x.new', 'en un &mut, el valor al acabar el préstamo'],
      ['x <ℤ pos 100', 'los enteros con signo tienen operadores propios'],
    ]),
    code('push'),
    P('En el editor, escribe una barra invertida para sacar los símbolos: ', C('\\equiv'), ' da ≡, ', C('\\to'), ' da →, ', C('\\lam'), ' da λ. También están en la barra de símbolos.'),

    h('h3', { text: 'Empezar sin pruebas' }),
    P('Con ', C('#![dialect(Rust)]'), ' o un archivo ', C('.rs'), ', los desbordamientos y los índices fuera de rango entran en pánico y todo tipo se puede descartar. Rattle demuestra esto seguro sin un solo contrato:'),
    code('dialect'),
    P('Eso solo dice que el programa es seguro: aún puede entrar en pánico, no terminar o imprimir algo equivocado.'),

    h('h3', { text: 'Lo que hay que demostrar' }),
    P('Rattle llano no comprueba desbordamientos ni índices al ejecutar. Cada operador crea una obligación de prueba:'),
    table(['Escribes', 'Demuestras'], [
      ['a + b, a - b, a * b', 'que no desborda'],
      ['a / b, a % b', 'que b no es cero y el cociente no desborda'],
      ['a << n, a >> n', 'que n cabe en los bits de a'],
      ['a[i]', 'que i está dentro'],
      ['n as u8', 'que el número cabe'],
      ['f32, f64', 'que el resultado no es NaN'],
    ]),
    P('Para aritmética con vuelta usa métodos como ', C('wrapping_add'), '. Si varios objetivos necesitan el mismo hecho, enúncialo una vez:'),
    code('prove'),

    h('h3', { text: 'Tipos lineales' }),
    P('Un tipo es lineal por defecto: cada valor se consume exactamente una vez, y dejarlo salir de ámbito es un error. Con ', C('#[derive(Drop)]'), ' se comporta como en Rust. Los parámetros de tipo también son lineales, así que el código genérico que descarta un ', C('T'), ' pide ', C('T: Drop'), '.'),

    h('h3', { text: 'Invariantes y modelos' }),
    code('model', 'rattle', true),
    P('Un campo ', C('ghost'), ' es un invariante: quien crea o cambia el valor lo demuestra, y quien lo tiene puede darlo por cierto. El ', C('impl Model'), ' dice qué valor matemático ven los contratos.'),

    h('h3', { text: 'Las pruebas' }),
    P('Para casi todo el código seguro, el compilador razona sobre la memoria y te deja una lista de objetivos con nombre. Demostrar una función es rellenar un registro con un campo por objetivo:'),
    code('proof', 'antt'),
    P('Un ', C('?'), ' marca una parte sin terminar, y la compilación imprime lo que hace falta ahí. En ', C('proofs/Lib.antt'), ' puedes poner una táctica por defecto que intenta los objetivos que no has probado tú.'),

    h('h3', { text: 'Un crate' }),
    table(['Ruta', 'Contiene'], [
      ['src/', 'El código y sus contratos, en archivos .rt'],
      ['specs/', 'Las definiciones que usan los contratos, en AnTT'],
      ['proofs/', 'Las pruebas, en AnTT'],
      ['lemmas/', 'Pruebas que otros crates pueden importar'],
      ['BUILD.bazel', 'Una regla rattle_library o rattle_binary'],
    ]),
    code('build', 'python'),

    h('h3', { text: 'Compilar' }),
    table(['Orden', 'Hace'], [
      ['bazel run //PAQUETE:NOMBRE.dev', 'Vuelve a comprobar solo lo que cambió. No da veredicto.'],
      ['bazel build //PAQUETE:NOMBRE', 'Compila y verifica todo el crate.'],
      ['rattle build --unproved', 'Compila sin pruebas y sin Bazel. Sin ninguna garantía.'],
    ]),
    P('Rattle solo compila en Linux x86-64. En Windows, el IDE lanza las órdenes dentro de WSL.'),

    h('h3', { text: 'Ayudas al escribir' }),
    P('El editor sugiere según dónde estés: tras ', C('specs.'), ' ofrece las definiciones de tu carpeta specs/; dentro de una cláusula, ', C('result'), ' y los parámetros; tras ', C('Tipo::'), ' o un punto, sus funciones y campos. Al abrir el paréntesis de una llamada verás la firma de la función y su contrato: lo que tendrás que demostrar.'),
    P('Cada nombre lleva un color según lo que es: los parámetros en rosa, los campos en azul, los métodos y las llamadas en verde claro, y las variantes y constantes en ámbar. Una variable ', C('mut'), ' va subrayada. Es una lectura del texto, sin compilador: donde duda, no colorea.'),

    h('h3', { text: 'Empezar un proyecto' }),
    P('En el explorador, «Nuevo proyecto» crea un crate entero: ', C('BUILD.bazel'), ', el código con un contrato, su definición en ', C('specs/'), ' y su prueba en ', C('proofs/'), ', con la táctica por defecto ya puesta. Si aún no tienes el compilador, el «Asistente de instalación» de la vista Compilar comprueba qué falta e instala cada cosa con un botón.'),

    h('h3', { text: 'Cuando la compilación falla' }),
    P('Cada error de compilación del panel de Problemas trae un botón. Dice «Explicación» si la tabla de mensajes de Rattle recoge ese error: entonces verás la causa y lo que hay que escribir. Si no, «Ayuda» te deja buscar en la tabla con otras palabras o preguntarle a Claude.'),

    h('h3', { text: 'Depurar' }),
    P('Rattle guarda en el ejecutable los nombres de las funciones, pero no las líneas ni las variables. El depurador trabaja con eso: marca una función con ', C('F9'), ' o con un clic en el margen, pulsa «Depurar» en el panel inferior y el programa se detendrá al entrar en ella. Verás quién la llamó, los registros y el código máquina, y con «Hasta que vuelva» sigues hasta su vuelta.'),
    P('Necesita la app de escritorio y ', C('gdb'), '. Una función que se integra en quien la llama no aparece en el ejecutable: pon ', C('fuel = 0'), ' en la regla del programa para poder marcarlas todas.'),

    h('h3', { text: 'Atajos del IDE' }),
    table(['Tecla', 'Hace'], [
      ['Ctrl+S', 'Guardar'],
      ['Ctrl+P', 'Ir a un archivo'],
      ['Ctrl+Mayús+F', 'Buscar y reemplazar en todos los archivos'],
      ['F1', 'Todas las órdenes del editor'],
      ['F5', 'Comprobar el crate'],
      ['Ctrl+Espacio', 'Sugerencias según dónde estés'],
      ['Ctrl+Mayús+Espacio', 'Parámetros y contrato de la función que llamas'],
      ['F12', 'Ir a la definición'],
      ['Mayús+Alt+F', 'Rehacer la sangría del archivo'],
      ['F9', 'Poner o quitar una parada en la función'],
      ['Ctrl+Mayús+O', 'Ir a una función del archivo'],
      ['Ctrl+B / Ctrl+J', 'Mostrar u ocultar los paneles'],
      ['\\', 'Símbolos de AnTT'],
    ]),
    h('button', { class: 'btn small ghost', type: 'button', id: 'guide-open-official', onclick: async () => {
      if (app.store !== app.examples && !(await app.setStore(app.examples))) return;
      app.openPath('docs/GUIDE.md');
    } }, icon('book', 14), 'Abrir la guía oficial (en inglés)'),
  ];
  g.append(...parts.flat());

  let done = false;
  app.on('store', () => { if (!done) { done = true; colorize(); } });
}
