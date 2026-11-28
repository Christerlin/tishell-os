/* TiShell — administrasyon sistèm (similasyon): lyen, pwosesis, sèvis, itilizatè, disk, pakè… (charge apre commands.js) */
(function (G) {
  'use strict';
  const K = G.TiShell;
  const U = K.util;
  const C = K.commands;
  const { getopts, optErr, readText, tr, dim, human, strftime, doc, ndoc, wrapHelp, E, pj, look, unlinkErr, CATS, T } = K.cmdutil;
  const { NET, resolve, isIp, lanIp, rtts, hash } = K.netutil;

  Object.assign(T, {
    sim: { fr: '(Simulation : rien ne change réellement sur ton appareil.)', kr: '(Similasyon: anyen pa chanje toutbon sou aparèy ou.)' },
    top: { fr: '(Un vrai `top` se met à jour en continu et se quitte avec q. Ici : une seule photo.)', kr: '(Yon vrè `top` mete tèt li ajou san rete epi ou soti ak q. Isit la: yon sèl foto.)' },
    passwd: { fr: '(Simulation : aucun mot de passe n\'est demandé ni enregistré.)', kr: '(Similasyon: pa gen okenn modpas ki mande ni ki anrejistre.)' },
    bash: { fr: '(Tu es déjà dans bash. Pour lancer un script : `bash script.sh`.)', kr: '(Ou deja nan bash. Pou lanse yon script: `bash script.sh`.)' },
    shell9: { fr: '(Ce terminal est ton shell : il ne peut pas être tué ici.)', kr: '(Tèminal sa a se shell ou: ou pa ka touye l isit la.)' },
    down: { fr: '(Simulation : le système ne s\'arrête pas vraiment.)', kr: '(Similasyon: sistèm nan pa etenn toutbon.)' },
    fdisk: { fr: '(Simulation : le partitionnement n\'est pas disponible. `sudo fdisk -l` affiche les partitions.)', kr: '(Similasyon: patisyonman pa disponib. `sudo fdisk -l` montre patisyon yo.)' },
    adduser: { fr: '(Compte créé sans mot de passe. Pour en définir un : `sudo passwd {u}`.)', kr: '(Kont lan kreye san modpas. Pou mete youn: `sudo passwd {u}`.)' },
  });
  const note = (ctx, key, vars) => ctx.err(dim(tr(T[key]).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k]) || m)));
  const needRoot = (ctx, msg) => { if (ctx.user === 'root') return false; ctx.err(msg); return true; };

  /* ================================================================== */
  /* Lyen: ln, readlink                                                  */
  /* ================================================================== */
  C.ln = function (ctx) {
    const g = getopts(ctx.args, { flags: 'sfvn', long: { symbolic: 's', force: 'f' } });
    if (optErr(ctx, g)) return 1;
    const a = g.rest, fs = ctx.fs, user = ctx.user;
    if (!a.length) { ctx.err('ln: missing file operand'); return 1; }
    const target = a[0];
    let dest = a.length > 1 ? a[1] : U.basename(target);
    if (a.length > 2) { ctx.err(`ln: target '${a[a.length - 1]}' is not a directory`); return 1; }
    const what = g.o.s ? 'symbolic link' : 'hard link';
    let dAbs = ctx.abs(dest);
    const dl = fs.lookup(dAbs, user);
    if (dl.n && dl.n.t === 'd') { dAbs = U.join(dAbs, U.basename(target)); dest = pj(dest, U.basename(target)); }
    const pr = fs.lookupParent(dAbs, user);
    if (pr.e) { ctx.err(`ln: failed to create ${what} '${dest}': ${E(pr.e)}`); return 1; }
    if (pr.p.c[pr.name]) {
      if (!g.o.f) { ctx.err(`ln: failed to create ${what} '${dest}': File exists`); return 1; }
      if (pr.p.c[pr.name].t === 'd') { ctx.err(`ln: '${dest}': cannot overwrite directory`); return 1; }
    }
    if (!fs.can(pr.p, user, 'w')) { ctx.err(`ln: failed to create ${what} '${dest}': Permission denied`); return 1; }
    if (g.o.s) pr.p.c[pr.name] = K.L(target, user); // un lien symbolique peut pointer vers n'importe quoi, même inexistant
    else {
      const sl = look(ctx, target);
      if (sl.e) { ctx.err(`ln: failed to access '${target}': ${E(sl.e)}`); return 1; }
      if (sl.n.t === 'd') { ctx.err(`ln: ${target}: hard link not allowed for directory`); return 1; }
      pr.p.c[pr.name] = sl.n; // le même fichier sous un deuxième nom
    }
    pr.p.mt = Date.now();
    if (g.o.v) ctx.out(`'${dest}' ${g.o.s ? '->' : '=>'} '${target}'\n`);
    return 0;
  };

  C.readlink = function (ctx) {
    const files = ctx.args.filter((x) => x[0] !== '-');
    if (!files.length) { ctx.err('readlink: missing operand'); return 1; }
    let rc = 0;
    files.forEach((f) => { const lk = ctx.fs.lookup(ctx.abs(f), ctx.user, true); if (lk.n && lk.n.t === 'l') ctx.out(lk.n.to + '\n'); else rc = 1; });
    return rc;
  };

  /* ================================================================== */
  /* Dwa: umask, chgrp                                                   */
  /* ================================================================== */
  C.umask = function (ctx) {
    const a = ctx.args.filter((x) => x !== '-S'), sh = ctx.sh;
    if (!a.length) {
      if (ctx.args.includes('-S')) {
        const m = 0o777 & ~sh.umask, bits = (v) => (v & 4 ? 'r' : '') + (v & 2 ? 'w' : '') + (v & 1 ? 'x' : '');
        ctx.out(`u=${bits(m >> 6)},g=${bits((m >> 3) & 7)},o=${bits(m & 7)}\n`);
      } else ctx.out(sh.umask.toString(8).padStart(4, '0') + '\n');
      return 0;
    }
    if (!/^[0-7]{1,4}$/.test(a[0])) { ctx.err(`bash: umask: ${a[0]}: octal number out of range`); return 1; }
    sh.umask = parseInt(a[0], 8) & 0o777;
    ctx.fs.umask = sh.umask;
    return 0;
  };
  C.umask.builtin = true;

  C.chgrp = function (ctx) {
    const g = getopts(ctx.args, { flags: 'Rvf', long: { recursive: 'R' } });
    if (optErr(ctx, g)) return 1;
    const a = g.rest;
    if (!a.length) { ctx.err('chgrp: missing operand'); return 1; }
    if (a.length === 1) { ctx.err(`chgrp: missing operand after '${a[0]}'`); return 1; }
    const grp = a.shift();
    if (!(grp in K.GIDS)) { ctx.err(`chgrp: invalid group: '${grp}'`); return 1; }
    let rc = 0;
    const apply = (n, disp) => {
      if (n.t === 'l') return;
      const mine = ctx.user === 'root' || (n.o === ctx.user && K.USERS[ctx.user].groups.includes(grp));
      if (!mine) { ctx.err(`chgrp: changing group of '${disp}': Operation not permitted`); rc = 1; } else n.g = grp;
      if (g.o.R && n.t === 'd') Object.keys(n.c).forEach((k) => apply(n.c[k], pj(disp, k)));
    };
    for (const f of a) { const lk = look(ctx, f); if (lk.e) { ctx.err(`chgrp: cannot access '${f}': ${E(lk.e)}`); rc = 1; } else apply(lk.n, f); }
    return rc;
  };

  /* ================================================================== */
  /* bash / sh                                                           */
  /* ================================================================== */
  C.bash = function (ctx) {
    const a = ctx.args;
    if (!a.length) { note(ctx, 'bash'); return 0; }
    if (a[0] === '-c') {
      if (a[1] === undefined) { ctx.err(`${ctx.name}: -c: option requires an argument`); return 2; }
      return ctx.sh.runScript(a[1], [ctx.name].concat(a.slice(2)), ctx.stdin, ctx.o);
    }
    if (a[0] === '--version') { ctx.out('GNU bash, version 5.2.15(1)-release (x86_64-pc-linux-gnu)\n'); return 0; }
    const lk = look(ctx, a[0]);
    if (lk.e) { ctx.err(`${ctx.name}: ${a[0]}: ${E(lk.e)}`); return 127; }
    if (lk.n.t !== 'f') { ctx.err(`${ctx.name}: ${a[0]}: Is a directory`); return 126; }
    if (!ctx.fs.can(lk.n, ctx.user, 'r')) { ctx.err(`${ctx.name}: ${a[0]}: Permission denied`); return 126; }
    return ctx.sh.runScript(lk.n.s, a, ctx.stdin, ctx.o); // pas besoin du droit x : c'est bash qui lit le fichier
  };
  C.sh = function (ctx) { return C.bash(ctx); };

  /* ================================================================== */
  /* Pwosesis ak sèvis                                                   */
  /* ================================================================== */
  const SERVICES = {
    ssh: { desc: 'OpenBSD Secure Shell server', bin: 'sshd', procs: [['root', 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', 212]] },
    nginx: { desc: 'A high performance web server and a reverse proxy server', bin: 'nginx', procs: [['root', 'nginx: master process /usr/sbin/nginx', 400], ['www-data', 'nginx: worker process', 401]] },
    cron: { desc: 'Regular background program processing daemon', bin: 'cron', procs: [['root', '/usr/sbin/cron -f', 236]] },
    cups: { desc: 'CUPS Scheduler', bin: 'cupsd', procs: [['root', '/usr/sbin/cupsd -l', 388]] },
  };
  const svcName = (n) => { const x = String(n || '').replace(/\.service$/, ''); return { sshd: 'ssh', cupsd: 'cups', crond: 'cron' }[x] || x; };

  function startSvc(sh, s, boot) {
    SERVICES[s].procs.forEach(([user, cmd, pid]) => sh.procs.push({ pid: boot ? pid : sh.pidSeq++, user, tty: '?', cmd, stat: 'Ss', svc: s }));
  }
  function procs(sh) {
    if (!sh.procs) {
      sh.procs = [
        { pid: 1, user: 'root', tty: '?', cmd: '/sbin/init', stat: 'Ss' },
        { pid: 190, user: 'root', tty: '?', cmd: '/lib/systemd/systemd-resolved', stat: 'Ss' },
        { pid: 1337, user: 'etidyan', tty: 'pts/0', cmd: '-bash', stat: 'Ss', shell: true },
      ];
      Object.keys(SERVICES).forEach((s) => { if (sh.services[s] !== false) startSvc(sh, s, true); });
    }
    return sh.procs;
  }
  function setSvc(sh, s, on) {
    procs(sh);
    sh.procs = sh.procs.filter((p) => p.svc !== s);
    sh.services[s] = !!on;
    if (on) startSvc(sh, s, false);
  }
  const pname = (p) => U.basename(p.cmd.replace(/^-/, '').split(/[ :]/)[0]);

  // Tâches de fond : `cmd &`. Seul `sleep` reste « en cours » ; toute autre commande se termine aussitôt.
  K.jobs = {
    start(sh, item) {
      const text = item.pipe.map((c) => c.words.map((w) => w.parts.map((p) => (p.q === 'n' ? p.s : p.q === 'c' ? `$(${p.s})` : `"${p.s}"`)).join('')).join(' ')).join(' | ');
      const pid = sh.pidSeq++, id = sh.jobs.reduce((m, j) => Math.max(m, j.id), 0) + 1;
      sh.emit(`[${id}] ${pid}\n`);
      if (item.pipe.length === 1 && /^sleep\b/.test(text)) {
        procs(sh).push({ pid, user: sh.user, tty: 'pts/0', cmd: text, stat: 'S', job: id });
        sh.jobs.push({ id, pid, cmd: text });
        return 0;
      }
      const code = sh.runPipe(item.pipe);
      sh.emit(`[${id}]+  ${code ? `Exit ${code}` : 'Done'}                    ${text}\n`);
      return code;
    },
  };

  C.jobs = function (ctx) { ctx.sh.jobs.forEach((j, i, a) => ctx.out(`[${j.id}]${i === a.length - 1 ? '+' : i === a.length - 2 ? '-' : ' '}  Running                 ${j.cmd} &\n`)); return 0; };
  C.jobs.builtin = true;
  const pickJob = (ctx, spec) => {
    const jobs = ctx.sh.jobs;
    if (!jobs.length) { ctx.err(`bash: ${ctx.name}: current: no such job`); return null; }
    if (spec === undefined) return jobs[jobs.length - 1];
    const j = jobs.find((x) => x.id === +String(spec).replace(/^%/, ''));
    if (!j) ctx.err(`bash: ${ctx.name}: ${spec}: no such job`);
    return j || null;
  };
  const endJob = (sh, j) => { sh.jobs = sh.jobs.filter((x) => x !== j); sh.procs = procs(sh).filter((p) => p.pid !== j.pid); };
  C.fg = function (ctx) {
    const j = pickJob(ctx, ctx.args[0]);
    if (!j) return 1;
    ctx.out(j.cmd + '\n'); // au premier plan, la commande va jusqu'au bout
    endJob(ctx.sh, j);
    return 0;
  };
  C.fg.builtin = true;
  C.bg = function (ctx) { const j = pickJob(ctx, ctx.args[0]); if (!j) return 1; ctx.err(`bash: bg: job ${j.id} already in background`); return 0; };
  C.bg.builtin = true;

  const SIGS = ['HUP', 'INT', 'QUIT', 'ILL', 'TRAP', 'ABRT', 'BUS', 'FPE', 'KILL', 'USR1', 'SEGV', 'USR2', 'PIPE', 'ALRM', 'TERM', 'STKFLT', 'CHLD', 'CONT', 'STOP', 'TSTP'];
  // → null si le signal est parti, sinon le message d'erreur
  function signal(ctx, p, sig) {
    const sh = ctx.sh;
    if (ctx.user !== 'root' && p.user !== ctx.user) return 'Operation not permitted';
    if (sig === 0 || sig === 18) return null;
    if (p.pid === 1) return null;                       // init ignore les signaux
    if (p.shell) { if (sig === 9) note(ctx, 'shell9'); return null; } // bash ignore TERM
    if (p.job) {
      const j = sh.jobs.find((x) => x.pid === p.pid);
      if (j) { ctx.out(`[${j.id}]+  ${sig === 9 ? 'Killed' : 'Terminated'}              ${j.cmd}\n`); endJob(sh, j); }
      return null;
    }
    if (p.svc) { setSvc(sh, p.svc, false); return null; }
    sh.procs = sh.procs.filter((x) => x !== p);
    return null;
  }
  function parseSig(args) {
    let sig = 15;
    const rest = [];
    for (let i = 0; i < args.length; i++) {
      const x = args[i];
      if (x === '-s' || x === '-n') { const v = String(args[++i] || '').replace(/^SIG/, ''); sig = /^\d+$/.test(v) ? +v : SIGS.indexOf(v.toUpperCase()) + 1; }
      else if (/^-\d+$/.test(x)) sig = +x.slice(1);
      else if (/^-[A-Za-z]+\d*$/.test(x) && SIGS.includes(x.slice(1).replace(/^SIG/, '').toUpperCase())) sig = SIGS.indexOf(x.slice(1).replace(/^SIG/, '').toUpperCase()) + 1;
      else rest.push(x);
    }
    return { sig, rest };
  }

  C.kill = function (ctx) {
    if (ctx.args[0] === '-l' || ctx.args[0] === '-L') { ctx.out(SIGS.map((s, i) => `${String(i + 1).padStart(2)}) SIG${s}`).join('\t').replace(/((?:[^\t]*\t){4}[^\t]*)\t/g, '$1\n') + '\n'); return 0; }
    const { sig, rest } = parseSig(ctx.args);
    if (!rest.length || sig < 0) { ctx.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]'); return 2; }
    let rc = 0;
    for (const t of rest) {
      let p;
      if (t[0] === '%') { const j = ctx.sh.jobs.find((x) => x.id === +t.slice(1)); if (!j) { ctx.err(`bash: kill: ${t}: no such job`); rc = 1; continue; } p = procs(ctx.sh).find((x) => x.pid === j.pid); }
      else if (!/^\d+$/.test(t)) { ctx.err(`bash: kill: ${t}: arguments must be process or job IDs`); rc = 1; continue; }
      else p = procs(ctx.sh).find((x) => x.pid === +t);
      if (!p) { ctx.err(`bash: kill: (${t}) - No such process`); rc = 1; continue; }
      const e = signal(ctx, p, sig);
      if (e) { ctx.err(`bash: kill: (${t}) - ${e}`); rc = 1; }
    }
    return rc;
  };
  C.kill.builtin = true;

  function killByName(killall) {
    return function (ctx) {
      const { sig, rest } = parseSig(ctx.args);
      if (!rest.length) { ctx.err(killall ? 'Usage: killall [OPTION]... [--] NAME...' : 'pkill: no matching criteria specified'); return 2; }
      let rc = 0;
      for (const name of rest) {
        const list = procs(ctx.sh).filter((p) => (killall ? pname(p) === name : pname(p).includes(name)));
        if (!list.length) { if (killall) ctx.err(`${name}: no process found`); rc = 1; continue; }
        list.forEach((p) => { const e = signal(ctx, p, sig); if (e) { ctx.err(`${ctx.name}${killall ? `: ${name}(${p.pid})` : `: killing pid ${p.pid} failed`}: ${e}`); rc = 1; } });
      }
      return rc;
    };
  }
  C.killall = killByName(true);
  C.pkill = killByName(false);

  C.pgrep = function (ctx) {
    const g = getopts(ctx.args, { flags: 'lafx', val: 'u' });
    if (optErr(ctx, g)) return 2;
    if (!g.rest.length && g.o.u === undefined) { ctx.err('pgrep: no matching criteria specified'); return 2; }
    const list = procs(ctx.sh).filter((p) => (g.o.u === undefined || p.user === g.o.u) && (!g.rest.length || (g.o.f ? p.cmd : pname(p)).includes(g.rest[0])));
    list.forEach((p) => ctx.out(p.pid + (g.o.a ? ' ' + p.cmd : g.o.l ? ' ' + pname(p) : '') + '\n'));
    return list.length ? 0 : 1;
  };

  const pstat = (p) => { const h = hash(String(p.pid)); return { vsz: 4000 + (h % 160000), rss: 900 + (h % 11000), mem: ((h % 14) / 10).toFixed(1) }; };

  C.ps = function (ctx) {
    const a = ctx.args.join(' '), sh = ctx.sh;
    const self = { pid: sh.pidSeq++, user: ctx.user, tty: 'pts/0', cmd: ('ps ' + a).trim(), stat: 'R+' };
    const all = procs(sh).concat([self]);
    const ef = /(^|\s)-\w*f/.test(a), bsdU = /(^|\s)[a-z]*u[a-z]*(\s|$)/.test(a) && !/(^|\s)-u/.test(a), every = /(^|\s)-?[a-zA-Z]*[aeAx]/.test(a);
    const list = every || ef ? all : all.filter((p) => p.tty === 'pts/0');
    if (ef) {
      ctx.out('UID          PID    PPID  C STIME TTY          TIME CMD\n');
      list.forEach((p) => ctx.out(`${p.user.padEnd(8)} ${String(p.pid).padStart(7)} ${String(p.pid === 1 ? 0 : p.tty === 'pts/0' && !p.shell ? 1337 : 1).padStart(7)}  0 ${p === self ? strftime('%R', new Date()) : '08:00'} ${p.tty.padEnd(8)} 00:00:0${p.pid === 1 ? 1 : 0} ${p.cmd}\n`));
    } else if (bsdU) {
      ctx.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\n');
      list.forEach((p) => { const s = pstat(p); ctx.out(`${p.user.padEnd(8)} ${String(p.pid).padStart(7)}  0.0 ${s.mem.padStart(4)} ${String(s.vsz).padStart(6)} ${String(s.rss).padStart(5)} ${p.tty.padEnd(8)} ${p.stat.padEnd(4)} ${p === self ? strftime('%R', new Date()) : '08:00'}   0:0${p.pid === 1 ? 1 : 0} ${p.cmd}\n`); });
    } else {
      ctx.out('    PID TTY          TIME CMD\n');
      list.forEach((p) => ctx.out(`${String(p.pid).padStart(7)} ${p.tty.padEnd(8)} 00:00:0${p.pid === 1 ? 1 : 0} ${every ? p.cmd : pname(p)}\n`));
    }
    return 0;
  };

  C.top = function (ctx) {
    const list = procs(ctx.sh).concat([{ pid: ctx.sh.pidSeq++, user: ctx.user, tty: 'pts/0', cmd: 'top', stat: 'R' }]);
    ctx.out(`top - ${strftime('%T', new Date())} up 3 days,  2:14,  1 user,  load average: 0.08, 0.03, 0.01\n` +
      `Tasks: ${String(list.length).padStart(3)} total,   1 running, ${String(list.length - 1).padStart(3)} sleeping,   0 stopped,   0 zombie\n` +
      '%Cpu(s):  1.3 us,  0.7 sy,  0.0 ni, 97.8 id,  0.2 wa,  0.0 hi,  0.0 si,  0.0 st\n' +
      'MiB Mem :   1988.0 total,   1126.0 free,    402.6 used,    459.4 buff/cache\n' +
      'MiB Swap:   1024.0 total,   1024.0 free,      0.0 used.   1576.0 avail Mem\n\n' +
      '    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND\n');
    list.slice().sort((x, y) => (y.cmd === 'top') - (x.cmd === 'top') || x.pid - y.pid).forEach((p) => {
      const s = pstat(p);
      ctx.out(`${String(p.pid).padStart(7)} ${p.user.padEnd(8)}  20   0 ${String(s.vsz).padStart(7)} ${String(s.rss).padStart(6)} ${String(Math.round(s.rss * 0.7)).padStart(6)} ${p.cmd === 'top' ? 'R' : 'S'}   ${p.cmd === 'top' ? '0.3' : '0.0'}   ${s.mem.padStart(3)}   0:00.0${p.pid % 10} ${pname(p)}\n`);
    });
    if (ctx.tty) note(ctx, 'top');
    return 0;
  };

  C.pstree = function (ctx) {
    const sh = ctx.sh, kids = [];
    const seen = new Set();
    procs(sh).forEach((p) => {
      if (p.pid === 1 || p.shell || p.job) return;
      const n = pname(p).replace(/:$/, '');
      if (seen.has(n)) return;
      seen.add(n);
      kids.push(n === 'nginx' ? 'nginx───nginx' : n === 'sshd' ? 'sshd' : n);
    });
    const mine = ['pstree'].concat(sh.jobs.map((j) => j.cmd.split(' ')[0]));
    kids.push('login───bash' + (mine.length === 1 ? '───pstree' : '─┬─' + mine.join('\n' + ' '.repeat(22) + '├─').replace(/├─([^├]*)$/, '└─$1')));
    kids.sort();
    kids.forEach((k, i) => ctx.out((i === 0 ? 'systemd─' + (kids.length > 1 ? '┬' : '─') : '        ' + (i === kids.length - 1 ? '└' : '├')) + '─' + k.split('\n').join('\n') + '\n'));
    return 0;
  };

  const passThrough = (skipVal) => function (ctx) {
    const a = ctx.args.slice();
    while (a.length && a[0][0] === '-') { const x = a.shift(); if (skipVal && x === '-n') a.shift(); }
    if (!a.length) { if (ctx.name === 'nice') { ctx.out('0\n'); return 0; } ctx.err(`${ctx.name}: missing operand`); return 125; }
    return ctx.sh.invoke(a, ctx.stdin, ctx.tty, ctx.o);
  };
  C.nice = passThrough(true);
  C.nohup = passThrough(false);

  function svcStatus(ctx, s) {
    const on = ctx.sh.services[s] !== false, d = SERVICES[s];
    const main = procs(ctx.sh).find((p) => p.svc === s);
    ctx.out(`${on ? '●' : '○'} ${s}.service - ${d.desc}\n     Loaded: loaded (${K.unitPath ? K.unitPath(s) : `/lib/systemd/system/${s}.service`}; ${!K.unitEnabled || K.unitEnabled(ctx.sh, s) ? 'enabled' : 'disabled'}; preset: enabled)\n` +
      (on && !d.procs.length ? `     Active: active (exited) since ${strftime('%a %F', new Date())} 08:00:01 ${strftime('%Z', new Date())}\n` : on ? `     Active: active (running) since ${strftime('%a %F', new Date())} 08:00:01 ${strftime('%Z', new Date())}\n   Main PID: ${main ? main.pid : '?'} (${d.bin})\n      Tasks: ${d.procs.length} (limit: 2316)\n     Memory: ${(1.2 + (hash(s) % 60) / 10).toFixed(1)}M\n     CGroup: /system.slice/${s}.service\n`
        : '     Active: inactive (dead)\n'));
    return on ? 0 : 3;
  }
  function svcAction(ctx, s, act, viaService) {
    if (!SERVICES[s]) { ctx.err(viaService ? `${s}: unrecognized service` : `Unit ${s}.service could not be found.`); return viaService ? 1 : 5; }
    if (act === 'status') return svcStatus(ctx, s);
    if (act === 'is-active') { const on = ctx.sh.services[s] !== false; ctx.out((on ? 'active' : 'inactive') + '\n'); return on ? 0 : 3; }
    if (act === 'is-enabled') { ctx.out('enabled\n'); return 0; }
    if (!/^(start|stop|restart|reload|enable|disable)$/.test(act)) { ctx.err(viaService ? `Usage: /etc/init.d/${s} {start|stop|status|restart|reload}` : `Unknown command verb ${act}.`); return 1; }
    if (ctx.user !== 'root') { ctx.err(`Failed to ${act} ${s}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${s}.service' for details.`); return 1; }
    if (act === 'stop') setSvc(ctx.sh, s, false);
    else if (act === 'start') { if (ctx.sh.services[s] === false) setSvc(ctx.sh, s, true); }
    else if (act === 'restart') setSvc(ctx.sh, s, true);
    else if (act === 'enable' || act === 'disable') ctx.err(`Synchronizing state of ${s}.service with SysV service script with /lib/systemd/systemd-sysv-install.`);
    return 0;
  }
  C.systemctl = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-'), act = a[0];
    if (!act || act === 'list-units' || act === 'list-unit-files') {
      ctx.out('  UNIT            LOAD   ACTIVE   SUB     DESCRIPTION\n');
      Object.keys(SERVICES).sort().forEach((s) => { const on = ctx.sh.services[s] !== false; ctx.out(`${on ? ' ' : '○'} ${(s + '.service').padEnd(15)} loaded ${(on ? 'active' : 'inactive').padEnd(8)} ${(on ? 'running' : 'dead').padEnd(7)} ${SERVICES[s].desc}\n`); });
      return 0;
    }
    if (/^(reboot|poweroff|halt)$/.test(act)) return C.shutdown(Object.assign({}, ctx, { name: act, args: [] }));
    if (a.length < 2) { ctx.err(/^(start|stop|restart|reload|enable|disable|status|is-active|is-enabled)$/.test(act) ? 'Too few arguments.' : `Unknown command verb ${act}.`); return 1; }
    let rc = 0;
    a.slice(1).forEach((u) => { rc = svcAction(ctx, svcName(u), act, false) || rc; });
    return rc;
  };
  C.service = function (ctx) {
    const a = ctx.args;
    if (a[0] === '--status-all') { Object.keys(SERVICES).sort().forEach((s) => ctx.out(` [ ${ctx.sh.services[s] !== false ? '+' : '-'} ]  ${s}\n`)); return 0; }
    if (a.length < 2) { ctx.err('Usage: service < option > | --status-all | [ service_name [ command | --full-restart ] ]'); return 1; }
    return svcAction(ctx, svcName(a[0]), a[1], true);
  };

  C.shutdown = function (ctx) {
    const me = U.basename(ctx.name);
    if (needRoot(ctx, `${me}: must be superuser.`)) return 1;
    if (ctx.args.includes('-c')) { ctx.out('Shutdown cancelled.\n'); return 0; }
    const what = me === 'reboot' || ctx.args.includes('-r') ? 'reboot' : me === 'halt' ? 'halt' : 'poweroff';
    ctx.out(`\nBroadcast message from root@tishell on pts/0 (${strftime('%a %F %T %Z', new Date())}):\n\nThe system will ${what === 'reboot' ? 'reboot' : what === 'halt' ? 'halt' : 'power off'} now!\n\n`);
    note(ctx, 'down');
    return 0;
  };
  C.reboot = function (ctx) { return C.shutdown(ctx); };
  C.halt = function (ctx) { return C.shutdown(ctx); };
  C.poweroff = function (ctx) { return C.shutdown(ctx); };
  C.runlevel = function (ctx) { ctx.out('N 5\n'); return 0; };

  /* ================================================================== */
  /* Itilizatè ak gwoup                                                  */
  /* ================================================================== */
  const SYSTEM_USERS = ['root', 'etidyan', 'bandi', 'www-data'];
  const validName = (n) => /^[a-z_][a-z0-9_-]{0,31}$/.test(n);
  const nextId = (table, min) => Math.max(min - 1, ...Object.values(table).map((v) => (typeof v === 'number' ? v : v.uid)).filter((v) => v < 60000)) + 1;

  // Réécrit /etc/passwd, /etc/group, /etc/shadow, /etc/gshadow et mémorise les comptes dans la session
  function syncAccounts(sh) {
    const fs = sh.fs, users = K.USERS, gids = K.GIDS;
    // Ordre de création, comme dans un vrai /etc/passwd : les nouveaux comptes s'ajoutent à la fin
    const names = Object.keys(users), groups = Object.keys(gids);
    const members = (g) => names.filter((u) => users[u].groups.includes(g) && users[u].groups[0] !== g);
    const put = (path, text) => { const n = fs.get(path); if (n && n.t === 'f') { n.s = text; n.mt = Date.now(); } };
    put('/etc/passwd', names.map((n) => `${n}:x:${users[n].uid}:${users[n].gid}:${users[n].gecos || n}:${users[n].home}:${users[n].shell}`).join('\n') + '\n');
    put('/etc/group', groups.map((g) => `${g}:x:${gids[g]}:${members(g).join(',')}`).join('\n') + '\n');
    put('/etc/shadow', names.map((n) => `${n}:${n === 'root' ? '*' : users[n].pw || n === 'etidyan' ? '$6$tishell$' + U.hex(U.rng(hash(n)), 22) : '!'}:${K.shadowAge ? K.shadowAge(users[n]) : '19000:0:99999:7:::'}`).join('\n') + '\n');
    put('/etc/gshadow', groups.map((g) => `${g}:!::${members(g).join(',')}`).join('\n') + '\n');
    sh.accounts = { users: JSON.parse(JSON.stringify(users)), gids: JSON.parse(JSON.stringify(gids)) };
  }

  function createUser(ctx, name, o) {
    const sh = ctx.sh, fs = sh.fs;
    const extra = o.G ? o.G.split(',').filter(Boolean) : [];
    const badGroup = extra.concat(o.g ? [o.g] : []).find((g) => !(g in K.GIDS));
    if (badGroup) return `useradd: group '${badGroup}' does not exist`;
    const uid = o.u !== undefined ? +o.u : nextId(K.USERS, 1002);
    let primary = o.g;
    if (!primary) { primary = name; if (!(name in K.GIDS)) K.GIDS[name] = uid; }
    const home = o.d || '/home/' + name;
    K.USERS[name] = { uid, gid: K.GIDS[primary], groups: [primary].concat(extra.filter((g) => g !== primary)), home, shell: o.s || '/bin/bash' };
    if (o.c) K.USERS[name].gecos = o.c;
    if (o.m && !fs.get(home)) {
      const skel = fs.get('/etc/skel');
      fs.forcePut(home, skel && skel.t === 'd' ? K.VFS.clone(skel, name) : K.D(name, 0o755, {}), 'root');
      const h = fs.get(home); h.o = name; h.g = primary; h.m = 0o755;
    }
    syncAccounts(sh);
    return null;
  }

  C.useradd = function (ctx) {
    const g = getopts(ctx.args, { flags: 'mMrN', val: 'gGsdcu', long: { 'create-home': 'm', gid: 'g', groups: 'G', shell: 's', 'home-dir': 'd', comment: 'c', uid: 'u' } });
    if (optErr(ctx, g)) return 2;
    const name = g.rest[0];
    if (!name) { ctx.err('Usage: useradd [options] LOGIN'); return 2; }
    if (needRoot(ctx, 'useradd: Permission denied.\nuseradd: cannot lock /etc/passwd; try again later.')) return 1;
    if (!validName(name)) { ctx.err(`useradd: invalid user name '${name}': use --badname to ignore`); return 3; }
    if (K.USERS[name]) { ctx.err(`useradd: user '${name}' already exists`); return 9; }
    const e = createUser(ctx, name, g.o);
    if (e) { ctx.err(e); return 6; }
    return 0;
  };

  C.adduser = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-');
    if (!a.length) { ctx.err('adduser: Only one or two names allowed.'); return 1; }
    if (needRoot(ctx, 'adduser: Only root may add a user or group to the system.')) return 1;
    if (a.length === 2) { // adduser UTILISATEUR GROUPE
      if (!K.USERS[a[0]]) { ctx.err(`adduser: The user \`${a[0]}' does not exist.`); return 1; }
      if (!(a[1] in K.GIDS)) { ctx.err(`adduser: The group \`${a[1]}' does not exist.`); return 1; }
      ctx.out(`Adding user \`${a[0]}' to group \`${a[1]}' ...\nDone.\n`);
      if (!K.USERS[a[0]].groups.includes(a[1])) K.USERS[a[0]].groups.push(a[1]);
      syncAccounts(ctx.sh);
      return 0;
    }
    const name = a[0];
    if (!validName(name)) { ctx.err('adduser: Please enter a username matching the regular expression configured\nvia the NAME_REGEX configuration variable.'); return 1; }
    if (K.USERS[name]) { ctx.err(`adduser: The user \`${name}' already exists.`); return 1; }
    const uid = nextId(K.USERS, 1002);
    ctx.out(`Adding user \`${name}' ...\nAdding new group \`${name}' (${uid}) ...\nAdding new user \`${name}' (${uid}) with group \`${name} (${uid})' ...\nCreating home directory \`/home/${name}' ...\nCopying files from \`/etc/skel' ...\n`);
    createUser(ctx, name, { m: true });
    note(ctx, 'adduser', { u: name });
    return 0;
  };

  C.userdel = function (ctx) {
    const g = getopts(ctx.args, { flags: 'rf', long: { remove: 'r', force: 'f' } });
    if (optErr(ctx, g)) return 2;
    const name = g.rest[0];
    if (!name) { ctx.err('Usage: userdel [options] LOGIN'); return 2; }
    if (needRoot(ctx, 'userdel: Permission denied.\nuserdel: cannot lock /etc/passwd; try again later.')) return 1;
    const u = K.USERS[name];
    if (!u) { ctx.err(`userdel: user '${name}' does not exist`); return 6; }
    if (SYSTEM_USERS.includes(name)) { ctx.err(`userdel: user ${name} is currently used by process ${name === 'root' ? 1 : 1337}`); return 8; }
    delete K.USERS[name];
    if (name in K.GIDS && !Object.values(K.USERS).some((x) => x.groups.includes(name))) delete K.GIDS[name];
    if (g.o.r) ctx.fs.forceDel(u.home);
    ctx.sh.userStack = ctx.sh.userStack.filter((s) => s.user !== name);
    syncAccounts(ctx.sh);
    return 0;
  };

  C.usermod = function (ctx) {
    const g = getopts(ctx.args, { flags: 'aLUm', val: 'gGsdcl', long: { append: 'a', groups: 'G', gid: 'g', shell: 's', home: 'd', comment: 'c' } });
    if (optErr(ctx, g)) return 2;
    const name = g.rest[0];
    if (!name) { ctx.err('Usage: usermod [options] LOGIN'); return 2; }
    if (needRoot(ctx, 'usermod: Permission denied.\nusermod: cannot lock /etc/passwd; try again later.')) return 1;
    const u = K.USERS[name];
    if (!u) { ctx.err(`usermod: user '${name}' does not exist`); return 6; }
    const list = g.o.G === undefined ? null : g.o.G.split(',').filter(Boolean);
    const bad = (list || []).concat(g.o.g ? [g.o.g] : []).find((x) => !(x in K.GIDS));
    if (bad) { ctx.err(`usermod: group '${bad}' does not exist`); return 6; }
    if (g.o.g) { u.groups = [g.o.g].concat(u.groups.slice(1).filter((x) => x !== g.o.g)); u.gid = K.GIDS[g.o.g]; }
    if (list) u.groups = [u.groups[0]].concat((g.o.a ? u.groups.slice(1) : []).concat(list).filter((x, i, arr) => x !== u.groups[0] && arr.indexOf(x) === i));
    if (g.o.s) u.shell = g.o.s;
    if (g.o.d) u.home = g.o.d;
    if (g.o.c) u.gecos = g.o.c;
    syncAccounts(ctx.sh);
    return 0;
  };

  C.groupadd = function (ctx) {
    const g = getopts(ctx.args, { flags: 'rf', val: 'g', long: { gid: 'g' } });
    if (optErr(ctx, g)) return 2;
    const name = g.rest[0];
    if (!name) { ctx.err('Usage: groupadd [options] GROUP'); return 2; }
    if (needRoot(ctx, 'groupadd: Permission denied.\ngroupadd: cannot lock /etc/group; try again later.')) return 1;
    if (!validName(name)) { ctx.err(`groupadd: '${name}' is not a valid group name`); return 3; }
    if (name in K.GIDS) { ctx.err(`groupadd: group '${name}' already exists`); return 9; }
    K.GIDS[name] = g.o.g !== undefined ? +g.o.g : nextId(K.GIDS, 1002);
    syncAccounts(ctx.sh);
    return 0;
  };

  C.groupdel = function (ctx) {
    const name = ctx.args.filter((x) => x[0] !== '-')[0];
    if (!name) { ctx.err('Usage: groupdel [options] GROUP'); return 2; }
    if (needRoot(ctx, 'groupdel: Permission denied.\ngroupdel: cannot lock /etc/group; try again later.')) return 1;
    if (!(name in K.GIDS)) { ctx.err(`groupdel: group '${name}' does not exist`); return 6; }
    const owner = Object.keys(K.USERS).find((u) => K.USERS[u].groups[0] === name);
    if (owner) { ctx.err(`groupdel: cannot remove the primary group of user '${owner}'`); return 8; }
    delete K.GIDS[name];
    Object.values(K.USERS).forEach((u) => { u.groups = u.groups.filter((x) => x !== name); });
    syncAccounts(ctx.sh);
    return 0;
  };

  C.gpasswd = function (ctx) {
    const g = getopts(ctx.args, { val: 'adM', flags: 'r' });
    if (optErr(ctx, g)) return 2;
    const grp = g.rest[0], user = g.o.a !== undefined ? g.o.a : g.o.d;
    if (!grp || user === undefined) { ctx.err('Usage: gpasswd [-a user | -d user] GROUP'); return 2; }
    if (needRoot(ctx, 'gpasswd: Permission denied.')) return 1;
    if (!(grp in K.GIDS)) { ctx.err(`gpasswd: group '${grp}' does not exist in /etc/group`); return 1; }
    if (!K.USERS[user]) { ctx.err(`gpasswd: user '${user}' does not exist`); return 1; }
    const u = K.USERS[user];
    if (g.o.a !== undefined) { ctx.out(`Adding user ${user} to group ${grp}\n`); if (!u.groups.includes(grp)) u.groups.push(grp); }
    else {
      if (!u.groups.slice(1).includes(grp)) { ctx.err(`gpasswd: user '${user}' is not a member of '${grp}'`); return 3; }
      ctx.out(`Removing user ${user} from group ${grp}\n`);
      u.groups = u.groups.filter((x, i) => i === 0 || x !== grp);
    }
    syncAccounts(ctx.sh);
    return 0;
  };

  C.passwd = function (ctx) {
    const name = ctx.args.filter((x) => x[0] !== '-')[0] || ctx.user;
    if (!K.USERS[name]) { ctx.err(`passwd: user '${name}' does not exist`); return 1; }
    if (ctx.user !== 'root' && name !== ctx.user) { ctx.err(`passwd: You may not view or modify password information for ${name}.`); return 1; }
    ctx.out((ctx.user === 'root' ? '' : `Changing password for ${name}.\nCurrent password: \n`) + 'New password: \nRetype new password: \npasswd: password updated successfully\n');
    K.USERS[name].pw = true;
    syncAccounts(ctx.sh);
    note(ctx, 'passwd');
    return 0;
  };

  C.su = function (ctx) {
    const sh = ctx.sh, login = ctx.args.includes('-') || ctx.args.includes('-l');
    const name = ctx.args.filter((x) => x[0] !== '-')[0] || 'root';
    if (!K.USERS[name]) { ctx.err(`su: user ${name} does not exist or the user entry does not contain all the required fields`); return 1; }
    if (ctx.user !== 'root') { ctx.out('Password: \n'); ctx.err('su: Authentication failure'); ctx.err(dim(tr(T.su))); return 1; }
    const u = K.USERS[name];
    if (/nologin|false/.test(u.shell)) { ctx.out('This account is currently not available.\n'); return 1; }
    sh.userStack.push({ user: sh.sudoFrom || sh.user, cwd: sh.cwd, home: sh.env.HOME });
    sh.user = name; sh.env.USER = name; sh.env.HOME = u.home;
    if (login) sh.cwd = sh.fs.get(u.home) ? u.home : '/';
    return 0;
  };

  /* ================================================================== */
  /* Disk, sistèm fichye, nwayo                                          */
  /* ================================================================== */
  C.mount = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-');
    if (!a.length) {
      ctx.out('/dev/sda1 on / type ext4 (rw,relatime,errors=remount-ro)\nproc on /proc type proc (rw,nosuid,nodev,noexec,relatime)\ntmpfs on /dev/shm type tmpfs (rw,nosuid,nodev)\n/dev/sda15 on /boot/efi type vfat (rw,relatime,umask=0077)\n');
      return 0;
    }
    const where = a[a.length - 1];
    if (needRoot(ctx, `mount: ${where}: must be superuser to use mount.`)) return 32;
    ctx.err(a.length > 1 ? `mount: ${where}: special device ${a[0]} does not exist.` : `mount: ${where}: can't find in /etc/fstab.`);
    return 32;
  };
  C.umount = function (ctx) {
    const t = ctx.args.filter((x) => x[0] !== '-')[0];
    if (!t) { ctx.err('umount: bad usage\nTry \'umount --help\' for more information.'); return 1; }
    if (needRoot(ctx, `umount: ${t}: must be superuser to unmount.`)) return 32;
    ctx.err(['/', '/proc', '/boot/efi', '/dev/sda1', '/dev/sda15'].includes(t.replace(/(.)\/+$/, '$1')) ? `umount: ${t}: target is busy.` : `umount: ${t}: not mounted.`);
    return 32;
  };
  C.fdisk = function (ctx) {
    if (!ctx.args.includes('-l')) { ctx.err('fdisk: bad usage\nTry \'fdisk --help\' for more information.'); note(ctx, 'fdisk'); return 1; }
    if (needRoot(ctx, 'fdisk: cannot open /dev/sda: Permission denied')) return 1;
    ctx.out('Disk /dev/sda: 20 GiB, 21474836480 bytes, 41943040 sectors\nDisk model: TiShell Virtual Disk\nUnits: sectors of 1 * 512 = 512 bytes\nSector size (logical/physical): 512 bytes / 512 bytes\nI/O size (minimum/optimal): 512 bytes / 512 bytes\nDisklabel type: gpt\n\n' +
      'Device        Start      End  Sectors  Size Type\n/dev/sda1    262144 39845887 39583744 18.9G Linux filesystem\n/dev/sda2  39845888 41943006  2097119    1G Linux swap\n/dev/sda15     2048   262143   260096  127M EFI System\n\nPartition table entries are not in disk order.\n');
    return 0;
  };
  C.lsblk = function (ctx) {
    ctx.out('NAME    MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\nsda       8:0    0   20G  0 disk \n├─sda1    8:1    0 18.9G  0 part /\n├─sda2    8:2    0    1G  0 part [SWAP]\n└─sda15   8:15   0  127M  0 part /boot/efi\n');
    return 0;
  };
  C.blkid = function (ctx) {
    if (ctx.user !== 'root') return 2;
    ctx.out('/dev/sda1: UUID="3f6c1a2e-7b54-4d0a-9c1e-5a2b7d8e9f01" BLOCK_SIZE="4096" TYPE="ext4" PARTUUID="a1b2c3d4-01"\n/dev/sda2: UUID="b7d2e4f6-1a3c-4e5f-8a9b-0c1d2e3f4a5b" TYPE="swap" PARTUUID="a1b2c3d4-02"\n/dev/sda15: UUID="7A1C-4E2B" BLOCK_SIZE="512" TYPE="vfat" PARTUUID="a1b2c3d4-0f"\n');
    return 0;
  };
  C.swapon = function (ctx) { ctx.out('NAME      TYPE      SIZE USED PRIO\n/dev/sda2 partition   1G   0B   -2\n'); return 0; };
  C.dmesg = function (ctx) {
    ctx.out('[    0.000000] Linux version 6.1.0-tishell (build@tishell) (gcc 12.2.0) #1 SMP PREEMPT_DYNAMIC TiShell 6.1.0-1\n[    0.000000] Command line: BOOT_IMAGE=/boot/vmlinuz-6.1.0-tishell root=/dev/sda1 ro quiet\n[    0.004211] BIOS-provided physical RAM map:\n[    0.238114] smpboot: CPU0: TiShell Virtual CPU @ 2.40GHz\n[    0.911023] scsi 0:0:0:0: Direct-Access     TiShell  Virtual Disk     1.0  PQ: 0 ANSI: 5\n[    0.913340] sd 0:0:0:0: [sda] 41943040 512-byte logical blocks: (21.5 GB/20.0 GiB)\n[    0.921557]  sda: sda1 sda2 sda15\n[    1.402218] EXT4-fs (sda1): mounted filesystem with ordered data mode. Quota mode: none.\n[    2.118420] e1000: eth0 NIC Link is Up 1000 Mbps Full Duplex, Flow Control: RX\n[    2.530011] systemd[1]: Started TiShell OS.\n');
    return 0;
  };
  C.lsmod = function (ctx) {
    ctx.out('Module                  Size  Used by\n');
    const f = ctx.fs.get('/proc/modules');
    U.lines(f && f.t === 'f' ? f.s : '').forEach((l) => { const p = l.split(' '); ctx.out(`${p[0].padEnd(20)} ${p[1].padStart(7)}  ${p[2]} ${p[3] === '-' ? '' : p[3].replace(/,$/, '')}\n`); });
    return 0;
  };
  C.lspci = function (ctx) {
    ctx.out('00:00.0 Host bridge: Intel Corporation 440FX - 82441FX PMC [Natoma] (rev 02)\n00:01.0 ISA bridge: Intel Corporation 82371SB PIIX3 ISA [Natoma/Triton II]\n00:02.0 VGA compatible controller: TiShell Virtual VGA\n00:03.0 Ethernet controller: Intel Corporation 82540EM Gigabit Ethernet Controller (rev 03)\n00:04.0 SCSI storage controller: TiShell Virtual SCSI\n00:05.0 USB controller: Intel Corporation 82801DB/DBM USB2 EHCI Controller\n');
    return 0;
  };
  C.lsusb = function (ctx) {
    ctx.out('Bus 001 Device 001: ID 1d6b:0002 Linux Foundation 2.0 root hub\nBus 001 Device 002: ID 0627:0001 TiShell Virtual USB Tablet\nBus 002 Device 001: ID 1d6b:0001 Linux Foundation 1.1 root hub\n');
    return 0;
  };
  C.iwconfig = function (ctx) { ctx.out('lo        no wireless extensions.\n\neth0      no wireless extensions.\n\n'); return 0; };

  C.du = function (ctx) {
    const g = getopts(ctx.args, { flags: 'shack', val: 'd', long: { summarize: 's', 'human-readable': 'h', all: 'a', 'max-depth': 'd', total: 'c' } });
    if (optErr(ctx, g)) return 1;
    const o = g.o, fs = ctx.fs, max = o.s ? 0 : o.d === undefined ? Infinity : +o.d;
    const fmt = (kb) => (o.h ? (kb === 0 ? '0' : human(kb * 1024)) : String(kb));
    let rc = 0, total = 0;
    const walk = (n, disp, depth) => {
      if (n.t !== 'd') { const kb = n.t === 'l' ? 0 : Math.ceil(fs.size(n) / 4096) * 4; if (o.a && depth <= max && depth > 0) ctx.out(`${fmt(kb)}\t${disp}\n`); return kb; }
      if (!fs.can(n, ctx.user, 'r') || !fs.can(n, ctx.user, 'x')) { ctx.err(`du: cannot read directory '${disp}': Permission denied`); rc = 1; if (depth <= max) ctx.out(`${fmt(4)}\t${disp}\n`); return 4; }
      let kb = 4;
      Object.keys(n.c).sort().forEach((k) => { kb += walk(n.c[k], pj(disp, k), depth + 1); });
      if (depth <= max) ctx.out(`${fmt(kb)}\t${disp}\n`);
      return kb;
    };
    for (const f of g.rest.length ? g.rest : ['.']) {
      const lk = fs.lookup(ctx.abs(f), ctx.user, true);
      if (lk.e) { ctx.err(`du: cannot access '${f}': ${E(lk.e)}`); rc = 1; continue; }
      if (lk.n.t !== 'd') { const kb = Math.ceil(fs.size(lk.n) / 4096) * 4; ctx.out(`${fmt(kb)}\t${f}\n`); total += kb; } else total += walk(lk.n, f, 0);
    }
    if (o.c) ctx.out(`${fmt(total)}\ttotal\n`);
    return rc;
  };

  C.locate = function (ctx) {
    const g = getopts(ctx.args, { flags: 'ibc', val: 'n' });
    if (optErr(ctx, g)) return 1;
    if (!g.rest.length) { ctx.err('locate: no pattern to search for specified'); return 1; }
    const found = [];
    const pats = g.rest.map((p) => (g.o.i ? p.toLowerCase() : p));
    const walk = (n, path) => {
      const hay = g.o.i ? path.toLowerCase() : path;
      if (path !== '/' && pats.some((p) => (U.hasGlob(p) ? U.globToRe(p.replace(/\//g, '\u0001')).test(hay.replace(/\//g, '\u0001')) : (g.o.b ? U.basename(hay) : hay).includes(p)))) found.push(path);
      if (n.t === 'd' && ctx.fs.can(n, ctx.user, 'r') && ctx.fs.can(n, ctx.user, 'x')) Object.keys(n.c).sort().forEach((k) => walk(n.c[k], U.join(path, k)));
    };
    walk(ctx.fs.root, '/');
    const list = g.o.n === undefined ? found : found.slice(0, +g.o.n);
    if (g.o.c) ctx.out(list.length + '\n'); else list.forEach((p) => ctx.out(p + '\n'));
    return found.length ? 0 : 1;
  };
  C.updatedb = function (ctx) { return needRoot(ctx, "updatedb: can not open a temporary file for `/var/lib/plocate/plocate.db'") ? 1 : 0; };

  C.locale = function (ctx) {
    if (ctx.args.includes('-a')) { ctx.out('C\nC.utf8\nPOSIX\nen_US.utf8\nfr_FR.utf8\nht_HT.utf8\n'); return 0; }
    const l = ctx.sh.env.LANG || 'C';
    ctx.out(`LANG=${l}\nLANGUAGE=\n` + ['CTYPE', 'NUMERIC', 'TIME', 'COLLATE', 'MONETARY', 'MESSAGES', 'PAPER', 'NAME', 'ADDRESS', 'TELEPHONE', 'MEASUREMENT', 'IDENTIFICATION'].map((k) => `LC_${k}="${l}"`).join('\n') + '\nLC_ALL=\n');
    return 0;
  };

  C.logger = function (ctx) {
    const g = getopts(ctx.args, { flags: 'is', val: 'tp' });
    if (optErr(ctx, g)) return 1;
    const msg = g.rest.length ? g.rest.join(' ') : (ctx.stdin || '').trim();
    const n = ctx.fs.get('/var/log/syslog');
    if (n && n.t === 'f' && msg) { n.s += `${strftime('%b %e %T', new Date())} tishell ${g.o.t || ctx.user}: ${msg}\n`; n.mt = Date.now(); }
    return 0;
  };

  C.crontab = function (ctx) {
    const g = getopts(ctx.args, { flags: 'ler', val: 'u' });
    if (optErr(ctx, g)) return 1;
    const who = g.o.u === undefined ? ctx.user : g.o.u;
    if (who !== ctx.user && ctx.user !== 'root') { ctx.err('must be privileged to use -u'); return 1; }
    if (!K.USERS[who]) { ctx.err(`crontab: user \`${who}' unknown`); return 1; }
    const path = '/var/spool/cron/crontabs/' + who, n = ctx.fs.get(path);
    if (g.o.l) { if (!n) { ctx.err(`no crontab for ${who}`); return 1; } ctx.out(n.s); return 0; }
    if (g.o.r) { if (!n) { ctx.err(`no crontab for ${who}`); return 1; } ctx.fs.forceDel(path); return 0; }
    if (g.o.e) {
      if (!n) ctx.fs.forcePut(path, K.F('# Chaque ligne : minute heure jour-du-mois mois jour-de-la-semaine commande\n# Exemple — tous les jours à 7h30 :\n# 30 7 * * * echo "Bonjour" >> ~/journal.txt\n', who, 0o600), 'root');
      ctx.action({ type: 'edit', path, user: who });
      return 0;
    }
    if (g.rest.length) {
      const t = readText(ctx, g.rest[0], 'crontab');
      if (t === null) return 1;
      ctx.fs.forcePut(path, K.F(t, who, 0o600), 'root');
      return 0;
    }
    ctx.err('usage:\tcrontab [-u user] file\n\tcrontab [ -u user ] [ -i ] { -e | -l | -r }');
    return 1;
  };

  /* ================================================================== */
  /* Pakè: dpkg, apt-cache                                               */
  /* ================================================================== */
  const BASE_PKGS = {
    bash: ['5.2.15-2', 'GNU Bourne Again SHell', ['/usr/bin/bash', '/bin/bash', '/etc/skel/.bashrc']],
    coreutils: ['9.1-1', 'GNU core utilities', ['/usr/bin/ls', '/usr/bin/cat', '/usr/bin/cp', '/usr/bin/mv', '/usr/bin/rm', '/usr/bin/chmod', '/usr/bin/wc']],
    grep: ['3.8-5', 'GNU grep, egrep and fgrep', ['/usr/bin/grep']],
    nano: ['7.2-1', 'small, friendly text editor inspired by Pico', ['/usr/bin/nano']],
    nginx: ['1.24.0-1', 'small, powerful, scalable web/proxy server', ['/usr/sbin/nginx', '/var/www/html/index.html']],
    'openssh-server': ['1:9.2p1-2', 'secure shell (SSH) server, for secure access from remote machines', ['/usr/sbin/sshd', '/etc/ssh/sshd_config']],
    sudo: ['1.9.13p3-1', 'Provide limited super user privileges to specific users', ['/usr/bin/sudo', '/etc/sudoers']],
    tar: ['1.34+dfsg-1.2', 'GNU version of the tar archiving utility', ['/usr/bin/tar']],
  };
  const EXTRA_PKGS = { cowsay: ['1.0-tishell1', 'configurable talking goat', ['/usr/bin/cowsay']], fortune: ['1.0-tishell1', 'provides Haitian proverbs for your terminal', ['/usr/bin/fortune']], nmap: ['1.0-tishell1', 'The Network Mapper', ['/usr/bin/nmap']] };
  const installed = (sh) => Object.assign({}, BASE_PKGS, ...sh.pkgs.filter((p) => EXTRA_PKGS[p]).map((p) => ({ [p]: EXTRA_PKGS[p] })));

  C.dpkg = function (ctx) {
    const a = ctx.args, pk = installed(ctx.sh), arg = a[1];
    const missing = (p) => ctx.err(`dpkg-query: package '${p}' is not installed and no information is available`);
    switch (a[0]) {
      case '-l': case '--list': {
        ctx.out('Desired=Unknown/Install/Remove/Purge/Hold\n| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n||/ Name            Version         Architecture Description\n+++-===============-===============-============-=================================\n');
        Object.keys(pk).sort().filter((p) => !arg || U.globToRe(arg).test(p)).forEach((p) => ctx.out(`ii  ${p.padEnd(15)} ${pk[p][0].padEnd(15)} amd64        ${pk[p][1]}\n`));
        return 0;
      }
      case '-s': case '--status':
        if (!arg || !pk[arg]) { missing(arg || ''); return 1; }
        ctx.out(`Package: ${arg}\nStatus: install ok installed\nPriority: optional\nSection: utils\nArchitecture: amd64\nVersion: ${pk[arg][0]}\nDescription: ${pk[arg][1]}\n`);
        return 0;
      case '-L': case '--listfiles':
        if (!arg || !pk[arg]) { missing(arg || ''); return 1; }
        ctx.out('/.\n/usr\n/usr/bin\n' + pk[arg][2].join('\n') + '\n');
        return 0;
      case '-S': case '--search': {
        const hits = Object.keys(pk).filter((p) => pk[p][2].some((f) => f.includes(arg || '\u0000')));
        if (!hits.length) { ctx.err(`dpkg-query: no path found matching pattern *${arg || ''}*`); return 1; }
        hits.forEach((p) => pk[p][2].filter((f) => f.includes(arg)).forEach((f) => ctx.out(`${p}: ${f}\n`)));
        return 0;
      }
      case '-i': case '--install':
        if (needRoot(ctx, 'dpkg: error: requested operation requires superuser privilege')) return 2;
        ctx.err(`dpkg: error: cannot access archive '${arg || ''}': No such file or directory`);
        return 2;
      default:
        ctx.err('dpkg: error: need an action option\n\nType dpkg --help for help about installing and deinstalling packages [*];');
        return 2;
    }
  };

  C['apt-cache'] = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-'), sub = a[0], all = Object.assign({}, BASE_PKGS, EXTRA_PKGS);
    if (sub === 'search') {
      if (!a[1]) { ctx.err('E: You must give at least one search pattern'); return 100; }
      Object.keys(all).sort().filter((p) => (p + ' ' + all[p][1]).toLowerCase().includes(a[1].toLowerCase())).forEach((p) => ctx.out(`${p} - ${all[p][1]}\n`));
      return 0;
    }
    if (sub === 'show' || sub === 'policy') {
      if (!a[1]) { ctx.err('E: No packages found'); return 100; }
      if (!all[a[1]]) { ctx.err(sub === 'show' ? 'N: Unable to locate package ' + a[1] + '\nE: No packages found' : 'N: Unable to locate package ' + a[1]); return 100; }
      const inst = !!installed(ctx.sh)[a[1]];
      ctx.out(sub === 'show'
        ? `Package: ${a[1]}\nVersion: ${all[a[1]][0]}\nPriority: optional\nSection: utils\nMaintainer: TiShell OS (simulation)\nArchitecture: amd64\nDescription: ${all[a[1]][1]}\n\n`
        : `${a[1]}:\n  Installed: ${inst ? all[a[1]][0] : '(none)'}\n  Candidate: ${all[a[1]][0]}\n  Version table:\n ${inst ? '***' : '   '} ${all[a[1]][0]} 500\n        500 http://depo.tishell.ht/tishell stable/main amd64 Packages\n`);
      return 0;
    }
    ctx.err('E: Invalid operation ' + (sub || ''));
    return 100;
  };

  /* ================================================================== */
  /* Rezo (rès la): mtr, whois, scp, ssh-keygen, iptables                */
  /* ================================================================== */
  C.mtr = function (ctx) {
    const h = ctx.args.filter((x) => x[0] !== '-')[0];
    if (!h) { ctx.err('mtr: no hostname specified'); return 1; }
    const e = resolve(ctx, h);
    if (!e) { ctx.err(`mtr: Failed to resolve host: ${h}: Name or service not known`); return 1; }
    const hops = e.kind === 'net' || (e.kind === 'down' && !lanIp(e.ip))
      ? [{ name: '_gateway', ip: NET.gw, kind: 'lan' }, { name: '10.20.0.1', ip: '10.20.0.1', kind: 'net' }, { name: 'fai-pap-1.net.ht', ip: '100.64.5.1', kind: 'net' }, null, { name: 'transit-mia.net.example', ip: '198.51.100.254', kind: 'net' }] : [];
    hops.push(e.kind === 'down' ? null : e);
    ctx.out(`Start: ${strftime('%FT%T%z', new Date())}\nHOST: tishell                      Loss%   Snt   Last   Avg  Best  Wrst StDev\n`);
    hops.forEach((x, i) => {
      if (!x) { ctx.out(`${String(i + 1).padStart(3)}.|-- ???                       100.0    10    0.0   0.0   0.0   0.0   0.0\n`); return; }
      const t = rtts({ ip: x.ip, kind: x.kind === 'lo' || x.kind === 'lan' ? x.kind : 'net' }, 10, 'mtr' + i).map((v) => (x.kind === 'net' ? v * (i + 1) / hops.length : v));
      const avg = t.reduce((s, v) => s + v, 0) / 10, sd = Math.sqrt(t.reduce((s, v) => s + (v - avg) * (v - avg), 0) / 10);
      ctx.out(`${String(i + 1).padStart(3)}.|-- ${(x.name || x.ip).padEnd(25)}  0.0%    10 ${[t[9], avg, Math.min(...t), Math.max(...t), sd].map((v) => v.toFixed(1).padStart(6)).join('')}\n`);
    });
    return 0;
  };

  C.whois = function (ctx) {
    const q = (ctx.args.filter((x) => x[0] !== '-')[0] || '').toLowerCase();
    if (!q) { ctx.err('Usage: whois [OPTION]... OBJECT...'); return 1; }
    const e = resolve(ctx, q);
    if (!e || e.kind !== 'net' || isIp(q)) { ctx.out(`No match for "${q.toUpperCase()}".\n`); return 1; }
    const d = e.n[0], y = 2020 + (hash(d) % 5);
    ctx.out(`Domain Name: ${d.toUpperCase()}\nRegistry Domain ID: SIM-${1000 + (hash(d) % 9000)}\nRegistrar: Registre fictif (simulation TiShell OS)\nCreation Date: ${y}-01-15T00:00:00Z\nRegistry Expiry Date: ${y + 8}-01-15T00:00:00Z\nDomain Status: clientTransferProhibited\nName Server: NS1.${d.toUpperCase()}\nName Server: NS2.${d.toUpperCase()}\nDNSSEC: unsigned\n`);
    return 0;
  };

  C.scp = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-');
    if (a.length < 2) { ctx.err('usage: scp [-r] [-P port] source ... target'); return 1; }
    const remote = a.find((x) => /^[^/]*:/.test(x));
    if (!remote) return C.cp(Object.assign({}, ctx, { name: 'cp', args: ctx.args })); // deux chemins locaux : scp se comporte comme cp
    const spec = remote.slice(0, remote.indexOf(':')), host = spec.slice(spec.lastIndexOf('@') + 1), user = spec.includes('@') ? spec.slice(0, spec.indexOf('@')) : ctx.user;
    const e = resolve(ctx, host);
    if (!e) { ctx.err(`ssh: Could not resolve hostname ${host}: Name or service not known\nscp: Connection closed`); return 255; }
    if (e.kind === 'down' || !e.ports.some((p) => p[1] === 'ssh')) { ctx.err(`ssh: connect to host ${host} port 22: ${e.kind === 'down' ? 'No route to host' : 'Connection refused'}\nscp: Connection closed`); return 255; }
    ctx.err(`${user}@${host}: Permission denied (publickey,password).\nscp: Connection closed`);
    ctx.err(dim(tr(T.ssh)));
    return 255;
  };

  C['ssh-keygen'] = function (ctx) {
    const g = getopts(ctx.args, { flags: 'qy', val: 'tbfCN' });
    if (optErr(ctx, g)) return 1;
    const type = g.o.t || 'rsa';
    if (!/^(rsa|ed25519|ecdsa)$/.test(type)) { ctx.err(`unknown key type ${type}`); return 1; }
    const home = K.USERS[ctx.user].home, file = g.o.f ? ctx.abs(g.o.f) : `${home}/.ssh/id_${type}`;
    const say = (s) => { if (!g.o.q) ctx.out(s); };
    say(`Generating public/private ${type} key pair.\n`);
    if (ctx.fs.get(file)) { ctx.out(`${file} already exists.\nOverwrite (y/n)? \n`); return 1; }
    if (!g.o.f && !ctx.fs.get(`${home}/.ssh`)) { const e = ctx.fs.mkdir(`${home}/.ssh`, ctx.user); if (e) { ctx.err(`Could not create directory '${home}/.ssh': ${E(e)}`); return 1; } ctx.fs.get(`${home}/.ssh`).m = 0o700; say(`Created directory '${home}/.ssh'.\n`); }
    const r = U.rng(hash(file + ctx.user)), comment = g.o.C || `${ctx.user}@tishell`;
    const pub = `ssh-${type} AAAA${U.b64enc(U.hex(r, 48)).slice(0, 60)} ${comment}\n`;
    const e = ctx.fs.writeFile(file, '-----BEGIN OPENSSH PRIVATE KEY-----\n(clé simulée TiShell OS — sans aucune valeur)\n' + U.b64enc(U.hex(r, 90)).match(/.{1,60}/g).join('\n') + '\n-----END OPENSSH PRIVATE KEY-----\n', ctx.user, false)
      || ctx.fs.writeFile(file + '.pub', pub, ctx.user, false);
    if (e) { ctx.err(`Saving key "${file}" failed: ${E(e)}`); return 1; }
    ctx.fs.get(file).m = 0o600; ctx.fs.get(file + '.pub').m = 0o644;
    say(`Your identification has been saved in ${file}\nYour public key has been saved in ${file}.pub\nThe key fingerprint is:\nSHA256:${U.b64enc(U.hex(r, 32)).slice(0, 43)} ${comment}\n`);
    return 0;
  };

  C.iptables = function (ctx) {
    const a = ctx.args, sh = ctx.sh;
    if (needRoot(ctx, 'iptables v1.8.9 (nf_tables): Could not fetch rule set generation id: Permission denied (you must be root)')) return 4;
    sh.fw = sh.fw || { policy: { INPUT: 'ACCEPT', FORWARD: 'ACCEPT', OUTPUT: 'ACCEPT' }, rules: [] };
    const fw = sh.fw, chains = Object.keys(fw.policy), op = a.find((x) => /^-[LSAIDFP]$/.test(x)) || '-L';
    const chain = a[a.indexOf(op) + 1];
    const need = () => { if (!chains.includes(chain)) { ctx.err(`iptables: ${chain ? 'No chain/target/match by that name.' : 'Bad argument'}`); return true; } return false; };
    const val = (r, f) => { const i = r.indexOf(f); return i < 0 ? null : r[i + 1]; };
    if (op === '-L') {
      (chains.includes(chain) ? [chain] : chains).forEach((c, i) => {
        ctx.out(`${i ? '\n' : ''}Chain ${c} (policy ${fw.policy[c]})\ntarget     prot opt source               destination         \n`);
        fw.rules.filter((r) => r[0] === c).forEach((r) => {
          const port = val(r, '--dport'), proto = val(r, '-p') || 'all';
          ctx.out(`${(val(r, '-j') || '').padEnd(10)} ${proto.padEnd(4)} --  ${(val(r, '-s') || 'anywhere').padEnd(20)} ${(val(r, '-d') || 'anywhere').padEnd(20)}${port ? ` ${proto} dpt:${port}` : ''}\n`);
        });
      });
      return 0;
    }
    if (op === '-S') { chains.forEach((c) => ctx.out(`-P ${c} ${fw.policy[c]}\n`)); fw.rules.forEach((r) => ctx.out(`-A ${r.join(' ')}\n`)); return 0; }
    if (op === '-F') { fw.rules = chains.includes(chain) ? fw.rules.filter((r) => r[0] !== chain) : []; return 0; }
    if (need()) return 1;
    const rest = a.slice(a.indexOf(op) + 2);
    if (op === '-P') { if (!/^(ACCEPT|DROP)$/.test(rest[0] || '')) { ctx.err('iptables: Bad policy name. Run `dmesg\' for more information.'); return 1; } fw.policy[chain] = rest[0]; return 0; }
    if (op === '-D') {
      const i = /^\d+$/.test(rest[0] || '') ? fw.rules.map((r, k) => [r, k]).filter((x) => x[0][0] === chain)[+rest[0] - 1] : fw.rules.map((r, k) => [r, k]).find((x) => x[0].join(' ') === [chain].concat(rest).join(' '));
      if (!i) { ctx.err('iptables: Bad rule (does a matching rule exist in that chain?).'); return 1; }
      fw.rules.splice(i[1], 1);
      return 0;
    }
    if (!val(rest, '-j')) { ctx.err('iptables: no target given (-j ACCEPT|DROP|REJECT)'); return 2; }
    if (op === '-I') fw.rules.unshift([chain].concat(rest.filter((x, k) => !(k === 0 && /^\d+$/.test(x))))); else fw.rules.push([chain].concat(rest));
    return 0;
  };

  /* ================================================================== */
  /* Paj man (fr / kr)                                                   */
  /* ================================================================== */
  doc('ln', 'ln [-s] CIBLE [NOM_DU_LIEN]',
    "Crée un lien vers un fichier.\n-s  lien symbolique : un raccourci qui contient le chemin de la cible (peut viser un dossier ; cassé si la cible disparaît)\nSans -s : lien physique, un deuxième nom pour le même fichier (le contenu reste tant qu'un nom existe)\n`ls -l` montre un lien symbolique par `l` et une flèche `->` ; la 2e colonne compte les liens physiques.",
    'Kreye yon lyen sou yon fichye.\n-s  lyen senbolik: yon rakousi ki gen chemen sib la ladan l (li ka vize yon dosye; li kase si sib la disparèt)\nSan -s: lyen fizik, yon dezyèm non pou menm fichye a (kontni an rete toutotan gen yon non)\n`ls -l` montre yon lyen senbolik ak `l` epi yon flèch `->`; 2yèm kolòn nan konte lyen fizik yo.',
    ['ln -s Documents docs', 'ln notes.txt copie-liee.txt', 'ls -l']);
  doc('readlink', 'readlink LIEN', 'Affiche la cible d\'un lien symbolique.', 'Montre sib yon lyen senbolik.', ['readlink docs']);
  doc('umask', 'umask [-S] [MASQUE]',
    "Affiche ou change le masque des droits par défaut : les droits retirés à tout nouveau fichier.\nAvec 022 (le défaut), un fichier naît en 644 et un dossier en 755 ; avec 077, en 600 et 700.\n-S  affichage symbolique",
    'Montre oswa chanje mask dwa pa defo yo: dwa ki retire sou chak nouvo fichye.\nAk 022 (defo a), yon fichye fèt ak 644 epi yon dosye ak 755; ak 077, se 600 ak 700.\n-S  afichaj senbolik', ['umask', 'umask 077', 'umask -S']);
  doc('chgrp', 'chgrp [-R] GROUPE FICHIER...', "Change le groupe d'un fichier. Il faut en être propriétaire et membre du groupe (ou root).",
    'Chanje gwoup yon fichye. Fòk ou se pwopriyetè l epi manm gwoup la (oswa root).', ['chgrp sudo rapport.txt', 'sudo chgrp -R www-data /var/www']);
  doc('bash sh', '% [SCRIPT] | % -c "COMMANDES"', 'Exécute un script shell, même sans le droit x : c\'est % qui lit le fichier.\n-c  exécute les commandes données entre guillemets',
    'Egzekite yon script shell, menm san dwa x: se % ki li fichye a.\n-c  egzekite kòmand ou bay nan gimè yo', ['% sauvegarde.sh', '% -c "echo bonjour; pwd"']);
  doc('ps', 'ps [aux | -ef]', "Liste les processus.\nSans option : ceux de ton terminal.\naux  tous les processus, avec propriétaire, mémoire et état\n-ef  tous les processus, avec le PID du parent (PPID)",
    'Bay lis pwosesis yo.\nSan opsyon: sa ki nan tèminal ou a.\naux  tout pwosesis yo, ak pwopriyetè, memwa ak eta\n-ef  tout pwosesis yo, ak PID paran an (PPID)', ['ps', 'ps aux', 'ps -ef | grep nginx']);
  doc('top', 'top', 'Affiche les processus et la charge de la machine.', 'Montre pwosesis yo ak chay machin nan.', ['top']);
  doc('pstree', 'pstree', 'Affiche les processus sous forme d\'arbre : qui a lancé qui.', 'Montre pwosesis yo sou fòm yon pyebwa: kiyès ki lanse kiyès.', ['pstree']);
  doc('pgrep', 'pgrep [-l] [-u UTILISATEUR] NOM', 'Cherche des processus par leur nom et affiche leur PID.\n-l  affiche aussi le nom', 'Chèche pwosesis pa non yo epi montre PID yo.\n-l  montre non an tou', ['pgrep nginx', 'pgrep -l -u root sshd']);
  doc('kill', 'kill [-SIGNAL] PID... | kill %TÂCHE | kill -l',
    "Envoie un signal à un processus (TERM par défaut : « termine-toi »).\n-9 ou -KILL  arrêt forcé, que le processus ne peut pas ignorer\n-l  liste des signaux\nOn ne peut signaler que ses propres processus, sauf avec sudo.",
    'Voye yon siyal bay yon pwosesis (TERM pa defo: «fini»).\n-9 oswa -KILL  kanpe l pa fòs, pwosesis la pa ka inyore sa\n-l  lis siyal yo\nOu ka voye siyal sèlman bay pwòp pwosesis ou, sof ak sudo.', ['sleep 300 &', 'kill %1', 'kill -9 1401', 'sudo kill 236']);
  doc('killall pkill', '% [-SIGNAL] NOM', 'Envoie un signal à tous les processus qui portent ce nom.', 'Voye yon siyal bay tout pwosesis ki gen non sa a.', ['% sleep', 'sudo % nginx']);
  doc('jobs', 'jobs', "Liste les tâches lancées en arrière-plan avec `&` dans ce terminal.", 'Bay lis travay ou lanse dèyè ak `&` nan tèminal sa a.', ['sleep 300 &', 'jobs']);
  doc('fg', 'fg [%N]', "Ramène une tâche d'arrière-plan au premier plan.", 'Fè yon travay ki te dèyè vin devan.', ['fg', 'fg %1']);
  doc('bg', 'bg [%N]', "Relance en arrière-plan une tâche suspendue.", 'Relanse dèyè yon travay ki te kanpe.', ['bg %1']);
  doc('nice', 'nice [-n N] COMMANDE', 'Lance une commande avec une priorité plus basse (N de 0 à 19).', 'Lanse yon kòmand ak yon priyorite pi ba (N soti 0 rive 19).', ['nice -n 10 sort gros.txt']);
  doc('nohup', 'nohup COMMANDE &', 'Lance une commande qui continue même après la fermeture du terminal.', 'Lanse yon kòmand ki kontinye menm apre tèminal la fèmen.', ['nohup sleep 300 &']);
  doc('systemctl', 'systemctl status|start|stop|restart SERVICE',
    "Gère les services (ici : ssh, nginx, cron, cups).\nstatus     état du service\nstart, stop, restart   demandent sudo\nSans argument : liste des services. Arrêter nginx ferme le port 80 : essaie `curl localhost` ensuite.",
    'Jere sèvis yo (isit la: ssh, nginx, cron, cups).\nstatus     eta sèvis la\nstart, stop, restart   mande sudo\nSan agiman: lis sèvis yo. Kanpe nginx fèmen port 80: eseye `curl localhost` apre sa.',
    ['systemctl status nginx', 'sudo systemctl stop nginx', 'sudo systemctl restart ssh']);
  doc('service', 'service SERVICE start|stop|restart|status', 'Ancienne commande pour gérer les services (voir systemctl).\n--status-all  liste des services',
    'Ansyen kòmand pou jere sèvis yo (gade systemctl).\n--status-all  lis sèvis yo', ['service nginx status', 'sudo service cron restart', 'service --status-all']);
  doc('shutdown reboot halt poweroff', '% [-h|-r] [now]', 'Arrête ou redémarre la machine (réservé à root).\nshutdown -r now  redémarrer, shutdown -h now  éteindre, shutdown -c  annuler',
    'Etenn oswa redemare machin nan (se pou root sèlman).\nshutdown -r now  redemare, shutdown -h now  etenn, shutdown -c  anile', ['sudo shutdown -h now', 'sudo reboot']);
  doc('runlevel', 'runlevel', 'Affiche le niveau d\'exécution précédent et actuel du système.', 'Montre nivo egzekisyon sistèm nan te ye anvan ak kounye a.', ['runlevel']);
  doc('useradd', 'useradd [-m] [-g GROUPE] [-G GROUPES] [-s SHELL] NOM',
    "Crée un compte utilisateur (root seulement).\n-m  crée aussi son dossier personnel dans /home\n-g  groupe principal, -G  groupes supplémentaires (séparés par des virgules)\n-s  shell de connexion\nLe compte apparaît dans /etc/passwd ; il n'a pas de mot de passe tant que `passwd` n'a pas été lancé.",
    'Kreye yon kont itilizatè (root sèlman).\n-m  kreye dosye pèsonèl li nan /home tou\n-g  gwoup prensipal, -G  lòt gwoup (separe ak vigil)\n-s  shell koneksyon an\nKont lan parèt nan /etc/passwd; li pa gen modpas toutotan ou pa lanse `passwd`.',
    ['sudo useradd -m ana', 'sudo useradd -m -G sudo -s /bin/bash jan', 'tail -2 /etc/passwd']);
  doc('adduser', 'adduser NOM | adduser UTILISATEUR GROUPE', 'Crée un utilisateur avec son groupe et son dossier personnel (version plus simple de useradd).\nAvec deux noms : ajoute l\'utilisateur au groupe.',
    'Kreye yon itilizatè ak gwoup li ak dosye pèsonèl li (vèsyon pi senp pase useradd).\nAk de non: ajoute itilizatè a nan gwoup la.', ['sudo adduser ana', 'sudo adduser ana sudo']);
  doc('userdel', 'userdel [-r] NOM', 'Supprime un compte utilisateur.\n-r  supprime aussi son dossier personnel', 'Efase yon kont itilizatè.\n-r  efase dosye pèsonèl li tou', ['sudo userdel -r ana']);
  doc('usermod', 'usermod [-aG GROUPES] [-g GROUPE] [-s SHELL] NOM', "Modifie un compte.\n-aG  ajoute à des groupes sans retirer les autres (sans -a, la liste est remplacée)\n-g  change le groupe principal, -s  le shell",
    'Chanje yon kont.\n-aG  ajoute nan gwoup san retire lòt yo (san -a, lis la ranplase)\n-g  chanje gwoup prensipal la, -s  shell la', ['sudo usermod -aG sudo ana', 'id ana']);
  doc('groupadd', 'groupadd NOM', 'Crée un groupe (visible dans /etc/group).', 'Kreye yon gwoup (ou wè l nan /etc/group).', ['sudo groupadd etudiants']);
  doc('groupdel', 'groupdel NOM', 'Supprime un groupe, sauf s\'il est le groupe principal d\'un utilisateur.', 'Efase yon gwoup, sof si se gwoup prensipal yon itilizatè.', ['sudo groupdel etudiants']);
  doc('gpasswd', 'gpasswd -a UTILISATEUR GROUPE | gpasswd -d UTILISATEUR GROUPE', 'Ajoute (-a) ou retire (-d) un utilisateur d\'un groupe.', 'Ajoute (-a) oswa retire (-d) yon itilizatè nan yon gwoup.', ['sudo gpasswd -a ana etudiants', 'sudo gpasswd -d ana etudiants']);
  doc('passwd', 'passwd [UTILISATEUR]', 'Change un mot de passe : le sien, ou celui d\'un autre avec sudo.', 'Chanje yon modpas: pa w la, oswa pa yon lòt moun ak sudo.', ['passwd', 'sudo passwd ana']);
  doc('su', 'su [-] [UTILISATEUR]', "Devient un autre utilisateur (root par défaut). `exit` pour revenir.\n-  ouvre aussi son dossier personnel\nIci, seul root peut changer d'utilisateur sans mot de passe : `sudo su - ana`.",
    'Vin yon lòt itilizatè (root pa defo). `exit` pou tounen.\n-  ouvri dosye pèsonèl li tou\nIsit la, se root sèlman ki ka chanje itilizatè san modpas: `sudo su - ana`.', ['sudo su - ana', 'whoami', 'exit']);
  doc('mount', 'mount [PÉRIPHÉRIQUE DOSSIER]', 'Sans argument : liste les systèmes de fichiers montés. Monter un périphérique demande root.', 'San agiman: bay lis sistèm fichye ki monte yo. Pou monte yon aparèy fòk ou root.', ['mount', 'cat /etc/fstab']);
  doc('umount', 'umount DOSSIER', 'Démonte un système de fichiers (root seulement).', 'Demonte yon sistèm fichye (root sèlman).', ['sudo umount /mnt']);
  doc('fdisk', 'fdisk -l', 'Affiche la table des partitions des disques (root seulement).', 'Montre tablo patisyon disk yo (root sèlman).', ['sudo fdisk -l']);
  doc('lsblk', 'lsblk', 'Liste les disques et leurs partitions sous forme d\'arbre.', 'Bay lis disk yo ak patisyon yo sou fòm yon pyebwa.', ['lsblk']);
  doc('blkid', 'blkid', 'Affiche l\'identifiant (UUID) et le type de chaque partition (root seulement).', 'Montre idantifyan (UUID) ak kalite chak patisyon (root sèlman).', ['sudo blkid']);
  doc('swapon', 'swapon -s', 'Affiche l\'espace d\'échange (swap) utilisé.', 'Montre espas echanj (swap) ki itilize.', ['swapon -s']);
  doc('dmesg', 'dmesg', 'Affiche les messages du noyau depuis le démarrage.', 'Montre mesaj nwayo a depi machin nan limen.', ['dmesg | grep sda']);
  doc('lsmod', 'lsmod', 'Liste les modules chargés dans le noyau.', 'Bay lis modil ki chaje nan nwayo a.', ['lsmod']);
  doc('lspci', 'lspci', 'Liste les périphériques PCI (carte réseau, carte graphique…).', 'Bay lis aparèy PCI yo (kat rezo, kat grafik…).', ['lspci | grep -i ethernet']);
  doc('lsusb', 'lsusb', 'Liste les périphériques USB.', 'Bay lis aparèy USB yo.', ['lsusb']);
  doc('du', 'du [-s] [-h] [DOSSIER]...', "Affiche la place occupée par un dossier et ses sous-dossiers.\n-h  tailles lisibles, -s  seulement le total, -a  aussi les fichiers, -d N  profondeur maximale",
    'Montre plas yon dosye ak sou-dosye l yo pran.\n-h  gwosè ki fasil pou li, -s  total la sèlman, -a  fichye yo tou, -d N  pwofondè maksimòm', ['du -sh Documents', 'du -h -d 1 ~']);
  doc('locate', 'locate MOTIF', 'Cherche un fichier par son nom dans tout le système (plus rapide que find).', 'Chèche yon fichye pa non l nan tout sistèm nan (pi rapid pase find).', ['locate passwd', 'locate "*.log"']);
  doc('updatedb', 'updatedb', 'Met à jour la base de données utilisée par locate (root seulement).', 'Mete baz done locate sèvi a ajou (root sèlman).', ['sudo updatedb']);
  doc('locale', 'locale [-a]', 'Affiche les réglages de langue et de format.\n-a  liste les locales disponibles', 'Montre reglaj lang ak fòma yo.\n-a  lis lokal ki disponib yo', ['locale', 'locale -a']);
  doc('logger', 'logger [-t ÉTIQUETTE] MESSAGE', 'Écrit un message dans le journal système /var/log/syslog.', 'Ekri yon mesaj nan jounal sistèm nan /var/log/syslog.', ['logger "sauvegarde terminée"', 'sudo tail -1 /var/log/syslog']);
  doc('crontab', 'crontab -l | -e | -r',
    "Gère tes tâches planifiées.\n-l  les afficher, -e  les modifier dans l'éditeur, -r  tout supprimer\nUne ligne : minute heure jour mois jour-de-semaine commande. Exemple : `30 7 * * 1 commande` = chaque lundi à 7h30.",
    'Jere travay ou pwograme yo.\n-l  montre yo, -e  chanje yo nan editè a, -r  efase tout\nYon liy: minit lè jou mwa jou-semèn kòmand. Egzanp: `30 7 * * 1 kòmand` = chak lendi a 7è30.', ['crontab -e', 'crontab -l']);
  doc('dpkg', 'dpkg -l | -s PAQUET | -L PAQUET | -S FICHIER', "Outil de base des paquets Debian.\n-l  liste des paquets installés\n-s  état d'un paquet, -L  fichiers qu'il a installés\n-S  quel paquet a installé ce fichier",
    'Zouti baz pakè Debian yo.\n-l  lis pakè ki enstale\n-s  eta yon pakè, -L  fichye li enstale\n-S  ki pakè ki enstale fichye sa a', ['dpkg -l', 'dpkg -L nginx', 'dpkg -S /usr/bin/ls']);
  doc('apt-cache', 'apt-cache search MOT | apt-cache show PAQUET', 'Cherche dans la liste des paquets disponibles, ou décrit un paquet.', 'Chèche nan lis pakè ki disponib yo, oswa dekri yon pakè.', ['apt-cache search web', 'apt-cache show nmap']);
  ndoc('mtr', 'mtr HÔTE', 'Combine ping et traceroute : pour chaque routeur du chemin, la perte de paquets et les temps de réponse.',
    'Mete ping ak traceroute ansanm: pou chak routè sou chemen an, pakè ki pèdi ak tan repons yo.', ['mtr tishell.ht']);
  ndoc('whois', 'whois DOMAINE', 'Affiche la fiche d\'enregistrement d\'un nom de domaine.', 'Montre fich anrejistreman yon non domèn.', ['whois tishell.ht']);
  ndoc('iwconfig', 'iwconfig', 'Affiche la configuration des cartes Wi-Fi. Cette machine n\'en a pas : elle est reliée par câble (eth0).',
    'Montre konfigirasyon kat Wi-Fi yo. Machin sa a pa genyen: li konekte ak fil (eth0).', ['iwconfig']);
  ndoc('scp', 'scp SOURCE [UTILISATEUR@]HÔTE:DESTINATION', 'Copie un fichier vers ou depuis une autre machine, par SSH.', 'Kopye yon fichye sou oswa soti nan yon lòt machin, pa SSH.', ['scp notes.txt etidyan@serveur.lan:/tmp/']);
  doc('ssh-keygen', 'ssh-keygen [-t TYPE] [-f FICHIER]', "Crée une paire de clés SSH : une clé privée (à garder secrète, droits 600) et une clé publique (.pub) à donner aux serveurs.\n-t  rsa (défaut), ed25519 ou ecdsa\nIci, les clés sont factices.",
    'Kreye yon pè kle SSH: yon kle prive (pou kenbe sekrè, dwa 600) ak yon kle piblik (.pub) pou bay sèvè yo.\n-t  rsa (defo), ed25519 oswa ecdsa\nIsit la, kle yo pa vre.', ['ssh-keygen', 'ls -l ~/.ssh']);
  ndoc('iptables', 'iptables -L | -A CHAÎNE … -j CIBLE | -D CHAÎNE N | -F | -P CHAÎNE POLITIQUE',
    "Pare-feu de Linux (root seulement).\n-L  liste les règles des chaînes INPUT, FORWARD et OUTPUT (-S : sous forme de commandes)\n-A  ajoute une règle : -p tcp --dport 22 -s ADRESSE -j ACCEPT|DROP|REJECT\n-D CHAÎNE N  supprime la règle numéro N, -F  vide tout, -P  politique par défaut",
    'Parefe Linux la (root sèlman).\n-L  bay lis règ chèn INPUT, FORWARD ak OUTPUT yo (-S: sou fòm kòmand)\n-A  ajoute yon règ: -p tcp --dport 22 -s ADRÈS -j ACCEPT|DROP|REJECT\n-D CHÈN N  efase règ nimewo N, -F  vide tout, -P  politik pa defo',
    ['sudo iptables -L', 'sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT', 'sudo iptables -P INPUT DROP']);

  /* Kategori pou `help` */
  const addTo = (frLabel, names) => { const c = CATS.find((x) => x[0].fr === frLabel); if (c) c[1] += ' ' + names; };
  addTo('Fichiers et dossiers', 'ln du locate');
  addTo('Permissions et utilisateurs', 'chgrp umask passwd useradd userdel usermod groupadd groupdel');
  addTo('Système', 'mount lsblk fdisk dmesg lsmod systemctl service crontab logger dpkg shutdown');
  addTo('Réseau (simulé)', 'mtr whois scp ssh-keygen iptables');
  addTo('Shell', 'bash');
  CATS.splice(4, 0, [{ fr: 'Processus', kr: 'Pwosesis' }, 'ps top pstree pgrep kill killall jobs fg bg nohup nice']);

  wrapHelp(Object.keys(C));
  K.sysutil = { procs, setSvc, syncAccounts, SERVICES };
})(globalThis);
