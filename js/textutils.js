/* TiShell — sed, awk, tar, gzip (charge apre commands.js) */
(function (G) {
  'use strict';
  const K = G.TiShell;
  const U = K.util;
  const C = K.commands;
  const { getopts, optErr, readText, inputs, modeStr, strftime, doc, wrapHelp, E, pj, breToJs, posixClasses, stdinHint, dim, tr } = K.cmdutil;

  /* ================================================================== */
  /* sed — éditeur de flux (sous-ensemble : s, p, d, q, adresses, -n -i -e -E) */
  /* ================================================================== */
  function sedParse(script, ere) {
    const cmds = [];
    let i = 0;
    const fail = (msg) => { throw `sed: -e expression #1, char ${i + 1}: ${msg}`; };
    const toRe = (src, flags) => { try { return new RegExp(ere ? posixClasses(src) : breToJs(posixClasses(src)), flags || ''); } catch (e) { return fail('Invalid regular expression'); } };
    const until = (delim) => {
      let out = '';
      while (i < script.length && script[i] !== delim) {
        if (script[i] === '\\' && i + 1 < script.length) { out += script[i + 1] === delim ? delim : script[i] + script[i + 1]; i += 2; } else out += script[i++];
      }
      if (i >= script.length) fail("unterminated `s' command");
      i++;
      return out;
    };
    const addr = () => {
      if (/\d/.test(script[i] || '')) { let n = ''; while (/\d/.test(script[i] || '')) n += script[i++]; return { line: +n }; }
      if (script[i] === '$') { i++; return { last: true }; }
      if (script[i] === '/') { i++; return { re: toRe(until('/')) }; }
      return null;
    };
    while (i < script.length) {
      while (/[\s;]/.test(script[i] || '')) i++;
      if (i >= script.length) break;
      const c = { a1: addr(), a2: null, on: false };
      if (c.a1 && script[i] === ',') { i++; c.a2 = addr(); if (!c.a2) fail('unexpected `,\''); }
      while (script[i] === ' ') i++;
      if (script[i] === '!') { c.neg = true; i++; }
      c.op = script[i++];
      if (c.op === 's') {
        const d = script[i++];
        if (!d || /[\s\\]/.test(d)) fail("unterminated `s' command");
        const pat = until(d), rep = until(d);
        let flags = '';
        while (/[gipI]/.test(script[i] || '')) flags += script[i++];
        c.re = toRe(pat, (flags.includes('g') ? 'g' : '') + (/[iI]/.test(flags) ? 'i' : ''));
        c.print = flags.includes('p');
        // \1 → $1, & → la correspondance entière, $ littéral protégé
        c.rep = rep.replace(/\$/g, '$$$$').replace(/\\([1-9])/g, '$$$1').replace(/\\&/g, '\u0000').replace(/&/g, '$$&').replace(/\u0000/g, '&').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
      } else if (!c.op || !'pdq'.includes(c.op)) fail(`unknown command: \`${c.op || ''}'`);
      cmds.push(c);
    }
    return cmds;
  }

  function sedRun(cmds, lines, quiet) {
    const out = [];
    const hit = (a, l, n, last) => (a.line !== undefined ? n === a.line : a.last ? last : a.re.test(l));
    for (let k = 0; k < lines.length; k++) {
      let l = lines[k], deleted = false, quit = false;
      const n = k + 1, last = k === lines.length - 1;
      for (const c of cmds) {
        let sel = true;
        if (c.a1 && !c.a2) sel = hit(c.a1, l, n, last);
        else if (c.a1) {
          if (c.on) { sel = true; if (c.a2.line !== undefined ? n >= c.a2.line : hit(c.a2, l, n, last)) c.on = false; }
          else if (hit(c.a1, l, n, last)) { sel = true; c.on = !(c.a2.line !== undefined && c.a2.line <= n); }
          else sel = false;
        }
        if (c.neg) sel = !sel;
        if (!sel) continue;
        if (c.op === 's') { const before = l; l = l.replace(c.re, c.rep); if (c.print && (l !== before || c.re.test(before))) out.push(l); }
        else if (c.op === 'p') out.push(l);
        else if (c.op === 'd') { deleted = true; break; }
        else if (c.op === 'q') { quit = true; break; }
      }
      if (!deleted && !quiet) out.push(l);
      if (quit) break;
    }
    return out;
  }

  C.sed = function (ctx) {
    const a = ctx.args.slice(), scripts = [], files = [];
    let quiet = false, inplace = false, ere = false;
    while (a.length) {
      const x = a.shift();
      if (x === '-n' || x === '--quiet') quiet = true;
      else if (x === '-i' || x === '--in-place') inplace = true;
      else if (x === '-E' || x === '-r') ere = true;
      else if (/^-[nirE]+$/.test(x)) { quiet = quiet || x.includes('n'); inplace = inplace || x.includes('i'); ere = ere || /[rE]/.test(x); }
      else if (x === '-e') { if (!a.length) { ctx.err("sed: option requires an argument -- 'e'"); return 1; } scripts.push(a.shift()); }
      else if (x === '--') { files.push(...a.splice(0)); }
      else if (x[0] === '-' && x.length > 1) { ctx.err(`sed: invalid option -- '${x[1]}'`); return 1; }
      else if (!scripts.length) scripts.push(x);
      else files.push(x);
    }
    if (!scripts.length) { ctx.err('Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...'); return 1; }
    let cmds;
    try { cmds = sedParse(scripts.join('\n'), ere); } catch (e) { if (typeof e !== 'string') throw e; ctx.err(e); return 1; }
    const text = (lines) => (lines.length ? lines.join('\n') + '\n' : '');
    if (inplace) {
      if (!files.length) { ctx.err('sed: no input files'); return 1; }
      let rc = 0;
      for (const f of files) {
        const t = readText(ctx, f, 'sed: can\'t read');
        if (t === null) { rc = 2; continue; }
        cmds.forEach((c) => { c.on = false; });
        const e = ctx.fs.writeFile(ctx.abs(f), text(sedRun(cmds, U.lines(t), quiet)), ctx.user, false);
        if (e) { ctx.err(`sed: couldn't open temporary file ${f}: ${E(e)}`); rc = 4; }
      }
      return rc;
    }
    const ins = inputs(ctx, files, 'sed');
    if (!ins) return 1;
    const lines = [];
    ins.forEach((f) => lines.push(...U.lines(f.text)));
    ctx.out(text(sedRun(cmds, lines, quiet)));
    return ins.fail ? 2 : 0;
  };

  /* ================================================================== */
  /* awk — sous-ensemble : motifs, print/printf, champs, variables, if   */
  /* ================================================================== */
  const looksNum = (v) => typeof v === 'number' || /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(v);
  const num = (v) => (typeof v === 'number' ? v : parseFloat(v) || 0);
  const str = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(6)))) : String(v));
  const truthy = (v) => (typeof v === 'number' ? v !== 0 : looksNum(v) ? parseFloat(v) !== 0 : v !== '');

  function awkFormat(fmt, args) {
    let k = 0;
    return fmt.replace(/%(-?)(0?)(\d*)(?:\.(\d+))?([sdifcx%])/g, (m, left, zero, width, prec, t) => {
      if (t === '%') return '%';
      const v = args[k++];
      let s = t === 's' ? str(v === undefined ? '' : v) : t === 'c' ? str(v === undefined ? '' : v).slice(0, 1)
        : t === 'f' ? num(v === undefined ? 0 : v).toFixed(prec === undefined ? 6 : +prec)
        : t === 'x' ? Math.trunc(num(v || 0)).toString(16) : String(Math.trunc(num(v === undefined ? 0 : v)));
      if (t === 's' && prec !== undefined) s = s.slice(0, +prec);
      return width ? (left ? s.padEnd(+width) : zero && t !== 's' ? s.padStart(+width, '0') : s.padStart(+width)) : s;
    });
  }

  function awkCompile(src) {
    /* ---- analyse lexicale ---- */
    const toks = [];
    const OPS = ['&&', '||', '==', '!=', '<=', '>=', '!~', '+=', '-=', '*=', '/=', '++', '--', '+', '-', '*', '/', '%', '^', '<', '>', '~', '!', '=', ',', '(', ')', '{', '}', '$'];
    const operandBefore = () => { const t = toks[toks.length - 1]; return !!t && (t.t === 'num' || t.t === 'str' || t.t === 'name' || t.v === ')'); };
    for (let i = 0; i < src.length;) {
      const c = src[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '\n' || c === ';') { toks.push({ t: 'sep', v: ';' }); i++; continue; }
      if (c === '"') {
        let s = '';
        i++;
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\' && i + 1 < src.length) { const e = src[++i]; s += { n: '\n', t: '\t', '\\': '\\', '"': '"', '/': '/' }[e] || '\\' + e; i++; } else s += src[i++];
        }
        if (i >= src.length) throw 'unterminated string';
        i++;
        toks.push({ t: 'str', v: s });
        continue;
      }
      if (c === '/' && !operandBefore()) {
        let s = '';
        i++;
        while (i < src.length && src[i] !== '/') { if (src[i] === '\\' && src[i + 1] === '/') { s += '/'; i += 2; } else s += src[i++]; }
        if (i >= src.length) throw 'unterminated regexp';
        i++;
        toks.push({ t: 're', v: s });
        continue;
      }
      const m = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i));
      if (m) { toks.push({ t: 'num', v: parseFloat(m[1]) }); i += m[1].length; continue; }
      const nm = /^[A-Za-z_]\w*/.exec(src.slice(i));
      if (nm) { toks.push({ t: 'name', v: nm[0] }); i += nm[0].length; continue; }
      const op = OPS.find((o) => src.startsWith(o, i));
      if (!op) throw `syntax error at or near ${c}`;
      toks.push({ t: 'op', v: op });
      i += op.length;
    }

    /* ---- analyse syntaxique : chaque nœud est une fonction (env) → valeur ---- */
    let p = 0;
    const peek = () => toks[p] || { t: 'end', v: '' };
    const isOp = (v) => peek().t === 'op' && peek().v === v;
    const eat = (v) => { if (!isOp(v)) throw `syntax error at or near ${peek().v === '' ? 'end of program' : peek().v}`; p++; };
    const skipSep = () => { while (peek().t === 'sep') p++; };
    const mkRe = (s) => { try { return new RegExp(posixClasses(s)); } catch (e) { throw 'invalid regular expression /' + s + '/'; } };
    const field = (env, n) => (n === 0 ? env.line : env.fields[n - 1] === undefined ? '' : env.fields[n - 1]);
    const setField = (env, n, v) => {
      if (n === 0) { env.line = str(v); env.split(); return; }
      while (env.fields.length < n) env.fields.push('');
      env.fields[n - 1] = str(v);
      env.vars.NF = env.fields.length;
      env.line = env.fields.join(str(env.vars.OFS));
    };

    function primary(noGt) {
      const t = peek();
      if (t.t === 'num') { p++; return () => t.v; }
      if (t.t === 'str') { p++; return () => t.v; }
      if (t.t === 're') { p++; const re = mkRe(t.v); const f = (env) => (re.test(env.line) ? 1 : 0); f.re = re; return f; }
      if (isOp('(')) { p++; const e = expr(); eat(')'); return e; }
      if (isOp('$')) {
        p++;
        const idx = isOp('(') ? primary() : (() => { const x = peek(); if (x.t === 'num') { p++; return () => x.v; } if (x.t === 'name') { p++; return (env) => env.get(x.v); } throw 'syntax error at or near $'; })();
        const f = (env) => field(env, Math.trunc(num(idx(env))));
        f.set = (env, v) => setField(env, Math.trunc(num(idx(env))), v);
        return f;
      }
      if (isOp('-')) { p++; const e = unary(noGt); return (env) => -num(e(env)); }
      if (isOp('+')) { p++; const e = unary(noGt); return (env) => num(e(env)); }
      if (isOp('!')) { p++; const e = unary(noGt); return (env) => (truthy(e(env)) ? 0 : 1); }
      if (isOp('++') || isOp('--')) {
        const d = t.v === '++' ? 1 : -1;
        p++;
        const e = primary(noGt);
        if (!e.set) throw 'syntax error at or near ' + t.v;
        return (env) => { const v = num(e(env)) + d; e.set(env, v); return v; };
      }
      if (t.t === 'name') {
        p++;
        if (isOp('(') && /^(length|substr|toupper|tolower|int|index|sprintf)$/.test(t.v)) {
          p++;
          const args = [];
          while (!isOp(')')) { args.push(expr()); if (isOp(',')) p++; else break; }
          eat(')');
          return (env) => {
            const a = args.map((x) => x(env));
            switch (t.v) {
              case 'length': return str(a.length ? a[0] : env.line).length;
              case 'substr': { const s = str(a[0] === undefined ? '' : a[0]), i = Math.max(1, Math.trunc(num(a[1] || 1))); return a[2] === undefined ? s.slice(i - 1) : s.slice(i - 1, i - 1 + Math.max(0, Math.trunc(num(a[2])))); }
              case 'toupper': return str(a[0] === undefined ? '' : a[0]).toUpperCase();
              case 'tolower': return str(a[0] === undefined ? '' : a[0]).toLowerCase();
              case 'int': return Math.trunc(num(a[0] || 0));
              case 'index': return str(a[0] || '').indexOf(str(a[1] || '')) + 1;
              default: return awkFormat(str(a[0] || ''), a.slice(1));
            }
          };
        }
        if (t.v === 'length') return (env) => env.line.length;
        const f = (env) => env.get(t.v);
        f.set = (env, v) => env.set(t.v, v);
        return f;
      }
      throw `syntax error at or near ${t.v === '' ? 'end of program' : t.v}`;
    }
    function postfix(noGt) {
      const e = primary(noGt);
      if ((isOp('++') || isOp('--')) && e.set) { const d = peek().v === '++' ? 1 : -1; p++; return (env) => { const v = num(e(env)); e.set(env, v + d); return v; }; }
      return e;
    }
    function power(noGt) { const a = postfix(noGt); if (isOp('^')) { p++; const b = unary(noGt); return (env) => Math.pow(num(a(env)), num(b(env))); } return a; }
    function unary(noGt) { return power(noGt); }
    function mul(noGt) {
      let a = unary(noGt);
      while (isOp('*') || isOp('/') || isOp('%')) {
        const op = peek().v; p++;
        const l = a, r = unary(noGt);
        a = (env) => { const x = num(l(env)), y = num(r(env)); return op === '*' ? x * y : y === 0 ? 0 : op === '/' ? x / y : x % y; };
      }
      return a;
    }
    function add(noGt) {
      let a = mul(noGt);
      while (isOp('+') || isOp('-')) { const op = peek().v; p++; const l = a, r = mul(noGt); a = (env) => (op === '+' ? num(l(env)) + num(r(env)) : num(l(env)) - num(r(env))); }
      return a;
    }
    const startsOperand = () => { const t = peek(); return t.t === 'num' || t.t === 'str' || (t.t === 'name' && !/^(in|else)$/.test(t.v)) || isOp('$') || isOp('('); };
    function concat(noGt) {
      let a = add(noGt);
      while (startsOperand()) { const l = a, r = add(noGt); a = (env) => str(l(env)) + str(r(env)); }
      return a;
    }
    function compare(noGt) {
      const a = concat(noGt);
      const t = peek();
      if (t.t === 'op' && ['==', '!=', '<', '<=', '>=', '>'].includes(t.v) && !(noGt && t.v === '>')) {
        p++;
        const b = concat(noGt);
        return (env) => {
          let x = a(env), y = b(env), c;
          if (looksNum(x) && looksNum(y)) { x = num(x); y = num(y); c = x < y ? -1 : x > y ? 1 : 0; } else { x = str(x); y = str(y); c = x < y ? -1 : x > y ? 1 : 0; }
          return ({ '==': c === 0, '!=': c !== 0, '<': c < 0, '<=': c <= 0, '>': c > 0, '>=': c >= 0 }[t.v]) ? 1 : 0;
        };
      }
      return a;
    }
    function match(noGt) {
      const a = compare(noGt);
      if (isOp('~') || isOp('!~')) {
        const neg = peek().v === '!~'; p++;
        const b = compare(noGt);
        return (env) => { const re = b.re || mkRe(str(b(env))); return re.test(str(a(env))) !== neg ? 1 : 0; };
      }
      return a;
    }
    function and(noGt) { let a = match(noGt); while (isOp('&&')) { p++; const l = a, r = match(noGt); a = (env) => (truthy(l(env)) && truthy(r(env)) ? 1 : 0); } return a; }
    function or(noGt) { let a = and(noGt); while (isOp('||')) { p++; const l = a, r = and(noGt); a = (env) => (truthy(l(env)) || truthy(r(env)) ? 1 : 0); } return a; }
    function expr(noGt) {
      const a = or(noGt);
      const t = peek();
      if (t.t === 'op' && ['=', '+=', '-=', '*=', '/='].includes(t.v) && a.set) {
        p++;
        const b = expr(noGt);
        return (env) => {
          const r = b(env);
          const v = t.v === '=' ? r : t.v === '+=' ? num(a(env)) + num(r) : t.v === '-=' ? num(a(env)) - num(r) : t.v === '*=' ? num(a(env)) * num(r) : num(r) === 0 ? 0 : num(a(env)) / num(r);
          a.set(env, v);
          return v;
        };
      }
      return a;
    }
    const endStmt = () => peek().t === 'sep' || peek().t === 'end' || isOp('}');
    function stmt() {
      const t = peek();
      if (isOp('{')) return block();
      if (t.t === 'name' && (t.v === 'print' || t.v === 'printf')) {
        p++;
        const args = [];
        const paren = isOp('(');
        if (!endStmt()) { args.push(expr(true)); while (isOp(',')) { p++; args.push(expr(true)); } }
        if (isOp('>')) throw 'la redirection `>` dans awk n\'est pas simulée : utilise `awk ... > fichier`';
        void paren;
        if (t.v === 'printf') return (env) => { const a = args.map((x) => x(env)); env.out(awkFormat(str(a[0] === undefined ? '' : a[0]), a.slice(1))); };
        return (env) => env.out((args.length ? args.map((x) => str(x(env))).join(str(env.vars.OFS)) : env.line) + '\n');
      }
      if (t.t === 'name' && t.v === 'if') {
        p++; eat('(');
        const c = expr(); eat(')');
        skipSep();
        const yes = stmt();
        const save = p;
        skipSep();
        let no = null;
        if (peek().t === 'name' && peek().v === 'else') { p++; skipSep(); no = stmt(); } else p = save;
        return (env) => { if (truthy(c(env))) yes(env); else if (no) no(env); };
      }
      if (t.t === 'name' && t.v === 'next') { p++; return () => { throw { next: true }; }; }
      if (t.t === 'name' && /^(for|while|do|function|getline|delete)$/.test(t.v)) throw `\`${t.v}' n'est pas pris en charge par cet awk simulé`;
      const e = expr();
      return (env) => { e(env); };
    }
    function block() {
      eat('{');
      const list = [];
      skipSep();
      while (!isOp('}')) { if (peek().t === 'end') throw 'syntax error at or near end of program'; list.push(stmt()); skipSep(); }
      eat('}');
      return (env) => { for (const s of list) s(env); };
    }

    const rules = [];
    skipSep();
    while (peek().t !== 'end') {
      const r = { kind: 'main', pat: null, act: null };
      if (peek().t === 'name' && (peek().v === 'BEGIN' || peek().v === 'END')) { r.kind = peek().v; p++; }
      else if (!isOp('{')) r.pat = expr();
      if (isOp('{')) r.act = block();
      else if (r.kind !== 'main') throw `${r.kind} blocks must have an action part`;
      rules.push(r);
      skipSep();
    }
    return rules;
  }

  C.awk = function (ctx) {
    const a = ctx.args.slice(), preset = {};
    let fs = ' ', prog = null;
    while (a.length && a[0][0] === '-' && a[0].length > 1) {
      const x = a.shift();
      if (x === '--') break;
      if (x === '-F') fs = a.shift();
      else if (x.startsWith('-F')) fs = x.slice(2);
      else if (x === '-v') { const kv = a.shift() || '', i = kv.indexOf('='); if (i > 0) preset[kv.slice(0, i)] = kv.slice(i + 1); }
      else if (x === '-f') { const t = readText(ctx, a.shift() || '', 'awk'); if (t === null) return 2; prog = t; }
      else { ctx.err(`awk: not an option: ${x}`); return 2; }
    }
    if (fs === undefined) { ctx.err("awk: option requires an argument -- 'F'"); return 2; }
    if (prog === null) prog = a.shift();
    if (prog === undefined) { ctx.err("usage: awk [-F fs][-v var=value][prog | -f progfile][file ...]"); return 2; }
    fs = fs.replace(/\\t/g, '\t');
    let rules;
    try { rules = awkCompile(prog); } catch (e) { if (typeof e !== 'string') throw e; ctx.err('awk: line 1: ' + e); return 2; }

    const env = {
      line: '', fields: [], vars: Object.assign({ NR: 0, NF: 0, FS: fs, OFS: ' ', FILENAME: '' }, preset),
      out: (s) => ctx.out(s),
      get(n) { const v = this.vars[n]; return v === undefined ? '' : v; },
      set(n, v) { this.vars[n] = v; if (n === 'NF') { this.fields.length = Math.max(0, Math.trunc(num(v))); this.line = this.fields.join(str(this.vars.OFS)); } },
      split() {
        const f = str(this.vars.FS);
        this.fields = f === ' ' ? (this.line.trim() ? this.line.trim().split(/\s+/) : []) : f.length === 1 ? this.line.split(f) : this.line.split(new RegExp(f));
        this.vars.NF = this.fields.length;
      },
    };
    const run = (kind) => {
      for (const r of rules) {
        if (r.kind !== kind) continue;
        if (r.pat && !truthy(r.pat(env))) continue;
        if (r.act) r.act(env); else env.out(env.line + '\n');
      }
    };
    try {
      run('BEGIN');
      const needInput = rules.some((r) => r.kind !== 'BEGIN');
      if (needInput) {
        const ins = inputs(ctx, a, 'awk');
        if (!ins) return 2;
        for (const f of ins) {
          env.vars.FILENAME = f.name;
          for (const l of U.lines(f.text)) {
            env.line = l; env.vars.NR = num(env.vars.NR) + 1; env.split();
            try { run('main'); } catch (e) { if (!e || !e.next) throw e; }
          }
        }
        run('END');
        if (ins.fail) return 2;
      }
    } catch (e) {
      if (typeof e !== 'string') throw e;
      ctx.err('awk: ' + e);
      return 2;
    }
    return 0;
  };

  /* ================================================================== */
  /* gzip / gunzip / zcat — compression simulée (le contenu est gardé tel quel) */
  /* ================================================================== */
  const GZ = '\x1f\x8bGZSIM\n';
  const isGz = (n) => n.t === 'f' && n.s.startsWith(GZ);
  const gzPack = (text) => { const node = K.F(GZ + text); node.sz = Math.max(24, Math.round(U.bytes(text) * 0.38) + 20); return node; };
  K.gz = { GZ, isGz };

  function gzipCmd(decompress) {
    return function (ctx) {
      const g = getopts(ctx.args, { flags: 'dkfvc123456789', long: { decompress: 'd', keep: 'k', force: 'f', stdout: 'c', verbose: 'v' } });
      if (optErr(ctx, g)) return 1;
      const un = decompress || g.o.d, me = decompress ? 'gunzip' : 'gzip';
      if (!g.rest.length) {
        if (ctx.stdin === null || ctx.stdin === undefined) { stdinHint(ctx, me); return 1; }
        ctx.out(un ? (ctx.stdin.startsWith(GZ) ? ctx.stdin.slice(GZ.length) : ctx.stdin) : GZ + ctx.stdin);
        return 0;
      }
      let rc = 0;
      for (const f of g.rest) {
        const abs = ctx.abs(f), pr = ctx.fs.lookupParent(abs, ctx.user), n = !pr.e && pr.p.c[pr.name];
        if (pr.e || !n) { ctx.err(`${me}: ${f}: ${E(pr.e || 'ENOENT')}`); rc = 1; continue; }
        if (n.t !== 'f') { ctx.err(`${me}: ${f} is a directory -- ignored`); rc = 2; continue; }
        if (!ctx.fs.can(n, ctx.user, 'r')) { ctx.err(`${me}: ${f}: Permission denied`); rc = 1; continue; }
        if (un) {
          if (!/\.(gz|tgz)$/.test(f)) { ctx.err(`${me}: ${f}: unknown suffix -- ignored`); rc = 2; continue; }
          if (!isGz(n)) { ctx.err(`${me}: ${f}: not in gzip format`); rc = 1; continue; }
          const text = n.s.slice(GZ.length);
          if (g.o.c) { ctx.out(text); continue; }
          const out = f.replace(/\.tgz$/, '.tar').replace(/\.gz$/, '');
          const e = ctx.fs.writeFile(ctx.abs(out), text, ctx.user, false);
          if (e) { ctx.err(`${me}: ${out}: ${E(e)}`); rc = 1; continue; }
          ctx.fs.get(ctx.abs(out)).m = n.m;
          if (!g.o.k) delete pr.p.c[pr.name];
        } else {
          if (/\.gz$/.test(f)) { ctx.err(`gzip: ${f} already has .gz suffix -- unchanged`); rc = 2; continue; }
          if (g.o.c) { ctx.out(GZ + n.s); continue; }
          if (!ctx.fs.can(pr.p, ctx.user, 'w')) { ctx.err(`gzip: ${f}.gz: Permission denied`); rc = 1; continue; }
          const z = gzPack(n.s);
          z.o = n.o; z.g = n.g; z.m = n.m;
          pr.p.c[pr.name + '.gz'] = z;
          if (g.o.v) ctx.err(`${f}:\t ${(100 - (z.sz / Math.max(1, U.bytes(n.s))) * 100).toFixed(1)}% -- ${g.o.k ? 'created' : 'replaced with'} ${f}.gz`);
          if (!g.o.k) delete pr.p.c[pr.name];
        }
        pr.p.mt = Date.now();
      }
      return rc;
    };
  }
  C.gzip = gzipCmd(false);
  C.gunzip = gzipCmd(true);
  C.zcat = function (ctx) {
    const ins = inputs(ctx, ctx.args.filter((x) => x[0] !== '-'), 'zcat');
    if (!ins) return 1;
    ins.forEach((f) => ctx.out(f.text.startsWith(GZ) ? f.text.slice(GZ.length) : f.text));
    return ins.fail ? 1 : 0;
  };

  /* ================================================================== */
  /* tar — archives simulées : la liste des fichiers est gardée en JSON  */
  /* ================================================================== */
  const TAR = 'TARSIM1\n';
  const isTar = (s) => s.startsWith(TAR) || (s.startsWith(GZ) && s.startsWith(TAR, GZ.length));
  K.tar = { TAR, isTar };

  C.tar = function (ctx) {
    const a = ctx.args.slice();
    if (!a.length) { ctx.err("tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\nTry 'tar --help' or 'tar --usage' for more information."); return 2; }
    // Style traditionnel : `tar cvf a.tar x` = `tar -cvf a.tar x`
    if (a[0][0] !== '-') a[0] = '-' + a[0];
    const o = {}, files = [];
    let file, dir;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-C' || x === '--directory') { dir = a[++i]; continue; }
      if (x === '--gzip') { o.z = true; continue; }
      if (x[0] === '-' && x.length > 1 && x[1] !== '-') {
        for (const ch of x.slice(1)) {
          if ('cxtvzpj'.includes(ch)) o[ch] = true;
          else if (ch === 'f') file = a[++i];
          else if (ch === 'C') dir = a[++i];
          else { ctx.err(`tar: invalid option -- '${ch}'\nTry 'tar --help' or 'tar --usage' for more information.`); return 2; }
        }
        continue;
      }
      files.push(x);
    }
    const modes = ['c', 'x', 't'].filter((m) => o[m]);
    if (modes.length !== 1) { ctx.err(modes.length ? "tar: You may not specify more than one '-Acdtrux', '--delete' or  '--test-label' option" : "tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options"); return 2; }
    if (file === undefined) { ctx.err(`tar: Refusing to ${o.c ? 'write archive contents to' : 'read archive contents from'} terminal (missing -f option?)\ntar: Error is not recoverable: exiting now`); return 2; }
    const fs = ctx.fs, user = ctx.user;
    let rc = 0;

    if (o.c) {
      if (!files.length) { ctx.err('tar: Cowardly refusing to create an empty archive'); return 2; }
      const entries = [];
      let warned = false;
      const addNode = (n, name) => {
        if (n.t === 'f' && !fs.can(n, user, 'r')) { ctx.err(`tar: ${name}: Cannot open: Permission denied`); rc = 2; return; }
        if (n.t === 'd' && (!fs.can(n, user, 'r') || !fs.can(n, user, 'x'))) { ctx.err(`tar: ${name}: Cannot open: Permission denied`); rc = 2; return; }
        const e = { p: name + (n.t === 'd' && !name.endsWith('/') ? '/' : ''), t: n.t, m: n.m, o: n.o, g: n.g, mt: n.mt };
        if (n.t === 'f') e.s = n.s; else if (n.t === 'l') e.to = n.to;
        entries.push(e);
        if (o.v) ctx.out(e.p + '\n');
        if (n.t === 'd') Object.keys(n.c).sort().forEach((k) => addNode(n.c[k], pj(name, k)));
      };
      for (const f of files) {
        const lk = fs.lookup(ctx.abs(f), user, true);
        if (lk.e) { ctx.err(`tar: ${f}: Cannot stat: ${E(lk.e)}`); rc = 2; continue; }
        let name = f;
        if (name.startsWith('/')) { if (!warned) { ctx.err("tar: Removing leading `/' from member names"); warned = true; } name = name.replace(/^\/+/, ''); }
        addNode(lk.n, name.replace(/\/+$/, '') || '.');
      }
      if (rc && !entries.length) { ctx.err('tar: Exiting with failure status due to previous errors'); return 2; }
      const raw = TAR + JSON.stringify(entries);
      const data = entries.reduce((s, e) => s + 512 + Math.ceil(U.bytes(e.s || '') / 512) * 512, 1024);
      const node = K.F(o.z ? GZ + raw : raw);
      node.sz = o.z ? Math.max(120, Math.round(data * 0.12)) : Math.ceil(data / 10240) * 10240;
      const pr = fs.lookupParent(ctx.abs(file), user);
      if (pr.e || !fs.can(pr.p, user, 'w') || (pr.p.c[pr.name] && (pr.p.c[pr.name].t !== 'f' || !fs.can(pr.p.c[pr.name], user, 'w')))) {
        ctx.err(`tar: ${file}: Cannot open: ${E(pr.e || 'EACCES')}\ntar: Error is not recoverable: exiting now`); return 2;
      }
      node.o = user; node.g = K.USERS[user] ? K.USERS[user].groups[0] : user; node.m = 0o666 & ~fs.umask;
      pr.p.c[pr.name] = node; pr.p.mt = Date.now();
      if (rc) ctx.err('tar: Exiting with failure status due to previous errors');
      return rc;
    }

    const text = readText(ctx, file, 'tar');
    if (text === null) { ctx.err('tar: Error is not recoverable: exiting now'); return 2; }
    let raw = text;
    if (raw.startsWith(GZ)) raw = raw.slice(GZ.length);
    else if (o.z) { ctx.err('\ngzip: stdin: not in gzip format\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now'); return 2; }
    let entries;
    try { if (!raw.startsWith(TAR)) throw 0; entries = JSON.parse(raw.slice(TAR.length)); } catch (e) { ctx.err('tar: This does not look like a tar archive\ntar: Exiting with failure status due to previous errors'); return 2; }
    const want = (e) => !files.length || files.some((f) => { const x = f.replace(/\/+$/, ''); return e.p.replace(/\/+$/, '') === x || e.p.startsWith(x + '/'); });
    const picked = entries.filter(want);
    files.forEach((f) => { if (!entries.some((e) => { const x = f.replace(/\/+$/, ''); return e.p.replace(/\/+$/, '') === x || e.p.startsWith(x + '/'); })) { ctx.err(`tar: ${f}: Not found in archive`); rc = 2; } });

    if (o.t) {
      picked.forEach((e) => ctx.out(o.v
        ? `${modeStr(e)} ${e.o}/${e.g} ${String(e.t === 'f' ? U.bytes(e.s) : 0).padStart(9)} ${strftime('%F %R', new Date(e.mt))} ${e.p}${e.t === 'l' ? ' -> ' + e.to : ''}\n`
        : e.p + '\n'));
    } else {
      const base = dir === undefined ? ctx.sh.cwd : ctx.abs(dir);
      const bl = fs.lookup(base, user);
      if (bl.e || bl.n.t !== 'd') { ctx.err(`tar: ${dir}: Cannot open: ${E(bl.e || 'ENOTDIR')}\ntar: Error is not recoverable: exiting now`); return 2; }
      for (const e of picked) {
        const abs = fs.norm(e.p, base, '/');
        if (!(abs === base || abs.startsWith(base === '/' ? '/' : base + '/'))) { ctx.err(`tar: ${e.p}: Member name contains '..'`); rc = 2; continue; }
        const owner = user === 'root' && K.USERS[e.o] ? e.o : user;
        let err = null;
        // Les dossiers parents manquants sont créés au passage
        let cur = '';
        const parts = fs.parts(abs);
        for (let i = 0; i < parts.length - (e.t === 'd' ? 0 : 1) && !err; i++) {
          cur += '/' + parts[i];
          const lk = fs.lookup(cur, user);
          if (lk.e === 'ENOENT') err = fs.mkdir(cur, user);
          else if (lk.e) err = lk.e;
        }
        if (!err && e.t === 'f') { err = fs.writeFile(abs, e.s, user, false); if (!err) { const n = fs.get(abs); n.m = e.m; n.o = owner; if (o.p || user === 'root') n.mt = e.mt; } }
        else if (!err && e.t === 'd') { const n = fs.get(abs); if (n && n.t === 'd') n.m = e.m; }
        else if (!err && e.t === 'l') { const pr = fs.lookupParent(abs, user); if (pr.e || !fs.can(pr.p, user, 'w')) err = pr.e || 'EACCES'; else pr.p.c[pr.name] = K.L(e.to, owner); }
        if (err) { ctx.err(`tar: ${e.p}: Cannot open: ${E(err)}`); rc = 2; continue; }
        if (o.v) ctx.out(e.p + '\n');
      }
    }
    if (rc) ctx.err('tar: Exiting with failure status due to previous errors');
    return rc;
  };

  /* ================================================================== */
  /* Paj man                                                             */
  /* ================================================================== */
  doc('sed', "sed [-n] [-i] [-E] 'SCRIPT' [FICHIER]...",
    "Transforme un texte ligne par ligne, sans ouvrir d'éditeur.\ns/MOTIF/TEXTE/   remplace la première correspondance de chaque ligne (g : toutes, i : sans casse)\nNp, /MOTIF/p     affiche la ligne N ou les lignes qui correspondent (avec -n)\nNd, /MOTIF/d     supprime ces lignes ; N,M désigne un intervalle, $ la dernière ligne\n-n  n'affiche que ce que `p` demande\n-i  modifie le fichier lui-même au lieu d'afficher\n-E  expressions régulières étendues ; & reprend le texte trouvé, \\1 le premier groupe",
    'Chanje yon tèks liy pa liy, san ouvri yon editè.\ns/MODÈL/TÈKS/   ranplase premye fwa li jwenn nan chak liy (g: tout, i: san diferans majiskil)\nNp, /MODÈL/p    montre liy N oswa liy ki koresponn (ak -n)\nNd, /MODÈL/d    efase liy sa yo; N,M vle di yon entèval, $ dènye liy lan\n-n  montre sèlman sa `p` mande\n-i  chanje fichye a li menm olye li montre\n-E  ekspresyon regilye etandi; & reprann tèks li jwenn nan, \\1 premye gwoup la',
    ["sed 's/chat/chien/g' texte.txt", "sed -n '5,10p' journal.log", "sed '/^#/d' config.txt", "sed -i 's/ancien/nouveau/' notes.txt"]);
  doc('awk', "awk [-F SEP] 'PROGRAMME' [FICHIER]...",
    "Traite un texte colonne par colonne. Un programme est une suite de `motif { action }`.\n$1, $2…  les colonnes de la ligne ; $0 la ligne entière ; NF le nombre de colonnes ; NR le numéro de ligne\n-F SEP   séparateur de colonnes (espaces par défaut)\n/motif/  ne traite que les lignes qui correspondent ; on peut aussi écrire $3 > 100, NR == 1, $1 ~ /^a/\nBEGIN { } s'exécute avant la lecture, END { } après (pour un total, par exemple)\nIci : print, printf, variables, if/else, length, substr, toupper, tolower. Pas de boucles.",
    'Travay sou yon tèks kolòn pa kolòn. Yon pwogram se yon seri `modèl { aksyon }`.\n$1, $2…  kolòn liy lan; $0 tout liy lan; NF kantite kolòn; NR nimewo liy lan\n-F SEP   separatè kolòn (espas pa defo)\n/modèl/  travay sèlman sou liy ki koresponn; ou ka ekri tou $3 > 100, NR == 1, $1 ~ /^a/\nBEGIN { } egzekite anvan li kòmanse li, END { } apre (pou yon total, pa egzanp)\nIsit la: print, printf, varyab, if/else, length, substr, toupper, tolower. Pa gen boukl.',
    ["awk '{print $1}' fichier.txt", "awk -F: '{print $1, $3}' /etc/passwd", "awk -F: '$3 >= 1000 {print $1}' /etc/passwd", "awk '{s += $2} END {print s}' notes.txt", "ls -l | awk 'NR > 1 {print $9, $5}'"]);
  doc('tar', 'tar -c|-x|-t [-v] [-z] -f ARCHIVE [FICHIER]...',
    "Regroupe des fichiers et des dossiers dans une seule archive, ou les en ressort.\n-c  créer une archive, -x  extraire, -t  lister le contenu\n-f ARCHIVE  nom de l'archive (obligatoire)\n-v  affiche les fichiers traités\n-z  compresse ou décompresse avec gzip (archive .tar.gz ou .tgz)\n-C DOSSIER  extrait dans ce dossier",
    'Mete fichye ak dosye ansanm nan yon sèl achiv, oswa retire yo ladan l.\n-c  kreye yon achiv, -x  ekstrè, -t  bay lis sa ki ladan l\n-f ACHIV  non achiv la (obligatwa)\n-v  montre fichye l ap trete yo\n-z  konprese oswa dekonprese ak gzip (achiv .tar.gz oswa .tgz)\n-C DOSYE  ekstrè nan dosye sa a',
    ['tar -cvf sauvegarde.tar Documents', 'tar -tvf sauvegarde.tar', 'tar -xvf sauvegarde.tar', 'tar -czvf etc.tar.gz /etc', 'tar -xzf etc.tar.gz -C /tmp']);
  doc('gzip', 'gzip [-k] [-d] FICHIER...',
    'Compresse un fichier : `notes.txt` devient `notes.txt.gz`, plus petit.\n-k  garde aussi le fichier d\'origine\n-d  décompresse (comme gunzip)\n-c  écrit le résultat sur la sortie standard',
    'Konprese yon fichye: `notes.txt` vin `notes.txt.gz`, ki pi piti.\n-k  kenbe fichye orijinal la tou\n-d  dekonprese (tankou gunzip)\n-c  ekri rezilta a sou sòti estanda a', ['gzip journal.log', 'gzip -k notes.txt', 'ls -l journal.log.gz']);
  doc('gunzip', 'gunzip FICHIER.gz...', 'Décompresse un fichier .gz et lui rend son nom d\'origine.', 'Dekonprese yon fichye .gz epi remèt li non orijinal li.', ['gunzip journal.log.gz']);
  doc('zcat', 'zcat FICHIER.gz...', 'Affiche le contenu d\'un fichier .gz sans le décompresser sur le disque.', 'Montre sa ki nan yon fichye .gz san l pa dekonprese l sou disk la.', ['zcat journal.log.gz | head']);

  K.cmdutil.CATS.push([{ fr: 'Texte avancé et archives', kr: 'Tèks avanse ak achiv' }, 'sed awk tar gzip gunzip zcat']);
  wrapHelp(Object.keys(C));
  void dim; void tr;
})(globalThis);
