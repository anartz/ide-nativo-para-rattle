# Where the examples come from

`examples.json` holds files from Rattle's repository, <https://github.com/anthropics/rattle>, copied unchanged and with their headers:

| In the IDE | In Rattle's repository |
|---|---|
| `contracts/` | `rattle/tests/programs/separate/a` |
| `hello/` | `rattle/tests/programs/hello` |
| `bank/` | `rattle/tests/first_programs/bank` |
| `cat/` | `rattle/tests/programs/cat` |
| `docs/GUIDE.md` | `rattle/docs/GUIDE.md` |

Copyright 2026 Anthropic PBC. They are distributed under the Apache License 2.0, whose text is in [`LICENSE-APACHE-2.0`](LICENSE-APACHE-2.0).

`js/errors-table.js` is the table of messages `skills/rattle/references/errors.md` from that same repository, under the same terms. The templates in `js/project.js` start from `rattle/tests/programs/separate/a` and `rattle/tests/outside`.

`tools/make_examples.py` regenerates the file from a checkout of that repository.
