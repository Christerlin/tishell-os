/* TiShell — kòmand yo (charge apre util.js, anvan vfs.js) */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;
  const C = (K.commands = K.commands || {});
  const M = (K.man = K.man || {});

  /* ------------------------------------------------------------------ */
  /* Zouti komen                                                         */
  /* ------------------------------------------------------------------ */
  const E = (e) => (K.ERR && K.ERR[e]) || e;
  const lang = () => (K.i18n && K.i18n.lang) || 'fr';
  const tr = (o) => (typeof o === 'string' ? o : o[lang()] || o.fr || o.kr || '');
  const dim = (s) => U.C.dim + s + U.C.r;
  const paint = (ctx, code, s) => (ctx.tty ? code + s + U.C.r : s);
  const pj = (d, n) => (d.endsWith('/') ? d + n : d + '/' + n);
  const p2 = (n) => String(n).padStart(2, '0');
  const look = (ctx, p) => ctx.fs.lookup(ctx.abs(p), ctx.user);
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  // Textes pédagogiques internes à ce fichier (le reste vit dans i18n.js)
  const T = {
    nostdin: {
      fr: "({c} attend des données sur l'entrée standard. Donne-lui un fichier, ou envoie-lui la sortie d'une autre commande : `ls | {c}`)",
      kr: '({c} ap tann done sou antre estanda. Ba li yon fichye, oswa voye rezilta yon lòt kòmand ba li: `ls | {c}`)',
    },
    noexit: {
      fr: "(Ceci est un terminal simulé : il n'y a pas de session à fermer. Ferme simplement l'onglet.)",
      kr: '(Sa se yon tèminal similasyon: pa gen sesyon pou fèmen. Fèmen onglè a sèlman.)',
    },
    su: {
      fr: "(Astuce : sur ce système, on devient root avec `sudo -i`, puis `exit` pour revenir.)",
      kr: '(Konsèy: sou sistèm sa a, ou vin root ak `sudo -i`, epi `exit` pou tounen.)',
    },
    manTitle: { fr: 'Manuel TiShell', kr: 'Manyèl TiShell' },
    manH: {
      fr: { name: 'NOM', syn: 'SYNOPSIS', desc: 'DESCRIPTION', ex: 'EXEMPLES' },
      kr: { name: 'NON', syn: 'SENTAKS', desc: 'DESKRIPSYON', ex: 'EGZANP' },
    },
    helpTitle: { fr: 'Commandes disponibles', kr: 'Kòmand ki disponib' },
    helpGame: { fr: 'Jeu', kr: 'Jwèt' },
    helpFoot: {
      fr: 'Tape `man <commande>` pour le détail et des exemples. Tab complète les noms, ↑ rappelle la commande précédente.',
      kr: 'Tape `man <kòmand>` pou plis detay ak egzanp. Tab konplete non yo, ↑ fè kòmand anvan an tounen.',
    },
    aptHint: {
      fr: '(Astuce : installer un paquet demande les droits root — essaie avec `sudo`.)',
      kr: '(Konsèy: pou enstale yon pakè fòk ou root — eseye ak `sudo`.)',
    },
  };

  /**
   * getopts(args, {flags:'la', val:'n', long:{all:'a'}, num:'n'})
   * Gère -la, -n5, -n 5, --, -5 (si num), --nom, --nom=val.
   * → { o:{}, rest:[], bad, missing }
   */
  function getopts(args, spec) {
    const flags = spec.flags || '', val = spec.val || '', long = spec.long || {};
    const g = { o: {}, rest: [], bad: null, missing: null };
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '--') { g.rest.push(...args.slice(i + 1)); break; }
      if (a.startsWith('--')) {
        const eq = a.indexOf('=');
        const k = long[eq < 0 ? a.slice(2) : a.slice(2, eq)];
        if (!k) { g.bad = g.bad || a; continue; }
        if (val.includes(k)) {
          if (eq >= 0) g.o[k] = a.slice(eq + 1);
          else if (i + 1 < args.length) g.o[k] = args[++i];
          else g.missing = g.missing || k;
        } else g.o[k] = true;
        continue;
      }
      if (a[0] === '-' && a.length > 1) {
        if (spec.num && /^-\d+$/.test(a)) { g.o[spec.num] = a.slice(1); continue; }
        for (let j = 1; j < a.length; j++) {
          const c = a[j];
          if (val.includes(c)) {
            if (j + 1 < a.length) g.o[c] = a.slice(j + 1);
            else if (i + 1 < args.length) g.o[c] = args[++i];
            else g.missing = g.missing || c;
            break;
          }
          if (flags.includes(c)) g.o[c] = true;
          else g.bad = g.bad || c;
        }
        continue;
      }
      g.rest.push(a);
    }
    return g;
  }

  function optErr(ctx, g) {
    const n = U.basename(ctx.name);
    if (g.missing) ctx.err(`${n}: option requires an argument -- '${g.missing}'`);
    else if (g.bad) ctx.err(g.bad.length > 1 ? `${n}: unrecognized option '${g.bad}'` : `${n}: invalid option -- '${g.bad}'`);
    else return false;
    ctx.err(`Try '${n} --help' for more information.`);
    return true;
  }

  function readText(ctx, path, cmd) {
    cmd = cmd || ctx.name;
    const lk = look(ctx, path);
    if (lk.e) { ctx.err(`${cmd}: ${path}: ${E(lk.e)}`); return null; }
    if (lk.n.t === 'd') { ctx.err(`${cmd}: ${path}: Is a directory`); return null; }
    if (!ctx.fs.can(lk.n, ctx.user, 'r')) { ctx.err(`${cmd}: ${path}: Permission denied`); return null; }
    return lk.n.s;
  }

  function stdinHint(ctx, cmd) { ctx.err(dim(tr(T.nostdin).split('{c}').join(cmd || ctx.name))); }

  /** → [{name, text}] (name '' = stdin). `.fail` si un fichier a échoué ; null si rien à lire. */
  function inputs(ctx, files, cmd) {
    cmd = cmd || ctx.name;
    if (!files.length) {
      if (ctx.stdin === null || ctx.stdin === undefined) { stdinHint(ctx, cmd); return null; }
      return [{ name: '', text: ctx.stdin }];
    }
    const list = [];
    for (const f of files) {
      if (f === '-') { list.push({ name: '-', text: ctx.stdin || '' }); continue; }
      const t = readText(ctx, f, cmd);
      if (t === null) list.fail = true; else list.push({ name: f, text: t });
    }
    return list;
  }

  // Peut-on retirer `node` de `parent` ? (w+x sur le parent, sticky bit)
  function unlinkErr(ctx, parent, node) {
    if (ctx.user === 'root') return null;
    if (!ctx.fs.can(parent, ctx.user, 'w') || !ctx.fs.can(parent, ctx.user, 'x')) return 'EACCES';
    if ((parent.m & 0o1000) && node.o !== ctx.user && parent.o !== ctx.user) return 'EPERM';
    return null;
  }

  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DOWF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function lsDate(ms) {
    const d = new Date(ms);
    return `${MON[d.getMonth()]} ${String(d.getDate()).padStart(2, ' ')} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
  }
  function modeStr(n) {
    let s = n.t === 'd' ? 'd' : n.t === 'l' ? 'l' : '-';
    for (let i = 0; i < 9; i++) s += (n.m >> (8 - i)) & 1 ? 'rwx'[i % 3] : '-';
    if (n.m & 0o4000) s = s.slice(0, 3) + (n.m & 0o100 ? 's' : 'S') + s.slice(4);
    if (n.m & 0o2000) s = s.slice(0, 6) + (n.m & 0o010 ? 's' : 'S') + s.slice(7);
    if (n.m & 0o1000) s = s.slice(0, 9) + (n.m & 1 ? 't' : 'T');
    return s + (n.acl ? '+' : '');
  }
  function human(n) {
    if (n < 1024) return String(n);
    let i = -1, x = n;
    do { x /= 1024; i++; } while (x >= 1024 && i < 3);
    return (x < 10 ? (Math.ceil(x * 10) / 10).toFixed(1) : String(Math.ceil(x))) + 'KMGT'[i];
  }
  function tzName(d) {
    const m = /\(([^)]+)\)/.exec(d.toString());
    if (!m) return 'UTC';
    return /\s/.test(m[1]) ? m[1].split(/\s+/).map((w) => w[0]).join('').toUpperCase() : m[1];
  }
  function tzOff(d) {
    const o = -d.getTimezoneOffset();
    return (o < 0 ? '-' : '+') + p2(Math.floor(Math.abs(o) / 60)) + p2(Math.abs(o) % 60);
  }
  function strftime(f, d) {
    return f.replace(/%([YmdHMSFTAaBbseyRZz%n])/g, (m, c) => {
      switch (c) {
        case 'Y': return String(d.getFullYear());
        case 'y': return p2(d.getFullYear() % 100);
        case 'm': return p2(d.getMonth() + 1);
        case 'd': return p2(d.getDate());
        case 'e': return String(d.getDate()).padStart(2, ' ');
        case 'H': return p2(d.getHours());
        case 'M': return p2(d.getMinutes());
        case 'S': return p2(d.getSeconds());
        case 'F': return strftime('%Y-%m-%d', d);
        case 'T': return strftime('%H:%M:%S', d);
        case 'R': return strftime('%H:%M', d);
        case 'A': return DOWF[d.getDay()];
        case 'a': return DOW[d.getDay()];
        case 'B': return MONF[d.getMonth()];
        case 'b': return MON[d.getMonth()];
        case 's': return String(Math.floor(d.getTime() / 1000));
        case 'Z': return tzName(d);
        case 'z': return tzOff(d);
        case 'n': return '\n';
        default: return '%';
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Navigasyon                                                          */
  /* ------------------------------------------------------------------ */
  C.pwd = function (ctx) { ctx.out(ctx.sh.cwd + '\n'); return 0; };

  C.cd = function (ctx) {
    const sh = ctx.sh, a = ctx.args;
    if (a.length > 1) { ctx.err('bash: cd: too many arguments'); return 1; }
    let t = a[0], show = false;
    if (t === undefined) t = sh.env.HOME;
    else if (t === '-') { t = sh.oldpwd; show = true; }
    const abs = ctx.abs(t);
    const lk = ctx.fs.lookup(abs, ctx.user);
    if (lk.e) { ctx.err(`bash: cd: ${t}: ${E(lk.e)}`); return 1; }
    if (lk.n.t !== 'd') { ctx.err(`bash: cd: ${t}: Not a directory`); return 1; }
    if (!ctx.fs.can(lk.n, ctx.user, 'x')) { ctx.err(`bash: cd: ${t}: Permission denied`); return 1; }
    sh.oldpwd = sh.cwd; sh.cwd = abs;
    if (show) ctx.out(abs + '\n');
    return 0;
  };
  C.cd.builtin = true;

  C.ls = function (ctx) {
    const g = getopts(ctx.args, {
      flags: 'laAhR1dCFtrS',
      long: { all: 'a', 'almost-all': 'A', 'human-readable': 'h', recursive: 'R', directory: 'd', reverse: 'r', classify: 'F', color: 'C' },
    });
    if (optErr(ctx, g)) return 2;
    const o = g.o, fs = ctx.fs;
    let rc = 0, printed = false;
    const size = (n) => fs.size(n);
    const nlink = (n) => fs.nlink(n);
    const quote = (nm) => (!ctx.tty || !/[ '"$`\\!*?&|;<>()]/.test(nm) ? nm : nm.includes("'") ? `"${nm}"` : `'${nm}'`);
    const show = (e) => {
      const q = quote(e.name);
      const suf = o.F ? (e.n.t === 'd' ? '/' : e.n.m & 0o111 ? '*' : '') : '';
      const arrow = e.n.t === 'l' && o.l ? ' -> ' + e.n.to : '';
      const col = (!ctx.tty ? q : e.n.t === 'l' ? U.C.cyan + q + U.C.r : e.n.t === 'd' ? U.C.dir + q + U.C.r : e.n.m & 0o111 ? U.C.exe + q + U.C.r : q) + arrow;
      return { s: col + (e.n.t === 'l' ? '' : suf), len: q.length + suf.length + arrow.length };
    };
    const key = (s) => s.replace(/^\.+/, '').toLowerCase();
    const order = (ents) => {
      ents.sort((a, b) =>
        (o.t ? b.n.mt - a.n.mt : o.S ? size(b.n) - size(a.n) : 0) || cmp(key(a.name), key(b.name)) || cmp(a.name, b.name));
      if (o.r) ents.reverse();
      return ents;
    };
    const fmt = (ents, withTotal) => {
      if (o.l) {
        if (withTotal) {
          const blocks = ents.reduce((s, e) => s + (e.n.t === 'd' ? 4 : Math.ceil(size(e.n) / 4096) * 4), 0);
          ctx.out(`total ${o.h ? human(blocks * 1024) : blocks}\n`);
        }
        const rows = ents.map((e) => [modeStr(e.n), String(nlink(e.n)), e.n.o, e.n.g, o.h ? human(size(e.n)) : String(size(e.n)), lsDate(e.n.mt), show(e).s]);
        const w = [1, 2, 3, 4].map((i) => rows.reduce((m, r) => Math.max(m, r[i].length), 0));
        rows.forEach((r) => ctx.out(`${r[0]} ${r[1].padStart(w[0])} ${r[2].padEnd(w[1])} ${r[3].padEnd(w[2])} ${r[4].padStart(w[3])} ${r[5]} ${r[6]}\n`));
        return;
      }
      const items = ents.map(show);
      if (!ctx.tty || o['1']) { items.forEach((it) => ctx.out(it.s + '\n')); return; }
      if (!items.length) return;
      const cols = ctx.sh.cols || 80;
      const cw = items.reduce((m, it) => Math.max(m, it.len), 0) + 2;
      const nc = Math.max(1, Math.floor(cols / cw));
      const nr = Math.ceil(items.length / nc);
      for (let r = 0; r < nr; r++) {
        let line = '';
        for (let c = 0; c < nc; c++) {
          const i = c * nr + r;
          if (i >= items.length) break;
          line += items[i].s + (i + nr < items.length ? ' '.repeat(cw - items[i].len) : '');
        }
        ctx.out(line + '\n');
      }
    };
    const listDir = (node, disp, abs, header) => {
      if (!fs.can(node, ctx.user, 'r')) { ctx.err(`ls: cannot open directory '${disp}': Permission denied`); rc = 2; return; }
      if (printed) ctx.out('\n');
      if (header) ctx.out(disp + ':\n');
      printed = true;
      let ents = order(Object.keys(node.c).filter((nm) => o.a || o.A || nm[0] !== '.').map((nm) => ({ name: nm, n: node.c[nm] })));
      const subs = ents.filter((e) => e.n.t === 'd');
      if (o.a) ents = [{ name: '.', n: node }, { name: '..', n: fs.get(fs.norm('..', abs, '/')) || node }].concat(ents);
      fmt(ents, true);
      if (o.R) subs.forEach((e) => listDir(e.n, pj(disp, e.name), U.join(abs, e.name), true));
    };

    const targets = g.rest.length ? g.rest : ['.'];
    const files = [], dirs = [];
    for (const t of targets) {
      const lk = fs.lookup(ctx.abs(t), ctx.user, (!!o.l || !!o.d) && !t.endsWith('/')); // ls -l lien : le lien lui-même
      if (lk.e) { ctx.err(`ls: cannot access '${t}': ${E(lk.e)}`); rc = 2; continue; }
      if (lk.n.t === 'd' && !o.d) dirs.push({ name: t, n: lk.n }); else files.push({ name: t, n: lk.n });
    }
    if (files.length) { fmt(order(files), false); printed = true; }
    order(dirs).forEach((d) => listDir(d.n, d.name, ctx.abs(d.name), targets.length > 1 || !!o.R));
    return rc;
  };

  C.tree = function (ctx) {
    const g = getopts(ctx.args, { flags: 'ad', val: 'L' });
    if (optErr(ctx, g)) return 1;
    const max = g.o.L === undefined ? Infinity : +g.o.L;
    if (!(max > 0)) { ctx.err('tree: Invalid level, must be greater than 0.'); return 1; }
    let nd = 0, nf = 0;
    const col = (nm, n) => (n.t === 'd' ? paint(ctx, U.C.dir, nm) : n.m & 0o111 ? paint(ctx, U.C.exe, nm) : nm);
    const walk = (node, prefix, depth) => {
      if (!ctx.fs.can(node, ctx.user, 'r')) return;
      const names = Object.keys(node.c).filter((nm) => (g.o.a || nm[0] !== '.') && (!g.o.d || node.c[nm].t === 'd')).sort((a, b) => cmp(a.toLowerCase(), b.toLowerCase()));
      names.forEach((nm, i) => {
        const n = node.c[nm], last = i === names.length - 1;
        ctx.out(prefix + (last ? '└── ' : '├── ') + (n.t === 'l' ? paint(ctx, U.C.cyan, nm) + ' -> ' + n.to : col(nm, n)) + '\n');
        if (n.t === 'd') { nd++; if (depth < max) walk(n, prefix + (last ? '    ' : '│   '), depth + 1); } else nf++;
      });
    };
    for (const t of g.rest.length ? g.rest : ['.']) {
      const lk = look(ctx, t);
      if (lk.e || lk.n.t !== 'd') { ctx.out(`${t}  [error opening dir]\n`); continue; }
      ctx.out(col(t, lk.n) + '\n');
      walk(lk.n, '', 1);
    }
    ctx.out(`\n${nd} director${nd === 1 ? 'y' : 'ies'}` + (g.o.d ? '' : `, ${nf} file${nf === 1 ? '' : 's'}`) + '\n');
    return 0;
  };

  /* ------------------------------------------------------------------ */
  /* Fichye ak dosye                                                     */
  /* ------------------------------------------------------------------ */
  C.mkdir = function (ctx) {
    const g = getopts(ctx.args, { flags: 'pv', long: { parents: 'p' } });
    if (optErr(ctx, g)) return 1;
    if (!g.rest.length) { ctx.err('mkdir: missing operand'); return 1; }
    const fs = ctx.fs;
    let rc = 0;
    for (const d of g.rest) {
      const abs = ctx.abs(d);
      let e = null;
      if (g.o.p) {
        let cur = '';
        for (const part of fs.parts(abs)) {
          cur += '/' + part;
          const lk = fs.lookup(cur, ctx.user);
          if (lk.n) { if (lk.n.t !== 'd') { e = 'EEXIST'; break; } continue; }
          e = lk.e !== 'ENOENT' ? lk.e : fs.mkdir(cur, ctx.user);
          if (e) break;
        }
      } else e = fs.mkdir(abs, ctx.user);
      if (e) { ctx.err(`mkdir: cannot create directory '${d}': ${E(e)}`); rc = 1; }
    }
    return rc;
  };

  C.rmdir = function (ctx) {
    if (!ctx.args.length) { ctx.err('rmdir: missing operand'); return 1; }
    let rc = 0;
    for (const d of ctx.args) {
      const pr = ctx.fs.lookupParent(ctx.abs(d), ctx.user);
      const n = !pr.e && pr.p.c[pr.name];
      let e = null;
      if (pr.e || !n) e = pr.e || 'ENOENT';
      else if (n.t !== 'd') e = 'ENOTDIR';
      else if (Object.keys(n.c).length) e = 'ENOTEMPTY';
      else e = unlinkErr(ctx, pr.p, n);
      if (e) { ctx.err(`rmdir: failed to remove '${d}': ${E(e)}`); rc = 1; continue; }
      delete pr.p.c[pr.name]; pr.p.mt = Date.now();
    }
    return rc;
  };

  C.touch = function (ctx) {
    const files = ctx.args.filter((a) => a[0] !== '-' || a === '-');
    if (!files.length) { ctx.err("touch: missing file operand"); return 1; }
    let rc = 0;
    for (const f of files) {
      const lk = look(ctx, f);
      let e = null;
      if (lk.n) {
        if (ctx.user === 'root' || lk.n.o === ctx.user || ctx.fs.can(lk.n, ctx.user, 'w')) lk.n.mt = Date.now();
        else e = 'EACCES';
      } else e = lk.e === 'ENOENT' ? ctx.fs.writeFile(ctx.abs(f), '', ctx.user, false) : lk.e;
      if (e) { ctx.err(`touch: cannot touch '${f}': ${E(e)}`); rc = 1; }
    }
    return rc;
  };

  function cat(ctx) {
    const g = getopts(ctx.args, { flags: 'nbsEA', long: { number: 'n' } });
    if (optErr(ctx, g)) return 1;
    const ins = inputs(ctx, g.rest);
    if (!ins) return 1;
    let no = 0;
    for (const f of ins) {
      if (!g.o.n && !g.o.b) { ctx.out(f.text); continue; }
      const L = U.lines(f.text);
      if (L.length) ctx.out(L.map((l) => (g.o.b && l === '' ? '' : String(++no).padStart(6) + '\t' + l)).join('\n') + '\n');
    }
    return ins.fail ? 1 : 0;
  }
  C.cat = cat;
  C.less = function (ctx) { return cat(ctx); };
  C.more = function (ctx) { return cat(ctx); };

  function unescape(s) {
    let out = '', stop = false;
    for (let i = 0; i < s.length && !stop; i++) {
      if (s[i] !== '\\' || i + 1 >= s.length) { out += s[i]; continue; }
      const c = s[++i];
      const simple = { n: '\n', t: '\t', '\\': '\\', a: '\x07', b: '\b', r: '\r', e: '\x1b', E: '\x1b', f: '\f', v: '\v' };
      if (simple[c] !== undefined) out += simple[c];
      else if (c === 'c') stop = true;
      else if (c === '0' || c === 'x') {
        const m = (c === 'x' ? /^[0-9a-fA-F]{1,2}/ : /^[0-7]{1,3}/).exec(s.slice(i + 1));
        if (m) { out += String.fromCharCode(parseInt(m[0], c === 'x' ? 16 : 8)); i += m[0].length; }
        else out += c === '0' ? '\0' : '\\x';
      } else out += '\\' + c;
    }
    return { s: out, stop };
  }

  C.echo = function (ctx) {
    const a = ctx.args.slice();
    let nl = true, esc = false;
    while (a.length && /^-[neE]+$/.test(a[0])) {
      const f = a.shift();
      if (f.includes('n')) nl = false;
      if (f.includes('e')) esc = true;
      if (f.includes('E')) esc = false;
    }
    let s = a.join(' ');
    if (esc) { const u = unescape(s); s = u.s; if (u.stop) nl = false; }
    ctx.out(s + (nl ? '\n' : ''));
    return 0;
  };

  C.rm = function (ctx) {
    const g = getopts(ctx.args, { flags: 'rRfivd', long: { recursive: 'r', force: 'f' } });
    if (optErr(ctx, g)) return 1;
    const o = g.o, fs = ctx.fs, rec = o.r || o.R;
    if (!g.rest.length) { if (o.f) return 0; ctx.err('rm: missing operand'); return 1; }
    const del = (parent, name, disp) => {
      const n = parent.c[name];
      if (n.t === 'd' && Object.keys(n.c).length) {
        if (!['r', 'w', 'x'].every((p) => fs.can(n, ctx.user, p))) { ctx.err(`rm: cannot remove '${disp}': Permission denied`); return false; }
        let ok = true;
        for (const nm of Object.keys(n.c)) if (!del(n, nm, pj(disp, nm))) ok = false;
        if (!ok) return false;
      }
      const e = unlinkErr(ctx, parent, n);
      if (e) { ctx.err(`rm: cannot remove '${disp}': ${E(e)}`); return false; }
      delete parent.c[name]; parent.mt = Date.now();
      return true;
    };
    let rc = 0;
    for (const f of g.rest) {
      const abs = ctx.abs(f);
      const last = f.replace(/\/+$/, '').split('/').pop();
      if (last === '.' || last === '..') { ctx.err(`rm: refusing to remove '.' or '..' directory: skipping '${f}'`); rc = 1; continue; }
      if (abs === '/') {
        ctx.err("rm: it is dangerous to operate recursively on '/'");
        ctx.err('rm: use --no-preserve-root to override this failsafe');
        rc = 1; continue;
      }
      const pr = fs.lookupParent(abs, ctx.user);
      const n = !pr.e && pr.p.c[pr.name];
      if (pr.e || !n) {
        const e = pr.e || 'ENOENT';
        if (!(o.f && e === 'ENOENT')) { ctx.err(`rm: cannot remove '${f}': ${E(e)}`); rc = 1; }
        continue;
      }
      if (n.t === 'd' && !rec && !(o.d && !Object.keys(n.c).length)) { ctx.err(`rm: cannot remove '${f}': Is a directory`); rc = 1; continue; }
      if (!del(pr.p, pr.name, f)) rc = 1;
    }
    return rc;
  };

  C.cp = function (ctx) {
    const g = getopts(ctx.args, { flags: 'rRafvp', long: { recursive: 'r' } });
    if (optErr(ctx, g)) return 1;
    const fs = ctx.fs, user = ctx.user, a = g.rest, rec = g.o.r || g.o.R || g.o.a;
    if (!a.length) { ctx.err('cp: missing file operand'); return 1; }
    if (a.length === 1) { ctx.err(`cp: missing destination file operand after '${a[0]}'`); return 1; }
    const dest = a.pop(), dAbs = ctx.abs(dest);
    const dl = fs.lookup(dAbs, user);
    const into = !!dl.n && dl.n.t === 'd';
    if (a.length > 1 && !into) { ctx.err(`cp: target '${dest}' is not a directory`); return 1; }

    const copy = (n, sDisp, tAbs, tDisp) => {
      if (n.t === 'l') { // un lien rencontré dans un dossier est recopié tel quel
        const tp = fs.lookupParent(tAbs, user);
        if (tp.e || !fs.can(tp.p, user, 'w')) { ctx.err(`cp: cannot create symbolic link '${tDisp}': ${E(tp.e || 'EACCES')}`); return false; }
        tp.p.c[tp.name] = K.VFS.clone(n, user);
        return true;
      }
      const tl = fs.lookup(tAbs, user);
      if (tl.e && tl.e !== 'ENOENT') { ctx.err(`cp: cannot stat '${tDisp}': ${E(tl.e)}`); return false; }
      if (n.t === 'f') {
        if (!fs.can(n, user, 'r')) { ctx.err(`cp: cannot open '${sDisp}' for reading: Permission denied`); return false; }
        if (tl.n && tl.n.t === 'd') { ctx.err(`cp: cannot overwrite directory '${tDisp}' with non-directory`); return false; }
        const e = fs.writeFile(tAbs, n.s, user, false);
        if (e) { ctx.err(`cp: cannot create regular file '${tDisp}': ${E(e)}`); return false; }
        if (!tl.n) fs.get(tAbs).m = n.m & 0o777;
        return true;
      }
      if (tl.n && tl.n.t !== 'd') { ctx.err(`cp: cannot overwrite non-directory '${tDisp}' with directory '${sDisp}'`); return false; }
      if (!fs.can(n, user, 'r') || !fs.can(n, user, 'x')) { ctx.err(`cp: cannot access '${sDisp}': Permission denied`); return false; }
      if (!tl.n) {
        const e = fs.mkdir(tAbs, user);
        if (e) { ctx.err(`cp: cannot create directory '${tDisp}': ${E(e)}`); return false; }
      }
      let ok = true;
      for (const nm of Object.keys(n.c)) if (!copy(n.c[nm], pj(sDisp, nm), U.join(tAbs, nm), pj(tDisp, nm))) ok = false;
      if (!tl.n) fs.get(tAbs).m = n.m & 0o777;
      return ok;
    };

    let rc = 0;
    for (const src of a) {
      const sAbs = ctx.abs(src);
      const sl = fs.lookup(sAbs, user);
      if (sl.e) { ctx.err(`cp: cannot stat '${src}': ${E(sl.e)}`); rc = 1; continue; }
      if (sl.n.t === 'd' && !rec) { ctx.err(`cp: -r not specified; omitting directory '${src}'`); rc = 1; continue; }
      const tAbs = into ? U.join(dAbs, U.basename(sAbs)) : dAbs;
      const tDisp = into ? pj(dest, U.basename(sAbs)) : dest;
      if (tAbs === sAbs) { ctx.err(`cp: '${src}' and '${tDisp}' are the same file`); rc = 1; continue; }
      if (sl.n.t === 'd' && (tAbs + '/').startsWith(sAbs === '/' ? '/' : sAbs + '/')) {
        ctx.err(`cp: cannot copy a directory, '${src}', into itself, '${tDisp}'`); rc = 1; continue;
      }
      if (!copy(sl.n, src, tAbs, tDisp)) rc = 1;
    }
    return rc;
  };

  C.mv = function (ctx) {
    const g = getopts(ctx.args, { flags: 'fvni' });
    if (optErr(ctx, g)) return 1;
    const fs = ctx.fs, user = ctx.user, a = g.rest;
    if (!a.length) { ctx.err('mv: missing file operand'); return 1; }
    if (a.length === 1) { ctx.err(`mv: missing destination file operand after '${a[0]}'`); return 1; }
    const dest = a.pop(), dAbs = ctx.abs(dest);
    const dl = fs.lookup(dAbs, user);
    const into = !!dl.n && dl.n.t === 'd';
    if (a.length > 1 && !into) { ctx.err(`mv: target '${dest}' is not a directory`); return 1; }
    let rc = 0;
    for (const src of a) {
      const fail = (msg) => { ctx.err(msg); rc = 1; };
      const sAbs = ctx.abs(src);
      const sp = fs.lookupParent(sAbs, user);
      const n = !sp.e && sp.p.c[sp.name];
      if (sp.e || !n) { fail(`mv: cannot stat '${src}': ${E(sp.e || 'ENOENT')}`); continue; }
      const tAbs = into ? U.join(dAbs, U.basename(sAbs)) : dAbs;
      const tDisp = into ? pj(dest, U.basename(sAbs)) : dest;
      if (tAbs === sAbs) { fail(`mv: '${src}' and '${tDisp}' are the same file`); continue; }
      if (n.t === 'd' && (tAbs + '/').startsWith(sAbs + '/')) { fail(`mv: cannot move '${src}' to a subdirectory of itself, '${tDisp}'`); continue; }
      const tp = fs.lookupParent(tAbs, user);
      if (tp.e) { fail(`mv: cannot move '${src}' to '${tDisp}': ${E(tp.e)}`); continue; }
      const ex = tp.p.c[tp.name];
      if (ex && ex.t === 'd' && n.t !== 'd') { fail(`mv: cannot overwrite directory '${tDisp}' with non-directory`); continue; }
      if (ex && ex.t !== 'd' && n.t === 'd') { fail(`mv: cannot overwrite non-directory '${tDisp}' with directory '${src}'`); continue; }
      if (ex && ex.t === 'd' && Object.keys(ex.c).length) { fail(`mv: cannot move '${src}' to '${tDisp}': Directory not empty`); continue; }
      const e = unlinkErr(ctx, sp.p, n) || (fs.can(tp.p, user, 'w') && fs.can(tp.p, user, 'x') ? null : 'EACCES');
      if (e) { fail(`mv: cannot move '${src}' to '${tDisp}': ${E(e)}`); continue; }
      delete sp.p.c[sp.name];
      tp.p.c[tp.name] = n;
      sp.p.mt = tp.p.mt = Date.now();
    }
    return rc;
  };

  function headTail(isTail) {
    return function (ctx) {
      const g = getopts(ctx.args, { flags: 'qvfF', val: 'nc', num: 'n', long: { lines: 'n', bytes: 'c', quiet: 'q', verbose: 'v' } });
      if (optErr(ctx, g)) return 1;
      const bytes = g.o.c !== undefined;
      const spec = bytes ? g.o.c : g.o.n !== undefined ? g.o.n : '10';
      const m = /^([+-]?)(\d+)$/.exec(spec);
      if (!m) { ctx.err(`${ctx.name}: invalid number of ${bytes ? 'bytes' : 'lines'}: '${spec}'`); return 1; }
      const N = +m[2], sign = m[1];
      const ins = inputs(ctx, g.rest);
      if (!ins) return 1;
      ins.forEach((f, idx) => {
        if ((ins.length > 1 || g.o.v) && !g.o.q) ctx.out((idx ? '\n' : '') + `==> ${f.name && f.name !== '-' ? f.name : 'standard input'} <==\n`);
        const take = (arr) => {
          if (isTail) return sign === '+' ? arr.slice(Math.max(0, N - 1)) : N ? arr.slice(-N) : arr.slice(0, 0);
          return sign === '-' ? arr.slice(0, Math.max(0, arr.length - N)) : arr.slice(0, N);
        };
        if (bytes) { ctx.out(take(f.text)); return; }
        const r = take(U.lines(f.text));
        if (r.length) ctx.out(r.join('\n') + '\n');
      });
      return ins.fail ? 1 : 0;
    };
  }
  C.head = headTail(false);
  C.tail = headTail(true);

  C.tee = function (ctx) {
    const g = getopts(ctx.args, { flags: 'ai', long: { append: 'a' } });
    if (optErr(ctx, g)) return 1;
    const text = ctx.stdin || '';
    let rc = 0;
    for (const f of g.rest) {
      const e = ctx.fs.writeFile(ctx.abs(f), text, ctx.user, !!g.o.a);
      if (e) { ctx.err(`tee: ${f}: ${E(e)}`); rc = 1; }
    }
    ctx.out(text);
    return rc;
  };

  C.file = function (ctx) {
    const files = ctx.args.filter((a) => a[0] !== '-');
    if (!files.length) { ctx.err('Usage: file [OPTION...] [FILE...]'); return 1; }
    for (const f of files) {
      const lk = look(ctx, f);
      let d;
      if (lk.e) d = `cannot open '${f}' (${E(lk.e)})`;
      else if (lk.n.t === 'd') d = 'directory';
      else if (!ctx.fs.can(lk.n, ctx.user, 'r')) d = 'regular file, no read permission';
      else {
        const s = lk.n.s;
        const txt = /[^\x00-\x7f]/.test(s) ? 'Unicode text, UTF-8 text' : 'ASCII text';
        if (s === '') d = 'empty';
        else if (K.gz && s.startsWith(K.gz.GZ)) d = `gzip compressed data, from Unix, original size modulo 2^32 ${U.bytes(s) - K.gz.GZ.length}`;
        else if (K.tar && s.startsWith(K.tar.TAR)) d = 'POSIX tar archive (GNU)';
        else if (s.startsWith('\x7fELF')) d = 'ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, stripped';
        else if (/^#!.*\b(ba)?sh\b/.test(s)) d = `${/bash/.test(s.split('\n')[0]) ? 'Bourne-Again' : 'POSIX'} shell script, ${txt} executable`;
        else if (/^\s*<(!DOCTYPE|html|h1)/i.test(s)) d = `HTML document, ${txt}`;
        else if (/^\s*[{[]/.test(s) && (() => { try { JSON.parse(s); return true; } catch (e) { return false; } })()) d = 'JSON text data';
        else d = txt;
      }
      ctx.out(`${f}: ${d}\n`);
    }
    return 0;
  };

  C.stat = function (ctx) {
    const files = ctx.args.filter((a) => a[0] !== '-');
    if (!files.length) { ctx.err('stat: missing operand'); return 1; }
    let rc = 0;
    for (const f of files) {
      const lk = look(ctx, f);
      if (lk.e) { ctx.err(`stat: cannot statx '${f}': ${E(lk.e)}`); rc = 1; continue; }
      const n = lk.n, sz = ctx.fs.size(n), d = new Date(n.mt);
      const ts = `${strftime('%F %T', d)}.000000000 ${tzOff(d)}`;
      const ino = 262144 + [...ctx.abs(f)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 99991, 7);
      const uid = (K.USERS[n.o] || { uid: 0 }).uid, gid = K.GIDS[n.g] === undefined ? 0 : K.GIDS[n.g];
      ctx.out(
        `  File: ${f}\n` +
        `  Size: ${String(sz).padEnd(10)}\tBlocks: ${String(Math.ceil(sz / 4096) * 8).padEnd(10)} IO Block: 4096   ${n.t === 'd' ? 'directory' : sz ? 'regular file' : 'regular empty file'}\n` +
        `Device: 801h/2049d\tInode: ${String(ino).padEnd(11)} Links: ${n.t === 'd' ? 2 + Object.values(n.c).filter((x) => x.t === 'd').length : 1}\n` +
        `Access: (${(n.m & 0o7777).toString(8).padStart(4, '0')}/${modeStr(n)})  Uid: (${String(uid).padStart(5)}/${n.o.padStart(8)})   Gid: (${String(gid).padStart(5)}/${n.g.padStart(8)})\n` +
        `Access: ${ts}\nModify: ${ts}\nChange: ${ts}\n Birth: -\n`);
    }
    return rc;
  };

  C.nano = function (ctx) {
    const f = ctx.args.filter((a) => a[0] !== '-' && a[0] !== '+')[0];
    let path = null;
    if (f) {
      path = ctx.abs(f);
      const lk = ctx.fs.lookup(path, ctx.user);
      if (lk.n && lk.n.t === 'd') { ctx.err(`${ctx.name}: ${f}: Is a directory`); return 1; }
    }
    ctx.action({ type: 'edit', path, user: ctx.user });
    return 0;
  };
  C.vi = function (ctx) { return C.nano(ctx); };
  C.vim = function (ctx) { return C.nano(ctx); };

  /* ------------------------------------------------------------------ */
  /* Rechèch ak filtè                                                    */
  /* ------------------------------------------------------------------ */
  C.wc = function (ctx) {
    const g = getopts(ctx.args, { flags: 'lwcm', long: { lines: 'l', words: 'w', bytes: 'c', chars: 'm' } });
    if (optErr(ctx, g)) return 1;
    const sel = ['l', 'w', 'm', 'c'].filter((k) => g.o[k]);
    const cols = sel.length ? sel : ['l', 'w', 'c'];
    const ins = inputs(ctx, g.rest);
    if (!ins) return 1;
    const count = (t) => ({ l: (t.match(/\n/g) || []).length, w: t.trim() ? t.trim().split(/\s+/).length : 0, c: U.bytes(t), m: [...t].length });
    const rows = ins.map((f) => ({ c: count(f.text), name: f.name }));
    if (ins.length > 1) {
      const tot = { l: 0, w: 0, c: 0, m: 0 };
      rows.forEach((r) => cols.forEach((k) => (tot[k] += r.c[k])));
      rows.push({ c: tot, name: 'total' });
    }
    let w = 1;
    if (cols.length > 1 || rows.length > 1) {
      w = rows.length === 1 && rows[0].name === '' ? 7 : rows.reduce((m, r) => Math.max(m, ...cols.map((k) => String(r.c[k]).length)), 1);
    }
    rows.forEach((r) => ctx.out(cols.map((k) => String(r.c[k]).padStart(w)).join(' ') + (r.name ? ' ' + r.name : '') + '\n'));
    return ins.fail ? 1 : 0;
  };

  const POSIX = {
    alpha: 'a-zA-Z', digit: '0-9', alnum: 'a-zA-Z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', blank: ' \\t',
    xdigit: '0-9A-Fa-f', punct: '!-\\/:-@\\[-`{-~',
  };
  const posixClasses = (p) => p.replace(/\[:(\w+):\]/g, (m, c) => (POSIX[c] !== undefined ? POSIX[c] : m));

  // Expression régulière « basique » de grep → RegExp JS
  function breToJs(p) {
    let r = '';
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (c === '\\' && i + 1 < p.length) {
        const d = p[++i];
        r += '|()+?{}'.includes(d) ? d : d === '<' || d === '>' ? '\\b' : '\\' + d;
      } else if ('+?|(){}'.includes(c)) r += '\\' + c;
      else if (c === '$' && i < p.length - 1 && p.slice(i + 1, i + 3) !== '\\)' && p.slice(i + 1, i + 3) !== '\\|') r += '\\$';
      else if (c === '^' && i > 0 && p.slice(i - 2, i) !== '\\(' && p.slice(i - 2, i) !== '\\|') r += '\\^';
      else if (c === '[') {
        const j = p.indexOf(']', i + 2);
        if (j < 0) r += '\\[';
        else { r += p.slice(i, j + 1); i = j; }
      } else r += c;
    }
    return r;
  }

  function grepRe(pat, o) {
    let src;
    if (o.F) src = U.escRe(pat);
    else {
      src = posixClasses(pat);
      src = o.E ? src.replace(/\\[<>]/g, '\\b') : breToJs(src);
    }
    if (o.x) src = `^(?:${src})$`; else if (o.w) src = `\\b(?:${src})\\b`;
    const fl = o.i ? 'i' : '';
    try { return { t: new RegExp(src, fl), g: new RegExp(src, fl + 'g') }; }
    catch (e) { const lit = U.escRe(pat); return { t: new RegExp(lit, fl), g: new RegExp(lit, fl + 'g') }; }
  }

  C.grep = function (ctx) {
    const g = getopts(ctx.args, {
      flags: 'invclowxFEhqrRHs', val: 'em',
      long: {
        'ignore-case': 'i', 'line-number': 'n', 'invert-match': 'v', count: 'c', 'files-with-matches': 'l', 'only-matching': 'o',
        'word-regexp': 'w', 'line-regexp': 'x', 'fixed-strings': 'F', 'extended-regexp': 'E', 'no-filename': 'h', quiet: 'q',
        recursive: 'r', 'with-filename': 'H', regexp: 'e', 'max-count': 'm', color: 'C', colour: 'C',
      },
    });
    if (optErr(ctx, g)) return 2;
    const o = g.o, fs = ctx.fs, user = ctx.user, rest = g.rest.slice();
    if (ctx.name === 'egrep') o.E = true;
    if (ctx.name === 'fgrep') o.F = true;
    const pat = o.e !== undefined ? o.e : rest.shift();
    if (pat === undefined) {
      ctx.err('Usage: grep [OPTION]... PATTERNS [FILE]...');
      ctx.err("Try 'grep --help' for more information.");
      return 2;
    }
    const re = grepRe(pat, o);
    const rec = o.r || o.R;
    const max = o.m === undefined ? Infinity : +o.m;
    const files = [];
    let hadErr = false;
    const problem = (msg) => { hadErr = true; if (!o.s) ctx.err(msg); };
    const addFile = (disp, n) => {
      if (!fs.can(n, user, 'r')) problem(`grep: ${disp}: Permission denied`); else files.push({ name: disp, text: n.s });
    };
    const walk = (n, disp) => {
      if (n.t === 'l') return; // grep -r ne suit pas les liens symboliques
      if (n.t === 'f') { addFile(disp, n); return; }
      if (!fs.can(n, user, 'r') || !fs.can(n, user, 'x')) { problem(`grep: ${disp || '.'}: Permission denied`); return; }
      Object.keys(n.c).sort().forEach((nm) => walk(n.c[nm], disp === '' ? nm : pj(disp, nm)));
    };
    if (!rest.length) {
      if (rec) walk(fs.get(ctx.sh.cwd) || fs.root, '');
      else if (ctx.stdin === null || ctx.stdin === undefined) { stdinHint(ctx, 'grep'); return 2; }
      else files.push({ name: '(standard input)', text: ctx.stdin });
    } else {
      for (const f of rest) {
        if (f === '-') { files.push({ name: '(standard input)', text: ctx.stdin || '' }); continue; }
        const lk = look(ctx, f);
        if (lk.e) problem(`grep: ${f}: ${E(lk.e)}`);
        else if (lk.n.t === 'd') { if (rec) walk(lk.n, f); else problem(`grep: ${f}: Is a directory`); }
        else addFile(f, lk.n);
      }
    }
    const showName = !o.h && (o.H || rec || rest.length > 1);
    let any = false;
    for (const f of files) {
      const L = U.lines(f.text);
      const pre = showName ? paint(ctx, U.C.mag, f.name) + paint(ctx, U.C.cyan, ':') : '';
      let cnt = 0;
      for (let i = 0; i < L.length && cnt < max; i++) {
        if (re.t.test(L[i]) === !!o.v) continue;
        cnt++; any = true;
        if (o.q) return 0;
        if (o.l) break;
        if (o.c) continue;
        const p = pre + (o.n ? paint(ctx, U.C.grn, String(i + 1)) + paint(ctx, U.C.cyan, ':') : '');
        if (o.o && !o.v) (L[i].match(re.g) || []).filter(Boolean).forEach((m) => ctx.out(p + paint(ctx, U.C.red, m) + '\n'));
        else ctx.out(p + (ctx.tty && !o.v ? L[i].replace(re.g, (m) => (m ? U.C.red + m + U.C.r : m)) : L[i]) + '\n');
      }
      if (o.l) { if (cnt) ctx.out(paint(ctx, U.C.mag, f.name) + '\n'); } else if (o.c) ctx.out(pre + cnt + '\n');
    }
    return any ? 0 : hadErr ? 2 : 1;
  };
  C.egrep = function (ctx) { return C.grep(ctx); };
  C.fgrep = function (ctx) { return C.grep(ctx); };

  C.sort = function (ctx) {
    const g = getopts(ctx.args, {
      flags: 'rnufb', val: 'kto',
      long: { reverse: 'r', 'numeric-sort': 'n', unique: 'u', 'ignore-case': 'f', key: 'k', 'field-separator': 't', output: 'o' },
    });
    if (optErr(ctx, g)) return 2;
    const o = g.o;
    let k1 = 0, k2 = 0, num = !!o.n, rev = !!o.r;
    if (o.k !== undefined) {
      const m = /^(\d+)(?:\.\d+)?([a-zA-Z]*)(?:,(\d+)(?:\.\d+)?([a-zA-Z]*))?$/.exec(o.k);
      if (!m || +m[1] < 1) { ctx.err(`sort: invalid number at field start: invalid count at start of '${o.k}'`); return 2; }
      k1 = +m[1]; k2 = m[3] ? +m[3] : 0;
      const mods = m[2] + (m[4] || '');
      if (mods.includes('n')) num = true;
      if (mods.includes('r')) rev = true;
    }
    if (o.t !== undefined && [...o.t].length !== 1) { ctx.err(`sort: multi-character tab '${o.t}'`); return 2; }
    const ins = inputs(ctx, g.rest);
    if (!ins) return 2;
    const lines = [];
    ins.forEach((f) => lines.push(...U.lines(f.text)));
    const keyOf = (l) => {
      if (!k1) return l;
      const sep = o.t !== undefined;
      const f = sep ? l.split(o.t) : l.trim().split(/\s+/);
      return f.slice(k1 - 1, k2 || undefined).join(sep ? o.t : ' ');
    };
    const nval = (s) => { const m = /^\s*-?\d*\.?\d+/.exec(s); return m ? parseFloat(m[0]) : 0; };
    const kcmp = (a, b) => {
      const ka = keyOf(a), kb = keyOf(b);
      if (num) return nval(ka) - nval(kb);
      return o.f ? cmp(ka.toLowerCase(), kb.toLowerCase()) : cmp(ka, kb);
    };
    const sign = rev ? -1 : 1;
    let res = lines.map((l, i) => ({ l, i })).sort((a, b) => sign * (kcmp(a.l, b.l) || (o.u ? 0 : cmp(a.l, b.l))) || a.i - b.i).map((x) => x.l);
    if (o.u) res = res.filter((l, i) => i === 0 || kcmp(res[i - 1], l) !== 0);
    const text = res.length ? res.join('\n') + '\n' : '';
    if (o.o !== undefined) {
      const e = ctx.fs.writeFile(ctx.abs(o.o), text, ctx.user, false);
      if (e) { ctx.err(`sort: open failed: ${o.o}: ${E(e)}`); return 2; }
    } else ctx.out(text);
    return ins.fail ? 2 : 0;
  };

  C.uniq = function (ctx) {
    const g = getopts(ctx.args, { flags: 'cdui', long: { count: 'c', repeated: 'd', unique: 'u', 'ignore-case': 'i' } });
    if (optErr(ctx, g)) return 1;
    const o = g.o;
    const ins = inputs(ctx, g.rest.slice(0, 1));
    if (!ins) return 1;
    if (ins.fail) return 1;
    const groups = [];
    for (const l of U.lines(ins[0].text)) {
      const last = groups[groups.length - 1];
      const same = last && (o.i ? last.l.toLowerCase() === l.toLowerCase() : last.l === l);
      if (same) last.n++; else groups.push({ l, n: 1 });
    }
    groups.forEach((gr) => {
      if ((o.d && gr.n < 2) || (o.u && gr.n > 1)) return;
      ctx.out((o.c ? String(gr.n).padStart(7) + ' ' : '') + gr.l + '\n');
    });
    return 0;
  };

  C.cut = function (ctx) {
    const g = getopts(ctx.args, { flags: 's', val: 'dfcb', long: { delimiter: 'd', fields: 'f', characters: 'c', bytes: 'b', 'only-delimited': 's' } });
    if (optErr(ctx, g)) return 1;
    const o = g.o;
    const byField = o.f !== undefined;
    const list = byField ? o.f : o.c !== undefined ? o.c : o.b;
    if (list === undefined) {
      ctx.err('cut: you must specify a list of bytes, characters, or fields');
      ctx.err("Try 'cut --help' for more information.");
      return 1;
    }
    const ranges = [];
    for (const part of list.split(',')) {
      const m = /^(\d*)-(\d*)$/.exec(part), s = /^\d+$/.test(part);
      if ((!m && !s) || part === '-') { ctx.err(`cut: invalid ${byField ? 'field' : 'byte or character'} value '${part}'`); return 1; }
      const a = s ? +part : m[1] === '' ? 1 : +m[1], b = s ? +part : m[2] === '' ? Infinity : +m[2];
      if (a < 1) { ctx.err(`cut: ${byField ? 'fields' : 'byte/character positions'} are numbered from 1`); return 1; }
      if (b < a) { ctx.err('cut: invalid decreasing range'); return 1; }
      ranges.push([a, b]);
    }
    const d = o.d === undefined ? '\t' : o.d;
    if ([...d].length !== 1) { ctx.err('cut: the delimiter must be a single character'); return 1; }
    const inR = (i) => ranges.some(([a, b]) => i >= a && i <= b);
    const ins = inputs(ctx, g.rest);
    if (!ins) return 1;
    for (const f of ins) {
      for (const l of U.lines(f.text)) {
        if (!byField) { ctx.out([...l].filter((_, i) => inR(i + 1)).join('') + '\n'); continue; }
        if (!l.includes(d)) { if (!o.s) ctx.out(l + '\n'); continue; }
        ctx.out(l.split(d).filter((_, i) => inR(i + 1)).join(d) + '\n');
      }
    }
    return ins.fail ? 1 : 0;
  };

  const LOW = 'abcdefghijklmnopqrstuvwxyz', UPP = LOW.toUpperCase(), DIG = '0123456789';
  const TRCLS = {
    lower: LOW, upper: UPP, digit: DIG, alpha: UPP + LOW, alnum: DIG + UPP + LOW, space: ' \t\n\r\v\f', blank: ' \t',
    punct: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~', xdigit: DIG + 'ABCDEFabcdef',
  };
  function trSet(s) {
    const out = [];
    const ch = [];
    for (let i = 0; i < s.length; i++) {
      if (s.startsWith('[:', i)) {
        const j = s.indexOf(':]', i + 2);
        const cls = j > 0 ? TRCLS[s.slice(i + 2, j)] : undefined;
        if (cls !== undefined) { ch.push({ set: [...cls] }); i = j + 1; continue; }
      }
      if (s[i] === '\\' && i + 1 < s.length) {
        const c = s[++i];
        ch.push({ c: { n: '\n', t: '\t', r: '\r', '\\': '\\' }[c] || c });
      } else ch.push({ c: s[i], dash: s[i] === '-' });
    }
    for (let i = 0; i < ch.length; i++) {
      if (ch[i].set) { out.push(...ch[i].set); continue; }
      if (i + 2 < ch.length && ch[i + 1].dash && ch[i + 2].c !== undefined) {
        const a = ch[i].c.codePointAt(0), b = ch[i + 2].c.codePointAt(0);
        if (b >= a && b - a < 70000) { for (let x = a; x <= b; x++) out.push(String.fromCodePoint(x)); i += 2; continue; }
      }
      out.push(ch[i].c);
    }
    return out;
  }

  C.tr = function (ctx) {
    const g = getopts(ctx.args, { flags: 'dsc', long: { delete: 'd', 'squeeze-repeats': 's', complement: 'c' } });
    if (optErr(ctx, g)) return 1;
    const o = g.o, sets = g.rest;
    if (!sets.length) { ctx.err('tr: missing operand'); return 1; }
    const want = o.d && !o.s ? 1 : o.d || !o.s ? 2 : sets.length;
    if (sets.length > 2 || (o.d && !o.s && sets.length > 1)) { ctx.err(`tr: extra operand '${sets[want] || sets[sets.length - 1]}'`); return 1; }
    if (!o.d && !o.s && sets.length < 2) {
      ctx.err(`tr: missing operand after '${sets[0]}'`);
      ctx.err('Two strings must be given when translating.');
      return 1;
    }
    if (ctx.stdin === null || ctx.stdin === undefined) { stdinHint(ctx, 'tr'); return 1; }
    const s1 = trSet(sets[0]), s2 = sets[1] !== undefined ? trSet(sets[1]) : null;
    const squeeze = (t, set) => {
      const S = new Set(set);
      let r = '', prev = null;
      for (const c of t) { if (c === prev && S.has(c)) continue; r += c; prev = c; }
      return r;
    };
    let t = ctx.stdin;
    if (o.d) {
      const S = new Set(s1);
      t = [...t].filter((c) => (o.c ? S.has(c) : !S.has(c))).join('');
      if (o.s && s2) t = squeeze(t, s2);
    } else if (s2) {
      if (!s2.length) { ctx.err('tr: when not truncating set1, string2 must be non-empty'); return 1; }
      if (o.c) {
        const S = new Set(s1), last = s2[s2.length - 1];
        t = [...t].map((c) => (S.has(c) ? c : last)).join('');
      } else {
        const map = new Map();
        s1.forEach((c, i) => map.set(c, s2[Math.min(i, s2.length - 1)]));
        t = [...t].map((c) => (map.has(c) ? map.get(c) : c)).join('');
      }
      if (o.s) t = squeeze(t, s2);
    } else t = squeeze(t, s1);
    ctx.out(t);
    return 0;
  };

  C.rev = function (ctx) {
    const ins = inputs(ctx, ctx.args);
    if (!ins) return 1;
    ins.forEach((f) => U.lines(f.text).forEach((l) => ctx.out([...l].reverse().join('') + '\n')));
    return ins.fail ? 1 : 0;
  };

  C.base64 = function (ctx) {
    const g = getopts(ctx.args, { flags: 'di', val: 'w', long: { decode: 'd', wrap: 'w', 'ignore-garbage': 'i' } });
    if (optErr(ctx, g)) return 1;
    if (g.rest.length > 1) { ctx.err(`base64: extra operand '${g.rest[1]}'`); return 1; }
    const ins = inputs(ctx, g.rest);
    if (!ins || ins.fail) return 1;
    const text = ins[0].text;
    if (g.o.d) {
      try { ctx.out(U.b64dec(text)); } catch (e) { ctx.err('base64: invalid input'); return 1; }
      return 0;
    }
    const w = g.o.w === undefined ? 76 : +g.o.w;
    const b = U.b64enc(text);
    ctx.out((w > 0 ? (b.match(new RegExp(`.{1,${w}}`, 'g')) || []).join('\n') : b) + '\n');
    return 0;
  };

  C.seq = function (ctx) {
    const a = ctx.args.slice();
    let sep = '\n';
    if (a[0] === '-s') { a.shift(); sep = a.shift(); if (sep === undefined) { ctx.err("seq: option requires an argument -- 's'"); return 1; } }
    if (!a.length) { ctx.err('seq: missing operand'); return 1; }
    if (a.length > 3) { ctx.err(`seq: extra operand '${a[3]}'`); return 1; }
    for (const x of a) if (!/^-?\d+(\.\d+)?$/.test(x)) { ctx.err(`seq: invalid floating point argument: '${x}'`); return 1; }
    const first = a.length > 1 ? +a[0] : 1, step = a.length > 2 ? +a[1] : 1, last = +a[a.length - 1];
    if (step === 0) { ctx.err("seq: invalid Zero increment value: '0'"); return 1; }
    const dec = Math.max(...a.slice(0, -1).map((x) => (x.split('.')[1] || '').length), 0);
    const res = [];
    for (let i = 0; i < 10000; i++) {
      const v = first + i * step;
      if (step > 0 ? v > last + 1e-9 : v < last - 1e-9) break;
      res.push(v.toFixed(dec));
    }
    if (res.length) ctx.out(res.join(sep) + '\n');
    return 0;
  };

  C.find = function (ctx) {
    const a = ctx.args, fs = ctx.fs, user = ctx.user;
    let i = 0, rc = 0;
    const paths = [];
    while (i < a.length && !/^-|^!$|^[()]$/.test(a[i])) paths.push(a[i++]);
    if (!paths.length) paths.push('.');
    let maxd = Infinity, mind = 0, hasAction = false, neg = false;
    const groups = [[]];
    const need = (t) => { if (i >= a.length) throw `find: missing argument to \`${t}'`; return a[i++]; };
    const depthArg = (t) => { const v = need(t); if (!/^\d+$/.test(v)) throw `find: Expected a positive decimal integer argument to ${t}, but got '${v}'`; return +v; };
    try {
      while (i < a.length) {
        const t = a[i++];
        let fn;
        switch (t) {
          case '!': case '-not': neg = !neg; continue;
          case '-o': case '-or': groups.push([]); continue;
          case '-a': case '-and': continue;
          case '-maxdepth': maxd = depthArg(t); continue;
          case '-mindepth': mind = depthArg(t); continue;
          case '-print': fn = () => true; break;
          case '-name': case '-iname': { const re = U.globToRe(need(t), t === '-iname' ? 'i' : ''); fn = (x) => re.test(x.name); break; }
          case '-type': {
            const v = need(t);
            if (!/^[fdl]$/.test(v)) throw `find: Unknown argument to -type: ${v}`;
            fn = (x) => x.n.t === v; break;
          }
          case '-size': {
            const v = need(t), m = /^([+-]?)(\d+)([bckMG]?)$/.exec(v);
            if (!m) throw `find: Invalid argument \`${v}' to -size`;
            const unit = { '': 512, b: 512, c: 1, k: 1024, M: 1048576, G: 1073741824 }[m[3]], N = +m[2];
            fn = (x) => { const s = Math.ceil(fs.size(x.n) / unit); return m[1] === '+' ? s > N : m[1] === '-' ? s < N : s === N; };
            break;
          }
          case '-user': { const v = need(t); if (!K.USERS[v]) throw `find: '${v}' is not the name of a known user`; fn = (x) => x.n.o === v; break; }
          case '-group': { const v = need(t); if (!(v in K.GIDS)) throw `find: '${v}' is not the name of an existing group`; fn = (x) => x.n.g === v; break; }
          case '-perm': {
            const v = need(t), m = /^([-/]?)([0-7]{1,4})$/.exec(v);
            if (!m) throw `find: invalid mode '${v}'`;
            const bits = parseInt(m[2], 8);
            fn = (x) => { const pm = x.n.m & 0o7777; return m[1] === '-' ? (pm & bits) === bits : m[1] === '/' ? (pm & bits) !== 0 : pm === bits; };
            break;
          }
          case '-empty': fn = (x) => (x.n.t === 'd' ? !Object.keys(x.n.c).length : x.n.t === 'f' && x.n.s.length === 0); break;
          case '-exec': {
            const cmd = [];
            while (i < a.length && a[i] !== ';' && a[i] !== '+') cmd.push(a[i++]);
            if (i >= a.length || !cmd.length) throw "find: missing argument to `-exec'";
            i++;
            hasAction = true;
            fn = (x) => ctx.sh.invoke(cmd.map((s) => s.split('{}').join(x.disp)), null, ctx.tty, ctx.o) === 0;
            break;
          }
          default: throw `find: unknown predicate \`${t}'`;
        }
        const f = fn;
        groups[groups.length - 1].push(neg ? (x) => !f(x) : f);
        neg = false;
      }
    } catch (e) {
      if (typeof e !== 'string') throw e;
      ctx.err(e);
      return 1;
    }
    const visit = (n, disp, depth) => {
      if (depth >= mind) {
        const x = { n, disp, name: U.basename(disp) };
        if (groups.some((gp) => gp.every((f) => f(x))) && !hasAction) ctx.out(disp + '\n');
      }
      if (n.t !== 'd' || depth >= maxd) return;
      if (!fs.can(n, user, 'r') || !fs.can(n, user, 'x')) { ctx.err(`find: '${disp}': Permission denied`); rc = 1; return; }
      Object.keys(n.c).sort().forEach((nm) => visit(n.c[nm], pj(disp, nm), depth + 1));
    };
    for (const p of paths) {
      const lk = look(ctx, p);
      if (lk.e) { ctx.err(`find: '${p}': ${E(lk.e)}`); rc = 1; continue; }
      visit(lk.n, p, 0);
    }
    return rc;
  };

  /* ------------------------------------------------------------------ */
  /* Pèmisyon ak itilizatè                                               */
  /* ------------------------------------------------------------------ */
  function parseMode(spec, node) {
    if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8);
    let m = node.m;
    for (const cl of spec.split(',')) {
      const r = /^([ugoa]*)([+\-=])([rwxXst]*)$/.exec(cl);
      if (!r) return null;
      const who = !r[1] || r[1].includes('a') ? 'ugo' : r[1];
      let bits = 0;
      if (r[3].includes('r')) bits |= 4;
      if (r[3].includes('w')) bits |= 2;
      if (r[3].includes('x') || (r[3].includes('X') && (node.t === 'd' || m & 0o111))) bits |= 1;
      let mask = 0, val = 0;
      for (const w of who) { const sh = { u: 6, g: 3, o: 0 }[w]; mask |= 7 << sh; val |= bits << sh; }
      const sticky = (r[3].includes('t') ? 0o1000 : 0) | (r[3].includes('s') ? (who.includes('u') ? 0o4000 : 0) | (who.includes('g') ? 0o2000 : 0) : 0);
      if (r[2] === '+') m |= val | sticky;
      else if (r[2] === '-') m &= ~(val | sticky);
      else m = (m & ~mask) | val | sticky;
    }
    return m;
  }

  function walkNodes(n, disp, fn) {
    if (n.t === 'l') return; // chmod/chown -R ne touchent pas aux liens
    fn(n, disp);
    if (n.t === 'd') Object.keys(n.c).forEach((nm) => walkNodes(n.c[nm], pj(disp, nm), fn));
  }

  C.chmod = function (ctx) {
    let rec = false, mode = null;
    const files = [];
    for (const a of ctx.args) {
      if (mode === null && /^-[Rvfc]+$/.test(a)) { if (a.includes('R')) rec = true; continue; }
      if (a === '--recursive') { rec = true; continue; }
      if (mode === null) mode = a; else files.push(a);
    }
    if (mode === null) { ctx.err('chmod: missing operand'); return 1; }
    if (!files.length) { ctx.err(`chmod: missing operand after '${mode}'`); return 1; }
    if (parseMode(mode, { m: 0, t: 'f' }) === null) { ctx.err(`chmod: invalid mode: '${mode}'`); return 1; }
    let rc = 0;
    for (const f of files) {
      const lk = look(ctx, f);
      if (lk.e) { ctx.err(`chmod: cannot access '${f}': ${E(lk.e)}`); rc = 1; continue; }
      const apply = (n, disp) => {
        if (ctx.user !== 'root' && n.o !== ctx.user) { ctx.err(`chmod: changing permissions of '${disp}': Operation not permitted`); rc = 1; return; }
        n.m = parseMode(mode, n);
      };
      if (rec) walkNodes(lk.n, f, apply); else apply(lk.n, f);
    }
    return rc;
  };

  C.chown = function (ctx) {
    const g = getopts(ctx.args, { flags: 'Rvf', long: { recursive: 'R' } });
    if (optErr(ctx, g)) return 1;
    const a = g.rest;
    if (!a.length) { ctx.err('chown: missing operand'); return 1; }
    if (a.length === 1) { ctx.err(`chown: missing operand after '${a[0]}'`); return 1; }
    const spec = a.shift();
    const [own, grp] = spec.split(':');
    if (own && !K.USERS[own]) { ctx.err(`chown: invalid user: '${spec}'`); return 1; }
    if (grp && !(grp in K.GIDS)) { ctx.err(`chown: invalid group: '${spec}'`); return 1; }
    let rc = 0;
    for (const f of a) {
      const lk = look(ctx, f);
      if (lk.e) { ctx.err(`chown: cannot access '${f}': ${E(lk.e)}`); rc = 1; continue; }
      const apply = (n, disp) => {
        if (ctx.user !== 'root') { ctx.err(`chown: changing ownership of '${disp}': Operation not permitted`); rc = 1; return; }
        if (own) n.o = own;
        if (grp) n.g = grp; else if (own && spec.endsWith(':')) n.g = K.USERS[own].groups[0];
      };
      if (g.o.R) walkNodes(lk.n, f, apply); else apply(lk.n, f);
    }
    return rc;
  };

  // `sudo` est interprété par le shell ; ce relais sert à /usr/bin/sudo, which, man et à la complétion.
  C.sudo = function (ctx) { return ctx.sh.invoke(['sudo'].concat(ctx.args), ctx.stdin, ctx.tty, ctx.o); };

  C.su = function (ctx) {
    ctx.out('Password: \n');
    ctx.err('su: Authentication failure');
    ctx.err(dim(tr(T.su)));
    return 1;
  };

  C.whoami = function (ctx) { ctx.out(ctx.user + '\n'); return 0; };

  C.id = function (ctx) {
    const u = ctx.args.filter((a) => a[0] !== '-')[0] || ctx.user;
    const x = K.USERS[u];
    if (!x) { ctx.err(`id: '${u}': no such user`); return 1; }
    ctx.out(`uid=${x.uid}(${u}) gid=${x.gid}(${x.groups[0]}) groups=${x.groups.map((gr) => `${K.GIDS[gr]}(${gr})`).join(',')}\n`);
    return 0;
  };

  C.groups = function (ctx) {
    const u = ctx.args[0] || ctx.user;
    if (!K.USERS[u]) { ctx.err(`groups: '${u}': no such user`); return 1; }
    ctx.out((ctx.args[0] ? u + ' : ' : '') + K.USERS[u].groups.join(' ') + '\n');
    return 0;
  };

  /* ------------------------------------------------------------------ */
  /* Sistèm                                                              */
  /* ------------------------------------------------------------------ */
  const hostName = (ctx) => { const n = ctx.fs.get('/etc/hostname'); return (n && n.t === 'f' && n.s.trim()) || 'tishell'; };
  const KERNEL = '6.1.0-tishell';

  C.hostname = function (ctx) { ctx.out((ctx.args.includes('-I') || ctx.args.includes('-i') ? K.NET.ip : hostName(ctx)) + '\n'); return 0; };

  C.uname = function (ctx) {
    const g = getopts(ctx.args, { flags: 'asnrvmo', long: { all: 'a' } });
    if (optErr(ctx, g)) return 1;
    const parts = { s: 'Linux', n: hostName(ctx), r: KERNEL, v: '#1 SMP PREEMPT_DYNAMIC TiShell 6.1.0-1 (2026-01-01)', m: 'x86_64', o: 'GNU/Linux' };
    const keys = Object.keys(parts).filter((k) => g.o.a || g.o[k]);
    ctx.out((keys.length ? keys : ['s']).map((k) => parts[k]).join(' ') + '\n');
    return 0;
  };

  C.date = function (ctx) {
    const f = ctx.args.find((a) => a[0] === '+');
    const bad = ctx.args.find((a) => a[0] !== '+' && a !== '-u');
    if (bad) { ctx.err(`date: invalid date '${bad}'`); return 1; }
    ctx.out(strftime(f ? f.slice(1) : '%a %b %e %H:%M:%S %Z %Y', new Date()) + '\n');
    return 0;
  };

  C.uptime = function (ctx) {
    ctx.out(` ${strftime('%T', new Date())} up 3 days,  2:14,  1 user,  load average: 0.08, 0.03, 0.01\n`);
    return 0;
  };

  C.ps = function (ctx) {
    const all = /[aexf]/i.test(ctx.args.join(''));
    if (!all) {
      ctx.out('    PID TTY          TIME CMD\n   1337 pts/0    00:00:00 bash\n   1342 pts/0    00:00:00 ps\n');
      return 0;
    }
    const rows = [
      ['root', 1, '0.0', '0.5', 167404, 11520, '?', 'Ss', '08:00', '0:01', '/sbin/init'],
      ['root', 212, '0.0', '0.3', 15432, 7204, '?', 'Ss', '08:00', '0:00', 'sshd: /usr/sbin/sshd -D'],
      ['root', 236, '0.0', '0.1', 6816, 2880, '?', 'Ss', '08:00', '0:00', '/usr/sbin/cron -f'],
      ['www-data', 401, '0.0', '0.4', 55204, 8900, '?', 'S', '08:00', '0:00', 'nginx: worker process'],
      [ctx.sh.user, 1337, '0.0', '0.2', 8744, 5120, 'pts/0', 'Ss', '08:02', '0:00', '-bash'],
      [ctx.sh.user, 1342, '0.0', '0.1', 10072, 3360, 'pts/0', 'R+', strftime('%R', new Date()), '0:00', 'ps ' + ctx.args.join(' ')],
    ];
    ctx.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\n');
    rows.forEach((r) => ctx.out(
      `${String(r[0]).padEnd(8)} ${String(r[1]).padStart(7)} ${r[2].padStart(4)} ${r[3].padStart(4)} ${String(r[4]).padStart(6)} ${String(r[5]).padStart(5)} ${r[6].padEnd(8)} ${r[7].padEnd(4)} ${r[8]} ${r[9].padStart(6)} ${r[10]}\n`));
    return 0;
  };

  C.df = function (ctx) {
    const g = getopts(ctx.args, { flags: 'hTak', long: { 'human-readable': 'h' } });
    if (optErr(ctx, g)) return 1;
    ctx.out(g.o.h
      ? 'Filesystem      Size  Used Avail Use% Mounted on\n' +
        '/dev/sda1        20G  4.2G   15G  23% /\n' +
        'tmpfs           994M     0  994M   0% /dev/shm\n' +
        '/dev/sda15      105M  6.1M   99M   6% /boot/efi\n'
      : 'Filesystem     1K-blocks    Used Available Use% Mounted on\n' +
        '/dev/sda1       20509264 4403712  15040512  23% /\n' +
        'tmpfs            1017856       0   1017856   0% /dev/shm\n' +
        '/dev/sda15        106858    6186    100673   6% /boot/efi\n');
    return 0;
  };

  C.free = function (ctx) {
    const g = getopts(ctx.args, { flags: 'hmgk', long: { human: 'h' } });
    if (optErr(ctx, g)) return 1;
    ctx.out('               total        used        free      shared  buff/cache   available\n' + (g.o.h
      ? 'Mem:           1.9Gi       412Mi       1.1Gi       1.0Mi       468Mi       1.5Gi\n' +
        'Swap:             0B          0B          0B\n'
      : 'Mem:         2035712      421888     1153024        1024      479232     1613824\n' +
        'Swap:              0           0           0\n'));
    return 0;
  };

  C.clear = function (ctx) { ctx.action({ type: 'clear' }); return 0; };
  C.sleep = function (ctx) { if (!ctx.args.length) { ctx.err('sleep: missing operand'); return 1; } return 0; };
  C.true = function () { return 0; };
  C.false = function () { return 1; };

  /* ------------------------------------------------------------------ */
  /* Shell: varyab, alias, istwa, èd                                     */
  /* ------------------------------------------------------------------ */
  const envList = (sh) => Object.assign({}, sh.env, { PWD: sh.cwd, OLDPWD: sh.oldpwd });

  C.env = function (ctx) {
    const e = envList(ctx.sh);
    Object.keys(e).forEach((k) => ctx.out(`${k}=${e[k]}\n`));
    return 0;
  };

  C.printenv = function (ctx) {
    const e = envList(ctx.sh);
    if (!ctx.args.length) return C.env(ctx);
    let rc = 0;
    ctx.args.forEach((k) => { if (e[k] === undefined) rc = 1; else ctx.out(e[k] + '\n'); });
    return rc;
  };

  C.export = function (ctx) {
    const sh = ctx.sh, a = ctx.args.filter((x) => x !== '-p');
    if (!a.length) {
      const e = envList(sh);
      Object.keys(e).sort().forEach((k) => ctx.out(`declare -x ${k}="${e[k]}"\n`));
      return 0;
    }
    let rc = 0;
    for (const x of a) {
      const i = x.indexOf('='), k = i < 0 ? x : x.slice(0, i);
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) { ctx.err(`bash: export: \`${x}': not a valid identifier`); rc = 1; continue; }
      sh.env[k] = i < 0 ? (sh.env[k] !== undefined ? sh.env[k] : sh.vars[k] || '') : x.slice(i + 1);
      delete sh.vars[k];
    }
    return rc;
  };
  C.export.builtin = true;

  C.unset = function (ctx) {
    ctx.args.filter((k) => k[0] !== '-').forEach((k) => { delete ctx.sh.env[k]; delete ctx.sh.vars[k]; });
    return 0;
  };
  C.unset.builtin = true;

  C.alias = function (ctx) {
    const al = ctx.sh.aliases;
    const show = (k) => ctx.out(`alias ${k}='${al[k]}'\n`);
    if (!ctx.args.length) { Object.keys(al).sort().forEach(show); return 0; }
    let rc = 0;
    for (const x of ctx.args) {
      const i = x.indexOf('=');
      if (i > 0) al[x.slice(0, i)] = x.slice(i + 1);
      else if (al[x] !== undefined) show(x);
      else { ctx.err(`bash: alias: ${x}: not found`); rc = 1; }
    }
    return rc;
  };
  C.alias.builtin = true;

  C.unalias = function (ctx) {
    const al = ctx.sh.aliases;
    if (!ctx.args.length) { ctx.err('unalias: usage: unalias [-a] name [name ...]'); return 2; }
    if (ctx.args[0] === '-a') { Object.keys(al).forEach((k) => delete al[k]); return 0; }
    let rc = 0;
    ctx.args.forEach((k) => { if (al[k] === undefined) { ctx.err(`bash: unalias: ${k}: not found`); rc = 1; } else delete al[k]; });
    return rc;
  };
  C.unalias.builtin = true;

  C.history = function (ctx) {
    const h = ctx.sh.history;
    if (ctx.args[0] === '-c') { h.length = 0; return 0; }
    let from = 0;
    if (ctx.args[0] !== undefined) {
      if (!/^\d+$/.test(ctx.args[0])) { ctx.err(`bash: history: ${ctx.args[0]}: numeric argument required`); return 1; }
      from = Math.max(0, h.length - +ctx.args[0]);
    }
    for (let i = from; i < h.length; i++) ctx.out(`${String(i + 1).padStart(5)}  ${h[i]}\n`);
    return 0;
  };
  C.history.builtin = true;

  C.exit = function (ctx) {
    const sh = ctx.sh;
    if (sh.userStack.length) {
      const s = sh.userStack.pop();
      sh.user = s.user; sh.cwd = s.cwd; sh.env.HOME = s.home; sh.env.USER = s.user;
      ctx.out('logout\n');
      return 0;
    }
    if (K.canExit && K.canExit()) { ctx.out('exit\n'); ctx.action({ type: 'exit' }); return 0; }   // un autre onglet reste ouvert : celui-ci se ferme
    ctx.err(dim(tr(T.noexit)));
    return 0;
  };
  C.exit.builtin = true;
  C.logout = function (ctx) { return C.exit(ctx); };
  C.logout.builtin = true;

  function whichPath(ctx, name) {
    for (const dir of (ctx.sh.env.PATH || '').split(':').filter(Boolean)) {
      const p = U.join(dir, name);
      const lk = ctx.fs.lookup(p, ctx.user);
      if (!lk.e && lk.n.t === 'f' && lk.n.m & 0o111) return p;
    }
    return null;
  }

  C.which = function (ctx) {
    const names = ctx.args.filter((a) => a[0] !== '-');
    if (!names.length) return 1;
    let rc = 0;
    names.forEach((n) => { const p = whichPath(ctx, n); if (p) ctx.out(p + '\n'); else rc = 1; });
    return rc;
  };

  C.type = function (ctx) {
    let rc = 0;
    for (const n of ctx.args) {
      const c = C[n], p = whichPath(ctx, n);
      if (ctx.sh.aliases[n] !== undefined) ctx.out(`${n} is aliased to \`${ctx.sh.aliases[n]}'\n`);
      else if (c && (c.builtin || c.game)) ctx.out(`${n} is a shell builtin\n`);
      else if (p) ctx.out(`${n} is ${p}\n`);
      else { ctx.err(`bash: type: ${n}: not found`); rc = 1; }
    }
    return rc;
  };
  C.type.builtin = true;

  function manPage(name) {
    const m = M[name], H = T.manH[lang()] || T.manH.fr;
    const [first, ...more] = tr(m).split('\n');
    const B = U.C.bold, R = U.C.r, IND = '       ';
    const head = `${name.toUpperCase()}(1)`, title = tr(T.manTitle);
    const gap = Math.max(2, Math.floor((64 - 2 * head.length - title.length) / 2));
    let s = `${head}${' '.repeat(gap)}${title}${' '.repeat(gap)}${head}\n\n`;
    s += `${B}${H.name}${R}\n${IND}${name} - ${first}\n\n`;
    s += `${B}${H.syn}${R}\n${IND}${m.syn}\n`;
    if (more.length) s += `\n${B}${H.desc}${R}\n${more.map((l) => IND + l).join('\n')}\n`;
    if (m.ex && m.ex.length) s += `\n${B}${H.ex}${R}\n${m.ex.map((l) => IND + '$ ' + l).join('\n')}\n`;
    return s;
  }
  K.manPage = manPage;

  C.man = function (ctx) {
    const n = ctx.args.filter((a) => a[0] !== '-')[0];
    if (!n) { ctx.err("What manual page do you want?\nFor example, try 'man man'."); return 1; }
    if (!M[n]) { ctx.err(`No manual entry for ${n}`); return 16; }
    ctx.out(manPage(n));
    return 0;
  };

  const CATS = [
    [{ fr: 'Navigation', kr: 'Navigasyon' }, 'pwd cd ls tree'],
    [{ fr: 'Fichiers et dossiers', kr: 'Fichye ak dosye' }, 'cat less head tail touch mkdir rmdir cp mv rm nano file stat'],
    [{ fr: 'Recherche et filtres', kr: 'Rechèch ak filtè' }, 'grep find sort uniq wc cut tr tee rev base64 seq echo'],
    [{ fr: 'Permissions et utilisateurs', kr: 'Pèmisyon ak itilizatè' }, 'chmod chown sudo su whoami id groups'],
    [{ fr: 'Système', kr: 'Sistèm' }, 'uname hostname date uptime ps df free apt'],
    [{ fr: 'Réseau (simulé)', kr: 'Rezo (similasyon)' }, 'ping ip ifconfig route arp netstat ss traceroute nslookup host dig curl wget ssh'],
    [{ fr: 'Shell', kr: 'Shell' }, 'man help history alias unalias export unset env printenv which type clear exit'],
  ];

  C.help = function (ctx) {
    const n = ctx.args[0];
    if (n) {
      if (!M[n]) { ctx.err(`bash: help: no help topics match \`${n}'.  Try \`man ${n}'.`); return 1; }
      ctx.out(`${n}: ${M[n].syn}\n    ${tr(M[n]).split('\n').join('\n    ')}\n`);
      return 0;
    }
    ctx.out(paint(ctx, U.C.bold, tr(T.helpTitle)) + '\n\n');
    const section = (label, names) => ctx.out(paint(ctx, U.C.yel, label) + '\n  ' + names.join('  ') + '\n\n');
    CATS.forEach(([lab, names]) => section(tr(lab), names.split(' ').filter((x) => C[x])));
    const game = Object.keys(C).filter((x) => C[x].game && (!C[x].lang || C[x].lang === lang()));
    if (game.length) section(tr(T.helpGame), game);
    ctx.out(tr(T.helpFoot) + '\n');
    return 0;
  };
  C.help.builtin = true;

  /* ------------------------------------------------------------------ */
  /* Pakè: apt, cowsay, fortune                                          */
  /* ------------------------------------------------------------------ */
  const pkgNames = () => [...new Set(Object.keys(C).map((n) => C[n].pkg).filter(Boolean))].sort();
  const pkgCmds = (pkg) => Object.keys(C).filter((n) => C[n].pkg === pkg);
  const PKG_VER = '1.0-tishell1';

  C.apt = function (ctx) {
    const sh = ctx.sh, me = ctx.name;
    const a = ctx.args.filter((x) => x[0] !== '-');
    const sub = a.shift();
    const needRoot = () => {
      if (ctx.user === 'root') return false;
      ctx.err('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)');
      ctx.err('E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?');
      ctx.err(dim(tr(T.aptHint)));
      return true;
    };
    const reading = 'Reading package lists... Done\nBuilding dependency tree... Done\nReading state information... Done\n';
    switch (sub) {
      case 'update':
        if (needRoot()) return 100;
        ctx.out('Hit:1 http://depo.tishell.ht/tishell stable InRelease\n' + reading + 'All packages are up to date.\n');
        return 0;
      case 'upgrade':
        if (needRoot()) return 100;
        ctx.out(reading + 'Calculating upgrade... Done\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n');
        return 0;
      case 'list':
        ctx.out('Listing... Done\n');
        pkgNames().forEach((p) => {
          const inst = sh.pkgs.includes(p);
          if (inst || !ctx.args.includes('--installed')) ctx.out(`${p}/stable ${PKG_VER} all${inst ? ' [installed]' : ''}\n`);
        });
        return 0;
      case 'install': {
        if (needRoot()) return 100;
        ctx.out(reading);
        const unknown = a.find((p) => !pkgNames().includes(p));
        if (unknown) { ctx.err(`E: Unable to locate package ${unknown}`); return 100; }
        const fresh = a.filter((p) => !sh.pkgs.includes(p));
        a.filter((p) => sh.pkgs.includes(p)).forEach((p) => ctx.out(`${p} is already the newest version (${PKG_VER}).\n`));
        if (fresh.length) {
          ctx.out(`The following NEW packages will be installed:\n  ${fresh.join(' ')}\n`);
          ctx.out(`0 upgraded, ${fresh.length} newly installed, 0 to remove and 0 not upgraded.\n`);
          fresh.forEach((p, i) => {
            ctx.out(`Get:${i + 1} http://depo.tishell.ht/tishell stable/main all ${p} all ${PKG_VER} [18.6 kB]\n`);
            ctx.out(`Selecting previously unselected package ${p}.\nUnpacking ${p} (${PKG_VER}) ...\nSetting up ${p} (${PKG_VER}) ...\n`);
            sh.pkgs.push(p);
            pkgCmds(p).forEach((c) => ['/usr/bin/', '/bin/'].forEach((d) => ctx.fs.forcePut(d + c, K.F('\x7fELF (binaire simulé TiShell)\n', 'root', 0o755))));
          });
        } else ctx.out('0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n');
        return 0;
      }
      case 'remove': case 'purge': {
        if (needRoot()) return 100;
        ctx.out(reading);
        const unknown = a.find((p) => !pkgNames().includes(p));
        if (unknown) { ctx.err(`E: Unable to locate package ${unknown}`); return 100; }
        a.forEach((p) => {
          const i = sh.pkgs.indexOf(p);
          if (i < 0) { ctx.out(`Package '${p}' is not installed, so not removed\n`); return; }
          sh.pkgs.splice(i, 1);
          pkgCmds(p).forEach((c) => ['/usr/bin/', '/bin/'].forEach((d) => ctx.fs.forceDel(d + c)));
          ctx.out(`Removing ${p} (${PKG_VER}) ...\n`);
        });
        return 0;
      }
      case undefined:
        ctx.out(`${me} 2.6.1 (amd64)\nUsage: ${me} [options] command\n\nMost used commands:\n  list - list packages based on package names\n  install - install packages\n  remove - remove packages\n  update - update list of available packages\n  upgrade - upgrade the system by installing/upgrading packages\n`);
        return 0;
      case 'search': case 'show': case 'policy':
        return C['apt-cache'] ? C['apt-cache'](Object.assign({}, ctx, { args: [sub].concat(a) })) : 1;
      case 'clean': case 'autoclean': case 'autoremove':
        if (needRoot()) return 100;
        ctx.out(sub === 'autoremove' ? reading + '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n' : '');
        return 0;
      default:
        ctx.err(`E: Invalid operation ${sub}`);
        return 100;
    }
  };
  C['apt-get'] = function (ctx) { return C.apt(ctx); };

  function wrapText(text, width) {
    const lines = [];
    for (const para of text.split('\n')) {
      let cur = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        if (cur && (cur + ' ' + w).length > width) { lines.push(cur); cur = w; }
        else cur = cur ? cur + ' ' + w : w;
      }
      lines.push(cur);
    }
    while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  // Desen orijinal: yon kabrit (pa bèf GPL la)
  const KABRIT = [
    '     \\   ((  ))',
    '      \\   \\\\//',
    '         (o  o)________',
    '          \\__/         )~',
    '           ww |  |--|  |',
    '              |__|  |__|',
  ];

  C.cowsay = function (ctx) {
    const text = ctx.args.length ? ctx.args.join(' ') : (ctx.stdin || '').trim();
    if (!text) { ctx.err('cowsay: mete yon mesaj — egzanp: cowsay Bonjou'); return 1; }
    const L = wrapText(text, 39);
    const w = L.reduce((m, l) => Math.max(m, [...l].length), 0);
    const pad = (l) => l + ' '.repeat(w - [...l].length);
    ctx.out(' ' + '_'.repeat(w + 2) + '\n');
    if (L.length === 1) ctx.out(`< ${L[0]} >\n`);
    else L.forEach((l, i) => ctx.out(`${i === 0 ? '/' : i === L.length - 1 ? '\\' : '|'} ${pad(l)} ${i === 0 ? '\\' : i === L.length - 1 ? '/' : '|'}\n`));
    ctx.out(' ' + '-'.repeat(w + 2) + '\n' + KABRIT.join('\n') + '\n');
    return 0;
  };
  C.cowsay.pkg = 'cowsay';

  const PWOVEB = [
    'Piti piti zwazo fè nich li.', 'Dèyè mòn gen mòn.', 'Men anpil chay pa lou.', 'Sak vid pa kanpe.',
    'Bèl antèman pa di paradi.', 'Bay kou bliye, pote mak sonje.', 'Kreyòl pale, kreyòl konprann.',
    'Ti chen gen fòs devan kay mèt li.', 'Wòch nan dlo pa konnen doulè wòch nan solèy.', 'Lespwa fè viv.',
    'Yon sèl dwèt pa manje kalalou.', 'Chak jou pa dimanch.', 'Pwason gen konfyans nan dlo, men se dlo ki kuit li.',
    'Sa k rive koukouloukou a ka rive kakalanga tou.',
  ];
  C.fortune = function (ctx) { ctx.out(PWOVEB[Math.floor(Math.random() * PWOVEB.length)] + '\n'); return 0; };
  C.fortune.pkg = 'fortune';

  /* ------------------------------------------------------------------ */
  /* Paj man (fr / kr) — 1re ligne = résumé, lignes suivantes = détails  */
  /* ------------------------------------------------------------------ */
  function doc(names, syn, fr, kr, ex) {
    names.split(' ').forEach((n) => { M[n] = { syn: syn.split('%').join(n), fr, kr, ex: (ex || []).map((e) => e.split('%').join(n)) }; });
  }

  doc('pwd', 'pwd', "Affiche le dossier dans lequel tu te trouves (chemin absolu).",
    'Montre nan ki dosye ou ye (chemen absoli).', ['pwd']);
  doc('cd', 'cd [DOSSIER]',
    "Change de dossier courant.\nSans argument : retour au dossier personnel (~).\n`cd ..` remonte d'un niveau, `cd -` revient au dossier précédent.",
    'Chanje dosye kote w ye a.\nSan agiman: tounen nan dosye pèsonèl ou (~).\n`cd ..` monte yon nivo, `cd -` tounen nan dosye anvan an.',
    ['cd Documents', 'cd ..', 'cd /etc', 'cd -']);
  doc('ls', 'ls [OPTION]... [FICHIER]...',
    "Liste le contenu d'un dossier.\n-l  format long (permissions, propriétaire, taille, date)\n-a  montre aussi les fichiers cachés (qui commencent par un point)\n-A  comme -a, sans . et ..\n-h  tailles lisibles (K, M, G), avec -l\n-R  descend dans les sous-dossiers\n-d  le dossier lui-même, pas son contenu\n-t  tri par date, -S par taille, -r ordre inverse\n-1  un nom par ligne",
    'Montre sa ki nan yon dosye.\n-l  fòma long (pèmisyon, pwopriyetè, gwosè, dat)\n-a  montre fichye kache yo tou (sa ki kòmanse ak yon pwen)\n-A  tankou -a, san . ak ..\n-h  gwosè ki fasil pou li (K, M, G), ansanm ak -l\n-R  desann nan sou-dosye yo\n-d  dosye la li menm, pa sa ki ladan l\n-t  triye pa dat, -S pa gwosè, -r lòd ranvèse\n-1  yon non pa liy',
    ['ls', 'ls -la', 'ls -lh /etc', 'ls -R Documents']);
  doc('tree', 'tree [-a] [-d] [-L NIVEAU] [DOSSIER]...',
    "Affiche l'arborescence d'un dossier sous forme d'arbre.\n-a  avec les fichiers cachés\n-d  dossiers seulement\n-L N  s'arrête à N niveaux",
    'Montre tout sa ki anba yon dosye sou fòm yon pyebwa.\n-a  ak fichye kache yo\n-d  dosye sèlman\n-L N  rete sou N nivo',
    ['tree', 'tree -L 2 /home']);
  doc('cat', 'cat [-n] [FICHIER]...',
    "Affiche le contenu d'un ou plusieurs fichiers, bout à bout.\n-n  numérote les lignes\nUn fichier nommé `-` désigne l'entrée standard : pour lire un vrai fichier appelé `-`, écris `cat ./-`.",
    'Montre sa ki nan youn oswa plizyè fichye, youn dèyè lòt.\n-n  mete nimewo sou liy yo\nYon fichye ki rele `-` vle di antre estanda: pou li yon vrè fichye ki rele `-`, ekri `cat ./-`.',
    ['cat lisez-moi.txt', 'cat -n /etc/passwd', 'cat a.txt b.txt > tout.txt']);
  doc('less more', '% [FICHIER]...',
    "Affiche un fichier page par page (ici : tout le fichier d'un coup).",
    'Montre yon fichye paj pa paj (isit la: tout fichye a yon sèl kou).', ['% /etc/passwd']);
  doc('head', 'head [-n N] [FICHIER]...',
    "Affiche le début d'un fichier (10 lignes par défaut).\n-n N  les N premières lignes (raccourci : -N)\n-n -N tout sauf les N dernières lignes\n-c N  les N premiers caractères",
    'Montre kòmansman yon fichye (10 liy pa defo).\n-n N  N premye liy yo (rakousi: -N)\n-n -N tout eksepte N dènye liy yo\n-c N  N premye karaktè yo',
    ['head -n 5 journal.log', 'head -3 /etc/passwd']);
  doc('tail', 'tail [-n N] [FICHIER]...',
    "Affiche la fin d'un fichier (10 lignes par défaut).\n-n N   les N dernières lignes (raccourci : -N)\n-n +N  à partir de la ligne N\nPour extraire une seule ligne : `head -n 137 f | tail -n 1`.",
    'Montre finisman yon fichye (10 liy pa defo).\n-n N   N dènye liy yo (rakousi: -N)\n-n +N  kòmanse nan liy N\nPou pran yon sèl liy: `head -n 137 f | tail -n 1`.',
    ['tail -n 5 journal.log', 'tail -n +20 done.txt']);
  doc('touch', 'touch FICHIER...',
    "Crée un fichier vide, ou met à jour la date d'un fichier existant.",
    'Kreye yon fichye vid, oswa mete dat yon fichye ki egziste deja ajou.', ['touch nòt.txt']);
  doc('mkdir', 'mkdir [-p] DOSSIER...',
    "Crée un ou plusieurs dossiers.\n-p  crée aussi les dossiers parents manquants, sans erreur si le dossier existe déjà",
    'Kreye youn oswa plizyè dosye.\n-p  kreye dosye paran ki manke yo tou, san erè si dosye la egziste deja',
    ['mkdir projet', 'mkdir -p projet/src/lib']);
  doc('rmdir', 'rmdir DOSSIER...',
    "Supprime un dossier vide. Pour un dossier non vide, utilise `rm -r`.",
    'Efase yon dosye ki vid. Pou yon dosye ki pa vid, sèvi ak `rm -r`.', ['rmdir vye-dosye']);
  doc('cp', 'cp [-r] SOURCE... DESTINATION',
    "Copie des fichiers ou des dossiers.\n-r  copie un dossier avec tout son contenu\nSi DESTINATION est un dossier, la copie est placée dedans.",
    'Kopye fichye oswa dosye.\n-r  kopye yon dosye ak tout sa ki ladan l\nSi DESTINASYON an se yon dosye, kopi a ale ladan l.',
    ['cp original.txt copie.txt', 'cp -r projet projet-sov', 'cp a.txt b.txt Documents/']);
  doc('mv', 'mv SOURCE... DESTINATION',
    "Déplace ou renomme des fichiers et des dossiers.\nSi DESTINATION est un dossier, la source est déplacée dedans ; sinon elle est renommée.",
    'Deplase oswa chanje non fichye ak dosye.\nSi DESTINASYON an se yon dosye, sous la ale ladan l; sinon li chanje non.',
    ['mv vye.txt nouvo.txt', 'mv vieux.log archives/']);
  doc('rm', 'rm [-r] [-f] FICHIER...',
    "Supprime des fichiers. Attention : il n'y a pas de corbeille.\n-r  supprime un dossier et tout son contenu\n-f  ignore les fichiers absents, ne pose pas de question",
    'Efase fichye. Atansyon: pa gen poubèl.\n-r  efase yon dosye ak tout sa ki ladan l\n-f  pa di anyen si fichye a pa la, pa poze kesyon',
    ['rm bouyon.txt', 'rm *.tmp', 'rm -r vye-projet']);
  doc('nano vi vim', '% [FICHIER]',
    "Ouvre l'éditeur de texte.\nCtrl-O enregistre, Ctrl-X quitte.",
    'Ouvri editè tèks la.\nCtrl-O anrejistre, Ctrl-X soti.', ['% nòt.txt']);
  doc('file', 'file FICHIER...', "Devine le type d'un fichier d'après son contenu.",
    'Devine ki kalite fichye sa ye dapre sa ki ladan l.', ['file lisez-moi.txt', 'file /usr/bin/ls']);
  doc('stat', 'stat FICHIER...',
    "Affiche toutes les informations d'un fichier : taille, permissions (octal et lettres), propriétaire, dates.",
    'Montre tout enfòmasyon sou yon fichye: gwosè, pèmisyon (oktal ak lèt), pwopriyetè, dat.', ['stat lisez-moi.txt']);
  doc('echo', 'echo [-n] [-e] [TEXTE]...',
    "Affiche du texte.\n-n  sans retour à la ligne final\n-e  interprète \\n, \\t, \\e (couleurs)\nLes variables sont remplacées par leur valeur : `echo $HOME`.",
    'Ekri yon tèks sou ekran an.\n-n  san retou alaliy nan fen an\n-e  konprann \\n, \\t, \\e (koulè)\nVaryab yo ranplase pa valè yo: `echo $HOME`.',
    ['echo Bonjou', 'echo $USER', 'echo "premye liy" > nòt.txt']);
  doc('grep egrep fgrep', '% [OPTION]... MOTIF [FICHIER]...',
    "Affiche les lignes qui contiennent un motif (expression régulière).\n-i  ignore majuscules/minuscules\n-n  numéro de ligne\n-v  lignes qui ne correspondent PAS\n-c  compte les lignes\n-r  cherche dans tout un dossier\n-l  noms des fichiers seulement\n-o  seulement la partie trouvée\n-w  mot entier, -x ligne entière\n-E  expressions étendues (| + ? sans antislash), -F texte littéral",
    'Montre liy ki gen yon modèl ladan yo (ekspresyon regilye).\n-i  pa fè diferans ant majiskil ak miniskil\n-n  nimewo liy\n-v  liy ki PA koresponn\n-c  konte liy yo\n-r  chèche nan tout yon dosye\n-l  non fichye yo sèlman\n-o  sèlman moso ki jwenn nan\n-w  mo antye, -x liy antye\n-E  ekspresyon etandi (| + ? san antislach), -F tèks jan l ye a',
    ['% SECRET journal.log', '% -in erè journal.log', '% -r TODO projet/', 'cat /etc/passwd | % bash']);
  doc('find', 'find [CHEMIN]... [TEST]...',
    "Cherche des fichiers dans une arborescence.\n-name MOTIF   nom (jokers * ?, entre guillemets), -iname sans casse\n-type f|d     fichier ou dossier\n-size N[ckMG] taille : c octets, k Ko ; +N plus grand, -N plus petit\n-user NOM, -group NOM   propriétaire, groupe\n-perm MODE    permissions exactes (-MODE : au moins ces bits)\n-empty        vide\n-maxdepth N, -mindepth N   profondeur\n! TEST        inverse un test ; -o signifie « ou »\n-exec CMD {} \\;   lance CMD sur chaque résultat",
    'Chèche fichye nan yon pyebwa dosye.\n-name MODÈL   non (jokè * ?, nan gimè), -iname san diferans majiskil\n-type f|d     fichye oswa dosye\n-size N[ckMG] gwosè: c okte, k Ko; +N pi gwo, -N pi piti\n-user NON, -group NON   pwopriyetè, gwoup\n-perm MÒD     pèmisyon egzak (-MÒD: omwen bit sa yo)\n-empty        vid\n-maxdepth N, -mindepth N   pwofondè\n! TÈS         ranvèse yon tès; -o vle di «oswa»\n-exec KMD {} \\;   lanse KMD sou chak rezilta',
    ['find . -name "*.txt"', 'find /var -user bandi -size 1033c', 'find . -type f -empty', 'find . -name "*.log" -exec cat {} \\;']);
  doc('sort', 'sort [-r] [-n] [-u] [-k N] [-t SEP] [FICHIER]...',
    "Trie les lignes.\n-n  tri numérique\n-r  ordre inverse\n-u  supprime les doublons\n-k N  trie sur la colonne N, -t SEP séparateur de colonnes\n-f  ignore majuscules/minuscules",
    'Triye liy yo.\n-n  triye pa chif\n-r  lòd ranvèse\n-u  retire doub yo\n-k N  triye sou kolòn N, -t SEP separatè kolòn\n-f  pa fè diferans ant majiskil ak miniskil',
    ['sort non.txt', 'sort -n -r nòt.txt', 'sort -t: -k3 -n /etc/passwd']);
  doc('uniq', 'uniq [-c] [-d] [-u] [FICHIER]',
    "Fusionne les lignes identiques qui se suivent. Trie d'abord avec `sort` : seules les lignes voisines sont comparées.\n-c  compte les répétitions\n-d  seulement les lignes répétées\n-u  seulement les lignes uniques",
    'Mete ansanm liy idantik ki youn dèyè lòt. Triye ak `sort` anvan: se sèlman liy vwazen yo li konpare.\n-c  konte konbe fwa yo repete\n-d  sèlman liy ki repete\n-u  sèlman liy ki parèt yon sèl fwa',
    ['sort fwi.txt | uniq', 'sort fwi.txt | uniq -c', 'sort fwi.txt | uniq -u']);
  doc('wc', 'wc [-l] [-w] [-c] [FICHIER]...',
    "Compte les lignes, les mots et les octets.\n-l  lignes seulement\n-w  mots seulement\n-c  octets seulement (-m : caractères)",
    'Konte liy, mo ak okte.\n-l  liy sèlman\n-w  mo sèlman\n-c  okte sèlman (-m: karaktè)',
    ['wc -l journal.log', 'ls | wc -l']);
  doc('cut', 'cut -f LISTE [-d SEP] [FICHIER]...',
    "Extrait des colonnes de chaque ligne.\n-d SEP  séparateur (tabulation par défaut)\n-f LISTE  colonnes : 1  1,3  2-4  3-\n-c LISTE  positions de caractères",
    'Pran kèk kolòn nan chak liy.\n-d SEP  separatè (tabilasyon pa defo)\n-f LIS  kolòn: 1  1,3  2-4  3-\n-c LIS  pozisyon karaktè',
    ['cut -d: -f1 /etc/passwd', 'cut -c1-10 done.txt']);
  doc('tr', 'tr [-d] [-s] ENSEMBLE1 [ENSEMBLE2]',
    "Remplace ou supprime des caractères lus sur l'entrée standard.\n-d  supprime les caractères de ENSEMBLE1\n-s  réduit les répétitions à un seul caractère\nPlages : a-z, A-Z, 0-9. Classes : [:lower:] [:upper:] [:digit:] [:space:].",
    'Ranplase oswa efase karaktè li li sou antre estanda.\n-d  efase karaktè ki nan ANSANM1\n-s  redui repetisyon yo a yon sèl karaktè\nPlaj: a-z, A-Z, 0-9. Klas: [:lower:] [:upper:] [:digit:] [:space:].',
    ['echo bonjou | tr a-z A-Z', 'cat f.txt | tr -d "0-9"', 'echo "a   b" | tr -s " "']);
  doc('tee', 'tee [-a] FICHIER...',
    "Copie l'entrée standard à la fois vers l'écran et vers un fichier.\n-a  ajoute à la fin du fichier au lieu de l'écraser",
    'Kopye antre estanda a sou ekran an AK nan yon fichye an menm tan.\n-a  ajoute nan fen fichye a olye li efase l',
    ['ls | tee lis.txt', 'echo liy | tee -a journal.log']);
  doc('rev', 'rev [FICHIER]...', 'Inverse les caractères de chaque ligne.', 'Vire karaktè chak liy lanvè.', ['echo tishell | rev']);
  doc('base64', 'base64 [-d] [FICHIER]',
    "Encode en base64, ou décode avec -d.\nLe base64 n'est pas un chiffrement : n'importe qui peut le décoder.",
    'Kode an base64, oswa dekode ak -d.\nBase64 pa yon chifreman: nenpòt moun ka dekode l.',
    ['base64 -d sekre.b64', 'echo Bonjou | base64']);
  doc('seq', 'seq [PREMIER [PAS]] DERNIER', 'Affiche une suite de nombres.', 'Ekri yon seri nimewo.', ['seq 5', 'seq 2 2 10']);
  doc('chmod', 'chmod [-R] MODE FICHIER...',
    "Change les permissions d'un fichier (réservé à son propriétaire ou à root).\nMode symbolique : u (propriétaire) g (groupe) o (autres) a (tous), puis + - =, puis r w x.\nMode octal : r=4 w=2 x=1, un chiffre pour chacun de u, g, o (ex. 644 = rw-r--r--).\n-R  applique à tout un dossier",
    'Chanje pèmisyon yon fichye (se sèlman pwopriyetè a oswa root ki ka fè sa).\nMòd senbolik: u (pwopriyetè) g (gwoup) o (lòt moun) a (tout moun), apre sa + - =, apre sa r w x.\nMòd oktal: r=4 w=2 x=1, yon chif pou chak nan u, g, o (egz. 644 = rw-r--r--).\n-R  aplike sou tout yon dosye',
    ['chmod u+x lancer.sh', 'chmod 644 nòt.txt', 'chmod go-w,a+r fichye', 'chmod -R 755 projet']);
  doc('chown', 'chown [-R] PROPRIÉTAIRE[:GROUPE] FICHIER...',
    "Change le propriétaire (et le groupe) d'un fichier. Réservé à root : utilise `sudo`.",
    'Chanje pwopriyetè (ak gwoup) yon fichye. Se root sèlman ki ka fè sa: sèvi ak `sudo`.',
    ['sudo chown etidyan fichye', 'sudo chown -R www-data:www-data /var/www']);
  doc('sudo', 'sudo COMMANDE  |  sudo -i',
    "Exécute une commande avec les droits de root (l'administrateur).\n`sudo -i` ouvre un shell root ; `exit` pour en sortir.\nSeuls les membres du groupe sudo y ont droit.",
    'Egzekite yon kòmand ak dwa root (administratè a).\n`sudo -i` ouvri yon shell root; `exit` pou soti ladan l.\nSe sèlman manm gwoup sudo a ki gen dwa sa a.',
    ['sudo cat /root/drapeau.txt', 'sudo apt install cowsay', 'sudo -i']);
  doc('su', 'su [UTILISATEUR]', "Change d'utilisateur (demande son mot de passe). Ici, passe plutôt par `sudo -i`.",
    'Chanje itilizatè (li mande modpas li). Isit la, pito w pase pa `sudo -i`.', ['su']);
  doc('whoami', 'whoami', "Affiche ton nom d'utilisateur.", 'Montre non itilizatè w.', ['whoami', 'sudo whoami']);
  doc('id', 'id [UTILISATEUR]', "Affiche l'identifiant (uid), le groupe principal (gid) et tous les groupes d'un utilisateur.",
    'Montre idantifyan (uid), gwoup prensipal (gid) ak tout gwoup yon itilizatè.', ['id', 'id bandi']);
  doc('groups', 'groups [UTILISATEUR]', "Affiche les groupes d'un utilisateur.", 'Montre gwoup yon itilizatè.', ['groups']);
  doc('uname', 'uname [-a]', "Affiche le nom du système.\n-a  tout : noyau, nom de machine, version, architecture\n-r  version du noyau",
    'Montre non sistèm nan.\n-a  tout bagay: nwayo, non machin, vèsyon, achitekti\n-r  vèsyon nwayo a', ['uname -a']);
  doc('hostname', 'hostname', 'Affiche le nom de la machine.', 'Montre non machin nan.', ['hostname']);
  doc('date', 'date [+FORMAT]', "Affiche la date et l'heure.\nFormat : %Y année, %m mois, %d jour, %H heure, %M minute, %S seconde, %F = %Y-%m-%d.",
    'Montre dat ak lè.\nFòma: %Y ane, %m mwa, %d jou, %H lè, %M minit, %S segonn, %F = %Y-%m-%d.', ['date', 'date +%F', 'date "+%H:%M"']);
  doc('uptime', 'uptime', 'Affiche depuis combien de temps la machine tourne et sa charge.',
    'Montre depi konbe tan machin nan ap mache ak chay li.', ['uptime']);
  doc('ps', 'ps [aux]', "Liste les processus en cours.\n`ps aux` montre ceux de tous les utilisateurs.",
    'Bay lis pwosesis k ap mache yo.\n`ps aux` montre pa tout itilizatè yo.', ['ps', 'ps aux']);
  doc('df', 'df [-h]', "Affiche l'espace disque utilisé et disponible.\n-h  tailles lisibles",
    'Montre espas disk ki itilize ak sa ki rete.\n-h  gwosè ki fasil pou li', ['df -h']);
  doc('free', 'free [-h]', 'Affiche la mémoire vive utilisée et disponible.\n-h  tailles lisibles',
    'Montre memwa vivan ki itilize ak sa ki rete.\n-h  gwosè ki fasil pou li', ['free -h']);
  doc('apt apt-get', '% install|remove|update|list [PAQUET]...',
    "Gère les paquets logiciels.\ninstall, remove et update demandent les droits root (sudo).\nPaquets disponibles ici : cowsay, fortune, nmap.",
    'Jere pakè lojisyèl yo.\ninstall, remove ak update mande dwa root (sudo).\nPakè ki disponib isit la: cowsay, fortune, nmap.',
    ['sudo % install cowsay', '% list']);
  doc('cowsay', 'cowsay MESSAGE', 'Fait parler un cabri (kabrit).', 'Fè yon kabrit pale.', ['cowsay Bonjou', 'fortune | cowsay']);
  doc('fortune', 'fortune', 'Affiche un proverbe haïtien au hasard.', 'Bay yon pwovèb ayisyen owaza.', ['fortune']);
  doc('man', 'man COMMANDE', "Affiche le manuel d'une commande.", 'Montre manyèl yon kòmand.', ['man ls', 'man grep']);
  doc('help', 'help [COMMANDE]', 'Liste les commandes disponibles, ou résume une commande.',
    'Bay lis kòmand ki disponib yo, oswa rezime yon kòmand.', ['help', 'help cd']);
  doc('history', 'history [N] | history -c',
    "Affiche les commandes déjà tapées.\n`!!` relance la dernière, `!N` relance la numéro N.\n-c  efface l'historique",
    'Montre kòmand ou te tape deja.\n`!!` relanse dènye a, `!N` relanse nimewo N.\n-c  efase istwa a', ['history', 'history 10', '!!']);
  doc('alias', "alias [NOM='COMMANDE']", "Crée un raccourci pour une commande. Sans argument : liste les alias.",
    'Kreye yon rakousi pou yon kòmand. San agiman: bay lis alias yo.', ["alias ll='ls -la'", 'alias']);
  doc('unalias', 'unalias NOM...', 'Supprime un alias (-a : tous).', 'Retire yon alias (-a: tout).', ['unalias ll']);
  doc('export', 'export NOM[=VALEUR]...',
    "Crée une variable d'environnement, visible par les commandes lancées ensuite.",
    'Kreye yon varyab anviwònman, ke kòmand ou lanse apre yo ka wè.', ['export EDITOR=nano', 'export']);
  doc('unset', 'unset NOM...', 'Supprime une variable.', 'Efase yon varyab.', ['unset SECRET']);
  doc('env', 'env', "Affiche toutes les variables d'environnement.", 'Montre tout varyab anviwònman yo.', ['env', 'env | grep SECRET']);
  doc('printenv', 'printenv [NOM]...', "Affiche la valeur d'une variable d'environnement (ou toutes).",
    'Montre valè yon varyab anviwònman (oswa tout).', ['printenv HOME']);
  doc('which', 'which COMMANDE...', "Affiche le chemin du programme qui serait exécuté.", 'Montre chemen pwogram ki ta pral egzekite a.', ['which ls']);
  doc('type', 'type NOM...', "Indique ce qu'est un nom : alias, commande interne du shell ou programme.",
    'Di sa yon non ye: alias, kòmand entèn shell la oswa pwogram.', ['type cd', 'type ls', 'type ll']);
  doc('clear', 'clear', "Efface l'écran (raccourci : Ctrl-L).", 'Netwaye ekran an (rakousi: Ctrl-L).', ['clear']);
  doc('exit logout', '%', 'Quitte le shell courant (par exemple le shell root ouvert avec `sudo -i`).',
    'Soti nan shell kote w ye a (pa egzanp shell root ou te ouvri ak `sudo -i`).', ['%']);
  doc('sleep', 'sleep SECONDES', "Attend un certain temps (ici : n'attend pas).", 'Tann yon ti tan (isit la: li pa tann).', ['sleep 1']);
  doc('true', 'true', 'Ne fait rien et réussit (code de sortie 0).', 'Pa fè anyen epi li reyisi (kòd sòti 0).', ['true && echo wi']);
  doc('false', 'false', 'Ne fait rien et échoue (code de sortie 1).', 'Pa fè anyen epi li echwe (kòd sòti 1).', ['false || echo non']);

  /* ------------------------------------------------------------------ */
  /* Rezo — SIMILASYON: yon ti rezo imajinè, okenn vrè pakè pa soti      */
  /* ------------------------------------------------------------------ */
  // Adresses publiques prises dans les plages réservées à la documentation (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24).
  const NET = {
    ip: '192.168.1.42', mask: 24, bcast: '192.168.1.255', mac: '02:42:c0:a8:01:2a', gw: '192.168.1.1', dns: '1.1.1.1',
    hosts: [
      { n: ['localhost'], ip: '127.0.0.1', kind: 'lo', ports: [[22, 'ssh'], [80, 'http']] },
      { n: ['tishell'], ip: '192.168.1.42', kind: 'lo', ports: [[22, 'ssh'], [80, 'http']] },
      { n: ['passerelle.lan', 'passerelle', '_gateway'], ip: '192.168.1.1', kind: 'lan', mac: '02:42:c0:a8:01:01', ports: [[53, 'domain'], [80, 'http'], [443, 'https']] },
      { n: ['serveur.lan', 'serveur'], ip: '192.168.1.10', kind: 'lan', mac: '02:42:c0:a8:01:0a', ports: [[22, 'ssh'], [80, 'http'], [3306, 'mysql']] },
      { n: ['imprimante.lan', 'imprimante'], ip: '192.168.1.20', kind: 'lan', mac: '02:42:c0:a8:01:14', ports: [[80, 'http'], [631, 'ipp'], [9100, 'jetdirect']] },
      { n: ['intranet.lan', 'intranet'], ip: '192.168.1.30', kind: 'lan', mac: '02:42:c0:a8:01:1e', ports: [[80, 'http'], [443, 'https']] },
      { n: ['tishell.ht', 'www.tishell.ht'], ip: '203.0.113.10', kind: 'net', ports: [[80, 'http'], [443, 'https']] },
      { n: ['ecole.ht', 'www.ecole.ht'], ip: '203.0.113.25', kind: 'net', ports: [[22, 'ssh'], [80, 'http'], [443, 'https']] },
      { n: ['exemple.ht'], ip: '198.51.100.7', kind: 'net', ports: [[80, 'http'], [443, 'https']] },
      { n: ['example.com', 'www.example.com'], ip: '192.0.2.34', kind: 'net', ports: [[80, 'http'], [443, 'https']] },
      { n: ['one.one.one.one'], ip: '1.1.1.1', kind: 'net', ports: [[53, 'domain'], [443, 'https']] },
      { n: ['dns.google'], ip: '8.8.8.8', kind: 'net', ports: [[53, 'domain'], [443, 'https']] },
    ],
    sites: {
      'tishell.ht': '<!doctype html>\n<html lang="fr">\n<head><title>TiShell OS</title></head>\n<body>\n  <h1>TiShell OS</h1>\n  <p>Un système Linux simulé pour apprendre le terminal.</p>\n  <p>Cette page fait partie de la simulation : elle n\'existe pas sur internet.</p>\n</body>\n</html>\n',
      'ecole.ht': '<!doctype html>\n<html lang="fr">\n<head><title>École (site fictif)</title></head>\n<body>\n  <h1>Bienvenue à l\'école</h1>\n  <ul>\n    <li>Cours de Linux : lundi 8h</li>\n    <li>Cours de réseau : mercredi 10h</li>\n  </ul>\n</body>\n</html>\n',
      'exemple.ht': '<!doctype html>\n<html><body><h1>Exemple</h1><p>Domaine fictif pour les exercices.</p></body></html>\n',
      'example.com': '<!doctype html>\n<html><head><title>Example Domain</title></head>\n<body><h1>Example Domain</h1><p>This domain is for use in illustrative examples.</p></body></html>\n',
    },
  };
  K.NET = NET;
  T.netNote = {
    fr: 'Réseau simulé : les adresses, les machines et les réponses sont fictives. Rien ne sort de ton appareil.',
    kr: 'Rezo similasyon: adrès yo, machin yo ak repons yo envante. Anyen pa soti nan aparèy ou.',
  };
  T.ssh = {
    fr: '(Réseau simulé : aucune machine distante n\'accepte de connexion ici.)',
    kr: '(Rezo similasyon: pa gen okenn machin byen lwen ki aksepte koneksyon isit la.)',
  };

  const isIp = (s) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every((x) => +x <= 255);
  const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  const lanIp = (ip) => ip.startsWith('192.168.1.');

  /** Nom ou adresse → {n, ip, kind, ports, name} ; kind 'down' = adresse sans machine ; null = nom inconnu. */
  function resolve(ctx, target) {
    const t = String(target || '').toLowerCase().replace(/\.$/, '');
    if (!t) return null;
    const byIp = (ip) => NET.hosts.find((h) => h.ip === ip) || (ip.startsWith('127.') ? NET.hosts[0] : null);
    if (isIp(t)) {
      const h = byIp(t);
      return h ? Object.assign({ name: h.n[0] }, h) : { n: [t], name: t, ip: t, kind: 'down', ports: [] };
    }
    // /etc/hosts passe avant le DNS, comme sur un vrai système
    const f = ctx.fs.get('/etc/hosts');
    if (f && f.t === 'f') {
      for (const line of U.lines(f.s)) {
        const p = line.replace(/#.*/, '').trim().split(/\s+/);
        if (p.length > 1 && isIp(p[0]) && p.slice(1).some((x) => x.toLowerCase() === t)) {
          const h = byIp(p[0]);
          return h ? Object.assign({}, h, { name: t }) : { n: [t], name: t, ip: p[0], kind: 'down', ports: [] };
        }
      }
    }
    const h = NET.hosts.find((x) => x.n.includes(t));
    return h ? Object.assign({ name: t }, h) : null;
  }

  function rtts(e, n, salt) {
    const r = U.rng(hash(e.ip + (salt || '')));
    const base = e.kind === 'lo' ? 0.03 : e.kind === 'lan' ? 0.4 + r() * 0.6 : 18 + r() * 60;
    const jit = e.kind === 'lo' ? 0.04 : e.kind === 'lan' ? 0.5 : 6;
    return Array.from({ length: n }, () => base + r() * jit);
  }
  const ms = (x) => (x < 1 ? x.toFixed(3) : x < 10 ? x.toFixed(2) : x.toFixed(1));

  C.ping = function (ctx) {
    const g = getopts(ctx.args, { flags: 'q46nv', val: 'ciWws' });
    if (optErr(ctx, g)) return 2;
    const h = g.rest[0];
    if (!h) { ctx.err('ping: usage error: Destination address required'); return 2; }
    const n = g.o.c === undefined ? 4 : +g.o.c;
    if (!Number.isInteger(n) || n < 1) { ctx.err(`ping: invalid argument: '${g.o.c}': out of range: 1 <= value <= 9223372036854775807`); return 2; }
    const count = Math.min(n, 20);
    const e = resolve(ctx, h);
    if (!e) { ctx.err(`ping: ${h}: Name or service not known`); return 2; }
    const from = isIp(h) ? e.ip : `${e.name} (${e.ip})`;
    ctx.out(`PING ${isIp(h) ? e.ip : e.name} (${e.ip}) 56(84) bytes of data.\n`);
    const total = (count - 1) * 1001 + 3;
    if (e.kind === 'down') {
      const local = lanIp(e.ip);
      if (local && !g.o.q) for (let i = 1; i <= count; i++) ctx.out(`From ${NET.ip} icmp_seq=${i} Destination Host Unreachable\n`);
      ctx.out(`\n--- ${isIp(h) ? e.ip : e.name} ping statistics ---\n${count} packets transmitted, 0 received, ${local ? `+${count} errors, ` : ''}100% packet loss, time ${total}ms\n`);
      return 1;
    }
    const ts = rtts(e, count), ttl = e.kind === 'net' ? 54 : 64;
    if (!g.o.q) ts.forEach((x, i) => ctx.out(`64 bytes from ${from}: icmp_seq=${i + 1} ttl=${ttl} time=${ms(x)} ms\n`));
    const avg = ts.reduce((a, b) => a + b, 0) / count;
    const mdev = Math.sqrt(ts.reduce((a, b) => a + (b - avg) * (b - avg), 0) / count);
    ctx.out(`\n--- ${isIp(h) ? e.ip : e.name} ping statistics ---\n${count} packets transmitted, ${count} received, 0% packet loss, time ${total}ms\n`);
    ctx.out(`rtt min/avg/max/mdev = ${Math.min(...ts).toFixed(3)}/${avg.toFixed(3)}/${Math.max(...ts).toFixed(3)}/${mdev.toFixed(3)} ms\n`);
    return 0;
  };

  C.traceroute = function (ctx) {
    const h = ctx.args.filter((a) => a[0] !== '-')[0];
    if (!h) { ctx.err('Usage:\n  traceroute [ -46dFITnreAUDV ] host'); return 2; }
    const e = resolve(ctx, h);
    if (!e) { ctx.err(`${h}: Name or service not known\nCannot handle "host" cmdline arg \`${h}' on position 1 (argc 1)`); return 2; }
    ctx.out(`traceroute to ${e.name} (${e.ip}), 30 hops max, 60 byte packets\n`);
    const hops = [];
    if (e.kind === 'net' || (e.kind === 'down' && !lanIp(e.ip))) {
      hops.push({ name: '_gateway', ip: NET.gw, kind: 'lan' }, { name: '10.20.0.1', ip: '10.20.0.1', kind: 'net' }, { name: 'fai-pap-1.net.ht', ip: '100.64.5.1', kind: 'net' }, null,
        { name: 'transit-mia.net.example', ip: '198.51.100.254', kind: 'net' });
    }
    hops.push(e.kind === 'down' ? null : e);
    hops.forEach((x, i) => {
      const no = String(i + 1).padStart(2);
      if (!x) { ctx.out(`${no}  * * *\n`); return; }
      const t3 = rtts({ ip: x.ip, kind: x.kind === 'lo' ? 'lo' : i < 1 ? 'lan' : 'net' }, 3, String(i)).map((v) => v * (x.kind === 'lan' || x.kind === 'lo' ? 1 : (i + 1) / hops.length));
      ctx.out(`${no}  ${x.name || x.ip} (${x.ip})  ${t3.map((v) => ms(v) + ' ms').join('  ')}\n`);
    });
    return 0;
  };

  C.ifconfig = function (ctx) {
    const want = ctx.args.filter((a) => a[0] !== '-')[0];
    const eth = `eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500\n        inet ${NET.ip}  netmask 255.255.255.0  broadcast ${NET.bcast}\n        inet6 fe80::42:c0ff:fea8:12a  prefixlen 64  scopeid 0x20<link>\n        ether ${NET.mac}  txqueuelen 1000  (Ethernet)\n        RX packets 18452  bytes 21340112 (20.3 MiB)\n        RX errors 0  dropped 0  overruns 0  frame 0\n        TX packets 9127  bytes 1048233 (1023.6 KiB)\n        TX errors 0  dropped 0 overruns 0  carrier 0  collisions 0\n\n`;
    const lo = `lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536\n        inet 127.0.0.1  netmask 255.0.0.0\n        inet6 ::1  prefixlen 128  scopeid 0x10<host>\n        loop  txqueuelen 1000  (Local Loopback)\n        RX packets 248  bytes 20416 (19.9 KiB)\n        RX errors 0  dropped 0  overruns 0  frame 0\n        TX packets 248  bytes 20416 (19.9 KiB)\n        TX errors 0  dropped 0 overruns 0  carrier 0  collisions 0\n\n`;
    if (want && want !== 'eth0' && want !== 'lo') { ctx.err(`${want}: error fetching interface information: Device not found`); return 1; }
    ctx.out((want !== 'lo' ? eth : '') + (want !== 'eth0' ? lo : ''));
    return 0;
  };

  const neigh = () => NET.hosts.filter((h) => h.kind === 'lan');

  C.ip = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-');
    const sub = a[0] || '';
    const is = (word) => sub.length > 0 && word.startsWith(sub);
    if (is('address')) {
      ctx.out('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host\n       valid_lft forever preferred_lft forever\n' +
        `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    link/ether ${NET.mac} brd ff:ff:ff:ff:ff:ff\n    inet ${NET.ip}/${NET.mask} brd ${NET.bcast} scope global dynamic eth0\n       valid_lft 85432sec preferred_lft 85432sec\n    inet6 fe80::42:c0ff:fea8:12a/64 scope link\n       valid_lft forever preferred_lft forever\n`);
      return 0;
    }
    if (is('route')) { ctx.out(`default via ${NET.gw} dev eth0 proto dhcp src ${NET.ip} metric 100\n192.168.1.0/24 dev eth0 proto kernel scope link src ${NET.ip} metric 100\n`); return 0; }
    if (is('link')) {
      ctx.out('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n' +
        `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP mode DEFAULT group default qlen 1000\n    link/ether ${NET.mac} brd ff:ff:ff:ff:ff:ff\n`);
      return 0;
    }
    if (is('neighbour') || is('neighbor')) { neigh().forEach((h, i) => ctx.out(`${h.ip} dev eth0 lladdr ${h.mac} ${i ? 'STALE' : 'REACHABLE'}\n`)); return 0; }
    if (!sub) { ctx.err('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\nwhere  OBJECT := { address | link | neighbour | route }'); return 255; }
    ctx.err(`Object "${sub}" is unknown, try "ip help".`);
    return 1;
  };

  C.route = function (ctx) {
    ctx.out('Kernel IP routing table\nDestination     Gateway         Genmask         Flags Metric Ref    Use Iface\n' +
      `${(ctx.args.includes('-n') ? '0.0.0.0' : 'default').padEnd(15)} ${(ctx.args.includes('-n') ? NET.gw : '_gateway').padEnd(15)} 0.0.0.0         UG    100    0        0 eth0\n` +
      '192.168.1.0     0.0.0.0         255.255.255.0   U     100    0        0 eth0\n');
    return 0;
  };

  C.arp = function (ctx) {
    if (ctx.args.includes('-a')) { neigh().forEach((h) => ctx.out(`${ctx.args.includes('-n') ? '?' : h.n[0]} (${h.ip}) at ${h.mac} [ether] on eth0\n`)); return 0; }
    ctx.out('Address                  HWtype  HWaddress           Flags Mask            Iface\n');
    neigh().forEach((h) => ctx.out(`${(ctx.args.includes('-n') ? h.ip : h.n[0]).padEnd(24)} ether   ${h.mac}   C                     eth0\n`));
    return 0;
  };

  const LISTEN = [['tcp', '0.0.0.0:22', 'sshd', 212], ['tcp', '0.0.0.0:80', 'nginx', 401], ['tcp', '127.0.0.1:631', 'cupsd', 388], ['tcp6', ':::22', 'sshd', 212], ['udp', '0.0.0.0:68', 'dhclient', 301], ['udp', '127.0.0.53:53', 'systemd-resolve', 190]];

  // Un service arrêté (systemctl stop nginx) n'écoute plus
  const SVC_OF = { sshd: 'ssh', nginx: 'nginx', cupsd: 'cups', cron: 'cron' };
  const svcUp = (ctx, prog) => !SVC_OF[prog] || !ctx.sh.services || ctx.sh.services[SVC_OF[prog]] !== false;

  C.netstat = function (ctx) {
    const f = ctx.args.filter((a) => a[0] === '-').join('');
    if (f.includes('r')) return C.route(Object.assign({}, ctx, { args: f.includes('n') ? ['-n'] : [] }));
    const prog = f.includes('p');
    ctx.out('Active Internet connections (only servers)\n');
    ctx.out('Proto Recv-Q Send-Q Local Address           Foreign Address         State      ' + (prog ? ' PID/Program name' : '') + '\n');
    LISTEN.filter((l) => svcUp(ctx, l[2]) && ((!f.includes('t') && !f.includes('u')) || (f.includes('t') && l[0].startsWith('tcp')) || (f.includes('u') && l[0] === 'udp'))).forEach((l) => {
      const who = ctx.user === 'root' ? `${l[3]}/${l[2]}` : '-';
      ctx.out(`${l[0].padEnd(5)}      0      0 ${l[1].padEnd(23)} ${(l[0] === 'tcp6' ? ':::*' : '0.0.0.0:*').padEnd(23)} ${(l[0] === 'udp' ? '' : 'LISTEN').padEnd(11)}${prog ? ' ' + who : ''}\n`);
    });
    return 0;
  };

  C.ss = function (ctx) {
    const f = ctx.args.filter((a) => a[0] === '-').join('');
    ctx.out('Netid  State   Recv-Q  Send-Q   Local Address:Port    Peer Address:Port' + (f.includes('p') ? '  Process' : '') + '\n');
    LISTEN.filter((l) => svcUp(ctx, l[2]) && ((!f.includes('t') && !f.includes('u')) || (f.includes('t') && l[0].startsWith('tcp')) || (f.includes('u') && l[0] === 'udp'))).forEach((l) => {
      const i = l[1].lastIndexOf(':'), addr = l[0] === 'tcp6' ? '[::]' : l[1].slice(0, i), port = l[1].slice(i + 1);
      const who = f.includes('p') && ctx.user === 'root' ? `  users:(("${l[2]}",pid=${l[3]},fd=3))` : '';
      ctx.out(`${(l[0] === 'udp' ? 'udp' : 'tcp').padEnd(6)} ${(l[0] === 'udp' ? 'UNCONN' : 'LISTEN').padEnd(7)} 0       ${l[0] === 'udp' ? '0  ' : '128'}      ${(addr + ':' + port).padStart(18)}         ${l[0] === 'tcp6' ? '[::]:*' : '0.0.0.0:*'}${who}\n`);
    });
    return 0;
  };

  const rev = (ip) => ip.split('.').reverse().join('.') + '.in-addr.arpa';

  C.nslookup = function (ctx) {
    const q = ctx.args.filter((a) => a[0] !== '-')[0];
    if (!q) { ctx.err('Usage: nslookup NOM'); return 1; }
    const e = resolve(ctx, q);
    ctx.out(`Server:\t\t${NET.dns}\nAddress:\t${NET.dns}#53\n\n`);
    if (!e || e.kind === 'down') { ctx.out(`** server can't find ${isIp(q) ? rev(q) : q}: NXDOMAIN\n\n`); return 1; }
    if (isIp(q)) ctx.out(`${rev(e.ip)}\tname = ${e.n[0]}.\n\n`);
    else ctx.out(`Non-authoritative answer:\nName:\t${e.name}\nAddress: ${e.ip}\n\n`);
    return 0;
  };

  C.host = function (ctx) {
    const q = ctx.args.filter((a) => a[0] !== '-')[0];
    if (!q) { ctx.err('Usage: host [-aCdilrTvVw] [-c class] [-N ndots] [-t type] [-W time]\n            [-R number] [-m flag] [-p port] hostname [server]'); return 1; }
    const e = resolve(ctx, q);
    if (!e || e.kind === 'down') { ctx.out(`Host ${isIp(q) ? rev(q) + '.' : q} not found: 3(NXDOMAIN)\n`); return 1; }
    ctx.out(isIp(q) ? `${rev(e.ip)} domain name pointer ${e.n[0]}.\n` : `${e.name} has address ${e.ip}\n`);
    return 0;
  };

  C.dig = function (ctx) {
    const short = ctx.args.includes('+short');
    const q = ctx.args.filter((a) => !/^[-+@]/.test(a))[0];
    if (!q) { ctx.err('dig: nom de domaine manquant — exemple : dig tishell.ht'); return 1; }
    const e = resolve(ctx, q), ok = !!e && e.kind !== 'down' && !isIp(q);
    if (short) { if (ok) ctx.out(e.ip + '\n'); return 0; }
    ctx.out(`\n; <<>> DiG 9.18.24 <<>> ${q}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${ok ? 'NOERROR' : 'NXDOMAIN'}, id: ${1000 + (hash(q) % 60000)}\n` +
      `;; flags: qr rd ra; QUERY: 1, ANSWER: ${ok ? 1 : 0}, AUTHORITY: 0, ADDITIONAL: 1\n\n;; QUESTION SECTION:\n;${q}.\t\t\tIN\tA\n\n` +
      (ok ? `;; ANSWER SECTION:\n${q}.\t\t300\tIN\tA\t${e.ip}\n\n` : '') +
      `;; Query time: ${12 + (hash(q) % 40)} msec\n;; SERVER: ${NET.dns}#53(${NET.dns}) (UDP)\n;; MSG SIZE  rcvd: ${40 + q.length}\n\n`);
    return 0;
  };

  /** Requête HTTP simulée → {status, body, host, ip, path, port} ou {error, code} */
  function httpGet(ctx, url, tool) {
    const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?([^/:?#\s]+)(?::(\d+))?([^?#\s]*)/i.exec(url || '');
    if (!m) return { error: `${tool}: (3) URL rejected: Malformed input to a URL function`, code: 3 };
    const scheme = (m[1] || 'http').toLowerCase(), host = m[2].toLowerCase(), port = m[3] ? +m[3] : scheme === 'https' ? 443 : 80, path = m[4] || '/';
    if (scheme !== 'http' && scheme !== 'https') return { error: `${tool}: (1) Protocol "${scheme}" not supported`, code: 1 };
    const e = resolve(ctx, host);
    if (!e) return { error: `${tool}: (6) Could not resolve host: ${host}`, code: 6, host };
    if (e.kind === 'down' || !e.ports.some((p) => p[0] === port)) return { error: `${tool}: (7) Failed to connect to ${host} port ${port} after 0 ms: Connection refused`, code: 7, host, ip: e.ip, port };
    const notFound = '<html>\n<head><title>404 Not Found</title></head>\n<body>\n<center><h1>404 Not Found</h1></center>\n<hr><center>nginx/1.24.0</center>\n</body>\n</html>\n';
    let body = null;
    if (e.kind === 'lo' && ctx.sh.services && ctx.sh.services.nginx === false && port === 80) return { error: `${tool}: (7) Failed to connect to ${host} port ${port} after 0 ms: Connection refused`, code: 7, host, ip: e.ip, port };
    if (e.kind === 'lo') {
      // Le serveur web local sert vraiment /var/www/html du système de fichiers simulé
      let p = ctx.fs.norm('/var/www/html/' + path.replace(/^\/+/, ''), '/', '/');
      if (!p.startsWith('/var/www/html')) p = '/var/www/html';
      let n = ctx.fs.get(p);
      if (n && n.t === 'd') n = n.c['index.html'];
      if (n && n.t === 'f' && ctx.fs.can(n, 'www-data', 'r')) body = n.s;
    } else if (path === '/' || path === '/index.html') {
      body = NET.sites[e.n[0]] || `<html><body><h1>${e.n[0]}</h1></body></html>\n`;
    }
    return { status: body === null ? 404 : 200, body: body === null ? notFound : body, host, ip: e.ip, path, port };
  }
  const httpHead = (r) => `HTTP/1.1 ${r.status === 200 ? '200 OK' : '404 Not Found'}\nServer: nginx/1.24.0\nDate: ${new Date().toUTCString()}\nContent-Type: text/html; charset=utf-8\nContent-Length: ${U.bytes(r.body)}\nConnection: keep-alive\n\n`;
  const urlFile = (path) => { const b = U.basename(path.replace(/\/+$/, '') || '/'); return !b || b === '/' ? 'index.html' : b; };

  C.curl = function (ctx) {
    const g = getopts(ctx.args, { flags: 'sSILkvfOi', val: 'oXHdAm', long: { head: 'I', silent: 's', output: 'o', include: 'i', location: 'L', 'remote-name': 'O' } });
    if (optErr(ctx, g)) return 2;
    if (!g.rest.length) { ctx.err("curl: (2) no URL specified\ncurl: try 'curl --help' or 'curl --manual' for more information"); return 2; }
    let rc = 0;
    for (const url of g.rest) {
      const r = httpGet(ctx, url, 'curl');
      if (r.error) { ctx.err(r.error); rc = r.code; continue; }
      if (g.o.I) { ctx.out(httpHead(r)); continue; }
      if (r.status !== 200 && g.o.f) { ctx.err(`curl: (22) The requested URL returned error: ${r.status}`); rc = 22; continue; }
      const text = (g.o.i ? httpHead(r) : '') + r.body;
      const file = g.o.o !== undefined ? g.o.o : g.o.O ? urlFile(r.path) : null;
      if (file === null) { ctx.out(text); continue; }
      const e = ctx.fs.writeFile(ctx.abs(file), text, ctx.user, false);
      if (e) { ctx.err(`curl: (23) Failure writing output to destination: ${file}: ${E(e)}`); rc = 23; }
    }
    return rc;
  };

  C.wget = function (ctx) {
    const g = getopts(ctx.args, { flags: 'qcv', val: 'OP', long: { quiet: 'q', 'output-document': 'O' } });
    if (optErr(ctx, g)) return 2;
    if (!g.rest.length) { ctx.err("wget: missing URL\nUsage: wget [OPTION]... [URL]...\n\nTry `wget --help' for more options."); return 1; }
    const say = (s) => { if (!g.o.q) ctx.err(s); };
    let rc = 0;
    for (const url of g.rest) {
      const full = /^[a-z]+:\/\//i.test(url) ? url : 'http://' + url;
      const stamp = strftime('%F %T', new Date());
      const r = httpGet(ctx, full, 'wget');
      say(`--${stamp}--  ${full}${/\/\/[^/]+$/.test(full) ? '/' : ''}`);
      if (r.error) {
        if (r.code === 6) say(`Resolving ${r.host} (${r.host})... failed: Name or service not known.\nwget: unable to resolve host address ‘${r.host}’`);
        else if (r.code === 7) say(`Resolving ${r.host} (${r.host})... ${r.ip}\nConnecting to ${r.host} (${r.host})|${r.ip}|:${r.port}... failed: Connection refused.`);
        else say(r.error);
        rc = 4; continue;
      }
      say(`Resolving ${r.host} (${r.host})... ${r.ip}\nConnecting to ${r.host} (${r.host})|${r.ip}|:${r.port}... connected.\nHTTP request sent, awaiting response... ${r.status === 200 ? '200 OK' : '404 Not Found'}`);
      if (r.status !== 200) { say(`${stamp} ERROR 404: Not Found.\n`); rc = 8; continue; }
      const size = U.bytes(r.body);
      if (g.o.O === '-') { ctx.out(r.body); continue; }
      const file = g.o.O !== undefined ? g.o.O : urlFile(r.path);
      say(`Length: ${size} [text/html]\nSaving to: ‘${file}’\n`);
      const e = ctx.fs.writeFile(ctx.abs(file), r.body, ctx.user, false);
      if (e) { say(`${file}: ${E(e)}\n\nCannot write to ‘${file}’ (${E(e)}).`); rc = 3; continue; }
      say(`${file.padEnd(19)} 100%[===================>] ${String(size).padStart(7)}  --.-KB/s    in 0s\n\n${stamp} (${(1 + (hash(file) % 80) / 10).toFixed(1)} MB/s) - ‘${file}’ saved [${size}/${size}]\n`);
    }
    return rc;
  };

  C.ssh = function (ctx) {
    const g = getopts(ctx.args, { flags: 'vXYqT', val: 'pilo' });
    if (optErr(ctx, g)) return 255;
    const target = g.rest[0];
    if (!target) { ctx.err('usage: ssh [-p port] [-l login_name] [user@]hostname [command]'); return 255; }
    const at = target.lastIndexOf('@'), host = target.slice(at + 1), user = at >= 0 ? target.slice(0, at) : g.o.l || ctx.user;
    const port = g.o.p === undefined ? 22 : +g.o.p;
    const e = resolve(ctx, host);
    if (!e) { ctx.err(`ssh: Could not resolve hostname ${host}: Name or service not known`); return 255; }
    if (e.kind === 'down') { ctx.err(`ssh: connect to host ${host} port ${port}: No route to host`); return 255; }
    if (!e.ports.some((p) => p[0] === port && p[1] === 'ssh')) { ctx.err(`ssh: connect to host ${host} port ${port}: Connection refused`); return 255; }
    ctx.err(`${user}@${host}: Permission denied (publickey,password).`);
    ctx.err(dim(tr(T.ssh)));
    return 255;
  };

  C.nmap = function (ctx) {
    const pingOnly = ctx.args.includes('-sn') || ctx.args.includes('-sP');
    const targets = ctx.args.filter((a) => a[0] !== '-');
    const d = new Date();
    ctx.out(`Starting Nmap 7.94 ( https://nmap.org ) at ${strftime('%F %R %Z', d)}\n`);
    if (!targets.length) { ctx.out('WARNING: No targets were specified, so 0 hosts scanned.\nNmap done: 0 IP addresses (0 hosts up) scanned in 0.03 seconds\n'); return 0; }
    let scanned = 0, up = 0;
    const report = (e) => {
      scanned++;
      if (e.kind === 'down') return;
      up++;
      ctx.out(`Nmap scan report for ${e.n[0] === e.ip ? e.ip : `${e.name || e.n[0]} (${e.ip})`}\nHost is up (${(rtts(e, 1)[0] / 1000).toFixed(5)}s latency).\n`);
      if (pingOnly) { if (e.mac) ctx.out(`MAC Address: ${e.mac.toUpperCase()} (Unknown)\n`); return; }
      ctx.out(`Not shown: ${1000 - e.ports.length} closed tcp ports (conn-refused)\nPORT     STATE SERVICE\n`);
      e.ports.forEach((p) => ctx.out(`${(p[0] + '/tcp').padEnd(8)} open  ${p[1]}\n`));
      ctx.out('\n');
    };
    for (const tg of targets) {
      if (/^192\.168\.1\.0\/24$/.test(tg)) {
        NET.hosts.filter((h) => lanIp(h.ip)).sort((a, b) => +a.ip.split('.')[3] - +b.ip.split('.')[3]).forEach((h) => report(Object.assign({ name: h.n[0] }, h)));
        scanned += 256 - NET.hosts.filter((h) => lanIp(h.ip)).length;
        continue;
      }
      const e = resolve(ctx, tg.replace(/\/\d+$/, ''));
      if (!e) { ctx.out(`Failed to resolve "${tg}".\n`); continue; }
      report(e);
      if (e.kind === 'down') ctx.out('Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn\n');
    }
    ctx.out(`Nmap done: ${scanned} IP address${scanned === 1 ? '' : 'es'} (${up} host${up === 1 ? '' : 's'} up) scanned in ${(0.08 + scanned * 0.011).toFixed(2)} seconds\n`);
    return 0;
  };
  C.nmap.pkg = 'nmap';

  const NETDOC = { fr: '\n' + T.netNote.fr, kr: '\n' + T.netNote.kr };
  const ndoc = (names, syn, fr, kr, ex) => doc(names, syn, fr + NETDOC.fr, kr + NETDOC.kr, ex);
  ndoc('ping', 'ping [-c N] HÔTE',
    "Vérifie qu'une machine répond, et en combien de temps.\n-c N  envoie N paquets (ici 4 par défaut ; un vrai ping continue jusqu'à Ctrl-C)\n« 0% packet loss » : la machine répond. « Destination Host Unreachable » : personne à cette adresse.",
    'Verifye si yon machin reponn, ak nan konbe tan.\n-c N  voye N pakè (isit la 4 pa defo; yon vrè ping kontinye jiskaske w peze Ctrl-C)\n«0% packet loss»: machin nan reponn. «Destination Host Unreachable»: pa gen pèsonn nan adrès sa a.',
    ['ping -c 3 tishell.ht', 'ping 192.168.1.1', 'ping serveur.lan']);
  ndoc('ifconfig', 'ifconfig [INTERFACE]',
    "Affiche les interfaces réseau : adresse IP (inet), masque, adresse MAC (ether).\n`eth0` est la carte réseau, `lo` la boucle locale (127.0.0.1). Remplacé aujourd'hui par `ip a`.",
    'Montre entèfas rezo yo: adrès IP (inet), mask, adrès MAC (ether).\n`eth0` se kat rezo a, `lo` se bouk lokal la (127.0.0.1). Jodi a se `ip a` ki ranplase l.',
    ['ifconfig', 'ifconfig eth0']);
  ndoc('ip', 'ip address | route | link | neighbour',
    "Affiche la configuration réseau. Chaque mot s'abrège : `ip a`, `ip r`, `ip l`, `ip n`.\naddress    adresses IP des interfaces\nroute      table de routage (la ligne « default » donne la passerelle)\nlink       interfaces et adresses MAC\nneighbour  machines voisines connues (table ARP)",
    'Montre konfigirasyon rezo a. Chak mo ka vin pi kout: `ip a`, `ip r`, `ip l`, `ip n`.\naddress    adrès IP entèfas yo\nroute      tablo wout yo (liy «default» la bay pasrèl la)\nlink       entèfas ak adrès MAC\nneighbour  machin vwazen li konnen (tablo ARP)',
    ['ip a', 'ip r', 'ip n']);
  ndoc('route', 'route [-n]', 'Affiche la table de routage.\n-n  adresses numériques, sans noms', 'Montre tablo wout yo.\n-n  adrès an chif, san non', ['route -n']);
  ndoc('arp', 'arp [-a] [-n]', "Affiche la table ARP : la correspondance entre adresses IP et adresses MAC des machines du réseau local.",
    'Montre tablo ARP a: ki adrès IP ki mache ak ki adrès MAC pou machin ki nan rezo lokal la.', ['arp -a']);
  ndoc('netstat', 'netstat [-tulnp] | netstat -r',
    "Affiche les ports en écoute sur la machine.\n-t TCP, -u UDP, -l en écoute, -n numérique\n-p  nom du programme (visible seulement avec sudo)\n-r  table de routage",
    'Montre port k ap koute sou machin nan.\n-t TCP, -u UDP, -l k ap koute, -n an chif\n-p  non pwogram nan (ou wè l sèlman ak sudo)\n-r  tablo wout yo',
    ['netstat -tuln', 'sudo netstat -tulnp']);
  ndoc('ss', 'ss [-tulnp]', "Affiche les ports en écoute (successeur de netstat).\n-t TCP, -u UDP, -l en écoute, -n numérique, -p programme (avec sudo)",
    'Montre port k ap koute (se li ki ranplase netstat).\n-t TCP, -u UDP, -l k ap koute, -n an chif, -p pwogram (ak sudo)', ['ss -tuln', 'sudo ss -tulnp']);
  ndoc('traceroute', 'traceroute HÔTE', "Affiche le chemin suivi jusqu'à une machine : chaque ligne est un routeur traversé.\n« * * * » : ce routeur ne répond pas.",
    'Montre chemen pakè yo pran pou rive sou yon machin: chak liy se yon routè yo travèse.\n«* * *»: routè sa a pa reponn.', ['traceroute tishell.ht']);
  ndoc('nslookup', 'nslookup NOM', "Demande au serveur DNS l'adresse IP d'un nom de domaine (ou le nom d'une adresse).",
    'Mande sèvè DNS la adrès IP yon non domèn (oswa non yon adrès).', ['nslookup tishell.ht', 'nslookup 203.0.113.10']);
  ndoc('host', 'host NOM', "Traduit un nom de domaine en adresse IP, en une ligne.", 'Tradui yon non domèn an adrès IP, nan yon sèl liy.', ['host ecole.ht']);
  ndoc('dig', 'dig NOM [+short]', "Interroge le DNS et montre toute la réponse.\n+short  seulement l'adresse", 'Poze DNS la kesyon epi montre tout repons lan.\n+short  adrès la sèlman',
    ['dig tishell.ht', 'dig +short ecole.ht']);
  ndoc('curl', 'curl [-I] [-o FICHIER] URL',
    "Télécharge une page web et l'affiche.\n-I  seulement les en-têtes HTTP\n-o FICHIER  enregistre dans un fichier (-O : nom tiré de l'URL)\n-s  silencieux\n`curl localhost` affiche le site de cette machine : le fichier /var/www/html/index.html.",
    'Telechaje yon paj wèb epi montre l.\n-I  antèt HTTP yo sèlman\n-o FICHYE  anrejistre nan yon fichye (-O: non an soti nan URL la)\n-s  an silans\n`curl localhost` montre sit machin sa a: fichye /var/www/html/index.html.',
    ['curl tishell.ht', 'curl -I ecole.ht', 'curl -o page.html tishell.ht', 'curl localhost']);
  ndoc('wget', 'wget [-O FICHIER] URL', "Télécharge un fichier et l'enregistre dans le dossier courant.\n-O FICHIER  nom du fichier (-O - : affiche à l'écran)\n-q  silencieux",
    'Telechaje yon fichye epi anrejistre l nan dosye kote w ye a.\n-O FICHYE  non fichye a (-O -: montre sou ekran an)\n-q  an silans', ['wget tishell.ht', 'wget -O ecole.html ecole.ht']);
  ndoc('ssh', 'ssh [UTILISATEUR@]HÔTE', "Ouvre un terminal sur une autre machine, à travers une connexion chiffrée (port 22).",
    'Ouvri yon tèminal sou yon lòt machin, atravè yon koneksyon chifre (port 22).', ['ssh etidyan@serveur.lan']);
  ndoc('nmap', 'nmap [-sn] HÔTE | 192.168.1.0/24',
    "Cherche les ports ouverts d'une machine, ou les machines présentes sur le réseau local.\n-sn  seulement vérifier quelles machines répondent\nSur un vrai réseau, ne scanne que des machines qui t'appartiennent ou pour lesquelles tu as une autorisation.",
    'Chèche port ki louvri sou yon machin, oswa machin ki nan rezo lokal la.\n-sn  sèlman verifye ki machin ki reponn\nSou yon vrè rezo, eskane sèlman machin ki pou ou oswa ke yo ba w otorizasyon pou yo.',
    ['sudo apt install nmap', 'nmap serveur.lan', 'nmap -sn 192.168.1.0/24']);

  /* `kòmand --help` montre paj man an (sof echo ak builtin yo, tankou nan bash) */
  function wrapHelp(names) {
    names.forEach((n) => {
      const f = C[n];
      if (!f || f.builtin || f.helped || n === 'echo' || !M[n]) return;
      const w = function (ctx) {
        if (ctx.args[0] === '--help') { ctx.out(manPage(n)); return 0; }
        return f(ctx);
      };
      C[n] = Object.assign(w, f, { helped: true });
    });
  }
  wrapHelp(Object.keys(C));

  K.getopts = getopts;
  K.cmdutil = { getopts, optErr, readText, inputs, tr, dim, paint, modeStr, human, strftime, doc, ndoc, wrapHelp, E, pj, look, stdinHint, unlinkErr, breToJs, posixClasses, CATS, T, lsDate };
  K.netutil = { NET, resolve, isIp, lanIp, rtts, ms, hash, LISTEN };
})(globalThis);
