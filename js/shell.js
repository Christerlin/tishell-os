/* TiShell — shell: tokenizer, parser, ekspansyon, pipe, redireksyon */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;
  const LIT_DOLLAR = '\uE000';

  class ShellSyntax extends Error {}

  // Position de la parenthèse fermante de `$(` (les guillemets et l'imbrication sont respectés), ou -1
  function matchParen(line, open) {
    let depth = 0;
    for (let i = open; i < line.length; i++) {
      const c = line[i];
      if (c === '\\') { i++; continue; }
      if (c === "'" || c === '"') { const j = line.indexOf(c, i + 1); if (j < 0) return -1; i = j; continue; }
      if (c === '(') depth++;
      else if (c === ')' && --depth === 0) return i;
    }
    return -1;
  }

  // Arithmétique entière de $(( … )) : + - * / % et parenthèses, sans eval
  function arith(expr) {
    const toks = expr.match(/\d+|[-+*/%()]/g) || [];
    let i = 0;
    const prim = () => {
      const t = toks[i++];
      if (t === '(') { const v = sum(); i++; return v; }
      if (t === '-') return -prim();
      if (t === '+') return prim();
      return parseInt(t, 10) || 0;
    };
    const prod = () => {
      let v = prim();
      while (toks[i] === '*' || toks[i] === '/' || toks[i] === '%') {
        const op = toks[i++], r = prim();
        v = op === '*' ? v * r : r === 0 ? 0 : op === '/' ? Math.trunc(v / r) : v % r;
      }
      return v;
    };
    function sum() { let v = prod(); while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++], r = prod(); v = op === '+' ? v + r : v - r; } return v; }
    return String(sum());
  }

  function tokenize(line) {
    const toks = [];
    let i = 0, word = null;
    const part = (s, q) => {
      if (!word) word = { parts: [] };
      const last = word.parts[word.parts.length - 1];
      if (last && last.q === q && q !== 'c') last.s += s; else word.parts.push({ s, q });
    };
    const end = () => { if (word) { toks.push({ w: word }); word = null; } };
    while (i < line.length) {
      const c = line[i];
      if (c === ' ' || c === '\t') { end(); i++; continue; }
      if (c === '#' && !word) break;
      if (c === "'") {
        const j = line.indexOf("'", i + 1);
        if (j < 0) throw new ShellSyntax("unexpected EOF while looking for matching `''");
        part(line.slice(i + 1, j), 's'); i = j + 1; continue;
      }
      if (c === '"') {
        let j = i + 1, s = '';
        while (j < line.length && line[j] !== '"') {
          if (line[j] === '\\' && j + 1 < line.length && '"\\$`'.includes(line[j + 1])) {
            s += line[j + 1] === '$' ? LIT_DOLLAR : line[j + 1]; j += 2;
          } else if (line[j] === '$' && line[j + 1] === '(') {
            const k = matchParen(line, j + 1);
            if (k < 0) throw new ShellSyntax("unexpected EOF while looking for matching `)'");
            s += line.slice(j, k + 1); j = k + 1; // gardé tel quel : expandDq s'en occupe
          } else s += line[j++];
        }
        if (j >= line.length) throw new ShellSyntax('unexpected EOF while looking for matching `"\'');
        part(s, 'd'); i = j + 1; continue;
      }
      if (c === '\\') { if (i + 1 < line.length) part(line[i + 1], 's'); i += 2; continue; }
      if (c === '|') { end(); if (line[i + 1] === '|') { toks.push({ op: '||' }); i += 2; } else { toks.push({ op: '|' }); i++; } continue; }
      if (c === '&') {
        end();
        if (line[i + 1] === '&') { toks.push({ op: '&&' }); i += 2; }
        else if (line[i + 1] === '>') { toks.push({ op: '&>' }); i += 2; }
        else { toks.push({ op: '&' }); i++; }
        continue;
      }
      if (c === ';') { end(); toks.push({ op: ';' }); i++; continue; }
      if (c === '>' || c === '<') {
        let fd = null;
        if (word && word.parts.length === 1 && word.parts[0].q === 'n' && /^[12]$/.test(word.parts[0].s)) { fd = word.parts[0].s; word = null; }
        else end();
        if (c === '<') { toks.push({ op: '<' }); i++; continue; }
        if (line[i + 1] === '>') { toks.push({ op: '>>', fd }); i += 2; }
        else if (line[i + 1] === '&' && /\d/.test(line[i + 2] || '')) { toks.push({ op: '>&', fd: fd || '1', to: line[i + 2] }); i += 3; }
        else { toks.push({ op: '>', fd }); i++; }
        continue;
      }
      // Substitution de commande : $(cmd) ou `cmd`
      if (c === '$' && line[i + 1] === '(') {
        const j = matchParen(line, i + 1);
        if (j < 0) throw new ShellSyntax("unexpected EOF while looking for matching `)'");
        part(line.slice(i + 2, j), 'c'); i = j + 1; continue;
      }
      if (c === '`') {
        const j = line.indexOf('`', i + 1);
        if (j < 0) throw new ShellSyntax("unexpected EOF while looking for matching ``'");
        part(line.slice(i + 1, j), 'c'); i = j + 1; continue;
      }
      part(c, 'n'); i++;
    }
    end();
    return toks;
  }

  function parse(toks) {
    const list = [];
    let pipe = [], cmd = { words: [], redirs: [] }, nextOp = null;
    const empty = () => !cmd.words.length && !cmd.redirs.length;
    const endCmd = (op) => { if (empty()) throw new ShellSyntax(`syntax error near unexpected token \`${op}'`); pipe.push(cmd); cmd = { words: [], redirs: [] }; };
    for (let k = 0; k < toks.length; k++) {
      const t = toks[k];
      if (t.w) { cmd.words.push(t.w); continue; }
      const op = t.op;
      if (op === '|') { endCmd(op); continue; }
      if (op === ';' || op === '&&' || op === '||' || op === '&') {
        endCmd(op); list.push({ op: nextOp, pipe, bg: op === '&' }); pipe = []; nextOp = op === '&' ? ';' : op; continue;
      }
      if (op === '>&') { cmd.redirs.push({ op, fd: t.fd, to: t.to }); continue; }
      const nx = toks[k + 1];
      if (!nx || !nx.w) throw new ShellSyntax("syntax error near unexpected token `newline'");
      cmd.redirs.push({ op, fd: t.fd, w: nx.w }); k++;
    }
    if (!empty()) endCmd('newline');
    else if (pipe.length) throw new ShellSyntax("syntax error near unexpected token `|'");
    if (pipe.length) list.push({ op: nextOp, pipe });
    return list;
  }

  class Shell {
    constructor(fs, st) {
      st = st || {};
      this.fs = fs;
      K.resetAccounts(st.accounts);
      this.accounts = st.accounts || null;               // comptes créés par useradd (null = comptes par défaut)
      this.services = st.services || { ssh: true, nginx: true, cron: true, cups: true };
      this.sys = st.sys || {};                            // disques, réseau, pare-feu, tâches at (disk.js, config.js)
      this.umask = st.umask === undefined ? 0o022 : st.umask;
      fs.umask = this.umask;
      this.jobs = []; this.procs = null; this.pidSeq = 1400; // tâches de fond et processus : durée de la session seulement
      this.user = st.user || 'etidyan';
      this.userStack = st.userStack || [];
      this.cwd = st.cwd || '/home/etidyan';
      this.oldpwd = st.oldpwd || this.cwd;
      this.env = Object.assign({
        HOME: '/home/etidyan', USER: 'etidyan', LOGNAME: 'etidyan', SHELL: '/bin/bash',
        PATH: '/usr/local/bin:/usr/bin:/bin', LANG: 'ht_HT.UTF-8', TERM: 'xterm-256color', HOSTNAME: 'tishell', EDITOR: 'nano',
      }, st.env || {});
      this.vars = st.vars || {};
      this.history = st.history || [];
      this.aliases = st.aliases || { ll: 'ls -la', la: 'ls -A', l: 'ls -CF' };
      this.pkgs = st.pkgs || [];
      this.last = 0; this.lastLine = ''; this.lastOut = ''; this.depth = 0;
      this.term = []; this.actions = [];
      this.funcs = {}; this.inbuf = []; this.pos = ['bash']; this.budget = 20000;   // scripts : fonctions, entrée de `read`, $1 $2…
      this.fnDepth = 0; this.scriptDepth = 0; this.pending = null;
      if (K.sysInit) K.sysInit(this);                 // fichiers d'administration manquants (anciennes sauvegardes)
    }
    serialize() {
      return { user: this.user, userStack: this.userStack, cwd: this.cwd, oldpwd: this.oldpwd, env: this.env, vars: this.vars,
        history: this.history.slice(-300), aliases: this.aliases, pkgs: this.pkgs,
        accounts: this.accounts, services: this.services, umask: this.umask, sys: this.sys };
    }
    abs(p) { return this.fs.norm(p, this.cwd, this.env.HOME); }
    prettyCwd() {
      const h = K.USERS[this.user].home;
      if (this.cwd === h) return '~';
      if (this.cwd.startsWith(h + '/')) return '~' + this.cwd.slice(h.length);
      return this.cwd;
    }
    prompt() { return { user: this.user, host: this.host || 'tishell', path: this.prettyCwd(), sym: this.user === 'root' ? '#' : '$', cont: this.pending !== null }; }
    emit(s, err) { if (!s) return; this.term.push({ s, err: !!err }); if (!err) this.lastOut += s; }

    run(line, opts) {
      opts = opts || {};
      this.term = []; this.actions = []; this.lastOut = '';
      if (!opts.noHistory && /^!(!|\d+)/.test(line.trim())) {
        const m = line.trim().match(/^!(!|\d+)(.*)$/);
        const h = m[1] === '!' ? this.history[this.history.length - 1] : this.history[+m[1] - 1];
        if (!h) { this.emit(`bash: !${m[1]}: event not found\n`, true); this.last = 1; return this.result(); }
        line = h + m[2];
        this.emit(line + '\n');
        this.lastOut = '';
      }
      if (line.trim() && !opts.noHistory) {
        this.history.push(line);
        if (this.history.length > 500) this.history.shift();
      }
      // Bloc pas encore fermé (if, for, while…) : on attend la suite, comme l'invite `>` de bash
      if (this.pending !== null) { line = this.pending + '\n' + line; this.pending = null; }
      if (opts.multiline !== false && K.flow && K.flow.incomplete(line)) { this.pending = line; return this.result(); }
      this.lastLine = line;
      this.budget = 20000; this.inbuf = [];
      if (K.tick) K.tick(this);                        // tâches `at` arrivées à échéance
      try { this.exec(line); } catch (e) { if (!e || !e.flowSig) throw e; if (typeof e.code === 'number') this.last = e.code; }
      return this.result();
    }
    result() { return { chunks: this.term, actions: this.actions, code: this.last }; }

    exec(line) {
      if (!K.flow || !K.flow.needs(line)) return this.execOne(line);
      try { K.flow.run(this, line); } catch (e) { this.fail(e); }
    }
    /** Une liste simple : `a | b && c ; d &` (les blocs if/for/while sont gérés par flow.js) */
    execOne(line) {
      try {
        const list = parse(tokenize(line));
        for (const item of list) {
          if (item.op === '&&' && this.last !== 0) continue;
          if (item.op === '||' && this.last === 0) continue;
          if (item.bg && K.jobs) { this.last = K.jobs.start(this, item); continue; }
          this.last = this.runPipe(item.pipe);
        }
      } catch (e) { this.fail(e); }
    }
    fail(e) {
      if (e && e.flowSig) throw e;                     // break, continue, return, exit : remontent jusqu'au bloc concerné
      if (e instanceof ShellSyntax) { this.emit('bash: ' + e.message + '\n', true); this.last = 2; }
      else { this.emit('tishell: erè entèn: ' + e.message + '\n', true); if (G.console) console.error(e); this.last = 1; }
    }

    expandVars(t) {
      return t.replace(/\$(\?|\$|[0-9]|#|@|\*|[A-Za-z_][A-Za-z0-9_]*|\{[A-Za-z_][A-Za-z0-9_]*\})/g, (m, n) => {
        if (n === '?') return String(this.last);
        if (n === '$') return '1337';
        if (n[0] === '{') n = n.slice(1, -1);
        if (n === 'RANDOM') return String(Math.floor(Math.random() * 32768));
        if (n === 'PWD') return this.cwd;
        if (n === 'OLDPWD') return this.oldpwd;
        if (n === 'UID') return String(K.USERS[this.user].uid);
        if (this.env[n] !== undefined) return this.env[n];
        return this.vars[n] !== undefined ? this.vars[n] : '';
      });
    }

    /** Exécute une ligne et renvoie sa sortie standard (sans les retours à la ligne finaux). */
    capture(line) {
      if (this.depth > 8) return '';
      const saveTerm = this.term, saveOut = this.lastOut, saveCap = this.capturing;
      this.term = []; this.capturing = true; this.depth++;
      try { this.exec(line); } finally { this.depth--; this.capturing = saveCap; }
      const produced = this.term;
      this.term = saveTerm; this.lastOut = saveOut;
      produced.filter((c) => c.err).forEach((c) => this.term.push(c)); // les erreurs restent visibles
      return produced.filter((c) => !c.err).map((c) => c.s).join('').replace(/\n+$/, '');
    }
    /** $(cmd) → sortie de cmd ; $((1+2)) → 3 */
    sub(inner) {
      const t = inner.trim();
      if (t[0] === '(' && t[t.length - 1] === ')' && matchParen(t, 0) === t.length - 1) return this.arith(t.slice(1, -1));
      return this.capture(inner);
    }
    arith(e) { return arith(this.expandVars(e).replace(/[A-Za-z_]\w*/g, (v) => this.env[v] || this.vars[v] || '0')); }
    /** Contenu de "…" : variables, $(cmd) et `cmd` */
    expandDq(t) {
      let out = '', i = 0, lit = '';
      const flush = () => { out += this.expandVars(lit); lit = ''; };
      while (i < t.length) {
        if (t[i] === '$' && t[i + 1] === '(') {
          const j = matchParen(t, i + 1);
          if (j > 0) { flush(); out += this.sub(t.slice(i + 2, j)); i = j + 1; continue; }
        }
        if (t[i] === '`') {
          const j = t.indexOf('`', i + 1);
          if (j > 0) { flush(); out += this.capture(t.slice(i + 1, j)); i = j + 1; continue; }
        }
        lit += t[i++];
      }
      flush();
      return out;
    }

    expandWord(w) {
      if (w.parts.length === 1 && w.parts[0].q === 'd' && w.parts[0].s === '$@') return this.pos.slice(1);   // "$@" : un mot par argument
      // Accolades : {1..5}, {a,b,c}
      if (w.parts.length === 1 && w.parts[0].q === 'n' && w.parts[0].s.includes('{')) {
        const t = w.parts[0].s;
        let m = t.match(/^(.*?)\{(-?\d+)\.\.(-?\d+)\}(.*)$/), alts = null;
        if (m) { alts = []; const a = +m[2], b = +m[3], d = a <= b ? 1 : -1; for (let v = a; d > 0 ? v <= b : v >= b; v += d) { alts.push(String(v)); if (alts.length > 1000) break; } }
        else { m = t.match(/^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/); if (m) { alts = m[2].split(','); m = [m[0], m[1], null, null, m[3]]; } }
        if (alts) return [].concat(...alts.map((x) => this.expandWord({ parts: [{ s: m[1] + x + m[4], q: 'n' }] })));
      }
      const words = [];
      let s = '', glob = false, quoted = false;
      w.parts.forEach((p, idx) => {
        if (p.q === 'c') {
          // Non protégée, la sortie d'une commande est découpée en mots
          const f = this.sub(p.s).split(/\s+/).filter(Boolean);
          if (!f.length) return;
          s += f[0];
          for (let k = 1; k < f.length; k++) { words.push(s); s = f[k]; }
          return;
        }
        let t = p.s;
        if (p.q === 'n') {
          if (idx === 0 && t[0] === '~' && (t.length === 1 || t[1] === '/')) t = this.env.HOME + t.slice(1);
          t = this.expandVars(t);
          if (U.hasGlob(p.s)) glob = true;
        } else {
          quoted = true;
          if (p.q === 'd') t = this.expandDq(t);
        }
        s += t;
      });
      s = s.split(LIT_DOLLAR).join('$');
      if (glob && !words.length) { const m = this.glob(s); if (m.length) return m; }
      // Yon varyab vid san gimè disparèt (tankou bash)
      if (s === '' && !quoted && !words.length) return [];
      words.push(s);
      return words;
    }

    glob(pat) {
      const isAbs = pat.startsWith('/');
      const segs = pat.split('/');
      if (isAbs) segs.shift();
      let res = [{ d: isAbs ? '/' : '', p: isAbs ? '/' : this.cwd }];
      const jd = (d, n) => (d === '' ? n : d.endsWith('/') ? d + n : d + '/' + n);
      for (let si = 0; si < segs.length; si++) {
        const seg = segs[si];
        const next = [];
        if (seg === '') { res.forEach((r) => next.push({ d: r.d.endsWith('/') ? r.d : r.d + '/', p: r.p })); res = next; continue; }
        for (const r of res) {
          if (U.hasGlob(seg)) {
            const lk = this.fs.lookup(r.p, this.user);
            if (lk.e || lk.n.t !== 'd' || !this.fs.can(lk.n, this.user, 'r')) continue;
            const re = U.globToRe(seg);
            for (const nm of Object.keys(lk.n.c).sort()) {
              if (nm[0] === '.' && seg[0] !== '.') continue;
              if (re.test(nm)) next.push({ d: jd(r.d, nm), p: U.join(r.p, nm) });
            }
          } else next.push({ d: jd(r.d, seg), p: this.fs.norm(seg, r.p, '/') });
        }
        res = next;
      }
      return res.filter((r) => !this.fs.lookup(r.p, 'root').e).map((r) => r.d);
    }

    runPipe(pipe) {
      let input = null, code = 0;
      for (let i = 0; i < pipe.length; i++) {
        const r = this.runCmd(pipe[i], input, i === pipe.length - 1);
        input = r.out; code = r.code;
      }
      return code;
    }

    runCmd(cmd, stdin, isLast) {
      let argv = [];
      for (const w of cmd.words) argv.push(...this.expandWord(w));

      // Asiyasyon varyab: X=1
      const kv = [];
      while (argv.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(argv[0])) {
        const a = argv.shift(); const i = a.indexOf('=');
        kv.push([a.slice(0, i), a.slice(i + 1)]);
      }
      if (!argv.length) {
        // Pa gen kòmand: asiyasyon an rete nan shell la
        kv.forEach(([k, v]) => { if (this.env[k] !== undefined) this.env[k] = v; else this.vars[k] = v; });
        return this.runSimple(cmd, argv, stdin, isLast);
      }
      if (!kv.length) return this.runSimple(cmd, argv, stdin, isLast);
      // `X=1 kòmand`: varyab la egziste sèlman pou kòmand sa a
      const saved = kv.map(([k]) => [k, this.env[k]]);
      kv.forEach(([k, v]) => { this.env[k] = v; });
      try { return this.runSimple(cmd, argv, stdin, isLast); }
      finally { saved.forEach(([k, v]) => { if (v === undefined) delete this.env[k]; else this.env[k] = v; }); }
    }

    runSimple(cmd, argv, stdin, isLast) {
      if (!argv.length && !cmd.redirs.length) return { out: isLast ? null : '', code: 0 };

      // Alias
      if (argv.length && this.aliases[argv[0]] && this.depth < 5) {
        const exp = this.aliases[argv[0]].split(/\s+/).filter(Boolean);
        argv = exp.concat(argv.slice(1));
      }

      // Redireksyon
      let outTo = null, errTo = null, err2out = false, out2err = false;
      for (const r of cmd.redirs) {
        if (r.op === '<') {
          const p = this.expandWord(r.w)[0] || '';
          const lk = this.fs.lookup(this.abs(p), this.user);
          if (lk.e) { this.emit(`bash: ${p}: ${K.ERR[lk.e]}\n`, true); return { out: '', code: 1 }; }
          if (lk.n.t === 'd') { this.emit(`bash: ${p}: Is a directory\n`, true); return { out: '', code: 1 }; }
          if (!this.fs.can(lk.n, this.user, 'r')) { this.emit(`bash: ${p}: Permission denied\n`, true); return { out: '', code: 1 }; }
          stdin = lk.n.s;
        } else if (r.op === '>&') {
          if (r.fd === '2' && r.to === '1') err2out = true;
          if (r.fd === '1' && r.to === '2') out2err = true;
        } else {
          const p = this.expandWord(r.w)[0] || '';
          const spec = { path: p, append: r.op === '>>' };
          if (r.op === '&>') { outTo = spec; errTo = spec; }
          else if (r.fd === '2') errTo = spec; else outTo = spec;
        }
      }
      // Kreye fichye redireksyon yo davans (tankou bash)
      for (const sp of [outTo, errTo]) {
        if (!sp || sp.done) continue;
        const e = this.fs.writeFile(this.abs(sp.path), '', this.user, true);
        if (e) { this.emit(`bash: ${sp.path}: ${K.ERR[e] || e}\n`, true); return { out: '', code: 1 }; }
        if (!sp.append) this.fs.writeFile(this.abs(sp.path), '', this.user, false);
        sp.done = true; sp.append = true;
      }

      const tty = isLast && !outTo && !out2err && !this.capturing;
      const o = [];
      let code = 0;
      if (argv.length) code = this.invoke(argv, stdin, tty, o);

      let pipeOut = '';
      const toTerm = [];
      for (const [fd0, s] of o) {
        let fd = fd0;
        if (fd === 2 && err2out) fd = 1; else if (fd === 1 && out2err) fd = 2;
        const target = fd === 1 ? outTo : errTo;
        if (target) { const e = this.fs.writeFile(this.abs(target.path), s, this.user, true); if (e && !target.failed) { target.failed = true; this.emit(`bash: ${target.path}: ${(K.ERR && K.ERR[e]) || e}\n`, true); } }
        else if (fd === 1 && !isLast) pipeOut += s;
        else toTerm.push([fd, s]);
      }
      toTerm.forEach(([fd, s]) => this.emit(s, fd === 2));
      return { out: isLast ? null : pipeOut, code };
    }

    invoke(argv, stdin, tty, o) {
      const name = argv[0];
      if (name === 'sudo') {
        const rest = argv.slice(1);
        if (!rest.length) { o.push([2, 'usage: sudo command\n']); return 1; }
        if (rest[0] === '-l' && K.sudoList) return K.sudoList(this, o);
        if (rest[0] === '-k' || rest[0] === '-v') return 0;
        // Qui a le droit : /etc/sudoers (secu.js), sinon le groupe sudo
        const deny = this.user === 'root' ? null : K.sudoCheck ? K.sudoCheck(this, rest)
          : K.USERS[this.user].groups.includes('sudo') ? null : `${this.user} is not in the sudoers file.  This incident will be reported.`;
        if (deny) { o.push([2, deny + '\n']); return 1; }
        // `sudo -i`, `sudo -s`, `sudo su`, `sudo su -` : shell root. (`sudo su - ana` passe par la commande su.)
        if (rest[0] === '-i' || rest[0] === '-s' || (rest[0] === 'su' && rest.slice(1).every((x) => x[0] === '-'))) {
          this.userStack.push({ user: this.user, cwd: this.cwd, home: this.env.HOME });
          this.user = 'root'; this.env.USER = 'root'; this.env.HOME = '/root'; this.cwd = '/root';
          return 0;
        }
        const prev = this.user, depth = this.userStack.length, from = this.sudoFrom;
        this.user = 'root'; this.sudoFrom = from || prev;
        // Si la commande a ouvert une session (su), on y reste ; sinon on redevient l'utilisateur d'avant
        try { return this.invoke(rest, stdin, tty, o); } finally { this.sudoFrom = from; if (this.userStack.length === depth) this.user = prev; }
      }
      if (this.funcs[name]) return this.callFn(name, argv, o);
      let cmd = K.commands[name];
      let script = null;
      if (name.includes('/')) {
        const abs = this.abs(name);
        const lk = this.fs.lookup(abs, this.user);
        if (lk.e) { o.push([2, `bash: ${name}: ${K.ERR[lk.e]}\n`]); return 127; }
        if (lk.n.t === 'd') { o.push([2, `bash: ${name}: Is a directory\n`]); return 126; }
        if (!this.fs.can(lk.n, this.user, 'x')) { o.push([2, `bash: ${name}: Permission denied\n`]); return 126; }
        if (/^\/(usr\/)?bin\//.test(abs) && K.commands[U.basename(abs)]) cmd = K.commands[U.basename(abs)];
        else { cmd = null; script = lk.n.s; }
      }
      if (script !== null) return this.runScript(script, argv, stdin, o);
      if (!cmd || (cmd.pkg && !this.pkgs.includes(cmd.pkg))) {
        if (cmd && cmd.pkg) {
          o.push([2, `Command '${name}' not found, but can be installed with:\n\nsudo apt install ${cmd.pkg}\n`]);
          return 127;
        }
        o.push([2, `bash: ${name}: command not found\n`]);
        const sug = this.suggest(name);
        if (sug) o.push([2, K.U_DIM + K.i18n.t('did_you_mean', { s: sug }) + K.U_R + '\n']);
        return 127;
      }
      const sh = this;
      const ctx = {
        sh, fs: this.fs, user: this.user, name, args: argv.slice(1), stdin, tty, o,
        out(s) { if (s) o.push([1, s]); },
        err(s) { o.push([2, s.endsWith('\n') ? s : s + '\n']); },
        abs: (p) => this.abs(p),
        action: (a) => this.actions.push(a),
      };
      const r = cmd(ctx);
      return typeof r === 'number' ? r : 0;
    }

    /** Exécute un script. `sourced` : dans le shell courant (source), les variables restent. */
    runScript(text, argv, stdin, o, sourced) {
      if (this.depth > 8) { o.push([2, 'bash: maximum recursion depth exceeded\n']); return 1; }
      const saveTerm = this.term, saveVars = Object.assign({}, this.vars), saveOut = this.lastOut, savePos = this.pos;
      this.term = [];
      this.depth++; this.scriptDepth++;
      this.setPos(argv);
      const piped = stdin !== null && stdin !== undefined;
      if (piped) { const a = String(stdin).split('\n'); if (a[a.length - 1] === '') a.pop(); this.inbuf.push(a); }
      try { this.exec(text.replace(/^#!.*(\n|$)/, '')); }
      catch (e) { if (!e || (e.flowSig !== 'exit' && e.flowSig !== 'return')) throw e; if (typeof e.code === 'number') this.last = e.code; }
      finally {
        this.depth--; this.scriptDepth--;
        if (piped) this.inbuf.pop();
        const produced = this.term;
        this.term = saveTerm; this.lastOut = saveOut;
        if (!sourced) { Object.keys(this.vars).forEach((k) => { if (!(k in saveVars)) delete this.vars[k]; }); Object.assign(this.vars, saveVars); }
        this.setPos(savePos);
        produced.forEach((c) => o.push([c.err ? 2 : 1, c.s]));
      }
      return this.last;
    }

    suggest(name) {
      let best = null, bd = 3;
      for (const c of Object.keys(K.commands)) {
        const d = U.lev(name, c);
        if (d < bd) { bd = d; best = c; }
      }
      return best && bd <= (name.length > 3 ? 2 : 1) ? best : null;
    }

    complete(before) {
      const m = before.match(/(?:^|[\s|;&<>])((?:\\ |[^\s|;&<>])*)$/);
      const word = m ? m[1] : '';
      const pre = before.slice(0, before.length - word.length);
      const isCmd = /^\s*(sudo\s+)?$/.test(pre) || /[|;&]\s*$/.test(pre);
      let cands = [];
      if (isCmd && !word.includes('/')) {
        const names = Object.keys(K.commands).filter((c) => !K.commands[c].pkg || this.pkgs.includes(K.commands[c].pkg))
          .concat(Object.keys(this.aliases));
        cands = [...new Set(names)].filter((c) => c.startsWith(word)).sort().map((c) => ({ full: c + ' ', show: c }));
      } else {
        const unq = word.replace(/\\(.)/g, '$1');
        const slash = unq.lastIndexOf('/');
        const dirPart = slash >= 0 ? unq.slice(0, slash + 1) : '';
        const base = unq.slice(slash + 1);
        const lk = this.fs.lookup(this.abs(dirPart || '.'), this.user);
        if (!lk.e && lk.n.t === 'd' && this.fs.can(lk.n, this.user, 'r')) {
          for (const nm of Object.keys(lk.n.c).sort()) {
            if (!nm.startsWith(base) || (nm[0] === '.' && base[0] !== '.')) continue;
            const isDir = lk.n.c[nm].t === 'd';
            const esc = (dirPart + nm).replace(/([ '"\\|&;<>()$`!*?])/g, '\\$1');
            cands.push({ full: esc + (isDir ? '/' : ' '), show: nm + (isDir ? '/' : '') });
          }
        }
      }
      if (!cands.length) return { line: before };
      if (cands.length === 1) return { line: pre + cands[0].full };
      let cp = cands[0].full;
      for (const c of cands) while (!c.full.startsWith(cp)) cp = cp.slice(0, -1);
      if (cp.endsWith(' ') && cands.some((c) => c.full !== cp)) cp = cp.trimEnd();
      return { line: pre + cp, options: cands.map((c) => c.show) };
    }
  }

  K.U_DIM = '\x1b[2m'; K.U_R = '\x1b[0m';
  K.Shell = Shell;
  K.tokenize = tokenize; K.parse = parse; K.matchParen = matchParen; K.ShellSyntax = ShellSyntax;
})(globalThis);
