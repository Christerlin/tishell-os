/* TiShell — disques : partitions (fdisk, parted), systèmes de fichiers (mkfs, mount, fstab), swap, quotas, LVM, dd */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;
  const C = K.commands;
  const { getopts, optErr, doc, dim, tr, T, wrapHelp, CATS, strftime } = K.cmdutil;
  const V = K.VFS.prototype;
  const MIB = 2048, EXT = 8192;                      // secteurs de 512 octets ; étendue LVM de 4 Mio
  const needRoot = (ctx, msg) => { if (ctx.user === 'root') return false; ctx.err(msg); return true; };
  const pad = (s, n) => String(s).padStart(n), padr = (s, n) => String(s).padEnd(n);

  Object.assign(K.ERR, { EROFS: 'Read-only file system', ENOSPC: 'No space left on device', EDQUOT: 'Disk quota exceeded' });
  T.diskSim = { fr: '(Simulation : les disques sdb et sdc sont fictifs, rien n\'est écrit sur ton appareil.)', kr: '(Similasyon: disk sdb ak sdc yo pa reyèl, anyen pa ekri sou aparèy ou a.)' };
  T.fdiskAsk = { fr: 'fdisk pose ses questions dans une petite boîte de dialogue. Dans un script : printf \'n\\n\\n\\n\\n+500M\\nw\\n\' | sudo fdisk /dev/sdb', kr: 'fdisk poze kesyon l yo nan yon ti bwat dyalòg. Nan yon script: printf \'n\\n\\n\\n\\n+500M\\nw\\n\' | sudo fdisk /dev/sdb' };
  T.reboot = { fr: '(Redémarrage simulé : les montages absents de /etc/fstab, les adresses ajoutées avec `ip` et les services désactivés ne sont pas revenus.)', kr: '(Redemaraj simile: montaj ki pa nan /etc/fstab, adrès ou te ajoute ak `ip` ak sèvis ki dezaktive yo pa tounen.)' };
  const note = (ctx, k) => ctx.err(dim(tr(T[k])));

  /* ================= État ================= */
  function st(sh) {
    const s = (sh.sys = sh.sys || {});
    if (!s.disk) {
      s.disk = {
        seq: 1,
        devs: {
          sda: { sec: 41943040, label: 'gpt', id: 'A1B2C3D4-5E6F-4A7B-8C9D-0E1F2A3B4C5D', parts: [{ n: 1, a: 262144, b: 39845887, type: 'linux' }, { n: 2, a: 39845888, b: 41943006, type: 'swap' }, { n: 15, a: 2048, b: 262143, type: 'efi' }] },
          sdb: { sec: 4194304, label: null, parts: [] },
          sdc: { sec: 2097152, label: null, parts: [] },
        },
        vols: {
          '/dev/sda1': { fs: 'ext4', uuid: '3f6c1a2e-7b54-4d0a-9c1e-5a2b7d8e9f01', sec: 39583744 },
          '/dev/sda2': { fs: 'swap', uuid: 'b7d2e4f6-1a3c-4e5f-8a9b-0c1d2e3f4a5b', sec: 2097119 },
          '/dev/sda15': { fs: 'vfat', uuid: '7A1C-4E2B', sec: 260096 },
        },
        mounts: [{ dev: '/dev/sda1', mp: '/', fs: 'ext4', opts: 'rw,relatime,errors=remount-ro', sys: 1 }, { dev: '/dev/sda15', mp: '/boot/efi', fs: 'vfat', opts: 'rw,relatime', sys: 1 }],
        swaps: ['/dev/sda2'], pvs: {}, vgs: {},
      };
    }
    return s.disk;
  }
  const canon = (p) => { const m = /^\/dev\/mapper\/([\w.]+)-([\w.]+)$/.exec(p); return m ? `/dev/${m[1]}/${m[2]}` : p.replace(/(.)\/+$/, '$1'); };
  const disp = (dev) => { const m = /^\/dev\/([\w.]+)\/([\w.]+)$/.exec(dev); return m ? `/dev/mapper/${m[1]}-${m[2]}` : dev; };
  /** Périphérique bloc : disque, partition ou volume logique → {dev, sec, type} */
  function bdev(dk, path) {
    path = canon(path);
    let m = /^\/dev\/(sd[a-z])(\d+)?$/.exec(path);
    if (m) {
      const d = dk.devs[m[1]];
      if (!d) return null;
      if (!m[2]) return { dev: path, sec: d.sec, type: 'disk', d, name: m[1] };
      const p = d.parts.find((x) => x.n === +m[2]);
      return p ? { dev: path, sec: p.b - p.a + 1, type: 'part', d, p } : null;
    }
    m = /^\/dev\/([\w.]+)\/([\w.]+)$/.exec(path);
    if (m && dk.vgs[m[1]] && dk.vgs[m[1]].lvs[m[2]]) return { dev: path, sec: dk.vgs[m[1]].lvs[m[2]].sec, type: 'lvm', vg: m[1], lv: m[2] };
    return null;
  }
  /** Tous les périphériques qui peuvent porter un système de fichiers, dans l'ordre d'affichage */
  function allDevs(dk) {
    const list = [];
    Object.keys(dk.devs).sort().forEach((d) => { list.push('/dev/' + d); dk.devs[d].parts.slice().sort((x, y) => x.n - y.n).forEach((p) => list.push(`/dev/${d}${p.n}`)); });
    Object.keys(dk.vgs).sort().forEach((v) => Object.keys(dk.vgs[v].lvs).forEach((l) => list.push(`/dev/${v}/${l}`)));
    return list;
  }
  /** `UUID=…`, `LABEL=…` ou chemin → chemin du périphérique */
  function spec(dk, s, abs) {
    const m = /^(UUID|LABEL)=(.*)$/.exec(s);
    if (!m) return canon(abs ? abs(s) : s);
    const v = m[2].replace(/^"|"$/g, '');
    return Object.keys(dk.vols).find((d) => (m[1] === 'UUID' ? dk.vols[d].uuid : dk.vols[d].label) === v) || null;
  }
  const inUse = (dk, dev) => dk.mounts.some((m) => m.dev === dev) || dk.swaps.includes(dev) || !!dk.pvs[dev];
  function uuid(dk, short) {
    const h = U.hex(U.rng(dk.seq++ * 7919 + 4099), 32);
    return short ? (h.slice(0, 4) + '-' + h.slice(4, 8)).toUpperCase() : `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  /** Taille lisible façon lsblk : 500M, 1G, 18.9G */
  function hs(sec) {
    let v = sec * 512, i = 0;
    while (v >= 1024 && i < 4) { v /= 1024; i++; }
    let r = Math.round(v * 10) / 10;
    if (r >= 1024 && i < 4) { r = 1; i++; }
    return (r % 1 ? r.toFixed(1) : String(r)) + 'BKMGT'[i];
  }
  const ib = (sec) => { const h = hs(sec); return h.slice(0, -1) + (h.slice(-1) === 'B' ? ' B' : ' ' + h.slice(-1) + 'iB'); };
  /** `500M`, `2G`, `1024K`, `100` (défaut : Mio) → secteurs */
  function sizeSec(s, def) {
    const m = /^(\d+(?:\.\d+)?)([kKmMgGtTsS]?)(i?[bB])?$/.exec(String(s));
    if (!m) return NaN;
    const mul = { k: 2, m: MIB, g: MIB * 1024, t: MIB * 1024 * 1024, s: 1 }[(m[2] || def || 'm').toLowerCase()];
    return Math.round(+m[1] * mul);
  }

  /** Recopie l'état dans /proc et /dev, comme le ferait le noyau */
  function sync(sh) {
    const dk = st(sh), fs = sh.fs;
    if (!fs.get('/proc') || !fs.get('/dev')) return;
    const put = (p, s) => { const n = fs.get(p); if (n && n.t === 'f') n.s = s; else fs.forcePut(p, K.F(s, 'root', 0o444), 'root'); };
    const line = (m) => `${disp(m.dev)} ${m.mp} ${m.fs} ${m.opts} 0 0\n`;
    put('/proc/mounts', line(dk.mounts[0]) + 'proc /proc proc rw,nosuid,nodev,noexec,relatime 0 0\ntmpfs /dev/shm tmpfs rw,nosuid,nodev 0 0\n' + dk.mounts.slice(1).map(line).join(''));
    put('/proc/swaps', 'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n' + dk.swaps.map((d) => `${padr(disp(d), 40)}partition\t${Math.floor((bdev(dk, d) || { sec: 0 }).sec / 2)}\t\t0\t\t-2\n`).join(''));
    let parts = 'major minor  #blocks  name\n\n';
    Object.keys(dk.devs).sort().forEach((d, k) => {
      parts += `${pad(8, 4)} ${pad(k * 16, 8)} ${pad(dk.devs[d].sec / 2, 10)} ${d}\n`;
      dk.devs[d].parts.slice().sort((x, y) => x.n - y.n).forEach((p) => { parts += `${pad(8, 4)} ${pad(k * 16 + p.n, 8)} ${pad(Math.floor((p.b - p.a + 1) / 2), 10)} ${d}${p.n}\n`; });
    });
    put('/proc/partitions', parts);
    const dev = fs.get('/dev'), want = {};
    allDevs(dk).forEach((p) => { const m = /^\/dev\/(sd[a-z]\d*)$/.exec(p); if (m) want[m[1]] = 1; });
    Object.keys(dev.c).forEach((n) => { if (/^sd[a-z]\d*$/.test(n) && !want[n]) delete dev.c[n]; });
    Object.keys(want).forEach((n) => { if (!dev.c[n]) { dev.c[n] = K.F('', 'root', 0o660); dev.c[n].g = 'disk'; } });
  }

  /* ================= Écriture : lecture seule, place, quotas ================= */
  function mountOf(dk, abs) {
    let best = null;
    dk.mounts.forEach((m) => { if (!m.sys && (abs === m.mp || abs.startsWith(m.mp + '/')) && (!best || m.mp.length > best.mp.length)) best = m; });
    return best;
  }
  function usage(fs, root, user) {
    let kb = 0, n = 0;
    const walk = (d) => Object.values(d.c).forEach((ch) => { if (!user || ch.o === user) { kb += Math.ceil(fs.size(ch) / 1024); n++; } if (ch.t === 'd') walk(ch); });
    if (root && root.t === 'd') walk(root);
    return { kb, n };
  }
  const capKb = (vol) => Math.floor(vol.sec / 2 * 0.93);
  function guard(fs, dk, m, abs, text, user, append) {
    if (/(^|,)ro(,|$)/.test(m.opts)) return 'EROFS';
    const root = fs.get(m.mp), vol = dk.vols[m.dev];
    if (!root || !vol) return null;
    const old = fs.get(abs);
    if (text === null && old) return null;
    const add = text === null ? 4096 : U.bytes(text) - (append || !old || old.t !== 'f' ? 0 : fs.size(old));
    if (add > 0 && usage(fs, root).kb + Math.ceil(add / 1024) > capKb(vol)) return 'ENOSPC';
    const q = vol.q, who = old ? old.o : user;
    if (q && q.on && who !== 'root' && q.lim[who]) {
      const hard = q.lim[who][1], ihard = q.lim[who][3], u = usage(fs, root, who);
      if (hard && add > 0 && u.kb + Math.ceil(add / 1024) > hard) return 'EDQUOT';
      if (ihard && !old && u.n + 1 > ihard) return 'EDQUOT';
    }
    return null;
  }
  ['writeFile', 'mkdir'].forEach((fn) => {
    const orig = V[fn];
    V[fn] = function (abs, a, b, c) {
      const dk = this.sys && this.sys.disk;
      if (dk && dk.mounts.length > 2) {
        const m = mountOf(dk, abs);
        if (m) { const e = fn === 'mkdir' ? guard(this, dk, m, abs, null, a) : guard(this, dk, m, abs, a, b, c); if (e) return e; }
      }
      return orig.apply(this, arguments);
    };
  });

  /* ================= fdisk ================= */
  const GPT = { linux: 'Linux filesystem', swap: 'Linux swap', lvm: 'Linux LVM', efi: 'EFI System' };
  const DOS = { linux: ['83', 'Linux'], swap: ['82', 'Linux swap / Solaris'], lvm: ['8e', 'Linux LVM'], efi: ['ef', 'EFI (FAT-12/16/32)'] };
  const ALIAS = { 82: 'swap', swap: 'swap', 19: 'swap', 83: 'linux', linux: 'linux', 20: 'linux', '8e': 'lvm', lvm: 'lvm', 30: 'lvm', 31: 'lvm', 43: 'lvm', ef: 'efi', uefi: 'efi', 1: 'efi' };
  const typeName = (d, p) => (d.label === 'gpt' ? GPT[p.type] : DOS[p.type][1]);
  const lastSec = (d) => (d.label === 'gpt' ? d.sec - 34 : d.sec - 1);

  function diskText(name, d) {
    let s = `Disk /dev/${name}: ${ib(d.sec)}, ${d.sec * 512} bytes, ${d.sec} sectors\nDisk model: TiShell Virtual Disk\nUnits: sectors of 1 * 512 = 512 bytes\nSector size (logical/physical): 512 bytes / 512 bytes\nI/O size (minimum/optimal): 512 bytes / 512 bytes\n`;
    if (d.label) s += `Disklabel type: ${d.label}\nDisk identifier: ${d.id || '0x5d8e3a17'}\n`;
    if (!d.parts.length) return s;
    const ps = d.parts.slice().sort((x, y) => x.n - y.n);
    const rows = ps.map((p) => [`/dev/${name}${p.n}`, p.a, p.b, p.b - p.a + 1, hs(p.b - p.a + 1)].concat(d.label === 'gpt' ? [GPT[p.type]] : [DOS[p.type][0], DOS[p.type][1]]));
    const head = d.label === 'gpt' ? ['Device', 'Start', 'End', 'Sectors', 'Size', 'Type'] : ['Device', 'Start', 'End', 'Sectors', 'Size', 'Id', 'Type'];
    const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
    const fmt = (r) => r.map((c, i) => (i === 0 || i === r.length - 1 ? (i ? String(c) : padr(c, w[i])) : pad(c, w[i]))).join(' ') + '\n';
    s += '\n' + fmt(head) + rows.map(fmt).join('');
    if (ps.some((p, i) => i && p.a < ps[i - 1].a)) s += '\nPartition table entries are not in disk order.\n';
    return s;
  }
  /** Zones libres d'un disque : [[début, fin]] alignées sur 1 Mio */
  function gaps(d) {
    const out = [], hi = lastSec(d);
    let cur = MIB;
    d.parts.slice().sort((x, y) => x.a - y.a).forEach((p) => { if (p.a > cur) out.push([cur, p.a - 1]); cur = Math.max(cur, Math.ceil((p.b + 1) / MIB) * MIB); });
    if (cur <= hi) out.push([cur, hi]);
    return out.filter((g) => g[1] - g[0] >= MIB - 1);
  }
  /** Applique une nouvelle table ; refuse si une partition modifiée est utilisée */
  function commit(sh, name, w) {
    const dk = st(sh), old = dk.devs[name];
    const gone = old.parts.filter((p) => !w.parts.some((x) => x.n === p.n && x.a === p.a && x.b === p.b)).map((p) => `/dev/${name}${p.n}`);
    const busy = gone.find((d) => inUse(dk, d));
    if (busy) return busy;
    gone.forEach((d) => { delete dk.vols[d]; });
    dk.devs[name] = w;
    sync(sh);
    return null;
  }
  function fdiskRun(ctx, dk, name) {
    const w = JSON.parse(JSON.stringify(dk.devs[name]));
    const lines = ctx.stdin !== null && ctx.stdin !== undefined ? ctx.stdin.split('\n') : null;
    if (!lines && !K.ask) { ctx.err('fdisk: interactive mode needs a terminal'); note(ctx, 'fdiskAsk'); return 1; }
    let recent = '';
    const say = (s) => { ctx.out(s); recent += s; };
    const ask = (p) => {
      const a = lines ? (lines.length ? lines.shift() : null) : K.ask(recent.slice(-900) + p);
      recent = '';
      ctx.out(p + (a === null || a === undefined ? '' : a) + '\n');
      return a === null || a === undefined ? null : a.trim();
    };
    const pick = () => {
      if (!w.parts.length) { say('No partition is defined yet!\n\n'); return null; }
      const ns = w.parts.map((p) => p.n).sort((x, y) => x - y);
      if (ns.length === 1) { say(`Selected partition ${ns[0]}\n`); return w.parts[0]; }
      const a = ask(`Partition number (${ns.join(',')}, default ${ns[ns.length - 1]}): `);
      const p = w.parts.find((x) => x.n === (a === '' || a === null ? ns[ns.length - 1] : +a));
      if (!p) say('Value out of range.\n\n');
      return p || null;
    };
    say('\nWelcome to fdisk (util-linux 2.38.1).\nChanges will remain in memory only, until you decide to write them.\nBe careful before using the write command.\n\n');
    if (!w.label) { w.label = 'dos'; w.id = '0x' + U.hex(U.rng(dk.seq++ * 31 + 7), 8); say(`Device does not contain a recognized partition table.\nCreated a new DOS (MBR) disklabel with disk identifier ${w.id}.\n\n`); }
    for (let turn = 0; turn < 80; turn++) {
      const c = ask('Command (m for help): ');
      if (c === null) break;
      if (c === '') continue;
      const k = c[0];
      if (k === 'm') say('\nHelp:\n\n  Generic\n   d   delete a partition\n   l   list known partition types\n   n   add a new partition\n   p   print the partition table\n   t   change a partition type\n\n  Save & Exit\n   w   write table to disk and exit\n   q   quit without saving changes\n\n  Create a new label\n   g   create a new empty GPT partition table\n   o   create a new empty MBR (DOS) partition table\n\n');
      else if (k === 'p') say(diskText(name, w) + '\n');
      else if (k === 'l') say(' 82 Linux swap / Solaris   (alias: swap)\n 83 Linux                  (alias: linux)\n 8e Linux LVM              (alias: lvm)\n ef EFI                    (alias: uefi)\n\n');
      else if (k === 'g' || k === 'o') {
        w.parts = []; w.label = k === 'g' ? 'gpt' : 'dos';
        const h = U.hex(U.rng(dk.seq++ * 31 + 7), 32).toUpperCase();
        w.id = k === 'g' ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : '0x' + h.slice(0, 8).toLowerCase();
        say(k === 'g' ? `Created a new GPT disklabel (GUID: ${w.id}).\n\n` : `Created a new DOS (MBR) disklabel with disk identifier ${w.id}.\n\n`);
      } else if (k === 'n') {
        const max = w.label === 'gpt' ? 128 : 4;
        if (w.parts.length >= max) { say('To create more partitions, first replace a primary with an extended partition.\n\n'); continue; }
        if (w.label === 'dos') {
          const t = ask(`Partition type\n   p   primary (${w.parts.length} primary, 0 extended, ${4 - w.parts.length} free)\n   e   extended (container for logical partitions)\nSelect (default p): `);
          if (t === null) break;
          if (t && t[0] === 'e') { say('Extended partitions are not simulated here.\n\n'); continue; }
        }
        let def = 1;
        while (w.parts.some((p) => p.n === def)) def++;
        let a = ask(`Partition number (${def}-${max}, default ${def}): `);
        if (a === null) break;
        const n = a === '' ? def : +a;
        if (!Number.isInteger(n) || n < 1 || n > max || w.parts.some((p) => p.n === n)) { say('Value out of range.\n\n'); continue; }
        const gs = gaps(w);
        if (!gs.length) { say('No free sectors available.\n\n'); continue; }
        a = ask(`First sector (${gs[0][0]}-${lastSec(w)}, default ${gs[0][0]}): `);
        if (a === null) break;
        const first = a === '' ? gs[0][0] : +a, gap = gs.find((g) => first >= g[0] && first <= g[1]);
        if (!Number.isInteger(first) || !gap) { say('Value out of range.\n\n'); continue; }
        a = ask(`Last sector, +/-sectors or +/-size{K,M,G,T,P} (${first}-${gap[1]}, default ${gap[1]}): `);
        if (a === null) break;
        let last = gap[1];
        if (a !== '') last = a[0] === '+' ? first + (/^\+\d+$/.test(a) ? +a.slice(1) : sizeSec(a.slice(1))) - 1 : +a;
        if (!Number.isInteger(last) || last < first || last > gap[1]) { say('Value out of range.\n\n'); continue; }
        const p = { n, a: first, b: last, type: 'linux' };
        w.parts.push(p);
        say(`\nCreated a new partition ${n} of type '${typeName(w, p)}' and of size ${ib(last - first + 1)}.\n\n`);
      } else if (k === 'd') {
        const p = pick();
        if (p) { w.parts.splice(w.parts.indexOf(p), 1); say(`\nPartition ${p.n} has been deleted.\n\n`); }
      } else if (k === 't') {
        const p = pick();
        if (!p) continue;
        const a = ask(w.label === 'gpt' ? 'Partition type or alias (type L to list all): ' : 'Hex code or alias (type L to list all): ');
        if (a === null) break;
        const t = ALIAS[a.toLowerCase()];
        if (!t) { say(a.toLowerCase() === 'l' ? ' 82 swap   83 linux   8e lvm   ef uefi\n\n' : `Failed to parse '${a}' partition type.\n\n`); continue; }
        say(`\nChanged type of partition '${typeName(w, p)}' to '${typeName(w, { type: t })}'.\n\n`);
        p.type = t;
      } else if (k === 'w') {
        const busy = commit(ctx.sh, name, w);
        if (busy) { say(`The partition table has been altered.\nCalling ioctl() to re-read partition table.\nRe-reading the partition table failed.: Device or resource busy\n\n${busy} is in use: nothing was changed.\n`); return 1; }
        say('The partition table has been altered.\nCalling ioctl() to re-read partition table.\nSyncing disks.\n\n');
        return 0;
      } else if (k === 'q') { say('\n'); return 0; } else say(`${c}: unknown command\n\n`);
    }
    return 0;
  }
  C.fdisk = function (ctx) {
    const dk = st(ctx.sh), a = ctx.args.filter((x) => x[0] !== '-');
    if (ctx.args.includes('-l')) {
      if (needRoot(ctx, `fdisk: cannot open /dev/${a[0] ? a[0].replace('/dev/', '') : 'sda'}: Permission denied`)) return 1;
      const names = a.length ? a.map((x) => x.replace('/dev/', '')) : Object.keys(dk.devs).sort();
      let rc = 0;
      names.forEach((n, i) => { if (!dk.devs[n]) { ctx.err(`fdisk: cannot open /dev/${n}: No such file or directory`); rc = 1; return; } ctx.out((i ? '\n\n' : '') + diskText(n, dk.devs[n])); });
      return rc;
    }
    if (!a.length) { ctx.err('fdisk: bad usage\nTry \'fdisk --help\' for more information.'); return 1; }
    const b = bdev(dk, ctx.abs(a[0]));
    if (needRoot(ctx, `fdisk: cannot open ${a[0]}: Permission denied`)) return 1;
    if (!b || b.type !== 'disk') { ctx.err(`fdisk: cannot open ${a[0]}: ${b ? 'Not a whole disk' : 'No such file or directory'}`); return 1; }
    return fdiskRun(ctx, dk, b.name);
  };

  /* ================= parted (forme non interactive) ================= */
  const pm = (b) => (b >= 1e9 ? (b / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'GB' : b >= 1e7 ? Math.round(b / 1e6) + 'MB' : Math.round(b / 1e3) + 'kB');
  C.parted = function (ctx) {
    const dk = st(ctx.sh), a = ctx.args.filter((x) => x !== '-s' && x !== '--script' && x !== '-a' && x !== 'optimal');
    const show = (n) => {
      const d = dk.devs[n];
      ctx.out(`Model: TiShell Virtual Disk (scsi)\nDisk /dev/${n}: ${pm(d.sec * 512)}\nSector size (logical/physical): 512B/512B\nPartition Table: ${d.label === 'dos' ? 'msdos' : d.label || 'unknown'}\nDisk Flags: \n\n`);
      if (!d.label) return;
      ctx.out('Number  Start   End     Size    File system  ' + (d.label === 'gpt' ? 'Name     ' : 'Type     ') + 'Flags\n');
      d.parts.slice().sort((x, y) => x.a - y.a).forEach((p) => {
        const v = dk.vols[`/dev/${n}${p.n}`];
        ctx.out(`${pad(p.n, 2)}      ${padr(pm(p.a * 512), 7)} ${padr(pm((p.b + 1) * 512), 7)} ${padr(pm((p.b - p.a + 1) * 512), 7)} ${padr(v ? (v.fs === 'swap' ? 'linux-swap(v1)' : v.fs === 'vfat' ? 'fat32' : v.fs) : '', 12)} ${padr(p.name || 'primary', 8)} ${p.type === 'lvm' ? 'lvm' : p.type === 'swap' ? 'swap' : p.type === 'efi' ? 'boot, esp' : ''}\n`);
      });
      ctx.out('\n');
    };
    if (needRoot(ctx, 'WARNING: You are not superuser.  Watch out for permissions.\nError: Error opening /dev/sda: Permission denied')) return 1;
    if (a[0] === '-l' || a[0] === '--list') { Object.keys(dk.devs).sort().forEach(show); return 0; }
    const b = a[0] && bdev(dk, ctx.abs(a[0]));
    if (!b || b.type !== 'disk') { ctx.err(a[0] ? `Error: Could not stat device ${a[0]} - No such file or directory.` : 'Usage: parted [-s] DEVICE [COMMAND [PARAMETERS]...]'); return 1; }
    const d = b.d, cmd = a[1], p = a.slice(2);
    if (!cmd) { ctx.err('parted: interactive mode is not simulated'); ctx.err(dim(`parted -s ${a[0]} mklabel gpt\nparted -s ${a[0]} mkpart primary ext4 1MiB 500MiB\nparted ${a[0]} print`)); return 1; }
    if (cmd === 'print' || cmd === 'p') { show(b.name); return 0; }
    const w = JSON.parse(JSON.stringify(d));
    if (cmd === 'mklabel' || cmd === 'mktable') {
      if (!/^(gpt|msdos)$/.test(p[0] || '')) { ctx.err('parted: invalid token: ' + (p[0] || '') + '\nError: Expecting a disk label type (gpt, msdos).'); return 1; }
      w.label = p[0] === 'gpt' ? 'gpt' : 'dos'; w.parts = []; w.id = uuid(dk).toUpperCase();
    } else if (cmd === 'mkpart') {
      if (!w.label) { ctx.err(`Error: ${a[0]}: unrecognised disk label`); return 1; }
      const end = p.pop(), start = p.pop();
      const at = (s) => (/%$/.test(s || '') ? Math.floor(w.sec * parseFloat(s) / 100 / MIB) * MIB : sizeSec(s));
      const lo = Math.max(MIB, at(start)), hi = Math.min(lastSec(w), at(end) - 1);
      if (!(hi > lo)) { ctx.err('Error: Invalid partition range. Example: mkpart primary ext4 1MiB 500MiB'); return 1; }
      if (w.parts.some((x) => lo <= x.b && hi >= x.a)) { ctx.err('Error: Can\'t have overlapping partitions.'); return 1; }
      if (w.label === 'dos' && w.parts.length >= 4) { ctx.err('Error: Can\'t have more than 4 primary partitions.'); return 1; }
      let n = 1;
      while (w.parts.some((x) => x.n === n)) n++;
      w.parts.push({ n, a: lo, b: hi, type: /swap/.test(p.join(' ')) ? 'swap' : 'linux', name: p[0] && !/^(ext[234]|xfs|fat32|linux-swap)$/.test(p[0]) ? p[0] : 'primary' });
    } else if (cmd === 'rm') {
      const i = w.parts.findIndex((x) => x.n === +p[0]);
      if (i < 0) { ctx.err('Error: Partition doesn\'t exist.'); return 1; }
      w.parts.splice(i, 1);
    } else if (cmd === 'set' && p[1] === 'lvm') {
      const x = w.parts.find((y) => y.n === +p[0]);
      if (!x) { ctx.err('Error: Partition doesn\'t exist.'); return 1; }
      x.type = p[2] === 'off' ? 'linux' : 'lvm';
    } else { ctx.err(`parted: invalid token: ${cmd}\nCommands: print, mklabel gpt|msdos, mkpart NAME [FS] START END, rm N, set N lvm on`); return 1; }
    const busy = commit(ctx.sh, b.name, w);
    if (busy) { ctx.err(`Error: Partition(s) on ${a[0]} are being used.`); return 1; }
    ctx.out('Information: You may need to update /etc/fstab.\n\n');
    return 0;
  };

  /* ================= mkfs, mkswap, fsck, resize2fs ================= */
  const FSTYPES = ['ext2', 'ext3', 'ext4', 'xfs', 'vfat'];
  /** Vérifie qu'on peut écrire une signature sur `dev` ; renvoie le périphérique ou null (erreur affichée) */
  function target(ctx, dk, dev, who) {
    if (!dev) { ctx.err(`Usage: ${who} [options] device`); return null; }
    const b = bdev(dk, ctx.abs(dev));
    if (!b) { ctx.err(/^mk(fs|e2fs)/.test(who) ? `mke2fs 1.47.0 (5-Feb-2023)\nThe file ${dev} does not exist and no device type was specified.` : `${who}: cannot open ${dev}: No such file or directory`); return null; }
    if (dk.mounts.some((m) => m.dev === b.dev)) { ctx.err(`${dev} is mounted; will not make a filesystem here!`); return null; }
    if (dk.swaps.includes(b.dev) || dk.pvs[b.dev] || (b.type === 'disk' && b.d.parts.length)) { ctx.err(`${dev} is apparently in use by the system; will not make a filesystem here!`); return null; }
    return b;
  }
  function mkfs(ctx, type, args) {
    const dk = st(ctx.sh), g = getopts(args, { flags: 'Fqvf', val: 'LnNbm' });
    const who = 'mkfs.' + type, dev = g.rest[0];
    if (needRoot(ctx, `${who}: Permission denied while trying to determine filesystem size`)) return 1;
    const b = target(ctx, dk, dev, who);
    if (!b) return 1;
    if (b.sec < 8 * MIB) { ctx.err(`${who}: Device size reported to be too small for a ${type} filesystem`); return 1; }
    const v = { fs: type, uuid: uuid(dk, type === 'vfat'), sec: b.sec };
    if (g.o.L || g.o.n) v.label = g.o.L || g.o.n;
    dk.vols[b.dev] = v;
    const blocks = Math.floor(b.sec / 8);
    if (g.o.q) return 0;
    if (type === 'vfat') ctx.out('mkfs.fat 4.2 (2021-01-31)\n');
    else if (type === 'xfs') ctx.out(`meta-data=${padr(dev, 22)} isize=512    agcount=4, agsize=${Math.floor(blocks / 4)} blks\ndata     =                       bsize=4096   blocks=${blocks}, imaxpct=25\nlog      =internal log           bsize=4096   blocks=1368, version=2\n`);
    else {
      ctx.out(`mke2fs 1.47.0 (5-Feb-2023)\nCreating filesystem with ${blocks} 4k blocks and ${Math.floor(blocks / 4)} inodes\nFilesystem UUID: ${v.uuid}\n` +
        (blocks > 32768 ? 'Superblock backups stored on blocks: \n\t' + [32768, 98304, 163840, 229376, 294912].filter((x) => x < blocks).join(', ') + '\n' : '') +
        `\nAllocating group tables: done                            \nWriting inode tables: done                            \n${type === 'ext2' ? '' : 'Creating journal (4096 blocks): done\n'}Writing superblocks and filesystem accounting information: done\n\n`);
    }
    return 0;
  }
  FSTYPES.forEach((t) => { C['mkfs.' + t] = function (ctx) { return mkfs(ctx, t, ctx.args); }; });
  C.mkfs = function (ctx) {
    const a = ctx.args.slice(), i = a.indexOf('-t');
    let type = 'ext2';
    if (i >= 0) { type = a[i + 1] || ''; a.splice(i, 2); }
    if (!FSTYPES.includes(type)) { ctx.err(`mkfs: failed to execute mkfs.${type}: No such file or directory`); return 1; }
    return mkfs(ctx, type, a);
  };
  C.mkswap = function (ctx) {
    const dk = st(ctx.sh), g = getopts(ctx.args, { flags: 'f', val: 'L' });
    if (needRoot(ctx, `mkswap: cannot open ${g.rest[0] || ''}: Permission denied`)) return 1;
    const b = target(ctx, dk, g.rest[0], 'mkswap');
    if (!b) return 1;
    const v = (dk.vols[b.dev] = { fs: 'swap', uuid: uuid(dk), sec: b.sec });
    if (g.o.L) v.label = g.o.L;
    ctx.out(`Setting up swapspace version 1, size = ${ib(b.sec - 8)} (${(b.sec - 8) * 512} bytes)\n${g.o.L ? 'LABEL=' + g.o.L : 'no label'}, UUID=${v.uuid}\n`);
    return 0;
  };
  C.fsck = function (ctx) {
    const dk = st(ctx.sh), dev = ctx.args.filter((x) => x[0] !== '-')[0];
    if (needRoot(ctx, 'fsck: must be superuser')) return 8;
    const b = dev && bdev(dk, spec(dk, dev, ctx.abs) || '');
    if (!b) { ctx.err(dev ? `fsck: error 2 (No such file or directory) while executing fsck.ext2 for ${dev}` : 'Usage: fsck [options] device'); return 8; }
    const v = dk.vols[b.dev];
    ctx.out('fsck from util-linux 2.38.1\n');
    if (!v || v.fs === 'swap') { ctx.err(`e2fsck 1.47.0 (5-Feb-2023)\next2fs_open2: Bad magic number in super-block\nfsck.ext2: Superblock invalid, trying backup blocks...\nfsck.ext2: Bad magic number in super-block while trying to open ${dev}`); return 8; }
    if (dk.mounts.some((m) => m.dev === b.dev)) { ctx.err(`e2fsck 1.47.0 (5-Feb-2023)\n${dev} is mounted.\ne2fsck: Cannot continue, aborting.\n`); return 8; }
    const u = usage(ctx.fs, v.data);
    ctx.out(`e2fsck 1.47.0 (5-Feb-2023)\n${dev}: clean, ${u.n + 11}/${Math.floor(v.sec / 32)} files, ${Math.ceil(u.kb / 4) + 6500}/${Math.floor(v.sec / 8)} blocks\n`);
    return 0;
  };
  C.resize2fs = function (ctx) {
    const dk = st(ctx.sh), dev = ctx.args.filter((x) => x[0] !== '-')[0];
    if (needRoot(ctx, `open: Permission denied while opening ${dev || ''}`)) return 1;
    const b = dev && bdev(dk, ctx.abs(dev)), v = b && dk.vols[b.dev];
    ctx.out('resize2fs 1.47.0 (5-Feb-2023)\n');
    if (!v || !/^ext/.test(v.fs)) { ctx.err(`resize2fs: Bad magic number in super-block while trying to open ${dev || ''}\nCouldn't find valid filesystem superblock.`); return 1; }
    if (v.sec === b.sec) { ctx.out(`The filesystem is already ${Math.floor(b.sec / 8)} (4k) blocks long.  Nothing to do!\n\n`); return 0; }
    const m = dk.mounts.find((x) => x.dev === b.dev);
    if (m) ctx.out(`Filesystem at ${dev} is mounted on ${m.mp}; on-line resizing required\n`);
    v.sec = b.sec;
    ctx.out(`The filesystem on ${dev} is now ${Math.floor(b.sec / 8)} (4k) blocks long.\n\n`);
    return 0;
  };

  /* ================= mount, umount, fstab ================= */
  function normOpts(o, base) {
    let rw = base && /(^|,)ro(,|$)/.test(base) ? 'ro' : 'rw';
    const extra = base ? base.split(',').filter((x) => !/^(rw|ro|relatime)$/.test(x)) : [];
    (o || '').split(',').filter(Boolean).forEach((x) => {
      if (x === 'ro' || x === 'rw') rw = x;
      else if (!/^(defaults|auto|noauto|remount|nofail|user|users|sw)$/.test(x) && !extra.includes(x)) extra.push(x);
    });
    return [rw, 'relatime'].concat(extra).join(',');
  }
  const newRoot = (type) => K.D('root', 0o755, /^ext/.test(type) ? { 'lost+found': K.D('root', 0o700, {}) } : {});
  function doMount(sh, src, mp, type, opts) {
    const dk = st(sh), fs = sh.fs, dev = spec(dk, src), b = dev && bdev(dk, dev);
    if (!b) return /=/.test(src) ? `mount: ${mp}: can't find ${src}.` : `mount: ${mp}: special device ${src} does not exist.`;
    const dir = fs.get(mp);
    if (!dir || dir.t !== 'd') return `mount: ${mp}: mount point does not exist.`;
    const vol = dk.vols[b.dev];
    if (dk.pvs[b.dev]) return `mount: ${mp}: unknown filesystem type 'LVM2_member'.`;
    if (!vol || vol.fs === 'swap' || (type && type !== 'auto' && type !== vol.fs)) return `mount: ${mp}: wrong fs type, bad option, bad superblock on ${src}, missing codepage or helper program, or other error.\n       dmesg(1) may have more information after failed mount system call.`;
    const cur = dk.mounts.find((m) => m.dev === b.dev);
    if (cur) return `mount: ${mp}: ${src} already mounted on ${cur.mp}.`;
    if (dk.mounts.some((m) => m.mp === mp)) return `mount: ${mp}: ${src} already mounted or mount point busy.`;
    const lp = fs.lookupParent(mp, 'root');
    if (lp.e || !lp.p.c[lp.name]) return `mount: ${mp}: mount point does not exist.`;
    const root = vol.data || newRoot(vol.fs);
    delete vol.data;
    dk.mounts.push({ dev: b.dev, mp, fs: vol.fs, opts: normOpts(opts), under: lp.p.c[lp.name] });
    lp.p.c[lp.name] = root;
    sync(sh);
    if (K.syslog) K.syslog(sh, 'kern.log', 'kernel', /^ext/.test(vol.fs) ? `EXT4-fs (${disp(b.dev).replace(/^\/dev\/(mapper\/)?/, '')}): mounted filesystem with ordered data mode. Quota mode: none.` : `${vol.fs.toUpperCase()} (${b.dev.slice(5)}): Mounting filesystem`);
    return null;
  }
  function doUmount(sh, t, force) {
    const dk = st(sh), fs = sh.fs, c = canon(t);
    const m = dk.mounts.slice().reverse().find((x) => x.mp === c || x.dev === c);
    if (!m) return `umount: ${t}: not mounted.`;
    const inside = sh.cwd === m.mp || sh.cwd.startsWith(m.mp + '/');
    if (m.sys || (inside && !force) || dk.mounts.some((x) => x !== m && x.mp.startsWith(m.mp + '/'))) return `umount: ${m.mp}: target is busy.`;
    const lp = fs.lookupParent(m.mp, 'root');
    if (!lp.e) { if (dk.vols[m.dev]) dk.vols[m.dev].data = lp.p.c[lp.name]; lp.p.c[lp.name] = m.under || K.D('root', 0o755, {}); }
    dk.mounts.splice(dk.mounts.indexOf(m), 1);
    if (inside) sh.cwd = '/';
    sync(sh);
    return null;
  }
  function fstab(sh) {
    const n = sh.fs.get('/etc/fstab');
    return (n && n.t === 'f' ? U.lines(n.s) : []).map((l) => l.replace(/#.*/, '').trim().split(/\s+/)).filter((p) => p.length >= 3)
      .map((p) => ({ src: p[0], mp: p[1], type: p[2], opts: p[3] || 'defaults' }));
  }
  /** `mount -a` : monte ce que /etc/fstab décrit ; renvoie les messages d'erreur */
  function mountAll(sh) {
    const dk = st(sh), errs = [];
    fstab(sh).forEach((e) => {
      if (e.type === 'swap' || e.mp === 'none' || /(^|,)noauto(,|$)/.test(e.opts) || dk.mounts.some((m) => m.mp === e.mp)) return;
      const err = doMount(sh, e.src, e.mp, e.type, e.opts);
      if (err && !/(^|,)nofail(,|$)/.test(e.opts)) errs.push(err);
    });
    return errs;
  }
  C.mount = function (ctx) {
    const sh = ctx.sh, dk = st(sh), g = getopts(ctx.args, { flags: 'avrw', val: 'toL', long: { all: 'a' } });
    if (optErr(ctx, g)) return 1;
    const a = g.rest;
    if (!a.length && !g.o.a) {
      const line = (m) => `${disp(m.dev)} on ${m.mp} type ${m.fs} (${m.opts})\n`;
      ctx.out(line(dk.mounts[0]) + 'proc on /proc type proc (rw,nosuid,nodev,noexec,relatime)\ntmpfs on /dev/shm type tmpfs (rw,nosuid,nodev)\n' + dk.mounts.slice(1).map(line).join(''));
      return 0;
    }
    const where = a[a.length - 1] || '';
    if (needRoot(ctx, g.o.a ? 'mount: only root can use "--all" option' : `mount: ${where}: must be superuser to use mount.`)) return g.o.a ? 1 : 32;
    if (g.o.a) { const errs = mountAll(sh); errs.forEach((e) => ctx.err(e)); return errs.length ? 32 : 0; }
    const opts = (g.o.r ? 'ro,' : '') + (g.o.o || '');
    let err;
    if (a.length === 1) {
      const key = /=/.test(a[0]) ? a[0] : canon(ctx.abs(a[0]));
      const cur = dk.mounts.find((m) => m.mp === key || m.dev === key);
      if (/(^|,)remount(,|$)/.test(opts)) {
        if (!cur) { ctx.err(`mount: ${a[0]}: mount point not mounted or bad option.`); return 32; }
        cur.opts = cur.sys ? cur.opts : normOpts(opts, cur.opts);
        sync(sh);
        return 0;
      }
      const e = fstab(sh).find((x) => x.mp === key || x.src === a[0] || spec(dk, x.src) === key);
      if (!e) { ctx.err(`mount: ${a[0]}: can't find in /etc/fstab.`); return 32; }
      err = doMount(sh, e.src, e.mp, g.o.t || e.type, opts ? e.opts + ',' + opts : e.opts);
    } else err = doMount(sh, /=/.test(a[0]) ? a[0] : ctx.abs(a[0]), canon(ctx.abs(a[1])), g.o.t, opts);
    if (err) { ctx.err(err); return 32; }
    return 0;
  };
  C.umount = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-');
    if (!a.length) { ctx.err('umount: bad usage\nTry \'umount --help\' for more information.'); return 1; }
    if (needRoot(ctx, `umount: ${a[0]}: must be superuser to unmount.`)) return 32;
    let rc = 0;
    a.forEach((t) => { const e = doUmount(ctx.sh, ctx.abs(t)); if (e) { ctx.err(e.replace(ctx.abs(t) + ': not', t + ': not')); rc = 32; } });
    return rc;
  };

  /* ================= df, lsblk, blkid ================= */
  function dh(k) {
    if (!k) return '0';
    let v = k, i = 0;
    while (v >= 1024 && i < 3) { v /= 1024; i++; }
    return (v < 10 && i ? (Math.ceil(v * 10) / 10).toFixed(1) : String(Math.ceil(v))) + 'KMGT'[i];
  }
  C.df = function (ctx) {
    const g = getopts(ctx.args, { flags: 'hTak', long: { 'human-readable': 'h' } });
    if (optErr(ctx, g)) return 1;
    const dk = st(ctx.sh), fs = ctx.fs;
    const FIX = { '/': [20509264, 4403712, 15040512], '/boot/efi': [106858, 6186, 100673] };
    let rows = [];
    dk.mounts.forEach((m) => {
      if (FIX[m.mp]) rows.push([disp(m.dev), m.fs].concat(FIX[m.mp], [m.mp]));
      else {
        const vol = dk.vols[m.dev], size = capKb(vol), used = usage(fs, fs.get(m.mp)).kb + (/^ext/.test(m.fs) ? 24 : 0);
        rows.push([disp(m.dev), m.fs, size, used, Math.max(0, Math.floor(size * (/^ext/.test(m.fs) ? 0.95 : 1)) - used), m.mp]);
      }
      if (m.mp === '/') rows.push(['tmpfs', 'tmpfs', 1017856, 0, 1017856, '/dev/shm']);
    });
    if (g.rest.length) {
      const pick = [];
      for (const f of g.rest) {
        const abs = ctx.abs(f);
        if (!fs.get(abs)) { ctx.err(`df: ${f}: No such file or directory`); continue; }
        const r = rows.filter((x) => abs === x[5] || x[5] === '/' || abs.startsWith(x[5] + '/')).sort((x, y) => y[5].length - x[5].length)[0];
        if (!pick.includes(r)) pick.push(r);
      }
      if (!pick.length) return 1;
      rows = pick;
    }
    const num = (k) => (g.o.h ? dh(k) : String(k));
    const tab = rows.map((r) => [r[0]].concat(g.o.T ? [r[1]] : [], [num(r[2]), num(r[3]), num(r[4]), (r[3] + r[4] ? Math.ceil(r[3] / (r[3] + r[4]) * 100) : 0) + '%', r[5]]));
    const head = ['Filesystem'].concat(g.o.T ? ['Type'] : [], g.o.h ? ['Size', 'Used', 'Avail'] : ['1K-blocks', 'Used', 'Available'], ['Use%', 'Mounted on']);
    const w = head.map((h, i) => Math.max(h.length, ...tab.map((r) => r[i].length)));
    w[0] = Math.max(w[0], 14);
    if (g.o.h) for (let i = (g.o.T ? 2 : 1); i < w.length - 2; i++) w[i] = Math.max(w[i], 5);
    const t0 = g.o.T ? 1 : 0;
    [head].concat(tab).forEach((r) => ctx.out(r.map((c, i) => (i <= t0 ? padr(c, w[i]) : i === r.length - 1 ? c : pad(c, w[i]))).join(' ') + '\n'));
    return 0;
  };
  C.lsblk = function (ctx) {
    const dk = st(ctx.sh), full = ctx.args.some((x) => /^-\w*f/.test(x)), rows = [];
    const where = (dev) => { const m = dk.mounts.find((x) => x.dev === dev); return m ? m.mp : dk.swaps.includes(dev) ? '[SWAP]' : ''; };
    const lvRows = (dev, indent) => {
      const pv = dk.pvs[dev];
      if (!pv || !pv.vg || !dk.vgs[pv.vg]) return;
      const names = Object.keys(dk.vgs[pv.vg].lvs), all = Object.keys(dk.vgs).reduce((l, v) => l.concat(Object.keys(dk.vgs[v].lvs).map((x) => v + '/' + x)), []);
      names.forEach((l, i) => rows.push([`${indent}${i === names.length - 1 ? '└─' : '├─'}${pv.vg}-${l}`, 253, all.indexOf(pv.vg + '/' + l), dk.vgs[pv.vg].lvs[l].sec, 'lvm', `/dev/${pv.vg}/${l}`]));
    };
    Object.keys(dk.devs).sort().forEach((d, k) => {
      rows.push([d, 8, k * 16, dk.devs[d].sec, 'disk', '/dev/' + d]);
      lvRows('/dev/' + d, '');
      const ps = dk.devs[d].parts.slice().sort((x, y) => x.n - y.n);
      ps.forEach((p, i) => { rows.push([`${i === ps.length - 1 ? '└─' : '├─'}${d}${p.n}`, 8, k * 16 + p.n, p.b - p.a + 1, 'part', `/dev/${d}${p.n}`]); lvRows(`/dev/${d}${p.n}`, i === ps.length - 1 ? '  ' : '│ '); });
    });
    const w = Math.max(7, ...rows.map((r) => r[0].length));
    if (full) {
      ctx.out(`${padr('NAME', w)} ${padr('FSTYPE', 11)} ${padr('LABEL', 8)} ${padr('UUID', 36)} MOUNTPOINTS\n`);
      rows.forEach((r) => { const v = dk.vols[r[5]], pv = dk.pvs[r[5]]; ctx.out(`${padr(r[0], w)} ${padr(pv ? 'LVM2_member' : v ? v.fs : '', 11)} ${padr((v && v.label) || '', 8)} ${padr(pv ? pv.uuid : v ? v.uuid : '', 36)} ${where(r[5])}\n`.replace(/ +\n$/, '\n')); });
      return 0;
    }
    ctx.out(`${padr('NAME', w)} MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\n`);
    rows.forEach((r) => ctx.out(`${padr(r[0], w)} ${pad(r[1], 3)}:${padr(r[2], 3)} ${pad(0, 2)} ${pad(hs(r[3]), 5)} ${pad(0, 2)} ${padr(r[4], 4)} ${where(r[5])}\n`));
    return 0;
  };
  C.blkid = function (ctx) {
    if (ctx.user !== 'root') return 2;
    const dk = st(ctx.sh), want = ctx.args.filter((x) => x[0] !== '-').map((x) => canon(ctx.abs(x)));
    let n = 0;
    allDevs(dk).filter((d) => !want.length || want.includes(d)).forEach((d) => {
      const v = dk.vols[d], pv = dk.pvs[d];
      if (pv) ctx.out(`${disp(d)}: UUID="${pv.uuid}" TYPE="LVM2_member"\n`);
      else if (v) ctx.out(`${disp(d)}: ${v.label ? `LABEL="${v.label}" ` : ''}UUID="${v.uuid}"${v.fs === 'swap' ? '' : ` BLOCK_SIZE="${v.fs === 'vfat' ? 512 : 4096}"`} TYPE="${v.fs}"\n`);
      else return;
      n++;
    });
    return n ? 0 : 2;
  };

  /* ================= swap ================= */
  const swapKb = (dk) => dk.swaps.reduce((s, d) => s + Math.floor((bdev(dk, d) || { sec: 0 }).sec / 2), 0);
  C.swapon = function (ctx) {
    const sh = ctx.sh, dk = st(sh), a = ctx.args.filter((x) => x[0] !== '-');
    if (!a.length && !ctx.args.includes('-a')) {
      if (dk.swaps.length) ctx.out('NAME      TYPE      SIZE USED PRIO\n' + dk.swaps.map((d) => `${padr(disp(d), 9)} partition ${pad(hs((bdev(dk, d) || { sec: 0 }).sec), 4)}   0B   -2\n`).join(''));
      return 0;
    }
    if (needRoot(ctx, `swapon: ${a[0] || '/etc/fstab'}: swapon failed: Operation not permitted`)) return 255;
    const list = a.length ? a : fstab(sh).filter((e) => e.type === 'swap').map((e) => e.src);
    let rc = 0;
    list.forEach((s) => {
      const dev = spec(dk, s, ctx.abs), b = dev && bdev(dk, dev);
      if (!b) { ctx.err(`swapon: cannot open ${s}: No such file or directory`); rc = 255; return; }
      if (dk.swaps.includes(b.dev)) { if (a.length) { ctx.err(`swapon: ${s}: swapon failed: Device or resource busy`); rc = 255; } return; }
      if (!dk.vols[b.dev] || dk.vols[b.dev].fs !== 'swap') { ctx.err(`swapon: ${s}: read swap header failed`); rc = 255; return; }
      dk.swaps.push(b.dev);
    });
    sync(sh);
    return rc;
  };
  C.swapoff = function (ctx) {
    const sh = ctx.sh, dk = st(sh), a = ctx.args.filter((x) => x[0] !== '-');
    if (needRoot(ctx, 'swapoff: Not superuser.')) return 1;
    if (ctx.args.includes('-a')) dk.swaps = [];
    else if (!a.length) { ctx.err('swapoff: bad usage\nTry \'swapoff --help\' for more information.'); return 1; }
    let rc = 0;
    a.forEach((s) => { const dev = spec(dk, s, ctx.abs), i = dk.swaps.indexOf(dev); if (i < 0) { ctx.err(`swapoff: ${s}: swapoff failed: Invalid argument`); rc = 255; } else dk.swaps.splice(i, 1); });
    sync(sh);
    return rc;
  };
  const free0 = C.free;
  C.free = function (ctx) {
    const lines = [];
    const rc = free0(Object.assign({}, ctx, { out: (s) => lines.push(s) }));
    const kb = swapKb(st(ctx.sh)), h = ctx.args.some((x) => /^-\w*h|--human/.test(x));
    const cell = (v) => pad(h ? (v ? (v >= 1048576 ? (Math.round(v / 104857.6) / 10) + 'Gi' : Math.round(v / 1024) + 'Mi') : '0B') : v, 11);
    ctx.out(lines.join('').replace(/^Swap:.*$/m, 'Swap:   ' + cell(kb) + ' ' + cell(0) + ' ' + cell(kb)));
    return rc;
  };

  /* ================= quotas (utilisateurs) ================= */
  /** Montage visé par un chemin ou un périphérique, avec son volume */
  function qTarget(ctx, t, who) {
    const dk = st(ctx.sh), c = canon(ctx.abs(t || ''));
    const m = dk.mounts.find((x) => !x.sys && (x.mp === c || x.dev === c));
    if (!m || !/usrquota|quota/.test(m.opts)) { ctx.err(`${who}: Mountpoint (or device) ${t || ''} not found or has no quota enabled.`); return null; }
    return { m, vol: dk.vols[m.dev] };
  }
  // Le vrai fichier est binaire ; ici on y garde les limites en clair (utilisateur souple stricte i_souple i_stricte)
  function quotaFile(fs, q) {
    const n = K.F(Object.keys(q.vol.q.lim).sort().map((u) => `${u} ${q.vol.q.lim[u].join(' ')}\n`).join(''), 'root', 0o600);
    fs.forcePut(q.m.mp + '/aquota.user', n, 'root');
  }
  C.quotacheck = function (ctx) {
    if (needRoot(ctx, 'quotacheck: Cannot open quotafile: Permission denied')) return 1;
    const t = ctx.args.filter((x) => x[0] !== '-')[0], q = qTarget(ctx, t, 'quotacheck');
    if (!q) return 1;
    q.vol.q = q.vol.q || { on: false, lim: {} };
    quotaFile(ctx.fs, q);
    return 0;
  };
  const quotaSwitch = (on) => function (ctx) {
    const me = on ? 'quotaon' : 'quotaoff';
    if (needRoot(ctx, `${me}: using ${me} requires root`)) return 1;
    const t = ctx.args.filter((x) => x[0] !== '-')[0], q = qTarget(ctx, t, me);
    if (!q) return 1;
    if (!q.vol.q || !ctx.fs.get(q.m.mp + '/aquota.user')) { ctx.err(`${me}: cannot find ${q.m.mp}/aquota.user on ${disp(q.m.dev)} [${q.m.mp}]\n${me}: run 'quotacheck -cum ${q.m.mp}' first`); return 1; }
    q.vol.q.on = on;
    return 0;
  };
  C.quotaon = quotaSwitch(true);
  C.quotaoff = quotaSwitch(false);
  C.setquota = function (ctx) {
    if (needRoot(ctx, 'setquota: Cannot open quotafile: Permission denied')) return 1;
    const a = ctx.args.filter((x) => x !== '-u');
    if (a.length !== 6 || a.slice(1, 5).some((x) => !/^\d+[KMG]?$/.test(x))) { ctx.err('Usage:\n  setquota [-u] <user> <block-softlimit> <block-hardlimit> <inode-softlimit> <inode-hardlimit> <filesystem>'); return 1; }
    if (!K.USERS[a[0]]) { ctx.err(`setquota: user ${a[0]} does not exist.`); return 1; }
    const q = qTarget(ctx, a[5], 'setquota');
    if (!q) return 1;
    if (!q.vol.q) { ctx.err(`setquota: Quota file not found or has wrong format.\nsetquota: run 'quotacheck -cum ${q.m.mp}' first`); return 1; }
    const kb = (x) => (/[KMG]$/.test(x) ? sizeSec(x) / 2 : +x);
    q.vol.q.lim[a[0]] = [kb(a[1]), kb(a[2]), +a[3], +a[4]];
    quotaFile(ctx.fs, q);
    return 0;
  };
  function quotaRows(ctx, user) {
    const dk = st(ctx.sh), out = [];
    dk.mounts.forEach((m) => {
      const vol = dk.vols[m.dev];
      if (m.sys || !vol || !vol.q) return;
      out.push({ m, lim: vol.q.lim[user] || [0, 0, 0, 0], u: usage(ctx.fs, ctx.fs.get(m.mp), user) });
    });
    return out;
  }
  C.quota = function (ctx) {
    const a = ctx.args.filter((x) => x[0] !== '-'), user = a[0] || ctx.user;
    if (!K.USERS[user]) { ctx.err(`quota: user ${user} does not exist.`); return 1; }
    if (user !== ctx.user && ctx.user !== 'root') { ctx.err(`quota: error while getting quota from device for user ${user}: Operation not permitted`); return 1; }
    const rows = quotaRows(ctx, user).filter((r) => r.lim.some(Boolean));
    if (!rows.length) { ctx.out(`Disk quotas for user ${user} (uid ${K.USERS[user].uid}): none\n`); return 0; }
    ctx.out(`Disk quotas for user ${user} (uid ${K.USERS[user].uid}): \n     Filesystem  blocks   quota   limit   grace   files   quota   limit   grace\n`);
    rows.forEach((r) => {
      const over = r.lim[0] && r.u.kb > r.lim[0];
      ctx.out(`${pad(disp(r.m.dev), 15)} ${pad(r.u.kb + (over ? '*' : ''), 7)} ${pad(r.lim[0], 7)} ${pad(r.lim[1], 7)} ${pad(over ? '7days' : '', 7)} ${pad(r.u.n, 7)} ${pad(r.lim[2], 7)} ${pad(r.lim[3], 7)}        \n`);
    });
    return 0;
  };
  C.repquota = function (ctx) {
    if (needRoot(ctx, 'repquota: Cannot open quotafile: Permission denied')) return 1;
    const dk = st(ctx.sh), a = ctx.args.filter((x) => x[0] !== '-');
    const ms = a.length ? [qTarget(ctx, a[0], 'repquota')].filter(Boolean).map((q) => q.m) : dk.mounts.filter((m) => !m.sys && dk.vols[m.dev] && dk.vols[m.dev].q);
    if (!ms.length) { if (!a.length) ctx.err('repquota: No correct mountpoint specified.'); return 1; }
    ms.forEach((m) => {
      const vol = dk.vols[m.dev], root = ctx.fs.get(m.mp), owners = {};
      if (!vol.q) { ctx.err(`repquota: Quota file not found. Run 'quotacheck -cum ${m.mp}' first`); return; }
      const walk = (d) => Object.values(d.c).forEach((ch) => { owners[ch.o] = 1; if (ch.t === 'd') walk(ch); });
      owners.root = 1; walk(root);
      Object.keys(vol.q.lim).forEach((u) => { owners[u] = 1; });
      ctx.out(`*** Report for user quotas on device ${disp(m.dev)}\nBlock grace time: 7days; Inode grace time: 7days\n                        Block limits                File limits\nUser            used    soft    hard  grace    used  soft  hard  grace\n----------------------------------------------------------------------\n`);
      Object.keys(owners).sort((x, y) => (K.USERS[x] || { uid: 9e9 }).uid - (K.USERS[y] || { uid: 9e9 }).uid).forEach((u) => {
        const l = vol.q.lim[u] || [0, 0, 0, 0], us = usage(ctx.fs, root, u), over = l[0] && us.kb > l[0];
        ctx.out(`${padr(u, 9)} ${over ? '+' : '-'}- ${pad(us.kb, 7)} ${pad(l[0], 7)} ${pad(l[1], 7)} ${pad(over ? '7days' : '', 6)} ${pad(us.n, 7)} ${pad(l[2], 5)} ${pad(l[3], 5)}       \n`);
      });
      ctx.out('\n');
    });
    return 0;
  };
  C.edquota = function (ctx) {
    ctx.err('edquota: interactive editing is not simulated; use setquota instead');
    ctx.err(dim('sudo setquota -u ' + (ctx.args.filter((x) => x[0] !== '-')[0] || 'ana') + ' 1000 2000 0 0 /mnt/data'));
    return 1;
  };

  /* ================= LVM ================= */
  const lsz = (sec) => { const m = sec / MIB; return m >= 1024 ? (m / 1024).toFixed(2) + 'g' : m.toFixed(2) + 'm'; };
  const lsz2 = (sec) => { const m = sec / MIB; return m >= 1024 ? (m / 1024).toFixed(2) + ' GiB' : m.toFixed(2) + ' MiB'; };
  const pvExt = (b) => Math.floor((b.sec - MIB) / EXT);
  const vgTotal = (dk, vg) => dk.vgs[vg].pvs.reduce((s, d) => s + pvExt(bdev(dk, d) || { sec: MIB }), 0);
  const vgUsed = (dk, vg) => Object.values(dk.vgs[vg].lvs).reduce((s, l) => s + l.sec / EXT, 0);
  const lvmRoot = (ctx, who) => needRoot(ctx, `  WARNING: Running as a non-root user. Functionality may be unavailable.\n  /run/lock/lvm/P_global:aux: open failed: Permission denied\n  ${who}: must be run as root`);
  /** `/dev/vg/lv`, `/dev/mapper/vg-lv` ou `vg/lv` → {vg, lv} */
  function lvRef(dk, s) {
    const m = /^(?:\/dev\/)?([\w.]+)\/([\w.]+)$/.exec(canon(s));
    return m && dk.vgs[m[1]] && dk.vgs[m[1]].lvs[m[2]] ? { vg: m[1], lv: m[2] } : null;
  }
  function lvNodes(sh, vg, lv, on) {
    const fs = sh.fs;
    if (on) { const n = K.F('', 'root', 0o660); n.g = 'disk'; fs.forcePut(`/dev/${vg}/${lv}`, n, 'root'); fs.forcePut(`/dev/mapper/${vg}-${lv}`, K.L(`../${vg}/${lv}`), 'root'); return; }
    fs.forceDel(`/dev/${vg}/${lv}`); fs.forceDel(`/dev/mapper/${vg}-${lv}`);
    const d = fs.get('/dev/' + vg);
    if (d && d.t === 'd' && !Object.keys(d.c).length) fs.forceDel('/dev/' + vg);
  }
  C.pvcreate = function (ctx) {
    const dk = st(ctx.sh), a = ctx.args.filter((x) => x[0] !== '-');
    if (lvmRoot(ctx, 'pvcreate')) return 5;
    if (!a.length) { ctx.err('  No command with matching syntax recognised.  Run \'pvcreate --help\' for more information.'); return 3; }
    let rc = 0;
    a.forEach((s) => {
      const b = bdev(dk, ctx.abs(s));
      if (!b || b.type === 'lvm') { ctx.err(`  No device found for ${s}.`); rc = 5; return; }
      if (dk.pvs[b.dev]) { ctx.out(`  Physical volume "${s}" successfully created.\n`); return; }
      if (dk.mounts.some((m) => m.dev === b.dev) || dk.swaps.includes(b.dev)) { ctx.err(`  Can't open ${s} exclusively.  Mounted filesystem?`); rc = 5; return; }
      if (b.type === 'disk' && b.d.parts.length) { ctx.err(`  Cannot use ${s}: device is partitioned`); rc = 5; return; }
      delete dk.vols[b.dev];
      dk.pvs[b.dev] = { vg: null, uuid: U.hex(U.rng(dk.seq++ * 7919 + 1), 32).replace(/^(.{6})(.{4})(.{4})(.{4})(.{4})(.{4})(.{6})$/, '$1-$2-$3-$4-$5-$6-$7') };
      ctx.out(`  Physical volume "${s}" successfully created.\n`);
    });
    return rc;
  };
  C.pvremove = function (ctx) {
    const dk = st(ctx.sh), a = ctx.args.filter((x) => x[0] !== '-');
    if (lvmRoot(ctx, 'pvremove')) return 5;
    let rc = 0;
    a.forEach((s) => {
      const d = canon(ctx.abs(s)), pv = dk.pvs[d];
      if (!pv) { ctx.err(`  No PV found on device ${s}.`); rc = 5; return; }
      if (pv.vg) { ctx.err(`  PV ${s} is used by VG ${pv.vg} so please use vgreduce first.`); rc = 5; return; }
      delete dk.pvs[d];
      ctx.out(`  Labels on physical volume "${s}" successfully wiped.\n`);
    });
    return rc;
  };
  const vgAdd = (create) => function (ctx) {
    const dk = st(ctx.sh), a = ctx.args.filter((x) => x[0] !== '-'), me = create ? 'vgcreate' : 'vgextend';
    if (lvmRoot(ctx, me)) return 5;
    const vg = a[0], devs = a.slice(1).map((s) => canon(ctx.abs(s)));
    if (!vg || !devs.length) { ctx.err(`  No command with matching syntax recognised.  Run '${me} --help' for more information.`); return 3; }
    if (create ? dk.vgs[vg] : !dk.vgs[vg]) { ctx.err(create ? `  A volume group called ${vg} already exists.` : `  Volume group "${vg}" not found\n  Cannot process volume group ${vg}`); return 5; }
    if (create && !/^[\w.]+$/.test(vg)) { ctx.err(`  New volume group name "${vg}" is invalid.`); return 3; }
    for (const d of devs) {
      if (!dk.pvs[d]) {                              // comme le vrai : vgcreate initialise le PV si besoin
        const r = C.pvcreate(Object.assign({}, ctx, { args: [d] }));
        if (r) return r;
      }
      if (dk.pvs[d].vg) { ctx.err(`  Physical volume '${d}' is already in volume group '${dk.pvs[d].vg}'\n  Unable to add physical volume '${d}' to volume group '${vg}'`); return 5; }
    }
    if (create) dk.vgs[vg] = { pvs: [], lvs: {} };
    devs.forEach((d) => { dk.pvs[d].vg = vg; dk.vgs[vg].pvs.push(d); });
    ctx.out(create ? `  Volume group "${vg}" successfully created\n` : `  Volume group "${vg}" successfully extended\n`);
    return 0;
  };
  C.vgcreate = vgAdd(true);
  C.vgextend = vgAdd(false);
  C.vgremove = function (ctx) {
    const dk = st(ctx.sh), vg = ctx.args.filter((x) => x[0] !== '-')[0];
    if (lvmRoot(ctx, 'vgremove')) return 5;
    if (!dk.vgs[vg]) { ctx.err(`  Volume group "${vg || ''}" not found\n  Cannot process volume group ${vg || ''}`); return 5; }
    const n = Object.keys(dk.vgs[vg].lvs).length;
    if (n) { ctx.err(`  Volume group "${vg}" still contains ${n} logical volume(s)\n  Remove them first with lvremove.`); return 5; }
    dk.vgs[vg].pvs.forEach((d) => { if (dk.pvs[d]) dk.pvs[d].vg = null; });
    delete dk.vgs[vg];
    ctx.out(`  Volume group "${vg}" successfully removed\n`);
    return 0;
  };
  /** `-L 500M`, `-L +1G`, `-l 100%FREE`, `-l 50` → nombre d'étendues voulues (rel = ajout) */
  function lvSize(g, free, cur, total) {
    const L = g.o.L, l = g.o.l;
    if (L !== undefined) { const rel = L[0] === '+', s = sizeSec(rel ? L.slice(1) : L); return isNaN(s) ? null : (rel ? cur : 0) + Math.ceil(s / EXT); }
    if (l !== undefined) {
      const rel = l[0] === '+', v = rel ? l.slice(1) : l, m = /^(\d+)%(FREE|VG)$/i.exec(v);
      const n = m ? Math.floor((m[2].toUpperCase() === 'FREE' ? free : total) * +m[1] / 100) : /^\d+$/.test(v) ? +v : NaN;
      return isNaN(n) ? null : (rel || (m && m[2].toUpperCase() === 'FREE' && cur) ? cur : 0) + n;
    }
    return null;
  }
  C.lvcreate = function (ctx) {
    const dk = st(ctx.sh), g = getopts(ctx.args, { flags: 'yZ', val: 'Lln', long: { name: 'n', size: 'L', extents: 'l', yes: 'y' } });
    if (lvmRoot(ctx, 'lvcreate')) return 5;
    const vg = g.rest[0];
    if (!vg || (g.o.L === undefined && g.o.l === undefined)) { ctx.err('  No command with matching syntax recognised.  Run \'lvcreate --help\' for more information.\n  Example: lvcreate -L 500M -n data vg0'); return 3; }
    if (!dk.vgs[vg]) { ctx.err(`  Volume group "${vg}" not found\n  Cannot process volume group ${vg}`); return 5; }
    const total = vgTotal(dk, vg), free = total - vgUsed(dk, vg), want = lvSize(g, free, 0, total);
    let name = g.o.n;
    if (!name) { let k = 0; while (dk.vgs[vg].lvs['lvol' + k]) k++; name = 'lvol' + k; }
    if (!/^[\w.]+$/.test(name) || !want) { ctx.err(want ? `  Logical volume name "${name}" is invalid.` : '  Invalid argument for --size'); return 3; }
    if (dk.vgs[vg].lvs[name]) { ctx.err(`  Logical Volume "${name}" already exists in volume group "${vg}"`); return 5; }
    if (want > free) { ctx.err(`  Volume group "${vg}" has insufficient free space (${free} extents): ${want} required.`); return 5; }
    dk.vgs[vg].lvs[name] = { sec: want * EXT };
    lvNodes(ctx.sh, vg, name, true);
    ctx.out(`  Logical volume "${name}" created.\n`);
    return 0;
  };
  C.lvextend = function (ctx) {
    const dk = st(ctx.sh), g = getopts(ctx.args, { flags: 'ry', val: 'Ll', long: { resizefs: 'r', size: 'L', extents: 'l' } });
    if (lvmRoot(ctx, 'lvextend')) return 5;
    const r = g.rest[0] && lvRef(dk, /^\//.test(g.rest[0]) ? g.rest[0] : g.rest[0]);
    if (!r) { ctx.err(g.rest[0] ? `  Failed to find logical volume "${g.rest[0].replace('/dev/', '')}"` : '  Please specify a logical volume path. Example: lvextend -L +200M /dev/vg0/data'); return 5; }
    const lv = dk.vgs[r.vg].lvs[r.lv], cur = lv.sec / EXT, total = vgTotal(dk, r.vg), free = total - vgUsed(dk, r.vg), want = lvSize(g, free, cur, total);
    if (!want) { ctx.err('  Please specify either size or extents'); return 3; }
    if (want <= cur) { ctx.err(`  New size (${want} extents) matches existing size (${cur} extents).`); return 5; }
    if (want - cur > free) { ctx.err(`  Insufficient free space: ${want - cur} extents needed, but only ${free} available`); return 5; }
    lv.sec = want * EXT;
    ctx.out(`  Size of logical volume ${r.vg}/${r.lv} changed from ${lsz2(cur * EXT)} (${cur} extents) to ${lsz2(lv.sec)} (${want} extents).\n  Logical volume ${r.vg}/${r.lv} successfully resized.\n`);
    if (g.o.r) return C.resize2fs(Object.assign({}, ctx, { args: [`/dev/${r.vg}/${r.lv}`] }));
    return 0;
  };
  C.lvremove = function (ctx) {
    const dk = st(ctx.sh), a = ctx.args.filter((x) => x[0] !== '-');
    if (lvmRoot(ctx, 'lvremove')) return 5;
    const r = a[0] && lvRef(dk, a[0]);
    if (!r) { ctx.err(`  Failed to find logical volume "${(a[0] || '').replace('/dev/', '')}"`); return 5; }
    const dev = `/dev/${r.vg}/${r.lv}`;
    if (inUse(dk, dev)) { ctx.err(`  Logical volume ${r.vg}/${r.lv} contains a filesystem in use.`); return 5; }
    delete dk.vgs[r.vg].lvs[r.lv];
    delete dk.vols[dev];
    lvNodes(ctx.sh, r.vg, r.lv, false);
    ctx.out(`  Logical volume "${r.lv}" successfully removed.\n`);
    return 0;
  };
  const table = (ctx, head, rows) => {
    const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
    [head].concat(rows).forEach((r) => ctx.out('  ' + r.map((c, i) => (/^[#PVL]S|^#|Free$/.test(head[i]) ? pad(c, w[i]) : padr(c, w[i]))).join(' ').trimEnd() + '\n'));
  };
  C.pvs = function (ctx) {
    const dk = st(ctx.sh);
    if (lvmRoot(ctx, 'pvs')) return 5;
    const rows = Object.keys(dk.pvs).sort().map((d) => {
      const e = pvExt(bdev(dk, d) || { sec: MIB }), vg = dk.pvs[d].vg;
      const used = vg ? Math.min(e, Math.max(0, vgUsed(dk, vg) - dk.vgs[vg].pvs.slice(0, dk.vgs[vg].pvs.indexOf(d)).reduce((s, x) => s + pvExt(bdev(dk, x) || { sec: MIB }), 0))) : 0;
      return [d, vg || '', 'lvm2', vg ? 'a--' : '---', lsz(e * EXT), lsz((e - used) * EXT)];
    });
    if (rows.length) table(ctx, ['PV', 'VG', 'Fmt', 'Attr', 'PSize', 'PFree'], rows);
    return 0;
  };
  C.vgs = function (ctx) {
    const dk = st(ctx.sh);
    if (lvmRoot(ctx, 'vgs')) return 5;
    const rows = Object.keys(dk.vgs).sort().map((v) => [v, dk.vgs[v].pvs.length, Object.keys(dk.vgs[v].lvs).length, 0, 'wz--n-', lsz(vgTotal(dk, v) * EXT), lsz((vgTotal(dk, v) - vgUsed(dk, v)) * EXT)]);
    if (rows.length) table(ctx, ['VG', '#PV', '#LV', '#SN', 'Attr', 'VSize', 'VFree'], rows);
    return 0;
  };
  C.lvs = function (ctx) {
    const dk = st(ctx.sh);
    if (lvmRoot(ctx, 'lvs')) return 5;
    const rows = [];
    Object.keys(dk.vgs).sort().forEach((v) => Object.keys(dk.vgs[v].lvs).forEach((l) => rows.push([l, v, dk.mounts.some((m) => m.dev === `/dev/${v}/${l}`) ? '-wi-ao----' : '-wi-a-----', lsz(dk.vgs[v].lvs[l].sec)])));
    if (rows.length) table(ctx, ['LV', 'VG', 'Attr', 'LSize'], rows);
    return 0;
  };
  const display = (what) => function (ctx) {
    const dk = st(ctx.sh);
    if (lvmRoot(ctx, what + 'display')) return 5;
    const kv = (k, v) => ctx.out(`  ${padr(k, 21)} ${v}\n`);
    if (what === 'pv') Object.keys(dk.pvs).sort().forEach((d) => { const e = pvExt(bdev(dk, d) || { sec: MIB }); ctx.out('  --- Physical volume ---\n'); kv('PV Name', d); kv('VG Name', dk.pvs[d].vg || ''); kv('PV Size', lsz2(e * EXT)); kv('PE Size', '4.00 MiB'); kv('Total PE', e); kv('PV UUID', dk.pvs[d].uuid); ctx.out('   \n'); });
    if (what === 'vg') Object.keys(dk.vgs).sort().forEach((v) => { const t = vgTotal(dk, v), u = vgUsed(dk, v); ctx.out('  --- Volume group ---\n'); kv('VG Name', v); kv('Format', 'lvm2'); kv('Cur LV', Object.keys(dk.vgs[v].lvs).length); kv('Cur PV', dk.vgs[v].pvs.length); kv('VG Size', lsz2(t * EXT)); kv('PE Size', '4.00 MiB'); kv('Total PE', t); kv('Alloc PE / Size', `${u} / ${lsz2(u * EXT)}`); kv('Free  PE / Size', `${t - u} / ${lsz2((t - u) * EXT)}`); ctx.out('   \n'); });
    if (what === 'lv') Object.keys(dk.vgs).sort().forEach((v) => Object.keys(dk.vgs[v].lvs).forEach((l) => { const s = dk.vgs[v].lvs[l].sec; ctx.out('  --- Logical volume ---\n'); kv('LV Path', `/dev/${v}/${l}`); kv('LV Name', l); kv('VG Name', v); kv('LV Status', 'available'); kv('LV Size', lsz2(s)); kv('Current LE', s / EXT); ctx.out('   \n'); }));
    return 0;
  };
  C.pvdisplay = display('pv');
  C.vgdisplay = display('vg');
  C.lvdisplay = display('lv');

  /* ================= dd ================= */
  C.dd = function (ctx) {
    const o = {}, dk = st(ctx.sh), fs = ctx.fs;
    for (const a of ctx.args) { const i = a.indexOf('='); if (i < 1) { ctx.err(`dd: unrecognized operand '${a}'\nTry 'dd --help' for more information.`); return 1; } o[a.slice(0, i)] = a.slice(i + 1); }
    const bs = o.bs === undefined ? 512 : /^\d+$/.test(o.bs) ? +o.bs : sizeSec(o.bs) * 512;
    const count = o.count === undefined ? null : +o.count;
    if (!(bs > 0) || (count !== null && !(count >= 0))) { ctx.err(`dd: invalid number: '${o.bs && !(bs > 0) ? o.bs : o.count}'`); return 1; }
    let bytes, text = null, srcDev = null;
    if (o.if === undefined) { text = ctx.stdin || ''; bytes = U.bytes(text); } else {
      const abs = ctx.abs(o.if), b = bdev(dk, abs);
      if (/^\/dev\/(zero|urandom|random)$/.test(abs)) { if (count === null) { ctx.err(`dd: ${abs} never ends: add count=N`); return 1; } bytes = bs * count; } else if (b) {
        if (needRoot(ctx, `dd: failed to open '${o.if}': Permission denied`)) return 1;
        srcDev = b; bytes = b.sec * 512;
      } else {
        const lk = fs.lookup(abs, ctx.user);
        if (lk.e || lk.n.t !== 'f' || !fs.can(lk.n, ctx.user, 'r')) { ctx.err(`dd: failed to open '${o.if}': ${lk.e ? K.ERR[lk.e] || lk.e : lk.n.t !== 'f' ? 'Is a directory' : 'Permission denied'}`); return 1; }
        text = lk.n.sz === undefined ? lk.n.s : null; bytes = fs.size(lk.n);
      }
    }
    if (count !== null && bytes > bs * count) { bytes = bs * count; if (text !== null) text = text.slice(0, bytes); }
    if (o.of === undefined) { if (text !== null) ctx.out(text); } else {
      const abs = ctx.abs(o.of), b = bdev(dk, abs);
      if (b) {
        if (needRoot(ctx, `dd: failed to open '${o.of}': Permission denied`)) return 1;
        if (inUse(dk, b.dev) || b.dev === '/dev/sda' || (b.type === 'disk' && b.d.parts.some((p) => inUse(dk, `/dev/${b.name}${p.n}`)))) { ctx.err(`dd: failed to open '${o.of}': Device or resource busy`); note(ctx, 'diskSim'); return 1; }
        if (bytes > b.sec * 512) { ctx.err(`dd: error writing '${o.of}': No space left on device`); bytes = b.sec * 512; }
        delete dk.vols[b.dev];                       // l'ancien système de fichiers est écrasé
        if (b.type === 'disk') { b.d.parts.forEach((p) => { delete dk.vols[`/dev/${b.name}${p.n}`]; }); b.d.parts = []; b.d.label = null; }
        sync(ctx.sh);
      } else if (abs !== '/dev/null') {
        const m = mountOf(dk, abs), root = m && fs.get(m.mp);
        if (m && root && usage(fs, root).kb + Math.ceil(bytes / 1024) > capKb(dk.vols[m.dev])) { ctx.err(`dd: error writing '${o.of}': No space left on device`); return 1; }
        if (!m && bytes > 15e9) { ctx.err(`dd: error writing '${o.of}': No space left on device`); return 1; }
        const e = fs.writeFile(abs, text === null ? '' : text, ctx.user);
        if (e) { ctx.err(`dd: failed to open '${o.of}': ${K.ERR[e] || e}`); return 1; }
        const n = fs.get(abs);
        if (text === null) n.sz = bytes; else delete n.sz;
        if (srcDev) n.s = `DDIMG ${srcDev.dev} ${(dk.vols[srcDev.dev] || { fs: 'data' }).fs}\n`;
      }
    }
    if (o.status !== 'none') {
      const full = Math.floor(bytes / bs), part = bytes % bs ? 1 : 0;
      const u = (v, k, names) => { let i = 0; while (v >= k && i < names.length - 1) { v /= k; i++; } return (i ? v.toFixed(1) : v) + ' ' + names[i]; };
      ctx.err(`${full}+${part} records in\n${full}+${part} records out\n${bytes} bytes${bytes >= 1000 ? ` (${u(bytes, 1000, ['B', 'kB', 'MB', 'GB'])}${bytes >= 1024 ? ', ' + u(bytes, 1024, ['B', 'KiB', 'MiB', 'GiB']) : ''})` : ''} copied, ${(0.004 + bytes / 3e8).toFixed(6)} s, ${u(Math.round(bytes / (0.004 + bytes / 3e8)), 1000, ['B/s', 'kB/s', 'MB/s', 'GB/s'])}`);
    }
    return 0;
  };

  /* ================= Démarrage et redémarrage ================= */
  const sysInit = K.sysInit;
  K.sysInit = function (sh) {
    if (sysInit) sysInit(sh);
    sh.sys = sh.sys || {};
    sh.fs.sys = sh.sys;
    if (!sh.fs.get('/dev')) return;
    st(sh);
    if (!sh.fs.get('/mnt')) sh.fs.forcePut('/mnt', K.D('root', 0o755, {}), 'root');
    if (!('disk' in K.GIDS)) K.GIDS.disk = 6;
    sync(sh);
  };
  K.bootHooks = K.bootHooks || [];
  /** Ce qu'un redémarrage change vraiment : seuls /etc/fstab et les fichiers de configuration survivent. */
  K.boot = function (sh) {
    const dk = st(sh);
    dk.mounts.filter((m) => !m.sys).reverse().forEach((m) => doUmount(sh, m.mp, true));
    dk.swaps = [];
    fstab(sh).filter((e) => e.type === 'swap').forEach((e) => { const d = spec(dk, e.src), b = d && bdev(dk, d); if (b && dk.vols[b.dev] && dk.vols[b.dev].fs === 'swap' && !dk.swaps.includes(b.dev)) dk.swaps.push(b.dev); });
    const errs = mountAll(sh);
    errs.forEach((e) => { if (K.syslog) K.syslog(sh, 'syslog', 'systemd[1]', 'Failed to mount ' + e.replace(/^mount: /, '').split('\n')[0]); });
    sync(sh);
    K.bootHooks.forEach((f) => { try { f(sh); } catch (e) { /* un service en panne n'empêche pas de démarrer */ } });
    if (K.syslog) K.syslog(sh, 'syslog', 'systemd[1]', 'Startup finished in 2.871s (kernel) + 11.214s (userspace) = 14.085s.');
    return errs;
  };
  const shutdown = C.shutdown;
  C.shutdown = function (ctx) {
    const r = shutdown(ctx), me = U.basename(ctx.name);
    if (r === 0 && !ctx.args.includes('-c') && ctx.args[0] !== '--help' && (me === 'reboot' || ctx.args.includes('-r'))) { K.boot(ctx.sh); note(ctx, 'reboot'); }
    return r;
  };
  Object.assign(C.shutdown, shutdown);
  K.diskutil = { st, bdev, sync, doMount, doUmount, usage };

  /* ================= Pages de manuel ================= */
  doc('fdisk', 'fdisk -l [DISQUE] | fdisk DISQUE',
    "Affiche ou modifie la table des partitions d'un disque (root seulement).\n-l  liste les disques et leurs partitions\n`fdisk /dev/sdb` ouvre le mode interactif : n (nouvelle partition), d (supprimer), t (changer le type : 82 swap, 83 Linux, 8e LVM), p (afficher), g (table GPT), o (table MBR), w (écrire et quitter), q (quitter sans rien changer).\nRien n'est modifié avant `w`. Ici les questions arrivent dans une petite boîte de dialogue ; dans un script, envoie les réponses par un tube.\nDisques d'exercice : /dev/sdb (2 Gio) et /dev/sdc (1 Gio), vides au départ.",
    'Montre oswa chanje tablo patisyon yon disk (root sèlman).\n-l  bay lis disk yo ak patisyon yo\n`fdisk /dev/sdb` ouvri mòd entèraktif la: n (nouvo patisyon), d (efase), t (chanje tip: 82 swap, 83 Linux, 8e LVM), p (montre), g (tablo GPT), o (tablo MBR), w (ekri epi soti), q (soti san chanje anyen).\nAnyen pa chanje anvan `w`. Isit la kesyon yo parèt nan yon ti bwat dyalòg; nan yon script, voye repons yo nan yon tib.\nDisk pou egzèsis: /dev/sdb (2 Gio) ak /dev/sdc (1 Gio), yo vid lè w kòmanse.',
    ['sudo fdisk -l', 'sudo fdisk /dev/sdb', "printf 'n\\n\\n\\n\\n+500M\\nw\\n' | sudo fdisk /dev/sdb"]);
  doc('parted', 'parted [-s] DISQUE COMMANDE',
    "Partitionne un disque en une seule ligne, sans dialogue (root seulement).\nprint  affiche la table\nmklabel gpt|msdos  crée une table vide (efface les partitions)\nmkpart NOM [TYPE] DÉBUT FIN  crée une partition (1MiB, 500MiB, 1GiB, 100%)\nrm N  supprime la partition N\nset N lvm on  marque la partition pour LVM",
    'Patisyone yon disk nan yon sèl liy, san dyalòg (root sèlman).\nprint  montre tablo a\nmklabel gpt|msdos  kreye yon tablo vid (li efase patisyon yo)\nmkpart NON [TIP] KÒMANSMAN FEN  kreye yon patisyon (1MiB, 500MiB, 1GiB, 100%)\nrm N  efase patisyon N\nset N lvm on  make patisyon an pou LVM',
    ['sudo parted -s /dev/sdb mklabel gpt', 'sudo parted -s /dev/sdb mkpart primary ext4 1MiB 500MiB', 'sudo parted /dev/sdb print']);
  doc('mkfs mkfs.ext4 mkfs.ext3 mkfs.ext2 mkfs.xfs mkfs.vfat', 'mkfs.ext4 [-L ÉTIQUETTE] PÉRIPHÉRIQUE | mkfs -t TYPE PÉRIPHÉRIQUE',
    "Crée un système de fichiers sur une partition ou un volume logique (root seulement). Tout ce qu'il contenait est perdu.\n-L  donne une étiquette (utilisable dans /etc/fstab avec LABEL=)\nRefuse une partition montée. Une partition sans système de fichiers ne peut pas être montée.",
    'Kreye yon sistèm fichye sou yon patisyon oswa yon volim lojik (root sèlman). Tout sa ki te ladan l pèdi.\n-L  bay yon etikèt (ou ka sèvi ak li nan /etc/fstab ak LABEL=)\nLi refize yon patisyon ki monte. Yon patisyon san sistèm fichye pa ka monte.',
    ['sudo mkfs.ext4 /dev/sdb1', 'sudo mkfs.ext4 -L donnees /dev/sdb1', 'sudo mkfs -t xfs /dev/sdb2']);
  doc('mkswap', 'mkswap PÉRIPHÉRIQUE', "Prépare une partition comme espace d'échange (swap). Active-la ensuite avec `swapon`.", 'Prepare yon patisyon kòm espas echanj (swap). Aktive l apre sa ak `swapon`.', ['sudo mkswap /dev/sdb2', 'sudo swapon /dev/sdb2']);
  doc('swapon swapoff', '% [-a] [PÉRIPHÉRIQUE]',
    "swapon active un espace d'échange, swapoff le désactive (root). Sans argument, swapon liste les espaces actifs.\n-a  tous ceux de /etc/fstab\n`free -h` montre le total.",
    'swapon aktive yon espas echanj, swapoff dezaktive l (root). San agiman, swapon bay lis sa ki aktif yo.\n-a  tout sa ki nan /etc/fstab\n`free -h` montre total la.',
    ['swapon', 'sudo swapon /dev/sdb2', 'sudo swapoff /dev/sdb2']);
  doc('mount', 'mount [-t TYPE] [-o OPTIONS] [PÉRIPHÉRIQUE] [DOSSIER]',
    "Sans argument : liste les systèmes de fichiers montés.\n`mount /dev/sdb1 /mnt/data` rend le contenu de la partition visible dans le dossier (root seulement ; le dossier doit exister).\n-o ro,noexec,usrquota…  options ; `-o remount,ro DOSSIER` change les options d'un montage\n-a  monte tout ce que décrit /etc/fstab\n`mount DOSSIER` seul cherche la ligne dans /etc/fstab. Le périphérique peut s'écrire UUID=… ou LABEL=…\nUn montage fait à la main disparaît au redémarrage : seul /etc/fstab est relu (essaie `sudo reboot`).",
    'San agiman: bay lis sistèm fichye ki monte yo.\n`mount /dev/sdb1 /mnt/data` fè kontni patisyon an parèt nan dosye a (root sèlman; dosye a dwe egziste).\n-o ro,noexec,usrquota…  opsyon; `-o remount,ro DOSYE` chanje opsyon yon montaj\n-a  monte tout sa /etc/fstab dekri\n`mount DOSYE` poukont li chache liy lan nan /etc/fstab. Ou ka ekri aparèy la UUID=… oswa LABEL=…\nYon montaj ou fè alamen disparèt lè machin nan redemare: se sèlman /etc/fstab li reli (eseye `sudo reboot`).',
    ['mount', 'sudo mount /dev/sdb1 /mnt/data', 'sudo mount -o ro /dev/sdb1 /mnt/data', 'sudo mount -a']);
  doc('umount', 'umount DOSSIER|PÉRIPHÉRIQUE', "Démonte un système de fichiers (root seulement). Échoue avec « target is busy » si tu te trouves dans le dossier : fais `cd` d'abord.\nLes fichiers restent sur la partition et reviennent au prochain montage.",
    'Demonte yon sistèm fichye (root sèlman). Li echwe ak « target is busy » si ou nan dosye a: fè `cd` anvan.\nFichye yo rete sou patisyon an epi yo tounen lè w monte l ankò.', ['sudo umount /mnt/data', 'sudo umount /dev/sdb1']);
  doc('lsblk', 'lsblk [-f]', "Liste les disques, leurs partitions et les volumes logiques sous forme d'arbre.\n-f  ajoute le type de système de fichiers, l'étiquette et l'UUID", 'Bay lis disk yo, patisyon yo ak volim lojik yo sou fòm yon pyebwa.\n-f  ajoute tip sistèm fichye a, etikèt la ak UUID a', ['lsblk', 'lsblk -f']);
  doc('blkid', 'blkid [PÉRIPHÉRIQUE]', "Affiche l'UUID, l'étiquette et le type de chaque partition (root seulement). L'UUID sert dans /etc/fstab.", 'Montre UUID, etikèt ak tip chak patisyon (root sèlman). UUID a sèvi nan /etc/fstab.', ['sudo blkid', 'sudo blkid /dev/sdb1']);
  doc('df', 'df [-h] [-T] [FICHIER]', "Affiche l'espace utilisé et disponible de chaque système de fichiers monté.\n-h  tailles lisibles\n-T  ajoute le type\nAvec un fichier : seulement le système de fichiers qui le contient.", 'Montre espas ki itilize ak espas ki rete sou chak sistèm fichye ki monte.\n-h  gwosè ki fasil pou li\n-T  ajoute tip la\nAk yon fichye: sèlman sistèm fichye ki genyen l lan.', ['df -h', 'df -hT', 'df -h /mnt/data']);
  doc('fsck', 'fsck PÉRIPHÉRIQUE', 'Vérifie un système de fichiers (root seulement). La partition doit être démontée.', 'Verifye yon sistèm fichye (root sèlman). Patisyon an dwe demonte.', ['sudo fsck /dev/sdb1']);
  doc('resize2fs', 'resize2fs PÉRIPHÉRIQUE', "Agrandit un système de fichiers ext jusqu'à la taille de son volume. À faire après `lvextend` (ou utilise `lvextend -r`).", 'Agrandi yon sistèm fichye ext jiska gwosè volim li. Pou fè apre `lvextend` (oswa sèvi ak `lvextend -r`).', ['sudo resize2fs /dev/vg0/data']);
  doc('quotacheck', 'quotacheck -cum DOSSIER', "Crée le fichier de quotas `aquota.user` d'un système de fichiers monté avec l'option usrquota (root).", 'Kreye fichye kota `aquota.user` pou yon sistèm fichye ki monte ak opsyon usrquota (root).', ['sudo mount -o remount,usrquota /mnt/data', 'sudo quotacheck -cum /mnt/data']);
  doc('quotaon quotaoff', '% DOSSIER', 'Active ou désactive le contrôle des quotas sur un système de fichiers (root).', 'Aktive oswa dezaktive kontwòl kota sou yon sistèm fichye (root).', ['sudo quotaon /mnt/data']);
  doc('setquota', 'setquota -u UTILISATEUR SOUPLE STRICTE I_SOUPLE I_STRICTE DOSSIER',
    "Fixe le quota d'un utilisateur (root). Blocs en Kio (ou 10M, 1G), puis nombre de fichiers ; 0 = pas de limite.\nLimite souple : prévient ; limite stricte : l'écriture échoue avec « Disk quota exceeded ».",
    'Fikse kota yon itilizatè (root). Blòk an Kio (oswa 10M, 1G), apre sa kantite fichye; 0 = pa gen limit.\nLimit soup: li avèti; limit strik: ekriti a echwe ak « Disk quota exceeded ».', ['sudo setquota -u bandi 1000 2000 0 0 /mnt/data']);
  doc('quota', 'quota [-u UTILISATEUR]', "Affiche l'utilisation et les limites de quota d'un utilisateur.", 'Montre sa yon itilizatè itilize ak limit kota li.', ['quota', 'sudo quota -u bandi']);
  doc('repquota', 'repquota [-a] [DOSSIER]', "Rapport des quotas de tous les utilisateurs d'un système de fichiers (root).", 'Rapò kota tout itilizatè sou yon sistèm fichye (root).', ['sudo repquota /mnt/data']);
  doc('edquota', 'edquota UTILISATEUR', "Sur un vrai système, ouvre les quotas dans un éditeur. Non simulé ici : utilise `setquota`.", 'Sou yon vrè sistèm, li ouvri kota yo nan yon editè. Li pa simile isit la: sèvi ak `setquota`.', ['sudo setquota -u bandi 1000 2000 0 0 /mnt/data']);
  const LVM_FR = "LVM empile trois couches : volumes physiques (PV, des partitions), groupe de volumes (VG, une réserve d'espace) et volumes logiques (LV, sur lesquels on crée un système de fichiers).";
  const LVM_KR = 'LVM gen twa kouch: volim fizik (PV, patisyon), gwoup volim (VG, yon rezèv espas) ak volim lojik (LV, kote ou kreye yon sistèm fichye).';
  doc('pvcreate pvremove', '% PÉRIPHÉRIQUE...', LVM_FR + '\npvcreate prépare une partition pour LVM ; pvremove annule (le PV doit être hors de tout groupe).', LVM_KR + '\npvcreate prepare yon patisyon pou LVM; pvremove anile l (PV a pa dwe nan okenn gwoup).', ['sudo pvcreate /dev/sdc1', 'sudo pvs']);
  doc('vgcreate vgextend vgremove', '% GROUPE [PÉRIPHÉRIQUE...]', LVM_FR + "\nvgcreate crée un groupe à partir de PV ; vgextend lui ajoute un PV (plus d'espace sans rien démonter) ; vgremove le supprime (il doit être vide).", LVM_KR + '\nvgcreate kreye yon gwoup ak PV; vgextend ajoute yon PV ladan l (plis espas san demonte anyen); vgremove efase l (li dwe vid).', ['sudo vgcreate vg0 /dev/sdc1', 'sudo vgextend vg0 /dev/sdb2', 'sudo vgs']);
  doc('lvcreate', 'lvcreate -L TAILLE | -l 100%FREE -n NOM GROUPE', LVM_FR + '\n-L 500M  taille ; -l 100%FREE  tout l\'espace libre ; -n  nom du volume\nLe volume apparaît sous /dev/GROUPE/NOM.', LVM_KR + '\n-L 500M  gwosè; -l 100%FREE  tout espas ki lib; -n  non volim nan\nVolim nan parèt anba /dev/GWOUP/NON.', ['sudo lvcreate -L 500M -n data vg0', 'sudo mkfs.ext4 /dev/vg0/data']);
  doc('lvextend', 'lvextend [-r] -L +TAILLE | -l +100%FREE VOLUME', "Agrandit un volume logique, même monté.\n-r  agrandit aussi le système de fichiers (sinon lance `resize2fs` ensuite : `df` ne change pas avant).", 'Agrandi yon volim lojik, menm si li monte.\n-r  agrandi sistèm fichye a tou (sinon lanse `resize2fs` apre: `df` pa chanje anvan sa).', ['sudo lvextend -L +200M /dev/vg0/data', 'sudo lvextend -r -l +100%FREE /dev/vg0/data']);
  doc('lvremove', 'lvremove VOLUME', 'Supprime un volume logique et ses données (il doit être démonté).', 'Efase yon volim lojik ak done l yo (li dwe demonte).', ['sudo lvremove /dev/vg0/data']);
  doc('pvs vgs lvs pvdisplay vgdisplay lvdisplay', '%', 'Affiche les volumes physiques (pv), les groupes (vg) ou les volumes logiques (lv) de LVM. Les commandes en -display donnent le détail.', 'Montre volim fizik (pv), gwoup (vg) oswa volim lojik (lv) LVM yo. Kòmand ki fini ak -display bay detay.', ['sudo pvs', 'sudo vgs', 'sudo lvs']);
  doc('dd', 'dd if=SOURCE of=DESTINATION [bs=TAILLE] [count=N]',
    "Copie des blocs bruts. if= la source, of= la destination, bs= la taille d'un bloc (512, 1K, 1M), count= le nombre de blocs.\n/dev/zero donne des zéros : pratique pour créer un fichier d'une taille précise.\nAttention : `of=/dev/sdX` écrase le disque sans demander. Ici les disques utilisés sont protégés.",
    'Kopye blòk kri. if= sous la, of= destinasyon an, bs= gwosè yon blòk (512, 1K, 1M), count= kantite blòk.\n/dev/zero bay zewo: li pratik pou kreye yon fichye ak yon gwosè egzak.\nAtansyon: `of=/dev/sdX` kraze disk la san mande. Isit la disk k ap itilize yo pwoteje.',
    ['dd if=/dev/zero of=test.img bs=1M count=10', 'sudo dd if=/dev/sdb1 of=sauvegarde.img', 'dd if=notes.txt of=copie.txt']);
  CATS.push([{ fr: 'Disques et stockage', kr: 'Disk ak estokaj' }, 'lsblk blkid fdisk parted mkfs mkswap swapon swapoff mount umount df fsck resize2fs quota setquota repquota quotacheck quotaon pvcreate vgcreate lvcreate lvextend pvs vgs lvs dd']);
  wrapHelp(Object.keys(C));
})(globalThis);
