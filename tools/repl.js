#!/usr/bin/env node
/* TiShell — tèminal entèaktif nan Node pou teste motè a san navigatè.
 *   node tools/repl.js              sesyon entèaktif
 *   node tools/repl.js 'ls -la'     egzekite yon liy epi soti
 *   echo 'pwd' | node tools/repl.js egzekite liy ki soti nan stdin
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const readline = require('readline');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextEncoder, TextDecoder, btoa, atob });
['js/util', 'js/commands', 'js/textutils', 'js/sysadmin', 'js/vfs', 'js/shell', 'js/flow', 'js/secu', 'js/disk', 'js/config', 'js/i18n', 'js/challenges', 'challenges/baz', 'challenges/reseau', 'challenges/admin', 'challenges/avance', 'challenges/systeme'].forEach((f) => {
  const p = path.join(root, f + '.js');
  vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
});
const K = ctx.TiShell;
if (process.env.TISHELL_LANG) K.i18n.set(process.env.TISHELL_LANG);

let sh, game;
function boot() {
  sh = new K.Shell(new K.VFS());
  sh.cols = process.stdout.columns || 80;
  game = new K.Game(sh);
  game.installAll();
}
boot();

function run(line) {
  const r = sh.run(line);
  if (process.stdout.isTTY && r.actions.some((a) => a.type === 'clear')) process.stdout.write('\x1b[2J\x1b[H');
  r.chunks.forEach((c) => (c.err ? process.stderr : process.stdout).write(c.s));
  r.actions.forEach((a) => {
    if (a.type === 'clear') return;
    else if (a.type === 'reset') boot();
    else if (a.type === 'lang') { /* anyen pou fè nan mòd tès */ }
    else process.stdout.write(`\x1b[2m[aksyon UI: ${JSON.stringify(a)}]\x1b[0m\n`);
  });
  const ev = game.after(line);
  if (ev) process.stdout.write('\n' + ev.text);
  return r.code;
}
function prompt() {
  const p = sh.prompt();
  if (p.cont) return '> ';
  return `\x1b[1;32m${p.user}@${p.host}\x1b[0m:\x1b[1;34m${p.path}\x1b[0m${p.sym} `;
}

if (process.argv.length > 2) {
  process.exit(run(process.argv.slice(2).join(' ')));
} else {
  const tty = process.stdin.isTTY;
  const rl = readline.createInterface({
    input: process.stdin, output: process.stdout, terminal: tty,
    completer: (line) => {
      const c = sh.complete(line);
      if (c.options) return [c.options, line.match(/[^\s/]*$/)[0]];
      return c.line !== line ? [[c.line], line] : [[], line];
    },
  });
  if (tty) {
    const B = K.banner(sh.cols);
    console.log([B.rule].concat(B.art, B.title || [], [B.thin, B.credit, B.rule]).join('\n'));
    console.log('\n' + K.i18n.t('banner') + '\n\x1b[2m(mòd tès Node — Ctrl-D pou soti)\x1b[0m\n');
  }
  rl.setPrompt(prompt());
  if (tty) rl.prompt();
  rl.on('line', (line) => { run(line); rl.setPrompt(prompt()); if (tty) rl.prompt(); });
  rl.on('close', () => { if (tty) console.log(); process.exit(sh.last); });
}
