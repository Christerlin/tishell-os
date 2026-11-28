/* TiShell — administration : ACL, SGID, sudoers, chage, journaux (journalctl, last, who, logrotate) */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;
  const C = K.commands;
  const { getopts, optErr, strftime, doc, E, look, CATS } = K.cmdutil;
  const V = K.VFS.prototype;
  const HOST = 'tishell';
  const dirname = (p) => { const i = p.replace(/\/+$/, '').lastIndexOf('/'); return i <= 0 ? '/' : p.slice(0, i); };

  /* ================= 1. Fichiers système ajoutés au démarrage ================= */
  const SUDOERS = '#\n# This file MUST be edited with the \'visudo\' command as root.\n#\nDefaults\tenv_reset\nDefaults\tmail_badpass\n\n' +
    '# User privilege specification\nroot\tALL=(ALL:ALL) ALL\n\n# Members of the sudo group may execute any command\n%sudo\tALL=(ALL:ALL) ALL\n\n@includedir /etc/sudoers.d\n';
  const LOGROTATE = '# see "man logrotate" for details\nweekly\nrotate 4\ncreate\n\n/var/log/syslog {\n    rotate 4\n    weekly\n    missingok\n    notifempty\n    compress\n}\n\n' +
    '/var/log/auth.log {\n    rotate 4\n    weekly\n    missingok\n}\n\n/var/log/nginx/*.log {\n    rotate 14\n    daily\n    missingok\n}\n';
  const LOGIN_DEFS = '# /etc/login.defs - Configuration control definitions for the login package.\nPASS_MAX_DAYS\t99999\nPASS_MIN_DAYS\t0\nPASS_WARN_AGE\t7\nUID_MIN\t\t\t 1000\nUID_MAX\t\t\t60000\nUMASK\t\t022\nENCRYPT_METHOD SHA512\n';
  const SUID = ['passwd', 'su', 'sudo', 'mount', 'umount', 'ping', 'chage', 'gpasswd', 'crontab'];

  const stamp = (d) => strftime('%b %e %T', d);
  function seedLogs(now) {
    const boot = now - (3 * 60 + 12) * 60000;
    const at = (min, sec) => stamp(new Date(boot + min * 60000 + (sec || 0) * 1000));
    const l = (min, sec, tag, msg) => `${at(min, sec)} ${HOST} ${tag}: ${msg}\n`;
    return {
      'kern.log': l(0, 0, 'kernel', '[    0.000000] Linux version 6.1.0-18-amd64 (debian-kernel@lists.debian.org) (gcc-12 (Debian 12.2.0-14) 12.2.0)') +
        l(0, 0, 'kernel', '[    0.000000] Command line: BOOT_IMAGE=/boot/vmlinuz-6.1.0-18-amd64 root=/dev/sda1 ro quiet') +
        l(0, 1, 'kernel', '[    1.204518] sd 0:0:0:0: [sda] 41943040 512-byte logical blocks: (21.5 GB/20.0 GiB)') +
        l(0, 2, 'kernel', '[    2.871034] EXT4-fs (sda1): mounted filesystem with ordered data mode. Quota mode: none.') +
        l(0, 4, 'kernel', '[    4.115220] e1000 0000:00:03.0 eth0: (PCI:33MHz:32-bit) 08:00:27:4e:66:a1') +
        l(0, 6, 'kernel', '[    6.402817] e1000: eth0 NIC Link is Up 1000 Mbps Full Duplex, Flow Control: RX'),
      syslog: l(0, 7, 'systemd[1]', 'Started systemd-journald.service - Journal Service.') +
        l(0, 9, 'systemd[1]', 'Started cron.service - Regular background program processing daemon.') +
        l(0, 9, 'cron[412]', '(CRON) INFO (pidfile fd = 3)') +
        l(0, 10, 'systemd[1]', 'Started ssh.service - OpenBSD Secure Shell server.') +
        l(0, 11, 'systemd[1]', 'Started nginx.service - A high performance web server and a reverse proxy server.') +
        l(0, 12, 'systemd[1]', 'Started cups.service - CUPS Scheduler.') +
        l(0, 13, 'systemd[1]', 'Reached target multi-user.target - Multi-User System.') +
        l(0, 14, 'systemd[1]', 'Startup finished in 2.871s (kernel) + 11.214s (userspace) = 14.085s.') +
        l(15, 1, 'CRON[688]', '(root) CMD (   cd / && run-parts --report /etc/cron.hourly)') +
        l(58, 40, 'nginx[431]', '2 worker processes started') +
        l(75, 1, 'CRON[901]', '(root) CMD (   cd / && run-parts --report /etc/cron.hourly)') +
        l(102, 17, 'systemd[1]', 'apt-daily.service: Deactivated successfully.') +
        l(135, 1, 'CRON[1120]', '(root) CMD (   cd / && run-parts --report /etc/cron.hourly)'),
      'auth.log': l(0, 10, 'sshd[398]', 'Server listening on 0.0.0.0 port 22.') +
        l(12, 3, 'sshd[655]', 'Accepted password for etidyan from 192.168.1.20 port 51244 ssh2') +
        l(12, 3, 'sshd[655]', 'pam_unix(sshd:session): session opened for user etidyan(uid=1000) by (uid=0)') +
        l(41, 22, 'sshd[790]', 'Invalid user admin from 198.51.100.23 port 40112') +
        l(41, 24, 'sshd[790]', 'Failed password for invalid user admin from 198.51.100.23 port 40112 ssh2') +
        l(41, 29, 'sshd[792]', 'Failed password for root from 198.51.100.23 port 40118 ssh2') +
        l(41, 35, 'sshd[794]', 'Failed password for root from 198.51.100.23 port 40125 ssh2') +
        l(89, 8, 'sshd[1002]', 'Accepted password for bandi from 192.168.1.37 port 49870 ssh2') +
        l(89, 8, 'sshd[1002]', 'pam_unix(sshd:session): session opened for user bandi(uid=1001) by (uid=0)') +
        l(97, 51, 'sudo', '   bandi : user NOT in sudoers ; TTY=pts/1 ; PWD=/home/bandi ; USER=root ; COMMAND=/usr/bin/cat /etc/shadow') +
        l(140, 12, 'sshd[1166]', 'Failed password for etidyan from 203.0.113.77 port 33910 ssh2'),
      'dpkg.log': ['nano 7.2-1', 'curl 7.88.1-10', 'nginx 1.22.1-9', 'openssh-server 1:9.2p1-2'].map((p, k) =>
        `${strftime('%Y-%m-%d %H:%M:%S', new Date(boot - (9 - k) * 86400000))} status installed ${p.replace(' ', ':amd64 ')}\n`).join(''),
      'nginx/access.log': [['192.168.1.20', 'GET / HTTP/1.1', 200, 615], ['192.168.1.20', 'GET /favicon.ico HTTP/1.1', 404, 153], ['192.168.1.37', 'GET / HTTP/1.1', 200, 615],
        ['198.51.100.23', 'GET /admin HTTP/1.1', 404, 153], ['198.51.100.23', 'POST /login.php HTTP/1.1', 404, 153], ['192.168.1.37', 'GET /index.html HTTP/1.1', 200, 615]].map((r, k) =>
        `${r[0]} - - [${strftime('%d/%b/%Y:%H:%M:%S', new Date(boot + (30 + k * 17) * 60000))} -0500] "${r[1]}" ${r[2]} ${r[3]} "-" "Mozilla/5.0"\n`).join(''),
      'nginx/error.log': `${strftime('%Y/%m/%d %H:%M:%S', new Date(boot + 64 * 60000))} [error] 431#431: *4 open() "/var/www/html/admin" failed (2: No such file or directory), client: 198.51.100.23\n`,
    };
  }

  /** Ajoute ce qui manque (les anciennes sauvegardes en profitent aussi). Ne remplace jamais un fichier existant. */
  K.sysInit = function (sh) {
    const fs = sh.fs;
    const file = (p, text, mode, grp) => { if (fs.get(p)) return; const n = K.F(text, 'root', mode); if (grp) n.g = grp; fs.forcePut(p, n, 'root'); };
    const dir = (p, mode) => { if (!fs.get(p)) fs.forcePut(p, K.D('root', mode, {}), 'root'); };
    if (!fs.get('/etc') || !fs.get('/var')) return;
    file('/etc/sudoers', SUDOERS, 0o440);
    dir('/etc/sudoers.d', 0o750);
    file('/etc/logrotate.conf', LOGROTATE, 0o644);
    file('/etc/login.defs', LOGIN_DEFS, 0o644);
    dir('/var/log', 0o755);
    dir('/var/log/nginx', 0o755);
    if (!fs.get('/var/log/auth.log')) {
      const seed = seedLogs(Date.now());
      const sys = fs.get('/var/log/syslog');
      if (sys && sys.t === 'f' && !/systemd\[1\]/.test(sys.s)) sys.s = seed.syslog + sys.s;
      Object.keys(seed).forEach((k) => file('/var/log/' + k, seed[k], k === 'dpkg.log' ? 0o644 : 0o640, 'adm'));
    }
    SUID.forEach((b) => { const n = fs.get('/usr/bin/' + b); if (n && n.t === 'f') n.m = 0o4755; });
    if (!('adm' in K.GIDS)) K.GIDS.adm = 4;
  };
  const syncBins = V.syncBins;
  if (syncBins) V.syncBins = function () { const r = syncBins.apply(this, arguments); SUID.forEach((b) => { const n = this.get('/usr/bin/' + b); if (n && n.t === 'f') n.m = 0o4755; }); return r; };

  /** Écrit une ligne dans un journal de /var/log (sans vérifier les droits : c'est le système qui écrit). */
  function log(sh, file, tag, msg) {
    const n = sh.fs.get('/var/log/' + file);
    const line = `${stamp(new Date())} ${HOST} ${tag}: ${msg}`;
    if (n && n.t === 'f') { n.s += line + '\n'; n.mt = Date.now(); seen(line); }
  }
  // Ordre d'arrivée des lignes de la session : départage celles qui ont la même seconde
  const order = [];
  function seen(line) { order.push(line); if (order.length > 400) order.shift(); }
  K.syslog = log;

  /* ================= 2. ACL et SGID ================= */
  const rwx = (b) => (b & 4 ? 'r' : '-') + (b & 2 ? 'w' : '-') + (b & 1 ? 'x' : '-');
  const aclMask = (n) => (n.acl.m === undefined ? 7 : n.acl.m);
  const can = V.can;
  V.can = function (n, user, p) {
    if (!n.acl || user === 'root' || n.o === user) return can.call(this, n, user, p);
    const bit = { r: 4, w: 2, x: 1 }[p], m = aclMask(n);
    if (n.acl.u[user] !== undefined) return (n.acl.u[user] & m & bit) !== 0;
    const groups = (K.USERS[user] || { groups: [] }).groups;
    let any = false, bits = 0;
    if (groups.includes(n.g)) { any = true; bits |= (n.m >> 3) & 7; }
    Object.keys(n.acl.g).forEach((g) => { if (groups.includes(g)) { any = true; bits |= n.acl.g[g]; } });
    return any ? (bits & m & bit) !== 0 : (n.m & bit) !== 0;
  };
  // Dossier SGID : ce qu'on y crée hérite de son groupe
  const inherit = (fs, abs) => {
    const p = fs.get(dirname(abs)), n = fs.get(abs);
    if (!p || !n || !(p.m & 0o2000)) return;
    n.g = p.g;
    if (n.t === 'd') n.m |= 0o2000;
  };
  ['writeFile', 'mkdir'].forEach((fn) => {
    const orig = V[fn];
    V[fn] = function (abs) {
      const existed = !!this.get(abs);
      const e = orig.apply(this, arguments);
      if (!e && !existed && abs !== '/dev/null') inherit(this, abs);
      return e;
    };
  });

  C.getfacl = function (ctx) {
    const files = ctx.args.filter((a) => a[0] !== '-');
    if (!files.length) { ctx.err('Usage: getfacl [-aceEsRLPtpndvh] file ...'); return 2; }
    let rc = 0, warned = false;
    files.forEach((f) => {
      const lk = look(ctx, f);
      if (lk.e) { ctx.err(`getfacl: ${f}: ${E(lk.e)}`); rc = 1; return; }
      const n = lk.n, a = n.acl, m = a ? aclMask(n) : 7;
      if (f[0] === '/' && !warned) { ctx.err("getfacl: Removing leading '/' from absolute path names"); warned = true; }
      const eff = (b) => rwx(b) + ((b & m) !== b ? `\t#effective:${rwx(b & m)}` : '');
      let s = `# file: ${f.replace(/^\/+/, '')}\n# owner: ${n.o}\n# group: ${n.g}\n`;
      if (n.m & 0o7000) s += `# flags: ${n.m & 0o4000 ? 's' : '-'}${n.m & 0o2000 ? 's' : '-'}${n.m & 0o1000 ? 't' : '-'}\n`;
      s += `user::${rwx(n.m >> 6)}\n`;
      if (a) Object.keys(a.u).forEach((u) => { s += `user:${u}:${eff(a.u[u])}\n`; });
      s += `group::${a ? eff((n.m >> 3) & 7) : rwx(n.m >> 3)}\n`;
      if (a) { Object.keys(a.g).forEach((g) => { s += `group:${g}:${eff(a.g[g])}\n`; }); s += `mask::${rwx(m)}\n`; }
      s += `other::${rwx(n.m)}\n`;
      ctx.out(s + '\n');
    });
    return rc;
  };

  C.setfacl = function (ctx) {
    const g = getopts(ctx.args, { flags: 'bRkdn', val: 'mx', long: { modify: 'm', remove: 'x', 'remove-all': 'b', recursive: 'R' } });
    if (optErr(ctx, g)) return 2;
    if (g.o.d || g.o.k) { ctx.err(K.i18n.L({ fr: 'setfacl: les ACL par défaut (-d, -k) ne sont pas simulées dans TiShell', kr: 'setfacl: ACL pa defo yo (-d, -k) pa simile nan TiShell' })); return 2; }
    if (!g.o.m && !g.o.x && !g.o.b) { ctx.err('Usage: setfacl [-bkndRLP] { -m|-M|-x|-X ... } file ...'); return 2; }
    if (!g.rest.length) { ctx.err('setfacl: no files specified'); return 2; }
    const bitsOf = (p) => (/^[0-7]$/.test(p) ? +p : /^[rwxX-]{0,3}$/.test(p) ? (p.includes('r') ? 4 : 0) | (p.includes('w') ? 2 : 0) | (/[xX]/.test(p) ? 1 : 0) : null);
    const ops = [];
    for (const [flag, spec] of [['m', g.o.m], ['x', g.o.x]]) {
      if (!spec) continue;
      for (const part of spec.split(',')) {
        const f = part.split(':');
        const kind = { u: 'u', user: 'u', g: 'g', group: 'g', o: 'o', other: 'o', m: 'm', mask: 'm' }[f[0]];
        const name = f[1] || '', bits = flag === 'm' ? bitsOf(f[2] === undefined ? '?' : f[2]) : 0;
        const known = !name || (kind === 'u' ? name in K.USERS : kind === 'g' ? name in K.GIDS : false);
        if (!kind || bits === null || !known || (flag === 'x' && !name && kind !== 'm')) {
          ctx.err(`setfacl: Option -${flag}: Invalid argument near character ${!kind ? 1 : part.indexOf(':') + 2}`); return 2;
        }
        ops.push({ flag, kind, name, bits });
      }
    }
    let rc = 0;
    const apply = (n, disp) => {
      if (ctx.user !== 'root' && n.o !== ctx.user) { ctx.err(`setfacl: ${disp}: Operation not permitted`); rc = 1; return; }
      if (g.o.b) delete n.acl;
      let explicitMask = false;
      for (const op of ops) {
        if (op.flag === 'm' && !op.name && op.kind !== 'm') {
          const sh = { u: 6, g: 3, o: 0 }[op.kind];
          n.m = (n.m & ~(7 << sh)) | (op.bits << sh);
          continue;
        }
        n.acl = n.acl || { u: {}, g: {} };
        if (op.kind === 'm') { if (op.flag === 'm') { n.acl.m = op.bits; explicitMask = true; } else delete n.acl.m; continue; }
        if (op.flag === 'm') n.acl[op.kind][op.name] = op.bits; else delete n.acl[op.kind][op.name];
      }
      if (n.acl) {
        const named = Object.values(n.acl.u).concat(Object.values(n.acl.g));
        if (!named.length && !explicitMask) delete n.acl;
        else if (!explicitMask) n.acl.m = named.reduce((x, y) => x | y, (n.m >> 3) & 7);   // le masque suit les entrées, comme setfacl
      }
      n.ct = Date.now();
    };
    const walk = (n, disp) => { apply(n, disp); if (g.o.R && n.t === 'd') Object.keys(n.c).forEach((k) => { if (n.c[k].t !== 'l') walk(n.c[k], disp.replace(/\/$/, '') + '/' + k); }); };
    g.rest.forEach((f) => { const lk = look(ctx, f); if (lk.e) { ctx.err(`setfacl: ${f}: ${E(lk.e)}`); rc = 1; } else walk(lk.n, f); });
    return rc;
  };

  /* ================= 3. sudoers ================= */
  function sudoRules(sh) {
    const fs = sh.fs, main = fs.get('/etc/sudoers');
    if (!main || main.t !== 'f') return null;
    let text = main.s;
    const d = fs.get('/etc/sudoers.d');
    if (d && d.t === 'd') Object.keys(d.c).sort().forEach((k) => { if (d.c[k].t === 'f' && !/[.~]/.test(k)) text += '\n' + d.c[k].s; });
    const rules = [], bad = [];
    text.split('\n').forEach((raw, k) => {
      const line = raw.replace(/#(?!include).*$/, '').trim();
      if (!line || /^(Defaults|[@#]include(dir)?|(User|Runas|Host|Cmnd)_Alias)\b/.test(line)) return;
      const m = line.match(/^(%?[A-Za-z_][\w.-]*)\s+[\w.-]+\s*=\s*(?:\(([^)]*)\)\s*)?(.+)$/);
      if (!m) { bad.push(k + 1); return; }
      const cmds = m[3].replace(/\b(NOPASSWD|PASSWD|SETENV|NOEXEC)\s*:\s*/g, '').split(',').map((c) => c.trim()).filter(Boolean);
      rules.push({ who: m[1], runas: m[2] || 'root', cmds, tags: /NOPASSWD/.test(m[3]) ? 'NOPASSWD: ' : '' });
    });
    return { rules, bad };
  }
  const mine = (rules, user) => rules.filter((r) => (r.who[0] === '%' ? K.USERS[user].groups.includes(r.who.slice(1)) : r.who === user));
  const BIN = /^\/(usr\/)?s?bin\//;
  function cmdMatch(spec, argv) {
    if (spec === 'ALL') return true;
    const parts = spec.split(/\s+/), name = argv[0].includes('/') ? U.basename(argv[0]) : argv[0];
    if (!BIN.test(parts[0]) || U.basename(parts[0]) !== name) return false;
    return parts.length === 1 || U.globToRe(parts.slice(1).join(' ')).test(argv.slice(1).join(' '));
  }
  /** → null si l'utilisateur peut lancer argv avec sudo, sinon le message d'erreur de sudo */
  /** Lecture seule : `user` peut-il lancer argv avec sudo ? → { allowed, known } */
  K.sudoCan = function (sh, user, argv) {
    const parsed = sudoRules(sh), u = K.USERS[user];
    if (!u) return { allowed: false, known: false };
    if (!parsed) { const ok = u.groups.includes('sudo'); return { allowed: ok, known: ok }; }
    const rs = mine(parsed.rules, user), probe = argv[0][0] === '-' ? ['bash'] : argv;
    let allowed = false;
    rs.forEach((r) => r.cmds.forEach((c) => { if (c[0] === '!') { if (cmdMatch(c.slice(1).trim(), probe)) allowed = false; } else if (cmdMatch(c, probe)) allowed = true; }));
    return { allowed, known: rs.length > 0 };
  };
  /** → null si l'utilisateur peut lancer argv avec sudo, sinon le message d'erreur de sudo. Écrit dans auth.log. */
  K.sudoCheck = function (sh, argv) {
    const user = sh.user, shell = argv[0][0] === '-';
    const full = '/usr/bin/' + (shell ? 'bash' : U.basename(argv[0]) + argv.slice(1).map((a) => ' ' + a).join(''));
    const { allowed, known } = K.sudoCan(sh, user, argv);
    const where = `TTY=pts/0 ; PWD=${sh.cwd} ; USER=root ; COMMAND=${full}`;
    if (allowed) { log(sh, 'auth.log', 'sudo', ` ${user.padStart(8)} : ${where}`); return null; }
    log(sh, 'auth.log', 'sudo', ` ${user.padStart(8)} : ${known ? 'command not allowed' : 'user NOT in sudoers'} ; ${where}`);
    return known ? `Sorry, user ${user} is not allowed to execute '${full}' as root on ${HOST}.` : `${user} is not in the sudoers file.  This incident will be reported.`;
  };
  K.sudoList = function (sh, o) {
    const parsed = sudoRules(sh), user = sh.user;
    const rs = user === 'root' ? [{ runas: 'ALL : ALL', cmds: ['ALL'], tags: '' }] : parsed ? mine(parsed.rules, user) : K.USERS[user].groups.includes('sudo') ? [{ runas: 'ALL : ALL', cmds: ['ALL'], tags: '' }] : [];
    if (!rs.length) { o.push([2, `Sorry, user ${user} may not run sudo on ${HOST}.\n`]); return 1; }
    o.push([1, `Matching Defaults entries for ${user} on ${HOST}:\n    env_reset, mail_badpass\n\nUser ${user} may run the following commands on ${HOST}:\n` +
      rs.map((r) => `    (${r.runas.replace(/\s*:\s*/, ' : ')}) ${r.tags}${r.cmds.join(', ')}\n`).join('')]);
    return 0;
  };
  C.visudo = function (ctx) {
    const g = getopts(ctx.args, { flags: 'cqs', val: 'f', long: { check: 'c', file: 'f' } });
    if (optErr(ctx, g)) return 1;
    const path = g.o.f ? ctx.abs(g.o.f) : '/etc/sudoers';
    if (ctx.user !== 'root') { ctx.err(`visudo: ${g.o.f || '/etc/sudoers'}: Permission denied`); return 1; }
    if (g.o.c) {
      const p = sudoRules(ctx.sh);
      if (!p) { ctx.err('visudo: unable to open /etc/sudoers: No such file or directory'); return 1; }
      if (p.bad.length) { ctx.err(`/etc/sudoers:${p.bad[0]}: syntax error`); ctx.out('parse error in /etc/sudoers near line ' + p.bad[0] + '\n'); return 1; }
      ctx.out('/etc/sudoers: parsed OK\n');
      return 0;
    }
    if (!ctx.fs.get(path) && path === '/etc/sudoers') K.sysInit(ctx.sh);
    ctx.action({ type: 'edit', path, user: 'root' });
    return 0;
  };

  /* ================= 4. chage : durée de vie des mots de passe ================= */
  const DAY = 86400000;
  const ageOf = (u) => Object.assign({ last: 19000, min: 0, max: 99999, warn: 7, inact: '', exp: '' }, u.age || {});
  K.shadowAge = (u) => { const a = ageOf(u); return `${a.last}:${a.min}:${a.max}:${a.warn}:${a.inact}:${a.exp}:`; };
  const dayStr = (d) => strftime('%b %d, %Y', new Date(d * DAY + 12 * 3600000));
  C.chage = function (ctx) {
    const g = getopts(ctx.args, { flags: 'l', val: 'MmWIEd', long: { list: 'l', maxdays: 'M', mindays: 'm', warndays: 'W', inactive: 'I', expiredate: 'E', lastday: 'd' } });
    if (optErr(ctx, g)) return 2;
    const name = g.rest[0];
    if (!name) { ctx.err('Usage: chage [options] LOGIN'); return 2; }
    const u = K.USERS[name];
    if (!u) { ctx.err(`chage: user '${name}' does not exist in /etc/passwd`); return 1; }
    const a = ageOf(u);
    if (g.o.l) {
      if (ctx.user !== 'root' && ctx.user !== name) { ctx.err('chage: Permission denied.'); return 1; }
      const never = a.max >= 99999 || a.last === 0;
      const row = (k, v) => k + '\t'.repeat(Math.max(1, 7 - Math.floor(k.length / 8))) + ': ' + v + '\n';
      const must = 'password must be changed';
      ctx.out(row('Last password change', a.last === 0 ? must : dayStr(a.last)) +
        row('Password expires', a.last === 0 ? must : never ? 'never' : dayStr(a.last + a.max)) +
        row('Password inactive', a.last === 0 ? must : never || a.inact === '' ? 'never' : dayStr(a.last + a.max + +a.inact)) +
        row('Account expires', a.exp === '' ? 'never' : dayStr(+a.exp)) +
        row('Minimum number of days between password change', a.min) +
        row('Maximum number of days between password change', a.max) +
        row('Number of days of warning before password expires', a.warn));
      return 0;
    }
    if (ctx.user !== 'root') { ctx.err('chage: Permission denied.'); return 1; }
    const day = (v, opt) => {
      if (/^-?\d+$/.test(v)) return +v;
      const t = Date.parse(v + 'T12:00:00Z');
      if (isNaN(t)) { ctx.err(`chage: invalid date '${v}'`); throw opt; }
      return Math.floor(t / DAY);
    };
    const int = (v, opt) => { if (!/^-?\d+$/.test(v)) { ctx.err(`chage: invalid numeric argument '${v}'`); throw opt; } return +v; };
    try {
      if (g.o.M !== undefined) a.max = int(g.o.M) < 0 ? 99999 : int(g.o.M);
      if (g.o.m !== undefined) a.min = Math.max(0, int(g.o.m));
      if (g.o.W !== undefined) a.warn = Math.max(0, int(g.o.W));
      if (g.o.I !== undefined) a.inact = int(g.o.I) < 0 ? '' : int(g.o.I);
      if (g.o.E !== undefined) { const d = day(g.o.E); a.exp = d < 0 ? '' : d; }
      if (g.o.d !== undefined) a.last = Math.max(0, day(g.o.d));
    } catch (e) { return 2; }
    if (!['M', 'm', 'W', 'I', 'E', 'd'].some((k) => g.o[k] !== undefined)) { ctx.err(K.i18n.L({ fr: "chage: le mode interactif n'est pas simulé ; utilise les options (-M, -m, -W, -E, -d) ou -l", kr: 'chage: mòd entèaktif la pa simile; sèvi ak opsyon yo (-M, -m, -W, -E, -d) oswa -l' })); return 2; }
    u.age = a;
    K.sysutil.syncAccounts(ctx.sh);
    log(ctx.sh, 'auth.log', 'chage[' + (2000 + (Date.now() % 900)) + ']', `changed password expiry for ${name}`);
    return 0;
  };

  /* ================= 5. Journaux ================= */
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  function journal(sh, files) {
    const rows = [];
    [].concat(...files.map((f) => [f + '.1', f])).forEach((f) => {
      const n = sh.fs.get('/var/log/' + f);
      if (!n || n.t !== 'f') return;
      n.s.split('\n').forEach((line, k) => {
        const m = line.match(/^(\w{3})\s+(\d+) (\d\d):(\d\d):(\d\d) \S+ ([^:\[]+)(?:\[\d+\])?: /);
        if (m) rows.push({ line, tag: m[6].trim(), key: MON.indexOf(m[1]) * 1e8 + +m[2] * 1e6 + +m[3] * 1e4 + +m[4] * 100 + +m[5], seq: order.lastIndexOf(line), k: rows.length });
      });
    });
    return rows.sort((a, b) => a.key - b.key || a.seq - b.seq || a.k - b.k);
  }
  const UNIT_TAGS = { ssh: ['sshd'], sshd: ['sshd'], cron: ['cron', 'CRON'], nginx: ['nginx'], cups: ['cupsd'] };
  C.journalctl = function (ctx) {
    const g = getopts(ctx.args, { flags: 'rkfbxeaq', val: 'unpSUo', long: { unit: 'u', lines: 'n', reverse: 'r', dmesg: 'k', follow: 'f', boot: 'b', priority: 'p', since: 'S', until: 'U', 'no-pager': 'q', 'disk-usage': 'D', 'list-boots': 'L', output: 'o' } });
    if (optErr(ctx, g)) return 1;
    if (g.o.D) { ctx.out('Archived and active journals take up 8.0M in the file system.\n'); return 0; }
    if (g.o.L) { ctx.out(' 0 3f2a9c1e7b6d4a58b0c1d2e3f4a5b6c7 ' + (journal(ctx.sh, ['kern.log'])[0] || { line: '' }).line.slice(0, 15) + '\n'); return 0; }
    let rows = journal(ctx.sh, g.o.k ? ['kern.log'] : ['kern.log', 'syslog', 'auth.log']);
    if (g.o.u) {
      const unit = g.o.u.replace(/\.service$/, '');
      if (!(unit in (K.sysutil.SERVICES || {})) && !UNIT_TAGS[unit]) { ctx.out('-- No entries --\n'); return 0; }
      const tags = UNIT_TAGS[unit] || [unit];
      rows = rows.filter((r) => tags.includes(r.tag) || (r.tag === 'systemd' && r.line.includes(' ' + unit + '.service')));
    }
    if (g.o.p) {
      const lv = { emerg: 0, alert: 1, crit: 2, err: 3, error: 3, warning: 4, notice: 5, info: 6, debug: 7 };
      const p = g.o.p in lv ? lv[g.o.p] : parseInt(g.o.p, 10);
      if (isNaN(p)) { ctx.err(`Unknown log level ${g.o.p}`); return 1; }
      const prio = (l) => (/error|fail|denied|refused|NOT in sudoers|not allowed/i.test(l) ? 3 : /warn|invalid/i.test(l) ? 4 : 6);
      rows = rows.filter((r) => prio(r.line) <= p);
    }
    let n = g.o.n !== undefined ? parseInt(g.o.n, 10) : g.o.f || g.o.e ? 10 : null;
    if (g.o.n !== undefined && isNaN(n)) { ctx.err(`Failed to parse lines '${g.o.n}'`); return 1; }
    if (n !== null) rows = rows.slice(Math.max(0, rows.length - n));
    if (g.o.r) rows.reverse();
    if (!rows.length) { ctx.out('-- No entries --\n'); return 0; }
    ctx.out(rows.map((r) => r.line + '\n').join(''));
    if (g.o.f) ctx.err(K.i18n.L({ fr: '(simulation : -f affiche les dernières lignes puis rend la main)', kr: '(similasyon: -f afiche dènye liy yo epi li fini)' }));
    return 0;
  };

  // Sessions : l'utilisateur de départ + bandi, connecté sur un autre terminal
  function sessions(sh) {
    const me = sh.userStack.length ? sh.userStack[0].user : sh.user;
    const first = (journal(sh, ['auth.log']).find((r) => /Accepted password for etidyan/.test(r.line)) || {}).line;
    const base = new Date(); base.setSeconds(0, 0);
    const t = (line, fb) => { if (line) { const m = line.match(/(\d\d):(\d\d):/); const d = new Date(base); d.setHours(+m[1], +m[2]); return d; } return new Date(base - fb * 60000); };
    const second = (journal(sh, ['auth.log']).find((r) => /Accepted password for bandi/.test(r.line)) || {}).line;
    return [{ user: me, tty: 'pts/0', from: '192.168.1.20', at: t(first, 180) }, { user: 'bandi', tty: 'pts/1', from: '192.168.1.37', at: t(second, 100) }];
  }
  C.who = function (ctx) {
    const g = getopts(ctx.args, { flags: 'aHqbu', long: { heading: 'H', count: 'q', boot: 'b' } });
    if (optErr(ctx, g)) return 1;
    const ss = sessions(ctx.sh);
    if (g.rest.join(' ') === 'am i') { const s = ss[0]; ctx.out(`${s.user.padEnd(8)} ${s.tty.padEnd(12)} ${strftime('%Y-%m-%d %H:%M', s.at)} (${s.from})\n`); return 0; }
    if (g.o.q) { ctx.out(ss.map((s) => s.user).join(' ') + `\n# users=${ss.length}\n`); return 0; }
    if (g.o.b) { ctx.out(`         system boot  ${strftime('%Y-%m-%d %H:%M', new Date(ss[0].at - 12 * 60000))}\n`); return 0; }
    ctx.out((g.o.H ? 'NAME     LINE         TIME             COMMENT\n' : '') + ss.map((s) => `${s.user.padEnd(8)} ${s.tty.padEnd(12)} ${strftime('%Y-%m-%d %H:%M', s.at)} (${s.from})\n`).join(''));
    return 0;
  };
  C.users = function (ctx) { ctx.out(sessions(ctx.sh).map((s) => s.user).sort().join(' ') + '\n'); return 0; };
  C.w = function (ctx) {
    const ss = sessions(ctx.sh), now = new Date();
    const up = Math.max(1, Math.round((now - ss[0].at) / 60000) + 12);
    ctx.out(` ${strftime('%H:%M:%S', now)} up ${Math.floor(up / 60)}:${String(up % 60).padStart(2, '0')},  ${ss.length} users,  load average: 0.08, 0.03, 0.01\n` +
      'USER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU WHAT\n' +
      ss.map((s, k) => `${s.user.padEnd(8)} ${s.tty.padEnd(8)} ${s.from.padEnd(16)} ${strftime('%H:%M', s.at)}   ${k ? '21:07 ' : ' 0.00s'}  0.0${4 - k}s  0.00s ${k ? '-bash' : 'w'}\n`).join(''));
    return 0;
  };
  C.last = function (ctx) {
    const g = getopts(ctx.args, { flags: 'aFxR', val: 'n', num: 'n', long: { limit: 'n' } });
    if (optErr(ctx, g)) return 1;
    const ss = sessions(ctx.sh), d0 = new Date(ss[0].at);
    const fmt = (d) => strftime('%a %b %e %H:%M', d);
    const row = (u, tty, from, a, rest) => `${u.padEnd(8)} ${tty.padEnd(12)} ${from.padEnd(16)} ${fmt(a)} ${rest}\n`;
    const past = (days, h, m) => { const d = new Date(d0); d.setDate(d.getDate() - days); d.setHours(h, m); return d; };
    const dur = (min) => `(${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')})`;
    let rows = [
      ['bandi', row('bandi', 'pts/1', ss[1].from, ss[1].at, '  still logged in')],
      [ss[0].user, row(ss[0].user, 'pts/0', ss[0].from, ss[0].at, '  still logged in')],
      ['reboot', row('reboot', 'system boot', '6.1.0-18-amd64', new Date(d0 - 12 * 60000), '  still running')],
      [ss[0].user, row(ss[0].user, 'pts/0', '192.168.1.20', past(1, 9, 4), `- ${strftime('%H:%M', past(1, 16, 41))}  ${dur(457)}`)],
      ['bandi', row('bandi', 'pts/1', '192.168.1.37', past(1, 14, 12), `- ${strftime('%H:%M', past(1, 14, 50))}  ${dur(38)}`)],
      ['root', row('root', 'tty1', '', past(2, 8, 30), `- ${strftime('%H:%M', past(2, 8, 47))}  ${dur(17)}`)],
      ['reboot', row('reboot', 'system boot', '6.1.0-18-amd64', past(2, 8, 28), `- ${strftime('%H:%M', past(1, 18, 2))} (1+09:34)`)],
    ];
    if (g.rest.length) rows = rows.filter((r) => g.rest.includes(r[0]));
    if (g.o.n !== undefined) rows = rows.slice(0, Math.max(0, parseInt(g.o.n, 10) || 0));
    ctx.out(rows.map((r) => r[1]).join('') + `\nwtmp begins ${strftime('%a %b %e %H:%M:%S %Y', past(5, 8, 2))}\n`);
    return 0;
  };
  C.lastb = function (ctx) {
    if (ctx.user !== 'root') { ctx.err('lastb: cannot open /var/log/btmp: Permission denied'); return 1; }
    const rows = journal(ctx.sh, ['auth.log']).filter((r) => r.tag === 'sshd' && /Failed password for/.test(r.line)).reverse();
    ctx.out(rows.map((r) => {
      const m = r.line.match(/^(\w{3}\s+\d+ \d\d:\d\d).*Failed password for (?:invalid user )?(\S+) from (\S+)/);
      return `${m[2].padEnd(8)} ssh:notty    ${m[3].padEnd(16)} ${m[1]} - ${m[1].slice(-5)}  (00:00)\n`;
    }).join('') + `\nbtmp begins ${rows.length ? rows[rows.length - 1].line.slice(0, 15) : ''}\n`);
    return 0;
  };
  C.lastlog = function (ctx) {
    const g = getopts(ctx.args, { val: 'u', long: { user: 'u' } });
    if (optErr(ctx, g)) return 1;
    if (g.o.u && !K.USERS[g.o.u]) { ctx.err(`lastlog: Unknown user or range: ${g.o.u}`); return 1; }
    const ss = sessions(ctx.sh);
    ctx.out('Username         Port     From             Latest\n' + Object.keys(K.USERS).filter((u) => !g.o.u || u === g.o.u).map((u) => {
      const s = ss.find((x) => x.user === u);
      return s ? `${u.padEnd(16)} ${s.tty.padEnd(8)} ${s.from.padEnd(16)} ${strftime('%a %b %e %H:%M:%S %z %Y', s.at)}\n` : `${u.padEnd(16)} ${''.padEnd(25)} **Never logged in**\n`;
    }).join(''));
    return 0;
  };

  C.logrotate = function (ctx) {
    const g = getopts(ctx.args, { flags: 'fdv', val: 's', long: { force: 'f', debug: 'd', verbose: 'v' } });
    if (optErr(ctx, g)) return 1;
    if (!g.rest.length) { ctx.err('logrotate 3.21.0 - Copyright (C) 1995-2001 Red Hat, Inc.\nUsage: logrotate [-dfv?] [-d|--debug] [-f|--force] [-v|--verbose] <configfile>'); return 1; }
    const lk = look(ctx, g.rest[0]);
    if (lk.e || lk.n.t !== 'f') { ctx.err(`error: cannot stat ${g.rest[0]}: ${lk.e ? E(lk.e) : 'Is a directory'}`); return 1; }
    if (ctx.user !== 'root' && !g.o.d) { ctx.err('error: error creating output file /var/lib/logrotate/status.tmp: Permission denied'); return 1; }
    const fs = ctx.fs, text = lk.n.s.replace(/#.*$/gm, '');
    const def = +(text.replace(/\{[^}]*\}/g, '').match(/^\s*rotate\s+(\d+)/m) || [0, 4])[1];
    const re = /([^\s{}][^{}\n]*?)\s*\{([^}]*)\}/g;
    let m, verbose = '';
    while ((m = re.exec(text))) {
      const keep = +(m[2].match(/rotate\s+(\d+)/) || [0, def])[1];
      for (const pat of m[1].trim().split(/\s+/)) {
        const dirPath = dirname(pat), d = fs.get(dirPath), nameRe = U.globToRe(U.basename(pat));
        const names = d && d.t === 'd' ? Object.keys(d.c).filter((k) => nameRe.test(k) && d.c[k].t === 'f').sort() : [];
        verbose += `rotating pattern: ${pat}  ${g.o.f ? 'forced from command line' : 'weekly'} (${keep} rotations)\n`;
        for (const nm of names) {
          const full = dirPath + '/' + nm;
          if (!g.o.f) { verbose += `considering log ${full}\n  log does not need rotating (log has been rotated at ${strftime('%Y-%m-%d', new Date())}, that is not week ago yet)\n`; continue; }
          verbose += `rotating log ${full}, log->rotateCount is ${keep}\n`;
          if (g.o.d) continue;
          delete d.c[`${nm}.${keep}`];
          for (let k = keep - 1; k >= 1; k--) if (d.c[`${nm}.${k}`]) { d.c[`${nm}.${k + 1}`] = d.c[`${nm}.${k}`]; delete d.c[`${nm}.${k}`]; }
          const old = d.c[nm];
          if (keep > 0) d.c[nm + '.1'] = old;
          d.c[nm] = Object.assign(K.F('', old.o, old.m), { g: old.g });
          d.mt = Date.now();
        }
      }
    }
    if (g.o.v || g.o.d) ctx.err(verbose.trimEnd());
    return 0;
  };

  /* ================= 6. Événements écrits dans les journaux ================= */
  const after = (name, fn) => { const orig = C[name]; if (orig) { C[name] = function (ctx) { const before = Object.assign({}, ctx.sh.services); const from = ctx.user; const r = orig(ctx); try { fn(ctx, typeof r === 'number' ? r : 0, before, from); } catch (e) { /* un journal ne doit jamais casser une commande */ } return r; }; Object.assign(C[name], orig); } };
  const svcLog = (ctx, rc, before) => {
    Object.keys(ctx.sh.services).forEach((s) => {
      if (before[s] !== ctx.sh.services[s]) log(ctx.sh, 'syslog', 'systemd[1]', `${ctx.sh.services[s] ? 'Started' : 'Stopped'} ${s}.service.`);
      else if (rc === 0 && /^(restart|reload)$/.test(ctx.args.find((a) => a[0] !== '-') || ctx.args[1] || '') && ctx.args.includes(s)) log(ctx.sh, 'syslog', 'systemd[1]', `Started ${s}.service.`);
    });
  };
  after('logger', (ctx) => { const n = ctx.fs.get('/var/log/syslog'); if (n && n.t === 'f') seen(n.s.trimEnd().split('\n').pop()); });
  after('systemctl', svcLog);
  after('service', svcLog);
  const firstArg = (ctx) => ctx.args.filter((a) => a[0] !== '-').pop();
  after('useradd', (ctx, rc) => { if (!rc) log(ctx.sh, 'auth.log', 'useradd[2101]', `new user: name=${firstArg(ctx)}, UID=${(K.USERS[firstArg(ctx)] || {}).uid}, home=${(K.USERS[firstArg(ctx)] || {}).home}, shell=/bin/bash`); });
  after('adduser', (ctx, rc) => { if (!rc && K.USERS[firstArg(ctx)]) log(ctx.sh, 'auth.log', 'useradd[2101]', `new user: name=${firstArg(ctx)}, UID=${K.USERS[firstArg(ctx)].uid}`); });
  after('userdel', (ctx, rc) => { if (!rc) log(ctx.sh, 'auth.log', 'userdel[2114]', `delete user '${firstArg(ctx)}'`); });
  after('groupadd', (ctx, rc) => { if (!rc) log(ctx.sh, 'auth.log', 'groupadd[2120]', `new group: name=${firstArg(ctx)}, GID=${K.GIDS[firstArg(ctx)]}`); });
  after('passwd', (ctx, rc) => { if (!rc) log(ctx.sh, 'auth.log', 'passwd[2133]', `pam_unix(passwd:chauthtok): password changed for ${firstArg(ctx) || ctx.user}`); });
  after('su', (ctx, rc, b, from) => { const who = ctx.sh.sudoFrom || from; if (!rc && ctx.sh.user !== who) log(ctx.sh, 'auth.log', 'su', `(to ${ctx.sh.user}) ${who} on pts/0`); });

  /* ================= 7. Manuel ================= */
  doc('getfacl', 'getfacl FICHIER…',
    "Affiche la liste de contrôle d'accès (ACL) d'un fichier : le propriétaire, le groupe, puis une ligne par droit.\nLes lignes `user:NOM:` et `group:NOM:` sont les droits donnés en plus à une personne ou à un groupe précis.\n`mask::` est le maximum accordé à ces entrées et au groupe.",
    'Afiche lis kontwòl aksè (ACL) yon fichye: pwopriyetè a, gwoup la, epi yon liy pou chak dwa.\nLiy `user:NON:` ak `group:NON:` se dwa yo bay anplis a yon moun oswa yon gwoup presi.\n`mask::` se maksimòm yo akòde antre sa yo ak gwoup la.',
    ['getfacl rapport.txt']);
  doc('setfacl', 'setfacl -m ENTRÉES FICHIER…  |  setfacl -x ENTRÉES FICHIER…  |  setfacl -b FICHIER…',
    "Donne des droits à une personne ou à un groupe précis, sans changer le propriétaire ni le groupe du fichier.\n-m u:NOM:rwx   ajoute ou modifie le droit d'un utilisateur\n-m g:NOM:r-x   même chose pour un groupe (plusieurs entrées séparées par des virgules)\n-x u:NOM       retire une entrée\n-b             retire toutes les ACL\n-R             applique à tout le contenu d'un dossier\nUn `+` apparaît à la fin des permissions dans `ls -l` quand un fichier a une ACL.",
    'Bay yon moun oswa yon gwoup presi dwa, san chanje pwopriyetè ni gwoup fichye a.\n-m u:NON:rwx   ajoute oswa modifye dwa yon itilizatè\n-m g:NON:r-x   menm bagay pou yon gwoup (plizyè antre separe ak vigil)\n-x u:NON       retire yon antre\n-b             retire tout ACL yo\n-R             aplike sou tout sa ki nan yon dosye\nYon `+` parèt nan fen pèmisyon yo nan `ls -l` lè yon fichye gen yon ACL.',
    ['setfacl -m u:bandi:r rapport.txt', 'setfacl -m g:equipe:rw,u:ana:r notes.txt', 'setfacl -x u:bandi rapport.txt', 'setfacl -b rapport.txt']);
  doc('visudo', 'visudo [-c] [-f FICHIER]',
    "Ouvre /etc/sudoers, le fichier qui dit qui peut utiliser `sudo` et pour quelles commandes. À lancer avec sudo.\nUne ligne : QUI  MACHINE=(EN_TANT_QUE)  COMMANDES\n  ana     ALL=(ALL) ALL                        ana peut tout faire\n  %equipe ALL=(ALL) /usr/bin/systemctl         le groupe equipe ne peut lancer que systemctl\n  ana     ALL=(ALL) NOPASSWD: /usr/bin/apt     sans mot de passe\n-c vérifie la syntaxe. `sudo -l` montre ce que tu as le droit de faire.\nOn peut aussi déposer un fichier dans /etc/sudoers.d/.",
    'Louvri /etc/sudoers, fichye ki di kiyès ki ka sèvi ak `sudo` e pou ki kòmand. Lanse l ak sudo.\nYon liy: KIYÈS  MACHIN=(TANKOU_KIYÈS)  KÒMAND\n  ana     ALL=(ALL) ALL                        ana ka fè tout bagay\n  %equipe ALL=(ALL) /usr/bin/systemctl         gwoup equipe ka lanse systemctl sèlman\n  ana     ALL=(ALL) NOPASSWD: /usr/bin/apt     san modpas\n-c verifye sentaks la. `sudo -l` montre sa ou gen dwa fè.\nOu ka mete yon fichye nan /etc/sudoers.d/ tou.',
    ['sudo visudo', 'sudo visudo -c', 'sudo -l']);
  doc('chage', 'chage -l UTILISATEUR  |  chage [-M JOURS] [-m JOURS] [-W JOURS] [-E DATE] [-d DATE] UTILISATEUR',
    "Règle la durée de vie du mot de passe d'un compte.\n-l        affiche les réglages\n-M JOURS  durée maximale avant de devoir changer le mot de passe\n-m JOURS  délai minimal entre deux changements\n-W JOURS  jours d'avertissement avant l'expiration\n-E DATE   date d'expiration du compte (AAAA-MM-JJ, ou -1 pour jamais)\n-d 0      oblige à changer le mot de passe à la prochaine connexion\nLes valeurs se retrouvent dans /etc/shadow.",
    'Regle konbyen tan modpas yon kont ap dire.\n-l        afiche reglaj yo\n-M JOU    dire maksimòm anvan ou oblije chanje modpas la\n-m JOU    delè minimòm ant de chanjman\n-W JOU    jou avètisman anvan ekspirasyon\n-E DAT    dat ekspirasyon kont lan (AAAA-MM-JJ, oswa -1 pou jamè)\n-d 0      oblije chanje modpas la nan pwochen koneksyon an\nValè yo parèt nan /etc/shadow.',
    ['sudo chage -l etidyan', 'sudo chage -M 90 -W 14 bandi', 'sudo chage -E 2027-06-30 bandi']);
  doc('journalctl', 'journalctl [-u SERVICE] [-n N] [-r] [-k] [-p NIVEAU] [-f]',
    "Affiche le journal du système (systemd).\n-u SERVICE  seulement les messages d'un service (ssh, nginx, cron…)\n-n N        les N dernières lignes\n-r          les plus récentes d'abord\n-k          messages du noyau\n-p err      seulement les erreurs\n-f          suit le journal (ici : affiche les dernières lignes)\nLes mêmes messages sont dans /var/log/syslog, /var/log/auth.log et /var/log/kern.log.",
    'Afiche jounal sistèm nan (systemd).\n-u SÈVIS    sèlman mesaj yon sèvis (ssh, nginx, cron…)\n-n N        N dènye liy yo\n-r          pi resan yo anvan\n-k          mesaj nwayo a\n-p err      sèlman erè yo\n-f          swiv jounal la (isit la: afiche dènye liy yo)\nMenm mesaj yo nan /var/log/syslog, /var/log/auth.log ak /var/log/kern.log.',
    ['journalctl -u ssh', 'journalctl -n 5', 'journalctl -p err', 'sudo grep "Failed password" /var/log/auth.log']);
  doc('who', 'who [-H] [-q] [-b]', 'Montre qui est connecté, sur quel terminal, depuis quand et depuis quelle adresse.\n-H ajoute les titres, -q compte les utilisateurs, -b donne l\'heure du démarrage.',
    'Montre kiyès ki konekte, sou ki tèminal, depi kilè e depi ki adrès.\n-H ajoute tit yo, -q konte itilizatè yo, -b bay lè sistèm nan te demare.', ['who', 'who -H', 'who am i']);
  doc('w', 'w', 'Comme `who`, avec en plus la charge du système et ce que fait chaque personne.', 'Tankou `who`, ak chay sistèm nan e sa chak moun ap fè anplis.', ['w']);
  doc('users', 'users', 'Affiche sur une ligne le nom des utilisateurs connectés.', 'Afiche sou yon liy non itilizatè ki konekte yo.', ['users']);
  doc('last', 'last [-n N] [UTILISATEUR]', "Affiche l'historique des connexions et des démarrages, les plus récents d'abord.", 'Afiche istwa koneksyon ak demaraj yo, pi resan yo anvan.', ['last', 'last -n 3', 'last bandi']);
  doc('lastb', 'lastb', 'Affiche les tentatives de connexion ratées. Réservé à root.', 'Afiche tantativ koneksyon ki echwe yo. Se root sèlman.', ['sudo lastb']);
  doc('lastlog', 'lastlog [-u UTILISATEUR]', 'Affiche la dernière connexion de chaque compte.', 'Afiche dènye koneksyon chak kont.', ['lastlog', 'lastlog -u etidyan']);
  doc('logrotate', 'logrotate [-f] [-d] [-v] FICHIER_DE_CONFIGURATION',
    "Fait tourner les journaux : syslog devient syslog.1, l'ancien syslog.1 devient syslog.2, et un fichier vide est recréé.\n-f force la rotation tout de suite, -d montre ce qui serait fait sans rien changer, -v détaille.\nLa configuration est dans /etc/logrotate.conf (`rotate 4` = garder 4 anciens fichiers).",
    'Fè jounal yo vire: syslog vin syslog.1, ansyen syslog.1 vin syslog.2, epi yon fichye vid rekreye.\n-f fòse wotasyon an touswit, -d montre sa ki t ap fèt san chanje anyen, -v bay detay.\nKonfigirasyon an nan /etc/logrotate.conf (`rotate 4` = kenbe 4 ansyen fichye).',
    ['sudo logrotate -f /etc/logrotate.conf', 'logrotate -d /etc/logrotate.conf']);
  CATS.push([{ fr: 'Administration avancée', kr: 'Administrasyon avanse' }, 'getfacl setfacl visudo chage journalctl who w last lastb lastlog logrotate']);
})(typeof globalThis !== 'undefined' ? globalThis : this);
