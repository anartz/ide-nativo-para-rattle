"""Substring replacements for the English edition: comments, HTML text and special cases.

Each entry is (spanish, english) or (spanish, english, expected_count). They are applied to the
Spanish source before the string-literal dictionary of strings.json, and the build fails when a
count does not match, so a changed source line cannot slip through untranslated.
"""

PAIRS = {}

PAIRS['index.html'] = [
    ('<!-- xterm antes que el cargador de Monaco: el cargador define `define.amd` y los UMD dejarían de crear sus globales. -->',
     "<!-- xterm goes before Monaco's loader: the loader defines `define.amd`, and UMD builds would then stop creating their globals. -->"),
    ('title="Creado con &lt;3 de un mortalis más que encendió su hoguera"', 'title="Made with &lt;3 by one more mortalis who lit their bonfire"'),
    ('<span class="credit-phrase">Creado con <span class="heart">&lt;3</span> de un mortalis más que encendió su hoguera</span>',
     '<span class="credit-phrase" lang="en">Made with <span class="heart">&lt;3</span> by one more mortalis who lit their bonfire</span>'),
    ('title="Licencia MIT"', 'title="MIT License"'),
]

PAIRS['css/app.css'] = [
    ("/* Rattle IDE · estilo Aoratos\n   Idea de diseño: tarjetas de vidrio verde que flotan sobre un fondo casi negro,\n   títulos en serif, cifras grandes en grotesca y teselas menta/coral para el estado. */",
     "/* Rattle IDE · Aoratos style\n   Design idea: green glass cards floating over a near-black background,\n   serif headings, large grotesque numerals, and mint/coral tiles for status. */"),
    ('/* Barras de desplazamiento discretas */', '/* Unobtrusive scrollbars */'),
    ('/* ---------- Tarjetas ---------- */', '/* ---------- Cards ---------- */'),
    ('/* ---------- Barra superior ---------- */', '/* ---------- Top bar ---------- */'),
    ('/* ---------- Estructura ---------- */', '/* ---------- Layout ---------- */'),
    ('/* Árbol de archivos */', '/* File tree */'),
    ('/* ---------- Centro ---------- */', '/* ---------- Center ---------- */'),
    ('/* ---------- Panel inferior ---------- */', '/* ---------- Bottom panel ---------- */'),
    ('/* ---------- Panel derecho ---------- */', '/* ---------- Right panel ---------- */'),
    ('/* ---------- Guía ---------- */', '/* ---------- Guide ---------- */'),
    ('/* ---------- Formularios ---------- */', '/* ---------- Forms ---------- */'),
    ('/* ---------- Estado ---------- */', '/* ---------- Status bar ---------- */'),
    ('/* El crédito: si falta sitio se acorta la frase, nunca el nombre ni la licencia. */',
     '/* The credit: when space runs short the phrase is shortened, never the name or the license. */'),
    ('/* ---------- Avisos y diálogos ---------- */', '/* ---------- Toasts and dialogs ---------- */'),
    ('/* ---------- Monaco: detalles Aoratos ---------- */', '/* ---------- Monaco: Aoratos details ---------- */'),
    ('/* ---------- Anchuras pequeñas ---------- */', '/* ---------- Small widths ---------- */'),
]

PAIRS['js/analyze.js'] = [
    ('// Análisis estático ligero de un archivo .rt: funciones, contratos, tipos y fallos de escritura.',
     '// Lightweight static analysis of a .rt file: functions, contracts, types and syntax slips.'),
    ('// No demuestra nada ni sustituye al compilador: solo lee la forma del código.',
     '// It proves nothing and does not replace the compiler: it only reads the shape of the code.'),
    ('/** Lee un token desde `this.i`, saltando espacios y comentarios. */', '/** Reads one token from `this.i`, skipping whitespace and comments. */'),
    ('/* b#"…" no existe: cae como identificador */', '/* b#"…" does not exist: it falls through as an identifier */'),
    ('// Cadenas, con prefijos b, c, r, br, cr', '// Strings, with the prefixes b, c, r, br, cr'),
    ('// Carácter o tiempo de vida', '// Character or lifetime'),
    ('// Recuperación: si más abajo en la pila hay pareja, se cierra hasta ahí.', '// Recovery: if a match exists further down the stack, close everything up to it.'),
    ('/** Salta al final de un texto AnTT entre llaves que empieza en `open` y deja el lector justo detrás. */',
     '/** Skips to the end of a braced AnTT text that starts at `open`, leaving the reader right after it. */'),
    ('// Una llave que no casa con el paréntesis abierto: avisa y cierra la cláusula.', '// A brace that does not match the open bracket: report it and close the clause.'),
    ('/** Lee `#[...]` o `#![...]`. Devuelve {inner, name, text}. */', '/** Reads `#[...]` or `#![...]`. Returns {inner, name, text}. */'),
    ('// cabecera rota: no se come el cuerpo', '// broken header: do not swallow the body'),
    ('/** Lee una cláusula cuya palabra clave es el siguiente token. */', '/** Reads a clause whose keyword is the next token. */'),
    ('/** Salta un bloque `{ ... }` de código, contando lo que interesa del cuerpo. */', '/** Skips a `{ ... }` code block, counting what matters in the body. */'),
    ('// Devuelve { type, trait } leyendo hasta la llave.', '// Returns { type, trait }, reading up to the brace.'),
    ('// Sin `for`: se salta el `<T>` inicial de `impl<T> Tipo<T>`.', '// Without `for`: skip the leading `<T>` of `impl<T> Type<T>`.'),
    ('// una `}` suelta en el nivel superior', '// a stray `}` at the top level'),
    ('/** Decide en qué grupo cae una función según lo que promete. */', '/** Decides which group a function falls into, by what it promises. */'),
    ('/** Una frase en español sobre lo que promete la función, según la guía de Rattle. */',
     "/** One sentence, in Spanish, on what the function promises, following Rattle's guide. */"),
]

PAIRS['js/app.js'] = [
    ('// Estado compartido de la aplicación y un bus de eventos mínimo.', '// Shared application state and a minimal event bus.'),
    ('// espacio de trabajo actual', '// current workspace'),
    ('// MemoryStore con los ejemplos y los archivos sueltos', '// MemoryStore holding the examples and loose files'),
    ('// la guía oficial, como contexto para Claude', '// the official guide, as context for Claude'),
    ('// clave → documento abierto', '// key → open document'),
    ('// orden de las pestañas', '// tab order'),
    ('// clave del documento activo', '// key of the active document'),
    ('// análisis del documento activo, si es Rattle', '// analysis of the active document, if it is Rattle'),
    ('// proceso en marcha', '// running process'),
    ('// crate del documento activo', '// crate of the active document'),
    ('// lo leído de localStorage', '// what was read from localStorage'),
    ('/** Lo que hay que recordar entre visitas. Los borradores sin guardar de disco van aquí también. */',
     '/** What must be remembered between visits. Unsaved drafts of disk files go here too. */'),
    ('// Solo se guardan las sesiones de las carpetas recientes.', '// Only the sessions of recent folders are kept.'),
    ('/* sin almacenamiento: se sigue en memoria */', '/* no storage: carry on in memory */'),
]

PAIRS['js/bottom.js'] = [
    ('// Panel inferior: problemas, salida de las órdenes y terminal.', '// Bottom panel: problems, command output and terminal.'),
    ('/** Un trozo de texto que abre un archivo al pulsarlo. */', '/** A piece of text that opens a file when clicked. */'),
]

PAIRS['js/build.js'] = [
    ('// Compilación: de qué crate es un archivo, qué órdenes le tocan y cómo leer los errores.',
     '// Building: which crate a file belongs to, which commands apply, and how to read the errors.'),
    ('/** Busca hacia arriba el BUILD.bazel del archivo y la raíz del módulo de Bazel. */', "/** Walks upward to find the file's BUILD.bazel and the root of the Bazel module. */"),
    ('/* sin permiso de lectura */', '/* no read permission */'),
    ('/** Las tres órdenes habituales de la guía de Rattle para un crate. */', "/** The three usual commands from Rattle's guide for a crate. */"),
    ('/** Saca de la salida los errores con forma `error: …` + `--> archivo:línea:col` y `archivo:línea:col: …`. */',
     '/** Extracts from the output the errors shaped like `error: …` + `--> file:line:col` and `file:line:col: …`. */'),
    ('/** Convierte el archivo que nombra un error en una ruta dentro de la carpeta abierta, si se puede. */',
     '/** Turns the file an error names into a path inside the open folder, when possible. */'),
    ('// Ruta absoluta de Linux, tal como la imprime el compilador (dentro de WSL en Windows).', '// Absolute Linux path, as the compiler prints it (inside WSL on Windows).'),
]

PAIRS['js/claude.js'] = [
    ('// Pestaña «Claude»: preguntas sobre el archivo abierto, con la guía de Rattle como contexto.',
     '// The "Claude" tab: questions about the open file, with Rattle\'s guide as context.'),
    ('// Usa la cuenta de Claude de quien mira la página; cada pregunta es independiente.', "// It uses the viewer's own Claude account; each question is independent."),
    ('/** Pinta la respuesta como texto, con los bloques de código en <pre>. Nunca como HTML. */', '/** Renders the answer as text, with code blocks in <pre>. Never as HTML. */'),
]

PAIRS['js/contracts.js'] = [
    ('// Panel derecho: contratos del archivo (teselas, como los retos de una época) y esquema.',
     "// Right panel: the file's contracts (tiles, like the challenges of an epoch) and the outline."),
    ('// Teselas: una por función, en el orden del archivo.', '// Tiles: one per function, in file order.'),
]

PAIRS['js/desktop.js'] = [
    ('// Puente con la app de escritorio (capacidad `desktop`): archivos, procesos y rutas.', '// Bridge to the desktop app (the `desktop` capability): files, processes and paths.'),
    ('// Fuera de la app instalada solo existe `install`; todo lo demás se enciende cuando hay `fs`.',
     '// Outside the installed app only `install` exists; everything else lights up once `fs` is there.'),
    ('/* se queda en browser */', '/* stays as browser */'),
    ('/** Pide acceso a archivos y programas. Llamar solo desde un clic. */', '/** Asks for access to files and programs. Call it only from a click. */'),
    ('// ---------- Rutas ----------', '// ---------- Paths ----------'),
    ('/** Trozos de una ruta para pintar migas: [{label, path}]. */', '/** Segments of a path, for drawing breadcrumbs: [{label, path}]. */'),
    (' * Traduce una ruta de Windows a la que ve Linux dentro de WSL.', ' * Translates a Windows path into the one Linux sees inside WSL.'),
    (" * `C:\\proyectos\\x` → { distro: '', path: '/mnt/c/proyectos/x' }", " * `C:\\projects\\x` → { distro: '', path: '/mnt/c/projects/x' }"),
    ('/** La ruta que usa un programa de Linux para este archivo (la misma, salvo en Windows). */',
     '/** The path a Linux program uses for this file (the same one, except on Windows). */'),
    ('/** Inversa de `linuxPath`, dada una ruta de referencia del mismo sistema de archivos. */', '/** Inverse of `linuxPath`, given a reference path on the same file system. */'),
    ('// ---------- Procesos ----------', '// ---------- Processes ----------'),
    ('// wsl.exe escribe UTF-16: llegan caracteres nulos intercalados.', '// wsl.exe writes UTF-16: null characters arrive interleaved.'),
    (' * Cómo lanzar una orden de shell de Linux en `cwd`.', ' * How to launch a Linux shell command in `cwd`.'),
    (' * En Windows pasa por WSL, porque Rattle solo corre en Linux x86-64.', ' * On Windows it goes through WSL, because Rattle only runs on x86-64 Linux.'),
    ('/** Ejecuta una orden corta de Linux y devuelve { ok, stdout, stderr, code }. */', '/** Runs a short Linux command and returns { ok, stdout, stderr, code }. */'),
    ('// ---------- Icono ----------', '// ---------- Icon ----------'),
    ('/** El cascabel: cuatro segmentos que se estrechan, que también se leen como un ≡. */', '/** The rattle: four tapering segments, which also read as a ≡. */'),
]

PAIRS['js/explorer.js'] = [
    ('// Explorador de archivos, selector de carpetas propio y búsqueda rápida de archivos.', '// File explorer, an in-page folder picker, and quick file search.'),
    ('// carpeta → entradas', '// folder → entries'),
    ('// ---------- Selector de carpeta o archivo (solo en la app de escritorio) ----------', '// ---------- Folder or file picker (desktop app only) ----------'),
    ('// ---------- Ir a un archivo ----------', '// ---------- Go to file ----------'),
]

PAIRS['js/guide.js'] = [
    ('// Guía rápida de Rattle en español, resumida de rattle/docs/GUIDE.md.', '// Quick guide to Rattle, in Spanish, condensed from rattle/docs/GUIDE.md.'),
    ('// El HTML lo genera Monaco a partir de los ejemplos fijos de este archivo.', '// Monaco generates this HTML from the fixed samples in this file.'),
    ('/* se queda en texto plano */', '/* stays as plain text */'),
    ("editor.executeEdits('guia', ", "editor.executeEdits('guide', "),
]

PAIRS['js/lang-antt.js'] = [
    ('// AnTT para Monaco: el lenguaje de las specs y de las pruebas de Rattle.', "// AnTT for Monaco: the language of Rattle's specs and proofs."),
    ('// Las palabras y delimitadores salen de antt/tools/words/words.json del repositorio de Rattle.',
     "// The keywords and delimiters come from antt/tools/words/words.json in Rattle's repository."),
    ('// Una palabra de AnTT es cualquier tramo sin espacios ni delimitadores: `x≡y` es un solo nombre.',
     '// An AnTT word is any run without whitespace or delimiters: `x≡y` is a single name.'),
    ('// Una declaración empieza en la primera columna: su nombre va destacado.', '// A declaration starts in the first column: its name is highlighted.'),
]

PAIRS['js/lang-rattle.js'] = [
    ('// Rattle para Monaco: resaltado, pares, ayudas al pasar el cursor, fragmentos y símbolos.', '// Rattle for Monaco: highlighting, bracket pairs, hover help, snippets and symbols.'),
    ('/** Símbolos de AnTT que más aparecen en los contratos de Rattle, con sus atajos tras una barra invertida. */',
     '/** The AnTT symbols most common in Rattle contracts, with their backslash shortcuts. */'),
    ('  // reservadas\n', '  // reserved\n'),
    ('// Cláusulas: lo que hay entre sus llaves es AnTT y nunca se ejecuta.', '// Clauses: what sits between their braces is AnTT and never runs.'),
    ('/** Explicaciones al pasar el cursor, tomadas de la guía de Rattle. */', "/** Hover explanations, taken from Rattle's guide. */"),
    ('/** Sugerencias de símbolos: `\\equiv` → ≡. Sirve para Rattle y para AnTT. */', '/** Symbol completions: `\\equiv` → ≡. Used for both Rattle and AnTT. */'),
    ('// `.now`, `.old` y `.new` solo cuando van tras un punto; `total` y compañía, dentro de un atributo.',
     '// `.now`, `.old` and `.new` only after a dot; `total` and friends only inside an attribute.'),
]

PAIRS['js/lsp.js'] = [
    ('// Cliente del servidor de lenguaje de AnTT (`antt lsp`): errores, tipos al pasar el cursor,', "// Client for AnTT's language server (`antt lsp`): errors, hover types,"),
    ('// ir a la definición, colores semánticos y formato. Solo en la app de escritorio.', '// go to definition, semantic colors and formatting. Desktop app only.'),
    ('// La leyenda que anuncia `antt lsp`; se sustituye por la real al conectar.', '// The legend `antt lsp` announces; replaced by the real one on connect.'),
    ('/* el servidor anota aquí cada análisis */', '/* the server logs each analysis here */'),
    ('// Una petición del servidor que no atendemos: se responde vacío para no dejarlo esperando.',
     '// A server request we do not handle: answer empty so it is not left waiting.'),
    ('// Un archivo suelto no es un error del usuario: en un crate de Rattle, las specs y las pruebas se comprueban al compilar.',
     "// A loose file is not the user's error: in a Rattle crate, specs and proofs are checked at build time."),
    ('/** Ruta relativa a la carpeta abierta de un recurso `file://` que devuelve el servidor. */',
     '/** Path, relative to the open folder, of a `file://` resource the server returns. */'),
]

PAIRS['js/main.js'] = [
    ('// Rattle IDE: arranque, editor, pestañas, guardado y atajos.', '// Rattle IDE: startup, editor, tabs, saving and shortcuts.'),
    ('// Los contratos se escriben con ≡, ×, → y λ: no son caracteres sospechosos.', '// Contracts are written with ≡, ×, → and λ: these are not suspicious characters.'),
    ('// «Ir a la definición» hacia otro archivo: lo abre en una pestaña propia.', '// "Go to definition" into another file: open it in a tab of its own.'),
    ('// ---------- Documentos ----------', '// ---------- Documents ----------'),
    ('// En el navegador no hay «guardar»: cada cambio queda en el espacio en memoria y en este navegador.',
     '// The browser has no "save": every change lands in the in-memory workspace and in this browser.'),
    ('// La plataforma solo deja descargar ciertos tipos: los .rt y .antt salen con .txt añadido.',
     '// The platform only lets some file types download: .rt and .antt get .txt appended.'),
    ('// ---------- Análisis ----------', '// ---------- Analysis ----------'),
    ('// ---------- Espacio de trabajo ----------', '// ---------- Workspace ----------'),
    ('/** Abre un recurso `file://` que no tiene por qué estar en la carpeta abierta. */', '/** Opens a `file://` resource that need not be inside the open folder. */'),
    ('// ---------- Interfaz fija ----------', '// ---------- Fixed chrome ----------'),
    ('// En una ventana estrecha los paneles laterales se pliegan solos. Ese plegado es pasajero:',
     '// In a narrow window the side panels fold by themselves. That folding is temporary:'),
    ('// `auto` manda mientras dura y no se guarda; lo elegido con la ventana ancha queda en `app.layout`.',
     '// `auto` rules while it lasts and is never saved; what was chosen at full width stays in `app.layout`.'),
    ('// Se para aquí para que el editor no repita la misma orden con su propio atajo.', '// Stop it here so the editor does not repeat the same command with its own shortcut.'),
    ('// Al cerrar la pestaña del navegador con cambios en disco sin guardar.', '// When the browser tab closes with unsaved changes to disk files.'),
    ('// ---------- Escritorio ----------', '// ---------- Desktop ----------'),
    ('// Siempre las mismas opciones: si cambiaran, la ventana se reconstruiría en cada carga.',
     '// Always the same options: if they changed, the window would be rebuilt on every load.'),
    ('/* la ventana se queda como está */', '/* the window stays as it is */'),
    ('// Fuera de la app: el icono se guarda para la instalación y se ofrece instalar.', '// Outside the app: the icon is kept for the install, and installing is offered.'),
    ('// ---------- Arranque ----------', '// ---------- Startup ----------'),
    ('// Monaco cancela peticiones en curso al cerrar un archivo y deja promesas rechazadas con «Canceled»: no son fallos.',
     '// Monaco cancels in-flight requests when a file closes and leaves promises rejected with "Canceled": those are not failures.'),
    ('  const leeme = [', '  const readme = ['),
    ("  store.files.set('LEEME.md', leeme);", "  store.files.set('LEEME.md', readme);"),
]

PAIRS['js/store.js'] = [
    ('// Espacios de trabajo: uno en memoria (navegador) y uno en disco (app de escritorio).', '// Workspaces: one in memory (browser) and one on disk (desktop app).'),
    ('// Las rutas internas son relativas a la raíz y usan `/`.', '// Internal paths are relative to the root and use `/`.'),
    ('/** Recorre la carpeta en anchura para la búsqueda de archivos. No sigue enlaces ni entra en salidas de compilación. */',
     '/** Walks the folder breadth-first for file search. It follows no links and skips build outputs. */'),
    ('`inmemory://ejemplos/${', '`inmemory://examples/${'),
]

PAIRS['js/terminal.js'] = [
    ('// Terminal integrada: xterm.js sobre un pseudoterminal de la app de escritorio.', '// Integrated terminal: xterm.js on top of a pseudoterminal from the desktop app.'),
    ('/* el panel está oculto */', '/* the panel is hidden */'),
    ("/** Arranca una terminal en `pane`. `kind`: 'shell' (la del sistema) o 'wsl'. */", "/** Starts a terminal in `pane`. `kind`: 'shell' (the system's) or 'wsl'. */"),
]

PAIRS['js/theme.js'] = [
    ('// Tema Aoratos para Monaco: verdes profundos, menta para el lenguaje y crema para los contratos.',
     '// Aoratos theme for Monaco: deep greens, mint for the language and cream for contracts.'),
    ('/** Lenguaje de Monaco para un nombre de archivo. */', '/** Monaco language for a file name. */'),
]

PAIRS['js/tools.js'] = [
    ('// Vistas «Compilar y herramientas» y «Ajustes», y la ejecución de órdenes.', '// The "Build and tools" and "Settings" views, and running commands.'),
    ('// resultado de la última comprobación de herramientas', '// result of the last toolchain check'),
    ('// ---------- Ejecutar ----------', '// ---------- Running ----------'),
    ('// ---------- Ajustes ----------', '// ---------- Settings ----------'),
]

PAIRS['js/ui.js'] = [
    ('// Utilidades de interfaz: elementos, iconos, avisos y diálogos.', '// UI helpers: elements, icons, toasts and dialogs.'),
    ('/** Crea un elemento. Las cadenas hijas entran siempre como texto, nunca como HTML. */', '/** Creates an element. Child strings always go in as text, never as HTML. */'),
    ('// Trazos de 24×24, línea de 1.8. Solo constantes escritas aquí.', '// 24×24 strokes, 1.8 line width. Only constants written here.'),
    ('/** Rellena un botón con icono y etiqueta. */', '/** Fills a button with an icon and a label. */'),
    (' * Abre un diálogo propio (confirm y prompt no existen en un artefacto).', ' * Opens an in-page dialog (confirm and prompt do not exist in an artifact).'),
    (' * `build(body, close)` rellena el cuerpo; `actions` son botones del pie.', ' * `build(body, close)` fills the body; `actions` are the footer buttons.'),
    (' * Resuelve con el valor que se pase a `close`.', ' * Resolves with the value passed to `close`.'),
]

# ---------- tests ----------

PAIRS['tests/mockdesk.mjs'] = [
    ('// Simula la capacidad `desktop` de la plataforma con archivos y procesos reales de esta máquina.',
     "// Simulates the platform's `desktop` capability with real files and processes on this machine."),
    ('La función devuelve el doble.', 'The function returns the double.'),
    ('Compruébalo con Bazel.', 'Check it with Bazel.'),
]

PAIRS['tests/paths.mjs'] = [
    ('// Rutas compartidas por las pruebas, todas relativas a este repositorio.', '// Paths shared by the tests, all relative to this repository.'),
    ('/** Playwright, instalado aquí o de forma global. */', '/** Playwright, installed here or globally. */'),
    ('// Las bibliotecas del editor se instalan una sola vez, en tests/ de la raíz; la edición en/ las toma de ahí.',
     "// The editor libraries are installed once, in the root's tests/; the en/ edition takes them from there."),
    ("'Falta Playwright. En tests/: npm install && npx playwright install chromium'", "'Playwright is missing. In tests/: npm install && npx playwright install chromium'"),
    ('/** Copia limpia de una carpeta en out/, para que las pruebas no toquen los originales. */', '/** A clean copy of a folder in out/, so tests never touch the originals. */'),
    ('/** Termina con código 1 si alguna comprobación falló. */', '/** Exits with code 1 if any check failed. */'),
    ('`--- consola ---\\n${', '`--- console ---\\n${'),
    ("`${total - bad} de ${total} comprobaciones pasan${skipped ? ` (${skipped} parte sin ejecutar)` : ''}`",
     "`${total - bad} of ${total} checks pass${skipped ? ` (${skipped} part skipped)` : ''}`"),
]

PAIRS['tests/serve.mjs'] = [
    ('// Servidor estático para probar la página, y utilidades de Playwright compartidas.', '// Static server for testing the page, and shared Playwright helpers.'),
    ('/** Sirve desde tests/node_modules lo que la página pide a jsDelivr: es el mismo contenido que el paquete de npm. */',
     '/** Serves from tests/node_modules what the page asks jsDelivr for: it is the same content as the npm package. */'),
]

PAIRS['tests/test_analyze.mjs'] = [
    ('// Pasa el analizador por todos los .rt de una copia del repositorio de Rattle.', "// Runs the analyzer over every .rt file in a checkout of Rattle's repository."),
    ('// Uso: node test_analyze.mjs RUTA/A/rattle/rattle', '// Usage: node test_analyze.mjs PATH/TO/rattle/rattle'),
    ("'Uso: node test_analyze.mjs RUTA/A/rattle/rattle'", "'Usage: node test_analyze.mjs PATH/TO/rattle/rattle'"),
    ('// En el repositorio de Rattle solo deben dar error los archivos de tests/errors/, que están mal a propósito.',
     "// In Rattle's repository only the files under tests/errors/ should report errors: they are wrong on purpose."),
]

PAIRS['tests/test_browser.mjs'] = [
    ('// 1. Resaltado: tokens del contrato', '// 1. Highlighting: contract tokens'),
    ('// 2. Panel de contratos', '// 2. Contracts panel'),
    ('// 3. Clic en tesela → cursor en la función y detalle', '// 3. Click a tile → cursor on the function, and its detail'),
    ('// 4. Símbolos con barra invertida', '// 4. Backslash symbols'),
    ('// 5. Barra de símbolos', '// 5. Symbol bar'),
    ('// 6. Errores locales: quitar una llave', '// 6. Local errors: remove a brace'),
    ('// 8. Abrir un .antt desde el árbol', '// 8. Open a .antt file from the tree'),
    ('// 9. Pestañas: dos abiertas, cerrar una', '// 9. Tabs: two open, close one'),
    ('// 10. Guía', '// 10. Guide'),
    ('// 11. Herramientas en navegador', '// 11. Tools in the browser'),
    ('// 12. F5 en navegador: no ejecuta, avisa', '// 12. F5 in the browser: it does not run, it tells you'),
    ('// 13. Ajustes', '// 13. Settings'),
    ('// 14. Ir a un archivo', '// 14. Go to file'),
    ('// 15. Esquema', '// 15. Outline'),
    ('// 16. Edición persistente tras recargar', '// 16. Edits survive a reload'),
    ('// 17. Nuevo archivo', '// 17. New file'),
    ('// 18. Abrir archivo desde el disco (input de archivo)', '// 18. Open a file from disk (file input)'),
    ('// 19. Monaco en español', '// 19. Monaco in Spanish'),
    ("check('ensures es palabra de contrato'", "check('ensures is a contract keyword'"),
    ("check('ghost con cláusula'", "check('ghost with a clause'"),
    ("check('atributo #[total]'", "check('#[total] attribute'"),
    ("check('7 teselas con estados'", "check('7 tiles with their states'"),
    ("check('detalle de la función'", "check('function detail'"),
    ("check('\\\\equiv inserta ≡'", "check('\\\\equiv inserts ≡'"),
    ("check('botón de símbolo inserta λ'", "check('symbol button inserts λ'"),
    ("check('llave sin cerrar aparece en Problemas'", "check('unclosed brace shows up in Problems'"),
    ("check('al deshacer, desaparece'", "check('undo makes it go away'"),
    ("check('ayuda al pasar el cursor'", "check('hover help'"),
    ("check('AnTT: lenguaje y tokens'", "check('AnTT: language and tokens'"),
    ("check('dos pestañas'", "check('two tabs'"),
    ("check('cerrar pestaña vuelve a lib.rt'", "check('closing the tab returns to lib.rt'"),
    ("check('guía visible y coloreada'", "check('guide visible and colorized'"),
    ("check('órdenes del crate de ejemplo'", "check('commands for the example crate'"),
    ("check('F5 avisa en navegador'", "check('F5 explains itself in the browser'"),
    ("check('tamaño de letra'", "check('font size'"),
    ("check('Ctrl+P abre main.rt'", "check('Ctrl+P opens main.rt'"),
    ("check('esquema con elementos'", "check('outline has items'"),
    ("check('Claude ausente se explica'", "check('missing Claude is explained'"),
    ("check('los cambios y las pestañas sobreviven a recargar'", "check('edits and tabs survive a reload'"),
    ("check('archivo nuevo con contrato analizado'", "check('new file with a contract is analyzed'"),
    ("check('archivo elegido se abre y se analiza'", "check('picked file opens and is analyzed'"),
    ("check('órdenes del editor en español'", "check('editor commands in Spanish'"),
    ("check('órdenes propias en la paleta'", "check('own commands in the palette'"),
    ('// EDITADO', '// EDITED', 2),
    ("'mio/src/lib.rt'", "'mine/src/lib.rt'"),
    ('suelto.rt', 'loose.rt', 2),
    ('fn doble(x: u8)', 'fn double(x: u8)'),
]

PAIRS['tests/test_csp.mjs'] = [
    ('// Carga la página bajo una política como la que describe la plataforma y dentro de un iframe aislado.',
     '// Loads the page under a policy like the one the platform describes, and inside a sandboxed iframe.'),
    ('// escribir sigue funcionando, y los símbolos también', '// typing still works, and so do symbols'),
    ("'política estricta'", "'strict policy'"),
    ("'iframe aislado'", "'sandboxed iframe'", 2),
    ('<title>marco</title>', '<title>frame</title>'),
    ('// hola', '// hello', 2),
    (' escribe: ${typed}', ' types: ${typed}'),
    ('` consola: ${', '` console: ${'),
]

PAIRS['tests/test_desktop.mjs'] = [
    ('// Modo app de escritorio, contra una simulación de la capacidad `desktop` con archivos y procesos reales.',
     '// Desktop-app mode, against a simulation of the `desktop` capability with real files and processes.'),
    ('// La parte del servidor de lenguaje solo corre si se dan ANTT_BIN (el programa antt) y RATTLE_REPO (una copia',
     '// The language-server part only runs when ANTT_BIN (the antt program) and RATTLE_REPO (a checkout'),
    ('// del repositorio de Rattle):  ANTT_BIN=', "// of Rattle's repository) are given:  ANTT_BIN="),
    ('// Todo lo que la prueba escribe queda en out/desktop: los originales de fixtures/ no se tocan.',
     '// Everything the test writes lands in out/desktop: the originals in fixtures/ are never touched.'),
    ('// 1. La app reconoce el escritorio: icono, ventana, botones', '// 1. The app recognizes the desktop: icon, window, buttons'),
    ('// 2. Abrir carpeta con el selector propio', '// 2. Open a folder with the in-page picker'),
    ('// 3. Abrir archivo del disco, editar, punto de «sin guardar», Ctrl+S', '// 3. Open a file from disk, edit, the "unsaved" dot, Ctrl+S'),
    ('// 3b. Un borrador sin guardar sobrevive a una recarga', '// 3b. An unsaved draft survives a reload'),
    ('// 4. F5: guarda y compila con el bazel de mentira; los errores van a Problemas', '// 4. F5: saves and builds with the fake bazel; errors go to Problems'),
    ('// 5. Arreglar, «Demostrar» desde Herramientas, y orden libre', '// 5. Fix it, run from Tools, and a free-form command'),
    ('// 6. Detener una orden larga', '// 6. Stop a long command'),
    ('// 7. Comprobación de herramientas', '// 7. Toolchain check'),
    ('// 8. Nuevo archivo en disco', '// 8. New file on disk'),
    ('// 10. Claude (simulado)', '// 10. Claude (simulated)'),
    ('// 11. Servidor de lenguaje real: antt lsp sobre el proyecto de ejemplo del manual de AnTT',
     "// 11. The real language server: antt lsp on the sample project from AnTT's primer"),
    ('// Copia del proyecto de ejemplo del manual, con su biblioteca std montada por ruta absoluta.',
     "// A copy of the primer's sample project, with its std library mounted by absolute path."),
    ('// definición: desde un uso de `iter` a su declaración', '// definition: from a use of `iter` to its declaration'),
    ('// un error de tipos escrito a mano aparece como problema', '// a type error typed by hand shows up as a problem'),
    ('// formato\n', '// formatting\n'),
    ('// un archivo .antt de un crate de Rattle (sin antt-project.json) no se marca como error',
     '// a .antt file in a Rattle crate (no antt-project.json) is not flagged as an error'),
    ('// 12. Volver a los ejemplos y descargar', '// 12. Back to the examples, and download'),
    ('// Monaco deja una promesa «Canceled» al cerrar un archivo con peticiones en curso: no es un fallo de la app.',
     '// Monaco leaves a "Canceled" promise when a file closes with requests in flight: it is not an app failure.'),
    ("check('icono propio y ventana'", "check('own icon and window'"),
    ("check('estado de app de escritorio'", "check('desktop-app status'"),
    ("check('selector de carpeta'", "check('folder picker'"),
    ("check('permiso pedido al abrir'", "check('permission requested on open'"),
    ("check('archivo de disco abierto y analizado'", "check('disk file opened and analyzed'"),
    ("check('pestaña marcada sin guardar'", "check('tab marked as unsaved'"),
    ("check('el disco aún no cambia'", "check('disk not changed yet'"),
    ("check('reabre la carpeta y conserva el borrador'", "check('reopens the folder and keeps the draft'"),
    ("check('F5 guarda antes de compilar'", "check('F5 saves before building'"),
    ("check('una sola ejecución por F5'", "check('a single run per F5'"),
    ("check('orden y salida'", "check('command and output'"),
    ("check('errores de compilación en Problemas'", "check('build errors in Problems'"),
    ("check('clic en el error lleva a su línea'", "check('clicking the error goes to its line'"),
    ("check('crate detectado en disco'", "check('crate detected on disk'"),
    ("check('Ejecutar muestra la salida del programa'", "check('Run shows the program output'"),
    ("check('orden libre con Unicode y en la raíz del módulo'", "check('free-form command with Unicode, run at the module root'"),
    ("check('Detener corta la orden'", "check('Stop ends the command'"),
    ("check('herramientas: Linux y bazel listos, rattle falta'", "check('toolchain: Linux and bazel ready, rattle missing'"),
    ("check('archivo nuevo creado y guardado en disco'", "check('new file created and saved to disk'"),
    ("check('terminal integrada en la carpeta'", "check('integrated terminal in the folder'"),
    ("check('Claude: respuesta con bloque de código'", "check('Claude: answer with a code block'"),
    ("check('Claude: el contexto lleva guía, archivo y función'", "check('Claude: context carries guide, file and function'"),
    ("check('antt lsp conectado'", "check('antt lsp connected'"),
    ("check('hover con el tipo, del servidor'", "check('hover shows the type, from the server'"),
    ("check('ir a la definición'", "check('go to definition'"),
    ("check('error de AnTT en vivo, en Problemas'", "check('live AnTT error, in Problems'"),
    ("check('al deshacer, el error se va'", "check('undo clears the error'"),
    ("check('formato con antt fmt'", "check('formatting with antt fmt'"),
    ("check('archivo suelto de un crate: aviso informativo, no error'", "check('loose crate file: informational note, not an error'"),
    ("check('descarga en modo memoria'", "check('download in memory mode'"),
    ("'SKIP servidor de lenguaje: da ANTT_BIN y RATTLE_REPO para probarlo'", "'SKIP language server: set ANTT_BIN and RATTLE_REPO to test it'"),
    ("'    // FALLA a propósito\\n'", "'    // FAILS on purpose\\n'"),
    (".includes('FALLA')", ".includes('FAILS')", 3),
    ('nuevo.rt', 'new.rt', 3),
    ('pub fn uno', 'pub fn one', 2),
    ('[pageerror tras ${results.length} comprobaciones: ', '[pageerror after ${results.length} checks: '),
]

PAIRS['tests/test_layout.mjs'] = [
    ('// arrastrar el separador izquierdo', '// drag the left separator'),
    ('// estrecho: el panel derecho se pliega solo', '// narrow: the right panel folds by itself'),
    ("check('ancho: tres columnas'", "check('wide: three columns'"),
    ("check('ocultar el panel izquierdo ensancha el editor'", "check('hiding the left panel widens the editor'"),
    ("check('ocultar también el derecho'", "check('hiding the right one too'"),
    ("check('ocultar el panel inferior'", "check('hiding the bottom panel'"),
    ("check('la disposición se recuerda al recargar'", "check('layout is remembered on reload'"),
    ("check('y se recupera'", "check('and comes back'"),
    ("check('arrastrar el separador cambia el ancho'", "check('dragging the separator changes the width'"),
    ("check('ventana estrecha: se pliega el panel derecho'", "check('narrow window: the right panel folds'"),
    ("check('y se puede volver a abrir'", "check('and can be reopened'"),
    ("check('muy estrecha: queda el editor a todo el ancho'", "check('very narrow: the editor takes the full width'"),
    ("check('el explorador se abre encima'", "check('the explorer opens on top'"),
    ("check('al ensanchar vuelve lo elegido'", "check('widening restores the choice'"),
]

PAIRS['tests/test_paths.mjs'] = [
    ('// Rutas de Windows', '// Windows paths'),
    ('// Lanzamiento', '// Launching'),
    ('// Diagnósticos', '// Diagnostics'),
    ('// resolveFile: del nombre que imprime el compilador a una ruta de la carpeta abierta', '// resolveFile: from the name the compiler prints to a path in the open folder'),
    ("'joinPath raíz de unidad'", "'joinPath drive root'"),
    ("'joinPath UNC de WSL'", "'joinPath WSL UNC'"),
    ("'parentPath hasta la unidad'", "'parentPath up to the drive'"),
    ("'parentPath de la unidad es ella misma'", "'parentPath of a drive is itself'"),
    ("'parentPath se para en la distro'", "'parentPath stops at the distro'"),
    ("'parentPath hasta la raíz'", "'parentPath up to the root'"),
    ("'parentPath de la raíz'", "'parentPath of the root'"),
    ("'baseName con barra final'", "'baseName with a trailing slash'"),
    ("'migas Windows'", "'breadcrumbs Windows'"),
    ("'migas Linux'", "'breadcrumbs Linux'"),
    ("'migas WSL'", "'breadcrumbs WSL'"),
    ("'wslPath unidad'", "'wslPath drive'"),
    ("'wslPath raíz de unidad'", "'wslPath drive root'"),
    ("'linuxPath en Linux no cambia'", "'linuxPath is unchanged on Linux'"),
    ("'nativePath a UNC'", "'nativePath to UNC'"),
    ("'nativePath a unidad'", "'nativePath to a drive'"),
    ("'nativePath en Linux'", "'nativePath on Linux'"),
    ("'linuxSpawn en Windows desde carpeta de WSL'", "'linuxSpawn on Windows from a WSL folder'"),
    ("'linuxSpawn en Windows desde C:'", "'linuxSpawn on Windows from C:'"),
    ("'linuxSpawn respeta la distro elegida'", "'linuxSpawn honors the chosen distro'"),
    ("'linuxSpawn en Linux'", "'linuxSpawn on Linux'"),
    ("'órdenes de una biblioteca'", "'commands for a library'"),
    ("'etiqueta en la raíz del módulo'", "'label at the module root'"),
    ("'resolveFile relativa al módulo (WSL)'", "'resolveFile relative to the module (WSL)'"),
    ("'resolveFile relativa al paquete (WSL)'", "'resolveFile relative to the package (WSL)'"),
    ("'resolveFile solo el nombre (WSL)'", "'resolveFile name only (WSL)'"),
    ("'resolveFile absoluta de Linux (WSL)'", "'resolveFile absolute Linux path (WSL)'"),
    ("'resolveFile fuera de la carpeta'", "'resolveFile outside the folder'"),
    ("'resolveFile por el índice'", "'resolveFile through the index'"),
]

PAIRS['tests/fixtures/fakebin/bazel'] = [
    ('# Bazel de mentira para probar el IDE: imita la forma de la salida del compilador de Rattle.',
     "# Fake Bazel for testing the IDE: it imitates the shape of the Rattle compiler's output."),
    ("grep -q 'FALLA'", "grep -q 'FAILS'"),
]

PAIRS['tests/fixtures/ws/demo/src/main.rt'] = [
    ('doble', 'double', 2),
]

PAIRS['tests/package.json'] = [
    ('python3 ../tools/build_en.py --check && ', ''),
    ('"description": "Pruebas de Rattle IDE. Las dependencias son las bibliotecas que la página carga de jsDelivr, servidas aquí en local."',
     '"description": "Tests for Rattle IDE. The dependencies are the libraries the page loads from jsDelivr, served locally here."'),
]


def extend(path, entries):
    PAIRS.setdefault(path, []).extend(entries)


# ---------- page ----------

extend('index.html', [
    ('<html lang="es">', '<html lang="en">'),
    # The artifact and the installed app take their name from <title>: the English edition gets its own.
    ('<title>Rattle IDE</title>', '<title>Rattle IDE (English)</title>'),
    ('content="Entorno de desarrollo para Rattle, el lenguaje verificado parecido a Rust, y para AnTT, el lenguaje de sus contratos y pruebas. Se editan archivos .rt y .antt con resaltado, se ve qué promete cada función en un panel de contratos, y como app de escritorio abre carpetas, compila con Bazel y tiene terminal. Interfaz oscura en verdes con tarjetas redondeadas, al estilo de un editor de código."',
     'content="A development environment for Rattle, the verified Rust-like language, and for AnTT, the language of its contracts and proofs. You edit .rt and .antt files with highlighting, see what each function promises in a contracts panel, and as a desktop app it opens folders, builds with Bazel and has a terminal. Dark green interface with rounded cards, in the style of a code editor."'),
    ('title="Espacio de trabajo"', 'title="Workspace"'),
    ('aria-label="Paneles"', 'aria-label="Panels"'),
    ('aria-label="Archivos abiertos"', 'aria-label="Open files"'),
    ('aria-label="Símbolos de AnTT"', 'aria-label="AnTT symbols"'),
    ('Cargando el editor…', 'Loading the editor…'),
    ('aria-label="Panel inferior"', 'aria-label="Bottom panel"'),
    ('aria-label="Panel derecho"', 'aria-label="Right panel"'),
])

# ---------- behavior that depends on the language ----------

extend('js/main.js', [
    # Monaco's own menus and commands: Spanish in the original, the built-in English here.
    (", 'vs/nls': { availableLanguages: { '*': 'es' } } });", ' });'),
])
extend('js/app.js', [
    # Its own storage, so both editions can be served side by side.
    ("const STORAGE_KEY = 'rattle-ide:v1';", "const STORAGE_KEY = 'rattle-ide:en:v1';"),
])
extend('js/store.js', [("localeCompare(b.name, 'es', ", "localeCompare(b.name, 'en', ")])
extend('js/explorer.js', [("localeCompare(b.name, 'es', ", "localeCompare(b.name, 'en', ")])
extend('js/lang-rattle.js', [
    ('${1:nombre}', '${1:name}', 2),
    ('${1:Par}', '${1:Even}', 3),
    ('${4:par}', '${4:even}'),
])

# ---------- tools ----------

extend('tools/make_examples.py', [
    ('"""Regenera examples/examples.json a partir de una copia del repositorio de Rattle.',
     '"""Regenerates examples/examples.json from a checkout of Rattle\'s repository.'),
    ('Uso:  python3 tools/make_examples.py RUTA/AL/REPOSITORIO/rattle', 'Usage:  python3 tools/make_examples.py PATH/TO/REPOSITORY/rattle'),
    ('Los archivos se copian sin cambios, con sus cabeceras de copyright (Apache License 2.0).',
     'The files are copied unchanged, with their copyright headers (Apache License 2.0).'),
    ('# (carpeta en el IDE, carpeta en rattle/tests, archivos)', '# (folder in the IDE, folder in rattle/tests, files)'),
    ("('contratos', ", "('contracts', "),
    ("('hola', ", "('hello', "),
    ("('banco', ", "('bank', "),
    ("'Copyright 2026 Anthropic PBC. Archivos tomados sin cambios de https://github.com/anthropics/rattle (Apache License 2.0).'",
     "'Copyright 2026 Anthropic PBC. Files taken unchanged from https://github.com/anthropics/rattle (Apache License 2.0).'"),
    ('# Cada < va escapado para que el JSON se pueda incrustar en una página sin riesgo.', '# Every < is escaped so the JSON can be embedded in a page safely.'),
    ("print(f'{OUT}: {len(text)} bytes, {len(files)} archivos')", "print(f'{OUT}: {len(text)} bytes, {len(files)} files')"),
])

# ---------- tests: what they expect of the interface ----------

extend('tests/test_browser.mjs', [
    ('data-path="contratos/proofs/Lib.antt"', 'data-path="contracts/proofs/Lib.antt"'),
    (".includes('navegador')", ".includes('browser')"),
    ('/No está disponible|Buscando/', '/It is not available|Looking for/'),
    ('/dialecto Rust/', '/Rust dialect/'),
    ("check('editor commands in Spanish', /comentario/i", "check('editor commands in English', /comment/i"),
    ('// 19. Monaco in Spanish', '// 19. Monaco in English'),
    ('/guardar/.test(mineLabel', '/save/.test(mineLabel'),
])
extend('tests/test_desktop.mjs', [
    ('/App de escritorio/', '/Desktop app/'),
    ('/Abrir carpeta/', '/Open folder/'),
    ("'Terminó con código 1'", "'Exited with code 1'"),
    ('/Terminó con código/', '/Exited with code/', 3),
    ('`Módulo de Bazel: ${WS}`', '`Bazel module: ${WS}`'),
    ('.includes(`en ${WS}`)', '.includes(`in ${WS}`)'),
    ('✓ Terminó bien/', '✓ Finished successfully/'),
    ('/Terminó bien/g', '/Finished successfully/g'),
    ("'Archivo abierto: demo/src/main.rt'", "'Open file: demo/src/main.rt'"),
    ("'<funcion>'", "'<function>'"),
    ('/conectado/', '/connected/', 2),
    ('/Sin problemas/', '/No problems/'),
])
