# Origen de los ejemplos

`examples.json` contiene archivos del repositorio de Rattle, <https://github.com/anthropics/rattle>, copiados sin cambios y con sus cabeceras:

| En el IDE | En el repositorio de Rattle |
|---|---|
| `contratos/` | `rattle/tests/programs/separate/a` |
| `hola/` | `rattle/tests/programs/hello` |
| `banco/` | `rattle/tests/first_programs/bank` |
| `cat/` | `rattle/tests/programs/cat` |
| `docs/GUIDE.md` | `rattle/docs/GUIDE.md` |

Copyright 2026 Anthropic PBC. Se distribuyen bajo la Apache License 2.0, cuyo texto está en [`LICENSE-APACHE-2.0`](LICENSE-APACHE-2.0).

`js/errors-table.js` es una traducción al castellano de la tabla de mensajes `skills/rattle/references/errors.md` de ese mismo repositorio, con las mismas condiciones. Las plantillas de `js/project.js` parten de `rattle/tests/programs/separate/a` y de `rattle/tests/outside`.

`tools/make_examples.py` vuelve a generar el archivo a partir de una copia de ese repositorio.
