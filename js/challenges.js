/* TiShell — motè defi deklaratif + kòmand jwèt yo */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;
  const C = K.commands;
  const M = K.man;
  const t = (k, v) => K.i18n.t(k, v);
  const L = (o) => K.i18n.L(o);

  K.VERSION = '0.1.0';
  K.packs = K.packs || []; // pak entegre yo (challenges/*.js) anrejistre tèt yo isit la
  K.CHECK_TYPES = ['flag', 'cmd', 'output', 'cwd', 'exists', 'missing', 'contains', 'lacks', 'mode', 'owner', 'user', 'group', 'service', 'link', 'acl', 'sudo', 'all'];

  // Icônes de mission : tracés SVG (viewBox 24, trait seul). Un paquet choisit par nom : `"icon": "search"`.
  K.MISSION_ICONS = {
    compass: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M15.5 8.5l-2 5-5 2 2-5z'],
    flag: ['M6 21V4', 'M6 5h11l-2.5 3.5L17 12H6'],
    ghost: ['M5 20v-9a7 7 0 0 1 14 0v9l-2.3-2-2.3 2-2.4-2-2.3 2-2.4-2z', 'M9.5 11h.01', 'M14.5 11h.01'],
    space: ['M4 11v5h16v-5', 'M9 5v3', 'M15 5v3'],
    dash: ['M7 3h7l4 4v14H7z', 'M14 3v4h4', 'M10 14h5'],
    search: ['M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13z', 'M15.5 15.5L20 20'],
    folder: ['M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M12 11v5', 'M9.5 13.5h5'],
    copy: ['M9 9h10v11H9z', 'M5 15V4h10'],
    trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
    lines: ['M4 6h16', 'M4 10h16', 'M4 14h7', 'M4 18h5', 'M17 13.5a3 3 0 1 0 0 6a3 3 0 0 0 0-6z', 'M19.2 18.7l2.3 2.3'],
    basket: ['M4 10h16l-1.5 9h-13z', 'M8 10l3-6', 'M16 10l-3-6', 'M9 13.5V16', 'M12 13.5V16', 'M15 13.5V16'],
    hash: ['M9 4L7 20', 'M17 4l-2 16', 'M4 9h16', 'M3.5 15h16'],
    code: ['M8 4H5v16h3', 'M16 4h3v16h-3', 'M9.5 15l2.5-6 2.5 6', 'M10.3 13h3.4'],
    list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M3 10l3 2-3 2z'],
    dollar: ['M12 3v18', 'M16.5 7.5c-.8-1.5-2.3-2.3-4.5-2.3-2.500 0-4.200 1.200-4.200 3.200 0 4.700 9 2.200 9 7 0 2.100-1.900 3.400-4.800 3.400-2.400 0-4.200-.9-5-2.700'],
    lock: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3', 'M12 14.5V17'],
    play: ['M4 5h16v14H4z', 'M10 9l5 3-5 3z'],
    crown: ['M4 18h16', 'M4 18L3 8l5 4 4-7 4 7 5-4-1 10'],
    redirect: ['M4 8l5 4-5 4', 'M12 5h8v14h-8', 'M15 10h2', 'M15 14h2'],
    pin: ['M12 21s-6-5.5-6-10.5a6 6 0 0 1 12 0c0 5-6 10.5-6 10.5z', 'M12 8.5a2 2 0 1 0 0 4a2 2 0 0 0 0-4z'],
    gateway: ['M6 21V4h12v17', 'M4 21h16', 'M14.5 12.5h.01'],
    signal: ['M12 18.5h.01', 'M8.5 15a5 5 0 0 1 7 0', 'M5.5 12a9 9 0 0 1 13 0', 'M2.5 9a13 13 0 0 1 19 0'],
    book: ['M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z', 'M5 17a3 3 0 0 1 3-3h11', 'M9 8h6'],
    users: ['M9 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6z', 'M3 20a6 6 0 0 1 12 0', 'M16 5.2a3 3 0 0 1 0 5.6', 'M17.5 14.3A6 6 0 0 1 21 20'],
    plug: ['M9 3v5', 'M15 3v5', 'M6 8h12v3a6 6 0 0 1-12 0z', 'M12 17v4'],
    route: ['M6 19a2 2 0 1 0 0-4a2 2 0 0 0 0 4z', 'M18 9a2 2 0 1 0 0-4a2 2 0 0 0 0 4z', 'M8 17h6.5a3 3 0 0 0 0-6h-5a3 3 0 0 1 0-4H16'],
    globe: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c3 3.5 3 14.5 0 18', 'M12 3c-3 3.5-3 14.5 0 18'],
    download: ['M12 4v11', 'M7.5 11l4.5 4.5 4.5-4.5', 'M5 20h14'],
    tag: ['M4 4h8l8 8-8 8-8-8z', 'M8.5 8.5h.01'],
    radar: ['M12 3a9 9 0 1 0 9 9', 'M12 7.5a4.5 4.5 0 1 0 4.5 4.5', 'M12 12l7-7', 'M12 12h.01'],
    key: ['M15.5 8a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7z', 'M12 11.5H3', 'M5 11.5V14', 'M8 11.5v2'],
    shield: ['M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z', 'M9 12l2 2 4-4'],
    mask: ['M4 6h16v6a8 8 0 0 1-16 0z', 'M8 10.5h2.5', 'M13.5 10.5H16'],
    tack: ['M9 3h6l-1 6 3 3H7l3-3z', 'M12 12v9'],
    userplus: ['M9 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6z', 'M3 20a6 6 0 0 1 12 0', 'M18 8v6', 'M15 11h6'],
    userminus: ['M9 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6z', 'M3 20a6 6 0 0 1 12 0', 'M15 11h6'],
    idcard: ['M3 6h18v12H3z', 'M8 11a1.5 1.5 0 1 0 0-3a1.5 1.5 0 0 0 0 3z', 'M5.5 15a2.5 2.5 0 0 1 5 0', 'M14 10h4', 'M14 14h4'],
    eye: ['M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z', 'M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z'],
    moon: ['M20 14.5A8 8 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z'],
    power: ['M12 3v9', 'M6.5 6.5a8 8 0 1 0 11 0'],
    clock: ['M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z', 'M12 8v4.5l3 2'],
    link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
    swap: ['M4 8h13', 'M14 5l3 3-3 3', 'M20 16H7', 'M10 13l-3 3 3 3'],
    columns: ['M4 5h16v14H4z', 'M9.5 5v14', 'M14.5 5v14'],
    box: ['M4 8l8-4 8 4v8l-8 4-8-4z', 'M4 8l8 4 8-4', 'M12 12v8'],
    prompt: ['M5 5h14v14H5z', 'M9 9.5l2.5 2.5L9 14.5', 'M13 15h3'],
    target: ['M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z', 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z', 'M12 2v4', 'M12 18v4', 'M2 12h4', 'M18 12h4'],
  };

  const HOME = '/home/etidyan';
  const REV = 2; // version des fichiers de mission installés
  const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
  const rx = (c) => { try { return new RegExp(c.re, c.flags || ''); } catch (e) { return /$^/; } };
  const octal = (m, dflt) => (/^[0-7]{1,4}$/.test(String(m)) ? parseInt(m, 8) : dflt);
  const flagOf = (c) => (!c ? null : c.type === 'flag' ? c.value : c.type === 'all' && Array.isArray(c.of) ? c.of.map(flagOf).find(Boolean) || null : null);

  class Game {
    /** @param sh K.Shell  @param saved état renvoyé par serialize() */
    constructor(sh, saved) {
      const s = saved || {};
      this.sh = sh;
      sh.game = this;
      this.packs = [];
      this.list = []; // [{key, n, pack, m, builtin}]
      this.state = {
        cur: s.cur || null, solved: s.solved || {}, hints: s.hints || {}, installed: s.installed || {},
        name: s.name || '', server: s.server || '',
        rev: REV,
        active: !!s.active, // les missions sont une fonctionnalité à part : rien n'est installé avant start()
      };
      if (saved && (s.rev || 1) < REV) {
        // Les fichiers des missions ont changé de nom (rev 2 : noms français) : on retire les anciens et on réinstalle
        this.state.installed = {};
        delete sh.env.SEKRE;
        ['/home/etidyan/misyon', '/var/kach', '/root/drapo.txt'].forEach((p) => sh.fs.forceDel(p));
      }
      K.packs.forEach((p) => this.addPack(p, true));
    }

    serialize() { return this.state; }

    /** Ajoute (ou remplace) un paquet. `builtin` autorise `gen()` dans le setup. */
    addPack(pack, builtin) {
      this.packs = this.packs.filter((p) => p.pack.id !== pack.id).concat([{ pack, builtin: !!builtin }]);
      this.list = [];
      this.packs.forEach((p) => p.pack.missions.forEach((m) => {
        this.list.push({ key: p.pack.id + ':' + m.id, n: this.list.length + 1, pack: p.pack, m, builtin: p.builtin });
      }));
      if (!this.list.some((x) => x.key === this.state.cur)) {
        const first = this.list.find((x) => !this.state.solved[x.key]) || this.list[0];
        this.state.cur = first ? first.key : null;
      }
    }

    /** Démarre les missions (depuis l'application Missions ou la commande `mission`). */
    start() { this.state.active = true; this.installAll(); }
    get active() { return this.state.active; }

    /** Installe les fichiers de toutes les missions pas encore installées (seulement si les missions sont démarrées). */
    installAll() { if (!this.state.active) return; this.list.forEach((it) => { if (!this.state.installed[it.key]) this.install(it); }); }

    install(it, restart) {
      const sh = this.sh, fs = sh.fs;
      const P = (p) => fs.norm(String(p), '/', HOME);
      if (restart) (it.m.clean || []).forEach((p) => fs.forceDel(P(p)));
      for (const e of it.m.setup || []) {
        if (e.env) { Object.keys(e.env).forEach((k) => { sh.env[k] = String(e.env[k]); }); continue; }
        if (e.group) { // un groupe (et ses membres) dont la mission a besoin
          if (!(e.group in K.GIDS)) K.GIDS[e.group] = Math.max(1499, ...Object.values(K.GIDS).filter((v) => v < 60000)) + 1;
          (e.members || []).forEach((u) => { if (K.USERS[u] && !K.USERS[u].groups.includes(e.group)) K.USERS[u].groups.push(e.group); });
          if (K.sysutil) K.sysutil.syncAccounts(sh);
          continue;
        }
        if (!e.path) continue;
        const p = P(e.path);
        const owner = K.USERS[e.owner] ? e.owner : 'etidyan';
        const parentOwner = p.startsWith(HOME + '/') ? 'etidyan' : 'root';
        if (e.dir) {
          if (!fs.get(p)) fs.forcePut(p, K.D(owner, octal(e.mode, 0o755), {}), parentOwner);
          continue;
        }
        const text = typeof e.gen === 'function' && it.builtin ? e.gen() : L(e.content);
        const file = K.F(String(text), owner, octal(e.mode, 0o644));
        if (e.grp && e.grp in K.GIDS) file.g = e.grp;
        fs.forcePut(p, file, parentOwner);
      }
      this.state.installed[it.key] = true;
    }

    current() { return this.list.find((x) => x.key === this.state.cur) || null; }
    isSolved(it) { return !!this.state.solved[it.key]; }
    doneCount() { return this.list.filter((x) => this.isSolved(x)).length; }
    allDone() { return this.list.length > 0 && this.doneCount() === this.list.length; }

    test(c) {
      if (!c) return false;
      const sh = this.sh, fs = sh.fs;
      const node = () => fs.get(fs.norm(String(c.path || ''), '/', HOME));
      switch (c.type) {
        // On borne le texte soumis aux regex (celles d'un paquet en ligne ne sont pas de confiance)
        case 'cmd': return rx(c).test(sh.lastLine.trim().slice(0, 2000));
        case 'output': return rx(c).test(strip(sh.lastOut.slice(0, 16384)));
        case 'cwd': return sh.cwd === fs.norm(String(c.path || ''), '/', HOME);
        case 'exists': { const n = node(); return !!n && (!c.kind || n.t === (/^d/.test(c.kind) ? 'd' : 'f')); }
        case 'missing': return !node();
        case 'contains': { const n = node(); return !!n && n.t === 'f' && rx(c).test(n.s.slice(0, 65536)); }
        case 'lacks': { const n = node(); return !!n && n.t === 'f' && !rx(c).test(n.s.slice(0, 65536)); }
        case 'owner': { const n = node(); return !!n && (c.user === undefined || n.o === c.user) && (c.group === undefined || n.g === c.group); }
        case 'user': { const u = K.USERS[c.name]; return c.exists === false ? !u : !!u && (c.groups || []).every((g) => u.groups.includes(g)); }
        case 'group': return (c.name in K.GIDS) === (c.exists !== false);
        case 'service': return (sh.services[c.name] !== false) === (c.active !== false);
        case 'acl': { // droit accordé à un utilisateur ou à un groupe précis (setfacl)
          const n = node(), a = n && n.acl;
          if (!a) return false;
          const v = c.user !== undefined ? a.u[c.user] : a.g[c.group];
          const want = String(c.perm || '');
          return v !== undefined && (v & (a.m === undefined ? 7 : a.m)) === ((want.includes('r') ? 4 : 0) | (want.includes('w') ? 2 : 0) | (want.includes('x') ? 1 : 0));
        }
        case 'sudo': return !!K.sudoCan && K.sudoCan(sh, String(c.user), [String(c.cmd)]).allowed === (c.allowed !== false);
        case 'link': {
          const p = fs.norm(String(c.path || ''), '/', HOME), lk = fs.lookup(p, 'root', true), dest = fs.get(fs.norm(String(c.target || ''), '/', HOME));
          return !!lk.n && lk.n.t === 'l' && !!dest && fs.get(p) === dest;
        }
        case 'mode': {
          const n = node();
          if (!n) return false;
          if (c.mode !== undefined) return (n.m & 0o7777) === octal(c.mode, -1);
          const m = /^([ugoa]+)\+([rwx]+)$/.exec(c.has || '');
          if (!m) return false;
          const bits = (m[2].includes('r') ? 4 : 0) | (m[2].includes('w') ? 2 : 0) | (m[2].includes('x') ? 1 : 0);
          return [...(m[1].includes('a') ? 'ugo' : m[1])].every((w) => ((n.m >> { u: 6, g: 3, o: 0 }[w]) & bits) === bits);
        }
        case 'all': return Array.isArray(c.of) && c.of.length > 0 && c.of.every((x) => this.test(x));
        default: return false; // 'flag' : seulement via submit()
      }
    }

    nextUnsolved(it) {
      const i = this.list.indexOf(it), n = this.list.length;
      for (let k = 1; k < n; k++) { const x = this.list[(i + k) % n]; if (!this.isSolved(x)) return x; }
      return null;
    }

    solve(it) {
      this.state.solved[it.key] = Date.now();
      const next = this.nextUnsolved(it);
      const wasCurrent = this.state.cur === it.key;
      if (wasCurrent && next) this.state.cur = next.key;
      const B = U.C.bold, R = U.C.r;
      let text = `${U.C.grn}${B}${t('solved', { n: it.n, title: L(it.m.title) })}${R}\n`;
      if (!next) text += `${U.C.yel}${t('all_done')}${R}\n`;
      else if (wasCurrent) text += `\n${t('next')}\n${this.describe(next, true)}`;
      return { mission: it, next, done: !next, text };
    }

    /** À appeler après chaque commande : → null ou {mission, next, done, text}. */
    after() {
      const it = this.current();
      if (!this.state.active || !it || this.isSolved(it) || !this.test(it.m.check)) return null;
      return this.solve(it);
    }

    /** Accepte le drapeau de n'importe quelle mission. → {ok, already, mission, text} */
    submit(flag) {
      flag = String(flag || '').trim();
      const it = flag ? this.list.find((x) => flagOf(x.m.check) === flag) : null;
      if (!it) return { ok: false };
      if (this.isSolved(it)) return { ok: true, already: true, mission: it };
      return Object.assign({ ok: true }, this.solve(it));
    }

    hint() {
      const it = this.current();
      const hs = (it && it.m.hints) || [];
      if (!hs.length) return { hints: [], total: 0, more: false };
      const before = this.state.hints[it.key] || 0;
      const k = Math.min(hs.length, before + 1);
      this.state.hints[it.key] = k;
      return { hints: hs.slice(0, k).map(L), total: hs.length, exhausted: before >= hs.length };
    }

    levelName(it) {
      const lv = (it.pack.levels || [])[it.m.level - 1];
      return t('level') + ' ' + ((it.m.level || 1) + (it.pack.levelBase || 0)) + (lv ? ' · ' + L(lv) : '');
    }

    /** Largeur des cadres ASCII dans le terminal */
    frameWidth() { return Math.max(30, Math.min(64, (this.sh.cols || 80) - 1)); }

    describe(it, color) {
      if (!it) return '';
      const c = (code, s) => (color ? code + s + U.C.r : s);
      const w = this.frameWidth();
      const tag = `${t('mission').toUpperCase()} ${String(it.n).padStart(2, '0')}/${String(this.list.length).padStart(2, '0')}${it.m.code ? ' · ' + it.m.code : ''}`;
      let s = c(U.C.dim, '==[ ') + c(U.C.bold, tag) + c(U.C.dim, ' ]' + '='.repeat(Math.max(2, w - tag.length - 6))) + '\n';
      s += ' ' + c(U.C.bold, L(it.m.title)) + (this.isSolved(it) ? c(U.C.grn, ' ✔') : '') + '\n';
      s += ' ' + c(U.C.dim, this.levelName(it)) + '\n';
      s += c(U.C.dim, '-'.repeat(w)) + '\n';
      s += ' ' + L(it.m.goal) + '\n';
      const tips = [];
      if (flagOf(it.m.check)) tips.push(t('flag_tip'));
      if ((it.m.hints || []).length) tips.push(t('hint_tip'));
      if (tips.length && !this.isSolved(it)) s += c(U.C.dim, '-'.repeat(w)) + '\n' + tips.map((x) => ' ' + c(U.C.dim, x) + '\n').join('');
      return s + c(U.C.dim, '='.repeat(w)) + '\n';
    }

    /**
     * Présentation complète d'une mission, avec un grand titre en art ASCII.
     * Le titre s'adapte à la largeur : « MISSION 03 », puis « MISSION », puis du texte espacé sur petit écran.
     */
    briefing(it, color) {
      if (!it) return '';
      const c = (code, s) => (color ? code + s + U.C.r : s);
      const cols = (this.sh.cols || 80) - 1;
      const num = String(it.n).padStart(2, '0');
      const fits = (rows) => rows.reduce((m, l) => Math.max(m, l.length), 0) + 1 <= cols;
      const full = K.ascii('MISSION ' + num), word = K.ascii('MISSION');
      const art = fits(full) ? full : fits(word) ? word : null;
      const w = Math.max(this.frameWidth(), art ? Math.min(cols, art.reduce((m, l) => Math.max(m, l.length), 0) + 1) : 0);
      const eq = c(U.C.dim, '='.repeat(w)) + '\n', dash = c(U.C.dim, '-'.repeat(w)) + '\n';
      let s = eq;
      if (art) s += art.map((l) => c(U.C.dir, l) + '\n').join('');
      else s += ' ' + c(U.C.dir, [...(t('mission').toUpperCase() + '  ' + num)].join(' ')) + '\n';
      s += dash;
      if (it.m.code) s += c(U.C.dim, ` ${t('m_codename')} : `) + c(U.C.bold, it.m.code) + '\n';
      s += ' ' + c(U.C.bold, L(it.m.title)) + (this.isSolved(it) ? c(U.C.grn, ' ✔') : '') + '\n';
      s += c(U.C.dim, ` ${t('mission')} ${num}/${String(this.list.length).padStart(2, '0')} · ${this.levelName(it)}`) + '\n';
      s += dash;
      s += ' ' + c(U.C.yel, '> ' + t('goal').toUpperCase()) + '\n ' + L(it.m.goal) + '\n';
      const tips = [];
      if (flagOf(it.m.check)) tips.push(t('flag_tip'));
      if ((it.m.hints || []).length) tips.push(t('hint_tip'));
      if (tips.length && !this.isSolved(it)) s += dash + tips.map((x) => ' ' + c(U.C.dim, x) + '\n').join('');
      return s + eq;
    }

    listText(color) {
      const c = (code, s) => (color ? code + s + U.C.r : s);
      const w = this.frameWidth();
      let s = c(U.C.bold, t('list_title').toUpperCase()) + '\n', last = null;
      this.list.forEach((it) => {
        const lv = it.pack.id + ':' + it.m.level;
        if (lv !== last) {
          const group = this.list.filter((x) => x.pack.id + ':' + x.m.level === lv);
          const head = `--[ ${this.levelName(it)} ]`, tail = ` ${group.filter((x) => this.isSolved(x)).length}/${group.length}`;
          s += c(U.C.dim, head + '-'.repeat(Math.max(2, w - head.length - tail.length)) + tail) + '\n';
          last = lv;
        }
        const mark = this.isSolved(it) ? c(U.C.grn, '[x]') : it.key === this.state.cur ? c(U.C.cyan, '[>]') : c(U.C.dim, '[ ]');
        s += ` ${mark} ${String(it.n).padStart(2, '0')} ${c(U.C.bold, (it.m.code || '').padEnd(12))} ${L(it.m.title)}\n`;
      });
      return s;
    }

    progressText(color) {
      const c = (code, s) => (color ? code + s + U.C.r : s);
      const done = this.doneCount(), total = this.list.length;
      const w = 20, fill = total ? Math.round((done / total) * w) : 0;
      let s = `[${c(U.C.grn, '#'.repeat(fill))}${'-'.repeat(w - fill)}] ${t('progress_line', { done, total })}` +
        (total ? ` (${Math.round((done / total) * 100)} %)` : '') + '\n';
      const groups = [];
      this.list.forEach((it) => {
        const k = it.pack.id + ':' + it.m.level;
        let g = groups.find((x) => x.k === k);
        if (!g) groups.push((g = { k, name: this.levelName(it), d: 0, n: 0 }));
        g.n++; if (this.isSolved(it)) g.d++;
      });
      groups.forEach((g) => { s += `  ${g.d === g.n ? c(U.C.grn, '✔') : ' '} ${g.name} : ${g.d}/${g.n}\n`; });
      const used = Object.values(this.state.hints).reduce((a, b) => a + b, 0);
      if (used) s += t('hints_used', { n: used }) + '\n';
      if (this.allDone()) s += c(U.C.yel, t('all_done')) + '\n';
      return s;
    }
  }
  K.Game = Game;

  /* ------------------------------------------------------------------ */
  /* Kòmand jwèt yo (kr / fr / en)                                       */
  /* ------------------------------------------------------------------ */
  // Chaque nom reçoit sa propre fonction : `help` n'affiche que ceux de la langue courante.
  function game(names, fn, man, opts) {
    Object.keys(names).forEach((lang) => names[lang].split(' ').forEach((n) => {
      const w = function (ctx) {
        if (!ctx.sh.game) { ctx.err(t('no_game')); return 1; }
        if (opts && opts.needStart && !ctx.sh.game.active) { ctx.err(t('not_started')); return 1; }
        return fn(ctx, ctx.sh.game);
      };
      w.game = true; w.lang = lang;
      C[n] = w;
      if (man) M[n] = { syn: man.syn.split('%').join(n), fr: man.fr, kr: man.kr, ex: (man.ex || []).map((e) => e.split('%').join(n)) };
    }));
  }

  game({ kr: 'misyon', fr: 'mission' }, function (ctx, g) {
    g.start();
    const a = ctx.args[0], cur = g.current();
    // À l'écran, présenter une mission vide d'abord le terminal : il ne montre plus que cette mission
    const present = (it) => { if (ctx.tty) ctx.action({ type: 'clear' }); ctx.out(g.briefing(it, ctx.tty)); return 0; };
    if (a === undefined) return present(cur);
    if (/^(lis|liste|list|ls)$/.test(a)) { ctx.out(g.listText(ctx.tty)); return 0; }
    if (/^(rekòmanse|rekomanse|recommencer|restart)$/.test(a)) {
      if (!cur) return 1;
      g.install(cur, true);
      ctx.out(t('restarted', { n: cur.n }) + '\n');
      return 0;
    }
    if (/^\d+$/.test(a)) {
      const it = g.list[+a - 1];
      if (!it) { ctx.err(t('no_mission', { n: a, max: g.list.length })); return 1; }
      g.state.cur = it.key;
      return present(it);
    }
    ctx.err(t('mission_usage'));
    return 1;
  }, {
    syn: '% [liste | N | recommencer]',
    fr: "Affiche la mission en cours.\n% liste        toutes les missions (✔ réussie, ▶ en cours)\n% N            va à la mission numéro N\n% recommencer  remet les fichiers de la mission à zéro",
    kr: 'Montre misyon w ap fè a.\n% lis        tout misyon yo (✔ reyisi, ▶ sa w ap fè a)\n% N          ale nan misyon nimewo N\n% rekòmanse  remete fichye misyon an jan yo te ye',
    ex: ['%', '% 5'],
  });

  game({ kr: 'endis', fr: 'indice', en: 'hint' }, function (ctx, g) {
    const h = g.hint();
    if (!h.total) { ctx.out(t('no_hints') + '\n'); return 0; }
    h.hints.forEach((text, i) => ctx.out(K.cmdutil.paint(ctx, U.C.yel, t('hint', { i: i + 1, n: h.total, text })) + '\n'));
    if (h.exhausted) ctx.out(K.cmdutil.paint(ctx, U.C.dim, t('no_more_hints')) + '\n');
    return 0;
  }, {
    syn: '%',
    fr: 'Donne un indice pour la mission en cours. Chaque appel révèle un indice de plus.',
    kr: 'Bay yon endis pou misyon w ap fè a. Chak fwa ou rele l, li montre yon endis anplis.',
    ex: ['%'],
  }, { needStart: true });

  game({ kr: 'soumet', fr: 'soumettre', en: 'submit' }, function (ctx, g) {
    if (!ctx.args.length) { ctx.err(t('flag_usage')); return 1; }
    const r = g.submit(ctx.args.join(' '));
    if (!r.ok) { ctx.err(K.cmdutil.paint(ctx, U.C.red, t('flag_bad'))); return 1; }
    if (r.already) { ctx.out(t('flag_already', { n: r.mission.n }) + '\n'); return 0; }
    ctx.out(ctx.tty ? r.text : strip(r.text));
    return 0;
  }, {
    syn: '% TISHELL{...}',
    fr: "Valide un drapeau. Le drapeau de n'importe quelle mission est accepté.",
    kr: 'Valide yon drapo. Drapo nenpòt misyon ap pase.',
    ex: ['% TISHELL{0123abcd}'],
  }, { needStart: true });

  game({ kr: 'pwogre', fr: 'progres', en: 'progress' }, function (ctx, g) {
    ctx.out(g.progressText(ctx.tty));
    return 0;
  }, { syn: '%', fr: 'Affiche ta progression, niveau par niveau.', kr: 'Montre pwogrè w, nivo pa nivo.', ex: ['%'] }, { needStart: true });

  function online(ctx, fnName, args) {
    if (!K.online || typeof K.online[fnName] !== 'function') { ctx.err(t('online_missing')); return 1; }
    ctx.action({
      type: 'async',
      run: async (print) => {
        try { const msg = await K.online[fnName].apply(K.online, args); if (msg) print(String(msg)); }
        catch (e) { print('tishell: ' + ((e && e.message) || e), true); }
      },
    });
    return 0;
  }

  game({ '': 'tishell' }, function (ctx, g) {
    const sub = ctx.args[0], arg = ctx.args.slice(1);
    const is = (re) => re.test(sub || '');
    if (sub === undefined || is(/^(help|èd|ed|aide)$/)) { ctx.out(t('game_help') + '\n'); return 0; }
    if (is(/^(about|apwopo|apropos)$/)) { ctx.out(t('about', { v: K.VERSION }) + '\n'); return 0; }
    if (sub === 'reset') {
      if (!arg.some((a) => /^--(wi|oui|yes)$/.test(a))) { ctx.out(t('reset_confirm') + '\n'); return 0; }
      ctx.out(t('reset_done') + '\n');
      ctx.action({ type: 'reset' });
      return 0;
    }
    if (is(/^(lang|langue)$/)) {
      if (!arg[0] || !K.i18n.set(arg[0])) { ctx.err(t('lang_usage')); return 1; }
      ctx.out(t('lang_set') + '\n');
      ctx.action({ type: 'lang' });
      return 0;
    }
    if (is(/^(non|nom|name)$/)) {
      if (arg.length) g.state.name = arg.join(' ').replace(/[\x00-\x1f]/g, '').slice(0, 30);
      ctx.out((g.state.name ? t('name_set', { name: g.state.name }) : t('name_none')) + '\n');
      return 0;
    }
    if (is(/^(sèvè|sevè|seve|serveur|server)$/)) {
      if (arg[0]) g.state.server = arg[0].replace(/\/+$/, '');
      ctx.out((g.state.server ? t('server_set', { url: g.state.server }) : t('server_none')) + '\n');
      return 0;
    }
    if (is(/^(pake|pakè|paquet|pack)$/)) {
      if (!arg[0]) { ctx.err(t('pack_usage')); return 1; }
      return online(ctx, 'loadPack', [arg[0], g]);
    }
    if (sub === 'sync') return online(ctx, 'sync', [g]);
    if (is(/^(klasman|classement|leaderboard)$/)) return online(ctx, 'leaderboard', [g]);
    ctx.err(t('unknown_sub', { s: sub }));
    return 1;
  }, {
    syn: 'tishell help | lang fr|kr | nom <nom> | reset --oui | about',
    fr: 'Réglages et fonctions du jeu : langue, nom, paquets de missions, classement, remise à zéro.\nTape `tishell help` pour la liste complète.',
    kr: 'Reglaj ak fonksyon jwèt la: lang, non, pakè misyon, klasman, rekòmanse a zewo.\nTape `tishell help` pou lis konplè a.',
    ex: ['tishell help', 'tishell lang kr'],
  });
})(globalThis);
