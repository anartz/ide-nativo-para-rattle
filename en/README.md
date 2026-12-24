# Rattle IDE

*English edition. The Spanish original is at the [root of the repository](../README.md).*

A development environment for [Rattle](https://github.com/anthropics/rattle), the verified Rust-like language, and for AnTT, the language in which its contracts and proofs are written. It follows the Aoratos style: green cards over a dark background.

![Rattle IDE with a .rt file open and the contracts panel](docs/screenshot.png)

## What it does

- **Editor** with highlighting for Rattle (`.rt`) and AnTT (`.antt`). Contracts (`requires`, `ensures`, `ghost`…) stand out, and what sits between their braces is colored as AnTT.
- **Symbols**: type `\equiv` and you get `≡`; `\to` gives `→`, `\lam` gives `λ`. There is also a symbol bar.
- **Contracts panel**: one tile per function, by what it promises: total, with contract, with `unsafe`, or no contract. As you move the cursor it shows the clauses of the function and what each one means.
- **Completion that knows where you are**: after `specs.` it offers the definitions in your `specs/` folder; inside a clause, `result` and the parameters; after `Type::` or a dot, functions, variants, fields and methods. When you open the parenthesis of a call it shows the function's signature and its contract, which is what you will have to prove. `F12` goes to the definition.
- **One color per kind of name**: parameters, variables, fields, methods, calls, types and variants are told apart at a glance. A `mut` variable is underlined.
- **Automatic indentation**: as you type, clauses go one level in and the body's brace returns to its place. "Format Document" (`Shift+Alt+F`) redoes the file's indentation without splitting or joining lines.
- **A note that is always in view**, at the top right, with the advice that saves the most mistakes: be explicit about what you want to prove.
- **Help**: hover explanations, a condensed guide to Rattle, code snippets, an outline of the file, and warnings about unclosed braces or strings.
- **Find and replace across all files** (`Ctrl+Shift+F`), with match case, whole word and regular expressions.
- **"New project"**: creates a whole crate from a template, with `BUILD.bazel`, a contract, its definition in `specs/` and its proof in `proofs/`, with the default tactic already in place. There is also a template without proofs, in the Rust dialect.
- **Explained errors**: each build error is matched against Rattle's official table of messages and shows the cause and what to write. The whole table can be browsed with a search box, and what it does not cover can be put to Claude.
- **Examples** taken from Rattle's repository, ready to open.
- **Claude**: a tab for asking about the open file, with the official guide as context.

Installed as a desktop app, it also:

- Opens and saves **folders on your disk**.
- **Setup wizard**: checks the machine and what is missing (gcc, Bazelisk, rustup, Rattle's source), installs each piece with a button, starts `./bootstrap.sh` in the background, and sends a notification when it finishes.
- **Builds** with Bazel, shows the output, and takes each error to its line. On Windows it runs the commands inside WSL.
- Brings a **terminal**.
- **Debugs by function** with `gdb`: you mark a function in the margin (or with `F9`), and the program stops on entering it. It shows who called it, the registers, the machine code and the program's output, and it can run until the function returns. There is no stepping by line and there are no variables, because Rattle does not keep them in the executable.
- Connects to **`antt lsp`**, AnTT's language server: live errors, hover types, go to definition, and formatting.

## Using it

### In the browser

It is a static page, with no build step. From the `en/` folder of the repository:

```sh
python3 -m http.server 8000
```

and open <http://localhost:8000>. In this mode you edit the examples and the files you pick, and changes are saved in the browser.

It needs a connection: the editor (Monaco), the terminal (xterm.js) and the fonts load from jsDelivr and Google Fonts.

### As a desktop app

It is meant to be published as a Claude artifact and installed from the Claude desktop app with "Install as app". The artifact declares these capabilities:

| Capability | What for |
|---|---|
| `desktop` (`full-access` permission) | Files, processes, terminal, its own icon and window |
| `sample` | The Claude tab |
| `downloads` | Downloading a file in browser mode |
| `ui` (`claims: "all"`) | Letting the app take the whole window |

Outside that window, the page works in browser mode.

## Building Rattle

The IDE does not include the compiler. Rattle only builds on x86-64 Linux (on Windows, inside WSL 2), and building it from source takes 4 to 6 hours on 12 cores with 32 GiB of memory. The "Build and tools" view checks what is missing and gives the commands.

## How it is made

Unbundled JavaScript modules, loaded from `index.html`.

| File | Holds |
|---|---|
| `js/main.js` | Startup, editor, tabs, saving, shortcuts and layout |
| `js/analyze.js` | Reading a `.rt` file: functions, clauses, types and syntax slips |
| `js/lang-rattle.js`, `js/lang-antt.js` | Highlighting, symbols, hover help and snippets |
| `js/tokens.js`, `js/semantic.js` | Token list, and the color of each name by what it is |
| `js/format.js` | Indentation of a `.rt` file |
| `js/complete.js` | Completion, parameter help with the contract, and go to definition |
| `js/contracts.js` | Contracts panel and outline |
| `js/explorer.js` | File tree, folder picker and file search |
| `js/search.js` | Find and replace across all files |
| `js/project.js` | "New project": the crate templates |
| `js/explain.js`, `js/errors-table.js` | Explained errors and Rattle's table of messages |
| `js/setup.js` | Setup wizard |
| `js/desktop.js`, `js/store.js` | Bridge to the desktop app, Windows and WSL paths, workspaces |
| `js/build.js`, `js/tools.js` | Crate detection, Bazel commands and error parsing |
| `js/lsp.js`, `js/terminal.js` | Client for `antt lsp`, and the terminal |
| `js/gdbmi.js`, `js/debug.js` | Talking to `gdb`, matching functions with symbols, and the debugger tab |
| `js/guide.js`, `js/claude.js` | The guide and the Claude tab |
| `css/app.css`, `js/theme.js` | Aoratos style and the editor theme |
| `examples/` | The examples, with their notice of origin and license |
| `tools/make_examples.py` | Regenerates the examples from a checkout of Rattle |

## Two editions

The Spanish files at the root of the repository are the source. This `en/` folder is generated from them, from the root of the repository:

```sh
python3 tools/build_en.py           # writes en/
python3 tools/build_en.py --check   # fails if en/ is out of date
```

`tools/en_edition/strings.json` holds the English text of every interface string, and `tools/en_edition/pairs.py` the comments and special cases. The build fails if a translation is missing, unused, or no longer matches its source, so the two editions cannot drift apart silently. This README and `examples/NOTICE.md` are translated by hand.

## Tests

The editor libraries are installed once, in the root `tests/` folder:

```sh
cd tests
npm install
npx playwright install chromium
cd ../en/tests
npm test
```

| Test | Checks |
|---|---|
| `test_paths.mjs` | Windows and WSL paths, commands and error parsing |
| `test_browser.mjs` | Browser mode in a real Chromium |
| `test_layout.mjs` | Panels, separators and narrow windows |
| `test_csp.mjs` | The page under a strict content policy and in a sandboxed frame |
| `test_desktop.mjs` | Desktop-app mode against a simulation of `desktop` with real files and processes |
| `test_analyze.mjs` | The analyzer over every `.rt` file in a checkout of Rattle |
| `test_format.mjs` | Automatic indentation over those same `.rt` files: how many lines it would change |
| `test_debug.mjs` | The debugger against a real `gdb` and a stand-in program |
| `test_workflow.mjs` | Find and replace, "New project", explained errors and the setup wizard |

The language-server part of `test_desktop.mjs` needs the `antt` program and a checkout of Rattle's repository:

```sh
ANTT_BIN=…/antt/target/release/antt RATTLE_REPO=…/rattle node test_desktop.mjs
```

The debugger is tested with a C program compiled without debug information and with the function names a Rattle crate would have (`demo::double`). It needs `gdb`, `gcc` and `objcopy`; when they are missing, that part does not run.

The setup wizard is tested with a fake `curl` and a fake `git` (`tests/fixtures/setupbin`), in a throwaway home folder: it does not touch the network or install anything on the machine.

Building is tested with a fake Bazel (`tests/fixtures/fakebin/bazel`) that imitates the shape of the compiler's output.

## Status and limits

- Desktop-app mode is tested against a simulation, not on a real Windows install.
- The contracts panel reads the text of the file. It proves nothing: the build checks the proofs.
- `.rt` files have no language server, because Rattle does not ship one. That is why completion, colors and indentation read the text and do not know the type of each expression: after a dot, the fields and methods of the whole workspace are offered.
- Automatic indentation agrees with the style of Rattle's own code on 99.88% of its 1.3 million lines. The rest are continuations of long expressions, which the official formatter decides by line width.
- `antt lsp` only checks projects that have an `antt-project.json`. In a Rattle crate, specs and proofs are checked at build time.
- The debugger stops on entering a function, not at a line, and shows registers, not variables: Rattle executables carry the names of their functions but neither line tables nor unwind tables. A function inlined into its caller cannot be marked; with `fuel = 0` in the rule of the program, none is inlined.
- The debugger has not been tested with an executable produced by Rattle's compiler, only with the stand-in program. Rattle does not document the exact shape of the names in the executable, so functions are matched by the segments of the name.
- The "New project" templates follow the official examples (`rattle/tests/programs/separate/a` and `rattle/tests/outside`), but they have not been compiled here, because this machine does not have the compiler.
- Explained errors recognize the text of the messages in the official table. The rows about unproved goals are recognized by the name of the goal, without having seen that part of the compiler's output: they may not fire. The error parser itself is tested against the 286 samples of output that Rattle ships in `rattle/tests/errors`.
- The setup wizard has not been tested on a real 4-to-6-hour install, nor on Windows. What needs a password (`sudo apt-get install`) it does not run: it types the command into the terminal for you to launch.
- In the browser, `.rt` and `.antt` files download with `.txt` appended.

## License

[MIT](../LICENSE) © 2026 [anartz](https://github.com/anartz).

You may use it, modify it, share it and sell it, also inside other products, as long as you keep the copyright notice and the license text.

The examples in `examples/` are not covered by that license: they remain under the Apache License 2.0 of their original author.

## Credits

- Author of Rattle IDE: [anartz](https://github.com/anartz).
- Rattle and AnTT are Anthropic's. Rattle is a research preview, unaudited and unmaintained. This project is not an Anthropic product.
- The examples and the guide come from its repository, under the Apache License 2.0: see [`examples/NOTICE.md`](examples/NOTICE.md).
- The editor is [Monaco](https://github.com/microsoft/monaco-editor) and the terminal is [xterm.js](https://github.com/xtermjs/xterm.js).
- The fonts are Newsreader, Hanken Grotesk, JetBrains Mono and Noto Sans Math.
