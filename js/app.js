/* TiShell OS — biwo a: fenèt, tèminal, fichye, misyon, èd, editè nano */
(function (G) {
  'use strict';
  const K = G.TiShell;
  const U = K.util;
  const D = G.document;
  const $ = (id) => D.getElementById(id);
  const t = (k, v) => K.i18n.t(k, v);
  const L = (o) => K.i18n.L(o);

  const desk = $('desk');
  // Tèminal aktif la: chak onglet se yon sesyon, ak pwòp shell li ak pwòp ekran li
  let term, out, cmd, ps1, cur = null, core = null;
  const sessions = [];
  // Òdinatè ak sourit: liy kòmand lan konpòte l tankou nan yon vrè tèminal (kisè blòk, klike pa deplase l)
  const tty = !!G.matchMedia && G.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (tty) D.documentElement.classList.add('tty');
  const MAX_NODES = 6000;

  let sh, game;
  let storageOk = true;

  const mobile = () => !!G.matchMedia && G.matchMedia('(max-width: 820px)').matches;

  /* ================================================================== */
  /* Afichaj: ANSI → <span> (toujou via textContent, jamè innerHTML)     */
  /* ================================================================== */
  const FG = { 30: 'k', 31: 'r', 32: 'g', 33: 'y', 34: 'b', 35: 'm', 36: 'c', 37: 'w' };

  function ansiInto(target, s) {
    s = String(s).replace(/\x1b\[[0-9;?]*[A-LN-Za-ln-z]/g, '').replace(/\r\n?/g, '\n').replace(/[\x07\x08]/g, '');
    const parts = s.split(/\x1b\[([0-9;]*)m/);
    let b = false, d = false, c = '';
    for (let i = 0; i < parts.length; i++) {
      if (i % 2) {
        (parts[i] || '0').split(';').forEach((code) => {
          const n = +code;
          if (n === 0) { b = d = false; c = ''; }
          else if (n === 1) b = true;
          else if (n === 2) d = true;
          else if (n === 22) b = d = false;
          else if (n === 39) c = '';
          else if (FG[n]) c = FG[n];
          else if (FG[n - 60]) c = FG[n - 60];
        });
        continue;
      }
      if (!parts[i]) continue;
      const text = parts[i].replace(/\x1b/g, '');
      const cls = [b && 'b', d && 'd', c && 'c-' + c].filter(Boolean).join(' ');
      if (!cls) { target.appendChild(D.createTextNode(text)); continue; }
      const sp = D.createElement('span');
      sp.className = cls;
      sp.textContent = text;
      target.appendChild(sp);
    }
  }

  // Rend `code` entre accents graves en <code>, le reste en texte brut
  function richText(el, s) {
    el.textContent = '';
    String(s).split(/(`[^`]+`)/).forEach((part) => {
      if (part.length > 2 && part[0] === '`' && part[part.length - 1] === '`') {
        const c = D.createElement('code');
        c.textContent = part.slice(1, -1);
        el.appendChild(c);
      } else if (part) el.appendChild(D.createTextNode(part));
    });
  }

  function el(tag, cls, text) {
    const e = D.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function svgUse(id) {
    const NS = 'http://www.w3.org/2000/svg';
    const s = D.createElementNS(NS, 'svg'), u = D.createElementNS(NS, 'use');
    u.setAttribute('href', '#' + id);
    s.appendChild(u);
    return s;
  }

  /* ================================================================== */
  /* Sovgad ak demaraj                                                   */
  /* ================================================================== */
  function save() {
    const ok = K.store.set(K.KEY, { v: 1, lang: K.i18n.lang, fs: sh.fs.dump(), sh: sessions[0].sh.serialize(), tabs: tabsState(), game: game.serialize() });
    if (!ok && storageOk) { storageOk = false; print(U.C.yel + t('storage_off') + U.C.r + '\n'); }
  }

  function boot(fresh) {
    const saved = fresh ? null : K.store.get(K.KEY);
    if (saved && saved.lang) K.i18n.set(saved.lang);
    else if (!saved && /^ht\b/i.test((G.navigator && G.navigator.language) || '')) K.i18n.set('kr');
    try {
      sh = new K.Shell(new K.VFS(saved && saved.fs), saved && saved.sh);
      K.migrateHome(sh);
      sh.fs.syncBins();
      game = new K.Game(sh, saved && saved.game);
      K.online.restorePacks(game);
      game.installAll(); // sans effet tant que les missions ne sont pas commencées
    } catch (e) {
      if (!saved) throw e;
      if (G.console) G.console.error('TiShell: sovgad la pa bon, n ap rekòmanse', e);
      boot(true);
    }
  }

  /* ================================================================== */
  /* Jesyon fenèt yo                                                     */
  /* ================================================================== */
  const wins = {};
  D.querySelectorAll('.win').forEach((w) => { wins[w.getAttribute('data-app')] = w; });
  const onOpen = {};
  let zTop = 10, opened = 0;

  const isOpen = (app) => !wins[app].hidden;

  function renderDock() {
    D.querySelectorAll('#dock button').forEach((b) => {
      const app = b.getAttribute('data-app');
      const ks = app === 'terminal' ? termKeys() : [app];
      b.classList.toggle('open', ks.some(isOpen));
      b.classList.toggle('active', ks.some((k) => isOpen(k) && wins[k].classList.contains('active')));
      if (app === 'editor') b.hidden = !isOpen(app);
    });
    // Liste des fenêtres ouvertes dans le panneau du haut (ordinateur)
    const tasks = $('tasks');
    tasks.textContent = '';
    Object.keys(wins).filter(isOpen).forEach((app) => {
      const b = el('button', 'task' + (wins[app].classList.contains('active') ? ' active' : ''));
      b.type = 'button';
      b.setAttribute('data-app', app);
      b.appendChild(svgUse('i-' + (isTerm(app) ? 'terminal' : app)));
      b.appendChild(el('span', '', isTerm(app) ? wins[app].querySelector('.win-title').textContent || t('app_terminal') : app === 'editor' ? $('t-editor').textContent : t('app_' + app)));
      tasks.appendChild(b);
    });
  }

  // Clic sur un bouton d'application (barre du bas ou liste des fenêtres) : ouvrir, mettre devant, ou réduire
  function toggleApp(app) {
    if (app === 'terminal') app = cur.win;
    if (isOpen(app) && wins[app].classList.contains('active') && app !== 'editor') closeApp(app);
    else if (isTerm(app)) openTerms(app);
    else openApp(app);
  }
  // Ouvre le terminal demandé, et avec lui les autres fenêtres de terminal qui étaient rangées
  function openTerms(app) {
    termKeys().forEach((k) => { if (k !== app && !isOpen(k)) openApp(k); });
    openApp(app);
  }
  // Lanceurs (panneau du haut et menu Applications)
  function launch(app) { if (app === 'editor') { if (isOpen('editor')) openApp('editor'); else openEditor({ path: null }); } else if (app === 'terminal') openTerms(cur.win); else openApp(app); }

  function focusWin(w) {
    Object.keys(wins).forEach((a) => wins[a].classList.toggle('active', wins[a] === w));
    if (w) w.style.zIndex = String(++zTop);
    if (w && w._cur && w._cur !== cur) use(w._cur);
    renderDock();
  }

  function openApp(app) {
    const w = wins[app];
    if (!w) return;
    const first = w.hidden;
    if (first && !w.dataset.placed) {
      // Chaque nouvelle fenêtre s'ouvre un peu décalée de la précédente
      const k = opened++ % 6;
      w.style.left = 60 + k * 30 + 'px';
      w.style.top = 20 + k * 26 + 'px';
      w.dataset.placed = '1';
    }
    w.hidden = false;
    if (first && !mobile()) {
      // Garde la fenêtre entière dans le bureau
      const r = w.getBoundingClientRect(), pr = desk.getBoundingClientRect();
      w.style.left = Math.max(0, Math.min(r.left - pr.left, pr.width - r.width)) + 'px';
      w.style.top = Math.max(0, Math.min(r.top - pr.top, pr.height - r.height)) + 'px';
    }
    focusWin(w);
    const fn = onOpen[isTerm(app) ? 'terminal' : app];
    if (fn) fn(first);
  }

  function closeApp(app) {
    wins[app].hidden = true;
    wins[app].classList.remove('active');
    const rest = Object.keys(wins).filter(isOpen).sort((a, b) => (+wins[b].style.zIndex || 0) - (+wins[a].style.zIndex || 0));
    focusWin(rest.length ? wins[rest[0]] : null);
  }

  // Barre d'applications (dock) en bas de l'écran
  $('dock').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    toggleApp(b.getAttribute('data-app'));
  });
  $('tasks').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) toggleApp(b.getAttribute('data-app')); });

  // Panneau du haut : menu Applications, lanceurs, « afficher le bureau »
  const appmenu = $('appmenu'), btnMenu = $('btn-menu');
  function setMenu(open) { appmenu.hidden = !open; btnMenu.setAttribute('aria-expanded', String(open)); btnMenu.classList.toggle('on', open); }
  btnMenu.addEventListener('click', (e) => { e.stopPropagation(); setMenu(appmenu.hidden); });
  D.addEventListener('click', (e) => { if (!appmenu.hidden && !e.target.closest('#appmenu')) setMenu(false); });
  D.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !appmenu.hidden) setMenu(false); });
  D.querySelectorAll('[data-launch]').forEach((b) => b.addEventListener('click', () => { setMenu(false); launch(b.getAttribute('data-launch')); }));
  $('tb-showdesk').addEventListener('click', () => {
    Object.keys(wins).forEach((a) => { if (a !== 'editor' && isOpen(a)) { wins[a].hidden = true; wins[a].classList.remove('active'); } });
    focusWin(isOpen('editor') ? wins.editor : null);
  });

  // Boutons de fenêtre, focus au clic, déplacement par la barre de titre
  desk.addEventListener('pointerdown', (e) => {
    const w = e.target.closest('.win');
    if (!w) return;
    if (!w.classList.contains('active')) focusWin(w);
    const bar = e.target.closest('.win-bar');
    if (!bar || e.target.closest('button') || mobile() || w.classList.contains('max') || e.button > 0) return;
    const r = w.getBoundingClientRect(), pr = desk.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (ev) => {
      const x = Math.max(80 - r.width, Math.min(pr.width - 80, ev.clientX - pr.left - dx));
      const y = Math.max(0, Math.min(pr.height - 34, ev.clientY - pr.top - dy));
      w.style.left = x + 'px';
      w.style.top = y + 'px';
    };
    const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
    try { bar.setPointerCapture(e.pointerId); } catch (err) { /* pa grav */ }
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up);
    bar.addEventListener('pointercancel', up);
    e.preventDefault();
  });
  desk.addEventListener('click', (e) => {
    const b = e.target.closest('.win-btn');
    if (!b) return;
    const w = b.closest('.win'), app = w.getAttribute('data-app');
    if (b.getAttribute('data-act') === 'max') { w.classList.toggle('max'); if (isTerm(app)) updateCols(); }
    else if (app === 'editor') closeEditor();
    else if (isTerm(app)) closeTermWin(app);
    else closeApp(app);
  });
  desk.addEventListener('dblclick', (e) => {
    const bar = e.target.closest('.win-bar');
    if (bar && !e.target.closest('button') && !mobile()) bar.closest('.win').classList.toggle('max');
  });

  /* ================================================================== */
  /* Sesyon tèminal: onglet ak fenèt                                     */
  /* ================================================================== */
  // Chak onglet gen pwòp shell li (dosye kouran, istorik, varyab), men tout pataje menm sistèm nan:
  // fichye, kont, sèvis, disk, rezo. Pwopriyete sa yo voye sou premye shell la (`core`).
  const SHARED = ['accounts', 'services', 'sys', 'pkgs', 'procs', 'pidSeq', 'host', 'fw', 'game', 'umask'];
  const MAX_SESSIONS = 8;
  const termTpl = wins.terminal, termHome = termTpl.parentNode;
  termTpl.remove();
  delete wins.terminal;
  const isTerm = (app) => app.indexOf('terminal') === 0;
  const termKeys = () => Object.keys(wins).filter(isTerm);
  const termActive = () => !!cur && isOpen(cur.win) && wins[cur.win].classList.contains('active');
  const sessOf = (node) => { const p = node && node.closest && node.closest('.term'); return p ? sessions.find((s) => s.pane === p) : null; };
  let winSeq = 0;

  function localize(root) {
    root.querySelectorAll('[data-i18n-label]').forEach((e) => {
      const s = t(e.getAttribute('data-i18n-label'));
      e.setAttribute('aria-label', s); e.title = s;
    });
  }

  function newShell(st) {
    if (!sessions.length) return core;
    const first = sessions[0].sh;
    const s = new K.Shell(core.fs, Object.assign({ history: first.history.slice(), aliases: Object.assign({}, first.aliases) }, st, {
      accounts: JSON.parse(JSON.stringify({ users: K.USERS, gids: K.GIDS })), services: core.services, sys: core.sys, pkgs: core.pkgs, umask: core.umask,
    }));
    SHARED.forEach((k) => Object.defineProperty(s, k, { get() { return core[k]; }, set(v) { core[k] = v; }, enumerable: true, configurable: true }));
    return s;
  }

  function newTermWin() {
    const w = termTpl.cloneNode(true);
    const key = winSeq++ ? 'terminal-' + winSeq : 'terminal';
    w.setAttribute('data-app', key);
    w.setAttribute('aria-label', t('app_terminal'));
    termHome.appendChild(w);
    wins[key] = w;
    localize(w);
    if (G.ResizeObserver) new G.ResizeObserver(() => updateCols()).observe(w);
    return key;
  }

  function addSession(key, st) {
    if (sessions.length >= MAX_SESSIONS) return null;
    const w = wins[key];
    const s = { win: key, sh: newShell(st), histIdx: -1, draft: '', greeted: sessions.length > 0 };
    s.pane = el('main', 'term');
    s.out = el('div', 'out');
    s.out.setAttribute('role', 'log'); s.out.setAttribute('aria-live', 'polite');
    const form = el('form', 'line');
    form.setAttribute('autocomplete', 'off');
    s.ps1 = el('span', 'ps1');
    s.mirror = el('span', 'mirror');
    s.mirror.setAttribute('aria-hidden', 'true');
    s.cmd = el('input', 'cmd');
    const attrs = { type: 'text', inputmode: 'text', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'send', 'aria-label': t('cmd_label') };
    Object.keys(attrs).forEach((k) => s.cmd.setAttribute(k, attrs[k]));
    form.appendChild(s.ps1); form.appendChild(s.mirror); form.appendChild(s.cmd);
    s.pane.appendChild(s.out); s.pane.appendChild(form);
    w.querySelector('.panes').appendChild(s.pane);
    s.tab = el('div', 'tab');
    s.tab.setAttribute('role', 'tab'); s.tab.tabIndex = 0;
    s.tabName = el('span', 'tab-name');
    s.tabX = el('button', 'tab-x', '✕');
    s.tabX.type = 'button'; s.tabX.setAttribute('aria-label', t('t_closetab'));
    s.tab.appendChild(s.tabName); s.tab.appendChild(s.tabX);
    w.querySelector('.tab-list').appendChild(s.tab);
    sessions.push(s);
    use(s);
    return s;
  }

  // Rend une session courante : les commandes, l'éditeur, les fichiers et les missions travaillent avec son shell
  function use(s) {
    cur = s; sh = s.sh; term = s.pane; out = s.out; cmd = s.cmd; ps1 = s.ps1;
    if (game) game.sh = sh;
    wins[s.win]._cur = s;
    sessions.forEach((x) => {
      if (x.win === s.win) { x.pane.hidden = x !== s; x.tab.classList.toggle('on', x === s); x.tab.setAttribute('aria-selected', String(x === s)); }
    });
    termKeys().forEach((k) => wins[k].classList.toggle('tab-only', sessions.length < 2));
    renderPrompt();
    updateCols();
    syncLine();
    scrollDown();
  }

  function openTab(key) { const s = addSession(key); if (s) { cmd.focus({ preventScroll: true }); save(); } }
  function openWin() {
    if (sessions.length >= MAX_SESSIONS) return;
    const key = newTermWin();
    addSession(key);
    openApp(key);
    save();
  }

  // Ferme un onglet. Le dernier terminal ne se détruit pas : sa fenêtre est seulement rangée.
  function closeSession(s) {
    if (sessions.length < 2) { closeApp(s.win); return; }
    const key = s.win, w = wins[key];
    const before = sessions.filter((x) => x.win === key), at = before.indexOf(s);
    sessions.splice(sessions.indexOf(s), 1);
    s.pane.remove(); s.tab.remove();
    const same = before.filter((x) => x !== s);
    if (same.length) use(w._cur === s ? same[Math.min(at, same.length - 1)] : w._cur);
    else {
      w.remove();
      delete wins[key];
      const byZ = (a, b) => (+wins[b].style.zIndex || 0) - (+wins[a].style.zIndex || 0);
      const ks = termKeys().sort(byZ);
      use(wins[ks.filter(isOpen)[0] || ks[0]]._cur);
      const rest = Object.keys(wins).filter(isOpen).sort(byZ);
      focusWin(rest.length ? wins[rest[0]] : null);
    }
    if (termActive()) cmd.focus({ preventScroll: true });
    save();
  }
  function closeTermWin(key) {
    if (termKeys().length < 2) { closeApp(key); return; }
    sessions.filter((x) => x.win === key).forEach(closeSession);
  }
  K.canExit = () => sessions.length > 1;   // `exit` ferme l'onglet, sauf s'il ne reste que lui

  // Sauvegarde des onglets : ce qui est propre à chaque shell, la fenêtre de chacun et l'onglet affiché.
  // Le premier onglet est déjà dans `sh` (avec l'état du système) ; l'écran, lui, n'est pas gardé.
  const OWN = ['user', 'userStack', 'cwd', 'oldpwd', 'env', 'vars', 'history', 'aliases'];
  function tabsState() {
    const ks = termKeys();
    return {
      cur: sessions.indexOf(cur),
      list: sessions.map((x) => {
        const all = x.sh.serialize(), o = { w: ks.indexOf(x.win), on: wins[x.win]._cur === x };
        if (x !== sessions[0]) { o.sh = {}; OWN.forEach((k) => { o.sh[k] = all[k]; }); }
        return o;
      }),
    };
  }
  function restoreTabs(tabs) {
    if (!tabs || !Array.isArray(tabs.list) || tabs.list.length < 2) return;
    const keys = {}, shown = {}, isDir = (p) => { const n = typeof p === 'string' && core.fs.get(p); return !!n && n.t === 'd'; };
    keys[tabs.list[0].w] = sessions[0].win;
    if (tabs.list[0].on) shown[sessions[0].win] = sessions[0];
    tabs.list.slice(1).forEach((o) => {
      try {
        const st = o.sh && typeof o.sh === 'object' ? o.sh : {};
        // Un compte ou un dossier supprimé depuis : l'onglet repart comme un terminal neuf
        if (!K.USERS[st.user] || (st.userStack || []).some((u) => !K.USERS[u.user])) { delete st.user; delete st.userStack; delete st.env; delete st.cwd; delete st.oldpwd; }
        if (!isDir(st.cwd)) { delete st.cwd; delete st.oldpwd; }
        else if (!isDir(st.oldpwd)) st.oldpwd = st.cwd;
        if (!keys[o.w]) keys[o.w] = newTermWin();
        const x = addSession(keys[o.w], st);
        if (x && o.on) shown[x.win] = x;
      } catch (e) { if (G.console) G.console.error('TiShell: onglet sa a pa t ka tounen', e); }
    });
    termKeys().forEach((k) => { if (!sessions.some((x) => x.win === k)) { wins[k].remove(); delete wins[k]; } else if (shown[k]) use(shown[k]); });
    use(sessions[tabs.cur] || sessions[0]);
  }

  function resetSessions() {
    termKeys().forEach((k) => { wins[k].remove(); delete wins[k]; });
    sessions.length = 0; winSeq = 0; core = sh;
    addSession(newTermWin());
  }

  // Dessine la ligne de commande avec un curseur bloc, comme dans un vrai terminal (ordinateur seulement)
  function syncLine() {
    if (!tty || !cur) return;
    const m = cur.mirror, v = cmd.value;
    let a = cmd.selectionStart, b = cmd.selectionEnd;
    if (a === null || a === undefined) a = b = v.length;
    m.textContent = '';
    m.appendChild(D.createTextNode(v.slice(0, a)));
    if (a !== b) { m.appendChild(el('span', 'sel', v.slice(a, b))); m.appendChild(D.createTextNode(v.slice(b))); }
    else { m.appendChild(el('span', 'cur', v.charAt(a) || ' ')); m.appendChild(D.createTextNode(v.slice(a + 1))); }
  }

  /* ================================================================== */
  /* Tèminal                                                             */
  /* ================================================================== */
  function scrollDown() { term.scrollTop = term.scrollHeight; }
  function print(s, o) {
    if (!s) return;
    o = o || out;
    ansiInto(o, s);
    while (o.childNodes.length > MAX_NODES) o.removeChild(o.firstChild);
    o.parentNode.scrollTop = o.parentNode.scrollHeight;
  }
  function clearScreen() { out.textContent = ''; }

  // `read` dans un script : la question s'ouvre dans la boîte de dialogue du navigateur (fonctionne partout, hors ligne)
  K.ask = (msg) => { try { return G.prompt(msg || 'read :'); } catch (e) { return null; } };

  function promptAnsi() {
    const p = sh.prompt();
    if (p.cont) return '> ';
    return `${U.C.exe}${p.user}@${p.host}${U.C.r}:${U.C.dir}${p.path}${U.C.r}${p.sym} `;
  }
  function renderPrompt() {
    ps1.textContent = '';
    ansiInto(ps1, promptAnsi());
    const p = sh.prompt();
    const title = `${p.user}@${p.host}: ${p.path}`;
    const wt = wins[cur.win].querySelector('.win-title');
    cur.tabName.textContent = title;
    if (wt.textContent !== title) { wt.textContent = title; renderDock(); }
  }

  // Largeur du terminal en caractères, pour les colonnes de `ls`
  function updateCols() {
    if (!cur || !isOpen(cur.win)) return;
    const probe = el('span', '', 'MMMMMMMMMM');
    probe.style.visibility = 'hidden';
    out.appendChild(probe);
    const w = probe.getBoundingClientRect().width / 10;
    out.removeChild(probe);
    if (w > 0 && out.clientWidth > 0) sh.cols = Math.max(20, Math.floor(out.clientWidth / w));
  }

  function greet() {
    updateCols();
    const B = K.banner(sh.cols), C = U.C;
    print(C.dim + B.rule + C.r + '\n');
    B.art.forEach((l) => print(C.dir + l + C.r + '\n'));
    if (B.title) print(C.dir + B.title + C.r + '\n');
    print(C.dim + B.thin + C.r + '\n' + C.bold + B.credit + C.r + '\n' + C.dim + B.rule + C.r + '\n\n');
    const b = t('banner').split('\n');
    print(b[0] + '\n' + C.dim + b.slice(1).join('\n') + C.r + '\n\n');
    cur.greeted = true;
  }

  onOpen.terminal = function () {
    if (!cur.greeted) greet();
    renderPrompt();
    updateCols();
    scrollDown();
    cmd.focus({ preventScroll: true });
  };

  // Rafraîchit tout ce qui dépend de l'état (après une commande, l'éditeur, une action d'application)
  function refresh() {
    save();
    renderPrompt();
    renderMissions();
    renderDesktop();
    if (isOpen('files')) renderFiles();
  }

  function afterCommand(line) {
    const ev = game.after(line);
    if (ev) {
      print('\n' + ev.text + '\n');
      toast(t('solved', { n: ev.mission.n, title: L(ev.mission.m.title) }));
    }
    refresh();
    scrollDown();
  }

  function setLang(l) {
    if (!K.i18n.set(l)) return;
    renderStatic();
    refresh();
  }

  function resetAll() {
    K.store.del(K.KEY); K.store.del(K.KEY_PACKS);
    boot(true);
    resetSessions();
    fpath = null; selected = null; renaming = null;
    Object.keys(wins).forEach((a) => { wins[a].hidden = true; wins[a].classList.remove('active'); });
    ed = null;
    renderStatic();
    renderDock();
    refresh();
  }

  function doAction(a) {
    switch (a.type) {
      case 'clear': clearScreen(); break;
      case 'edit': openEditor(a); break;
      case 'lang': renderStatic(); break;
      case 'reset': resetAll(); openApp(cur.win); return true;
      case 'exit': closeSession(cur); return true;
      case 'async': {
        const o = out;   // la réponse arrive plus tard : elle va dans l'onglet qui a lancé la commande
        Promise.resolve()
          .then(() => a.run((s, isErr) => print((isErr ? U.C.red : '') + s + (isErr ? U.C.r : '') + '\n', o)))
          .catch((e) => print(U.C.red + 'tishell: ' + ((e && e.message) || e) + U.C.r + '\n', o))
          .then(refresh);
        break;
      }
      default: break;
    }
    return false;
  }

  function runLine(line) {
    print(promptAnsi() + line + '\n');
    cur.histIdx = -1; cur.draft = '';
    updateCols();
    const r = sh.run(line);
    // « clear » passe avant l'affichage : une commande peut vider l'écran puis écrire (ex. `mission`)
    if (r.actions.some((a) => a.type === 'clear')) clearScreen();
    r.chunks.forEach((c) => print(c.s));
    let reset = false;
    r.actions.forEach((a) => { if (a.type !== 'clear' && doAction(a)) reset = true; });
    if (reset) return;
    if (sh.pending !== null) { renderPrompt(); return; }
    afterCommand(sh.lastLine);
  }

  function setLine(v) { cmd.value = v; cmd.setSelectionRange(v.length, v.length); syncLine(); }

  function insertText(s) {
    const a = cmd.selectionStart === null ? cmd.value.length : cmd.selectionStart;
    const b = cmd.selectionEnd === null ? cmd.value.length : cmd.selectionEnd;
    cmd.value = cmd.value.slice(0, a) + s + cmd.value.slice(b);
    cmd.setSelectionRange(a + s.length, a + s.length);
    syncLine();
  }

  function complete() {
    const pos = cmd.selectionStart === null ? cmd.value.length : cmd.selectionStart;
    const before = cmd.value.slice(0, pos), after = cmd.value.slice(pos);
    const r = sh.complete(before);
    if (r.line !== before) { cmd.value = r.line + after; cmd.setSelectionRange(r.line.length, r.line.length); }
    if (r.options && r.options.length > 1) print(promptAnsi() + cmd.value + '\n' + r.options.join('  ') + '\n');
    syncLine();
  }

  function history(dir) {
    const h = sh.history;
    if (!h.length) return;
    if (cur.histIdx === -1) { if (dir > 0) return; cur.draft = cmd.value; cur.histIdx = h.length; }
    cur.histIdx = Math.max(0, Math.min(h.length, cur.histIdx + dir));
    if (cur.histIdx === h.length) { cur.histIdx = -1; setLine(cur.draft); } else setLine(h[cur.histIdx]);
  }

  function interrupt() {
    print(promptAnsi() + cmd.value + '^C\n');
    sh.pending = null;
    cmd.value = ''; cur.histIdx = -1; cur.draft = '';
    syncLine();
  }

  desk.addEventListener('submit', (e) => {
    if (!e.target.classList.contains('line')) return;
    e.preventDefault();
    const line = cmd.value;
    cmd.value = '';
    syncLine();
    if (!line.trim()) { print(promptAnsi() + line + '\n'); return; }
    runLine(line);
  });

  desk.addEventListener('keydown', (e) => {
    if (e.target !== cmd) {
      if (e.target.classList && e.target.classList.contains('tab') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); }
      return;
    }
    const ctrl = e.ctrlKey && !e.altKey && !e.metaKey;
    if (e.key === 'Tab') { e.preventDefault(); complete(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); history(-1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); history(1); }
    else if (ctrl && !e.shiftKey && (e.key === 'c' || e.key === 'C')) {
      // Ctrl-C copie s'il y a une sélection, sinon interrompt la ligne
      if (!selText()) { e.preventDefault(); interrupt(); }
    } else if (ctrl && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); clearScreen(); }
    else if (ctrl && (e.key === 'u' || e.key === 'U')) { e.preventDefault(); cmd.value = cmd.value.slice(cmd.selectionStart || 0); cmd.setSelectionRange(0, 0); syncLine(); }
  });

  // Presse-papiers
  function selText() {
    const inInput = D.activeElement === cmd && cmd.selectionStart !== cmd.selectionEnd;
    return inInput ? cmd.value.slice(cmd.selectionStart, cmd.selectionEnd) : String(G.getSelection ? G.getSelection() : '');
  }
  function copyText(text) {
    if (!text) return;
    const old = () => { try { D.execCommand('copy'); } catch (err) { /* presse-papiers indisponible */ } };
    try { if (G.navigator.clipboard && G.isSecureContext) G.navigator.clipboard.writeText(text).catch(old); else old(); } catch (err) { old(); }
  }
  // Lit le presse-papiers et l'écrit dans la ligne de commande (le navigateur peut demander l'autorisation une fois)
  function pasteClip() {
    const o = out, hint = () => print(U.C.dim + t('paste_hint') + U.C.r + '\n', o);
    try {
      G.navigator.clipboard.readText().then((s) => {
        s = String(s || '').replace(/[\r\n]+$/, '').replace(/\r?\n/g, ' ');
        if (s) { insertText(s); scrollDown(); }
      }).catch(hint);
    } catch (err) { hint(); }
  }
  let pasted = false;
  D.addEventListener('paste', () => { pasted = true; }, true);
  const isMac = /Mac|iPhone|iPad/.test((G.navigator && (G.navigator.platform || G.navigator.userAgent)) || '');

  // Raccourcis d'un vrai terminal Linux : Ctrl+Shift+C copie, Ctrl+Shift+V colle, Ctrl+Shift+T ouvre un onglet,
  // Ctrl+Shift+N une fenêtre (Ctrl+C reste l'interruption). Le navigateur garde souvent T et N pour lui.
  D.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey || !termActive()) return;
    const k = e.key.toLowerCase();
    if (k === 'c') { e.preventDefault(); copyText(selText()); }
    else if (k === 'v') {
      cmd.focus({ preventScroll: true });
      // Sur Mac, le navigateur ne colle pas avec Ctrl+Shift+V : on lit le presse-papiers nous-mêmes.
      // Ailleurs on le laisse faire, et on ne prend le relais que s'il n'a rien collé.
      if (isMac) { e.preventDefault(); pasteClip(); }
      else { pasted = false; setTimeout(() => { if (!pasted) pasteClip(); }, 80); }
    } else if (k === 't') { e.preventDefault(); openTab(cur.win); }
    else if (k === 'n') { e.preventDefault(); openWin(); }
  }, true);

  // Un clic dans le terminal donne le focus à la ligne de commande (sauf si on sélectionne du texte)
  desk.addEventListener('click', (e) => {
    if (e.target.closest('.term') && !String(G.getSelection ? G.getSelection() : '')) cmd.focus({ preventScroll: true });
  });
  D.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !termActive()) return;
    const a = D.activeElement;
    if (a && /^(INPUT|TEXTAREA|BUTTON)$/.test(a.tagName)) return;
    if (e.key.length === 1 || e.key === 'Backspace') cmd.focus({ preventScroll: true });
  });
  desk.addEventListener('focusin', (e) => {
    const s = sessOf(e.target);
    if (!s || e.target !== s.cmd) return;
    if (s !== cur) use(s);
    s.pane.classList.add('focus');
    syncLine();
  });
  desk.addEventListener('focusout', (e) => { const s = sessOf(e.target); if (s) s.pane.classList.remove('focus'); });
  desk.addEventListener('input', (e) => { if (e.target === cmd) { syncLine(); if (tty) scrollDown(); } });
  D.addEventListener('selectionchange', () => { if (cur && D.activeElement === cmd) syncLine(); });
  desk.addEventListener('keyup', (e) => { if (e.target === cmd) syncLine(); });

  // Onglets : clic pour changer, ✕ pour fermer, + pour un onglet, ⧉ pour une fenêtre
  desk.addEventListener('click', (e) => {
    const w = e.target.closest('.win');
    if (!w) return;
    const act = e.target.closest('[data-tact]');
    if (act) { if (act.getAttribute('data-tact') === 'tab') openTab(w.getAttribute('data-app')); else openWin(); return; }
    const tab = e.target.closest('.tab');
    const s = tab && sessions.find((x) => x.tab === tab);
    if (!s) return;
    if (e.target.closest('.tab-x')) closeSession(s);
    else { use(s); cmd.focus({ preventScroll: true }); save(); }
  });

  // Clic droit dans le terminal (ordinateur) : copier, coller, nouvel onglet, nouvelle fenêtre
  desk.addEventListener('contextmenu', (e) => {
    if (!tty || !e.target.closest('.term')) return;
    e.preventDefault();
    const text = selText(), items = [];
    if (text) items.push({ label: t('t_copy'), fn: () => copyText(text) });
    items.push({ label: t('t_paste'), fn: () => { cmd.focus({ preventScroll: true }); pasteClip(); } });
    if (sessions.length < MAX_SESSIONS) {
      items.push({ label: t('t_newtab'), fn: () => openTab(cur.win) });
      if (!mobile()) items.push({ label: t('t_newwin'), fn: openWin });
    }
    if (sessions.length > 1) items.push({ label: t('t_closetab'), fn: () => closeSession(cur) });
    showCtx(e.clientX, e.clientY, items);
  });

  // Barre de touches mobile : pointerdown + preventDefault garde le clavier virtuel ouvert
  desk.addEventListener('pointerdown', (e) => { if (e.target.closest('.keys button')) e.preventDefault(); });
  desk.addEventListener('click', (e) => {
    const btn = e.target.closest('.keys button');
    if (!btn) return;
    const k = btn.getAttribute('data-k');
    if (k === 'tab') complete();
    else if (k === 'up') history(-1);
    else if (k === 'down') history(1);
    else if (k === 'ctrlc') interrupt();
    else insertText(btn.getAttribute('data-t') || '');
    cmd.focus({ preventScroll: true });
    scrollDown();
  });

  /* ================================================================== */
  /* Fichye                                                              */
  /* ================================================================== */
  let fpath = null;
  const fList = $('f-list');

  function renderFiles() {
    if (!fpath) fpath = sh.cwd;
    const fs = sh.fs, user = sh.user;
    $('f-path').textContent = fpath;
    $('f-up').disabled = fpath === '/';
    fList.textContent = '';
    const lk = fs.lookup(fpath, user);
    let err = lk.e ? K.ERR[lk.e] : lk.n.t !== 'd' ? K.ERR.ENOTDIR : !fs.can(lk.n, user, 'r') || !fs.can(lk.n, user, 'x') ? K.ERR.EACCES : null;
    if (err) { fList.appendChild(el('div', 'f-note err', `${fpath}: ${err}`)); return; }
    const hidden = $('f-hidden').checked;
    const names = Object.keys(lk.n.c).filter((n) => hidden || n[0] !== '.')
      .sort((a, b) => (lk.n.c[a].t === lk.n.c[b].t ? (a.toLowerCase() < b.toLowerCase() ? -1 : 1) : lk.n.c[a].t === 'd' ? -1 : 1));
    if (!names.length) { fList.appendChild(el('div', 'f-note', t('f_empty'))); return; }
    names.forEach((name) => {
      const n = lk.n.c[name];
      // Un lien symbolique se comporte comme ce vers quoi il pointe
      const real = n.t === 'l' ? fs.lookup(U.join(fpath, name), user).n || n : n;
      const row = el('button', 'f-row' + (name[0] === '.' ? ' dot' : ''));
      row.type = 'button';
      row.setAttribute('role', 'listitem');
      row.appendChild(svgUse(real.t === 'd' ? 'i-dir' : 'i-file'));
      row.appendChild(el('span', 'f-name', name + (n.t === 'l' ? ' → ' + n.to : '')));
      row.appendChild(el('span', 'f-meta', real.t === 'd' ? '' : K.cmdutil.human(fs.size(real))));
      row.appendChild(el('span', 'f-meta', `${K.cmdutil.modeStr(n)} ${n.o}`));
      row.addEventListener('click', () => {
        const p = U.join(fpath, name);
        if (real.t === 'd') { fpath = p; renderFiles(); } else if (real.t === 'f') openEditor({ path: p, user: sh.user });
      });
      fList.appendChild(row);
    });
  }
  onOpen.files = function (first) { if (first) fpath = sh.cwd; renderFiles(); };
  $('f-up').addEventListener('click', () => { fpath = sh.fs.norm('..', fpath, '/'); renderFiles(); });
  $('f-home').addEventListener('click', () => { fpath = K.USERS[sh.user].home; renderFiles(); });
  $('f-hidden').addEventListener('change', renderFiles);

  /* ================================================================== */
  /* Biwo: ikon yo se sa ki nan ~/Bureau (menm dosye ak nan tèminal la)    */
  /* ================================================================== */
  const ME = 'etidyan';
  const DESK = K.USERS[ME].home + '/Bureau';
  const deskIcons = $('desk-icons'), ctxMenu = $('ctx');
  let renaming = null, selected = null;

  function deskNode() {
    let n = sh.fs.get(DESK);
    if (!n) { sh.fs.forcePut(DESK, K.D(ME, 0o755, {}), ME); n = sh.fs.get(DESK); } // sovgad ki pi ansyen pase ~/Bureau
    return n && n.t === 'd' ? n : null;
  }

  function renderDesktop() {
    const n = deskNode();
    deskIcons.textContent = '';
    if (!n) return;
    Object.keys(n.c).filter((x) => x[0] !== '.').sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1)).forEach((name) => {
      const b = el('div', 'dicon' + (selected === name ? ' sel' : ''));
      b.tabIndex = 0;
      b.setAttribute('role', 'button');
      b.dataset.name = name;
      const real = n.c[name].t === 'l' ? sh.fs.lookup(DESK + '/' + name, ME).n || n.c[name] : n.c[name];
      b.appendChild(svgUse(real.t === 'd' ? 'i-files' : 'i-editor'));
      if (renaming === name) {
        const inp = el('input');
        inp.type = 'text'; inp.value = name; inp.spellcheck = false;
        inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('aria-label', t('d_rename'));
        let done = false;
        const finish = (ok) => { if (done) return; done = true; commitRename(name, ok ? inp.value : name); };
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        });
        inp.addEventListener('blur', () => finish(true));
        b.appendChild(inp);
      } else b.appendChild(el('span', '', name));
      deskIcons.appendChild(b);
    });
    const inp = deskIcons.querySelector('input');
    if (inp && D.activeElement !== inp) { inp.focus(); inp.select(); }
  }

  function commitRename(oldName, newName) {
    const n = deskNode();
    newName = String(newName).trim();
    renaming = null;
    if (n && newName !== oldName && n.c[oldName]) {
      if (!newName || newName === '.' || newName === '..' || /[\/\x00-\x1f]/.test(newName)) toast(t('d_bad_name'), 'warn');
      else if (n.c[newName]) toast(t('d_exists'), 'warn');
      else { n.c[newName] = n.c[oldName]; delete n.c[oldName]; n.mt = Date.now(); selected = newName; }
    }
    refresh();
  }

  function newDeskItem(isDir) {
    const n = deskNode();
    if (!n) return;
    const base = t(isDir ? 'd_folder_name' : 'd_file_name'), ext = isDir ? '' : '.txt';
    let name = base + ext;
    for (let i = 2; n.c[name]; i++) name = `${base} ${i}${ext}`;
    const e = isDir ? sh.fs.mkdir(DESK + '/' + name, ME) : sh.fs.writeFile(DESK + '/' + name, '', ME, false);
    if (e) { toast(`${name}: ${K.ERR[e] || e}`, 'warn'); return; }
    selected = name; renaming = name; // le nom est tout de suite modifiable, comme sur un vrai bureau
    refresh();
  }

  function openDeskItem(name) {
    const n = deskNode();
    let c = n && n.c[name];
    if (!c) return;
    if (c.t === 'l') c = sh.fs.lookup(DESK + '/' + name, ME).n || c;
    if (c.t === 'l') { toast(`${name}: ${K.ERR.ENOENT}`, 'warn'); return; }
    if (c.t === 'd') { openApp('files'); fpath = DESK + '/' + name; renderFiles(); }
    else openEditor({ path: DESK + '/' + name, user: ME });
  }

  function deleteDeskItem(name) {
    const n = deskNode(), c = n && n.c[name];
    if (!c) return;
    if (c.t === 'd' && Object.keys(c.c).length) { toast(t('d_not_empty'), 'warn'); return; }
    delete n.c[name]; n.mt = Date.now();
    if (selected === name) selected = null;
    refresh();
  }

  function hideCtx() { ctxMenu.hidden = true; }
  function showCtx(x, y, items) {
    ctxMenu.textContent = '';
    items.forEach((it) => {
      const b = el('button', '', it.label);
      b.type = 'button'; b.setAttribute('role', 'menuitem');
      b.addEventListener('click', () => { hideCtx(); it.fn(); });
      ctxMenu.appendChild(b);
    });
    ctxMenu.hidden = false;
    const pr = desk.getBoundingClientRect(), r = ctxMenu.getBoundingClientRect();
    ctxMenu.style.left = Math.max(4, Math.min(x - pr.left, pr.width - r.width - 4)) + 'px';
    ctxMenu.style.top = Math.max(4, Math.min(y - pr.top, pr.height - r.height - 4)) + 'px';
  }
  function deskMenuAt(x, y, target) {
    const icon = target.closest('.dicon');
    if (icon) {
      const name = icon.dataset.name;
      selected = name; renderDesktop();
      showCtx(x, y, [
        { label: t('d_open'), fn: () => openDeskItem(name) },
        { label: t('d_rename'), fn: () => { renaming = name; renderDesktop(); } },
        { label: t('d_delete'), fn: () => deleteDeskItem(name) },
      ]);
    } else {
      showCtx(x, y, [
        { label: t('d_new_folder'), fn: () => newDeskItem(true) },
        { label: t('d_new_file'), fn: () => newDeskItem(false) },
        { label: t('d_term_here'), fn: () => { openApp(cur.win); runLine('cd ~/Bureau'); } },
      ]);
    }
  }
  const onDesktop = (target) => !target.closest('.win') && !target.closest('#ctx') && !target.closest('#toast') && target.tagName !== 'INPUT';

  desk.addEventListener('contextmenu', (e) => {
    if (!onDesktop(e.target)) return;
    e.preventDefault();
    deskMenuAt(e.clientX, e.clientY, e.target);
  });
  // Appui long (téléphone) : même menu que le clic droit
  let pressTimer = null, pressed = false;
  desk.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !onDesktop(e.target)) return;
    const x = e.clientX, y = e.clientY, target = e.target;
    pressed = false;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { pressed = true; deskMenuAt(x, y, target); }, 550);
  });
  ['pointerup', 'pointercancel', 'pointermove'].forEach((ev) => desk.addEventListener(ev, (e) => {
    if (ev !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(pressTimer);
  }));
  D.addEventListener('pointerdown', (e) => { if (!ctxMenu.hidden && !e.target.closest('#ctx')) hideCtx(); }, true);
  D.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideCtx(); });

  const tapOpens = () => mobile() || (!!G.matchMedia && G.matchMedia('(pointer: coarse)').matches);
  deskIcons.addEventListener('click', (e) => {
    const icon = e.target.closest('.dicon');
    if (pressed) { pressed = false; return; } // l'appui long vient d'ouvrir le menu
    if (!icon || e.target.tagName === 'INPUT') { if (!icon && selected) { selected = null; renderDesktop(); } return; }
    if (tapOpens()) { openDeskItem(icon.dataset.name); return; }
    if (selected !== icon.dataset.name) { selected = icon.dataset.name; renderDesktop(); }
  });
  deskIcons.addEventListener('dblclick', (e) => {
    const icon = e.target.closest('.dicon');
    if (icon && e.target.tagName !== 'INPUT') openDeskItem(icon.dataset.name);
  });
  deskIcons.addEventListener('keydown', (e) => {
    const icon = e.target.closest('.dicon');
    if (!icon || e.target.tagName === 'INPUT') return;
    if (e.key === 'Enter') openDeskItem(icon.dataset.name);
    else if (e.key === 'F2') { renaming = icon.dataset.name; renderDesktop(); }
    else if (e.key === 'Delete') deleteDeskItem(icon.dataset.name);
  });

  /* ================================================================== */
  /* Misyon — yon aplikasyon apa: anyen pa kòmanse san etidyan an        */
  /* ================================================================== */
  const mMsg = $('m-msg');
  function setMsg(node, text, kind) { node.textContent = text || ''; node.className = 'm-msg' + (kind ? ' ' + kind : ''); }

  function missionIcon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = D.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    (K.MISSION_ICONS[name] || K.MISSION_ICONS.flag).forEach((d) => {
      const p = D.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }
  const hasFlag = (c) => !!c && (c.type === 'flag' || (c.type === 'all' && (c.of || []).some(hasFlag)));
  const pad2 = (n) => String(n).padStart(2, '0');

  function renderMissions() {
    const on = game.active;
    $('m-ascii').textContent = K.ascii('MISSIONS').join('\n');
    $('m-intro').hidden = on;
    $('m-main').hidden = !on;
    if (!on) return;
    const it = game.current(), done = game.doneCount(), total = game.list.length;

    // Barre de progression ASCII : [########------------] 8/20 · 40 %
    const W = 24, fill = total ? Math.round((done / total) * W) : 0;
    const bar = $('m-bar');
    bar.textContent = '';
    bar.appendChild(el('span', 'dimtxt', '['));
    bar.appendChild(el('span', 'on', '#'.repeat(fill)));
    bar.appendChild(el('span', 'dimtxt', '-'.repeat(W - fill) + ']'));
    $('m-count').textContent = `${done}/${total} · ${total ? Math.round((done / total) * 100) : 0} %`;
    $('m-meter').setAttribute('aria-valuemax', String(total));
    $('m-meter').setAttribute('aria-valuenow', String(done));

    // Mission en cours
    $('m-tag').textContent = it ? ` ${t('mission').toUpperCase()} ${pad2(it.n)}${it.m.code ? ' · ' + it.m.code : ''} ` : '';
    const ico = $('m-icon');
    ico.textContent = '';
    if (it) ico.appendChild(missionIcon(it.m.icon));
    ico.classList.toggle('done', !!it && game.isSolved(it));
    $('m-title').textContent = it ? L(it.m.title) : '';
    $('m-title').classList.toggle('done', !!it && game.isSolved(it));
    $('m-level').textContent = it ? game.levelName(it) : '';
    richText($('m-goal'), it ? L(it.m.goal) : '');
    const hints = $('m-hints');
    hints.textContent = '';
    const hs = (it && it.m.hints) || [], shown = it ? Math.min(hs.length, game.state.hints[it.key] || 0) : 0;
    hs.slice(0, shown).forEach((h) => { const li = el('li'); richText(li, L(h)); hints.appendChild(li); });
    $('m-hints-label').textContent = shown ? `${t('m_hints')} ${shown}/${hs.length}` : '';
    $('m-hints-label').hidden = !shown;
    $('m-hint').hidden = !hs.length || shown >= hs.length;
    $('m-flag').hidden = !it || game.isSolved(it) || !hasFlag(it.m.check);

    // Liste, niveau par niveau
    const list = $('m-list');
    list.textContent = '';
    let last = null;
    game.list.forEach((x) => {
      const g = x.pack.id + ':' + x.m.level;
      if (g !== last) {
        const group = game.list.filter((y) => y.pack.id + ':' + y.m.level === g);
        const head = el('div', 'm-group');
        head.appendChild(el('span', '', `--[ ${game.levelName(x).toUpperCase()} ]`));
        head.appendChild(el('span', 'rule dash fill'));
        head.appendChild(el('span', '', `${group.filter((y) => game.isSolved(y)).length}/${group.length}`));
        list.appendChild(head);
        last = g;
      }
      const solved = game.isSolved(x), cur = !!it && x.key === it.key;
      const b = el('button', 'm-item' + (cur ? ' cur' : '') + (solved ? ' solved' : ''));
      b.type = 'button';
      b.appendChild(el('span', 'st', solved ? '[x]' : cur ? '[>]' : '[ ]'));
      const i = el('span', 'm-ico');
      i.appendChild(missionIcon(x.m.icon));
      b.appendChild(i);
      const txt = el('span', 'm-item-text');
      const top = el('span', 'm-code');
      top.appendChild(el('span', 'num', pad2(x.n)));
      top.appendChild(D.createTextNode(' ' + (x.m.code || '')));
      txt.appendChild(top);
      txt.appendChild(el('span', 'm-sub', L(x.m.title)));
      b.appendChild(txt);
      b.addEventListener('click', () => { game.state.cur = x.key; setMsg(mMsg, ''); refresh(); wins.missions.querySelector('.win-body').scrollTop = 0; });
      list.appendChild(b);
    });
    if (game.allDone()) setMsg(mMsg, t('all_done'), 'ok');
  }
  onOpen.missions = renderMissions;

  $('m-start').addEventListener('click', () => { game.start(); refresh(); });
  // Lancer une mission depuis l'application : le terminal est vidé et ne montre plus que cette mission
  function launchMission() {
    const it = game.current();
    if (!it) return;
    cur.greeted = true; // pas de bannière d'accueil : l'écran est réservé à la mission
    openApp(cur.win);
    clearScreen();
    updateCols();
    print(game.briefing(it, true) + '\n');
    scrollDown();
    cmd.focus({ preventScroll: true });
  }
  $('m-term').addEventListener('click', launchMission);
  $('m-hint').addEventListener('click', () => { game.hint(); refresh(); });
  $('m-restart').addEventListener('click', () => {
    const it = game.current();
    if (!it) return;
    game.install(it, true);
    setMsg(mMsg, t('restarted', { n: it.n }));
    refresh();
  });
  $('m-flag').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('m-flag-in');
    const r = game.submit(input.value);
    if (!r.ok) { setMsg(mMsg, t('flag_bad'), 'bad'); return; }
    input.value = '';
    if (r.already) { setMsg(mMsg, t('flag_already', { n: r.mission.n })); return; }
    refresh();
    setMsg(mMsg, t('solved', { n: r.mission.n, title: L(r.mission.m.title) }), 'ok');
  });

  /* ---------------- Notifikasyon ---------------- */
  const toastEl = $('toast');
  let toastTimer = null;
  let toastKind = '';
  function toast(text, kind) {
    toastKind = kind || '';
    toastEl.textContent = '';
    richText(toastEl, text);
    toastEl.className = toastKind;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 5000);
  }
  toastEl.addEventListener('click', () => { toastEl.hidden = true; if (!toastKind) openApp('missions'); });

  /* ================================================================== */
  /* Èd                                                                  */
  /* ================================================================== */
  let resetArmed = false;
  function renderHelp() {
    const g = $('h-guide');
    g.textContent = '';
    t('guide').split('\n').forEach((line) => { const p = el('p'); richText(p, line); g.appendChild(p); });
    $('h-about').textContent = t('about', { v: K.VERSION });
    resetArmed = false;
    setMsg($('h-msg'), '');
  }
  onOpen.help = renderHelp;
  $('h-reset').addEventListener('click', () => {
    if (!resetArmed) { resetArmed = true; setMsg($('h-msg'), t('reset_ask'), 'bad'); return; }
    resetAll();
  });

  /* ================================================================== */
  /* Editè nano                                                          */
  /* ================================================================== */
  const edText = $('ed-text'), edName = $('ed-name'), edMsg = $('ed-msg');
  let ed = null; // {user, path, clean, warned}

  function openEditor(a) {
    ed = { user: a.user || sh.user, path: a.path || null, clean: '', warned: false };
    let text = '', msg = t('ed_new');
    if (ed.path) {
      const lk = sh.fs.lookup(ed.path, ed.user);
      if (lk.n && lk.n.t === 'f') {
        if (sh.fs.can(lk.n, ed.user, 'r')) { text = lk.n.s; msg = t('ed_read', { n: U.lines(text).length }); }
        else msg = t('ed_error', { e: K.ERR.EACCES });
      } else if (lk.e && lk.e !== 'ENOENT') msg = t('ed_error', { e: K.ERR[lk.e] });
    }
    ed.clean = text;
    edText.value = text;
    edName.value = ed.path || '';
    edName.readOnly = !!ed.path;
    edMsg.textContent = msg;
    $('t-editor').textContent = 'GNU nano' + (ed.path ? ' — ' + U.basename(ed.path) : '');
    openApp('editor');
    (ed.path ? edText : edName).focus();
    edText.setSelectionRange(0, 0);
  }

  function saveEditor() {
    if (!ed) return false;
    if (!ed.path) {
      const name = edName.value.trim();
      if (!name) { edMsg.textContent = t('ed_noname'); edName.focus(); return false; }
      ed.path = sh.abs(name);
    }
    let text = edText.value.replace(/\r\n?/g, '\n');
    if (text && !text.endsWith('\n')) text += '\n';
    const e = sh.fs.writeFile(ed.path, text, ed.user, false);
    if (e) { edMsg.textContent = t('ed_error', { e: K.ERR[e] || e }); return false; }
    ed.clean = edText.value;
    ed.warned = false;
    edName.value = ed.path;
    edName.readOnly = true;
    $('t-editor').textContent = 'GNU nano — ' + U.basename(ed.path);
    edMsg.textContent = t('ed_wrote', { n: U.lines(text).length });
    return true;
  }

  function closeEditor() {
    if (ed && edText.value !== ed.clean && !ed.warned) { ed.warned = true; edMsg.textContent = t('ed_unsaved'); return; }
    ed = null;
    closeApp('editor');
    afterCommand('nano');
    if (termActive()) cmd.focus({ preventScroll: true });
  }

  $('ed-save').addEventListener('click', () => { saveEditor(); edText.focus(); });
  $('ed-exit').addEventListener('click', closeEditor);
  edText.addEventListener('input', () => { if (ed) ed.warned = false; });
  wins.editor.addEventListener('keydown', (e) => {
    const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey;
    if (ctrl && /^[osOS]$/.test(e.key)) { e.preventDefault(); saveEditor(); }
    else if (ctrl && /^[xX]$/.test(e.key) && edText.selectionStart === edText.selectionEnd) { e.preventDefault(); closeEditor(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeEditor(); }
    else if (e.key === 'Tab' && e.target === edText) {
      e.preventDefault();
      const a = edText.selectionStart, b = edText.selectionEnd;
      edText.value = edText.value.slice(0, a) + '\t' + edText.value.slice(b);
      edText.setSelectionRange(a + 1, a + 1);
    } else if (e.key === 'Enter' && e.target === edName) { e.preventDefault(); edText.focus(); }
  });

  /* ================================================================== */
  /* Ba anlè, tèks estatik                                               */
  /* ================================================================== */
  function renderNet() {
    const on = !G.navigator || G.navigator.onLine !== false;
    const net = $('net');
    net.title = on ? t('online') : t('offline');
    net.setAttribute('aria-label', net.title);
    net.classList.toggle('off', !on);
  }
  function renderClock() {
    const d = new Date();
    const kr = K.i18n.lang === 'kr';
    const days = kr ? ['dim', 'len', 'mad', 'mèk', 'jed', 'van', 'sam'] : ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
    const months = kr ? ['jan', 'fev', 'mas', 'avr', 'me', 'jen', 'jiy', 'out', 'sep', 'okt', 'nov', 'des']
      : ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    const clock = $('clock');
    clock.textContent = '';
    clock.appendChild(el('span', 'tb-date', `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`));
    clock.appendChild(D.createTextNode(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')));
  }
  function renderStatic() {
    D.documentElement.lang = K.i18n.lang === 'kr' ? 'ht' : 'fr';
    D.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.getAttribute('data-i18n')); });
    localize(D);
    D.querySelectorAll('#dock button').forEach((b) => {
      const s = t('app_' + b.getAttribute('data-app'));
      b.setAttribute('aria-label', s); b.title = s;
    });
    $('btn-lang').textContent = K.i18n.lang === 'kr' ? 'FR' : 'KR';
    sessions.forEach((x) => { x.cmd.setAttribute('aria-label', t('cmd_label')); x.tabX.setAttribute('aria-label', t('t_closetab')); });
    edName.placeholder = t('ed_name');
    renderNet();
    renderClock();
    renderDock();
    if (isOpen('help')) renderHelp();
  }
  $('btn-lang').addEventListener('click', () => setLang(K.i18n.lang === 'kr' ? 'fr' : 'kr'));

  /* ================================================================== */
  /* Demaraj: biwo a parèt, okenn fenèt pa louvri poukont li             */
  /* ================================================================== */
  boot(false);
  resetSessions();
  restoreTabs((K.store.get(K.KEY) || {}).tabs);
  // Fon ekran: «TiShell OS» an ASCII
  (function () { const B = K.banner(999); $('wall-art').textContent = B.art.join('\n'); $('wall-credit').textContent = B.credit.trim(); })();
  renderStatic();
  renderClock();
  renderDock();
  renderMissions();
  renderDesktop();
  save();

  setInterval(renderClock, 15000);
  G.addEventListener('resize', () => { updateCols(); scrollDown(); });
  G.addEventListener('online', renderNet);
  G.addEventListener('offline', renderNet);
  if (G.visualViewport) G.visualViewport.addEventListener('resize', scrollDown);

  // PWA : seulement quand la page est servie en http(s) — jamais en file://
  if (/^https?:$/.test(G.location.protocol) && G.navigator && 'serviceWorker' in G.navigator) {
    G.addEventListener('load', () => { G.navigator.serviceWorker.register('sw.js').catch(() => { /* pa gen SW: pa grav */ }); });
  }

  K.app = { runLine, print, openApp, closeApp, launchMission };
})(globalThis);
