import assert from 'node:assert/strict';
import * as d from '../js/desktop.js';
import { parseDiagnostics, commandsFor, labelOf } from '../js/build.js';
import { finish } from './paths.mjs';
const results = [];
const eq = (a, b, name) => { try { assert.deepEqual(a, b); results.push(`OK   ${name}`); } catch { results.push(`FAIL ${name} — ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };

// Rutas de Windows
eq(d.joinPath('C:\\proyectos\\rattle', 'tests/src/main.rt'), 'C:\\proyectos\\rattle\\tests\\src\\main.rt', 'joinPath Windows');
eq(d.joinPath('C:\\', 'Users'), 'C:\\Users', 'joinPath raíz de unidad');
eq(d.joinPath('\\\\wsl.localhost\\Ubuntu\\home\\ana', 'rattle/rattle'), '\\\\wsl.localhost\\Ubuntu\\home\\ana\\rattle\\rattle', 'joinPath UNC de WSL');
eq(d.joinPath('/home/ana', 'a/b'), '/home/ana/a/b', 'joinPath Linux');
eq(d.parentPath('C:\\Users\\ana'), 'C:\\Users', 'parentPath Windows');
eq(d.parentPath('C:\\Users'), 'C:\\', 'parentPath hasta la unidad');
eq(d.parentPath('C:\\'), 'C:\\', 'parentPath de la unidad es ella misma');
eq(d.parentPath('\\\\wsl.localhost\\Ubuntu\\home'), '\\\\wsl.localhost\\Ubuntu', 'parentPath UNC');
eq(d.parentPath('\\\\wsl.localhost\\Ubuntu'), '\\\\wsl.localhost\\Ubuntu', 'parentPath se para en la distro');
eq(d.parentPath('/home/ana'), '/home', 'parentPath Linux');
eq(d.parentPath('/home'), '/', 'parentPath hasta la raíz');
eq(d.parentPath('/'), '/', 'parentPath de la raíz');
eq(d.baseName('C:\\Users\\ana\\'), 'ana', 'baseName con barra final');
eq(d.baseName('\\\\wsl.localhost\\Ubuntu\\home\\ana\\rattle'), 'rattle', 'baseName UNC');
eq(d.crumbs('C:\\Users\\ana').map((c) => c.path), ['C:\\', 'C:\\Users', 'C:\\Users\\ana'], 'migas Windows');
eq(d.crumbs('/home/ana').map((c) => c.path), ['/', '/home', '/home/ana'], 'migas Linux');
eq(d.crumbs('\\\\wsl.localhost\\Ubuntu\\home\\ana').map((c) => c.label), ['Ubuntu', 'home', 'ana'], 'migas WSL');

// WSL
eq(d.wslPath('\\\\wsl.localhost\\Ubuntu\\home\\ana\\rattle'), { distro: 'Ubuntu', path: '/home/ana/rattle' }, 'wslPath wsl.localhost');
eq(d.wslPath('\\\\wsl$\\Ubuntu-24.04\\home\\ana'), { distro: 'Ubuntu-24.04', path: '/home/ana' }, 'wslPath wsl$');
eq(d.wslPath('C:\\Users\\ana\\proy'), { distro: '', path: '/mnt/c/Users/ana/proy' }, 'wslPath unidad');
eq(d.wslPath('D:\\'), { distro: '', path: '/mnt/d' }, 'wslPath raíz de unidad');
eq(d.linuxPath('\\\\wsl.localhost\\Ubuntu\\home\\ana\\a b\\x.antt'), '/home/ana/a b/x.antt', 'linuxPath');
eq(d.linuxPath('/home/ana/x'), '/home/ana/x', 'linuxPath en Linux no cambia');
eq(d.nativePath('/home/ana/rattle/src/lib.rt', '\\\\wsl.localhost\\Ubuntu\\home\\ana\\rattle'), '\\\\wsl.localhost\\Ubuntu\\home\\ana\\rattle\\src\\lib.rt', 'nativePath a UNC');
eq(d.nativePath('/mnt/c/Users/ana/x.rt', 'C:\\Users\\ana'), 'C:\\Users\\ana\\x.rt', 'nativePath a unidad');
eq(d.nativePath('/home/ana/x.rt', '/home/ana'), '/home/ana/x.rt', 'nativePath en Linux');
eq(d.shellQuote("it's"), `'it'\\''s'`, 'shellQuote');

// Lanzamiento
d.env.platform = 'win32';
eq(d.linuxSpawn('bazel build //a:b', '\\\\wsl.localhost\\Ubuntu\\home\\ana\\rattle\\rattle'), { file: 'wsl.exe', args: ['-d', 'Ubuntu', '--cd', '/home/ana/rattle/rattle', '--', 'bash', '-lc', 'bazel build //a:b'], options: {} }, 'linuxSpawn en Windows desde carpeta de WSL');
eq(d.linuxSpawn('ls', 'C:\\proy', ''), { file: 'wsl.exe', args: ['--cd', '/mnt/c/proy', '--', 'bash', '-lc', 'ls'], options: {} }, 'linuxSpawn en Windows desde C:');
eq(d.linuxSpawn('ls', 'C:\\proy', 'Debian').args.slice(0, 2), ['-d', 'Debian'], 'linuxSpawn respeta la distro elegida');
d.env.platform = 'linux';
eq(d.linuxSpawn('ls', '/home/ana'), { file: 'bash', args: ['-lc', 'ls'], options: { cwd: '/home/ana' } }, 'linuxSpawn en Linux');

// Diagnósticos
const out = 'INFO: x\n\x1b[31merror\x1b[0m: bad thing `x`\n  --> src/lib.rt:12:7\n   |\nerror[E1]: second\nwarning: w\n --> a/b.rt:3:1\nERROR: /home/ana/ws/demo/BUILD.bazel:4:14: name is not defined\nspecs/Lib.antt:9:18-9:26: the term does not fit\n';
eq(parseDiagnostics(out).map((p) => `${p.severity}|${p.file}|${p.line}|${p.col}|${p.message}`), [
  'error|src/lib.rt|12|7|bad thing `x`', 'error||0|0|second', 'warning|a/b.rt|3|1|w',
  'error|/home/ana/ws/demo/BUILD.bazel|4|14|name is not defined', 'error|specs/Lib.antt|9|18|the term does not fit'], 'parseDiagnostics');
eq(commandsFor({ rule: 'rattle_library', name: 'util', pkgRel: 'lib/util' }).map((c) => c.cmd), ['bazel run //lib/util:util.dev', 'bazel build //lib/util:util'], 'órdenes de una biblioteca');
eq(labelOf({ name: 'demo', pkgRel: '' }), '//:demo', 'etiqueta en la raíz del módulo');

// resolveFile: del nombre que imprime el compilador a una ruta de la carpeta abierta
const { resolveFile } = await import('../js/build.js');
const files = new Set();
d.env.desktop = { fs: { exists: async (p) => files.has(p) } };
const unc = '\\\\wsl.localhost\\Ubuntu\\home\\ana\\ws';
files.add(`${unc}\\demo\\src\\main.rt`);
const crateW = { moduleAbs: unc, pkgAbs: `${unc}\\demo` };
eq(await resolveFile('demo/src/main.rt', { root: unc }, crateW, []), 'demo/src/main.rt', 'resolveFile relativa al módulo (WSL)');
eq(await resolveFile('src/main.rt', { root: unc }, crateW, []), 'demo/src/main.rt', 'resolveFile relativa al paquete (WSL)');
eq(await resolveFile('main.rt', { root: unc }, crateW, []), 'demo/src/main.rt', 'resolveFile solo el nombre (WSL)');
eq(await resolveFile('/home/ana/ws/demo/src/main.rt', { root: unc }, crateW, []), 'demo/src/main.rt', 'resolveFile absoluta de Linux (WSL)');
eq(await resolveFile('/etc/passwd', { root: unc }, crateW, []), null, 'resolveFile fuera de la carpeta');
files.clear(); files.add('C:\\proy\\demo\\src\\main.rt');
eq(await resolveFile('/mnt/c/proy/demo/src/main.rt', { root: 'C:\\proy' }, null, []), 'demo/src/main.rt', 'resolveFile /mnt/c');
files.clear(); files.add('/home/ana/ws/demo/src/main.rt');
eq(await resolveFile('uncalled.rt', { root: '/home/ana/ws' }, null, ['a/uncalled.rt', 'b/other.rt']), 'a/uncalled.rt', 'resolveFile por el índice');
eq(await resolveFile('src/main.rt', { root: '/home/ana/ws' }, { moduleAbs: '/home/ana/ws', pkgAbs: '/home/ana/ws/demo' }, []), 'demo/src/main.rt', 'resolveFile Linux');
finish(results);
