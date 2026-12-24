// Integrated terminal: xterm.js on top of a pseudoterminal from the desktop app.
import { app } from './app.js';
import { h, clear } from './ui.js';
import { env, isWindows, wslPath } from './desktop.js';
import { TERMINAL_THEME } from './theme.js';

let term = null;
let fit = null;
let pty = null;
let observer = null;

export const hasTerminal = () => !!term;

/** Types text at the terminal prompt, without pressing Enter. Returns whether there was a terminal. */
export function typeInTerminal(text) {
  if (!pty) return false;
  pty.write(text).catch(() => {});
  term?.focus();
  return true;
}

export function fitTerminal() {
  if (!term || !fit) return;
  try { fit.fit(); } catch { /* the panel is hidden */ }
}

function dispose() {
  observer?.disconnect();
  observer = null;
  const old = pty;
  pty = null;
  old?.kill().catch(() => {});
  term?.dispose();
  term = null;
  fit = null;
}

/** Starts a terminal in `pane`. `kind`: 'shell' (the system's) or 'wsl'. */
export function startTerminal(pane, kind = 'shell') {
  dispose();
  clear(pane);
  if (!window.Terminal || !window.FitAddon) {
    pane.append(h('div', { class: 'quiet', text: 'The terminal could not be loaded. Check your connection and reload.' }));
    return;
  }
  const host = h('div', { style: 'height:100%' });
  pane.append(host);
  term = new window.Terminal({
    fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--font-code').trim(),
    fontSize: 12.5,
    lineHeight: 1.25,
    theme: TERMINAL_THEME,
    allowTransparency: true,
    cursorBlink: true,
    scrollback: 6000,
  });
  fit = new window.FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(host);
  fitTerminal();

  const root = app.store?.kind === 'disk' ? app.store.root : undefined;
  let file, args = [], options = { cols: term.cols, rows: term.rows };
  if (kind === 'wsl' && isWindows()) {
    file = 'wsl.exe';
    const mapped = root ? wslPath(root) : null;
    const distro = app.settings.distro || mapped?.distro;
    if (distro) args.push('-d', distro);
    if (mapped?.path) args.push('--cd', mapped.path);
  } else if (root) options.cwd = root;

  const mine = env.desktop.pty.spawn(file, args, options);
  pty = mine;
  mine.onData((data) => { if (pty === mine) term.write(data); });
  mine.onExit(({ exitCode }) => {
    if (pty !== mine) return;
    pty = null;
    term.write(`\r\n\x1b[2m[the terminal exited with code ${exitCode}; press "New terminal" to open another]\x1b[0m\r\n`);
  });
  mine.onError((error) => {
    if (pty !== mine) return;
    pty = null;
    term.write(`\r\n\x1b[31mCould not open the terminal: ${String(error.message || error)}\x1b[0m\r\n`);
  });
  term.onData((data) => { pty?.write(data).catch(() => {}); });
  term.onResize(({ cols, rows }) => { pty?.resize(cols, rows).catch(() => {}); });
  observer = new ResizeObserver(() => fitTerminal());
  observer.observe(host);
  term.focus();
}
