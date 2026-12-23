# Rattle IDE

*Edición original en castellano. Hay una copia completa en inglés en [`en/`](en/README.md) · English edition in [`en/`](en/README.md).*

Un entorno de desarrollo para [Rattle](https://github.com/anthropics/rattle), el lenguaje verificado parecido a Rust, y para AnTT, el lenguaje en que se escriben sus contratos y pruebas. La interfaz está en español y sigue el estilo de Aoratos: tarjetas verdes sobre fondo oscuro.

![Rattle IDE con un archivo .rt abierto y el panel de contratos](docs/captura.png)

## Qué hace

- **Editor** con resaltado de Rattle (`.rt`) y AnTT (`.antt`). Los contratos (`requires`, `ensures`, `ghost`…) van destacados y lo que hay entre sus llaves se colorea como AnTT.
- **Símbolos**: escribe `\equiv` y sale `≡`; `\to` da `→`, `\lam` da `λ`. También hay una barra de símbolos.
- **Panel de contratos**: una tesela por función según lo que promete: total, con contrato, con `unsafe` o sin contrato. Al mover el cursor muestra las cláusulas de la función y qué significa cada una.
- **Ayudas**: explicaciones al pasar el cursor, una guía resumida de Rattle, fragmentos de código, esquema del archivo y avisos de llaves o cadenas sin cerrar.
- **Ejemplos** reales del repositorio de Rattle, listos para abrir.
- **Claude**: una pestaña para preguntar sobre el archivo abierto, con la guía oficial como contexto.

Instalado como app de escritorio, además:

- Abre y guarda **carpetas del disco**.
- **Compila** con Bazel, muestra la salida y lleva cada error a su línea. En Windows lanza las órdenes dentro de WSL.
- Trae una **terminal**.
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
| `js/contracts.js` | Panel de contratos y esquema |
| `js/explorer.js` | Árbol de archivos, selector de carpetas y búsqueda de archivos |
| `js/desktop.js`, `js/store.js` | Puente con la app de escritorio, rutas de Windows y WSL, espacios de trabajo |
| `js/build.js`, `js/tools.js` | Detección del crate, órdenes de Bazel y lectura de errores |
| `js/lsp.js`, `js/terminal.js` | Cliente de `antt lsp` y terminal |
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

La parte del servidor de lenguaje de `test_desktop.mjs` necesita el programa `antt` y una copia del repositorio de Rattle:

```sh
ANTT_BIN=…/antt/target/release/antt RATTLE_REPO=…/rattle node test_desktop.mjs
```

`npm test` comprueba además que `en/` está al día. La edición inglesa tiene las mismas pruebas en `en/tests`.

La compilación se prueba con un Bazel de mentira (`tests/fixtures/fakebin/bazel`) que imita la forma de la salida del compilador.

## Estado y límites

- El modo app está probado contra una simulación, no en una instalación real de Windows.
- El panel de contratos lee el texto del archivo. No demuestra nada: las pruebas las comprueba la compilación.
- Los archivos `.rt` no tienen servidor de lenguaje, porque Rattle no trae ninguno.
- `antt lsp` solo comprueba proyectos con `antt-project.json`. En un crate de Rattle, las specs y las pruebas se comprueban al compilar.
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
