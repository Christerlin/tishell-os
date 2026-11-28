/* TiShell — configuration : réseau (ip, ifup, hostnamectl, ufw), services (sshd_config, unités systemd),
   outils (diff, cmp, xargs, zip, unzip, rsync, at) */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;
  const C = K.commands;
  const { doc, dim, tr, T, wrapHelp, CATS, strftime, readText } = K.cmdutil;
  const { NET, resolve, isIp, LISTEN } = K.netutil;
  const SERVICES = K.sysutil.SERVICES;
  const needRoot = (ctx, msg) => { if (ctx.user === 'root') return false; ctx.err(msg); return true; };
  const pad = (s, n) => String(s).padStart(n), padr = (s, n) => String(s).padEnd(n);
  const E = (e) => K.ERR[e] || e;
  const log = (sh, tag, msg, file) => { if (K.syslog) K.syslog(sh, file || 'syslog', tag, msg); };
  T.netLost = { fr: '(Simulation : la configuration faite avec `ip` est perdue au redémarrage ; pour la garder, écris-la dans /etc/network/interfaces.)', kr: '(Similasyon: konfigirasyon ou fè ak `ip` pèdi lè machin nan redemare; pou kenbe l, ekri l nan /etc/network/interfaces.)' };
  T.remote = { fr: '(Simulation : rien n\'est envoyé sur le réseau.)', kr: '(Similasyon: anyen pa voye sou rezo a.)' };
  T.atAsk = { fr: 'Donne la commande par un tube : echo "touch ~/fait.txt" | at now + 1 minute', kr: 'Bay kòmand lan nan yon tib: echo "touch ~/fait.txt" | at now + 1 minute' };

  /* ================= 1. Réseau ================= */
  const DEF = { ip: NET.ip, gw: NET.gw };
  const ipInt = (s) => s.split('.').reduce((n, x) => n * 256 + +x, 0);
  const sameNet = (a, b, m) => Math.floor(ipInt(a) / 2 ** (32 - m)) === Math.floor(ipInt(b) / 2 ** (32 - m));
  const netOf = (a, m) => { const n = Math.floor(ipInt(a) / 2 ** (32 - m)) * 2 ** (32 - m); return [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.'); };
  const bcast = (a, m) => { const n = Math.floor(ipInt(a) / 2 ** (32 - m)) * 2 ** (32 - m) + 2 ** (32 - m) - 1; return [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.'); };
  function net(sh) {
    const s = (sh.sys = sh.sys || {});
    if (!s.net) s.net = { up: true, cfg: true, addrs: [[DEF.ip, 24, 'dyn']], gw: DEF.gw, routes: [] };
    return s.net;
  }
  /** Les anciennes commandes (ifconfig, hostname -I, ping) lisent K.NET : on le tient à jour */
  function applyNet(sh) {
    const n = net(sh);
    NET.ip = n.addrs.length ? n.addrs[0][0] : DEF.ip;
    NET.mask = n.addrs.length ? n.addrs[0][1] : 24;
    NET.bcast = bcast(NET.ip, NET.mask);
    NET.gw = n.gw || DEF.gw;
    NET.hosts[1].ip = NET.ip;
  }
  const linked = (n, ip) => n.up && n.addrs.some((a) => sameNet(a[0], ip, a[1]));
  function reach(sh, ip) {
    const n = net(sh);
    if (/^127\./.test(ip) || n.addrs.some((a) => a[0] === ip)) return true;
    if (!n.up || !n.addrs.length) return false;
    return linked(n, ip) || n.routes.some((r) => sameNet(r[0], ip, r[1]) && linked(n, r[2])) || (!!n.gw && linked(n, n.gw));
  }

  const ip0 = C.ip;
  C.ip = function (ctx) {
    const sh = ctx.sh, n = net(sh), brief = ctx.args.some((x) => /^-br/.test(x));
    const a = ctx.args.filter((x) => x[0] !== '-'), obj = a[0] || '', verb = a[1] || 'show';
    const is = (w) => obj.length > 0 && w.startsWith(obj);
    const fail = (msg, rc) => { ctx.err(msg); return rc || 2; };
    const dev = () => { const i = a.indexOf('dev'); return i < 0 ? null : a[i + 1]; };
    const flags = n.up ? '<BROADCAST,MULTICAST,UP,LOWER_UP>' : '<BROADCAST,MULTICAST>', state = n.up ? 'UP' : 'DOWN';
    if (is('address')) {
      if (/^(add|del|delete|flush)$/.test(verb)) {
        if (needRoot(ctx, 'RTNETLINK answers: Operation not permitted')) return 2;
        const d = dev();
        if (!d) return fail('Not enough information: "dev" argument is required.', 1);
        if (d !== 'eth0') return fail(`Cannot find device "${d}"`, 1);
        if (verb === 'flush') { n.addrs = []; applyNet(sh); return 0; }
        const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?$/.exec(a[2] || '');
        if (!m || !isIp(m[1]) || +(m[2] || 32) > 32) return fail(`Error: any valid prefix is expected rather than "${a[2] || ''}".`, 1);
        const mask = m[2] === undefined ? 32 : +m[2], i = n.addrs.findIndex((x) => x[0] === m[1]);
        if (verb === 'add') { if (i >= 0) return fail('Error: ipv4: Address already assigned.'); n.addrs.push([m[1], mask, n.addrs.length ? 'secondary' : 'static']); } else { if (i < 0) return fail('Error: ipv4: Address not found.'); n.addrs.splice(i, 1); }
        applyNet(sh);
        return 0;
      }
      const want = a.filter((x, i) => i > 0 && !/^(show|dev)$/.test(x))[0];
      if (want && want !== 'eth0' && want !== 'lo') return fail(`Device "${want}" does not exist.`, 1);
      if (brief) {
        if (want !== 'eth0') ctx.out('lo               UNKNOWN        127.0.0.1/8 ::1/128 \n');
        if (want !== 'lo') ctx.out(`eth0             ${padr(state, 14)} ${n.addrs.map((x) => `${x[0]}/${x[1]} `).join('')}${n.up ? 'fe80::42:c0ff:fea8:12a/64 ' : ''}\n`);
        return 0;
      }
      if (want !== 'eth0') ctx.out('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host\n       valid_lft forever preferred_lft forever\n');
      if (want !== 'lo') {
        ctx.out(`2: eth0: ${flags} mtu 1500 qdisc fq_codel state ${state} group default qlen 1000\n    link/ether ${NET.mac} brd ff:ff:ff:ff:ff:ff\n`);
        n.addrs.forEach((x) => ctx.out(`    inet ${x[0]}/${x[1]} brd ${bcast(x[0], x[1])} scope global ${x[2] === 'dyn' ? 'dynamic ' : x[2] === 'secondary' ? 'secondary ' : ''}eth0\n       valid_lft ${x[2] === 'dyn' ? '85432sec preferred_lft 85432sec' : 'forever preferred_lft forever'}\n`));
        if (n.up) ctx.out('    inet6 fe80::42:c0ff:fea8:12a/64 scope link\n       valid_lft forever preferred_lft forever\n');
      }
      return 0;
    }
    if (is('link')) {
      if (verb === 'set') {
        if (needRoot(ctx, 'RTNETLINK answers: Operation not permitted')) return 2;
        const p = a.slice(2).filter((x) => x !== 'dev'), act = p[1];
        if (p[0] !== 'eth0') return fail(p[0] === 'lo' ? 'RTNETLINK answers: Operation not supported' : `Cannot find device "${p[0] || ''}"`, 1);
        if (act !== 'up' && act !== 'down') return fail(`Error: either "up" or "down" is expected, not "${act || ''}".`, 255);
        n.up = act === 'up';
        log(sh, 'kernel', n.up ? 'e1000: eth0 NIC Link is Up 1000 Mbps Full Duplex, Flow Control: RX' : 'e1000: eth0 NIC Link is Down', 'kern.log');
        return 0;
      }
      if (brief) { ctx.out(`lo               UNKNOWN        00:00:00:00:00:00 <LOOPBACK,UP,LOWER_UP> \neth0             ${padr(state, 14)} ${NET.mac} ${flags} \n`); return 0; }
      ctx.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: eth0: ${flags} mtu 1500 qdisc fq_codel state ${state} mode DEFAULT group default qlen 1000\n    link/ether ${NET.mac} brd ff:ff:ff:ff:ff:ff\n`);
      return 0;
    }
    if (is('route')) {
      if (/^(add|del|delete)$/.test(verb)) {
        if (needRoot(ctx, 'RTNETLINK answers: Operation not permitted')) return 2;
        const dst = a[2] || '', vi = a.indexOf('via'), gw = vi < 0 ? null : a[vi + 1];
        const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(dst);
        if (dst !== 'default' && !m) return fail(`Error: inet prefix is expected rather than "${dst}".`, 1);
        if (verb === 'add') {
          if (!gw || !isIp(gw)) return fail('Error: inet address is expected rather than "' + (gw || '') + '".', 1);
          if (!linked(n, gw)) return fail('Error: Nexthop has invalid gateway.');
          if (dst === 'default') { if (n.gw) return fail('RTNETLINK answers: File exists'); n.gw = gw; } else n.routes.push([netOf(m[1], +m[2]), +m[2], gw]);
        } else if (dst === 'default') { if (!n.gw) return fail('RTNETLINK answers: No such process'); n.gw = null; } else {
          const i = n.routes.findIndex((r) => r[0] === netOf(m[1], +m[2]) && r[1] === +m[2]);
          if (i < 0) return fail('RTNETLINK answers: No such process');
          n.routes.splice(i, 1);
        }
        applyNet(sh);
        return 0;
      }
      if (!n.up) return 0;
      if (n.gw && linked(n, n.gw)) ctx.out(`default via ${n.gw} dev eth0${n.addrs[0][2] === 'dyn' ? ` proto dhcp src ${n.addrs[0][0]} metric 100` : ''}\n`);
      n.addrs.filter((x, i) => n.addrs.findIndex((y) => netOf(y[0], y[1]) === netOf(x[0], x[1]) && y[1] === x[1]) === i).forEach((x) => ctx.out(`${netOf(x[0], x[1])}/${x[1]} dev eth0 proto kernel scope link src ${x[0]}${x[2] === 'dyn' ? ' metric 100' : ''}\n`));
      n.routes.forEach((r) => ctx.out(`${r[0]}/${r[1]} via ${r[2]} dev eth0\n`));
      return 0;
    }
    return ip0(ctx);
  };

  /** Lit la section eth0 de /etc/network/interfaces */
  function ifcfg(sh) {
    const f = sh.fs.get('/etc/network/interfaces');
    let cur = null, c = null;
    (f && f.t === 'f' ? U.lines(f.s) : []).forEach((l) => {
      const p = l.replace(/#.*/, '').trim().split(/\s+/);
      if (p[0] === 'iface') { cur = p[1] === 'eth0' ? (c = { method: p[3] || '' }) : null; } else if (cur && p[0] && p[1] && !/^(auto|allow-hotplug)$/.test(p[0])) cur[p[0]] = p[1];
    });
    return c;
  }
  function ifup(sh) {
    const c = ifcfg(sh), n = net(sh);
    if (!c) return 'ifup: unknown interface eth0';
    if (c.method === 'dhcp') { n.addrs = [[DEF.ip, 24, 'dyn']]; n.gw = DEF.gw; } else if (c.method === 'static') {
      const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?$/.exec(c.address || '');
      if (!m || !isIp(m[1])) return 'ifup: missing or invalid "address" for static interface eth0\nifup: failed to bring up eth0';
      const mask = m[2] ? +m[2] : c.netmask && isIp(c.netmask) ? ipInt(c.netmask).toString(2).replace(/0/g, '').length : 24;
      n.addrs = [[m[1], mask, 'static']];
      n.gw = c.gateway && isIp(c.gateway) ? c.gateway : null;
    } else return `ifup: unknown method "${c.method}" for eth0\nifup: failed to bring up eth0`;
    n.up = true; n.cfg = true; n.routes = [];
    applyNet(sh);
    return null;
  }
  function ifdown(sh) { const n = net(sh); n.up = false; n.cfg = false; n.addrs = []; n.routes = []; n.gw = null; applyNet(sh); }
  C.ifup = function (ctx) {
    const d = ctx.args.filter((x) => x[0] !== '-')[0];
    if (needRoot(ctx, 'ifup: failed to open lockfile /run/network/.ifstate.lock: Permission denied')) return 1;
    if (d !== 'eth0') { ctx.err(d ? `ifup: unknown interface ${d}` : 'ifup: no interface(s) specified\nifup: Use --help for help'); return 1; }
    if (net(ctx.sh).cfg) { ctx.err('ifup: interface eth0 already configured'); return 0; }
    const e = ifup(ctx.sh);
    if (e) { ctx.err(e); return 1; }
    return 0;
  };
  C.ifdown = function (ctx) {
    const d = ctx.args.filter((x) => x[0] !== '-')[0];
    if (needRoot(ctx, 'ifdown: failed to open lockfile /run/network/.ifstate.lock: Permission denied')) return 1;
    if (d !== 'eth0') { ctx.err(d ? `ifdown: unknown interface ${d}` : 'ifdown: no interface(s) specified\nifdown: Use --help for help'); return 1; }
    if (!net(ctx.sh).cfg) { ctx.err('ifdown: interface eth0 not configured'); return 0; }
    ifdown(ctx.sh);
    return 0;
  };

  // Les commandes réseau échouent quand l'interface est coupée, sans adresse, sans route ou sans DNS
  const UNREACH = {
    ping: (h) => ['ping: connect: Network is unreachable', 2], traceroute: () => ['traceroute: connect: Network is unreachable', 1], mtr: () => ['mtr: udp socket connect failed: Network is unreachable', 1],
    curl: (h) => [`curl: (7) Failed to connect to ${h} port 80 after 0 ms: Couldn't connect to server`, 7], wget: (h) => [`Connecting to ${h}... failed: Network is unreachable.`, 4],
    ssh: (h) => [`ssh: connect to host ${h} port 22: Network is unreachable`, 255], scp: (h) => [`ssh: connect to host ${h} port 22: Network is unreachable\nscp: Connection closed`, 255],
    nmap: (h) => [`Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn\nNmap done: 1 IP address (0 hosts up) scanned in 3.04 seconds`, 0],
  };
  const NODNS = { ping: (h) => [`ping: ${h}: Temporary failure in name resolution`, 2], curl: (h) => [`curl: (6) Could not resolve host: ${h}`, 6], wget: (h) => [`wget: unable to resolve host address ‘${h}’`, 4], ssh: (h) => [`ssh: Could not resolve hostname ${h}: Temporary failure in name resolution`, 255] };
  Object.keys(UNREACH).forEach((name) => {
    const orig = C[name];
    if (!orig) return;
    C[name] = Object.assign(function (ctx) {
      const cand = ctx.args.filter((x) => x[0] !== '-' && !/^\d+$/.test(x));
      let h = name === 'ssh' ? cand[0] : name === 'scp' ? (cand.find((x) => /:/.test(x)) || '') : cand[cand.length - 1];
      h = String(h || '').replace(/^\w+:\/\//, '').replace(/^[^@/]*@/, '').replace(/[/:].*$/, '');
      if (h && h !== 'localhost') {
        const f = ctx.fs.get('/etc/hosts'), r = ctx.fs.get('/etc/resolv.conf');
        const local = f && f.t === 'f' && new RegExp('(^|\\s)' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)', 'm').test(f.s.replace(/#.*/g, ''));
        if (!isIp(h) && !local && NODNS[name] && !(r && r.t === 'f' && /^\s*nameserver\s+\S/m.test(r.s))) { const m = NODNS[name](h); ctx.err(m[0]); return m[1]; }
        const e = resolve(ctx, h);
        if (e && !reach(ctx.sh, e.ip)) { const m = UNREACH[name](h); ctx.err(m[0]); return m[1]; }
      }
      return orig(ctx);
    }, orig);
  });

  /* ---------- nom de la machine ---------- */
  const staticHost = (sh) => { const n = sh.fs.get('/etc/hostname'); return (n && n.t === 'f' && n.s.trim()) || 'tishell'; };
  const validHost = (h) => /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,62})$/.test(h || '');
  const hostname0 = C.hostname;
  C.hostname = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-');
    if (!a.length) { if (ctx.args.length) return hostname0(ctx); ctx.out((ctx.sh.host || staticHost(ctx.sh)) + '\n'); return 0; }
    if (needRoot(ctx, 'hostname: you must be root to change the host name')) return 1;
    if (!validHost(a[0])) { ctx.err('hostname: the specified hostname is invalid'); return 1; }
    ctx.sh.host = a[0];
    return 0;
  };
  C.hostnamectl = function (ctx) {
    const sh = ctx.sh, a = ctx.args.filter((x) => x[0] !== '-');
    if (!a.length || a[0] === 'status') {
      const st = staticHost(sh);
      ctx.out(` Static hostname: ${st}\n` + (sh.host && sh.host !== st ? `Transient hostname: ${sh.host}\n` : '') + '       Icon name: computer-vm\n         Chassis: vm\n      Machine ID: 3f6c1a2e7b544d0a9c1e5a2b7d8e9f01\n         Boot ID: 3f2a9c1e7b6d4a58b0c1d2e3f4a5b6c7\n  Virtualization: tishell\nOperating System: TiShell OS\n          Kernel: Linux 6.1.0-tishell\n    Architecture: x86-64\n');
      return 0;
    }
    if (a[0] === 'hostname' && !a[1]) { ctx.out((sh.host || staticHost(sh)) + '\n'); return 0; }
    if (a[0] !== 'set-hostname' && a[0] !== 'hostname') { ctx.err(`Unknown command verb ${a[0]}.`); return 1; }
    if (!a[1]) { ctx.err('Too few arguments.'); return 1; }
    if (needRoot(ctx, 'Could not set static hostname: Interactive authentication required.')) return 1;
    if (!validHost(a[1])) { ctx.err('Invalid hostname specified.'); return 1; }
    const n = sh.fs.get('/etc/hostname');
    if (n && n.t === 'f') n.s = a[1] + '\n'; else sh.fs.forcePut('/etc/hostname', K.F(a[1] + '\n', 'root', 0o644), 'root');
    sh.host = a[1];
    log(sh, 'systemd-hostnamed[2210]', `Hostname set to <${a[1]}> (static)`);
    return 0;
  };

  /* ---------- ufw ---------- */
  const UFW_APPS = { ssh: '22/tcp', openssh: '22/tcp', http: '80/tcp', https: '443/tcp', ftp: '21/tcp', smtp: '25/tcp', dns: '53', mysql: '3306/tcp', www: '80/tcp' };
  function ufw(sh) { const s = (sh.sys = sh.sys || {}); if (!s.ufw) s.ufw = { on: false, in: 'deny', out: 'allow', rules: [] }; return s.ufw; }
  function ufwSync(sh) {
    const u = ufw(sh), fs = sh.fs;
    if (!fs.get('/etc')) return;
    fs.forcePut('/etc/ufw/ufw.conf', K.F(`# /etc/ufw/ufw.conf\n#\n# Set to yes to start on boot.\nENABLED=${u.on ? 'yes' : 'no'}\nLOGLEVEL=low\n`, 'root', 0o644), 'root');
    fs.forcePut('/etc/ufw/user.rules', K.F('*filter\n### RULES ###\n' + u.rules.map((r) => `### tuple ### ${r.act} ${r.proto || 'any'} ${r.port || 'any'} 0.0.0.0/0 any ${r.from || '0.0.0.0/0'} in\n`).join('') + '### END RULES ###\nCOMMIT\n', 'root', 0o640), 'root');
    fs.forcePut('/etc/default/ufw', K.F(`IPV6=yes\nDEFAULT_INPUT_POLICY="${u.in === 'allow' ? 'ACCEPT' : u.in === 'reject' ? 'REJECT' : 'DROP'}"\nDEFAULT_OUTPUT_POLICY="${u.out === 'allow' ? 'ACCEPT' : 'DROP'}"\n`, 'root', 0o644), 'root');
  }
  C.ufw = function (ctx) {
    const sh = ctx.sh, a = ctx.args.filter((x) => x !== '--force' && x !== '-f'), u = ufw(sh), act = a[0];
    const fail = (m) => { ctx.err('ERROR: ' + m); return 1; };
    if (!act) { ctx.err('Usage: ufw COMMAND\n\nCommands:\n enable | disable | status [verbose|numbered] | default allow|deny incoming|outgoing\n allow|deny|reject|limit PORT[/PROTO]|SERVICE | allow from ADDRESS [to any port PORT]\n delete RULE|NUM | reset | reload'); return 1; }
    if (needRoot(ctx, 'ERROR: You need to be root to run this script')) return 1;
    const to = (r) => (r.port ? r.port + (r.proto ? '/' + r.proto : '') : 'Anywhere');
    if (act === 'status') {
      if (!u.on) { ctx.out('Status: inactive\n'); return 0; }
      const num = a[1] === 'numbered', verb = a[1] === 'verbose';
      ctx.out('Status: active\n' + (verb ? `Logging: on (low)\nDefault: ${u.in} (incoming), ${u.out} (outgoing), disabled (routed)\nNew profiles: skip\n` : ''));
      if (!u.rules.length) return 0;
      ctx.out(`\n${num ? '     ' : ''}To                         Action      From\n${num ? '     ' : ''}--                         ------      ----\n`);
      u.rules.forEach((r, i) => ctx.out(`${num ? `[${pad(i + 1, 2)}] ` : ''}${padr(to(r), 26)} ${padr(r.act.toUpperCase() + (num || verb ? ' IN' : ''), 11)} ${r.from || 'Anywhere'}\n`));
      ctx.out('\n');
      return 0;
    }
    if (act === 'enable' || act === 'disable') { u.on = act === 'enable'; ufwSync(sh); ctx.out(u.on ? 'Firewall is active and enabled on system startup\n' : 'Firewall stopped and disabled on system startup\n'); log(sh, 'ufw', u.on ? 'firewall enabled' : 'firewall disabled'); return 0; }
    if (act === 'reload') { ctx.out(u.on ? 'Firewall reloaded\n' : 'Firewall not enabled (skipping reload)\n'); return 0; }
    if (act === 'reset') { sh.sys.ufw = null; ufwSync(sh); ctx.out('Resetting all rules to installed defaults.\n'); return 0; }
    if (act === 'default') {
      const dir = a[2] || 'incoming';
      if (!/^(allow|deny|reject)$/.test(a[1] || '') || !/^(incoming|outgoing)$/.test(dir)) return fail('Invalid syntax\n\nUsage: ufw default allow|deny|reject incoming|outgoing');
      u[dir === 'incoming' ? 'in' : 'out'] = a[1]; ufwSync(sh);
      ctx.out(`Default ${dir} policy changed to '${a[1]}'\n(be sure to update your rules accordingly)\n`);
      return 0;
    }
    const parse = (p) => {
      const r = { act: p[0] };
      let rest = p.slice(1).filter((x) => x !== 'in');
      if (rest[0] === 'from') { if (rest[1] !== 'any') { if (!/^\d+\.\d+\.\d+\.\d+(\/\d+)?$/.test(rest[1] || '')) return 'Bad source address'; r.from = rest[1]; } rest = rest.slice(2); }
      if (rest[0] === 'to') rest = rest.slice(2);
      if (rest[0] === 'port') { r.port = rest[1]; rest = rest.slice(2); if (rest[0] === 'proto') { r.proto = rest[1]; rest = rest.slice(2); } } else if (rest.length) {
        let s = rest[0];
        if (!/^\d/.test(s)) { s = UFW_APPS[s.toLowerCase()]; if (!s) return `Could not find a profile matching '${rest[0]}'`; }
        const m = /^(\d+(?::\d+)?)(?:\/(tcp|udp))?$/.exec(s);
        if (!m) return 'Bad port';
        r.port = m[1]; if (m[2]) r.proto = m[2];
        rest = rest.slice(1);
      }
      if (rest.length || (!r.port && !r.from)) return 'Invalid syntax';
      if (r.port && r.port.split(':').some((x) => !/^\d+$/.test(x) || +x < 1 || +x > 65535)) return 'Bad port';
      if (r.proto && !/^(tcp|udp)$/.test(r.proto)) return 'Unsupported protocol \'' + r.proto + '\'';
      return r;
    };
    const same = (x, y) => x.act === y.act && x.port === y.port && x.proto === y.proto && x.from === y.from;
    if (act === 'delete') {
      let i = -1;
      if (/^\d+$/.test(a[1] || '')) i = +a[1] - 1; else { const r = parse(a.slice(1)); if (typeof r === 'string') return fail(r); i = u.rules.findIndex((x) => same(x, r)); }
      if (!u.rules[i]) return fail(/^\d+$/.test(a[1] || '') ? `Could not find rule '${a[1]}'` : 'Could not delete non-existent rule');
      u.rules.splice(i, 1); ufwSync(sh);
      ctx.out('Rule deleted\n');
      return 0;
    }
    if (/^(allow|deny|reject|limit)$/.test(act)) {
      const r = parse(a);
      if (typeof r === 'string') return fail(r);
      if (u.rules.some((x) => same(x, r))) { ctx.out('Skipping adding existing rule\n'); return 0; }
      u.rules.push(r); ufwSync(sh);
      ctx.out(u.on ? 'Rule added\n' : 'Rules updated\n');
      return 0;
    }
    return fail('Invalid syntax');
  };

  /* ================= 2. Services ================= */
  const SSHD_CONF = '# This is the sshd server system-wide configuration file.  See\n# sshd_config(5) for more information.\n\nInclude /etc/ssh/sshd_config.d/*.conf\n\n#Port 22\n#AddressFamily any\n#ListenAddress 0.0.0.0\n\n# Authentication:\n#LoginGraceTime 2m\n#PermitRootLogin prohibit-password\n#MaxAuthTries 6\n#PubkeyAuthentication yes\n#PasswordAuthentication yes\n#PermitEmptyPasswords no\n\nKbdInteractiveAuthentication no\nUsePAM yes\nX11Forwarding yes\nPrintMotd no\nAcceptEnv LANG LC_*\nSubsystem\tsftp\t/usr/lib/openssh/sftp-server\n';
  const SSHD_KEYS = 'port listenaddress addressfamily permitrootlogin passwordauthentication pubkeyauthentication permitemptypasswords maxauthtries maxsessions x11forwarding allowusers denyusers allowgroups denygroups usepam kbdinteractiveauthentication challengeresponseauthentication printmotd acceptenv subsystem include logingracetime clientaliveinterval clientalivecountmax banner hostkey syslogfacility loglevel strictmodes authorizedkeysfile usedns tcpkeepalive allowtcpforwarding gatewayports match protocol'.split(' ');
  const YESNO = { passwordauthentication: 1, pubkeyauthentication: 1, permitemptypasswords: 1, x11forwarding: 1, usepam: 1, printmotd: 1, usedns: 1, strictmodes: 1 };
  /** → {errs: [lignes], cfg: {clé: valeur}} */
  function sshdCheck(sh) {
    const f = sh.fs.get('/etc/ssh/sshd_config'), errs = [], cfg = { port: '22', permitrootlogin: 'prohibit-password', passwordauthentication: 'yes', pubkeyauthentication: 'yes', maxauthtries: '6' }, seen = {};
    if (!f || f.t !== 'f') return { errs: ['/etc/ssh/sshd_config: No such file or directory'], cfg };
    let bad = 0;
    U.lines(f.s).forEach((l, i) => {
      const p = l.replace(/#.*/, '').trim().split(/[\s=]+/), k = (p[0] || '').toLowerCase(), v = p[1] || '';
      if (!k) return;
      const where = `/etc/ssh/sshd_config line ${i + 1}:`;
      if (!SSHD_KEYS.includes(k)) { errs.push(`/etc/ssh/sshd_config: line ${i + 1}: Bad configuration option: ${p[0]}`); bad++; return; }
      if (!v && k !== 'match') { errs.push(`${where} missing argument.`); return; }
      if (k === 'port' && !(/^\d+$/.test(v) && +v >= 1 && +v <= 65535)) { errs.push(`${where} Badly formatted port number.`); return; }
      if (k === 'maxauthtries' && !/^\d+$/.test(v)) { errs.push(`${where} integer value invalid.`); return; }
      if ((YESNO[k] && !/^(yes|no)$/.test(v)) || (k === 'permitrootlogin' && !/^(yes|no|prohibit-password|without-password|forced-commands-only)$/.test(v))) { errs.push(`${where} unsupported option "${v}".`); return; }
      if (!seen[k]) { seen[k] = 1; cfg[k] = v; }
    });
    if (bad) errs.push(`/etc/ssh/sshd_config: terminating, ${bad} bad configuration options`);
    return { errs, cfg };
  }
  function setSshPort(sh, port) {
    sh.sys.sshPort = port;
    LISTEN.forEach((l) => { if (l[2] === 'sshd') l[1] = l[0] === 'tcp6' ? ':::' + port : '0.0.0.0:' + port; });
    [NET.hosts[0], NET.hosts[1]].forEach((h) => { const p = h.ports.find((x) => x[1] === 'ssh'); if (p) p[0] = port; });
  }
  C.sshd = function (ctx) {
    if (needRoot(ctx, 'sshd: no hostkeys available -- exiting.')) return 1;
    const r = sshdCheck(ctx.sh);
    if (ctx.args.includes('-t') || ctx.args.includes('-T')) {
      if (r.errs.length) { r.errs.forEach((e) => ctx.err(e)); return 255; }
      if (ctx.args.includes('-T')) Object.keys(r.cfg).forEach((k) => ctx.out(`${k} ${r.cfg[k]}\n`));
      return 0;
    }
    ctx.err('sshd re-exec requires execution with an absolute path');
    ctx.err(dim('sudo sshd -t ; sudo systemctl restart ssh'));
    return 255;
  };

  /* ---------- unités systemd ---------- */
  const WANTS = '/etc/systemd/system/multi-user.target.wants';
  const BUILTIN = Object.keys(SERVICES);
  SERVICES.networking = { desc: 'Raise network interfaces', bin: 'ifup', procs: [] };
  const svcName = (n) => { const x = String(n || '').replace(/\.service$/, ''); return { sshd: 'ssh', cupsd: 'cups', crond: 'cron' }[x] || x; };
  const unitPath = (s) => (SERVICES[s] && SERVICES[s].path) || `/lib/systemd/system/${s}.service`;
  const enabled = (sh, s) => { const d = sh.fs.get(WANTS); return !!(d && d.t === 'd' && d.c[s + '.service']); };
  K.unitEnabled = enabled;
  K.unitPath = unitPath;
  function ini(text) {
    const o = {};
    let sec = '';
    U.lines(text).forEach((l) => { l = l.trim(); const m = /^\[(\w+)\]$/.exec(l); if (m) sec = m[1]; else if (l && !/^[#;]/.test(l)) { const i = l.indexOf('='); if (i > 0) o[sec + '.' + l.slice(0, i).trim()] = l.slice(i + 1).trim(); } });
    return o;
  }
  /** Relit /etc/systemd/system/*.service (au démarrage et à `systemctl daemon-reload`) */
  function loadUnits(sh, verbose) {
    const d = sh.fs.get('/etc/systemd/system');
    Object.keys(SERVICES).forEach((s) => { if (SERVICES[s].custom) delete SERVICES[s]; });
    if (!d || d.t !== 'd') return;
    Object.keys(d.c).sort().forEach((f, k) => {
      const n = d.c[f], m = /^([\w@.-]+)\.service$/.exec(f);
      if (!m || n.t !== 'f' || SERVICES[m[1]]) return;
      const u = ini(n.s), exec = u['Service.ExecStart'];
      if (!exec) { if (verbose) log(sh, 'systemd[1]', `${f}: Service has no ExecStart=, ExecStop=, or SuccessAction=. Refusing.`); return; }
      const user = K.USERS[u['Service.User']] ? u['Service.User'] : 'root';
      SERVICES[m[1]] = { desc: u['Unit.Description'] || f, bin: U.basename(exec.split(/\s+/)[0]), procs: [[user, exec, 520 + k]], custom: true, path: '/etc/systemd/system/' + f, exec };
      if (!(m[1] in sh.services)) sh.services[m[1]] = false;
    });
  }
  /** Ce qui empêche un service de démarrer : erreur de configuration ou programme introuvable. → true si échec */
  function startFails(sh, s) {
    if (s === 'ssh') {
      const r = sshdCheck(sh);
      r.errs.forEach((e) => log(sh, 'sshd[2301]', e));
      if (r.errs.length) log(sh, 'systemd[1]', 'ssh.service: Control process exited, code=exited, status=255/EXCEPTION');
      return r.errs.length > 0;
    }
    const d = SERVICES[s];
    if (d && d.custom) {
      const p = d.exec.split(/\s+/)[0], n = sh.fs.get(p), why = !n ? 'No such file or directory' : n.t !== 'f' || !(n.m & 0o111) ? 'Permission denied' : null;
      if (why) { log(sh, 'systemd[1]', `${s}.service: Failed at step EXEC spawning ${p}: ${why}`); log(sh, 'systemd[1]', `${s}.service: Main process exited, code=exited, status=203/EXEC`); return true; }
    }
    return false;
  }
  function started(sh, s) {
    if (s === 'ssh') setSshPort(sh, +sshdCheck(sh).cfg.port);
    if (s === 'networking') { ifdown(sh); const e = ifup(sh); if (e) log(sh, 'ifup[2390]', e.split('\n')[0]); }
  }
  const sc0 = C.systemctl;
  C.systemctl = function (ctx) {
    const sh = ctx.sh, now = ctx.args.includes('--now'), a = ctx.args.filter((x) => x[0] !== '-'), act = a[0];
    const units = a.slice(1).map(svcName);
    const unknown = (u) => { ctx.err(`Unit ${u}.service could not be found.`); return 5; };
    if (act === 'daemon-reload') { if (needRoot(ctx, 'Failed to reload daemon: Interactive authentication required.')) return 1; loadUnits(sh, true); return 0; }
    if (act === 'cat') {
      let rc = 0;
      units.forEach((u) => { const n = SERVICES[u] && sh.fs.get(unitPath(u)); if (!n || n.t !== 'f') { rc = unknown(u) && 1; return; } ctx.out(`# ${unitPath(u)}\n${n.s}`); });
      return rc;
    }
    if (act === 'list-unit-files') {
      ctx.out('UNIT FILE                 STATE    PRESET\n');
      Object.keys(SERVICES).sort().forEach((s) => ctx.out(`${padr(s + '.service', 25)} ${padr(enabled(sh, s) ? 'enabled' : 'disabled', 8)} enabled\n`));
      ctx.out(`\n${Object.keys(SERVICES).length} unit files listed.\n`);
      return 0;
    }
    if (/^(enable|disable|is-enabled)$/.test(act) && units.length) {
      let rc = 0;
      for (const u of units) {
        if (!SERVICES[u]) { rc = act === 'is-enabled' ? (ctx.err(`Failed to get unit file state for ${u}.service: No such file or directory`), 1) : (ctx.err(`Failed to ${act} unit: Unit file ${u}.service does not exist.`), 1); continue; }
        const link = `${WANTS}/${u}.service`, on = enabled(sh, u);
        if (act === 'is-enabled') { ctx.out((on ? 'enabled' : 'disabled') + '\n'); if (!on) rc = 1; continue; }
        if (needRoot(ctx, `Failed to ${act} unit: Interactive authentication required.`)) return 1;
        if (act === 'enable' && !on) { sh.fs.forcePut(link, K.L(unitPath(u)), 'root'); ctx.err(`Created symlink ${link} → ${unitPath(u)}.`); }
        if (act === 'disable' && on) { sh.fs.forceDel(link); ctx.err(`Removed "${link}".`); }
        if (now) rc = C.systemctl(Object.assign({}, ctx, { args: [act === 'enable' ? 'start' : 'stop', u] })) || rc;
      }
      return rc;
    }
    if (/^(start|restart|reload)$/.test(act) && units.length && ctx.user === 'root') {
      let rc = 0;
      const ok = [], same = [];
      units.forEach((u) => {
        if (!SERVICES[u]) { rc = unknown(u); return; }
        if (act === 'start' && sh.services[u] !== false && u !== 'networking') { ok.push(u); same.push(u); return; }
        if (startFails(sh, u)) {
          if (act !== 'reload') K.sysutil.setSvc(sh, u, false);
          ctx.err(`Job for ${u}.service failed because the control process exited with error code.\nSee "systemctl status ${u}.service" and "journalctl -xeu ${u}.service" for details.`);
          rc = 1;
        } else ok.push(u);
      });
      if (ok.length) { rc = sc0(Object.assign({}, ctx, { args: [act].concat(ok) })) || rc; ok.filter((u) => !same.includes(u)).forEach((u) => started(sh, u)); }
      return rc;
    }
    return sc0(ctx);
  };
  Object.assign(C.systemctl, sc0);
  const service0 = C.service;
  C.service = Object.assign(function (ctx) {
    const a = ctx.args;
    if (a.length >= 2 && SERVICES[svcName(a[0])] && /^(start|restart|reload)$/.test(a[1])) return C.systemctl(Object.assign({}, ctx, { args: [a[1], a[0]] }));
    return service0(ctx);
  }, service0);

  /* ================= 3. Outils ================= */
  /* ---------- diff, cmp ---------- */
  const splitLines = (t) => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
  /** Suite d'opérations [' '|'-'|'+', ligne] par plus longue sous-séquence commune */
  function diffOps(A, B, key) {
    const n = A.length, m = B.length, ka = A.map(key), kb = B.map(key), ops = [];
    if (n * m > 4e6) return A.map((l) => ['-', l]).concat(B.map((l) => ['+', l]));
    const L = [];
    for (let i = 0; i <= n; i++) L.push(new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = ka[i] === kb[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) { if (ka[i] === kb[j]) { ops.push([' ', A[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) ops.push(['-', A[i++]]); else ops.push(['+', B[j++]]); }
    while (i < n) ops.push(['-', A[i++]]);
    while (j < m) ops.push(['+', B[j++]]);
    return ops;
  }
  function diffText(ops, unified, la, lb) {
    let out = '', a = 0, b = 0;
    const pos = ops.map((o) => { const p = [a, b]; if (o[0] !== '+') a++; if (o[0] !== '-') b++; return p; });
    if (!unified) {
      for (let k = 0; k < ops.length;) {
        if (ops[k][0] === ' ') { k++; continue; }
        let e = k;
        while (e < ops.length && ops[e][0] !== ' ') e++;
        const del = ops.slice(k, e).filter((o) => o[0] === '-'), add = ops.slice(k, e).filter((o) => o[0] === '+'), a1 = pos[k][0], b1 = pos[k][1];
        const rng = (s, c) => (c > 1 ? `${s + 1},${s + c}` : String(c ? s + 1 : s));
        out += `${rng(a1, del.length)}${del.length && add.length ? 'c' : del.length ? 'd' : 'a'}${rng(b1, add.length)}\n` + del.map((o) => '< ' + o[1] + '\n').join('') + (del.length && add.length ? '---\n' : '') + add.map((o) => '> ' + o[1] + '\n').join('');
        k = e;
      }
      return out;
    }
    const changed = ops.map((o, k) => (o[0] === ' ' ? -1 : k)).filter((k) => k >= 0);
    let k = 0;
    out = `--- ${la}\n+++ ${lb}\n`;
    while (k < changed.length) {
      let s = Math.max(0, changed[k] - 3), e = changed[k];
      while (k + 1 < changed.length && changed[k + 1] - e <= 6) e = changed[++k];
      e = Math.min(ops.length - 1, e + 3); k++;
      const part = ops.slice(s, e + 1), na = part.filter((o) => o[0] !== '+').length, nb = part.filter((o) => o[0] !== '-').length;
      out += `@@ -${na ? pos[s][0] + 1 : pos[s][0]}${na === 1 ? '' : ',' + na} +${nb ? pos[s][1] + 1 : pos[s][1]}${nb === 1 ? '' : ',' + nb} @@\n` + part.map((o) => o[0] + o[1] + '\n').join('');
    }
    return out;
  }
  C.diff = function (ctx) {
    const o = {}, files = [];
    for (const x of ctx.args) {
      if (x === '--') continue;
      if (/^--/.test(x)) { const k = { '--unified': 'u', '--brief': 'q', '--recursive': 'r', '--ignore-case': 'i', '--ignore-all-space': 'w', '--report-identical-files': 's' }[x]; if (!k) { ctx.err(`diff: unrecognized option '${x}'\ndiff: Try 'diff --help' for more information.`); return 2; } o[k] = 1; } else if (x[0] === '-' && x.length > 1) { for (const c of x.slice(1)) { if (!'uqriwsNbB'.includes(c)) { ctx.err(`diff: invalid option -- '${c}'\ndiff: Try 'diff --help' for more information.`); return 2; } o[c] = 1; } } else files.push(x);
    }
    if (files.length !== 2) { ctx.err(files.length < 2 ? `diff: missing operand after '${files[0] || 'diff'}'\ndiff: Try 'diff --help' for more information.` : `diff: extra operand '${files[2]}'`); return 2; }
    const fs = ctx.fs, key = (l) => { let s = l; if (o.i) s = s.toLowerCase(); if (o.w) s = s.replace(/\s+/g, ''); else if (o.b) s = s.replace(/\s+/g, ' ').trimEnd(); return s; };
    let rc = 0;
    const stamp = (n) => strftime('%Y-%m-%d %H:%M:%S', new Date(n.mt || Date.now())) + '.000000000 -0500';
    const cmpFiles = (pa, pb, na, nb, head) => {
      if (!fs.can(na, ctx.user, 'r') || !fs.can(nb, ctx.user, 'r')) { ctx.err(`diff: ${fs.can(na, ctx.user, 'r') ? pb : pa}: Permission denied`); rc = 2; return; }
      const ops = diffOps(splitLines(na.s), splitLines(nb.s), key);
      if (!ops.some((x) => x[0] !== ' ')) { if (o.s) ctx.out(`Files ${pa} and ${pb} are identical\n`); return; }
      rc = rc || 1;
      if (o.q) { ctx.out(`Files ${pa} and ${pb} differ\n`); return; }
      ctx.out((head ? `diff ${o.u ? '-ur' : '-r'} ${pa} ${pb}\n` : '') + diffText(ops, o.u, `${pa}\t${stamp(na)}`, `${pb}\t${stamp(nb)}`));
    };
    const walk = (pa, pb, na, nb, head) => {
      if (na.t === 'd' && nb.t === 'd') {
        Array.from(new Set(Object.keys(na.c).concat(Object.keys(nb.c)))).sort().forEach((name) => {
          const x = na.c[name], y = nb.c[name];
          if (!x || !y) { ctx.out(`Only in ${x ? pa : pb}: ${name}\n`); rc = rc || 1; return; }
          if (x.t === 'd' && y.t === 'd' && !o.r) { ctx.out(`Common subdirectories: ${pa}/${name} and ${pb}/${name}\n`); return; }
          if (x.t !== y.t) { ctx.out(`File ${pa}/${name} is a ${x.t === 'd' ? 'directory' : 'regular file'} while file ${pb}/${name} is a ${y.t === 'd' ? 'directory' : 'regular file'}\n`); rc = rc || 1; return; }
          walk(`${pa}/${name}`, `${pb}/${name}`, x, y, true);
        });
      } else if (na.t === 'f' && nb.t === 'f') cmpFiles(pa, pb, na, nb, head);
    };
    const get = (p) => { if (p === '-') return { p, n: K.F(ctx.stdin || '') }; const lk = fs.lookup(ctx.abs(p), ctx.user); if (lk.e) { ctx.err(`diff: ${p}: ${E(lk.e)}`); return null; } return { p: p.replace(/(.)\/+$/, '$1'), n: lk.n }; };
    let A = get(files[0]), B = get(files[1]);
    if (!A || !B) return 2;
    const into = (D, F) => { const n = D.n.c[U.basename(F.p)]; if (!n) { ctx.err(`diff: ${D.p}/${U.basename(F.p)}: No such file or directory`); return null; } return { p: `${D.p}/${U.basename(F.p)}`, n }; };
    if (A.n.t === 'd' && B.n.t !== 'd') A = into(A, B); else if (B.n.t === 'd' && A.n.t !== 'd') B = into(B, A);
    if (!A || !B) return 2;
    walk(A.p, B.p, A.n, B.n, false);
    return rc;
  };
  C.cmp = function (ctx) {
    const silent = ctx.args.some((x) => /^-\w*s|--silent|--quiet/.test(x)), f = ctx.args.filter((x) => x[0] !== '-' || x === '-');
    if (f.length < 2) { ctx.err(`cmp: missing operand after '${f[0] || 'cmp'}'\ncmp: Try 'cmp --help' for more information.`); return 2; }
    const a = f[0] === '-' ? ctx.stdin || '' : readText(ctx, f[0], 'cmp'), b = f[1] === '-' ? ctx.stdin || '' : readText(ctx, f[1], 'cmp');
    if (a === null || b === null) return 2;
    if (a === b) return 0;
    let i = 0, line = 1;
    while (i < a.length && i < b.length && a[i] === b[i]) { if (a[i] === '\n') line++; i++; }
    if (!silent) { if (i >= a.length || i >= b.length) ctx.err(`cmp: EOF on ${i >= a.length ? f[0] : f[1]} after byte ${U.bytes(a.slice(0, i))}${line > 1 ? `, line ${line - 1}` : ''}`); else ctx.out(`${f[0]} ${f[1]} differ: byte ${U.bytes(a.slice(0, i)) + 1}, line ${line}\n`); }
    return 1;
  };

  /* ---------- xargs ---------- */
  C.xargs = function (ctx) {
    const a = ctx.args.slice(), o = {};
    while (a.length && a[0][0] === '-' && a[0].length > 1) {
      const x = a.shift(), k = x[1];
      if (x === '--') break;
      if ('nILdP'.includes(k)) o[k] = x.length > 2 ? x.slice(2) : a.shift();
      else if ('0trp'.includes(k)) x.slice(1).split('').forEach((c) => { o[c] = true; });
      else if (x === '--null') o['0'] = true; else if (x === '--no-run-if-empty') o.r = true; else if (x === '--verbose') o.t = true;
      else { ctx.err(`xargs: invalid option -- '${k}'\nTry 'xargs --help' for more information.`); return 1; }
    }
    if (o.I === undefined && o.i) o.I = '{}';
    const cmd = a.length ? a : ['echo'], input = ctx.stdin || '';
    let items;
    if (o['0']) items = input.split('\0').filter(Boolean);
    else if (o.d !== undefined) items = input.replace(/\n$/, '').split(o.d === '\\n' ? '\n' : o.d).filter((x) => x !== '');
    else if (o.I !== undefined || o.L !== undefined) items = input.split('\n').map((l) => l.trim()).filter(Boolean);
    else { items = []; input.replace(/"([^"]*)"|'([^']*)'|(\S+)/g, (m, p, q, r) => { items.push(p !== undefined ? p : q !== undefined ? q : r); return ''; }); }
    const n = +(o.n || o.L || 0);
    if (o.n !== undefined && !(n >= 1)) { ctx.err(`xargs: value 1 for -n option should be >= 1`); return 1; }
    if (!items.length && (o.r || o.I !== undefined)) return 0;
    const runs = [];
    if (o.I !== undefined) items.forEach((it) => runs.push(cmd.map((c) => c.split(o.I).join(it))));
    else if (n) for (let i = 0; i < Math.max(items.length, 1); i += n) runs.push(cmd.concat(items.slice(i, i + n)));
    else runs.push(cmd.concat(items));
    let rc = 0;
    for (const argv of runs.slice(0, 2000)) {
      if (o.t) ctx.err(argv.join(' '));
      const r = ctx.sh.invoke(argv, null, ctx.tty, ctx.o);
      if (r === 127) return 127;
      if (r) rc = 123;
    }
    return rc;
  };

  /* ---------- zip, unzip ---------- */
  const ZIP = 'ZIPSIM1\n';
  const mkdirp = (fs, abs, user) => { let cur = ''; for (const p of abs.split('/').filter(Boolean)) { cur += '/' + p; if (!fs.get(cur)) { const e = fs.mkdir(cur, user); if (e) return e; } } return null; };
  const readZip = (n) => { try { return n && n.t === 'f' && n.s.startsWith(ZIP) ? JSON.parse(n.s.slice(ZIP.length)) : null; } catch (e) { return null; } };
  C.zip = function (ctx) {
    const fs = ctx.fs, flags = ctx.args.filter((x) => /^-\w+$/.test(x)).join(''), a = ctx.args.filter((x) => !/^-\w+$/.test(x));
    const bad = flags.replace(/[-rqv9u]/g, '');
    if (bad) { ctx.err(`zip error: Invalid command arguments (short option '${bad[0]}' not supported)`); return 16; }
    if (a.length < 2) { ctx.err(a.length ? `\nzip error: Nothing to do! (${a[0]})` : 'zip: usage: zip [-r] [-q] archive.zip file...'); return a.length ? 12 : 16; }
    const name = /\.[^/.]+$/.test(a[0]) ? a[0] : a[0] + '.zip', abs = ctx.abs(name), quiet = flags.includes('q');
    const entries = readZip(fs.get(abs)) || [];
    let added = 0;
    const put = (e) => { const i = entries.findIndex((x) => x.p === e.p); if (i >= 0) entries[i] = e; else entries.push(e); added++; };
    const add = (p, n) => {
      if (!fs.can(n, ctx.user, 'r')) { ctx.err(`\tzip warning: Permission denied: ${p}`); return; }
      if (n.t === 'd') {
        put({ p: p + '/', t: 'd', m: n.m });
        if (!quiet) ctx.out(`  adding: ${p}/ (stored 0%)\n`);
        if (flags.includes('r')) Object.keys(n.c).sort().forEach((k) => add(`${p}/${k}`, n.c[k]));
      } else if (n.t === 'f') {
        put({ p, t: 'f', m: n.m, s: n.s, mt: n.mt, z: fs.size(n) });
        if (!quiet) ctx.out(`  adding: ${p} (${fs.size(n) > 40 ? `deflated ${30 + (fs.size(n) * 7) % 45}%` : 'stored 0%'})\n`);
      }
    };
    a.slice(1).forEach((f) => {
      const lk = fs.lookup(ctx.abs(f), ctx.user);
      if (lk.e) { ctx.err(`\tzip warning: name not matched: ${f}`); return; }
      if (ctx.abs(f) !== abs) add(f.replace(/^(\.\/|\/)+/, '').replace(/\/+$/, ''), lk.n);
    });
    if (!added) { ctx.err(`\nzip error: Nothing to do! (${name})`); return 12; }
    const e = fs.writeFile(abs, ZIP + JSON.stringify(entries), ctx.user);
    if (e) { ctx.err(`zip I/O error: ${E(e)}\nzip error: Could not create output file (${name})`); return 15; }
    fs.get(abs).sz = 22 + entries.reduce((s, x) => s + 110 + Math.ceil((x.z || 0) * 0.6), 0);
    return 0;
  };
  C.unzip = function (ctx) {
    const fs = ctx.fs, a = ctx.args.slice(), o = {};
    const rest = [];
    while (a.length) { const x = a.shift(); if (x === '-d') o.d = a.shift(); else if (/^-[loqnv]+$/.test(x)) x.slice(1).split('').forEach((c) => { o[c] = 1; }); else if (x[0] === '-' && x.length > 1) { ctx.err(`error:  unzip option '${x}' is not simulated (use -l, -o, -q, -d DIR)`); return 10; } else rest.push(x); }
    if (!rest.length) { ctx.err('UnZip 6.00, simulated. Usage: unzip [-l] [-o] [-q] file[.zip] [-d exdir]'); return 0; }
    let name = rest[0], n = fs.get(ctx.abs(name));
    if (!n && fs.get(ctx.abs(name + '.zip'))) { name += '.zip'; n = fs.get(ctx.abs(name)); }
    if (!n) { ctx.err(`unzip:  cannot find or open ${name}, ${name}.zip or ${name}.ZIP.`); return 9; }
    if (n.t !== 'f' || !fs.can(n, ctx.user, 'r')) { ctx.err(`unzip:  cannot find or open ${name}: Permission denied`); return 9; }
    const entries = readZip(n);
    if (!entries) { ctx.err(`Archive:  ${name}\n  End-of-central-directory signature not found.  Either this file is not\n  a zipfile, or it constitutes one disk of a multi-part archive.\nunzip:  cannot find zipfile directory in one of ${name} or\n        ${name}.zip, and cannot find ${name}.ZIP, period.`); return 9; }
    const want = rest.slice(1), list = want.length ? entries.filter((e) => want.some((w) => e.p === w || e.p.startsWith(w.replace(/\/?$/, '/')))) : entries;
    if (!o.q) ctx.out(`Archive:  ${name}\n`);
    if (o.l) {
      ctx.out('  Length      Date    Time    Name\n---------  ---------- -----   ----\n');
      list.forEach((e) => ctx.out(`${pad(e.z || 0, 9)}  ${strftime('%Y-%m-%d %H:%M', new Date(e.mt || n.mt))}   ${e.p}\n`));
      ctx.out(`---------                     -------\n${pad(list.reduce((s, e) => s + (e.z || 0), 0), 9)}                     ${list.length} file${list.length === 1 ? '' : 's'}\n`);
      return 0;
    }
    const base = ctx.abs(o.d || '.');
    let rc = 0, err = mkdirp(fs, base, ctx.user);
    if (err) { ctx.err(`checkdir:  cannot create extraction directory: ${o.d}\n           ${E(err)}`); return 2; }
    list.forEach((e) => {
      const dest = (base === '/' ? '' : base) + '/' + e.p.replace(/\/$/, '');
      if (e.t === 'd') { if (!fs.get(dest)) { err = mkdirp(fs, dest, ctx.user); if (!err && !o.q) ctx.out(`   creating: ${(o.d ? o.d.replace(/\/?$/, '/') : '') + e.p}\n`); } } else {
        if (fs.get(dest) && !o.o) { if (!o.n) ctx.err(`replace ${e.p}? (not asked here: use -o to overwrite) — skipped`); return; }
        err = mkdirp(fs, dest.slice(0, dest.lastIndexOf('/')) || '/', ctx.user) || fs.writeFile(dest, e.s, ctx.user);
        if (!err) { const f = fs.get(dest); f.m = e.m; if (e.mt) f.mt = e.mt; if (!o.q) ctx.out(`  inflating: ${(o.d ? o.d.replace(/\/?$/, '/') : '') + e.p}\n`); }
      }
      if (err) { ctx.err(`error:  cannot create ${dest}\n        ${E(err)}`); rc = 50; err = null; }
    });
    return rc;
  };

  /* ---------- rsync (copie locale) ---------- */
  const commas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  C.rsync = function (ctx) {
    const fs = ctx.fs, o = {}, ops = [], excl = [];
    for (const x of ctx.args) {
      if (x === '--delete') o.del = 1; else if (x === '--dry-run') o.n = 1; else if (/^--exclude=/.test(x)) excl.push(U.globToRe ? U.globToRe(x.slice(10)) : new RegExp('^' + x.slice(10).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'));
      else if (/^--(progress|archive|verbose|recursive|human-readable|compress|stats)$/.test(x)) { const k = { '--archive': 'a', '--verbose': 'v', '--recursive': 'r' }[x]; if (k) o[k] = 1; } else if (/^--/.test(x)) { ctx.err(`rsync: ${x}: unknown option\nrsync error: syntax or usage error (code 1) at main.c(1795) [client=3.2.7]`); return 1; } else if (x[0] === '-' && x.length > 1) { for (const c of x.slice(1)) { if (!'avrnzhPtpulogDHe'.includes(c)) { ctx.err(`rsync: -${c}: unknown option\nrsync error: syntax or usage error (code 1) at main.c(1795) [client=3.2.7]`); return 1; } o[c] = 1; } } else ops.push(x);
    }
    if (ops.length < 2) { ctx.err('rsync  version 3.2.7  protocol version 31\nUsage: rsync [OPTION]... SRC [SRC]... DEST\nrsync error: syntax or usage error (code 1) at main.c(1795) [client=3.2.7]'); return 1; }
    const destArg = ops.pop(), remote = (s) => /^[^/]+:/.test(s);
    if (ops.some(remote)) { ctx.err('rsync: remote sources are not simulated; copy from a local folder'); return 1; }
    let virtual = false;
    if (remote(destArg)) {
      const h = destArg.slice(0, destArg.indexOf(':')).replace(/^.*@/, ''), e = resolve(ctx, h);
      if (!e || !e.ports.some((p) => p[1] === 'ssh')) { ctx.err(`ssh: ${e ? `connect to host ${h} port 22: Connection refused` : `Could not resolve hostname ${h}: Name or service not known`}\nrsync: connection unexpectedly closed (0 bytes received so far) [sender]\nrsync error: unexplained error (code 255) at io.c(231) [sender=3.2.7]`); return 255; }
      virtual = true;
    }
    const rec = o.a || o.r, dry = o.n || virtual, items = [], roots = [];
    let rc = 0;
    const skip = (name) => excl.some((re) => re.test(name));
    ops.forEach((src) => {
      const abs = ctx.abs(src), lk = fs.lookup(abs, ctx.user);
      if (lk.e) { ctx.err(`rsync: [sender] link_stat "${abs}" failed: ${E(lk.e)} (2)`); rc = 23; return; }
      const name = U.basename(abs);
      if (lk.n.t === 'd') {
        if (!rec) { ctx.out(`skipping directory ${name}\n`); return; }
        const pre = /\/$/.test(src) ? '' : name + '/';
        roots.push(pre);
        items.push({ rel: pre || './', n: lk.n });
        const walk = (d, p) => Object.keys(d.c).sort().forEach((k) => { if (skip(k)) return; const ch = d.c[k]; if (ch.t === 'd') { items.push({ rel: p + k + '/', n: ch }); walk(ch, p + k + '/'); } else if (ch.t === 'f') items.push({ rel: p + k, n: ch }); });
        walk(lk.n, pre);
      } else if (lk.n.t === 'f' && !skip(name)) items.push({ rel: name, n: lk.n, single: true });
    });
    const dabs = virtual ? '/' : ctx.abs(destArg), dn = virtual ? null : fs.get(dabs);
    const asFile = !virtual && ops.length === 1 && items.length === 1 && items[0].single && !(dn && dn.t === 'd') && !/\/$/.test(destArg);
    if (!virtual && !asFile && !dry && !dn) { const e = mkdirp(fs, dabs, ctx.user); if (e) { ctx.err(`rsync: [Receiver] mkdir "${dabs}" failed: ${E(e)} (13)\nrsync error: error in file IO (code 11) at main.c(791) [Receiver=3.2.7]`); return 11; } }
    const destNew = !virtual && !dn, listed = [], join = (rel) => (asFile ? dabs : (dabs === '/' ? '' : dabs) + '/' + rel.replace(/^\.\/$/, '').replace(/\/$/, ''));
    let total = 0, sent = 0;
    items.forEach((it) => {
      const t = join(it.rel), cur = virtual ? null : fs.get(t);
      if (it.n.t === 'd') { if (!cur || (it.rel === './' && destNew)) { if (cur) { listed.push(it.rel); return; } if (!dry) { const e = mkdirp(fs, t, ctx.user); if (e) { ctx.err(`rsync: [generator] recv_generator: mkdir "${t}" failed: ${E(e)} (13)`); rc = 23; return; } if (o.a) { fs.get(t).m = it.n.m; } } listed.push(it.rel); } return; }
      total += fs.size(it.n);
      if (cur && cur.t === 'f' && cur.s === it.n.s && fs.size(cur) === fs.size(it.n)) { if (!dry && (o.a || o.p) && cur.o === ctx.user) cur.m = it.n.m; return; }
      if (o.u && cur && cur.mt > it.n.mt) return;
      if (!fs.can(it.n, ctx.user, 'r')) { ctx.err(`rsync: [sender] send_files failed to open "${it.rel}": Permission denied (13)`); rc = 23; return; }
      if (!dry) {
        const e = fs.writeFile(t, it.n.s, ctx.user);
        if (e) { ctx.err(`rsync: [receiver] open "${t}" failed: ${E(e)} (13)`); rc = 23; return; }
        const f = fs.get(t);
        if (it.n.sz !== undefined) f.sz = it.n.sz; else delete f.sz;
        if (o.a || o.p) f.m = it.n.m;
        if (o.a || o.t) f.mt = it.n.mt;
      }
      sent += fs.size(it.n);
      listed.push(it.rel);
    });
    if (o.del && rec && !virtual) {
      const keep = new Set(items.map((it) => it.rel.replace(/\/$/, '')));
      roots.forEach((pre) => {
        const walk = (abs, p) => { const d = fs.get(abs); if (!d || d.t !== 'd') return; Object.keys(d.c).sort().forEach((k) => { if (skip(k)) return; const rel = p + k; if (!keep.has(rel)) { listed.unshift('deleting ' + rel + (d.c[k].t === 'd' ? '/' : '')); if (!dry && fs.can(d, ctx.user, 'w')) delete d.c[k]; } else if (d.c[k].t === 'd') walk(abs + '/' + k, rel + '/'); }); };
        walk(join(pre || './'), pre);
      });
    }
    if (o.v || o.n) {
      ctx.out('sending incremental file list\n' + listed.map((l) => l + '\n').join(''));
      const s = sent + 90 + listed.length * 48, r = 35 + listed.length * 19;
      ctx.out(`\nsent ${commas(s)} bytes  received ${commas(r)} bytes  ${commas(((s + r) * 2).toFixed(2))} bytes/sec\ntotal size is ${commas(total)}  speedup is ${(total / (s + r)).toFixed(2)}${o.n ? ' (DRY RUN)' : ''}\n`);
    }
    if (virtual) ctx.err(dim(tr(T.remote)));
    return rc;
  };

  /* ---------- at, atq, atrm ---------- */
  function atState(sh) { const s = (sh.sys = sh.sys || {}); if (!s.at) s.at = { seq: 1, jobs: [] }; return s.at; }
  function atTime(words, now) {
    const s = words.join(' ').toLowerCase().trim(), d = new Date(now);
    const UNIT = { min: 60, minute: 60, minutes: 60, mins: 60, hour: 3600, hours: 3600, day: 86400, days: 86400, week: 604800, weeks: 604800 };
    let m = /^(.*?)\s*\+\s*(\d+)\s*(\w+)$/.exec(s), add = 0, base = s;
    if (m) { if (!UNIT[m[3]]) return null; add = +m[2] * UNIT[m[3]] * 1000; base = m[1].trim(); }
    let tom = false;
    if (/\btomorrow$/.test(base)) { tom = true; base = base.replace(/\s*tomorrow$/, ''); }
    if (base === 'now' || (base === '' && (tom || add))) { /* maintenant */ } else {
      m = /^(\d{1,2})(?::?(\d{2}))?\s*(am|pm)?$/.exec(base);
      const named = { midnight: [0, 0], noon: [12, 0], teatime: [16, 0] }[base];
      if (!m && !named) return null;
      let h = named ? named[0] : +m[1];
      const mi = named ? named[1] : +(m[2] || 0);
      if (m && m[3]) h = (h % 12) + (m[3] === 'pm' ? 12 : 0);
      if (h > 23 || mi > 59) return null;
      d.setHours(h, mi, 0, 0);
      if (d.getTime() <= now && !tom) d.setDate(d.getDate() + 1);
    }
    if (tom) d.setDate(d.getDate() + 1);
    return d.getTime() + add;
  }
  const atLine = (j) => `${j.id}\t${strftime('%a %b %e %T %Y', new Date(j.t))} a ${j.user}\n`;
  C.atq = function (ctx) { atState(ctx.sh).jobs.filter((j) => ctx.user === 'root' || j.user === ctx.user).sort((x, y) => x.t - y.t).forEach((j) => ctx.out(atLine(j))); return 0; };
  C.atrm = function (ctx) {
    const s = atState(ctx.sh), ids = ctx.args.filter((x) => x[0] !== '-');
    if (!ids.length) { ctx.err('Usage: atrm job [job ...]'); return 1; }
    let rc = 0;
    ids.forEach((id) => {
      const i = s.jobs.findIndex((j) => j.id === +id);
      if (i < 0) { ctx.err(`Cannot find jobid ${id}`); rc = 1; } else if (ctx.user !== 'root' && s.jobs[i].user !== ctx.user) { ctx.err(`${id}: Not owner`); rc = 1; } else s.jobs.splice(i, 1);
    });
    return rc;
  };
  C.at = function (ctx) {
    const a = ctx.args.slice(), s = atState(ctx.sh);
    let file = null;
    const words = [];
    while (a.length) {
      const x = a.shift();
      if (x === '-l') return C.atq(Object.assign({}, ctx, { args: [] }));
      if (x === '-r' || x === '-d') return C.atrm(Object.assign({}, ctx, { args: a }));
      if (x === '-c') { const j = s.jobs.find((y) => y.id === +a[0]); if (!j) { ctx.err(`Cannot find jobid ${a[0] || ''}`); return 1; } ctx.out(`#!/bin/sh\n# atrun uid=${K.USERS[j.user].uid} gid=${K.USERS[j.user].gid}\ncd ${j.cwd} || {\n\t echo 'Execution directory inaccessible' >&2\n\t exit 1\n}\n${j.cmd}\n`); return 0; }
      if (x === '-f') file = a.shift(); else if (x === '-q') a.shift(); else if (x !== '-m' && x !== '-M' && x !== '-v') words.push(x);
    }
    const t = words.length ? atTime(words, Date.now()) : null;
    if (t === null) { ctx.err(words.length ? 'syntax error. Last token seen: ' + words[words.length - 1] + '\nGarbled time' : 'Usage: at [-f file] TIME   (ex: at now + 5 minutes, at 14:30, at noon tomorrow)'); return 1; }
    let cmd = file !== null ? readText(ctx, file, 'at') : ctx.stdin;
    if (file !== null && cmd === null) return 1;
    if (cmd === null || cmd === undefined) cmd = K.ask ? K.ask('at> ') : null;
    if (!cmd || !cmd.trim()) { ctx.err('at: no command given'); ctx.err(dim(tr(T.atAsk))); return 1; }
    const j = { id: s.seq++, t, user: ctx.user, cwd: ctx.sh.cwd, cmd: cmd.trim() };
    s.jobs.push(j);
    ctx.err(`warning: commands will be executed using /bin/sh\njob ${j.id} at ${strftime('%a %b %e %T %Y', new Date(t))}`);
    return 0;
  };
  /** Appelé avant chaque commande : exécute en silence les tâches `at` arrivées à échéance. */
  K.tick = function (sh) {
    const s = sh.sys && sh.sys.at;
    if (!s || !s.jobs.length || sh.ticking) return;
    const now = Date.now(), due = s.jobs.filter((j) => j.t <= now).sort((x, y) => x.t - y.t);
    if (!due.length) return;
    s.jobs = s.jobs.filter((j) => j.t > now);
    sh.ticking = true;
    const keep = { user: sh.user, cwd: sh.cwd, last: sh.last, home: sh.env.HOME, name: sh.env.USER, stack: sh.userStack.length };
    due.forEach((j) => {
      if (!K.USERS[j.user]) return;
      log(sh, `atd[${2400 + j.id}]`, `Starting job ${j.id} (a${String(j.id).padStart(5, '0')}) for user '${j.user}' (${K.USERS[j.user].uid})`);
      sh.user = j.user; sh.env.USER = j.user; sh.env.HOME = K.USERS[j.user].home; sh.cwd = sh.fs.get(j.cwd) ? j.cwd : '/';
      try { sh.exec(j.cmd); } catch (e) { /* une tâche en échec ne doit pas bloquer le terminal */ }
    });
    sh.user = keep.user; sh.cwd = keep.cwd; sh.last = keep.last; sh.env.HOME = keep.home; sh.env.USER = keep.name; sh.userStack.length = Math.min(sh.userStack.length, keep.stack);
    sh.term = []; sh.actions = []; sh.lastOut = '';
    sh.ticking = false;
  };

  /* ================= Démarrage ================= */
  const sysInit = K.sysInit;
  K.sysInit = function (sh) {
    if (sysInit) sysInit(sh);
    const fs = sh.fs;
    if (!fs.get('/etc')) return;
    const file = (p, text, mode) => { if (!fs.get(p)) fs.forcePut(p, K.F(text, 'root', mode || 0o644), 'root'); };
    file('/etc/ssh/sshd_config', SSHD_CONF);
    BUILTIN.forEach((s) => file(`/lib/systemd/system/${s}.service`, `[Unit]\nDescription=${SERVICES[s].desc}\nAfter=network.target\n\n[Service]\nExecStart=/usr/sbin/${SERVICES[s].bin}${s === 'ssh' ? ' -D' : s === 'cron' ? ' -f' : ''}\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n`));
    file('/lib/systemd/system/networking.service', '[Unit]\nDescription=Raise network interfaces\n\n[Service]\nType=oneshot\nExecStart=/sbin/ifup -a\nRemainAfterExit=true\n\n[Install]\nWantedBy=multi-user.target\n');
    if (!fs.get(WANTS)) BUILTIN.concat('networking').forEach((s) => fs.forcePut(`${WANTS}/${s}.service`, K.L(`/lib/systemd/system/${s}.service`), 'root'));
    sh.host = staticHost(sh);
    net(sh); applyNet(sh);
    if (!fs.get('/etc/ufw/ufw.conf')) ufwSync(sh);
    loadUnits(sh);
    setSshPort(sh, sh.sys.sshPort || 22);
  };
  (K.bootHooks = K.bootHooks || []).push(function (sh) {
    sh.sys.net = null;
    const n = net(sh);
    n.cfg = false;
    const e = ifup(sh);
    if (e) { ifdown(sh); log(sh, 'ifup[412]', e.split('\n')[0]); }
    sh.host = staticHost(sh);
    loadUnits(sh);
    Object.keys(SERVICES).forEach((s) => { sh.services[s] = enabled(sh, s) && !startFails(sh, s); });
    sh.procs = null;
    setSshPort(sh, sh.services.ssh ? +sshdCheck(sh).cfg.port : sh.sys.sshPort || 22);
  });

  /* ================= Pages de manuel ================= */
  doc('ip', 'ip [-br] address|link|route [COMMANDE]',
    "Affiche et modifie la configuration réseau (simulée).\nip a                           adresses (-br : résumé)\nip addr add 192.168.1.50/24 dev eth0   ajoute une adresse ; `del` l'enlève (root)\nip link set eth0 down|up       coupe ou rallume l'interface (root)\nip route                       table de routage\nip route add default via 192.168.1.1   passerelle par défaut ; `del default` l'enlève (root)\nSans adresse, sans lien ou sans route, ping et curl échouent comme sur un vrai système.\nCe qui est fait avec `ip` est perdu au redémarrage : la configuration durable se trouve dans /etc/network/interfaces.",
    'Montre epi chanje konfigirasyon rezo a (simile).\nip a                           adrès yo (-br: rezime)\nip addr add 192.168.1.50/24 dev eth0   ajoute yon adrès; `del` retire l (root)\nip link set eth0 down|up       koupe oswa limen entèfas la (root)\nip route                       tablo wout yo\nip route add default via 192.168.1.1   pasrèl pa defo; `del default` retire l (root)\nSan adrès, san lyen oswa san wout, ping ak curl echwe tankou sou yon vrè sistèm.\nSa ou fè ak `ip` pèdi lè machin nan redemare: konfigirasyon ki dire a nan /etc/network/interfaces.',
    ['ip -br a', 'sudo ip addr add 192.168.1.50/24 dev eth0', 'sudo ip link set eth0 down', 'ip route']);
  doc('ifup ifdown', '% eth0',
    "ifdown coupe l'interface ; ifup la configure d'après /etc/network/interfaces (root).\nExemple d'adresse fixe :\n  auto eth0\n  iface eth0 inet static\n      address 192.168.1.50/24\n      gateway 192.168.1.1\n`sudo systemctl restart networking` fait les deux d'un coup.",
    'ifdown koupe entèfas la; ifup konfigire l dapre /etc/network/interfaces (root).\nEgzanp adrès fiks:\n  auto eth0\n  iface eth0 inet static\n      address 192.168.1.50/24\n      gateway 192.168.1.1\n`sudo systemctl restart networking` fè toude yon sèl kou.',
    ['sudo nano /etc/network/interfaces', 'sudo ifdown eth0', 'sudo ifup eth0']);
  doc('hostname', 'hostname [-I] [NOM]', "Affiche le nom de la machine (-I : son adresse IP). Avec un nom (root) : change le nom jusqu'au redémarrage seulement ; pour un changement durable, utilise `hostnamectl set-hostname`.",
    'Montre non machin nan (-I: adrès IP li). Ak yon non (root): chanje non an jiska redemaraj sèlman; pou yon chanjman ki dire, sèvi ak `hostnamectl set-hostname`.', ['hostname', 'hostname -I']);
  doc('hostnamectl', 'hostnamectl [set-hostname NOM]', "Affiche les informations de la machine, ou change son nom de façon durable (écrit /etc/hostname ; root). Pense à mettre /etc/hosts à jour.",
    'Montre enfòmasyon machin nan, oswa chanje non li pou tout bon (li ekri /etc/hostname; root). Sonje mete /etc/hosts ajou.', ['hostnamectl', 'sudo hostnamectl set-hostname serveur-web']);
  doc('ufw', 'ufw status|enable|disable|allow|deny|delete|default|reset ...',
    "Pare-feu simplifié d'Ubuntu/Debian (root).\nufw status [verbose|numbered]   état et règles\nufw enable | disable            active ou coupe le pare-feu\nufw default deny incoming       politique par défaut\nufw allow 22/tcp | allow ssh    ouvre un port ou un service\nufw allow from 192.168.1.20 to any port 3306   limite à une adresse\nufw deny 23                     bloque un port\nufw delete 2 | delete allow 80/tcp   supprime une règle\nAutorise ssh AVANT d'activer le pare-feu sur un serveur distant, sinon tu t'enfermes dehors. Les règles sont gardées dans /etc/ufw/user.rules.",
    'Parefe senp Ubuntu/Debian (root).\nufw status [verbose|numbered]   eta ak règ yo\nufw enable | disable            aktive oswa koupe parefe a\nufw default deny incoming       politik pa defo\nufw allow 22/tcp | allow ssh    ouvri yon pò oswa yon sèvis\nufw allow from 192.168.1.20 to any port 3306   limite a yon sèl adrès\nufw deny 23                     bloke yon pò\nufw delete 2 | delete allow 80/tcp   efase yon règ\nOtorize ssh ANVAN ou aktive parefe a sou yon sèvè ki lwen, sinon ou fèmen tèt ou deyò. Règ yo rete nan /etc/ufw/user.rules.',
    ['sudo ufw allow ssh', 'sudo ufw allow 80/tcp', 'sudo ufw enable', 'sudo ufw status numbered']);
  doc('sshd', 'sshd -t | sshd -T', "Le serveur SSH. Sa configuration est /etc/ssh/sshd_config (Port, PermitRootLogin, PasswordAuthentication, MaxAuthTries, AllowUsers…).\n-t  vérifie le fichier sans rien lancer : à faire avant chaque redémarrage du service\n-T  affiche la configuration retenue\nUne modification ne prend effet qu'après `sudo systemctl restart ssh`. Avec une erreur dans le fichier, le service refuse de démarrer (voir `journalctl -u ssh`).",
    'Sèvè SSH la. Konfigirasyon li se /etc/ssh/sshd_config (Port, PermitRootLogin, PasswordAuthentication, MaxAuthTries, AllowUsers…).\n-t  verifye fichye a san lanse anyen: fè sa anvan chak fwa ou relanse sèvis la\n-T  montre konfigirasyon li kenbe a\nYon chanjman pran efè sèlman apre `sudo systemctl restart ssh`. Si gen yon erè nan fichye a, sèvis la refize demare (gade `journalctl -u ssh`).',
    ['sudo nano /etc/ssh/sshd_config', 'sudo sshd -t', 'sudo systemctl restart ssh', 'ss -tln']);
  doc('systemctl', 'systemctl COMMANDE [SERVICE]',
    "Pilote les services de systemd.\nstatus | start | stop | restart | reload SERVICE   état et contrôle (root sauf status)\nenable | disable [--now] SERVICE   lance ou non le service au démarrage ; is-enabled, is-active pour tester\nlist-units, list-unit-files        services connus et leur état au démarrage\ncat SERVICE                        montre le fichier d'unité\ndaemon-reload                      relit les unités après en avoir créé ou modifié une\nUn service à toi : écris /etc/systemd/system/NOM.service avec [Unit] Description=…, [Service] ExecStart=/chemin/du/programme, [Install] WantedBy=multi-user.target, puis daemon-reload, start et enable.\n`start` ne survit pas à un redémarrage ; `enable` oui.",
    'Li kontwole sèvis systemd yo.\nstatus | start | stop | restart | reload SÈVIS   eta ak kontwòl (root, sof pou status)\nenable | disable [--now] SÈVIS   lanse oswa pa lanse sèvis la lè machin nan demare; is-enabled, is-active pou teste\nlist-units, list-unit-files      sèvis li konnen yo ak eta yo nan demaraj\ncat SÈVIS                        montre fichye inite a\ndaemon-reload                    reli inite yo apre ou kreye oswa chanje youn\nYon sèvis pa w: ekri /etc/systemd/system/NON.service ak [Unit] Description=…, [Service] ExecStart=/chemen/pwogram, [Install] WantedBy=multi-user.target, epi daemon-reload, start ak enable.\n`start` pa rete apre yon redemaraj; `enable` wi.',
    ['systemctl status nginx', 'sudo systemctl restart ssh', 'sudo systemctl disable --now cups', 'systemctl list-unit-files', 'sudo systemctl daemon-reload']);
  doc('diff', 'diff [-u] [-q] [-r] [-i] [-w] FICHIER1 FICHIER2',
    "Compare deux fichiers ligne par ligne. Rien ne s'affiche s'ils sont identiques (code 0) ; code 1 s'ils diffèrent.\n`<` ligne du premier fichier, `>` ligne du second ; 3c3 = ligne changée, 5d4 = supprimée, 2a3 = ajoutée.\n-u  format unifié (`-` enlevé, `+` ajouté), celui des correctifs\n-q  dit seulement si les fichiers diffèrent\n-r  compare deux dossiers en entier\n-i  ignore la casse ; -w ignore les espaces",
    'Konpare de fichye liy pa liy. Anyen pa parèt si yo menm (kòd 0); kòd 1 si yo diferan.\n`<` liy premye fichye a, `>` liy dezyèm nan; 3c3 = liy ki chanje, 5d4 = efase, 2a3 = ajoute.\n-u  fòma inifye (`-` retire, `+` ajoute), sa yo sèvi pou korektif\n-q  di sèlman si fichye yo diferan\n-r  konpare de dosye nèt\n-i  inyore majiskil; -w inyore espas',
    ['diff ancien.conf nouveau.conf', 'diff -u /etc/ssh/sshd_config sshd_config.bak', 'diff -rq site sauvegarde']);
  doc('cmp', 'cmp [-s] FICHIER1 FICHIER2', "Compare deux fichiers octet par octet et indique la première différence. -s : silencieux, seul le code de sortie compte.", 'Konpare de fichye okte pa okte epi li di premye diferans lan. -s: an silans, se sèlman kòd sòti a ki konte.', ['cmp a.img b.img', 'cmp -s a b && echo identiques']);
  doc('xargs', 'xargs [-n N] [-I {}] [-t] COMMANDE',
    "Lit des mots sur l'entrée et les passe en arguments à une commande. Sert après find, grep -l, cat liste.txt…\n-n N    N arguments par lancement\n-I {}   une ligne à la fois, placée là où se trouve {}\n-t      affiche chaque commande avant de la lancer\n-r      ne lance rien si l'entrée est vide",
    'Li mo sou antre a epi li pase yo kòm agiman bay yon kòmand. Li sèvi apre find, grep -l, cat lis.txt…\n-n N    N agiman chak fwa\n-I {}   yon liy alafwa, li mete l kote {} ye a\n-t      montre chak kòmand anvan li lanse l\n-r      pa lanse anyen si antre a vid',
    ['find . -name "*.tmp" | xargs rm', 'cat noms.txt | xargs -n 1 echo Bonjour', 'ls *.txt | xargs -I {} cp {} {}.bak']);
  doc('zip', 'zip [-r] [-q] ARCHIVE.zip FICHIER...', "Crée ou complète une archive zip (format lu partout, y compris Windows).\n-r  inclut le contenu des dossiers\n-q  silencieux", 'Kreye oswa konplete yon achiv zip (fòma tout sistèm li, Windows tou).\n-r  mete kontni dosye yo ladan l\n-q  an silans', ['zip -r projet.zip projet', 'zip notes.zip a.txt b.txt']);
  doc('unzip', 'unzip [-l] [-o] [-d DOSSIER] ARCHIVE.zip', "Extrait une archive zip.\n-l  liste le contenu sans extraire\n-d  dossier de destination\n-o  remplace les fichiers existants", 'Dekonprese yon achiv zip.\n-l  bay lis kontni an san dekonprese\n-d  dosye destinasyon an\n-o  ranplase fichye ki la deja', ['unzip -l projet.zip', 'unzip projet.zip -d /tmp/essai']);
  doc('rsync', 'rsync [-a] [-v] [-n] [--delete] SOURCE... DESTINATION',
    "Synchronise des dossiers : ne recopie que ce qui a changé. L'outil habituel des sauvegardes.\n-a  archive : récursif, garde droits et dates\n-v  liste ce qui est copié\n-n  essai à blanc (ne change rien) : à faire avant --delete\n--delete  enlève de la destination ce qui n'existe plus dans la source\n--exclude=MOTIF  ignore des fichiers\n`rsync -a site/ copie/` copie le CONTENU de site ; sans la barre finale, c'est le dossier site lui-même qui est copié dans copie.",
    'Senkronize dosye: li rekopye sèlman sa ki chanje. Se zouti abityèl pou sovgad.\n-a  achiv: rekisif, li kenbe dwa ak dat\n-v  bay lis sa li kopye\n-n  esè san efè (li pa chanje anyen): fè l anvan --delete\n--delete  retire nan destinasyon an sa ki pa nan sous la ankò\n--exclude=MOTIF  inyore kèk fichye\n`rsync -a site/ copie/` kopye KONTNI site; san ba ki nan fen an, se dosye site li menm ki ale anndan copie.',
    ['rsync -av Documents/ /mnt/data/sauvegarde/', 'rsync -avn --delete site/ copie/', 'rsync -av --exclude="*.tmp" projet /tmp']);
  doc('at atq atrm', 'at HEURE | atq | atrm NUMÉRO',
    "at programme une commande pour une seule fois (cron, lui, répète). La commande se lit sur l'entrée ou avec -f FICHIER.\nHeures : now + 5 minutes, 14:30, noon, midnight, 9am tomorrow\natq liste les tâches en attente ; atrm en supprime une ; at -c N montre son contenu.\nIci une tâche arrivée à l'heure s'exécute à ta prochaine commande, sans rien afficher.",
    'at pwograme yon kòmand pou yon sèl fwa (cron li menm repete). Li li kòmand lan sou antre a oswa ak -f FICHYE.\nLè: now + 5 minutes, 14:30, noon, midnight, 9am tomorrow\natq bay lis travay k ap tann yo; atrm efase youn; at -c N montre sa ki ladan l.\nIsit la yon travay ki rive lè li egzekite lè w tape pwochen kòmand ou, san l pa montre anyen.',
    ['echo "touch ~/fait.txt" | at now + 1 minute', 'at -f sauvegarde.sh 23:00', 'atq', 'atrm 1']);
  CATS.push([{ fr: 'Configuration réseau et services', kr: 'Konfigirasyon rezo ak sèvis' }, 'ip ifup ifdown hostnamectl ufw sshd systemctl']);
  CATS.push([{ fr: 'Sauvegarde et outils', kr: 'Sovgad ak zouti' }, 'rsync zip unzip diff cmp xargs at atq atrm']);
  wrapHelp(Object.keys(C));
})(globalThis);
