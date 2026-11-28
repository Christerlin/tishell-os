#!/usr/bin/env node
/* TiShell OS — konstwi dist/tishell.html: YON SÈL fichye (CSS, JS ak ikon ladan l),
 * pou pataje pa WhatsApp, kle USB oswa Bluetooth. San okenn depandans: `node tools/build.js`. */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

function build() {
  let html = read('index.html');
  let css = 0, js = 0;

  html = html.replace(/[ \t]*<link rel="stylesheet" href="([^"]+)">\n?/g, (m, href) => {
    css++;
    return `  <style>\n${read(href)}\n  </style>\n`;
  });
  // `</script` nan yon fichye JS ta fèmen balis la twò bonè
  html = html.replace(/[ \t]*<script src="([^"]+)"><\/script>\n?/g, (m, src) => {
    js++;
    return `  <script>\n${read(src).replace(/<\/script/gi, '<\\/script')}\n  </script>\n`;
  });
  // Yon sèl fichye: pa gen manifest ni service worker; ikon an antre kòm data: URI
  const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('icons/icon.svg')).toString('base64');
  html = html.replace(/[ \t]*<link rel="manifest"[^>]*>\n?/g, '');
  html = html.replace(/[ \t]*<link rel="apple-touch-icon"[^>]*>\n?/g, '');
  html = html.replace(/<link rel="icon"[^>]*>/g, `<link rel="icon" type="image/svg+xml" href="${icon}">`);

  if (!css || !js) throw new Error('build: pa jwenn CSS oswa JS nan index.html');
  if (/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('build: gen yon resous ki pa antre nan fichye a');
  return { html, css, js };
}

if (require.main === module) {
  const { html, css, js } = build();
  const out = path.join(root, 'dist', 'tishell.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`✔ ${path.relative(process.cwd(), out)} — ${(Buffer.byteLength(html) / 1024).toFixed(0)} Ko (${css} CSS, ${js} JS)`);
}
module.exports = { build };
