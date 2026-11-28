/* TiShell — sistèm fichye vityèl (VFS) ak pèmisyon Unix */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;

  K.USERS = {
    root: { uid: 0, gid: 0, groups: ['root'], home: '/root', shell: '/bin/bash' },
    etidyan: { uid: 1000, gid: 1000, groups: ['etidyan', 'sudo'], home: '/home/etidyan', shell: '/bin/bash' },
    bandi: { uid: 1001, gid: 1001, groups: ['bandi'], home: '/home/bandi', shell: '/bin/bash' },
    'www-data': { uid: 33, gid: 33, groups: ['www-data'], home: '/var/www', shell: '/usr/sbin/nologin' },
  };
  K.GIDS = { root: 0, sudo: 27, 'www-data': 33, etidyan: 1000, bandi: 1001 };

  K.ERR = {
    ENOENT: 'No such file or directory', EACCES: 'Permission denied', ENOTDIR: 'Not a directory',
    EISDIR: 'Is a directory', EEXIST: 'File exists', ENOTEMPTY: 'Directory not empty', EPERM: 'Operation not permitted',
    ELOOP: 'Too many levels of symbolic links',
  };

  K.HOME_README = "Bonjour ! Ceci est ton dossier personnel (~).\nTape `help` pour voir les commandes disponibles.\nQuand tu es prêt pour les défis, ouvre l'application Missions (ou tape `mission`).\n";

  const D = (o = 'root', m = 0o755, c = {}) => ({ t: 'd', o, g: o, m, mt: Date.now(), c });
  const F = (s = '', o = 'root', m = 0o644) => ({ t: 'f', o, g: o, m, mt: Date.now(), s });
  const L = (to, o = 'root') => ({ t: 'l', o, g: o, m: 0o777, mt: Date.now(), to }); // lien symbolique
  K.D = D; K.F = F; K.L = L;

  // Comptes par défaut : useradd/userdel modifient K.USERS, chaque nouveau shell repart d'ici (ou de sa sauvegarde)
  const ACCOUNTS0 = JSON.stringify({ users: K.USERS, gids: K.GIDS });
  K.resetAccounts = function (acc) {
    const a = acc && acc.users && acc.gids ? acc : JSON.parse(ACCOUNTS0);
    Object.keys(K.USERS).forEach((k) => delete K.USERS[k]);
    Object.keys(K.GIDS).forEach((k) => delete K.GIDS[k]);
    Object.assign(K.USERS, JSON.parse(JSON.stringify(a.users)));
    Object.assign(K.GIDS, JSON.parse(JSON.stringify(a.gids)));
  };

  class VFS {
    constructor(root) { this.root = root ? VFS.load(root) : VFS.fresh(); this.umask = 0o022; }

    /** Arbre prêt pour JSON : un fichier présent sous plusieurs noms (lien physique) n'est écrit qu'une fois. */
    dump() {
      const count = new Map(), ids = new Map();
      let next = 1;
      const walk = (n) => { count.set(n, (count.get(n) || 0) + 1); if (n.t === 'd' && count.get(n) === 1) Object.values(n.c).forEach(walk); };
      walk(this.root);
      const enc = (n) => {
        if (n.t === 'd') { const c = {}; Object.keys(n.c).forEach((k) => { c[k] = enc(n.c[k]); }); return Object.assign({}, n, { c }); }
        if (count.get(n) < 2) return n;
        if (ids.has(n)) return { t: 'h', id: ids.get(n) };
        ids.set(n, next);
        return Object.assign({}, n, { id: next++ });
      };
      return enc(this.root);
    }
    static load(root) {
      const byId = {}, pending = [];
      const walk = (d) => Object.keys(d.c).forEach((k) => {
        const ch = d.c[k];
        if (ch.t === 'h') { pending.push([d, k, ch.id]); return; }
        if (ch.id !== undefined) { byId[ch.id] = ch; delete ch.id; }
        if (ch.t === 'd') walk(ch);
      });
      if (root && root.t === 'd') walk(root);
      pending.forEach(([d, k, id]) => { d.c[k] = byId[id] || F(''); });
      return root;
    }
    /** Nombre de liens : sous-dossiers + 2 pour un dossier, nombre de noms pour un fichier. */
    nlink(node) {
      if (node.t === 'd') return 2 + Object.values(node.c).filter((x) => x.t === 'd').length;
      if (node.t !== 'f') return 1;
      let n = 0;
      const walk = (d) => Object.values(d.c).forEach((ch) => { if (ch === node) n++; else if (ch.t === 'd') walk(ch); });
      walk(this.root);
      return n || 1;
    }

    static fresh() {
      const ME = 'etidyan';
      const bin = {};
      Object.keys(K.commands || {}).forEach((n) => {
        const c = K.commands[n];
        if (!c.builtin && !c.game && !c.pkg) bin[n] = F('\x7fELF (binaire simulé TiShell)\n', 'root', 0o755);
      });
      const passwd = Object.entries(K.USERS)
        .map(([n, u]) => `${n}:x:${u.uid}:${u.gid}:${n}:${u.home}:${u.shell}`).join('\n') + '\n';
      return D('root', 0o755, {
        bin: D('root', 0o755, JSON.parse(JSON.stringify(bin))),
        boot: D(),
        dev: D('root', 0o755, {
          null: F('', 'root', 0o666), zero: F('', 'root', 0o666), random: F('', 'root', 0o666), urandom: F('', 'root', 0o666),
          tty: F('', 'root', 0o666), sda: F('', 'root', 0o660), sda1: F('', 'root', 0o660), sda2: F('', 'root', 0o660), sda15: F('', 'root', 0o660),
        }),
        proc: D('root', 0o555, {
          cpuinfo: F('processor\t: 0\nvendor_id\t: GenuineIntel\nmodel name\t: TiShell Virtual CPU @ 2.40GHz\ncpu MHz\t\t: 2400.000\ncache size\t: 4096 KB\ncpu cores\t: 2\nflags\t\t: fpu vme de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov\nbogomips\t: 4800.00\n\nprocessor\t: 1\nvendor_id\t: GenuineIntel\nmodel name\t: TiShell Virtual CPU @ 2.40GHz\ncpu MHz\t\t: 2400.000\ncache size\t: 4096 KB\ncpu cores\t: 2\nbogomips\t: 4800.00\n', 'root', 0o444),
          meminfo: F('MemTotal:        2035712 kB\nMemFree:         1153024 kB\nMemAvailable:    1613824 kB\nBuffers:           61440 kB\nCached:           417792 kB\nSwapTotal:       1048572 kB\nSwapFree:        1048572 kB\n', 'root', 0o444),
          version: F('Linux version 6.1.0-tishell (build@tishell) (gcc 12.2.0) #1 SMP PREEMPT_DYNAMIC TiShell 6.1.0-1 (2026-01-01)\n', 'root', 0o444),
          modules: F('e1000 151552 0 - Live 0x0000000000000000\next4 983040 1 - Live 0x0000000000000000\nusbcore 348160 2 ehci_hcd,usb_storage, Live 0x0000000000000000\nusb_storage 81920 0 - Live 0x0000000000000000\nloop 40960 0 - Live 0x0000000000000000\n', 'root', 0o444),
          mounts: F('/dev/sda1 / ext4 rw,relatime,errors=remount-ro 0 0\nproc /proc proc rw,nosuid,nodev,noexec,relatime 0 0\ntmpfs /dev/shm tmpfs rw,nosuid,nodev 0 0\n/dev/sda15 /boot/efi vfat rw,relatime 0 0\n', 'root', 0o444),
          swaps: F('Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n/dev/sda2                               partition\t1048572\t\t0\t\t-2\n', 'root', 0o444),
          uptime: F('267252.18 532190.44\n', 'root', 0o444),
          loadavg: F('0.08 0.03 0.01 1/142 1342\n', 'root', 0o444),
        }),
        sbin: D(), lib: D(), sys: D('root', 0o555, {}),
        etc: D('root', 0o755, {
          hostname: F('tishell\n'),
          hosts: F('127.0.0.1\tlocalhost\n127.0.1.1\ttishell\n\n# Rezo lokal (similasyon)\n192.168.1.1\tpasserelle.lan\n192.168.1.10\tserveur.lan\n192.168.1.20\timprimante.lan\n192.168.1.30\tintranet.lan\n'),
          passwd: F(passwd),
          group: F('root:x:0:\nsudo:x:27:etidyan\nwww-data:x:33:\netidyan:x:1000:\nbandi:x:1001:\n'),
          shadow: F('root:*:19000:0:99999:7:::\netidyan:$6$tishell$...:19000:0:99999:7:::\n', 'root', 0o640),
          shells: F('/bin/sh\n/bin/bash\n'),
          gshadow: F('root:*::\nsudo:*::etidyan\nwww-data:*::\netidyan:!::\nbandi:!::\n', 'root', 0o640),
          'host.conf': F('multi on\n'),
          'nsswitch.conf': F('passwd:         files\ngroup:          files\nshadow:         files\nhosts:          files dns\nnetworks:       files\n'),
          networks: F('default\t\t0.0.0.0\nloopback\t127.0.0.0\nlink-local\t169.254.0.0\n'),
          network: D('root', 0o755, { interfaces: F('# Interfaces réseau (simulation)\nauto lo\niface lo inet loopback\n\nauto eth0\niface eth0 inet dhcp\n') }),
          crontab: F('# /etc/crontab : tâches planifiées du système\n# m h dom mon dow user  command\n17 *    * * *   root    cd / && run-parts --report /etc/cron.hourly\n25 6    * * *   root    run-parts --report /etc/cron.daily\n'),
          skel: D('root', 0o755, { '.bashrc': F("# ~/.bashrc\nalias ll='ls -la'\n"), '.profile': F('# ~/.profile\n') }),
          timezone: F('America/Port-au-Prince\n'),
          'os-release': F('NAME="TiShell OS"\nVERSION="1.0 (Vètyè)"\nID=tishell\nID_LIKE=debian\nPRETTY_NAME="TiShell OS 1.0"\nHOME_URL="https://github.com/"\n'),
          motd: F('Bienvenue sur TiShell OS — système Linux simulé pour apprendre.\n'),
          'resolv.conf': F('nameserver 1.1.1.1\n'),
          fstab: F('# <file system> <mount point> <type> <options> <dump> <pass>\n/dev/sda1  /          ext4  errors=remount-ro  0 1\n/dev/sda15 /boot/efi  vfat  umask=0077         0 1\n/dev/sda2  none       swap  sw                 0 0\n'),
        }),
        home: D('root', 0o755, {
          etidyan: D(ME, 0o755, {
            '.bashrc': F("# ~/.bashrc\nalias ll='ls -la'\nexport EDITOR=nano\n", ME),
            '.profile': F('# ~/.profile\n', ME),
            Documents: D(ME, 0o755, { 'cours-linux.txt': F("Linux est un noyau (kernel) de système d'exploitation.\nGNU/Linux = noyau Linux + outils GNU.\n", ME) }),
            Bureau: D(ME, 0o755, {}),
            Telechargements: D(ME, 0o755, {}),
            Images: D(ME, 0o755, {}),
            'lisez-moi.txt': F(K.HOME_README, ME),
          }),
          bandi: D('bandi', 0o750, { '.plan': F('Ne regardez pas mes fichiers !\n', 'bandi', 0o600) }),
        }),
        media: D(), mnt: D(), opt: D(), srv: D(),
        root: D('root', 0o700, { '.bashrc': F('# root\n') }),
        tmp: D('root', 0o1777, {}),
        usr: D('root', 0o755, { bin: D('root', 0o755, bin), lib: D(), local: D('root', 0o755, { bin: D() }), share: D() }),
        var: D('root', 0o755, {
          log: D('root', 0o755, {
            syslog: F('Nov 27 08:00:01 tishell systemd[1]: Started TiShell.\nNov 27 08:00:02 tishell kernel: Linux version 6.1.0-tishell\n', 'root', 0o640),
          }),
          www: D('www-data', 0o755, { html: D('www-data', 0o755, { 'index.html': F('<h1>TiShell</h1>\n', 'www-data') }) }),
          tmp: D('root', 0o1777, {}),
          spool: D('root', 0o755, { cron: D('root', 0o755, { crontabs: D('root', 0o1730, {}) }) }),
        }),
      });
    }

    /** Ajoute dans /usr/bin et /bin les commandes apparues depuis une ancienne sauvegarde. */
    syncBins() {
      let added = 0;
      Object.keys(K.commands || {}).forEach((n) => {
        const c = K.commands[n];
        if (c.builtin || c.game || c.pkg) return;
        ['/usr/bin', '/bin'].forEach((d) => {
          const dir = this.get(d);
          if (dir && dir.t === 'd' && !dir.c[n]) { dir.c[n] = F('\x7fELF (binaire simulé TiShell)\n', 'root', 0o755); added++; }
        });
      });
      return added;
    }

    norm(path, cwd, home) {
      if (path === '~' || path.startsWith('~/')) path = home + path.slice(1);
      if (!path.startsWith('/')) path = (cwd === '/' ? '' : cwd) + '/' + path;
      const out = [];
      for (const p of path.split('/')) {
        if (!p || p === '.') continue;
        if (p === '..') out.pop();
        else out.push(p);
      }
      return '/' + out.join('/');
    }
    parts(abs) { return abs.split('/').filter(Boolean); }

    can(n, user, p) {
      if (user === 'root') return p !== 'x' || n.t === 'd' || (n.m & 0o111) !== 0;
      const bit = { r: 4, w: 2, x: 1 }[p];
      const u = K.USERS[user] || { groups: [] };
      let sh = 0;
      if (n.o === user) sh = 6;
      else if (u.groups.includes(n.g)) sh = 3;
      return ((n.m >> sh) & bit) !== 0;
    }

    /** Suit les liens symboliques ; `nofollow` : ne pas suivre le dernier composant (ls -l, rm, readlink…). */
    lookup(abs, user, nofollow, depth) {
      depth = depth || 0;
      if (depth > 16) return { e: 'ELOOP' };
      const ps = this.parts(abs);
      let n = this.root, cur = '';
      for (let i = 0; i < ps.length; i++) {
        if (n.t !== 'd') return { e: 'ENOTDIR' };
        if (!this.can(n, user, 'x')) return { e: 'EACCES' };
        const ch = n.c[ps[i]];
        if (!ch) return { e: 'ENOENT' };
        if (ch.t === 'l' && !(nofollow && i === ps.length - 1)) {
          const rest = ps.slice(i + 1).join('/');
          return this.lookup(this.norm(ch.to, cur || '/', '/') + (rest ? '/' + rest : ''), user, nofollow, depth + 1);
        }
        n = ch; cur += '/' + ps[i];
      }
      return { n };
    }
    lookupParent(abs, user) {
      const ps = this.parts(abs);
      if (!ps.length) return { e: 'EPERM' };
      const name = ps.pop();
      const r = this.lookup('/' + ps.join('/'), user);
      if (r.e) return r;
      if (r.n.t !== 'd') return { e: 'ENOTDIR' };
      return { p: r.n, name };
    }
    get(abs) { const r = this.lookup(abs, 'root'); return r.n || null; }

    writeFile(abs, text, user, append) {
      if (abs === '/dev/null') return null;
      const r = this.lookup(abs, user);
      if (r.n) {
        if (r.n.t === 'd') return 'EISDIR';
        if (!this.can(r.n, user, 'w')) return 'EACCES';
        r.n.s = append ? r.n.s + text : text;
        r.n.mt = Date.now();
        return null;
      }
      if (r.e !== 'ENOENT') return r.e;
      const pr = this.lookupParent(abs, user);
      if (pr.e) return pr.e;
      if (!this.can(pr.p, user, 'w')) return 'EACCES';
      pr.p.c[pr.name] = F(text, user, 0o666 & ~this.umask);
      pr.p.mt = Date.now();
      return null;
    }

    mkdir(abs, user) {
      const pr = this.lookupParent(abs, user);
      if (pr.e) return pr.e;
      if (pr.p.c[pr.name]) return 'EEXIST';
      if (!this.can(pr.p, user, 'w')) return 'EACCES';
      pr.p.c[pr.name] = D(user, 0o777 & ~this.umask, {});
      return null;
    }

    // Pou motè defi yo: kreye san tcheke pèmisyon
    forcePut(abs, node, parentOwner) {
      const ps = this.parts(abs);
      const name = ps.pop();
      let n = this.root, cur = '';
      for (const p of ps) {
        cur += '/' + p;
        if (!n.c[p]) n.c[p] = D(parentOwner || 'root', 0o755, {});
        n = n.c[p];
        if (n.t !== 'd') return false;
      }
      n.c[name] = node;
      return true;
    }
    forceDel(abs) {
      const ps = this.parts(abs); const name = ps.pop();
      const p = this.get('/' + ps.join('/'));
      if (p && p.t === 'd') delete p.c[name];
    }

    static clone(n, owner) {
      const c = JSON.parse(JSON.stringify(n));
      const fix = (x) => { x.mt = Date.now(); if (owner) { x.o = owner; x.g = owner; } if (x.t === 'd') Object.values(x.c).forEach(fix); };
      fix(c);
      return c;
    }
    size(n) { return n.t === 'd' ? 4096 : n.t === 'l' ? n.to.length : n.sz !== undefined ? n.sz : U.bytes(n.s); }
  }
  K.VFS = VFS;
})(globalThis);
