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
  };

  K.HOME_README = "Bonjour ! Ceci est ton dossier personnel (~).\nTape `help` pour voir les commandes disponibles.\nQuand tu es prêt pour les défis, ouvre l'application Missions (ou tape `mission`).\n";

  const D = (o = 'root', m = 0o755, c = {}) => ({ t: 'd', o, g: o, m, mt: Date.now(), c });
  const F = (s = '', o = 'root', m = 0o644) => ({ t: 'f', o, g: o, m, mt: Date.now(), s });
  K.D = D; K.F = F;

  class VFS {
    constructor(root) { this.root = root || VFS.fresh(); }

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
        dev: D('root', 0o755, { null: F('', 'root', 0o666) }),
        etc: D('root', 0o755, {
          hostname: F('tishell\n'),
          hosts: F('127.0.0.1\tlocalhost\n127.0.1.1\ttishell\n\n# Rezo lokal (similasyon)\n192.168.1.1\tpasserelle.lan\n192.168.1.10\tserveur.lan\n192.168.1.20\timprimante.lan\n192.168.1.30\tintranet.lan\n'),
          passwd: F(passwd),
          group: F('root:x:0:\nsudo:x:27:etidyan\nwww-data:x:33:\netidyan:x:1000:\nbandi:x:1001:\n'),
          shadow: F('root:*:19000:0:99999:7:::\netidyan:$6$tishell$...:19000:0:99999:7:::\n', 'root', 0o640),
          shells: F('/bin/sh\n/bin/bash\n'),
          'os-release': F('NAME="TiShell OS"\nVERSION="1.0 (Vètyè)"\nID=tishell\nID_LIKE=debian\nPRETTY_NAME="TiShell OS 1.0"\nHOME_URL="https://github.com/"\n'),
          motd: F('Bienvenue sur TiShell OS — système Linux simulé pour apprendre.\n'),
          'resolv.conf': F('nameserver 1.1.1.1\n'),
          fstab: F('# <file system> <mount point> <type> <options> <dump> <pass>\n/dev/sda1 / ext4 defaults 0 1\n'),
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

    lookup(abs, user) {
      let n = this.root;
      for (const p of this.parts(abs)) {
        if (n.t !== 'd') return { e: 'ENOTDIR' };
        if (!this.can(n, user, 'x')) return { e: 'EACCES' };
        const ch = n.c[p];
        if (!ch) return { e: 'ENOENT' };
        n = ch;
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
      pr.p.c[pr.name] = F(text, user, 0o644);
      pr.p.mt = Date.now();
      return null;
    }

    mkdir(abs, user) {
      const pr = this.lookupParent(abs, user);
      if (pr.e) return pr.e;
      if (pr.p.c[pr.name]) return 'EEXIST';
      if (!this.can(pr.p, user, 'w')) return 'EACCES';
      pr.p.c[pr.name] = D(user, 0o755, {});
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
    size(n) { return n.t === 'd' ? 4096 : U.bytes(n.s); }
  }
  K.VFS = VFS;
})(globalThis);
