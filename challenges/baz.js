/* TiShell — pak «baz»: 20 misyon (5 nivo). Tout kontni jenere ak U.rng(seed) → toujou menm jan. */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;

  const flag = (n) => 'TISHELL{' + U.hex(U.rng(7000 + n * 37), 10) + '}';
  const fake = (r) => 'TISHELL{' + U.hex(r, 10) + '}';
  const dir = (id) => '~/missions/' + id;
  const F = (id) => ({ type: 'flag', value: flag(+id) });

  // m(id, niveau, titre, objectif, indices, setup, check, clean?)
  const missions = [];
  function m(id, level, title, goal, hints, setup, check, clean) {
    const own = setup.some((e) => e.path && e.path.startsWith(dir(id)));
    missions.push({ id, level, title, goal, hints, setup, check: check || F(id), clean: clean || (own ? [dir(id)] : []) });
  }

  /* ---------------- Nivo 1 — Navigasyon ---------------- */
  m('01', 1,
    { fr: 'Où suis-je ?', kr: 'Kote m ye?' },
    { fr: 'Affiche le chemin du dossier dans lequel tu te trouves.', kr: 'Fè tèminal la montre chemen dosye kote w ye a.' },
    [
      { fr: 'La commande tient en trois lettres : « print working directory ».', kr: 'Kòmand lan gen twa lèt: «print working directory».' },
      { fr: 'Tape `pwd` puis Entrée.', kr: 'Tape `pwd` epi peze Antre.' },
    ],
    [{
      path: '~/missions/lisez-moi.txt',
      content: "Chaque mission a son dossier : ~/missions/02, ~/missions/03, etc.\nTape `mission` pour lire la mission en cours, `indice` si tu es bloqué.\nUn drapeau ressemble à TISHELL{...} : valide-le avec `soumettre`.\n",
    }],
    { type: 'cmd', re: '^pwd(\\s|$)' });

  m('02', 1,
    { fr: 'Premier drapeau', kr: 'Premye drapo' },
    { fr: 'Va dans le dossier ~/missions/02, regarde ce qu\'il contient et lis le fichier `drapeau.txt`.', kr: 'Ale nan dosye ~/missions/02, gade sa ki ladan l epi li fichye `drapeau.txt`.' },
    [
      { fr: '`cd` change de dossier, `ls` liste son contenu.', kr: '`cd` chanje dosye, `ls` montre sa ki ladan l.' },
      { fr: '`cd ~/missions/02`, puis `ls`, puis `cat drapeau.txt`.', kr: '`cd ~/missions/02`, apre sa `ls`, apre sa `cat drapeau.txt`.' },
    ],
    [{ path: dir('02') + '/drapeau.txt', content: `Bravo, voici ton premier drapeau :\n${flag(2)}\n` }]);

  m('03', 1,
    { fr: 'Fichier caché', kr: 'Fichye kache' },
    { fr: 'Le dossier ~/missions/03 a l\'air presque vide. Le drapeau est dans un fichier caché.', kr: 'Dosye ~/missions/03 la sanble prèske vid. Drapo a nan yon fichye kache.' },
    [
      { fr: 'Sous Linux, un fichier dont le nom commence par un point est caché.', kr: 'Sou Linux, yon fichye ki gen non l kòmanse ak yon pwen kache.' },
      { fr: '`ls -a` montre aussi les fichiers cachés.', kr: '`ls -a` montre fichye kache yo tou.' },
    ],
    [
      { path: dir('03') + '/lisez-moi.txt', content: "Rien d'intéressant ici… vraiment ?\n" },
      { path: dir('03') + '/.drapeau_cache', content: flag(3) + '\n' },
    ]);

  m('04', 1,
    { fr: 'Des espaces dans le nom', kr: 'Espas nan non an' },
    { fr: 'Dans ~/missions/04, lis le fichier `drapeau avec espaces.txt`.', kr: 'Nan ~/missions/04, li fichye `drapeau avec espaces.txt`.' },
    [
      { fr: 'Le shell coupe les arguments aux espaces : il faut protéger le nom.', kr: 'Shell la koupe agiman yo kote ki gen espas: fòk ou pwoteje non an.' },
      { fr: 'Mets le nom entre guillemets : `cat "drapeau avec espaces.txt"`. La touche Tab le complète pour toi.', kr: 'Mete non an nan gimè: `cat "drapeau avec espaces.txt"`. Touch Tab la konplete l pou ou.' },
    ],
    [
      { path: dir('04') + '/drapeau avec espaces.txt', content: flag(4) + '\n' },
      { path: dir('04') + '/drapeau', content: "Ce n'est pas le bon fichier.\n" },
    ]);

  m('05', 1,
    { fr: 'Un fichier nommé -', kr: 'Yon fichye ki rele -' },
    { fr: 'Dans ~/missions/05, le drapeau est dans un fichier dont le nom est un simple tiret : `-`.', kr: 'Nan ~/missions/05, drapo a nan yon fichye ki rele yon senp tirè: `-`.' },
    [
      { fr: 'Pour `cat`, l\'argument `-` signifie « lis l\'entrée standard », pas le fichier.', kr: 'Pou `cat`, agiman `-` vle di «li antre estanda», pa fichye a.' },
      { fr: 'Donne un chemin qui ne commence pas par un tiret : `cat ./-`.', kr: 'Bay yon chemen ki pa kòmanse ak yon tirè: `cat ./-`.' },
    ],
    [{ path: dir('05') + '/-', content: flag(5) + '\n' }]);

  {
    const setup = [];
    for (let a = 1; a <= 3; a++) for (let b = 1; b <= 3; b++) for (let c = 1; c <= 3; c++) {
      const p = `${dir('06')}/cour/maison-${a}/chambre-${b}/tiroir-${c}`;
      setup.push({ path: p + '/papier.txt', content: 'Rien ici.\n' });
      if (a === 2 && b === 3 && c === 1) setup.push({ path: p + '/drapeau.txt', content: flag(6) + '\n' });
    }
    m('06', 1,
      { fr: 'Chercher partout', kr: 'Chèche toupatou' },
      { fr: 'Un fichier `drapeau.txt` est rangé quelque part sous ~/missions/06/cour (27 tiroirs !). Trouve-le sans tout ouvrir à la main.', kr: 'Gen yon fichye `drapeau.txt` ki sere yon kote anba ~/missions/06/cour (27 tiwa!). Jwenn li san w pa ouvri tout alamen.' },
      [
        { fr: '`find` cherche dans tout un dossier et ses sous-dossiers.', kr: '`find` chèche nan tout yon dosye ak sou-dosye li yo.' },
        { fr: '`find ~/missions/06 -name drapeau.txt`, puis `cat` sur le chemin trouvé.', kr: '`find ~/missions/06 -name drapeau.txt`, apre sa `cat` sou chemen li jwenn nan.' },
      ],
      setup);
  }

  /* ---------------- Nivo 2 — Jere fichye ---------------- */
  m('07', 2,
    { fr: 'Créer un projet', kr: 'Kreye yon pwojè' },
    { fr: 'Crée le dossier ~/projet, le sous-dossier ~/projet/src et un fichier ~/projet/README.md (même vide).', kr: 'Kreye dosye ~/projet, sou-dosye ~/projet/src ak yon fichye ~/projet/README.md (menm si l vid).' },
    [
      { fr: '`mkdir` crée un dossier, `touch` crée un fichier vide.', kr: '`mkdir` kreye yon dosye, `touch` kreye yon fichye vid.' },
      { fr: '`mkdir -p ~/projet/src` puis `touch ~/projet/README.md`.', kr: '`mkdir -p ~/projet/src` epi `touch ~/projet/README.md`.' },
    ],
    [],
    { type: 'all', of: [
      { type: 'exists', path: '~/projet', kind: 'dir' },
      { type: 'exists', path: '~/projet/src', kind: 'dir' },
      { type: 'exists', path: '~/projet/README.md', kind: 'file' },
    ] },
    ['~/projet']);

  m('08', 2,
    { fr: 'Copier et déplacer', kr: 'Kopye ak deplase' },
    { fr: 'Dans ~/missions/08 : copie `original.txt` vers `copie.txt` (l\'original doit rester), puis déplace `vieux.log` dans le dossier `archives`.', kr: 'Nan ~/missions/08: kopye `original.txt` nan `copie.txt` (orijinal la dwe rete), epi deplase `vieux.log` nan dosye `archives` la.' },
    [
      { fr: '`cp SOURCE DESTINATION` copie, `mv SOURCE DESTINATION` déplace.', kr: '`cp SOUS DESTINASYON` kopye, `mv SOUS DESTINASYON` deplase.' },
      { fr: '`cp original.txt copie.txt` puis `mv vieux.log archives/`.', kr: '`cp original.txt copie.txt` epi `mv vieux.log archives/`.' },
    ],
    [
      { path: dir('08') + '/original.txt', content: 'Document original : ne pas supprimer.\nRef: TS-0808\n' },
      { path: dir('08') + '/vieux.log', content: '2024-01-03 démarrage\n2024-01-04 arrêt\n' },
      { path: dir('08') + '/archives', dir: true },
    ],
    { type: 'all', of: [
      { type: 'contains', path: dir('08') + '/copie.txt', re: 'TS-0808' },
      { type: 'exists', path: dir('08') + '/original.txt', kind: 'file' },
      { type: 'exists', path: dir('08') + '/archives/vieux.log', kind: 'file' },
      { type: 'missing', path: dir('08') + '/vieux.log' },
    ] });

  {
    const tmp = ['brouillon.tmp', 'cache.tmp', 'session.tmp', 'vieux.tmp'];
    const keep = ['notes.txt', 'rapport.txt', 'photo.png', 'donnees.csv', 'tmp.txt', 'important.tmp.bak'];
    m('09', 2,
      { fr: 'Le grand ménage', kr: 'Gwo netwayaj' },
      { fr: 'Dans ~/missions/09, supprime tous les fichiers qui se terminent par `.tmp` — et seulement ceux-là.', kr: 'Nan ~/missions/09, efase tout fichye ki fini ak `.tmp` — epi se yo sèlman.' },
      [
        { fr: 'Le joker `*` remplace n\'importe quelle suite de caractères.', kr: 'Jokè `*` la ranplase nenpòt seri karaktè.' },
        { fr: '`rm *.tmp` (vérifie d\'abord avec `ls *.tmp`). Une erreur ? `mission recommencer`.', kr: '`rm *.tmp` (verifye anvan ak `ls *.tmp`). Ou fè yon erè? `misyon rekòmanse`.' },
      ],
      tmp.concat(keep).map((n) => ({ path: `${dir('09')}/${n}`, content: n + '\n' })),
      { type: 'all', of: tmp.map((n) => ({ type: 'missing', path: `${dir('09')}/${n}` }))
        .concat(keep.map((n) => ({ type: 'exists', path: `${dir('09')}/${n}`, kind: 'file' }))) });
  }

  /* ---------------- Nivo 3 — Filtè ak pipe ---------------- */
  m('10', 3,
    { fr: 'Une aiguille dans le journal', kr: 'Yon zegwi nan jounal la' },
    { fr: '~/missions/10/journal.log contient 400 lignes. Une seule contient le mot `SECRET` (en majuscules) : le drapeau s\'y trouve.', kr: '~/missions/10/journal.log gen 400 liy. Yon sèl ladan yo gen mo `SECRET` (an majiskil): se la drapo a ye.' },
    [
      { fr: '`grep MOTIF FICHIER` n\'affiche que les lignes qui contiennent le motif.', kr: '`grep MODÈL FICHYE` montre sèlman liy ki gen modèl la.' },
      { fr: '`grep SECRET ~/missions/10/journal.log`', kr: '`grep SECRET ~/missions/10/journal.log`' },
    ],
    [{
      path: dir('10') + '/journal.log',
      gen() {
        const r = U.rng(1010);
        const svc = ['sshd', 'cron', 'systemd', 'kernel', 'nginx', 'sudo', 'dhclient'];
        const msg = [
          'connexion acceptée depuis 10.0.0.%d', 'session ouverte pour utilisateur etidyan', 'session fermée pour utilisateur etidyan',
          'tâche planifiée terminée (code 0)', 'service redémarré', "l'utilisateur a changé son mot de passe secret", 'disque /dev/sda1 : %d%% utilisé',
          'GET /index.html 200', 'tentative de connexion échouée depuis 192.168.1.%d', 'mémoire libre : %d Mo',
        ];
        const lines = [];
        let sec = 8 * 3600;
        for (let i = 0; i < 400; i++) {
          sec += 1 + Math.floor(r() * 90);
          const p2 = (x) => String(x).padStart(2, '0');
          const ts = `Nov 12 ${p2(Math.floor(sec / 3600) % 24)}:${p2(Math.floor(sec / 60) % 60)}:${p2(sec % 60)}`;
          const body = i === 262 ? `SECRET drapeau=${flag(10)}` : U.pick(r, msg).replace('%d', String(2 + Math.floor(r() * 250)));
          lines.push(`${ts} tishell ${i === 262 ? 'app' : U.pick(r, svc)}[${100 + Math.floor(r() * 9000)}]: ${body}`);
        }
        return lines.join('\n') + '\n';
      },
    }]);

  m('11', 3,
    { fr: 'L\'intrus du marché', kr: 'Sa k pa menm nan mache a' },
    { fr: '~/missions/11/marche.txt liste des fruits et légumes, tous répétés plusieurs fois… sauf un. Le drapeau est TISHELL{ce-mot}.', kr: '~/missions/11/marche.txt gen yon lis fwi ak legim, yo tout repete plizyè fwa… eksepte youn. Drapo a se TISHELL{mo-sa-a}.' },
    [
      { fr: '`uniq -u` ne garde que les lignes uniques, mais il ne compare que des lignes voisines : il faut trier avant.', kr: '`uniq -u` kite sèlman liy ki parèt yon sèl fwa, men li konpare liy vwazen sèlman: fòk ou triye anvan.' },
      { fr: '`sort ~/missions/11/marche.txt | uniq -u`', kr: '`sort ~/missions/11/marche.txt | uniq -u`' },
    ],
    [{
      path: dir('11') + '/marche.txt',
      gen() {
        const r = U.rng(1111);
        const words = ['mangue', 'avocat', 'banane', 'corossol', 'papaye', 'orange', 'citron', 'coco', 'christophine', 'giraumon',
          'aubergine', 'lalo', 'pois', 'mais', 'patate', 'igname', 'grenade', 'quenepe', 'ananas', 'gombo'];
        const all = ['cachiman'];
        words.forEach((w) => { for (let i = 0, n = 2 + Math.floor(r() * 4); i < n; i++) all.push(w); });
        return U.shuffle(r, all).join('\n') + '\n';
      },
    }],
    { type: 'flag', value: 'TISHELL{cachiman}' });

  m('12', 3,
    { fr: 'Compter les inscrits', kr: 'Konte moun ki enskri' },
    { fr: 'Combien de lignes contient ~/missions/12/inscriptions.txt ? Le drapeau est TISHELL{nombre}, par exemple TISHELL{42}.', kr: 'Konbe liy ki genyen nan ~/missions/12/inscriptions.txt? Drapo a se TISHELL{kantite}, pa egzanp TISHELL{42}.' },
    [
      { fr: '`wc` compte les lignes, les mots et les octets.', kr: '`wc` konte liy, mo ak okte.' },
      { fr: '`wc -l ~/missions/12/inscriptions.txt`', kr: '`wc -l ~/missions/12/inscriptions.txt`' },
    ],
    [{
      path: dir('12') + '/inscriptions.txt',
      gen() {
        const r = U.rng(1212);
        const pre = ['Jean', 'Marie', 'Pierre', 'Rose', 'Wilner', 'Fabiola', 'Jude', 'Nadège', 'Stanley', 'Mirlande', 'Ricardo', 'Esther', 'Emmanuel', 'Darline', 'Kervens', 'Lovely'];
        const nom = ['Pierre', 'Jean', 'Joseph', 'Louis', 'Charles', 'François', 'Baptiste', 'Étienne', 'Désir', 'Augustin', 'Paul', 'Noël'];
        const lines = [];
        for (let i = 1; i <= 347; i++) lines.push(`L2-${String(1000 + Math.floor(r() * 9000))} ${U.pick(r, pre)} ${U.pick(r, nom)}`);
        return lines.join('\n') + '\n';
      },
    }],
    { type: 'flag', value: 'TISHELL{347}' });

  m('13', 3,
    { fr: 'Message codé', kr: 'Mesaj kode' },
    { fr: '~/missions/13/message.b64 est illisible : il est encodé en base64. Décode-le.', kr: '~/missions/13/message.b64 pa ka li: li kode an base64. Dekode l.' },
    [
      { fr: 'La commande `base64` encode ; avec une option, elle décode.', kr: 'Kòmand `base64` la kode; ak yon opsyon, li dekode.' },
      { fr: '`base64 -d ~/missions/13/message.b64`', kr: '`base64 -d ~/missions/13/message.b64`' },
    ],
    [{ path: dir('13') + '/message.b64', gen: () => U.b64enc(`Félicitations ! Tu as décodé le message.\nLe drapeau est : ${flag(13)}\n`) + '\n' }]);

  m('14', 3,
    { fr: 'La ligne 137', kr: 'Liy 137 la' },
    { fr: '~/missions/14/drapeaux.txt contient 200 drapeaux, presque tous faux. Le vrai est à la ligne 137.', kr: '~/missions/14/drapeaux.txt gen 200 drapo, prèske tout fo. Vrè a nan liy 137.' },
    [
      { fr: '`head -n N` garde les N premières lignes, `tail -n 1` garde la dernière. Relie-les avec un pipe `|`.', kr: '`head -n N` kenbe N premye liy yo, `tail -n 1` kenbe dènye a. Konekte yo ak yon pipe `|`.' },
      { fr: '`head -n 137 ~/missions/14/drapeaux.txt | tail -n 1`', kr: '`head -n 137 ~/missions/14/drapeaux.txt | tail -n 1`' },
    ],
    [{
      path: dir('14') + '/drapeaux.txt',
      gen() {
        const r = U.rng(1414);
        const lines = [];
        for (let i = 1; i <= 200; i++) lines.push(i === 137 ? flag(14) : fake(r));
        return lines.join('\n') + '\n';
      },
    }]);

  m('15', 3,
    { fr: 'Dans l\'environnement', kr: 'Nan anviwònman an' },
    { fr: 'Le drapeau n\'est dans aucun fichier : il est rangé dans une variable d\'environnement nommée `SECRET`.', kr: 'Drapo a pa nan okenn fichye: li sere nan yon varyab anviwònman ki rele `SECRET`.' },
    [
      { fr: '`env` liste toutes les variables d\'environnement ; `$NOM` donne la valeur d\'une variable.', kr: '`env` bay lis tout varyab anviwònman yo; `$NON` bay valè yon varyab.' },
      { fr: '`echo $SECRET` ou `env | grep SECRET`', kr: '`echo $SECRET` oswa `env | grep SECRET`' },
    ],
    [{ env: { SECRET: flag(15) } }]);

  /* ---------------- Nivo 4 — Pèmisyon ---------------- */
  m('16', 4,
    { fr: 'Fichier cadenassé', kr: 'Fichye ki kadnase' },
    { fr: '~/missions/16/cadenas.txt t\'appartient, mais personne n\'a le droit de le lire — pas même toi. Change ça.', kr: '~/missions/16/cadenas.txt se pou ou, men pèsonn pa gen dwa li l — ata ou menm. Chanje sa.' },
    [
      { fr: '`ls -l` montre les permissions ; `chmod` les modifie. Le propriétaire d\'un fichier peut toujours changer ses permissions.', kr: '`ls -l` montre pèmisyon yo; `chmod` chanje yo. Pwopriyetè yon fichye ka toujou chanje pèmisyon l.' },
      { fr: '`chmod u+r ~/missions/16/cadenas.txt` puis `cat`.', kr: '`chmod u+r ~/missions/16/cadenas.txt` epi `cat`.' },
    ],
    [{ path: dir('16') + '/cadenas.txt', content: flag(16) + '\n', mode: '000' }]);

  m('17', 4,
    { fr: 'Rendre un script exécutable', kr: 'Fè yon script ka egzekite' },
    { fr: 'Lance le script ~/missions/17/lancer.sh. Pour l\'instant, le système refuse de l\'exécuter.', kr: 'Lanse script ~/missions/17/lancer.sh la. Pou kounye a, sistèm nan refize egzekite l.' },
    [
      { fr: 'Un fichier ne s\'exécute que s\'il a la permission `x`. On lance un script du dossier courant avec `./nom`.', kr: 'Yon fichye egzekite sèlman si l gen pèmisyon `x`. Ou lanse yon script ki nan dosye kote w ye a ak `./non`.' },
      { fr: '`cd ~/missions/17`, `chmod +x lancer.sh`, puis `./lancer.sh`.', kr: '`cd ~/missions/17`, `chmod +x lancer.sh`, epi `./lancer.sh`.' },
    ],
    [{ path: dir('17') + '/lancer.sh', content: `#!/bin/bash\n# Script de la mission 17\necho "Le script fonctionne !"\necho "Code : ${flag(17)}"\n` }],
    { type: 'all', of: [
      { type: 'mode', path: dir('17') + '/lancer.sh', has: 'u+x' },
      { type: 'cmd', re: '^\\S*/lancer\\.sh(\\s|$)' },
      { type: 'output', re: flag(17).replace(/[{}]/g, '\\$&') },
    ] });

  m('18', 4,
    { fr: 'Les pouvoirs de root', kr: 'Pouvwa root' },
    { fr: 'Le drapeau est dans /root/drapeau.txt, un dossier réservé à l\'administrateur. Tu fais partie du groupe `sudo`…', kr: 'Drapo a nan /root/drapeau.txt, yon dosye ki rezève pou administratè a. Ou fè pati gwoup `sudo` a…' },
    [
      { fr: '`sudo COMMANDE` exécute une commande avec les droits de root.', kr: '`sudo KÒMAND` egzekite yon kòmand ak dwa root.' },
      { fr: '`sudo cat /root/drapeau.txt`', kr: '`sudo cat /root/drapeau.txt`' },
    ],
    [{ path: '/root/drapeau.txt', content: flag(18) + '\n', owner: 'root', mode: '600' }]);

  /* ---------------- Nivo 5 — Redireksyon ak rechèch ---------------- */
  m('19', 5,
    { fr: 'Garder le résultat', kr: 'Kenbe rezilta a' },
    { fr: 'Enregistre la liste du contenu de /etc dans le fichier ~/missions/19/resultat.txt.', kr: 'Anrejistre lis sa ki nan /etc nan fichye ~/missions/19/resultat.txt.' },
    [
      { fr: '`>` envoie la sortie d\'une commande dans un fichier au lieu de l\'écran.', kr: '`>` voye sa yon kòmand ekri a nan yon fichye olye sou ekran an.' },
      { fr: '`ls /etc > ~/missions/19/resultat.txt`', kr: '`ls /etc > ~/missions/19/resultat.txt`' },
    ],
    [{ path: dir('19'), dir: true }],
    { type: 'all', of: [
      { type: 'contains', path: dir('19') + '/resultat.txt', re: '^passwd$', flags: 'm' },
      { type: 'contains', path: dir('19') + '/resultat.txt', re: '^hostname$', flags: 'm' },
    ] });

  {
    const SIZE = 1033, REAL = 27;
    const r = U.rng(2020);
    const owners = ['root', 'www-data', 'etidyan', 'bandi'];
    const body = (first, size, rr) => {
      let s = first + '\n';
      while (s.length < size) s += U.hex(rr, 48) + '\n';
      return s.slice(0, size - 1) + '\n';
    };
    const setup = [{ path: '/var/cache', dir: true, owner: 'root' }];
    for (let i = 1; i <= 40; i++) {
      let owner = U.pick(r, owners), size = 200 + Math.floor(r() * 1800);
      if (i === 5 || i === 18 || i === 33) { size = SIZE; if (owner === 'bandi') owner = 'www-data'; } // leurres : bonne taille, mauvais propriétaire
      if (i === 9 || i === 22) owner = 'bandi';                                                         // leurres : bon propriétaire
      if (owner === 'bandi' && size === SIZE) size++;
      if (i === REAL) { owner = 'bandi'; size = SIZE; }
      const seed = 2100 + i;
      setup.push({
        path: `/var/cache/fichier-${String(i).padStart(2, '0')}.dat`, owner,
        gen: () => { const rr = U.rng(seed); return body(i === REAL ? flag(20) : fake(rr), size, rr); },
      });
    }
    m('20', 5,
      { fr: 'Le fichier de bandi', kr: 'Fichye bandi a' },
      { fr: '/var/cache contient 40 fichiers qui se ressemblent tous. Le vrai drapeau est dans celui qui appartient à l\'utilisateur `bandi` ET qui fait exactement 1033 octets.', kr: '/var/cache gen 40 fichye ki sanble youn ak lòt. Vrè drapo a nan sa ki pou itilizatè `bandi` a EPI ki fè egzakteman 1033 okte.' },
      [
        { fr: '`find` peut combiner plusieurs tests : `-user NOM` et `-size N` (ajoute `c` pour compter en octets).', kr: '`find` ka konbine plizyè tès: `-user NON` ak `-size N` (ajoute `c` pou konte an okte).' },
        { fr: '`find /var/cache -user bandi -size 1033c`, puis `head -n 1` sur le fichier trouvé.', kr: '`find /var/cache -user bandi -size 1033c`, apre sa `head -n 1` sou fichye li jwenn nan.' },
      ],
      setup, null, ['/var/cache']);
  }

  // Nom de code et icône de chaque mission
  const META = {
    '01': ['BOUSSOLE', 'compass'], '02': ['ETENDARD', 'flag'], '03': ['FANTOME', 'ghost'], '04': ['ESPACE', 'space'],
    '05': ['TIRET', 'dash'], '06': ['LABYRINTHE', 'search'], '07': ['CHANTIER', 'folder'], '08': ['DOUBLE', 'copy'],
    '09': ['BALAI', 'trash'], '10': ['AIGUILLE', 'lines'], '11': ['INTRUS', 'basket'], '12': ['COMPTEUR', 'hash'],
    '13': ['CODEX', 'code'], '14': ['LIGNE 137', 'list'], '15': ['VARIABLE', 'dollar'], '16': ['CADENAS', 'lock'],
    '17': ['DECOLLAGE', 'play'], '18': ['COURONNE', 'crown'], '19': ['CAPTURE', 'redirect'], '20': ['TRAQUE', 'target'],
  };
  missions.forEach((x) => { x.code = META[x.id][0]; x.icon = META[x.id][1]; });

  K.packs.push({
    id: 'baz',
    title: { fr: 'Les bases du terminal', kr: 'Baz tèminal la' },
    levels: [
      { fr: 'Navigation', kr: 'Navigasyon' },
      { fr: 'Gérer les fichiers', kr: 'Jere fichye' },
      { fr: 'Filtres et pipes', kr: 'Filtè ak pipe' },
      { fr: 'Permissions', kr: 'Pèmisyon' },
      { fr: 'Redirections et recherche', kr: 'Redireksyon ak rechèch' },
    ],
    missions,
  });
})(globalThis);
