# Rattle IDE

*Edición original en castellano. Hay una copia completa en inglés en [`en/`](en/README.md) · English edition in [`en/`](en/README.md).*

Un entorno de desarrollo para [Rattle](https://github.com/anthropics/rattle), el lenguaje verificado parecido a Rust, y para AnTT, el lenguaje en que se escriben sus contratos y pruebas. La interfaz está en español y sigue el estilo de Aoratos: tarjetas verdes sobre fondo oscuro.

![Rattle IDE con un archivo .rt abierto y el panel de contratos](docs/captura.png)

## Qué hace

- **Editor** con resaltado de Rattle (`.rt`) y AnTT (`.antt`). Los contratos (`requires`, `ensures`, `ghost`…) van destacados y lo que hay entre sus llaves se colorea como AnTT.
- **Símbolos**: escribe `\equiv` y sale `≡`; `\to` da `→`, `\lam` da `λ`. También hay una barra de símbolos.
- **Panel de contratos**: una tesela por función según lo que promete: total, con contrato, con `unsafe` o sin contrato. Al mover el cursor muestra las cláusulas de la función y qué significa cada una.
- **Autocompletado según dónde estés**: tras `specs.` ofrece las definiciones de tu carpeta `specs/`; dentro de una cláusula, `result` y los parámetros; tras `Tipo::` o un punto, funciones, variantes, campos y métodos. Al abrir el paréntesis de una llamada enseña la firma de la función y su contrato, que es lo que tendrás que demostrar. `F12` lleva a la definición.
- **Un color por clase de nombre**: parámetros, variables, campos, métodos, llamadas, tipos y variantes se distinguen a la vista. Una variable `mut` va subrayada.
- **Sangría automática**: al escribir, las cláusulas entran un nivel y la llave del cuerpo vuelve a su sitio. «Dar formato» (`Mayús+Alt+F`) rehace la sangría del archivo sin partir ni juntar líneas.
- **Una nota siempre a la vista**, arriba a la derecha, con el consejo que más errores ahorra: sé explícito en lo que quieres demostrar.
- **Ayudas**: explicaciones al pasar el cursor, una guía resumida de Rattle, fragmentos de código, esquema del archivo y avisos de llaves o cadenas sin cerrar.
- **Buscar y reemplazar en todos los archivos** (`Ctrl+Mayús+F`), con mayúsculas, palabra completa y expresiones regulares.
- **«Nuevo proyecto»**: crea un crate entero a partir de una plantilla, con `BUILD.bazel`, un contrato, su definición en `specs/` y su prueba en `proofs/`, con la táctica por defecto ya puesta. También hay una plantilla sin pruebas, en el dialecto Rust.
- **Errores explicados**: cada error de compilación se cruza con la tabla oficial de mensajes de Rattle y enseña la causa y lo que hay que escribir. La tabla entera se puede consultar con un buscador, y lo que no recoge se le puede preguntar a Claude.
- **Ejemplos** reales del repositorio de Rattle, listos para abrir.
- **Claude**: una pestaña para preguntar sobre el archivo abierto, con la guía oficial como contexto.

Instalado como app de escritorio, además:

- Abre y guarda **carpetas del disco**.
- **Asistente de instalación**: comprueba la máquina y lo que falta (gcc, Bazelisk, rustup, el código de Rattle), instala cada cosa con un botón, lanza `./bootstrap.sh` en segundo plano y avisa con una notificación cuando termina.
- **Compila** con Bazel, muestra la salida y lleva cada error a su línea. En Windows lanza las órdenes dentro de WSL.
- Trae una **terminal**.
- **Depura por funciones** con `gdb`: marcas una función en el margen (o con `F9`), y el programa se detiene al entrar en ella. Enseña quién la llamó, los registros, el código máquina y la salida del programa, y sabe seguir hasta que la función vuelve. No hay paso por líneas ni variables, porque Rattle no las guarda en el ejecutable.
- Conecta con **`antt lsp`**, el servidor de lenguaje de AnTT: errores en vivo, tipos al pasar el cursor, ir a la definición y formato.

## Usarlo

### En el navegador

Es una página estática, sin paso de compilación. Desde la raíz del repositorio:

```sh
python3 -m http.server 8000
```

y abre <http://localhost:8000>. En este modo se editan los ejemplos y los archivos que elijas, y los cambios se guardan en el navegador.

Necesita conexión: el editor (Monaco), la terminal (xterm.js) y las fuentes se cargan de jsDelivr y Google Fonts.

### Como app de escritorio

Está pensado para publicarse como artefacto de Claude e instalarse desde la app de escritorio de Claude con «Instalar como app». El artefacto declara estas capacidades:

| Capacidad | Para qué |
|---|---|
| `desktop` (permiso `full-access`) | Archivos, procesos, terminal, icono y ventana propios |
| `sample` | La pestaña de Claude |
| `downloads` | Descargar un archivo en el modo navegador |
| `ui` (`claims: "all"`) | Que la app ocupe toda la ventana |

Fuera de esa ventana, la página funciona en modo navegador.

## Compilar Rattle

El IDE no incluye el compilador. Rattle solo compila en Linux x86-64 (en Windows, dentro de WSL 2), y construirlo desde el código tarda de 4 a 6 horas con 12 núcleos y 32 GiB de memoria. La vista «Compilar y herramientas» comprueba qué falta y da las órdenes.

## Cómo está hecho

Módulos de JavaScript sin empaquetar, cargados desde `index.html`.

| Archivo | Contiene |
|---|---|
| `js/main.js` | Arranque, editor, pestañas, guardado, atajos y disposición |
| `js/analyze.js` | Lectura de un `.rt`: funciones, cláusulas, tipos y fallos de escritura |
| `js/lang-rattle.js`, `js/lang-antt.js` | Resaltado, símbolos, ayudas y fragmentos |
| `js/tokens.js`, `js/semantic.js` | Lista de tokens y color de cada nombre según lo que es |
| `js/format.js` | Sangría de un `.rt` |
| `js/complete.js` | Autocompletado, ayuda de parámetros con contrato e ir a la definición |
| `js/contracts.js` | Panel de contratos y esquema |
| `js/explorer.js` | Árbol de archivos, selector de carpetas y búsqueda de archivos |
| `js/search.js` | Buscar y reemplazar en todos los archivos |
| `js/project.js` | «Nuevo proyecto»: las plantillas de un crate |
| `js/explain.js`, `js/errors-table.js` | Errores explicados y la tabla de mensajes de Rattle |
| `js/setup.js` | Asistente de instalación |
| `js/desktop.js`, `js/store.js` | Puente con la app de escritorio, rutas de Windows y WSL, espacios de trabajo |
| `js/build.js`, `js/tools.js` | Detección del crate, órdenes de Bazel y lectura de errores |
| `js/lsp.js`, `js/terminal.js` | Cliente de `antt lsp` y terminal |
| `js/gdbmi.js`, `js/debug.js` | Conversación con `gdb`, emparejado de funciones con símbolos y pestaña del depurador |
| `js/guide.js`, `js/claude.js` | Guía en español y pestaña de Claude |
| `css/app.css`, `js/theme.js` | Estilo Aoratos y tema del editor |
| `examples/` | Los ejemplos, con su aviso de origen y licencia |
| `tools/make_examples.py` | Regenera los ejemplos desde una copia de Rattle |
| `tools/build_en.py`, `tools/en_edition/` | Generan la edición inglesa de `en/` |

## Dos ediciones

Los archivos en castellano de la raíz son el original. La carpeta `en/` es una copia completa en inglés (app, comentarios, pruebas y documentación) que se genera a partir de ellos:

```sh
python3 tools/build_en.py           # escribe en/
python3 tools/build_en.py --check   # falla si en/ no está al día
```

`tools/en_edition/strings.json` tiene el texto inglés de cada cadena de la interfaz, y `tools/en_edition/pairs.py` los comentarios y los casos especiales. La generación falla si falta una traducción, si sobra o si ya no coincide con su original, así que las dos ediciones no pueden separarse sin que se note. `en/README.md` y `en/examples/NOTICE.md` están traducidos a mano.

Al cambiar un texto en castellano hay que añadir su traducción a esas tablas y volver a generar.

## Pruebas

```sh
cd tests
npm install
npx playwright install chromium
npm test
```

| Prueba | Comprueba |
|---|---|
| `test_paths.mjs` | Rutas de Windows y WSL, órdenes y lectura de errores |
| `test_browser.mjs` | El modo navegador en un Chromium real |
| `test_layout.mjs` | Paneles, separadores y ventanas estrechas |
| `test_csp.mjs` | La página bajo una política de contenido estricta y en un marco aislado |
| `test_desktop.mjs` | El modo app contra una simulación de `desktop` con archivos y procesos reales |
| `test_analyze.mjs` | El analizador sobre todos los `.rt` de una copia de Rattle |
| `test_format.mjs` | La sangría automática sobre esos mismos `.rt`: cuántas líneas cambiaría |
| `test_debug.mjs` | El depurador contra un `gdb` de verdad y un programa de ensayo |
| `test_workflow.mjs` | Buscar y reemplazar, «Nuevo proyecto», errores explicados y asistente de instalación |

La parte del servidor de lenguaje de `test_desktop.mjs` necesita el programa `antt` y una copia del repositorio de Rattle:

```sh
ANTT_BIN=…/antt/target/release/antt RATTLE_REPO=…/rattle node test_desktop.mjs
```

`npm test` comprueba además que `en/` está al día. La edición inglesa tiene las mismas pruebas en `en/tests`.

El depurador se prueba con un programa en C compilado sin información de depuración y con los nombres de función que tendría un crate de Rattle (`demo::doble`). Necesita `gdb`, `gcc` y `objcopy`; si faltan, esa parte no corre.

El asistente de instalación se prueba con un `curl` y un `git` de mentira (`tests/fixtures/setupbin`), en una carpeta personal de pruebas: no toca la red ni instala nada en el equipo.

La compilación se prueba con un Bazel de mentira (`tests/fixtures/fakebin/bazel`) que imita la forma de la salida del compilador.

## Estado y límites

- El modo app está probado contra una simulación, no en una instalación real de Windows.
- El panel de contratos lee el texto del archivo. No demuestra nada: las pruebas las comprueba la compilación.
- Los archivos `.rt` no tienen servidor de lenguaje, porque Rattle no trae ninguno. Por eso el autocompletado, los colores y la sangría leen el texto y no conocen el tipo de cada expresión: tras un punto se ofrecen los campos y métodos de todo el espacio de trabajo.
- La sangría automática coincide con el estilo del propio código de Rattle en el 99,88 % de sus 1,3 millones de líneas. El resto son continuaciones de expresiones largas, que el formateador oficial decide por anchura de línea.
- `antt lsp` solo comprueba proyectos con `antt-project.json`. En un crate de Rattle, las specs y las pruebas se comprueban al compilar.
- El depurador para al entrar en una función, no en una línea, y enseña registros, no variables: los ejecutables de Rattle llevan los nombres de las funciones pero ni tablas de líneas ni de pila. Una función integrada en quien la llama no se puede marcar; con `fuel = 0` en la regla del programa no se integra ninguna.
- El depurador no está probado con un ejecutable salido del compilador de Rattle, solo con el programa de ensayo. Rattle no documenta la forma exacta de los nombres en el ejecutable, así que las funciones se emparejan por segmentos del nombre.
- Las plantillas de «Nuevo proyecto» siguen los ejemplos oficiales (`rattle/tests/programs/separate/a` y `rattle/tests/outside`), pero no se han compilado aquí, porque esta máquina no tiene el compilador.
- Los errores explicados reconocen el texto de los mensajes de la tabla oficial. Las filas que hablan de objetivos sin demostrar se reconocen por el nombre del objetivo, sin haber visto esa parte de la salida del compilador: pueden no saltar. El lector de errores sí está probado con las 286 muestras de salida que trae Rattle en `rattle/tests/errors`.
- El asistente de instalación no se ha probado en una instalación real de 4 a 6 horas, ni en Windows. Lo que pide contraseña (`sudo apt-get install`) no lo ejecuta: lo escribe en la terminal para que lo lances tú.
- En el navegador, los `.rt` y `.antt` se descargan con `.txt` añadido.

## Licencia

[MIT](LICENSE) © 2026 [anartz](https://github.com/anartz).

Puedes usarlo, modificarlo, compartirlo y venderlo, también dentro de otros productos, siempre que conserves el aviso de autoría y el texto de la licencia.

Los ejemplos de `examples/` no son parte de esa licencia: siguen bajo la Apache License 2.0 de su autor original.

## Créditos

- Autor de Rattle IDE: [anartz](https://github.com/anartz).
- Rattle y AnTT son de Anthropic. Rattle es una vista previa de investigación, sin auditar y sin mantenimiento. Este proyecto no es un producto de Anthropic.
- Los ejemplos y la guía vienen de su repositorio, bajo la Apache License 2.0: ver [`examples/NOTICE.md`](examples/NOTICE.md).
- El editor es [Monaco](https://github.com/microsoft/monaco-editor) y la terminal es [xterm.js](https://github.com/xtermjs/xterm.js).
- Las fuentes son Newsreader, Hanken Grotesk, JetBrains Mono y Noto Sans Math.
