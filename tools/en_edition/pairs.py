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

# Editing aids: completion, semantic colors, indentation, and the pinned specification note.
extend('js/analyze.js', [
    ('// rangos [inicio, fin) de los comentarios de bloque', '// [start, end) ranges of the block comments'),
    (' * Parámetros de una función a partir del texto entre sus paréntesis.', ' * The parameters of a function, from the text between its parentheses.'),
    ('// Un campo: `nombre: Tipo` al principio del cuerpo, tras una coma o tras `pub`.',
     '// A field: `name: Type` at the start of the body, after a comma or after `pub`.'),
    ('// Variantes: un nombre al principio del cuerpo, tras una coma o tras un atributo.',
     '// Variants: a name at the start of the body, after a comma or after an attribute.'),
])
extend('js/complete.js', [
    ('// Ayudas al escribir Rattle: autocompletado según el contexto, ayuda de parámetros con el contrato',
     '// Editing aids for Rattle: context-aware completion, parameter help showing the contract'),
    ('// de la función llamada, su contrato al pasar el cursor e «ir a la definición».',
     '// of the called function, its contract on hover, and "go to definition".'),
    ('// Todo sale de leer los archivos del espacio de trabajo; no hay compilador detrás.',
     '// Everything comes from reading the files of the workspace; there is no compiler behind it.'),
    ('// ---------- Índice del espacio de trabajo ----------', '// ---------- Workspace index ----------'),
    ('/* un archivo que no se deja leer no entra */ }', '/* a file that cannot be read stays out */ }'),
    ('/** Pone al día la entrada del archivo que se está editando y devuelve su documento. */',
     '/** Brings the entry of the file being edited up to date and returns its document. */'),
    ('// 1. specs.nombre: las definiciones de la carpeta specs/ del crate.', "// 1. specs.name: the definitions in the crate's specs/ folder."),
    ('// 2. types.Nombre: los tipos y constantes de este archivo.', '// 2. types.Name: the types and constants of this file.'),
    ('// 3. Dentro de una cláusula: lo que una cláusula puede nombrar.', '// 3. Inside a clause: what a clause can name.'),
    ('// 4. Dentro de un atributo.', '// 4. Inside an attribute.'),
    ('// 6. valor.nombre: campos y métodos conocidos.', '// 6. value.name: known fields and methods.'),
    ('// 7. En cualquier otro sitio del código.', '// 7. Anywhere else in the code.'),
    ('// ---------- Ayuda de parámetros ----------', '// ---------- Parameter help ----------'),
    ('/** Busca hacia atrás la llamada que rodea al cursor: { name, owner, method, argument }. */',
     '/** Searches backwards for the call around the cursor: { name, owner, method, argument }. */'),
    ('// ---------- Contrato al pasar el cursor e ir a la definición ----------', '// ---------- Contract on hover, and go to definition ----------'),
    ('// Dentro de una cláusula los nombres son de AnTT, no llamadas a funciones.', '// Inside a clause the names are AnTT names, not function calls.'),
    ('// `${store.id}|${ruta}` → { store, path, analysis }', '// `${store.id}|${path}` → { store, path, analysis }'),
    ('// `${store.id}|${carpeta del crate}` → { at, names }', '// `${store.id}|${crate folder}` → { at, names }'),
    ('/* ilegible: se salta */', '/* unreadable: skipped */'),
    ('// El archivo abierto, primero.', '// The open file first.'),
    ('// ---------- Definiciones de specs/ ----------', '// ---------- Definitions from specs/ ----------'),
    ('/* ilegible */', '/* unreadable */'),
    ('// ---------- Textos ----------', '// ---------- Texts ----------'),
    ('// ---------- Autocompletado ----------', '// ---------- Completion ----------'),
    ('// 5. Tipo::nombre: funciones asociadas y variantes.', '// 5. Type::name: associated functions and variants.'),
])
extend('index.html', [
    ('<strong>Sé explícito en lo que quieres demostrar.</strong> Si pides una lista ordenada pero no especificas que use los datos de la susodicha lista, te podría devolver una lista vacía como lista ordenada válida.',
     '<strong>Be explicit about what you want to prove.</strong> If you ask for a sorted list but do not specify that it must use the data of that same list, you could be handed an empty list as a valid sorted list.'),
])
extend('js/format.js', [
    ('// Sangría de un archivo .rt. Solo cambia los espacios al principio de cada línea: no parte líneas,',
     '// Indentation of a .rt file. It only changes the whitespace at the start of each line: it never splits lines,'),
    ('// no toca cadenas de varias líneas y mueve en bloque los comentarios y las cláusulas de varias líneas.',
     '// never touches multi-line strings, and moves multi-line comments and clauses as a block.'),
    ('/** Devuelve el texto con la sangría rehecha, a `size` espacios por nivel. */', '/** Returns the text re-indented, with `size` spaces per level. */'),
    ('// índice del primer token que empieza en la línea', '// index of the first token that starts on the line'),
    ('// -1 línea normal, -2 intocable, o la línea con la que se mueve en bloque', '// -1 ordinary line, -2 untouchable, or the line it moves together with'),
    ('// por cada paréntesis o llave abierto: el nivel de su línea, qué abre y si lleva texto detrás',
     '// for each open bracket: the level of its line, what it opens, and whether text follows it'),
    ('// tamaño de la pila al empezar la cabecera de una declaración, o -1', '// size of the stack when the header of a declaration starts, or -1'),
    ('// Deja la pila como la verá el siguiente token; `lvl` es el nivel de la línea `line` del token.',
     "// Leaves the stack as the next token will see it; `lvl` is the level of the token's line `line`."),
    ('// ¿Llega un `=>` antes de que acabe la sentencia? Así se reconoce lo que pertenece al patrón de una rama de `match`.',
     '// Does a `=>` arrive before the statement ends? That is how the pattern of a `match` arm is recognized.'),
    ('// Unas llaves tras un nombre con mayúscula son un patrón de struct, no el bloque de un `if`.',
     '// Braces after a capitalized name are a struct pattern, not the block of an `if`.'),
    ('// Un `|` al principio de línea separa alternativas de una rama; `||` y un `|` entre paréntesis continúan una expresión.',
     '// A `|` at the start of a line separates the alternatives of an arm; `||` and a `|` inside parentheses continue an expression.'),
    ('// Tokens de líneas que se mueven en bloque (el final de una cadena o de una cláusula larga).',
     '// Tokens of lines that move as a block (the end of a string or of a long clause).'),
    ('// Línea de comentario: va con el bloque en que está, o con las cláusulas si está en una cabecera.',
     '// A comment line: it goes with the block it is in, or with the clauses when it sits in a header.'),
    ('// Dentro de un paréntesis que lleva texto detrás en su línea, lo que sigue no añade otra sangría.',
     '// Inside a bracket followed by text on its own line, what comes next adds no further indentation.'),
    ('// La guarda `if` de una rama va un nivel dentro, y lo que abra esa línea se sangra desde la rama.',
     '// The `if` guard of an arm goes one level in, and whatever that line opens is indented from the arm.'),
    ('/* se alinea con lo que continúa */ }', '/* aligned with what it continues */ }'),
    ('// Una cadena de llamadas: a la altura de la línea anterior si esta ya era de la cadena o cerraba un paréntesis.',
     '// A call chain: level with the previous line when that line was already part of the chain or closed a bracket.'),
])
extend('js/lang-rattle.js', [
    ('// Tras una firma sin cuerpo, las cláusulas van un nivel dentro.', '// After a signature with no body, the clauses go one level in.'),
    ('// Un cierre, o la llave suelta que abre el cuerpo después de las cláusulas, vuelven un nivel atrás.',
     '// A closer, or the lone brace that opens the body after the clauses, goes back one level.'),
    ('/** Fragmentos y palabras clave: lo que se ofrece al escribir código cuando no hay un contexto más concreto. */',
     '/** Snippets and keywords: what is offered while writing code when no more specific context applies. */'),
    ('// Colores semánticos: parámetros, variables, campos, métodos, llamadas y clases de tipos.',
     '// Semantic colors: parameters, variables, fields, methods, calls and kinds of types.'),
    ('// «Dar formato al documento» rehace la sangría; no parte ni junta líneas.',
     '// "Format Document" redoes the indentation; it neither splits nor joins lines.'),
])
extend('js/semantic.js', [
    ('// Coloreado semántico de Rattle: distingue parámetros, variables locales, campos, métodos,',
     '// Semantic coloring for Rattle: it tells apart parameters, local variables, fields, methods,'),
    ('// llamadas y clases de tipos. Se guía por la forma del código, sin compilador, así que es una',
     '// calls and kinds of types. It goes by the shape of the code, with no compiler, so it is a'),
    ('// buena aproximación y no una verdad: donde duda, no colorea.', '// good approximation and not the truth: where it is unsure, it applies no color.'),
    ('// Tras uno de estos, un `|` abre los parámetros de una clausura en vez de ser un «o».',
     '// After one of these, a `|` opens the parameters of a closure instead of being an "or".'),
    (' *  - `tokens`: [{ s, e, type }] para colorear, en orden;', ' *  - `tokens`: [{ s, e, type }] to color, in order;'),
    (' *  - `fns`: los ámbitos de función, con sus parámetros y variables locales, para el autocompletado;',
     ' *  - `fns`: the function scopes, with their parameters and local variables, for completion;'),
    (' *  - `sc`: el lector, para pasar de posición a línea y columna.', ' *  - `sc`: the scanner, to turn an offset into a line and a column.'),
    ('// { depth, scope } de las funciones cuyo cuerpo está abierto', '// { depth, scope } of the functions whose body is open'),
    ('/** Nombres entre `<` y `>` a partir de `at` (que apunta al `<`). Devuelve el índice del `>` que cierra. */',
     '/** Names between `<` and `>` starting at `at` (which points at the `<`). Returns the index of the closing `>`. */'),
    ('   * Declara los nombres de un patrón desde `from` hasta donde `stop(token)` diga, o hasta el cierre',
     '   * Declares the names of a pattern from `from` up to where `stop(token)` says, or up to the closer'),
    ('   * de un paréntesis que el patrón no abrió. Devuelve el índice donde paró.',
     '   * of a bracket the pattern did not open. Returns the index where it stopped.'),
    ('/** Colorea, dentro de un texto AnTT, los nombres que vienen del código: parámetros, locales o campos. */',
     '/** Colors, inside an AnTT text, the names that come from the code: parameters, locals or fields. */'),
    ('/** Índice donde empieza el patrón de la rama cuyo `=>` está en `arrow`. */', '/** Index where the pattern of the arm whose `=>` is at `arrow` starts. */'),
    ('// era un bloque: la rama empieza después', '// it was a block: the arm starts after it'),
    ('// Un atributo: lo colorea el resaltado normal.', '// An attribute: the regular highlighting colors it.'),
    ('// Parámetros de una clausura.', '// Parameters of a closure.'),
    ('// Los nombres de los parámetros; sus tipos los clasifica el recorrido general.',
     '// The names of the parameters; the general pass classifies their types.'),
    ('// Declaraciones de campos y de variantes.', '// Declarations of fields and of variants.'),
    ('// campo en un literal de struct', '// a field in a struct literal'),
    ('/* lo colorea el resaltado normal */ }', '/* the regular highlighting colors it */ }'),
    ('/** Los datos que pide Monaco: cinco números por token, con línea y columna relativas al anterior. */',
     '/** The data Monaco asks for: five numbers per token, with line and column relative to the previous one. */'),
    ('/** Parámetros y variables locales de la función que contiene `offset`. */',
     '/** Parameters and local variables of the function that contains `offset`. */'),
    (' * Recorre el archivo y devuelve:', ' * Walks the file and returns:'),
])
extend('js/theme.js', [
    ('// Tokens semánticos: quién es cada nombre.', '// Semantic tokens: what each name is.'),
])
extend('js/tokens.js', [
    ('// Lista plana de tokens de un archivo .rt, con cada texto AnTT entre llaves como un solo token `antt`.',
     '// Flat list of the tokens of a .rt file, with each braced AnTT text as a single `antt` token.'),
    ('// La usan el coloreado semántico y la sangría, que necesitan posiciones y no solo la forma del archivo.',
     '// Semantic coloring and indentation use it: they need positions, not just the shape of the file.'),
    ('// profundidad de llaves a la que se abrió la cabecera de una `fn`, o -1', '// depth of braces at which the header of a `fn` was opened, or -1'),
])
extend('tests/test_browser.mjs', [
    ('// 20. La nota fija del panel de contratos', '// 20. The pinned note of the contracts panel'),
    ('// 21. Colores semánticos: cada clase de nombre con el suyo', '// 21. Semantic colors: each kind of name with its own'),
    ('// 22. Autocompletado según el contexto', '// 22. Context-aware completion'),
    ('// 23. Ayuda de parámetros con el contrato de la función llamada', '// 23. Parameter help with the contract of the called function'),
    ('// 24. Ir a la definición', '// 24. Go to definition'),
    ('// 25. Dar formato rehace la sangría', '// 25. Formatting redoes the indentation'),
    ('// 26. Sangría al escribir: cláusulas dentro, la llave del cuerpo fuera', '// 26. Indentation while typing: clauses in, the body brace out'),
    ('// Con pausas, como escribe una persona: el editor sangra cuando ya ha leído la línea.',
     '// With pauses, the way a person types: the editor indents once it has read the line.'),
    ('/Sé explícito/', '/Be explicit/'),
    ('/^fn con contrato/', '/^fn with contract/'),
    ('/campo de Tally|Tally/', '/field of Tally|Tally/'),
    ('/Promete/.test(hints)', '/Promises/.test(hints)'),
])
extend('tests/test_format.mjs', [
    ('// Mide la sangría automática contra el propio código de Rattle, que ya viene formateado:',
     "// Measures automatic indentation against Rattle's own code, which is already formatted:"),
    ('// cuantas menos líneas cambie, mejor sigue el estilo oficial.', '// the fewer lines it changes, the better it follows the official style.'),
    ('// Uso: node test_format.mjs RUTA/A/rattle/rattle', '// Usage: node test_format.mjs PATH/TO/rattle/rattle'),
])

# The function-level debugger.
extend('js/debug.js', [
    ('// Depurador por funciones, sobre gdb. Rattle guarda en el ejecutable los nombres de las funciones,',
     '// Function-level debugger, on top of gdb. Rattle keeps the names of functions in the executable,'),
    ('// pero no las líneas ni las variables: aquí se para al entrar en una función y se enseñan',
     '// but not lines or variables: here execution stops on entering a function, and what is shown'),
    ('// los registros, el código máquina y la salida del programa.', '// is the registers, the machine code and the output of the program.'),
    ('// la depuración en marcha', '// the debugging session in progress'),
    ('/** Las paradas del espacio de trabajo abierto: [{ path, qual, name, owner }]. */',
     '/** The breakpoints of the open workspace: [{ path, qual, name, owner }]. */'),
    ('// ---------- Sesión ----------', '// ---------- Session ----------'),
    ('// parada → dónde quedó puesta en el ejecutable', '// breakpoint → where it was set in the executable'),
    ('// dirección de entrada → símbolo', '// entry address → symbol'),
    ('// Se arranca hasta la primera instrucción: ahí las direcciones ya son las definitivas.',
     '// The program is started up to its first instruction: from there on the addresses are final.'),
    ('/** Dónde está en el código la función de un símbolo: { path, line, qual } o null. */',
     '/** Where the function of a symbol is in the code: { path, line, qual } or null. */'),
    ('// Recién entrada la función, lo que hay en la cima de la pila es adónde vuelve: así se sabe quién la llamó.',
     '// Right after entering the function, the top of the stack holds where it returns to: that tells who called it.'),
    ('/** La fila de controles: qué depurar cuando está en reposo, y cómo avanzar durante una depuración. */',
     '/** The row of controls: what to debug when idle, and how to move forward during a session. */'),
    ('/* no es un número */ }', '/* not a number */ }'),
    ('// Si se está escribiendo la ruta o los argumentos, la fila de controles se queda como está.',
     '// While the path or the arguments are being typed, the row of controls stays as it is.'),
    ('/** Al abrir la pestaña, el panel crece lo justo para que quepan los registros. */',
     '/** When the tab opens, the panel grows just enough for the registers to fit. */'),
    ('// ---------- Paradas ----------', '// ---------- Breakpoints ----------'),
    ('// ---------- Vista ----------', '// ---------- View ----------'),
])
extend('js/gdbmi.js', [
    ('// Conversación con gdb por su interfaz para máquinas (gdb/MI) y emparejado de funciones con símbolos.',
     '// Talking to gdb through its machine interface (gdb/MI), and matching functions with symbols.'),
    ('// Sin interfaz: lo usan el depurador del IDE y las pruebas.', '// No user interface here: the debugger of the IDE and the tests use it.'),
    ('/** Lee un valor de gdb/MI en `text[i]`: "cadena", {tupla} o [lista]. Devuelve [valor, índice siguiente]. */',
     '/** Reads a gdb/MI value at `text[i]`: "string", {tuple} or [list]. Returns [value, next index]. */'),
    (' * Una línea de la salida de gdb. Devuelve null si no es suya (entonces es salida del programa), o',
     " * One line of gdb's output. Returns null when it is not gdb's (then it is program output), or"),
    (" *  { kind: '~' | '@' | '&', text }               para texto de consola, del programa o de registro,",
     " *  { kind: '~' | '@' | '&', text }               for console, program or log text,"),
    (" *  { kind: 'prompt' }                            para el `(gdb)` que cierra cada respuesta.",
     " *  { kind: 'prompt' }                            for the `(gdb)` that closes each reply."),
    ('// Un aviso de gdb pegado detrás de texto del programa que no acabó en salto de línea.',
     '// A gdb record glued behind program text that did not end in a newline.'),
    (' * Un gdb en marcha. `child` es el proceso (con stdin, stdout y stderr); `on` recibe:',
     ' * A running gdb. `child` is the process (with stdin, stdout and stderr); `on` receives:'),
    (' *  output(texto) con lo que escribe el programa, stopped(datos), running(), notify(clase, datos) y closed(motivo).',
     ' *  output(text) with what the program writes, stopped(data), running(), notify(class, data) and closed(reason).'),
    ('// Lo que el programa escribe sin salto de línea (una pregunta, por ejemplo) no se queda esperando.',
     '// What the program writes without a newline (a prompt, for example) is not left waiting.'),
    ("/** Envía una orden y espera su respuesta: { cls: 'done' | 'running' | 'error' | 'exit', data, console }. */",
     "/** Sends a command and waits for its reply: { cls: 'done' | 'running' | 'error' | 'exit', data, console }. */"),
    ('/** La próxima parada del programa, que entonces no pasa por `on.stopped`. Hay que pedirla antes de reanudar. */',
     '/** The next stop of the program, which then does not go through `on.stopped`. Ask for it before resuming. */'),
    ('// ---------- Símbolos ----------', '// ---------- Symbols ----------'),
    ('/** Las funciones que lista `info functions`: [{ address (BigInt), name }]. */',
     '/** The functions listed by `info functions`: [{ address (BigInt), name }]. */'),
    ('/** Parte un nombre por `::`, sin entrar en lo que va entre `<` y `>`. */', '/** Splits a name on `::`, without entering what sits between `<` and `>`. */'),
    ("/** Nombre y tipo dueño que dice un símbolo: `demo::Bank::open` → { name: 'open', owner: 'Bank' }. */",
     "/** The name and owner type a symbol states: `demo::Bank::open` → { name: 'open', owner: 'Bank' }. */"),
    (' * Cuánto se parece un símbolo a una función del código ({ name, owner }): 0 si no es ella.',
     ' * How closely a symbol resembles a function of the code ({ name, owner }): 0 when it is not that function.'),
    (' * Rattle no documenta la forma exacta de sus nombres, así que se compara por segmentos:',
     ' * Rattle does not document the exact shape of its names, so the comparison goes by segments:'),
    (' * el último ha de ser el nombre, y el anterior el tipo si la función es de un `impl`.',
     ' * the last one must be the name, and the one before it the type when the function belongs to an `impl`.'),
    ('/** Los símbolos que mejor casan con una función, o [] si ninguno. */', '/** The symbols that best match a function, or [] when none does. */'),
    ('/** El código de salida que da gdb/MI, que viene en octal. */', '/** The exit code as gdb/MI gives it, which is in octal. */'),
    ('// Algo inesperado: hasta la siguiente coma o cierre.', '// Something unexpected: up to the next comma or closer.'),
    (" *  { kind: '^' | '*' | '=', token, cls, data }  para resultados y avisos,",
     " *  { kind: '^' | '*' | '=', token, cls, data }  for results and async records,"),
])
extend('tests/test_browser.mjs', [
    ('// 27. El depurador en el navegador: se marcan paradas, pero depurar pide la app de escritorio',
     '// 27. The debugger in the browser: breakpoints can be marked, but debugging asks for the desktop app'),
    ('/app de escritorio/.test(dbg.text)', '/desktop app/.test(dbg.text)'),
    ('/no las líneas ni las variables/', '/not lines or variables/'),
])
extend('tests/test_debug.mjs', [
    ('// El depurador, contra un gdb de verdad y un programa de ensayo con la forma de un ejecutable de Rattle:',
     '// The debugger, against a real gdb and a stand-in program shaped like a Rattle executable:'),
    ('// funciones con nombres como `demo::doble` y ninguna tabla de líneas. La parte de gdb necesita gdb, gcc y objcopy.',
     '// functions with names such as `demo::double` and no line tables. The gdb part needs gdb, gcc and objcopy.'),
    ('// 1. Lo que dice gdb', '// 1. What gdb says'),
    ('// 2. Símbolos y funciones', '// 2. Symbols and functions'),
    ('// 3. En la app, con gdb', '// 3. In the app, with gdb'),
    ('// El programa de ensayo: sin información de depuración y con los nombres que tendría el crate `demo`.',
     '// The stand-in program: no debug information, and the names the `demo` crate would have.'),
    ('// 3a. La pestaña, la nota y el ejecutable propuesto', '// 3a. The tab, the note and the suggested executable'),
    ('// 3b. Paradas: un clic en el margen y F9', '// 3b. Breakpoints: a click in the margin, and F9'),
    ('// 3c. Depurar: para al entrar en main', '// 3c. Debug: it stops on entering main'),
    ('// 3d. Continuar hasta doble, con su argumento en un registro', '// 3d. Continue to double, with its argument in a register'),
    ('// 3e. Hasta que vuelva: el resultado queda en rax', '// 3e. Until it returns: the result ends up in rax'),
    ('// 3f. Un paso de una instrucción', '// 3f. One step of one instruction'),
    ('// 3g. Hasta el final: salida del programa y código', '// 3g. To the end: program output and exit code'),
    ('// 3h. Una función que no está en el ejecutable', '// 3h. A function that is not in the executable'),
    ('// 3i. Pausar un programa que no acaba', '// 3i. Pausing a program that never ends'),
    ('// 3j. Un ejecutable que no existe', '// 3j. An executable that does not exist'),
    ('demo::doble', 'demo::double', 5),
    ('Parado al entrar en demo::', 'Stopped on entering demo::', 4),
    ('Volvió de demo::', 'Returned from demo::', 2),
    ('Parado en demo::main', 'Stopped in demo::main', 2),
    ('/no las líneas ni las variables/', '/not lines or variables/'),
    ('/Sin depurar/', '/Not debugging/'),
    ('/La llamó main/', '/Called by main/'),
    ('/La llamó demo::main/', '/Called by demo::main/'),
    ('/El programa terminó/', '/The program exited/'),
    ('/terminó bien/', '/exited normally/'),
    ('Depuración detenida', 'Debugging stopped', 3),
    ('/en marcha/', '/is running/'),
    ('Señal SIGINT', 'Signal SIGINT', 2),
    ('No encuentro el ejecutable', 'I cannot find the executable', 2),
    ('/Demostrar/', '/Prove/'),
    ("'pub fn doble'", "'pub fn double'"),
    ("['doble', 'main']", "['double', 'main']"),
    ('fantasma', 'phantom', 2),
])
extend('css/app.css', [
    ('/* ---------- Depurador ---------- */', '/* ---------- Debugger ---------- */'),
])
extend('js/debug.js', [
    ('// Con el programa en marcha, gdb no puede tocar sus paradas: se ponen al día en cuanto pare.',
     '// While the program runs, gdb cannot touch its breakpoints: they are brought up to date as soon as it stops.'),
    ('/** Deja en gdb las mismas paradas que hay marcadas: quita las que sobran y pone las que faltan. */',
     '/** Leaves gdb with the same breakpoints that are marked: removes the extra ones and sets the missing ones. */'),
])

# Find and replace, "New project", explained errors and the setup wizard.
extend('js/bottom.js', [
    ('// errores de compilación con la explicación abierta', '// build errors whose explanation is open'),
    ('// Tras cada compilación se abre sola la explicación del primer error.', '// After each build the explanation of the first error opens by itself.'),
])
extend('js/build.js', [
    ('// Las notas y ayudas que el compilador añade debajo, hasta el siguiente error.', '// The notes and hints the compiler adds below, up to the next error.'),
])
extend('js/claude.js', [
    ('/** Abre la pestaña de Claude y hace la pregunta. Si el asistente no está, lo dice. */',
     '/** Opens the Claude tab and asks the question. If the assistant is not there, it says so. */'),
])
extend('js/errors-table.js', [
    ('// La tabla oficial de mensajes de Rattle (skills/rattle/references/errors.md de su repositorio, Apache-2.0):',
     "// Rattle's official table of messages (skills/rattle/references/errors.md in its repository, Apache-2.0):"),
    ('// qué se ve, por qué pasa y qué escribir. «Abierto» quiere decir un objetivo que la táctica por defecto deja',
     '// what is seen, why it happens and what to write. "Open" means a goal that the default tactic leaves'),
    ('// sin demostrar. Lo más frecuente va primero. `match` son expresiones que reconocen la fila en la salida del',
     "// unproved. The most common come first. `match` holds expressions that recognize the row in the compiler's"),
    ('// compilador, una vez quitados los acentos graves.', '// output, once the backticks are removed.'),
])
extend('js/explain.js', [
    ('// Errores explicados: cruza cada error de compilación con la tabla oficial de mensajes de Rattle',
     "// Explained errors: matches each build error against Rattle's official table of messages"),
    ('// y enseña la causa y lo que hay que escribir. Lo que la tabla no cubre se le puede preguntar a Claude.',
     '// and shows the cause and what to write. What the table does not cover can be put to Claude.'),
    ('/** Las filas de la tabla que reconocen este texto, la mejor primero: [{ row, index, score }]. */',
     '/** The rows of the table that recognize this text, best first: [{ row, index, score }]. */'),
    ('/** Las filas donde aparecen todas las palabras de la consulta, en lo que se ve, la causa o lo que hay que escribir. */',
     '/** The rows where every word of the query appears, in what is seen, the cause or what to write. */'),
    ('/** Todo lo que el compilador dijo de un problema: el mensaje y sus notas. */',
     '/** Everything the compiler said about a problem: the message and its notes. */'),
    ('/** Texto con `código` entre acentos graves, como nodos. */', '/** Text with `code` between backticks, as nodes. */'),
    ('/** El cuadro que se abre bajo un error de compilación en el panel de Problemas. */',
     '/** The box that opens under a build error in the Problems panel. */'),
    ('/** ¿Hay una fila de la tabla para este problema? */', '/** Is there a row of the table for this problem? */'),
    ('/** La tabla entera, con un buscador. */', '/** The whole table, with a search box. */'),
])
extend('js/project.js', [
    ('// «Nuevo proyecto»: crea un crate entero a partir de una plantilla que sigue los ejemplos oficiales de Rattle',
     '// "New project": creates a whole crate from a template that follows Rattle\'s official examples'),
    ('// (rattle/tests/programs/separate/a para el contrato y su prueba, rattle/tests/outside para el módulo de Bazel).',
     '// (rattle/tests/programs/separate/a for the contract and its proof, rattle/tests/outside for the Bazel module).'),
    (' * Los archivos de un crate nuevo: [{ path, text }], con rutas relativas a la carpeta de trabajo.',
     ' * The files of a new crate: [{ path, text }], with paths relative to the workspace folder.'),
    (" *  kind: 'binary' | 'library'; proofs: con contrato y prueba, o dialecto Rust sin pruebas;",
     " *  kind: 'binary' | 'library'; proofs: with a contract and its proof, or the Rust dialect without proofs;"),
    (' *  inRattle: el crate va dentro del propio repositorio de Rattle; module: { rattlePath, bazelVersion } para crear también el módulo.',
     " *  inRattle: the crate goes inside Rattle's own repository; module: { rattlePath, bazelVersion } to create the module too."),
    ('/** Qué hay en la raíz de la carpeta abierta: { hasModule, inRattle }. */', '/** What sits at the root of the open folder: { hasModule, inRattle }. */'),
    ('/* ilegible: se toma como un módulo cualquiera */ }', '/* unreadable: taken as any other module */ }'),
    ('// La versión de Bazel que pide Rattle, para que Bazelisk use la misma.',
     '// The version of Bazel that Rattle asks for, so that Bazelisk uses the same one.'),
    ('/* no está o no es una ruta de este sistema: se deja sin fijar */ }', '/* missing, or not a path of this system: left unpinned */ }'),
])
extend('js/search.js', [
    ('// Buscar y reemplazar en todos los archivos del espacio de trabajo, esté en memoria o en disco.',
     '// Find and replace across all the files of the workspace, whether it lives in memory or on disk.'),
    ('/** La expresión que busca lo pedido, o un Error si la expresión regular no es válida. Devuelve null sin consulta. */',
     '/** The expression that finds what was asked, or an Error when the regular expression is not valid. Returns null without a query. */'),
    ('/** Las apariciones en un texto: [{ line, col, length, text, at }], con `at` la posición dentro de la línea mostrada. */',
     '/** The occurrences in a text: [{ line, col, length, text, at }], with `at` the position inside the line shown. */'),
    ('// Una ventana de la línea que empieza poco antes de lo encontrado, en un principio de palabra.',
     '// A window of the line that starts shortly before the match, at the start of a word.'),
    ('/** El texto con cada aparición reemplazada y cuántas eran. Con expresión regular valen `$1`, `$2`…; sin ella el reemplazo es literal. */',
     '/** The text with every occurrence replaced, and how many there were. With a regular expression `$1`, `$2`… work; without one the replacement is literal. */'),
    ('// ---------- Búsqueda ----------', '// ---------- Search ----------'),
    ('// En un archivo abierto el cambio se puede deshacer con Ctrl+Z, y queda sin guardar.',
     '// In an open file the change can be undone with Ctrl+Z, and it is left unsaved.'),
    ('/** Abre la vista con lo que haya seleccionado en el editor. */', '/** Opens the view with whatever is selected in the editor. */'),
    ('// ---------- Texto ----------', '// ---------- Text ----------'),
    ('// ---------- Vista ----------', '// ---------- View ----------'),
])
extend('js/setup.js', [
    ('// Asistente de instalación: comprueba qué falta para compilar Rattle y ejecuta cada paso con un botón.',
     '// Setup wizard: checks what is missing to build Rattle and runs each step with a button.'),
    ('// Los pasos son los del README de Rattle: Linux x86-64, gcc, Bazelisk como `bazel`, rustup, clonar y ./bootstrap.sh.',
     "// The steps are those of Rattle's README: x86-64 Linux, gcc, Bazelisk as `bazel`, rustup, clone and ./bootstrap.sh."),
    ('// Donde dejan sus programas Bazelisk (instalado aquí) y rustup.', '// Where Bazelisk (installed here) and rustup leave their programs.'),
    ('/** Una carpeta escrita como `~/rattle`, lista para una orden de shell: `"$HOME"/\'rattle\'`. */',
     '/** A folder written as `~/rattle`, ready for a shell command: `"$HOME"/\'rattle\'`. */'),
    ('/** La orden que mira, de una vez, todo lo que el asistente necesita saber. Escribe líneas `clave=valor`. */',
     '/** The command that looks, in one go, at everything the wizard needs to know. It prints `key=value` lines. */'),
    ('/** Lo que dijo la comprobación, ya en números y nombres. */', '/** What the check said, already as numbers and names. */'),
    (' * Los pasos, con su estado y lo que se puede hacer en cada uno.', ' * The steps, with their state and what can be done in each.'),
    (" *  action: { label, command, mode } con mode 'run' (se ejecuta aquí), 'terminal' (pide contraseña: va a la terminal) o 'background'.",
     " *  action: { label, command, mode } with mode 'run' (it runs here), 'terminal' (it asks for a password: it goes to the terminal) or 'background'."),
    ('// la última comprobación', '// the last check'),
    ('// { id, child } del paso en marcha', '// { id, child } of the running step'),
    ('// el proceso que sigue bootstrap.log', '// the process that follows bootstrap.log'),
    ('// el cuerpo del diálogo, si está abierto', '// the body of the dialog, when it is open'),
    ('/** Guarda dónde quedó Rattle, para «Nuevo proyecto» y para abrir su carpeta. */',
     '/** Remembers where Rattle ended up, for "New project" and for opening its folder. */'),
    ('/** Sigue bootstrap.log mientras la compilación esté viva. */', '/** Follows bootstrap.log while the build is alive. */'),
    ('/** Vigila la compilación larga aunque el asistente esté cerrado, y avisa al terminar. */',
     '/** Watches the long build even when the wizard is closed, and tells you when it ends. */'),
    ('// El aviso del final necesita permiso, y hay que pedirlo ahora que la persona ha pulsado.',
     '// The final notification needs permission, and it has to be asked now that the person has clicked.'),
    ('// Si se dejó una compilación en marcha, se vuelve a vigilar sin preguntar nada.',
     '// If a build was left running, it is watched again without asking anything.'),
    (" *  state: 'ok' | 'todo' | 'bad' | 'running' | 'wait' (depende de uno anterior).",
     " *  state: 'ok' | 'todo' | 'bad' | 'running' | 'wait' (it depends on an earlier one)."),
    ('// ---------- Estado ----------', '// ---------- State ----------'),
    ('// ---------- Vista ----------', '// ---------- View ----------'),
])
extend('js/terminal.js', [
    ('/** Escribe texto en el indicador de la terminal, sin pulsar Intro. Devuelve si había terminal. */',
     '/** Types text at the terminal prompt, without pressing Enter. Returns whether there was a terminal. */'),
])
extend('tests/test_workflow.mjs', [
    ('// Las ayudas de uso: buscar y reemplazar en los archivos, «Nuevo proyecto», errores explicados y asistente de instalación.',
     '// The usability aids: find and replace in files, "New project", explained errors and the setup wizard.'),
    ('// 2. Nuevo proyecto: los archivos de la plantilla', "// 2. New project: the template's files"),
    ('// 3. Errores explicados: la tabla oficial de mensajes', '// 3. Explained errors: the official table of messages'),
    ('// 4. Asistente de instalación: qué se comprueba y qué pasos salen', '// 4. Setup wizard: what is checked and which steps come out'),
    ('// 5. En el navegador, sobre los ejemplos', '// 5. In the browser, over the examples'),
    ('// 5a. Ctrl+Mayús+F busca en todos los archivos', '// 5a. Ctrl+Shift+F searches every file'),
    ('// 5b. Opciones y expresión regular', '// 5b. Options and regular expression'),
    ('// 5c. Reemplazar en un archivo abierto y en otro cerrado', '// 5c. Replace in an open file and in a closed one'),
    ('// 5e. La tabla de mensajes, con su buscador', '// 5e. The table of messages, with its search box'),
    ('// 5f. El asistente en el navegador: los pasos y sus órdenes, sin ejecutar nada',
     '// 5f. The wizard in the browser: the steps and their commands, running nothing'),
    ('// 6. En la app de escritorio simulada', '// 6. In the simulated desktop app'),
    ('// 6a. El asistente instala cada cosa: aquí con un curl y un git de mentira, y en una carpeta personal de pruebas',
     '// 6a. The wizard installs each piece: here with a fake curl and a fake git, and in a throwaway home folder'),
    ('// 6b. Nuevo proyecto en una carpeta del disco que aún no es un módulo de Bazel', '// 6b. New project in a folder on disk that is not a Bazel module yet'),
    ('// 6c. Un error de compilación, explicado', '// 6c. A build error, explained'),
    ('// Un error que la tabla no recoge', '// An error the table does not cover'),
    ('// 1. Buscar: el texto', '// 1. Search: the text'),
    ('// 5d. Nuevo proyecto desde el explorador', '// 5d. New project from the explorer'),
    ('/resultado/', '/result/'),
    ('/^\\d+ resultados en \\d+ archivos$/', '/^\\d+ results in \\d+ files$/'),
    ('/no es válida/', '/is not valid/'),
    ('/Nada coincide/', '/Nothing matches/'),
    ('/minúsculas/', '/lowercase/'),
    ('/^36 filas/', '/^36 rows/'),
    ('/de 36 filas/', '/of 36 rows/'),
    ('/Instalado como app/', '/Installed as an app/'),
    ('/Compilando: lleva/', '/Building: /'),
    ('/El compilador de Rattle está listo/', "/Rattle's compiler is ready/"),
    ('/está listo/', '/is ready/'),
    ('/Todo listo/', '/All set/'),
    ('/no recoge este error/', '/does not cover this error/'),
    ('${before.count} apariciones', '${before.count} occurrences'),
    ('mayor', 'bigger', 3),
    ("'proyectos'", "'projects'", 3),
    ("'/opt/mi rattle/'", "'/opt/my rattle/'"),
    ("`'/opt/mi rattle'`", "`'/opt/my rattle'`"),
    ("'Mi Crate'", "'My Crate'"),
    ("'fn uno() fn dos()'", "'fn one() fn two()'"),
    ("'pub fn uno_v2() pub fn dos_v2()'", "'pub fn one_v2() pub fn two_v2()'"),
])
extend('css/app.css', [
    ('/* ---------- Buscar en archivos ---------- */', '/* ---------- Search in files ---------- */'),
    ('/* ---------- Nuevo proyecto ---------- */', '/* ---------- New project ---------- */'),
    ('/* ---------- Errores explicados ---------- */', '/* ---------- Explained errors ---------- */'),
    ('/* ---------- Asistente de instalación ---------- */', '/* ---------- Setup wizard ---------- */'),
])
extend('tests/fixtures/setupbin/curl', [
    ('# curl de mentira para probar el asistente de instalación: no toca la red.', '# Fake curl for testing the setup wizard: it does not touch the network.'),
])
extend('tests/fixtures/setupbin/git', [
    ('# git de mentira: «clona» un Rattle diminuto cuyo bootstrap tarda dos segundos.',
     '# Fake git: it "clones" a tiny Rattle whose bootstrap takes two seconds.'),
])
extend('tests/test_workflow.mjs', [("text: '    // FALLA' }", "text: '    // FAILS' }")])
extend('js/explain.js', [
    ('// Primero las filas donde la frase está en lo que se ve, que es lo que la persona tiene delante.',
     '// First the rows where the phrase is in what is seen, which is what the person has in front of them.'),
])
