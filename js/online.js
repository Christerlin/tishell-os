/* TiShell — sovgad lokal + fonksyon sou entènèt (opsyonèl): pakè JSON, senkronizasyon, klasman */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const t = (k, v) => K.i18n.t(k, v);

  /* ---------------- localStorage, toujou nan try/catch ---------------- */
  const LS = () => { try { return G.localStorage || null; } catch (e) { return null; } };
  K.KEY = 'tishell.v1';
  K.KEY_PACKS = 'tishell.v1.packs';
  K.store = {
    get(key) { try { const s = LS(), v = s && s.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(key, val) { try { const s = LS(); if (!s) return false; s.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } },
    del(key) { try { const s = LS(); if (s) s.removeItem(key); } catch (e) { /* anyen */ } },
  };

  /* ---------------- Migrasyon ansyen sovgad ---------------- */
  // Les dossiers par défaut ont changé de nom (créole → français, sans accent). Une ancienne sauvegarde
  // garde les anciens : on les fusionne dans les nouveaux pour qu'il n'y ait jamais « Biwo » ET « Bureau ».
  const OLD_HOME = { Biwo: 'Bureau', Dokiman: 'Documents', Imaj: 'Images', Telechajman: 'Telechargements', 'Téléchargements': 'Telechargements' };
  K.migrateHome = function (sh) {
    const home = K.USERS.etidyan.home, h = sh.fs.get(home);
    if (!h || h.t !== 'd') return false;
    let changed = false;
    if (h.c['li-m.txt']) { // ancien fichier d'accueil en créole
      delete h.c['li-m.txt'];
      if (!h.c['lisez-moi.txt']) h.c['lisez-moi.txt'] = K.F(K.HOME_README, 'etidyan');
      changed = true;
    }
    Object.keys(OLD_HOME).forEach((old) => {
      const src = h.c[old], neu = OLD_HOME[old];
      if (!src || src.t !== 'd') return;
      const dst = h.c[neu];
      if (!dst) h.c[neu] = src;
      else if (dst.t === 'd') {
        // Les deux existent : on déplace le contenu, sans écraser ce qui porte déjà le même nom
        Object.keys(src.c).forEach((name) => {
          let target = name;
          for (let i = 2; dst.c[target]; i++) target = `${name} (${i})`;
          dst.c[target] = src.c[name];
        });
      } else return;
      delete h.c[old];
      changed = true;
      const from = `${home}/${old}`, to = `${home}/${neu}`;
      ['cwd', 'oldpwd'].forEach((k) => { if (sh[k] === from || sh[k].startsWith(from + '/')) sh[k] = to + sh[k].slice(from.length); });
    });
    return changed;
  };

  /* ---------------- Validasyon strik yon pakè JSON ---------------- */
  // On reconstruit un objet propre champ par champ : rien d'inconnu ne passe, et jamais d'eval.
  const LIMIT = { missions: 100, content: 100 * 1024, re: 200, text: 2000, setup: 200, hints: 10, path: 200, depth: 3, of: 20, total: 1024 * 1024 };

  // Regex d'un paquet en ligne : on refuse les formes qui peuvent exploser en temps (ReDoS) —
  // références arrière, et groupe répété qui contient lui-même une répétition ou une alternative, ex. (a+)+ ou (a|aa)*.
  function riskyRegex(re) {
    if (/\\[1-9]|\\k</.test(re)) return true;
    const stack = [];
    for (let i = 0; i < re.length; i++) {
      const c = re[i];
      if (c === '\\') { i++; continue; }
      if (c === '[') { while (++i < re.length && re[i] !== ']') if (re[i] === '\\') i++; continue; }
      if (c === '(') { stack.push({ rep: false }); continue; }
      const quant = c === '*' || c === '+' || (c === '{' && /^\{\d*,\d*\}/.test(re.slice(i)));
      if (c === ')') {
        const g = stack.pop() || { rep: false };
        const n = re[i + 1];
        const repeated = n === '*' || n === '+' || (n === '{' && /^\{\d*,\d*\}/.test(re.slice(i + 1)));
        if (g.rep && repeated) return true;
        if ((g.rep || repeated) && stack.length) stack[stack.length - 1].rep = true;
        continue;
      }
      if ((quant || c === '|') && stack.length) stack[stack.length - 1].rep = true;
    }
    return false;
  }

  function validatePack(p) {
    const bad = (msg) => { throw new Error(msg); };
    let total = 0; // taille cumulée de tous les textes du paquet
    const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
    const str = (v, max, what) => {
      if (typeof v !== 'string' || !v.length || v.length > max) bad(`${what}: texte de 1 à ${max} caractères attendu`);
      total += v.length;
      if (total > LIMIT.total) bad(`paquet trop volumineux (plus de ${LIMIT.total} caractères de texte au total)`);
      return v;
    };
    const text = (v, max, what) => {
      if (typeof v === 'string') return str(v, max, what);
      if (!isObj(v)) bad(`${what}: texte ou {fr, kr} attendu`);
      const o = {};
      ['fr', 'kr'].forEach((l) => { if (v[l] !== undefined) o[l] = str(v[l], max, `${what}.${l}`); });
      if (!Object.keys(o).length) bad(`${what}: fr ou kr manquant`);
      return o;
    };
    const path = (v, what) => {
      str(v, LIMIT.path, what);
      if (!/^(~|\/)/.test(v) || /[\x00-\x1f]/.test(v)) bad(`${what}: chemin absolu ou commençant par ~ attendu`);
      return v;
    };
    const name = (v, what) => { if (typeof v !== 'string' || !/^[a-z_][a-z0-9_-]{0,31}$/.test(v)) bad(`${what}: nom d'utilisateur ou de groupe invalide`); return v; };
    const regex = (c, what) => {
      str(c.re, LIMIT.re, what + '.re');
      const flags = c.flags === undefined ? '' : c.flags;
      if (typeof flags !== 'string' || !/^[imsu]{0,4}$/.test(flags)) bad(`${what}.flags invalide`);
      try { new RegExp(c.re, flags); } catch (e) { bad(`${what}.re: expression régulière invalide`); }
      if (riskyRegex(c.re)) bad(`${what}.re: expression régulière trop coûteuse (répétitions imbriquées ou références arrière)`);
      return flags ? { re: c.re, flags } : { re: c.re };
    };
    const check = (c, what, depth) => {
      if (!isObj(c) || !K.CHECK_TYPES.includes(c.type)) bad(`${what}: type de vérification non autorisé`);
      switch (c.type) {
        case 'flag': return { type: 'flag', value: str(c.value, 100, what + '.value') };
        case 'cmd': case 'output': return Object.assign({ type: c.type }, regex(c, what));
        case 'cwd': case 'missing': return { type: c.type, path: path(c.path, what + '.path') };
        case 'exists': {
          const o = { type: 'exists', path: path(c.path, what + '.path') };
          if (c.kind !== undefined) { if (!/^(file|dir|f|d)$/.test(c.kind)) bad(`${what}.kind invalide`); o.kind = c.kind; }
          return o;
        }
        case 'contains': case 'lacks': return Object.assign({ type: c.type, path: path(c.path, what + '.path') }, regex(c, what));
        case 'owner': {
          const o = { type: 'owner', path: path(c.path, what + '.path') };
          if (c.user !== undefined) o.user = name(c.user, what + '.user');
          if (c.group !== undefined) o.group = name(c.group, what + '.group');
          if (o.user === undefined && o.group === undefined) bad(`${what}: user ou group attendu`);
          return o;
        }
        case 'user': {
          const o = { type: 'user', name: name(c.name, what + '.name') };
          if (c.exists === false) o.exists = false;
          if (c.groups !== undefined) { if (!Array.isArray(c.groups) || c.groups.length > 10) bad(`${what}.groups: 10 groupes au plus`); o.groups = c.groups.map((g, i) => name(g, `${what}.groups[${i}]`)); }
          return o;
        }
        case 'group': return Object.assign({ type: 'group', name: name(c.name, what + '.name') }, c.exists === false ? { exists: false } : {});
        case 'service': {
          if (!['ssh', 'nginx', 'cron', 'cups'].includes(c.name)) bad(`${what}.name: service inconnu`);
          return { type: 'service', name: c.name, active: c.active !== false };
        }
        case 'acl': {
          if ((c.user === undefined) === (c.group === undefined)) bad(`${what}: user ou group attendu`);
          if (!/^[rwx-]{1,3}$/.test(String(c.perm))) bad(`${what}.perm invalide`);
          const o = { type: 'acl', path: path(c.path, what + '.path'), perm: String(c.perm) };
          if (c.user !== undefined) o.user = name(c.user, what + '.user'); else o.group = name(c.group, what + '.group');
          return o;
        }
        case 'sudo': {
          if (!/^[a-z][a-z0-9_-]{0,30}$/.test(String(c.cmd))) bad(`${what}.cmd invalide`);
          return { type: 'sudo', user: name(c.user, what + '.user'), cmd: String(c.cmd), allowed: c.allowed !== false };
        }
        case 'link': return { type: 'link', path: path(c.path, what + '.path'), target: path(c.target, what + '.target') };
        case 'mode': {
          const o = { type: 'mode', path: path(c.path, what + '.path') };
          if (c.mode !== undefined) { if (!/^[0-7]{3,4}$/.test(String(c.mode))) bad(`${what}.mode invalide`); o.mode = String(c.mode); }
          else if (typeof c.has === 'string' && /^[ugoa]{1,4}\+[rwx]{1,3}$/.test(c.has)) o.has = c.has;
          else bad(`${what}: mode ou has attendu`);
          return o;
        }
        default: { // all
          if (depth >= LIMIT.depth) bad(`${what}: trop de niveaux imbriqués`);
          if (!Array.isArray(c.of) || !c.of.length || c.of.length > LIMIT.of) bad(`${what}.of: 1 à ${LIMIT.of} vérifications attendues`);
          return { type: 'all', of: c.of.map((x, i) => check(x, `${what}.of[${i}]`, depth + 1)) };
        }
      }
    };
    const setup = (e, what) => {
      if (!isObj(e)) bad(`${what}: objet attendu`);
      if (e.env !== undefined) {
        if (!isObj(e.env)) bad(`${what}.env: objet attendu`);
        const env = {};
        Object.keys(e.env).slice(0, 20).forEach((k) => {
          if (!/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(k)) bad(`${what}.env: nom de variable invalide`);
          env[k] = str(String(e.env[k]), 500, `${what}.env.${k}`);
        });
        return { env };
      }
      if (e.group !== undefined) {
        const members = e.members === undefined ? [] : e.members;
        if (!Array.isArray(members) || members.length > 10 || members.some((u) => !Object.prototype.hasOwnProperty.call(K.USERS, u))) bad(`${what}.members: utilisateurs inconnus`);
        return { group: name(e.group, what + '.group'), members: members.slice() };
      }
      const o = { path: path(e.path, what + '.path') };
      if (e.grp !== undefined) o.grp = name(e.grp, what + '.grp');
      if (e.owner !== undefined) { if (!Object.prototype.hasOwnProperty.call(K.USERS, e.owner)) bad(`${what}.owner: utilisateur inconnu`); o.owner = e.owner; }
      if (e.mode !== undefined) { if (!/^[0-7]{3,4}$/.test(String(e.mode))) bad(`${what}.mode invalide`); o.mode = String(e.mode); }
      if (e.dir === true) { o.dir = true; return o; }
      if (e.content === undefined) bad(`${what}: content manquant`); // pas de gen() dans un paquet en ligne
      o.content = e.content === '' ? '' : text(e.content, LIMIT.content, what + '.content');
      return o;
    };

    if (!isObj(p)) bad('objet JSON attendu');
    if (typeof p.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(p.id)) bad('id: ^[a-z0-9-]{1,40}$ attendu');
    if ((K.packs || []).some((b) => b.id === p.id)) bad(`id « ${p.id} » réservé à un paquet intégré`);
    if (!Array.isArray(p.missions) || !p.missions.length || p.missions.length > LIMIT.missions) bad(`missions: 1 à ${LIMIT.missions} attendues`);
    const clean = { id: p.id, title: text(p.title, 100, 'title'), levels: [], missions: [] };
    if (p.levels !== undefined) {
      if (!Array.isArray(p.levels) || p.levels.length > 20) bad('levels: liste de 20 niveaux au plus attendue');
      clean.levels = p.levels.map((l, i) => text(l, 100, `levels[${i}]`));
    }
    const ids = new Set();
    p.missions.forEach((m, i) => {
      const w = `missions[${i}]`;
      if (!isObj(m)) bad(`${w}: objet attendu`);
      if (typeof m.id !== 'string' || !/^[a-z0-9-]{1,20}$/.test(m.id) || ids.has(m.id)) bad(`${w}.id invalide ou en double`);
      ids.add(m.id);
      const level = m.level === undefined ? 1 : m.level;
      if (!Number.isInteger(level) || level < 1 || level > 20) bad(`${w}.level: entier de 1 à 20 attendu`);
      const hints = m.hints === undefined ? [] : m.hints;
      if (!Array.isArray(hints) || hints.length > LIMIT.hints) bad(`${w}.hints: ${LIMIT.hints} indices au plus`);
      const su = m.setup === undefined ? [] : m.setup;
      if (!Array.isArray(su) || su.length > LIMIT.setup) bad(`${w}.setup: ${LIMIT.setup} entrées au plus`);
      const cl = m.clean === undefined ? [] : m.clean;
      if (!Array.isArray(cl) || cl.length > 20) bad(`${w}.clean: 20 chemins au plus`);
      const extra = {};
      if (m.code !== undefined) {
        if (typeof m.code !== 'string' || !/^[A-Z0-9][A-Z0-9 -]{0,15}$/.test(m.code)) bad(`${w}.code: 1 à 16 majuscules, chiffres, espaces ou tirets`);
        extra.code = m.code;
      }
      if (m.icon !== undefined) {
        if (typeof m.icon !== 'string' || !Object.prototype.hasOwnProperty.call(K.MISSION_ICONS, m.icon)) bad(`${w}.icon: icône inconnue`);
        extra.icon = m.icon;
      }
      clean.missions.push(Object.assign(extra, {
        id: m.id, level,
        title: text(m.title, 100, w + '.title'),
        goal: text(m.goal, LIMIT.text, w + '.goal'),
        hints: hints.map((h, j) => text(h, LIMIT.text, `${w}.hints[${j}]`)),
        setup: su.map((e, j) => setup(e, `${w}.setup[${j}]`)),
        check: check(m.check, w + '.check', 0),
        clean: cl.map((c, j) => path(c, `${w}.clean[${j}]`)),
      }));
    });
    return clean;
  }

  /* ---------------- Rezo ---------------- */
  const isUrl = (u) => typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u);

  async function http(url, opts) {
    if (typeof G.fetch !== 'function') throw new Error(t('net_error', { e: 'fetch' }));
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 10000) : null;
    let res;
    try { res = await G.fetch(url, Object.assign({ signal: ctl ? ctl.signal : undefined, cache: 'no-store' }, opts || {})); }
    catch (e) { throw new Error(t('net_error', { e: (e && e.name === 'AbortError' ? 'timeout' : (e && e.message)) || '?' })); }
    finally { if (timer) clearTimeout(timer); }
    if (!res.ok) throw new Error(t('net_error', { e: 'HTTP ' + res.status }));
    try { return await res.json(); } catch (e) { throw new Error(t('net_error', { e: 'JSON' })); }
  }

  function usePack(raw, game) {
    let pack;
    try { pack = validatePack(raw); } catch (e) { throw new Error(t('pack_bad', { e: e.message })); }
    game.addPack(pack, false);
    game.installAll();
    return pack;
  }

  K.online = {
    validatePack,
    riskyRegex,
    LIMIT,

    /** Télécharge, valide, installe et mémorise un paquet (il reste disponible hors ligne). */
    async loadPack(url, game) {
      if (!isUrl(url)) throw new Error(t('net_bad_url'));
      const pack = usePack(await http(url), game);
      const all = K.store.get(K.KEY_PACKS) || {};
      all[pack.id] = pack;
      const kept = K.store.set(K.KEY_PACKS, all);
      if (!kept) return t('pack_ok', { title: K.i18n.L(pack.title), n: pack.missions.length }) + '\n' + t('storage_off');
      return t('pack_ok', { title: K.i18n.L(pack.title), n: pack.missions.length });
    },

    /** Au démarrage : recharge les paquets mémorisés (revalidés à chaque fois). */
    restorePacks(game) {
      const all = K.store.get(K.KEY_PACKS) || {};
      Object.keys(all).forEach((id) => { try { usePack(all[id], game); } catch (e) { /* pakè ki pa bon ankò: inyore l */ } });
    },

    payload(game) {
      const solved = game.list.filter((x) => game.isSolved(x)).map((x) => x.key);
      return {
        name: game.state.name, solved, count: solved.length, total: game.list.length,
        hints: Object.values(game.state.hints).reduce((a, b) => a + b, 0),
        version: K.VERSION, ts: Date.now(),
      };
    },

    /** POST {server}/api/progress */
    async sync(game) {
      if (!isUrl(game.state.server)) throw new Error(t('server_none'));
      if (!game.state.name) throw new Error(t('name_none'));
      const body = this.payload(game);
      await http(game.state.server + '/api/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return t('sync_ok', { done: body.count, total: body.total });
    },

    /** GET {server}/api/leaderboard → [{name, count}] ou {entries:[…]} */
    async leaderboard(game) {
      if (!isUrl(game.state.server)) throw new Error(t('server_none'));
      const data = await http(game.state.server + '/api/leaderboard');
      const rows = (Array.isArray(data) ? data : (data && data.entries) || [])
        .filter((r) => r && typeof r.name === 'string')
        .map((r) => ({ name: r.name.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 30), count: Number(r.count) || 0 }))
        .sort((a, b) => b.count - a.count).slice(0, 20);
      if (!rows.length) return t('lb_empty');
      return [t('lb_title')].concat(rows.map((r, i) =>
        `${String(i + 1).padStart(3)}. ${r.name.padEnd(30)} ${String(r.count).padStart(3)}${r.name === game.state.name ? '  ◀' : ''}`)).join('\n');
    },
  };
})(globalThis);
