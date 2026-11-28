#!/usr/bin/env node
/* TiShell OS — jenere ikon PWA yo (icons/icon.svg, icon-192.png, icon-512.png) san okenn depandans. */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const out = path.join(__dirname, '..', 'icons');
fs.mkdirSync(out, { recursive: true });

// Desen an (sou yon kare 512): fon nwa awondi, «>» gri klè, «_» vèt
const BG = [11, 11, 13], FG = [230, 231, 234], OK = [79, 211, 138];
const R = 112, W = 44;
const CHEVRON = [[150, 176, 250, 256], [250, 256, 150, 336]];
const UNDER = [[282, 340, 372, 340]];

fs.writeFileSync(path.join(out, 'icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${R}" fill="rgb(${BG})"/>
  <path d="M150 176L250 256L150 336" fill="none" stroke="rgb(${FG})" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M282 340H372" fill="none" stroke="rgb(${OK})" stroke-width="${W}" stroke-linecap="round"/>
</svg>
`);

function distSeg(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
const cover = (d, r, aa) => Math.max(0, Math.min(1, (r - d) / aa + 0.5)); // kouvèti ak bò ki dous

function render(size) {
  const k = 512 / size, aa = k;
  const buf = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    buf[row] = 0; // filtè PNG: okenn
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) * k, py = (y + 0.5) * k;
      // Kare awondi: distans ak kwen yo
      const qx = Math.max(Math.abs(px - 256) - (256 - R), 0), qy = Math.max(Math.abs(py - 256) - (256 - R), 0);
      const alpha = cover(Math.hypot(qx, qy), R, aa);
      let c = BG.slice();
      const mix = (col, a) => { c = c.map((v, i) => v + (col[i] - v) * a); };
      mix(FG, Math.max(...CHEVRON.map((s) => cover(distSeg(px, py, s), W / 2, aa))));
      mix(OK, Math.max(...UNDER.map((s) => cover(distSeg(px, py, s), W / 2, aa))));
      const o = row + 1 + x * 4;
      buf[o] = Math.round(c[0]); buf[o + 1] = Math.round(c[1]); buf[o + 2] = Math.round(c[2]); buf[o + 3] = Math.round(alpha * 255);
    }
  }
  return buf;
}

const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bit, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(render(size), { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  const file = path.join(out, `icon-${size}.png`);
  fs.writeFileSync(file, png(size));
  console.log('✔', path.relative(process.cwd(), file));
}
console.log('✔', path.relative(process.cwd(), path.join(out, 'icon.svg')));
