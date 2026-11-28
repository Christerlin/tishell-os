/* TiShell — utilitaires communs */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = (K.util = {});

  U.globToRe = function (p, flags) {
    let re = '^';
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (c === '*') re += '[^/]*';
      else if (c === '?') re += '[^/]';
      else if (c === '[') {
        const j = p.indexOf(']', i + 2);
        if (j > i) {
          let cls = p.slice(i + 1, j);
          if (cls[0] === '!') cls = '^' + cls.slice(1);
          re += '[' + cls.replace(/\\/g, '\\\\') + ']';
          i = j;
        } else re += '\\[';
      } else re += c.replace(/[.+^${}()|\\\]]/g, '\\$&');
    }
    return new RegExp(re + '$', flags || '');
  };
  U.hasGlob = (s) => /[*?[]/.test(s);
  U.escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const enc = new TextEncoder();
  const dec = new TextDecoder();
  U.bytes = (s) => enc.encode(s || '').length;
  U.b64enc = (s) => {
    const b = enc.encode(s);
    let bin = '';
    b.forEach((x) => (bin += String.fromCharCode(x)));
    return btoa(bin);
  };
  U.b64dec = (s) => {
    const bin = atob(s.replace(/\s+/g, ''));
    const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return dec.decode(b);
  };

  U.lev = function (a, b) {
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++)
      for (let j = 1; j <= n; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  };

  U.C = {
    dir: '\x1b[1;34m', exe: '\x1b[1;32m', red: '\x1b[1;31m', grn: '\x1b[32m', yel: '\x1b[33m',
    cyan: '\x1b[36m', mag: '\x1b[35m', bold: '\x1b[1m', dim: '\x1b[2m', r: '\x1b[0m',
  };

  // PRNG déterministe (mulberry32) — pou defi yo toujou menm jan
  U.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  U.hex = (r, n) => { let s = ''; for (let i = 0; i < n; i++) s += '0123456789abcdef'[Math.floor(r() * 16)]; return s; };
  U.shuffle = (r, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  U.basename = (p) => { const s = p.replace(/\/+$/, ''); const i = s.lastIndexOf('/'); return i < 0 ? s : s.slice(i + 1) || '/'; };
  U.join = (a, b) => (a === '/' ? '/' + b : a + '/' + b);
  U.lines = (t) => { if (!t) return []; const a = t.split('\n'); if (a[a.length - 1] === '') a.pop(); return a; };
})(globalThis);
