/* TiShell — pak «avance»: 16 misyon sou script bash, dwa avanse ak jounal sistèm (nivo 12 a 14). */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;

  const fake = (r) => 'TISHELL{' + U.hex(r, 10) + '}';
  const SC = '~/missions/scripts', AC = '~/missions/acces', JO = '~/missions/journaux';
  const F = (value) => ({ type: 'flag', value: `TISHELL{${value}}` });
  const EQUIPE = { group: 'equipe', members: ['etidyan', 'bandi'] };

  const missions = [];
  function m(id, level, code, icon, title, goal, hints, check, setup, clean) {
    missions.push({ id, level, code, icon, title, goal, hints, check, setup: setup || [], clean: clean || [] });
  }

  /* ---------------- Nivo 12 — Script bash ---------------- */
  m('01', 1, 'SHEBANG', 'code',
    { fr: 'Ton premier script', kr: 'Premye script ou' },
    { fr: `Crée le script ${SC}/salut.sh : sa première ligne est \`#!/bin/bash\` et il affiche « Bonjour le monde ». Rends-le exécutable, puis lance-le.`,
      kr: `Kreye script ${SC}/salut.sh: premye liy li se \`#!/bin/bash\` e li afiche « Bonjour le monde ». Rann li egzekitab, epi lanse l.` },
    [
      { fr: `\`nano ${SC}/salut.sh\` ouvre l'éditeur. Deux lignes suffisent : \`#!/bin/bash\` puis \`echo "Bonjour le monde"\`.`, kr: `\`nano ${SC}/salut.sh\` louvri editè a. De liy sifi: \`#!/bin/bash\` epi \`echo "Bonjour le monde"\`.` },
      { fr: `\`chmod +x ${SC}/salut.sh\` puis \`${SC}/salut.sh\``, kr: `\`chmod +x ${SC}/salut.sh\` epi \`${SC}/salut.sh\`` },
    ],
    { type: 'all', of: [{ type: 'contains', path: SC + '/salut.sh', re: '^#!\\s*/bin/(ba)?sh' }, { type: 'mode', path: SC + '/salut.sh', has: 'u+x' },
      { type: 'cmd', re: 'salut\\.sh' }, { type: 'output', re: '^Bonjour le monde\\s*$' }] },
    [{ path: SC, dir: true }], [SC + '/salut.sh']);

  m('02', 1, 'PARAMETRE', 'dollar',
    { fr: 'Un script avec un argument', kr: 'Yon script ak yon agiman' },
    { fr: `Crée le script ${SC}/bonjour.sh qui affiche « Bonjour » suivi du premier argument qu'on lui donne. Lance-le avec l'argument Linux : il doit afficher « Bonjour Linux ».`,
      kr: `Kreye script ${SC}/bonjour.sh ki afiche « Bonjour » ak premye agiman yo ba li a dèyè l. Lanse l ak agiman Linux: li dwe afiche « Bonjour Linux ».` },
    [
      { fr: 'Dans un script, `$1` est le premier argument, `$2` le deuxième, `$#` leur nombre.', kr: 'Nan yon script, `$1` se premye agiman an, `$2` dezyèm nan, `$#` kantite yo.' },
      { fr: `Le script : \`echo "Bonjour $1"\`. Puis : \`bash ${SC}/bonjour.sh Linux\``, kr: `Script la: \`echo "Bonjour $1"\`. Epi: \`bash ${SC}/bonjour.sh Linux\`` },
    ],
    { type: 'all', of: [{ type: 'contains', path: SC + '/bonjour.sh', re: '\\$\\{?[1@*]' }, { type: 'cmd', re: 'bonjour\\.sh\\s+Linux' }, { type: 'output', re: '^Bonjour Linux\\s*$' }] },
    [{ path: SC, dir: true }], [SC + '/bonjour.sh']);

  m('03', 1, 'AIGUILLAGE', 'redirect',
    { fr: 'Décider avec if', kr: 'Deside ak if' },
    { fr: `Crée le script ${SC}/verif.sh : il reçoit un chemin en argument et affiche « existe » si ce fichier existe, « absent » sinon. Lance-le sur /etc/fantome.`,
      kr: `Kreye script ${SC}/verif.sh: li resevwa yon chemen kòm agiman e li afiche « existe » si fichye sa a egziste, « absent » sinon. Lanse l sou /etc/fantome.` },
    [
      { fr: '`if [ -e "$1" ]; then … else … fi` — les espaces autour des crochets sont obligatoires. `man test` liste les conditions.', kr: '`if [ -e "$1" ]; then … else … fi` — espas bò kwochè yo obligatwa. `man test` bay lis kondisyon yo.' },
      { fr: `\`if [ -e "$1" ]; then echo existe; else echo absent; fi\` dans le script, puis \`bash ${SC}/verif.sh /etc/fantome\``, kr: `\`if [ -e "$1" ]; then echo existe; else echo absent; fi\` nan script la, epi \`bash ${SC}/verif.sh /etc/fantome\`` },
    ],
    { type: 'all', of: [{ type: 'contains', path: SC + '/verif.sh', re: '\\bif\\b[\\s\\S]*existe[\\s\\S]*\\bfi\\b' }, { type: 'cmd', re: 'verif\\.sh\\s+/etc/fantome' }, { type: 'output', re: '^absent\\s*$' }] },
    [{ path: SC, dir: true }], [SC + '/verif.sh']);

  m('04', 1, 'CINQ DOSSIERS', 'folder',
    { fr: 'Répéter avec for', kr: 'Repete ak for' },
    { fr: `Avec une boucle \`for\`, crée cinq dossiers dans ${SC}/projets : p1, p2, p3, p4 et p5.`,
      kr: `Ak yon bouk \`for\`, kreye senk dosye nan ${SC}/projets: p1, p2, p3, p4 ak p5.` },
    [
      { fr: '`for i in 1 2 3; do COMMANDE; done` répète la commande ; `$i` vaut 1, puis 2, puis 3. `{1..5}` écrit la liste à ta place.', kr: '`for i in 1 2 3; do KÒMAND; done` repete kòmand lan; `$i` vo 1, apre 2, apre 3. `{1..5}` ekri lis la pou ou.' },
      { fr: `\`for i in {1..5}; do mkdir ${SC}/projets/p$i; done\``, kr: `\`for i in {1..5}; do mkdir ${SC}/projets/p$i; done\`` },
    ],
    { type: 'all', of: [1, 2, 3, 4, 5].map((i) => ({ type: 'exists', path: `${SC}/projets/p${i}`, kind: 'dir' })).concat([{ type: 'cmd', re: '\\bfor\\b|\\.sh\\b' }]) },
    [{ path: SC + '/projets', dir: true }], [1, 2, 3, 4, 5].map((i) => `${SC}/projets/p${i}`));

  m('05', 1, 'LIGNE A LIGNE', 'lines',
    { fr: 'Lire un fichier ligne par ligne', kr: 'Li yon fichye liy pa liy' },
    { fr: `Le fichier ${SC}/serveurs.txt contient un nom de serveur par ligne. Avec une boucle \`while read\`, crée ${SC}/rapport.txt où chaque ligne devient « serveur: NOM ».`,
      kr: `Fichye ${SC}/serveurs.txt gen yon non sèvè sou chak liy. Ak yon bouk \`while read\`, kreye ${SC}/rapport.txt kote chak liy vin « serveur: NON ».` },
    [
      { fr: '`while read nom; do …; done < fichier` lit le fichier ; à chaque tour, `$nom` contient une ligne. `> sortie` après `done` enregistre tout ce que la boucle affiche.', kr: '`while read non; do …; done < fichye` li fichye a; nan chak tou, `$non` gen yon liy. `> sòti` apre `done` anrejistre tout sa bouk la afiche.' },
      { fr: `\`while read nom; do echo "serveur: $nom"; done < ${SC}/serveurs.txt > ${SC}/rapport.txt\``, kr: `\`while read non; do echo "serveur: $non"; done < ${SC}/serveurs.txt > ${SC}/rapport.txt\`` },
    ],
    { type: 'all', of: [{ type: 'contains', path: SC + '/rapport.txt', re: '^serveur: web01\\nserveur: web02\\nserveur: bd01\\nserveur: mail01\\n?$' }, { type: 'cmd', re: '\\bwhile\\b|\\.sh\\b' }] },
    [{ path: SC + '/serveurs.txt', content: 'web01\nweb02\nbd01\nmail01\n' }], [SC + '/rapport.txt']);

  m('06', 1, 'INTERRUPTEUR', 'power',
    { fr: 'Plusieurs choix avec case', kr: 'Plizyè chwa ak case' },
    { fr: `Crée le script ${SC}/service.sh avec un \`case\` : l'argument start affiche « ON », stop affiche « OFF », tout le reste affiche « usage ». Lance-le avec stop.`,
      kr: `Kreye script ${SC}/service.sh ak yon \`case\`: agiman start afiche « ON », stop afiche « OFF », tout rès la afiche « usage ». Lanse l ak stop.` },
    [
      { fr: '`case "$1" in start) … ;; stop) … ;; *) … ;; esac` — chaque choix finit par `;;`, et `*` attrape tout le reste.', kr: '`case "$1" in start) … ;; stop) … ;; *) … ;; esac` — chak chwa fini ak `;;`, e `*` pran tout rès la.' },
      { fr: `\`case "$1" in start) echo ON ;; stop) echo OFF ;; *) echo usage ;; esac\` dans le script, puis \`bash ${SC}/service.sh stop\``, kr: `\`case "$1" in start) echo ON ;; stop) echo OFF ;; *) echo usage ;; esac\` nan script la, epi \`bash ${SC}/service.sh stop\`` },
    ],
    { type: 'all', of: [{ type: 'contains', path: SC + '/service.sh', re: '\\bcase\\b[\\s\\S]*ON[\\s\\S]*usage[\\s\\S]*\\besac\\b' }, { type: 'cmd', re: 'service\\.sh\\s+stop' }, { type: 'output', re: '^OFF\\s*$' }] },
    [{ path: SC, dir: true }], [SC + '/service.sh']);

  /* ---------------- Nivo 13 — Dwa avanse ---------------- */
  m('07', 2, 'INVITE', 'userplus',
    { fr: 'Un droit pour une seule personne', kr: 'Yon dwa pou yon sèl moun' },
    { fr: `Le fichier ${AC}/dossier.txt est privé (rw-------) et doit le rester. Donne quand même à bandi le droit de le lire, et seulement de le lire, avec une ACL.`,
      kr: `Fichye ${AC}/dossier.txt prive (rw-------) e li dwe rete konsa. Bay bandi dwa li l kanmenm, e sèlman li l, ak yon ACL.` },
    [
      { fr: '`setfacl -m u:NOM:DROITS fichier` ajoute un droit pour une personne précise. `getfacl fichier` montre le résultat ; `ls -l` affiche alors un `+`.', kr: '`setfacl -m u:NON:DWA fichye` ajoute yon dwa pou yon moun presi. `getfacl fichye` montre rezilta a; `ls -l` afiche yon `+` lè sa a.' },
      { fr: `\`setfacl -m u:bandi:r ${AC}/dossier.txt\``, kr: `\`setfacl -m u:bandi:r ${AC}/dossier.txt\`` },
    ],
    { type: 'all', of: [{ type: 'acl', path: AC + '/dossier.txt', user: 'bandi', perm: 'r' }, { type: 'mode', path: AC + '/dossier.txt', mode: '600' }] },
    [{ path: AC + '/dossier.txt', content: 'Dossier confidentiel.\n', mode: '600' }], [AC + '/dossier.txt']);

  m('08', 2, 'DEUX CLES', 'users',
    { fr: 'Un droit pour un groupe en plus', kr: 'Yon dwa pou yon gwoup anplis' },
    { fr: `${AC}/planning.txt appartient au groupe etidyan. Sans changer son groupe, donne au groupe equipe le droit de le lire et de le modifier.`,
      kr: `${AC}/planning.txt se pou gwoup etidyan. San chanje gwoup li, bay gwoup equipe dwa li l ak modifye l.` },
    [
      { fr: 'Pour un groupe, l\'entrée commence par `g:` au lieu de `u:`.', kr: 'Pou yon gwoup, antre a kòmanse ak `g:` olye `u:`.' },
      { fr: `\`setfacl -m g:equipe:rw ${AC}/planning.txt\``, kr: `\`setfacl -m g:equipe:rw ${AC}/planning.txt\`` },
    ],
    { type: 'all', of: [{ type: 'acl', path: AC + '/planning.txt', group: 'equipe', perm: 'rw' }, { type: 'owner', path: AC + '/planning.txt', group: 'etidyan' }] },
    [EQUIPE, { path: AC + '/planning.txt', content: 'Lundi : réunion.\n', mode: '640' }], [AC + '/planning.txt']);

  m('09', 2, 'HERITAGE', 'link',
    { fr: 'Un dossier qui transmet son groupe', kr: 'Yon dosye ki bay gwoup li' },
    { fr: `Prépare ${AC}/partage pour l'équipe : groupe equipe, droits rwxrws--- (2770). Grâce au bit SGID, chaque fichier créé dedans appartiendra au groupe equipe.`,
      kr: `Prepare ${AC}/partage pou ekip la: gwoup equipe, dwa rwxrws--- (2770). Gras a bit SGID la, chak fichye ki kreye ladan l ap pou gwoup equipe.` },
    [
      { fr: 'Le chiffre 2 devant les droits (ou `chmod g+s`) pose le SGID. Vérifie ensuite : `touch` un fichier dedans et regarde son groupe.', kr: 'Chif 2 devan dwa yo (oswa `chmod g+s`) mete SGID la. Verifye apre: `touch` yon fichye ladan l epi gade gwoup li.' },
      { fr: `\`chgrp equipe ${AC}/partage\` puis \`chmod 2770 ${AC}/partage\``, kr: `\`chgrp equipe ${AC}/partage\` epi \`chmod 2770 ${AC}/partage\`` },
    ],
    { type: 'all', of: [{ type: 'mode', path: AC + '/partage', mode: '2770' }, { type: 'owner', path: AC + '/partage', group: 'equipe' }] },
    [EQUIPE, { path: AC + '/partage', dir: true, mode: '755' }]);

  m('10', 2, 'PRIVILEGE', 'key',
    { fr: 'Trouver un programme SUID', kr: 'Jwenn yon pwogram SUID' },
    { fr: 'Un programme SUID s\'exécute avec les droits de son propriétaire : un administrateur doit savoir où ils sont. Parmi les fichiers de /opt/outils, un seul porte le bit SUID. Le drapeau est dedans.',
      kr: 'Yon pwogram SUID egzekite ak dwa pwopriyetè li: yon administratè dwe konnen kote yo ye. Pami fichye ki nan /opt/outils, yon sèl gen bit SUID la. Drapo a ladan l.' },
    [
      { fr: 'Dans `ls -l`, le SUID se voit au `s` à la place du `x` du propriétaire : `rwsr-xr-x`. En octal, c\'est le 4 devant : 4755.', kr: 'Nan `ls -l`, SUID la parèt ak yon `s` nan plas `x` pwopriyetè a: `rwsr-xr-x`. An oktal, se 4 ki devan an: 4755.' },
      { fr: '`find /opt/outils -perm -4000` puis `cat` sur le fichier trouvé.', kr: '`find /opt/outils -perm -4000` epi `cat` sou fichye ou jwenn nan.' },
    ],
    F('suid_' + U.hex(U.rng(15010), 6)),
    [{ path: '/opt/outils/sauvegarde', content: '#!/bin/bash\n# ' + fake(U.rng(15011)) + '\n', mode: '755', owner: 'root' },
      { path: '/opt/outils/nettoyage', content: '#!/bin/bash\n# TISHELL{suid_' + U.hex(U.rng(15010), 6) + '}\n', mode: '4755', owner: 'root' },
      { path: '/opt/outils/rapport', content: '#!/bin/bash\n# ' + fake(U.rng(15012)) + '\n', mode: '2755', owner: 'root' },
      { path: '/opt/outils/verifie', content: '#!/bin/bash\n# ' + fake(U.rng(15013)) + '\n', mode: '750', owner: 'root' }]);

  m('11', 2, 'DELEGATION', 'crown',
    { fr: 'Un sudo limité à une commande', kr: 'Yon sudo limite a yon sèl kòmand' },
    { fr: 'bandi doit pouvoir redémarrer les services, et rien d\'autre. Autorise-le à lancer /usr/bin/systemctl avec sudo, sans lui donner tous les droits.',
      kr: 'bandi dwe ka redemare sèvis yo, e anyen ankò. Otorize l lanse /usr/bin/systemctl ak sudo, san ba li tout dwa yo.' },
    [
      { fr: 'Une règle sudoers : `QUI ALL=(ALL) COMMANDE`. On l\'écrit avec `sudo visudo`, ou dans un fichier de /etc/sudoers.d/. `man visudo` donne des exemples.', kr: 'Yon règ sudoers: `KIYÈS ALL=(ALL) KÒMAND`. Ou ekri l ak `sudo visudo`, oswa nan yon fichye nan /etc/sudoers.d/. `man visudo` bay egzanp.' },
      { fr: '`echo "bandi ALL=(ALL) /usr/bin/systemctl" | sudo tee /etc/sudoers.d/bandi`', kr: '`echo "bandi ALL=(ALL) /usr/bin/systemctl" | sudo tee /etc/sudoers.d/bandi`' },
    ],
    { type: 'all', of: [{ type: 'sudo', user: 'bandi', cmd: 'systemctl' }, { type: 'sudo', user: 'bandi', cmd: 'cat', allowed: false }, { type: 'sudo', user: 'bandi', cmd: 'bash', allowed: false }, { type: 'sudo', user: 'etidyan', cmd: 'cat' }] },
    [], ['/etc/sudoers.d/bandi']);

  m('12', 2, 'ECHEANCE', 'clock',
    { fr: 'Un mot de passe qui expire', kr: 'Yon modpas ki ekspire' },
    { fr: 'La règle de l\'entreprise : un mot de passe ne dure pas plus de 90 jours. Applique-la au compte bandi.',
      kr: 'Règ antrepriz la: yon modpas pa dire plis pase 90 jou. Aplike l sou kont bandi a.' },
    [
      { fr: '`chage -l NOM` montre les réglages d\'un compte ; `chage -M JOURS NOM` fixe la durée maximale. Il faut sudo.', kr: '`chage -l NON` montre reglaj yon kont; `chage -M JOU NON` fikse dire maksimòm nan. Fòk gen sudo.' },
      { fr: '`sudo chage -M 90 bandi`', kr: '`sudo chage -M 90 bandi`' },
    ],
    { type: 'contains', path: '/etc/shadow', re: '^bandi:[^:]*:\\d*:\\d*:90:', flags: 'm' });

  /* ---------------- Nivo 14 — Jounal sistèm ---------------- */
  const IPS = ['198.51.100.23', '203.0.113.77', '198.51.100.23', '192.0.2.14', '198.51.100.23', '203.0.113.77', '198.51.100.23', '192.0.2.14', '198.51.100.23', '203.0.113.77', '198.51.100.23'];
  const authCopy = IPS.map((ip, k) => {
    const min = 11 + k * 7;
    const t = `Nov 12 0${3 + Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}:${String((k * 13) % 60).padStart(2, '0')} tishell sshd[${2210 + k * 3}]: `;
    return k === 3 ? t + `Accepted password for etidyan from 192.168.1.20 port ${50100 + k} ssh2\n` : t + `Failed password for ${k % 3 ? 'root' : 'invalid user admin'} from ${ip} port ${40100 + k * 9} ssh2\n`;
  }).join('');

  m('13', 3, 'ASSAILLANT', 'radar',
    { fr: 'Qui force la porte ?', kr: 'Kiyès k ap fòse pòt la?' },
    { fr: `${JO}/auth.log est une copie du journal des connexions. Trouve l'adresse IP qui a le plus de « Failed password ». Drapeau : TISHELL{adresse}.`,
      kr: `${JO}/auth.log se yon kopi jounal koneksyon yo. Jwenn adrès IP ki gen plis « Failed password ». Drapo: TISHELL{adrès}.` },
    [
      { fr: '`grep "Failed password"` garde les lignes utiles. L\'adresse est le mot qui suit « from » : `awk` peut l\'extraire, puis `sort | uniq -c` compte.', kr: '`grep "Failed password"` kenbe liy ki itil yo. Adrès la se mo ki vin apre « from »: `awk` ka rale l, epi `sort | uniq -c` konte.' },
      { fr: `\`grep "Failed password" ${JO}/auth.log | grep -o "from [0-9.]*" | sort | uniq -c | sort -n\``, kr: `\`grep "Failed password" ${JO}/auth.log | grep -o "from [0-9.]*" | sort | uniq -c | sort -n\`` },
    ],
    F('198.51.100.23'),
    [{ path: JO + '/auth.log', content: authCopy }]);

  m('14', 3, 'PRESENCE', 'eye',
    { fr: 'Qui est connecté ?', kr: 'Kiyès ki konekte?' },
    { fr: 'Tu n\'es pas seul sur la machine : bandi est connecté lui aussi. Depuis quelle adresse IP ? Drapeau : TISHELL{adresse}.',
      kr: 'Ou pa poukont ou sou machin nan: bandi konekte tou. Depi ki adrès IP? Drapo: TISHELL{adrès}.' },
    [
      { fr: '`who` et `w` montrent les sessions ouvertes ; `last` montre aussi les anciennes.', kr: '`who` ak `w` montre sesyon ki louvri yo; `last` montre ansyen yo tou.' },
      { fr: '`who` : l\'adresse est entre parenthèses au bout de la ligne de bandi.', kr: '`who`: adrès la nan parantèz nan bout liy bandi a.' },
    ],
    F('192.168.1.37'));

  m('15', 3, 'TEMOIN', 'search',
    { fr: 'Interroger le journal d\'un service', kr: 'Kesyone jounal yon sèvis' },
    { fr: 'Le journal du service ssh garde la trace de chaque connexion. Quel est le numéro de processus (entre crochets) du sshd qui a accepté la connexion de bandi ? Drapeau : TISHELL{numéro}.',
      kr: 'Jounal sèvis ssh la kenbe tras chak koneksyon. Ki nimewo pwosesis (nan kwochè) sshd ki te aksepte koneksyon bandi a? Drapo: TISHELL{nimewo}.' },
    [
      { fr: '`journalctl -u SERVICE` n\'affiche que les messages d\'un service. Ajoute `| grep` pour garder les lignes « Accepted ».', kr: '`journalctl -u SÈVIS` afiche sèlman mesaj yon sèvis. Ajoute `| grep` pou kenbe liy « Accepted » yo.' },
      { fr: '`journalctl -u ssh | grep "Accepted password for bandi"` : le numéro est dans `sshd[…]`.', kr: '`journalctl -u ssh | grep "Accepted password for bandi"`: nimewo a nan `sshd[…]`.' },
    ],
    F('1002'));

  m('16', 3, 'ROTATION', 'swap',
    { fr: 'Faire tourner les journaux', kr: 'Fè jounal yo vire' },
    { fr: 'Un journal qui grossit sans fin remplit le disque. Force une rotation maintenant avec la configuration /etc/logrotate.conf : /var/log/syslog.1 doit apparaître.',
      kr: 'Yon jounal ki gwosi san rete ap plen disk la. Fòse yon wotasyon kounye a ak konfigirasyon /etc/logrotate.conf: /var/log/syslog.1 dwe parèt.' },
    [
      { fr: 'Sans option, `logrotate` ne fait rien si la semaine n\'est pas écoulée. `-d` montre ce qu\'il ferait, `-f` force. Il faut sudo.', kr: 'San opsyon, `logrotate` pa fè anyen si semèn nan poko fini. `-d` montre sa li t ap fè, `-f` fòse. Fòk gen sudo.' },
      { fr: '`sudo logrotate -f /etc/logrotate.conf` puis `ls /var/log`', kr: '`sudo logrotate -f /etc/logrotate.conf` epi `ls /var/log`' },
    ],
    { type: 'exists', path: '/var/log/syslog.1', kind: 'file' });

  K.packs.push({
    id: 'avance',
    title: { fr: 'Scripts, droits avancés et journaux', kr: 'Script, dwa avanse ak jounal' },
    levelBase: 11,
    levels: [
      { fr: 'Scripts bash', kr: 'Script bash' },
      { fr: 'Droits avancés', kr: 'Dwa avanse' },
      { fr: 'Journaux système', kr: 'Jounal sistèm' },
    ],
    missions,
  });
})(globalThis);
