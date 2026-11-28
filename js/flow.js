/* TiShell — scripts bash : if, for, while, until, case, fonctions, test, read */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;
  const C = K.commands;
  const Shell = K.Shell;
  const { doc, CATS } = K.cmdutil;

  class Syntax extends K.ShellSyntax {}
  class Incomplete extends Syntax {}
  const sig = (flowSig, code) => ({ flowSig, code });
  const MAX_TURNS = 20000;

  /* ---------- 1. Découpage en instructions (`;` et retours à la ligne hors guillemets) ---------- */
  function split(text) {
    const units = [];
    let cur = '', i = 0;
    const push = () => { if (cur.trim()) units.push(cur.trim()); cur = ''; };
    while (i < text.length) {
      const c = text[i];
      if (c === '\\') {
        if (text[i + 1] === '\n') { i += 2; continue; }          // ligne continuée
        cur += text.slice(i, i + 2); i += 2; continue;
      }
      if (c === "'" || c === '`') {
        const j = text.indexOf(c, i + 1);
        if (j < 0) throw new Incomplete(`unexpected EOF while looking for matching \`${c}'`);
        cur += text.slice(i, j + 1); i = j + 1; continue;
      }
      if (c === '"') {
        let j = i + 1;
        while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
        if (j >= text.length) throw new Incomplete('unexpected EOF while looking for matching `"\'');
        cur += text.slice(i, j + 1); i = j + 1; continue;
      }
      if (c === '$' && text[i + 1] === '(') {
        const j = K.matchParen(text, i + 1);
        if (j < 0) throw new Incomplete("unexpected EOF while looking for matching `)'");
        cur += text.slice(i, j + 1); i = j + 1; continue;
      }
      if (c === '#' && (!cur || /\s$/.test(cur))) { while (i < text.length && text[i] !== '\n') i++; continue; }
      if (c === ';' && text[i + 1] === ';') { push(); units.push(';;'); i += 2; continue; }
      if (c === ';' || c === '\n') { push(); i++; continue; }
      cur += c; i++;
    }
    push();
    // `then cmd`, `do cmd`, `else cmd`, `if cmd`… : le mot-clé devient une instruction à part
    const out = [];
    const lead = (u) => {
      const m = u.match(/^(then|do|else|if|elif|while|until|\{)\s+(\S[\s\S]*)$/);
      if (m) { out.push(m[1]); lead(m[2]); } else out.push(u);
    };
    units.forEach(lead);
    return out;
  }

  // Position d'un `|` de premier niveau suivi de while/until (cmd | while read …), ou -1
  function pipeLoop(u) {
    let q = null;
    for (let i = 0; i < u.length; i++) {
      const c = u[i];
      if (q) { if (c === q) q = null; else if (c === '\\') i++; continue; }
      if (c === "'" || c === '"' || c === '`') { q = c; continue; }
      if (c === '\\') { i++; continue; }
      if (c === '$' && u[i + 1] === '(') { const j = K.matchParen(u, i + 1); if (j > 0) i = j; continue; }
      if (c === '|' && u[i + 1] !== '|' && u[i - 1] !== '|' && /^\s*(while|until)\s/.test(u.slice(i + 1))) return i;
    }
    return -1;
  }

  /* ---------- 2. Analyse : instructions → arbre ---------- */
  const first = (u) => (u === undefined ? '' : (u.match(/^\S+/) || [''])[0]);
  const CLOSERS = ['then', 'do', 'done', 'fi', 'elif', 'else', 'esac', '}', ';;'];

  function parse(units) {
    let i = 0;
    const expect = (kw) => {
      if (i >= units.length) throw new Incomplete('syntax error: unexpected end of file');
      if (first(units[i]) !== kw) throw new Syntax(`syntax error near unexpected token \`${first(units[i])}'`);
      return units[i++].slice(kw.length).trim();
    };
    const block = (stops) => {
      const nodes = [];
      for (;;) {
        if (i >= units.length) { if (stops.length) throw new Incomplete('syntax error: unexpected end of file'); return nodes; }
        const f = first(units[i]);
        if (stops.includes(f)) return nodes;
        if (CLOSERS.includes(f)) throw new Syntax(`syntax error near unexpected token \`${f}'`);
        nodes.push(stmt());
      }
    };
    const loop = (until, input) => {
      const cond = block(['do']); expect('do');
      const body = block(['done']);
      return { t: 'while', until, cond, body, input, redir: expect('done') };
    };
    function stmt() {
      const u = units[i];
      const f = first(u);
      let m;
      if (u === 'if') {
        i++;
        const node = { t: 'if', clauses: [], els: null };
        for (;;) {
          const cond = block(['then']); expect('then');
          node.clauses.push({ cond, body: block(['elif', 'else', 'fi']) });
          if (units[i] === 'elif') { i++; continue; }
          if (units[i] === 'else') { i++; node.els = block(['fi']); }
          node.redir = expect('fi');
          return node;
        }
      }
      if (u === 'while' || u === 'until') { i++; return loop(u === 'until'); }
      const pl = pipeLoop(u);
      if (pl >= 0) {
        const rest = u.slice(pl + 1).trim();
        units.splice(i, 1, ...split(rest));
        const kw = units[i++];
        return loop(kw === 'until', u.slice(0, pl).trim());
      }
      if (f === 'for') {
        m = u.match(/^for\s+([A-Za-z_]\w*)(?:\s+in(?:\s+([\s\S]*))?)?$/);
        if (!m) throw new Syntax("syntax error near unexpected token `for'");
        i++; expect('do');
        const body = block(['done']);
        return { t: 'for', v: m[1], words: /\sin(\s|$)/.test(u) ? (m[2] || '') : null, body, redir: expect('done') };
      }
      if (f === 'case') {
        m = u.match(/^case\s+([\s\S]+?)\s+in(?:\s+([\s\S]+))?$/);
        if (!m) { if (i === units.length - 1) throw new Incomplete('syntax error: unexpected end of file'); throw new Syntax("syntax error near unexpected token `case'"); }
        if (m[2]) units.splice(i + 1, 0, m[2]);
        i++;
        const node = { t: 'case', word: m[1], arms: [] };
        for (;;) {
          if (i >= units.length) throw new Incomplete('syntax error: unexpected end of file');
          if (first(units[i]) === 'esac') { i++; return node; }
          const a = units[i], p = a.indexOf(')');
          if (p < 0) throw new Syntax(`syntax error near unexpected token \`${first(a)}'`);
          const rest = a.slice(p + 1).trim();
          if (rest) units.splice(i + 1, 0, ...split(rest));
          i++;
          const body = block([';;', 'esac']);
          if (units[i] === ';;') i++;
          node.arms.push({ pats: a.slice(0, p).replace(/^\(/, '').split('|').map((s) => s.trim()), body });
        }
      }
      m = u.match(/^(?:function\s+)?([A-Za-z_][\w-]*)\s*\(\s*\)\s*([\s\S]*)$/) || u.match(/^function\s+([A-Za-z_][\w-]*)\s*([\s\S]*)$/);
      if (m) {
        let rest = m[2].trim();
        i++;
        if (!rest) { if (i >= units.length) throw new Incomplete('syntax error: unexpected end of file'); rest = units[i++]; }
        if (rest[0] !== '{') throw new Syntax("syntax error near unexpected token `" + first(rest) + "'");
        rest = rest.slice(1).trim();
        if (rest) units.splice(i, 0, ...split(rest));
        const body = block(['}']); expect('}');
        return { t: 'fn', name: m[1], body };
      }
      if (u === '{') { i++; const body = block(['}']); expect('}'); return { t: 'group', body }; }
      i++;
      m = u.match(/^\(\(([\s\S]*)\)\)$/);
      if (m) return { t: 'arith', e: m[1] };
      return { t: 'cmd', s: u };
    }
    return block([]);
  }

  const NEEDS = /(^|[;&|\n]\s*)(if|for|while|until|case|function)(\s|$)|^\s*(fi|done|esac|then|do|else|elif)\s*$|^\s*[A-Za-z_][\w-]*\s*\(\s*\)|\n|(^|[;\n]\s*)\(\(|^\s*\{\s/;
  K.flow = {
    needs: (line) => NEEDS.test(line),
    /** Vrai si la ligne ouvre un bloc (if, for, while…) qui n'est pas encore fermé */
    incomplete(line) {
      if (!NEEDS.test(line)) return false;
      try { parse(split(line)); return false; } catch (e) { return e instanceof Incomplete; }
    },
    run(sh, text) { sh.runNodes(parse(split(text))); },
  };

  /* ---------- 3. Exécution ---------- */
  // `< fichier`, `> fichier`, `>> fichier` après done ou fi
  function redirs(sh, s) {
    const r = { in: null, out: null, append: false };
    if (!s) return r;
    const toks = K.tokenize(s);
    for (let k = 0; k < toks.length; k++) {
      const t = toks[k], nx = toks[k + 1];
      if (!t.op || !nx || !nx.w) continue;
      const p = sh.expandWord(nx.w)[0] || '';
      if (t.op === '<') r.in = p; else if (t.op === '>' || t.op === '>>') { r.out = p; r.append = t.op === '>>'; }
      k++;
    }
    return r;
  }

  // Exécute fn avec l'entrée et la sortie éventuellement redirigées
  function withIO(sh, node, fn) {
    const r = redirs(sh, node.redir);
    let pushed = false;
    if (node.input) { sh.inbuf.push(lines(sh.capture(node.input))); pushed = true; }
    else if (r.in !== null) {
      const lk = sh.fs.lookup(sh.abs(r.in), sh.user);
      if (lk.e || lk.n.t === 'd' || !sh.fs.can(lk.n, sh.user, 'r')) {
        sh.emit(`bash: ${r.in}: ${lk.e ? K.ERR[lk.e] : lk.n.t === 'd' ? 'Is a directory' : 'Permission denied'}\n`, true); sh.last = 1; return;
      }
      sh.inbuf.push(lines(lk.n.s)); pushed = true;
    }
    if (r.out === null) { try { fn(); } finally { if (pushed) sh.inbuf.pop(); } return; }
    const e = sh.fs.writeFile(sh.abs(r.out), '', sh.user, r.append);
    if (e) { sh.emit(`bash: ${r.out}: ${K.ERR[e] || e}\n`, true); sh.last = 1; if (pushed) sh.inbuf.pop(); return; }
    const saveTerm = sh.term, saveOut = sh.lastOut;
    sh.term = [];
    try { fn(); } finally {
      const produced = sh.term;
      sh.term = saveTerm; sh.lastOut = saveOut;
      if (pushed) sh.inbuf.pop();
      sh.fs.writeFile(sh.abs(r.out), produced.filter((c) => !c.err).map((c) => c.s).join(''), sh.user, true);
      produced.filter((c) => c.err).forEach((c) => sh.term.push(c));
    }
  }
  function lines(s) { const a = String(s || '').split('\n'); if (a[a.length - 1] === '') a.pop(); return a; }

  // Un mot non protégé qui contient une variable est redécoupé sur les espaces (liste de `for`)
  function forWords(sh, src) {
    const out = [];
    for (const t of K.tokenize(src)) {
      if (!t.w) continue;
      const vals = sh.expandWord(t.w);
      const splitIt = t.w.parts.some((p) => p.q === 'n' && p.s.includes('$'));
      vals.forEach((v) => { if (splitIt) out.push(...v.split(/\s+/).filter(Boolean)); else out.push(v); });
    }
    return out;
  }
  const oneWord = (sh, src) => K.tokenize(src).filter((t) => t.w).map((t) => sh.expandWord(t.w).join(' ')).join(' ');

  // (( i++ )), (( i += 2 )), (( n = a * 2 )), (( a < b )) → valeur
  function arithStmt(sh, e) {
    const get = (n) => parseInt(sh.env[n] !== undefined ? sh.env[n] : sh.vars[n], 10) || 0;
    const set = (n, v) => { if (sh.env[n] !== undefined) sh.env[n] = String(v); else sh.vars[n] = String(v); return v; };
    const val = (x) => parseInt(sh.arith(x), 10) || 0;
    let m = e.match(/^\s*([A-Za-z_]\w*)\s*(\+\+|--)\s*$/);
    if (m) return set(m[1], get(m[1]) + (m[2] === '++' ? 1 : -1));
    m = e.match(/^\s*(\+\+|--)\s*([A-Za-z_]\w*)\s*$/);
    if (m) return set(m[2], get(m[2]) + (m[1] === '++' ? 1 : -1));
    m = e.match(/^\s*([A-Za-z_]\w*)\s*([-+*/%]?)=(?!=)([\s\S]+)$/);
    if (m) {
      const a = get(m[1]), b = val(m[3]);
      return set(m[1], m[2] === '' ? b : m[2] === '+' ? a + b : m[2] === '-' ? a - b : m[2] === '*' ? a * b : b === 0 ? 0 : m[2] === '/' ? Math.trunc(a / b) : a % b);
    }
    m = e.match(/^([\s\S]+?)(<=|>=|==|!=|<|>)([\s\S]+)$/);
    if (m) {
      const a = val(m[1]), b = val(m[3]);
      return ({ '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b, '==': a === b, '!=': a !== b })[m[2]] ? 1 : 0;
    }
    return val(e);
  }

  const P = Shell.prototype;
  P.turn = function () {
    if (--this.budget >= 0 && this.term.length < 4000) return;
    this.emit(K.i18n.L({ fr: 'tishell: boucle arrêtée après ' + MAX_TURNS + ' tours (simulation)', kr: 'tishell: bouk la kanpe apre ' + MAX_TURNS + ' tou (similasyon)' }) + '\n', true);
    throw sig('exit', 130);
  };
  P.runNodes = function (nodes) { for (const n of nodes) this.runNode(n); };
  P.runNode = function (n) {
    const sh = this;
    switch (n.t) {
      case 'cmd': sh.execOne(n.s); return;
      case 'arith': sh.last = arithStmt(sh, n.e) !== 0 ? 0 : 1; return;
      case 'group': sh.runNodes(n.body); return;
      case 'fn': sh.funcs[n.name] = n.body; sh.last = 0; return;
      case 'if':
        withIO(sh, n, () => {
          for (const c of n.clauses) {
            sh.runNodes(c.cond);
            if (sh.last === 0) { sh.runNodes(c.body); return; }
          }
          if (n.els) sh.runNodes(n.els); else sh.last = 0;
        });
        return;
      case 'while':
        withIO(sh, n, () => {
          let code = 0;
          for (;;) {
            sh.turn();
            sh.runNodes(n.cond);
            if ((sh.last === 0) === n.until) break;
            try { sh.runNodes(n.body); code = sh.last; } catch (e) { if (e.flowSig === 'break') break; if (e.flowSig !== 'continue') throw e; }
          }
          sh.last = code;
        });
        return;
      case 'for':
        withIO(sh, n, () => {
          const list = n.words === null ? sh.pos.slice(1) : forWords(sh, n.words);
          let code = 0;
          for (const v of list) {
            sh.turn();
            if (sh.env[n.v] !== undefined) sh.env[n.v] = v; else sh.vars[n.v] = v;
            try { sh.runNodes(n.body); code = sh.last; } catch (e) { if (e.flowSig === 'break') break; if (e.flowSig !== 'continue') throw e; }
          }
          sh.last = code;
        });
        return;
      case 'case': {
        const w = oneWord(sh, n.word);
        sh.last = 0;
        for (const arm of n.arms) {
          if (arm.pats.some((p) => U.globToRe(sh.expandVars(p.replace(/^(["'])([\s\S]*)\1$/, '$2'))).test(w))) { sh.runNodes(arm.body); return; }
        }
        return;
      }
    }
  };

  /** Paramètres positionnels : $0 $1 … $# $@ $* */
  P.setPos = function (argv) {
    this.pos = argv.slice();
    for (let k = 0; k < 10; k++) { if (argv[k] !== undefined) this.vars[String(k)] = argv[k]; else delete this.vars[String(k)]; }
    this.vars['#'] = String(Math.max(0, argv.length - 1));
    this.vars['@'] = this.vars['*'] = argv.slice(1).join(' ');
  };
  P.callFn = function (name, argv, o) {
    if (this.depth > 30) { o.push([2, 'bash: maximum recursion depth exceeded\n']); return 1; }
    const savePos = this.pos, saveTerm = this.term, saveOut = this.lastOut;
    this.term = []; this.depth++; this.fnDepth++;
    this.setPos([savePos[0] || 'bash'].concat(argv.slice(1)));
    try { this.turn(); this.runNodes(this.funcs[name]); }
    catch (e) { if (!e || e.flowSig !== 'return') throw e; this.last = e.code === null ? this.last : e.code; }
    finally {
      this.depth--; this.fnDepth--;
      const produced = this.term;
      this.term = saveTerm; this.lastOut = saveOut;
      this.setPos(savePos);
      produced.forEach((c) => o.push([c.err ? 2 : 1, c.s]));
    }
    return this.last;
  };

  /* ---------- 4. Commandes internes ---------- */
  const num = (s) => (/^\s*-?\d+\s*$/.test(s) ? parseInt(s, 10) : null);

  // test EXPR, [ EXPR ], [[ EXPR ]]
  function evalTest(ctx, a, glob) {
    let i = 0;
    const bad = (m) => { throw new Error(m); };
    const file = (p, nofollow) => ctx.fs.lookup(ctx.abs(p), ctx.user, nofollow);
    const unary = {
      e: (lk) => !lk.e, f: (lk) => !lk.e && lk.n.t === 'f', d: (lk) => !lk.e && lk.n.t === 'd',
      s: (lk) => !lk.e && lk.n.t === 'f' && (lk.n.s || '').length > 0,
      r: (lk) => !lk.e && ctx.fs.can(lk.n, ctx.user, 'r'), w: (lk) => !lk.e && ctx.fs.can(lk.n, ctx.user, 'w'),
      x: (lk) => !lk.e && ctx.fs.can(lk.n, ctx.user, 'x'),
    };
    const BIN = ['=', '==', '!=', '-eq', '-ne', '-lt', '-le', '-gt', '-ge', '=~'];
    function prim() {
      const t = a[i];
      if (t === undefined) bad('argument expected');
      if (BIN.includes(t) && a[i + 1] !== undefined) bad(`${t}: unary operator expected`);
      if (t === '!') { i++; return !prim(); }
      if (t === '(') { i++; const v = or(); if (a[i] !== ')') bad("`)' expected"); i++; return v; }
      if (BIN.includes(a[i + 1])) {
        const l = a[i], op = a[i + 1], r = a[i + 2];
        if (r === undefined) bad(`${op}: argument expected`);
        i += 3;
        if (op === '=' || op === '==') return glob ? U.globToRe(r).test(l) : l === r;
        if (op === '!=') return glob ? !U.globToRe(r).test(l) : l !== r;
        if (op === '=~') { try { return new RegExp(r.slice(0, 200)).test(l); } catch (e) { return false; } }
        const x = num(l), y = num(r);
        if (x === null) bad(`${l}: integer expression expected`);
        if (y === null) bad(`${r}: integer expression expected`);
        return { '-eq': x === y, '-ne': x !== y, '-lt': x < y, '-le': x <= y, '-gt': x > y, '-ge': x >= y }[op];
      }
      if (/^-[a-zA-Z]$/.test(t) && a[i + 1] !== undefined && a[i + 1] !== '-a' && a[i + 1] !== '-o') {
        const v = a[i + 1], k = t[1]; i += 2;
        if (k === 'z') return v === '';
        if (k === 'n') return v !== '';
        if (k === 'L' || k === 'h') { const lk = file(v, true); return !lk.e && lk.n.t === 'l'; }
        if (unary[k]) return unary[k](file(v));
        bad(`${t}: unary operator expected`);
      }
      if (a[i + 1] !== undefined && a[i + 1] !== '-a' && a[i + 1] !== '-o' && a[i + 1] !== ')') bad(`${a[i + 1]}: binary operator expected`);
      i++;
      return t !== '';
    }
    function and() { let v = prim(); while (a[i] === '-a') { i++; const r = prim(); v = v && r; } return v; }
    function or() { let v = and(); while (a[i] === '-o') { i++; const r = and(); v = v || r; } return v; }
    if (!a.length) return false;
    const v = or();
    if (i < a.length) bad('too many arguments');
    return v;
  }
  function testCmd(open, close) {
    return function (ctx) {
      let a = ctx.args.slice();
      if (close) {
        if (a[a.length - 1] !== close) { ctx.err(`bash: ${open}: missing \`${close}'`); return 2; }
        a = a.slice(0, -1);
      }
      try { return evalTest(ctx, a, open === '[[') ? 0 : 1; } catch (e) { ctx.err(`bash: ${open}: ${e.message}`); return 2; }
    };
  }
  C.test = testCmd('test', null);
  C['['] = testCmd('[', ']');
  C['[['] = testCmd('[[', ']]');

  C.read = function (ctx) {
    const sh = ctx.sh;
    const g = K.cmdutil.getopts(ctx.args, { flags: 'rs', val: 'pnt' });
    if (g.bad) { ctx.err(`bash: read: -${g.bad}: invalid option`); return 2; }
    const names = g.rest.length ? g.rest : ['REPLY'];
    let line;
    const buf = sh.inbuf[sh.inbuf.length - 1];
    if (ctx.stdin !== null && ctx.stdin !== undefined) line = lines(ctx.stdin)[0];
    else if (buf) line = buf.shift();
    else {
      // Pas d'entrée redirigée : on demande à l'utilisateur
      const prompt = g.o.p || '';
      const ans = K.ask ? K.ask(prompt, !!g.o.s) : null;
      if (prompt) ctx.err(prompt + (g.o.s || ans === null ? '' : ans));
      else if (ans !== null && !g.o.s) ctx.err(ans);
      line = ans === null ? undefined : ans;
    }
    const eof = line === undefined;
    const parts = eof ? [] : line.trim().split(/\s+/).filter(Boolean);
    names.forEach((n, k) => {
      const v = k === names.length - 1 ? parts.slice(k).join(' ') : parts[k] || '';
      if (sh.env[n] !== undefined) sh.env[n] = v; else sh.vars[n] = v;
    });
    return eof ? 1 : 0;
  };

  C[':'] = function () { return 0; };
  // printf FORMAT [ARGUMENTS…] : %s %d %i %f %x %o %c %%, largeur et précision, \\n \\t
  C.printf = function (ctx) {
    if (!ctx.args.length) { ctx.err('printf: usage: printf format [arguments]'); return 2; }
    const esc = (x) => x.replace(/\\(n|t|r|\\|e|a|0)/g, (m, c) => ({ n: '\n', t: '\t', r: '\r', '\\': '\\', e: '\x1b', a: '', 0: '' })[c]);
    const fmt = esc(ctx.args[0]), rest = ctx.args.slice(1);
    let k = 0, out = '', guard = 0;
    do {
      const start = k;
      out += fmt.replace(/%(-?)(0?)(\d*)(?:\.(\d+))?([sdifxoc%])/g, (m, left, zero, w, prec, c) => {
        if (c === '%') return '%';
        const a = rest[k++];
        let v;
        if (c === 's') v = prec !== undefined ? String(a === undefined ? '' : a).slice(0, +prec) : String(a === undefined ? '' : a);
        else if (c === 'c') v = String(a === undefined ? '' : a).slice(0, 1);
        else if (c === 'f') v = (parseFloat(a) || 0).toFixed(prec === undefined ? 6 : +prec);
        else { const n = parseInt(a, 10) || 0; v = c === 'x' ? n.toString(16) : c === 'o' ? n.toString(8) : String(n); }
        const width = +w || 0;
        if (v.length >= width) return v;
        return left ? v.padEnd(width) : zero && c !== 's' ? v.padStart(width, '0') : v.padStart(width);
      });
      if (k === start) break;
    } while (k < rest.length && ++guard < 1000);
    ctx.out(out);
    return 0;
  };
  C.break = function () { throw sig('break'); };
  C.continue = function () { throw sig('continue'); };
  C.return = function (ctx) {
    if (!ctx.sh.fnDepth && !ctx.sh.scriptDepth) { ctx.err("bash: return: can only `return' from a function or sourced script"); return 1; }
    throw sig('return', ctx.args.length ? (parseInt(ctx.args[0], 10) || 0) & 255 : null);
  };
  const exitShell = C.exit;
  C.exit = function (ctx) {
    if (ctx.sh.scriptDepth || ctx.sh.fnDepth) throw sig('exit', ctx.args.length ? (parseInt(ctx.args[0], 10) || 0) & 255 : null);
    return exitShell(ctx);
  };
  C.shift = function (ctx) {
    const sh = ctx.sh, n = ctx.args.length ? parseInt(ctx.args[0], 10) || 0 : 1;
    if (n > sh.pos.length - 1) return 1;
    sh.setPos([sh.pos[0]].concat(sh.pos.slice(1 + n)));
    return 0;
  };
  C.local = function (ctx) {
    ctx.args.forEach((a) => { const k = a.indexOf('='); if (k > 0) ctx.sh.vars[a.slice(0, k)] = a.slice(k + 1); });
    return 0;
  };
  C.let = function (ctx) {
    let v = 0;
    if (!ctx.args.length) { ctx.err('bash: let: expression expected'); return 1; }
    ctx.args.forEach((e) => { v = arithStmt(ctx.sh, e); });
    return v !== 0 ? 0 : 1;
  };
  C.source = function (ctx) {
    const sh = ctx.sh, p = ctx.args[0];
    if (!p) { ctx.err(`bash: ${ctx.name}: filename argument required`); return 2; }
    const lk = ctx.fs.lookup(ctx.abs(p), ctx.user);
    if (lk.e) { ctx.err(`bash: ${p}: ${K.ERR[lk.e]}`); return 1; }
    if (lk.n.t === 'd') { ctx.err(`bash: ${p}: Is a directory`); return 1; }
    if (!ctx.fs.can(lk.n, ctx.user, 'r')) { ctx.err(`bash: ${p}: Permission denied`); return 1; }
    return sh.runScript(lk.n.s, [sh.pos[0] || 'bash'].concat(ctx.args.slice(1)), null, ctx.o, true);
  };
  C['.'] = C.source;
  [':', 'printf', 'test', '[', '[[', 'read', 'break', 'continue', 'return', 'exit', 'shift', 'local', 'let', 'source', '.'].forEach((n) => { C[n].builtin = true; });

  /* ---------- 5. Manuel ---------- */
  doc('test [', 'test EXPRESSION\n[ EXPRESSION ]',
    "Évalue une condition et réussit (code 0) si elle est vraie. S'utilise surtout avec `if` et `while`.\n" +
    'Fichiers : -e existe, -f fichier, -d dossier, -L lien, -r lisible, -w modifiable, -x exécutable, -s non vide.\n' +
    'Textes : -z vide, -n non vide, = égal, != différent.\n' +
    'Nombres : -eq égal, -ne différent, -lt plus petit, -le plus petit ou égal, -gt plus grand, -ge plus grand ou égal.\n' +
    'Logique : ! non, -a et, -o ou. Les espaces autour des crochets sont obligatoires.',
    'Evalye yon kondisyon epi li reyisi (kòd 0) si li vre. Li sèvi sitou ak `if` ak `while`.\n' +
    'Fichye: -e egziste, -f fichye, -d dosye, -L lyen, -r ka li, -w ka modifye, -x ka egzekite, -s pa vid.\n' +
    'Tèks: -z vid, -n pa vid, = egal, != diferan.\n' +
    'Nimewo: -eq egal, -ne diferan, -lt pi piti, -le pi piti oswa egal, -gt pi gran, -ge pi gran oswa egal.\n' +
    'Lojik: ! non, -a e, -o oswa. Espas bò kwochè yo obligatwa.',
    ['[ -f /etc/passwd ] && echo oui', 'test 5 -gt 3 ; echo $?', '[ "$USER" = root ] || echo "pas root"']);
  doc('[[', '[[ EXPRESSION ]]', 'Comme `[ … ]`, mais `==` accepte un motif (`[[ $f == *.txt ]]`) et `=~` une expression régulière.',
    'Tankou `[ … ]`, men `==` aksepte yon modèl (`[[ $f == *.txt ]]`) e `=~` yon ekspresyon regilye.', ['[[ $USER == e* ]] && echo oui']);
  doc(':', ':', 'Ne fait rien et réussit. Utile comme condition toujours vraie : `while :; do … done`.', 'Pa fè anyen epi li reyisi. Itil kòm kondisyon ki toujou vre: `while :; do … done`.', ['while :; do break; done']);
  doc('if', 'if CONDITION; then COMMANDES; [elif CONDITION; then COMMANDES;] [else COMMANDES;] fi',
    'Exécute des commandes seulement si la condition réussit (code de sortie 0).\nLa condition est une commande, le plus souvent `[ … ]`.',
    'Egzekite kòmand yo sèlman si kondisyon an reyisi (kòd sòti 0).\nKondisyon an se yon kòmand, pi souvan `[ … ]`.',
    ['if [ -d Documents ]; then echo "il existe"; else echo "absent"; fi', 'if grep -q root /etc/passwd; then echo trouvé; fi']);
  doc('for', 'for VARIABLE in LISTE; do COMMANDES; done',
    'Répète les commandes une fois pour chaque élément de la liste.\nLa liste peut venir de mots, de `*.txt`, de `{1..5}` ou de `$(commande)`.',
    'Repete kòmand yo yon fwa pou chak eleman nan lis la.\nLis la ka soti nan mo, nan `*.txt`, nan `{1..5}` oswa nan `$(kòmand)`.',
    ['for i in 1 2 3; do echo "tour $i"; done', 'for f in *.txt; do wc -l $f; done', 'for u in $(cut -d: -f1 /etc/passwd); do echo $u; done']);
  doc('while until', 'while CONDITION; do COMMANDES; done\nuntil CONDITION; do COMMANDES; done',
    "`while` répète les commandes tant que la condition réussit ; `until` les répète jusqu'à ce qu'elle réussisse.\n" +
    '`while read ligne; do …; done < fichier` lit un fichier ligne par ligne.\n`break` sort de la boucle, `continue` passe au tour suivant.',
    '`while` repete kòmand yo toutotan kondisyon an reyisi; `until` repete yo jiskaske li reyisi.\n' +
    '`while read liy; do …; done < fichye` li yon fichye liy pa liy.\n`break` soti nan bouk la, `continue` pase nan pwochen tou a.',
    ['i=1; while [ $i -le 3 ]; do echo $i; i=$((i+1)); done', 'while read l; do echo "> $l"; done < /etc/hostname']);
  doc('case', 'case MOT in MOTIF) COMMANDES ;; MOTIF|MOTIF) COMMANDES ;; *) COMMANDES ;; esac',
    'Compare un mot à plusieurs motifs et exécute les commandes du premier qui correspond.\n`*` correspond à tout : on le met en dernier, comme choix par défaut.',
    'Konpare yon mo ak plizyè modèl epi egzekite kòmand premye ki koresponn lan.\n`*` koresponn ak tout bagay: nou mete l an dènye, kòm chwa pa defo.',
    ['case $1 in start) echo démarre ;; stop) echo arrête ;; *) echo "usage: $0 start|stop" ;; esac']);
  doc('read', 'read [-p MESSAGE] [-s] [VARIABLE…]',
    "Lit une ligne et la range dans une ou plusieurs variables (REPLY si aucune n'est donnée).\n" +
    "-p affiche un message avant, -s cache la saisie. Dans TiShell, la question s'ouvre dans une petite fenêtre.",
    'Li yon liy epi mete l nan youn oswa plizyè varyab (REPLY si ou pa bay okenn).\n' +
    '-p afiche yon mesaj anvan, -s kache sa ou tape a. Nan TiShell, kesyon an louvri nan yon ti fenèt.',
    ['read -p "Ton nom : " nom ; echo "Bonjour $nom"', 'echo "a b c" | read x y']);
  doc('source .', '% FICHIER [ARGUMENTS]', 'Exécute les commandes du fichier dans le shell courant : ses variables et ses fonctions restent disponibles ensuite.',
    'Egzekite kòmand ki nan fichye a nan shell kote w ye a: varyab ak fonksyon li yo rete disponib apre.', ['% ~/.bashrc']);
  doc('break continue', '%', '`break` sort de la boucle en cours ; `continue` passe directement au tour suivant.',
    '`break` soti nan bouk la; `continue` pase dirèkteman nan pwochen tou a.', ['for i in 1 2 3; do [ $i = 2 ] && continue; echo $i; done']);
  doc('return', 'return [CODE]', "Termine une fonction avec le code de sortie donné.", 'Fini yon fonksyon ak kòd sòti ou bay la.', ['ok() { return 0; }']);
  doc('printf', 'printf FORMAT [ARGUMENTS…]',
    "Affiche un texte mis en forme, sans retour à la ligne automatique.\n%s texte, %d nombre entier, %f nombre à virgule, %5s largeur 5, %-10s aligné à gauche, %03d complété par des zéros.\n\\n retour à la ligne, \\t tabulation.",
    'Afiche yon tèks ki byen fòmate, san retou alaliy otomatik.\n%s tèks, %d nonm antye, %f nonm ak vigil, %5s lajè 5, %-10s aliyen agoch, %03d ranpli ak zewo.\n\\n retou alaliy, \\t tabilasyon.',
    ['printf "%-10s %5d\\n" ana 42', 'printf "%03d\\n" 7']);
  doc('shift', 'shift [N]', 'Décale les arguments du script : $2 devient $1, $3 devient $2, etc.', 'Deplase agiman script la: $2 vin $1, $3 vin $2, elatriye.', ['shift']);
  doc('let', 'let EXPRESSION', 'Calcule une expression entière. On peut aussi écrire `(( i++ ))` ou `i=$((i+1))`.',
    'Kalkile yon ekspresyon ak nonm antye. Ou ka ekri tou `(( i++ ))` oswa `i=$((i+1))`.', ['let i=i+1', 'let n*=2']);
  doc('local', 'local NOM=VALEUR', "Crée une variable dans une fonction. (Dans TiShell, elle reste visible après la fonction.)",
    'Kreye yon varyab nan yon fonksyon. (Nan TiShell, li rete vizib apre fonksyon an.)', ['local n=5']);
  CATS.push([{ fr: 'Scripts', kr: 'Script' }, 'if for while until case test read printf source break continue return shift let bash']);
})(typeof globalThis !== 'undefined' ? globalThis : this);
