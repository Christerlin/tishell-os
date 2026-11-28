/* TiShell — pak «admin»: 25 misyon sou dwa, gwoup, itilizatè, pwosesis ak zouti avanse (nivo 8 a 11). */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;

  const flag = (n) => 'TISHELL{' + U.hex(U.rng(12000 + n * 53), 10) + '}';
  const fake = (r) => 'TISHELL{' + U.hex(r, 10) + '}';
  const DR = '~/missions/droits', OU = '~/missions/outils';
  const F = (value) => ({ type: 'flag', value: `TISHELL{${value}}` });
  // Le groupe « equipe » (etidyan et bandi en font partie) sert à plusieurs missions
  const EQUIPE = { group: 'equipe', members: ['etidyan', 'bandi'] };

  const missions = [];
  function m(id, level, code, icon, title, goal, hints, check, setup, clean) {
    missions.push({ id, level, code, icon, title, goal, hints, check, setup: setup || [], clean: clean || [] });
  }

  /* ---------------- Nivo 8 — Dwa ak gwoup ---------------- */
  m('01', 1, 'OCTAL', 'hash',
    { fr: 'Lire les droits en chiffres', kr: 'Li dwa yo an chif' },
    { fr: `Regarde les droits du fichier ${DR}/rapport.txt et traduis-les en octal (r=4, w=2, x=1, un chiffre pour le propriétaire, un pour le groupe, un pour les autres). Drapeau : TISHELL{nombre}, par exemple TISHELL{755}.`,
      kr: `Gade dwa fichye ${DR}/rapport.txt la epi tradui yo an oktal (r=4, w=2, x=1, yon chif pou pwopriyetè a, youn pou gwoup la, youn pou lòt moun). Drapo: TISHELL{chif}, pa egzanp TISHELL{755}.` },
    [
      { fr: '`ls -l` affiche les droits sous la forme `rw-r-----` : trois lettres par catégorie.', kr: '`ls -l` montre dwa yo konsa `rw-r-----`: twa lèt pou chak kategori.' },
      { fr: '`rw-` = 4+2 = 6, `r--` = 4, `---` = 0. Tu peux vérifier avec `stat`.', kr: '`rw-` = 4+2 = 6, `r--` = 4, `---` = 0. Ou ka verifye ak `stat`.' },
    ],
    F('640'),
    [{ path: DR + '/rapport.txt', content: 'Rapport du mois : tout va bien.\n', mode: '640' }], [DR + '/rapport.txt']);

  m('02', 1, 'TROIS CHIFFRES', 'play',
    { fr: 'Régler les droits en octal', kr: 'Regle dwa yo an oktal' },
    { fr: `Donne au script ${DR}/outil.sh exactement ces droits : tout pour toi, lecture et exécution pour le groupe, rien pour les autres (rwxr-x---).`,
      kr: `Bay script ${DR}/outil.sh egzakteman dwa sa yo: tout pou ou, lekti ak egzekisyon pou gwoup la, anyen pou lòt moun (rwxr-x---).` },
    [
      { fr: 'rwx = 7, r-x = 5, --- = 0.', kr: 'rwx = 7, r-x = 5, --- = 0.' },
      { fr: `\`chmod 750 ${DR}/outil.sh\``, kr: `\`chmod 750 ${DR}/outil.sh\`` },
    ],
    { type: 'mode', path: DR + '/outil.sh', mode: '750' },
    [{ path: DR + '/outil.sh', content: '#!/bin/bash\necho "Outil prêt."\n', mode: '644' }], [DR + '/outil.sh']);

  m('03', 1, 'PARTAGE', 'users',
    { fr: 'Ouvrir un fichier à son groupe', kr: 'Louvri yon fichye pou gwoup ou' },
    { fr: `${DR}/notes.txt n'est lisible que par toi (rw-------). Autorise ton groupe à le lire, sans rien donner aux autres et sans toucher à tes propres droits.`,
      kr: `Se ou sèl ki ka li ${DR}/notes.txt (rw-------). Bay gwoup ou dwa li l, san bay lòt moun anyen e san manyen dwa pa w.` },
    [
      { fr: 'En mode symbolique : u (toi), g (groupe), o (autres), puis + ou -, puis r, w, x.', kr: 'Nan mòd senbolik: u (ou), g (gwoup), o (lòt moun), apre sa + oswa -, apre sa r, w, x.' },
      { fr: `\`chmod g+r ${DR}/notes.txt\` (ou \`chmod 640\`).`, kr: `\`chmod g+r ${DR}/notes.txt\` (oswa \`chmod 640\`).` },
    ],
    { type: 'mode', path: DR + '/notes.txt', mode: '640' },
    [{ path: DR + '/notes.txt', content: 'Notes de cours à partager avec le groupe.\n', mode: '600' }], [DR + '/notes.txt']);

  m('04', 1, 'COFFRE', 'lock',
    { fr: 'Un dossier rien que pour soi', kr: 'Yon dosye pou ou sèl' },
    { fr: `Tout le monde peut entrer dans le dossier ${DR}/coffre. Fais en sorte que toi seul puisses y entrer, le lire et y écrire.`,
      kr: `Tout moun ka antre nan dosye ${DR}/coffre. Fè se ou sèl ki ka antre ladan l, li l epi ekri ladan l.` },
    [
      { fr: 'Sur un dossier, r permet de lister, w de créer ou supprimer, x d\'y entrer.', kr: 'Sou yon dosye, r pèmèt bay lis, w pèmèt kreye oswa efase, x pèmèt antre ladan l.' },
      { fr: `\`chmod 700 ${DR}/coffre\` (ou \`chmod go-rwx\`).`, kr: `\`chmod 700 ${DR}/coffre\` (oswa \`chmod go-rwx\`).` },
    ],
    { type: 'mode', path: DR + '/coffre', mode: '700' },
    [{ path: DR + '/coffre', dir: true, mode: '755' }, { path: DR + '/coffre/bijoux.txt', content: 'Collier, bague, montre.\n' }], [DR + '/coffre']);

  m('05', 1, 'EQUIPE', 'shield',
    { fr: 'Confier un fichier à un groupe', kr: 'Bay yon gwoup yon fichye' },
    { fr: `Tu fais partie du groupe \`equipe\` (vérifie avec \`groups\`). Fais de ${DR}/projet.txt un fichier de l'équipe : son groupe doit être \`equipe\`, et le propriétaire comme le groupe doivent pouvoir le lire et le modifier (rw-rw----).`,
      kr: `Ou fè pati gwoup \`equipe\` (verifye ak \`groups\`). Fè ${DR}/projet.txt tounen yon fichye ekip la: gwoup li dwe \`equipe\`, epi pwopriyetè a ak gwoup la dwe ka li l ak chanje l (rw-rw----).` },
    [
      { fr: '`chgrp GROUPE FICHIER` change le groupe d\'un fichier. Tu peux le faire sans sudo si tu es propriétaire et membre du groupe.', kr: '`chgrp GWOUP FICHYE` chanje gwoup yon fichye. Ou ka fè l san sudo si w se pwopriyetè a epi w manm gwoup la.' },
      { fr: `\`chgrp equipe ${DR}/projet.txt\` puis \`chmod 660 ${DR}/projet.txt\`.`, kr: `\`chgrp equipe ${DR}/projet.txt\` epi \`chmod 660 ${DR}/projet.txt\`.` },
    ],
    { type: 'all', of: [{ type: 'owner', path: DR + '/projet.txt', group: 'equipe' }, { type: 'mode', path: DR + '/projet.txt', mode: '660' }] },
    [EQUIPE, { path: DR + '/projet.txt', content: 'Plan du projet : à compléter par toute l\'équipe.\n', mode: '600' }], [DR + '/projet.txt']);

  m('06', 1, 'MASQUE', 'mask',
    { fr: 'Les droits par défaut', kr: 'Dwa pa defo yo' },
    { fr: `Quand tu crées un fichier, il naît avec les droits rw-r--r-- : c'est le umask (022) qui en décide. Règle le umask pour que tes nouveaux fichiers soient privés, puis crée ${DR}/secret.txt : il doit naître en rw-------.`,
      kr: `Lè w kreye yon fichye, li fèt ak dwa rw-r--r--: se umask la (022) ki deside sa. Regle umask la pou nouvo fichye w yo prive, epi kreye ${DR}/secret.txt: li dwe fèt ak rw-------.` },
    [
      { fr: 'Le umask indique les droits à RETIRER. Pour enlever tout au groupe et aux autres, il faut 077.', kr: 'umask la di ki dwa pou RETIRE. Pou retire tout bagay sou gwoup la ak lòt moun, se 077.' },
      { fr: `\`umask 077\` puis \`touch ${DR}/secret.txt\` et \`ls -l\` pour vérifier.`, kr: `\`umask 077\` epi \`touch ${DR}/secret.txt\` ak \`ls -l\` pou verifye.` },
    ],
    { type: 'all', of: [{ type: 'exists', path: DR + '/secret.txt', kind: 'file' }, { type: 'mode', path: DR + '/secret.txt', mode: '600' }] },
    [{ path: DR, dir: true }], [DR + '/secret.txt']);

  m('07', 1, 'COLLANT', 'tack',
    { fr: 'Le dossier commun', kr: 'Dosye tout moun nan' },
    { fr: `${DR}/commun doit devenir un dossier partagé comme /tmp : tout le monde peut y créer des fichiers, mais chacun ne peut supprimer que les siens. C'est le rôle du « sticky bit ». Droits attendus : rwxrwxrwt.`,
      kr: `${DR}/commun dwe vin yon dosye pataje tankou /tmp: tout moun ka kreye fichye ladan l, men chak moun ka efase sèlman pa l. Se wòl «sticky bit» la. Dwa nou vle: rwxrwxrwt.` },
    [
      { fr: 'Regarde `ls -ld /tmp` : le `t` final est le sticky bit. En octal, il s\'écrit avec un 4e chiffre devant : 1.', kr: 'Gade `ls -ld /tmp`: `t` ki nan fen an se sticky bit la. An oktal, li ekri ak yon 4yèm chif devan: 1.' },
      { fr: `\`chmod 1777 ${DR}/commun\` (ou \`chmod a+rwx,+t\`).`, kr: `\`chmod 1777 ${DR}/commun\` (oswa \`chmod a+rwx,+t\`).` },
    ],
    { type: 'mode', path: DR + '/commun', mode: '1777' },
    [{ path: DR + '/commun', dir: true, mode: '755' }], [DR + '/commun']);

  m('08', 1, 'RESTITUTION', 'key',
    { fr: 'Changer de propriétaire', kr: 'Chanje pwopriyetè' },
    { fr: `Le fichier ${DR}/recu.txt est dans ton dossier, mais il appartient à root : tu ne peux pas le modifier. Deviens-en le propriétaire.`,
      kr: `Fichye ${DR}/recu.txt nan dosye w, men se pou root li ye: ou pa ka chanje l. Vin pwopriyetè l.` },
    [
      { fr: '`chown UTILISATEUR FICHIER` change le propriétaire. Seul root peut donner un fichier : il faut `sudo`.', kr: '`chown ITILIZATÈ FICHYE` chanje pwopriyetè a. Se root sèlman ki ka bay yon fichye: fòk ou sèvi ak `sudo`.' },
      { fr: `\`sudo chown etidyan ${DR}/recu.txt\``, kr: `\`sudo chown etidyan ${DR}/recu.txt\`` },
    ],
    { type: 'owner', path: DR + '/recu.txt', user: 'etidyan' },
    [{ path: DR + '/recu.txt', content: 'Reçu n° 2041 — payé.\n', owner: 'root', mode: '644' }], [DR + '/recu.txt']);

  {
    const r = U.rng(1209);
    const owners = [['root', 'root', '644'], ['www-data', 'www-data', '644'], ['bandi', 'bandi', '600'], ['root', 'sudo', '640'], ['etidyan', 'etidyan', '644'], ['bandi', 'bandi', '644']];
    const setup = [EQUIPE, { path: '/srv/depot', dir: true, owner: 'root', mode: '755' }];
    for (let i = 1; i <= 12; i++) {
      const real = i === 8, o = real ? ['bandi', 'equipe', '640'] : owners[Math.floor(r() * owners.length)];
      const content = (real ? flag(9) : fake(r)) + '\n';
      setup.push({ path: `/srv/depot/doc-${String(i).padStart(2, '0')}.txt`, owner: o[0], grp: o[1], mode: o[2], content });
    }
    m('09', 1, 'FOUILLE', 'search',
      { fr: 'Le fichier du groupe', kr: 'Fichye gwoup la' },
      { fr: 'Le dossier /srv/depot contient 12 fichiers aux propriétaires et groupes variés. Un seul appartient au groupe `equipe` : comme tu en es membre, tu as le droit de le lire. Le drapeau est dedans.',
        kr: 'Dosye /srv/depot gen 12 fichye ak divès pwopriyetè ak gwoup. Yon sèl ladan yo se pou gwoup `equipe`: kòm ou manm li, ou gen dwa li l. Drapo a ladan l.' },
      [
        { fr: '`ls -l` montre le groupe dans la 4e colonne ; `find` sait filtrer avec `-group`.', kr: '`ls -l` montre gwoup la nan 4yèm kolòn nan; `find` ka filtre ak `-group`.' },
        { fr: '`find /srv/depot -group equipe`, puis `cat` sur le fichier trouvé.', kr: '`find /srv/depot -group equipe`, epi `cat` sou fichye li jwenn nan.' },
      ],
      { type: 'flag', value: flag(9) }, setup, ['/srv/depot']);
  }

  /* ---------------- Nivo 9 — Itilizatè ak gwoup ---------------- */
  m('10', 2, 'RECRUE', 'userplus',
    { fr: 'Créer un compte', kr: 'Kreye yon kont' },
    { fr: 'Une nouvelle étudiante arrive. Crée le compte `ana`, avec son dossier personnel /home/ana.', kr: 'Gen yon nouvo etidyan ki rive. Kreye kont `ana`, ak dosye pèsonèl li /home/ana.' },
    [
      { fr: '`useradd` crée un compte ; l\'option `-m` crée aussi le dossier personnel. Il faut être root.', kr: '`useradd` kreye yon kont; opsyon `-m` kreye dosye pèsonèl la tou. Fòk ou root.' },
      { fr: '`sudo useradd -m ana` (ou `sudo adduser ana`), puis `id ana` et `tail -1 /etc/passwd`.', kr: '`sudo useradd -m ana` (oswa `sudo adduser ana`), epi `id ana` ak `tail -1 /etc/passwd`.' },
    ],
    { type: 'all', of: [{ type: 'user', name: 'ana' }, { type: 'exists', path: '/home/ana', kind: 'dir' }] });

  m('11', 2, 'CLUB', 'book',
    { fr: 'Créer un groupe', kr: 'Kreye yon gwoup' },
    { fr: 'Crée le groupe `etudiants`.', kr: 'Kreye gwoup `etudiants`.' },
    [
      { fr: '`groupadd NOM` crée un groupe ; il apparaît à la fin de /etc/group.', kr: '`groupadd NON` kreye yon gwoup; li parèt nan fen /etc/group.' },
      { fr: '`sudo groupadd etudiants`, puis `tail -1 /etc/group`.', kr: '`sudo groupadd etudiants`, epi `tail -1 /etc/group`.' },
    ],
    { type: 'group', name: 'etudiants' });

  m('12', 2, 'ADHESION', 'tag',
    { fr: 'Ajouter quelqu\'un à un groupe', kr: 'Ajoute yon moun nan yon gwoup' },
    { fr: 'Fais entrer `ana` dans le groupe `etudiants`.', kr: 'Fè `ana` antre nan gwoup `etudiants`.' },
    [
      { fr: 'Trois façons : `usermod -aG GROUPE UTILISATEUR`, `gpasswd -a UTILISATEUR GROUPE`, `adduser UTILISATEUR GROUPE`.', kr: 'Twa fason: `usermod -aG GWOUP ITILIZATÈ`, `gpasswd -a ITILIZATÈ GWOUP`, `adduser ITILIZATÈ GWOUP`.' },
      { fr: '`sudo usermod -aG etudiants ana`, puis `groups ana`.', kr: '`sudo usermod -aG etudiants ana`, epi `groups ana`.' },
    ],
    { type: 'user', name: 'ana', groups: ['etudiants'] });

  m('13', 2, 'PROMOTION', 'crown',
    { fr: 'Donner les droits d\'administration', kr: 'Bay dwa administrasyon' },
    { fr: 'Ana doit pouvoir utiliser `sudo` : ajoute-la au groupe `sudo`, sans la retirer du groupe `etudiants`.', kr: 'Ana dwe ka sèvi ak `sudo`: ajoute l nan gwoup `sudo`, san w pa retire l nan gwoup `etudiants`.' },
    [
      { fr: 'Attention : `usermod -G sudo ana` REMPLACE tous ses groupes. Le `-a` (append) est ce qui les conserve.', kr: 'Atansyon: `usermod -G sudo ana` RANPLASE tout gwoup li yo. Se `-a` (append) ki kenbe yo.' },
      { fr: '`sudo usermod -aG sudo ana`, puis `id ana`. Si tu as perdu `etudiants`, remets-le de la même façon.', kr: '`sudo usermod -aG sudo ana`, epi `id ana`. Si w pèdi `etudiants`, remete l menm jan an.' },
    ],
    { type: 'user', name: 'ana', groups: ['sudo', 'etudiants'] });

  m('14', 2, 'MATRICULE', 'idcard',
    { fr: 'Le numéro d\'un groupe', kr: 'Nimewo yon gwoup' },
    { fr: 'Pour le système, un groupe est avant tout un numéro : son GID. Quel est le GID du groupe `sudo` ? Drapeau : TISHELL{numéro}.', kr: 'Pou sistèm nan, yon gwoup se yon nimewo anvan tout bagay: GID li. Ki GID gwoup `sudo` a? Drapo: TISHELL{nimewo}.' },
    [
      { fr: 'Chaque ligne de /etc/group s\'écrit `nom:x:GID:membres`.', kr: 'Chak liy nan /etc/group ekri `non:x:GID:manm`.' },
      { fr: '`grep sudo /etc/group` (ou `id`, qui montre le GID de chacun de tes groupes).', kr: '`grep sudo /etc/group` (oswa `id`, ki montre GID chak gwoup ou).' },
    ],
    F('27'));

  m('15', 2, 'SALLE COMMUNE', 'folder',
    { fr: 'Un dossier pour le groupe', kr: 'Yon dosye pou gwoup la' },
    { fr: 'Crée le dossier /srv/etudiants, réservé au groupe `etudiants` : le groupe du dossier doit être `etudiants`, le propriétaire et le groupe y ont tous les droits, les autres aucun (rwxrwx---).',
      kr: 'Kreye dosye /srv/etudiants, ki rezève pou gwoup `etudiants`: gwoup dosye a dwe `etudiants`, pwopriyetè a ak gwoup la gen tout dwa ladan l, lòt moun pa gen okenn (rwxrwx---).' },
    [
      { fr: '/srv appartient à root : chaque commande demande `sudo`. Il en faut trois : créer, changer le groupe, régler les droits.', kr: '/srv se pou root: chak kòmand mande `sudo`. Ou bezwen twa: kreye, chanje gwoup la, regle dwa yo.' },
      { fr: '`sudo mkdir /srv/etudiants`, `sudo chgrp etudiants /srv/etudiants`, `sudo chmod 770 /srv/etudiants`.', kr: '`sudo mkdir /srv/etudiants`, `sudo chgrp etudiants /srv/etudiants`, `sudo chmod 770 /srv/etudiants`.' },
    ],
    { type: 'all', of: [{ type: 'exists', path: '/srv/etudiants', kind: 'dir' }, { type: 'owner', path: '/srv/etudiants', group: 'etudiants' }, { type: 'mode', path: '/srv/etudiants', mode: '770' }] },
    [], ['/srv/etudiants']);

  m('16', 2, 'DEPART', 'userminus',
    { fr: 'Supprimer un compte', kr: 'Efase yon kont' },
    { fr: 'Ana a terminé sa formation. Supprime son compte, ainsi que son dossier personnel.', kr: 'Ana fini fòmasyon l. Efase kont li, ansanm ak dosye pèsonèl li.' },
    [
      { fr: '`userdel` supprime un compte ; sans option, le dossier personnel reste sur le disque.', kr: '`userdel` efase yon kont; san opsyon, dosye pèsonèl la rete sou disk la.' },
      { fr: '`sudo userdel -r ana`, puis `ls /home`.', kr: '`sudo userdel -r ana`, epi `ls /home`.' },
    ],
    { type: 'all', of: [{ type: 'cmd', re: '\\b(userdel|deluser|rm)\\b' }, { type: 'user', name: 'ana', exists: false }, { type: 'missing', path: '/home/ana' }] });

  /* ---------------- Nivo 10 — Pwosesis ak sèvis ---------------- */
  m('17', 3, 'SENTINELLE', 'eye',
    { fr: 'À qui est ce processus ?', kr: 'Pou ki moun pwosesis sa a?' },
    { fr: 'Le serveur web nginx tourne en permanence. Sous quel utilisateur s\'exécute son processus « worker » ? Drapeau : TISHELL{utilisateur}.', kr: 'Sèvè wèb nginx la ap mache tout tan. Sou ki itilizatè pwosesis «worker» li a ap egzekite? Drapo: TISHELL{itilizatè}.' },
    [
      { fr: '`ps` seul ne montre que ton terminal. `ps aux` montre tous les processus, avec leur propriétaire en 1re colonne.', kr: '`ps` pou kont li montre sèlman tèminal ou. `ps aux` montre tout pwosesis yo, ak pwopriyetè yo nan 1ye kolòn nan.' },
      { fr: '`ps aux | grep nginx`', kr: '`ps aux | grep nginx`' },
    ],
    F('www-data'));

  m('18', 3, 'ARRIERE-PLAN', 'moon',
    { fr: 'Lancer puis arrêter une tâche', kr: 'Lanse epi kanpe yon travay' },
    { fr: 'Lance la commande `sleep 500` en arrière-plan, vérifie qu\'elle tourne, puis mets-y fin.', kr: 'Lanse kòmand `sleep 500` dèyè, verifye l ap mache, epi fini avè l.' },
    [
      { fr: 'Un `&` à la fin d\'une commande la lance en arrière-plan ; `jobs` liste ces tâches.', kr: 'Yon `&` nan fen yon kòmand lanse l dèyè; `jobs` bay lis travay sa yo.' },
      { fr: '`sleep 500 &`, `jobs`, puis `kill %1` (ou `kill` suivi du PID affiché).', kr: '`sleep 500 &`, `jobs`, epi `kill %1` (oswa `kill` ak PID ki parèt la).' },
    ],
    { type: 'all', of: [{ type: 'cmd', re: '^(sudo\\s+)?(kill|killall|pkill)\\b' }, { type: 'output', re: 'Terminated|Killed' }] });

  m('19', 3, 'ECONOMIE', 'power',
    { fr: 'Arrêter un service', kr: 'Kanpe yon sèvis' },
    { fr: 'Cette machine n\'a pas d\'imprimante : le service d\'impression `cups` tourne pour rien. Arrête-le.', kr: 'Machin sa a pa gen enprimant: sèvis enpresyon `cups` la ap mache pou anyen. Kanpe l.' },
    [
      { fr: '`systemctl status cups` montre son état ; `stop` l\'arrête, mais seul root peut le faire.', kr: '`systemctl status cups` montre eta li; `stop` kanpe l, men se root sèlman ki ka fè sa.' },
      { fr: '`sudo systemctl stop cups`, puis `systemctl is-active cups`.', kr: '`sudo systemctl stop cups`, epi `systemctl is-active cups`.' },
    ],
    { type: 'all', of: [{ type: 'cmd', re: '\\b(systemctl|service|kill|killall|pkill)\\b' }, { type: 'service', name: 'cups', active: false }] });

  m('20', 3, 'REVEIL', 'clock',
    { fr: 'Planifier une tâche', kr: 'Pwograme yon travay' },
    { fr: 'Ajoute à ta crontab une tâche qui s\'exécute tous les jours à 7h30 (la commande est libre, par exemple `date >> ~/reveil.txt`).', kr: 'Ajoute nan crontab ou yon travay ki egzekite chak jou a 7è30 (ou lib pou kòmand lan, pa egzanp `date >> ~/reveil.txt`).' },
    [
      { fr: 'Une ligne de crontab : minute, heure, jour du mois, mois, jour de la semaine, puis la commande. `*` veut dire « tous ».', kr: 'Yon liy crontab: minit, lè, jou nan mwa a, mwa, jou nan semèn nan, apre sa kòmand lan. `*` vle di «tout».' },
      { fr: '`crontab -e`, ajoute la ligne `30 7 * * * date >> ~/reveil.txt`, enregistre, puis `crontab -l`.', kr: '`crontab -e`, ajoute liy `30 7 * * * date >> ~/reveil.txt`, anrejistre, epi `crontab -l`.' },
    ],
    { type: 'contains', path: '/var/spool/cron/crontabs/etidyan', re: '^30\\s+0?7\\s+\\*\\s+\\*\\s+\\*\\s+\\S', flags: 'm' });

  /* ---------------- Nivo 11 — Zouti avanse ---------------- */
  m('21', 4, 'RACCOURCI', 'link',
    { fr: 'Créer un lien symbolique', kr: 'Kreye yon lyen senbolik' },
    { fr: `Crée dans ${OU} un lien symbolique nommé \`docs\` qui mène à ton dossier ~/Documents.`, kr: `Kreye nan ${OU} yon lyen senbolik ki rele \`docs\` ki mennen nan dosye ~/Documents ou.` },
    [
      { fr: '`ln -s CIBLE NOM_DU_LIEN`. Donne un chemin absolu pour la cible : un chemin relatif part du dossier où se trouve le lien.', kr: '`ln -s SIB NON_LYEN_AN`. Bay yon chemen absoli pou sib la: yon chemen relatif pati nan dosye kote lyen an ye a.' },
      { fr: `\`ln -s ~/Documents ${OU}/docs\`, puis \`ls -l ${OU}\`.`, kr: `\`ln -s ~/Documents ${OU}/docs\`, epi \`ls -l ${OU}\`.` },
    ],
    { type: 'link', path: OU + '/docs', target: '~/Documents' },
    [{ path: OU, dir: true }], [OU + '/docs']);

  m('22', 4, 'REMPLACEMENT', 'swap',
    { fr: 'Modifier un fichier sans l\'ouvrir', kr: 'Chanje yon fichye san ouvri l' },
    { fr: `Dans ${OU}/config.ini, le serveur a changé de nom : remplace partout \`localhost\` par \`serveur.lan\`, directement dans le fichier.`, kr: `Nan ${OU}/config.ini, sèvè a chanje non: ranplase \`localhost\` pa \`serveur.lan\` toupatou, dirèkteman nan fichye a.` },
    [
      { fr: '`sed \'s/ANCIEN/NOUVEAU/\' FICHIER` affiche le résultat ; `-i` l\'écrit dans le fichier. Sans le `g` final, seule la première occurrence de chaque ligne est remplacée.', kr: '`sed \'s/ANSYEN/NOUVO/\' FICHYE` montre rezilta a; `-i` ekri l nan fichye a. San `g` nan fen an, se sèlman premye fwa nan chak liy ki ranplase.' },
      { fr: `\`sed -i 's/localhost/serveur.lan/g' ${OU}/config.ini\``, kr: `\`sed -i 's/localhost/serveur.lan/g' ${OU}/config.ini\`` },
    ],
    { type: 'all', of: [{ type: 'contains', path: OU + '/config.ini', re: '^hote=serveur\\.lan$', flags: 'm' }, { type: 'contains', path: OU + '/config.ini', re: 'http://serveur\\.lan:8080' }, { type: 'lacks', path: OU + '/config.ini', re: 'localhost' }] },
    [{ path: OU + '/config.ini', content: '[base]\nhote=localhost\nport=3306\n\n[web]\nurl=http://localhost:8080/accueil?retour=localhost\nsecours=localhost\n' }], [OU + '/config.ini']);

  {
    const r = U.rng(2323);
    const produits = ['mangue', 'avocat', 'banane', 'riz', 'pois', 'mais', 'cafe', 'cacao', 'sucre', 'huile', 'farine', 'sel'];
    let total = 0;
    const lines = produits.map((p) => { const q = 5 + Math.floor(r() * 90); total += q; return `${p};${q}`; });
    m('23', 4, 'COLONNES', 'columns',
      { fr: 'Additionner une colonne', kr: 'Adisyone yon kolòn' },
      { fr: `${OU}/ventes.csv liste des produits et des quantités, séparés par un point-virgule. Quelle est la somme des quantités ? Drapeau : TISHELL{somme}.`, kr: `${OU}/ventes.csv gen yon lis pwodui ak kantite, separe ak yon pwen-vigil. Ki total kantite yo? Drapo: TISHELL{total}.` },
      [
        { fr: '`awk -F\';\'` découpe chaque ligne au point-virgule : `$2` est la quantité. `END { }` s\'exécute après la dernière ligne.', kr: '`awk -F\';\'` koupe chak liy kote pwen-vigil la ye: `$2` se kantite a. `END { }` egzekite apre dènye liy lan.' },
        { fr: `\`awk -F';' '{s += $2} END {print s}' ${OU}/ventes.csv\``, kr: `\`awk -F';' '{s += $2} END {print s}' ${OU}/ventes.csv\`` },
      ],
      F(String(total)),
      [{ path: OU + '/ventes.csv', content: lines.join('\n') + '\n' }], [OU + '/ventes.csv']);
  }

  m('24', 4, 'ARCHIVE', 'box',
    { fr: 'Sauvegarder un dossier', kr: 'Fè sovgad yon dosye' },
    { fr: `Fais une sauvegarde compressée du dossier ${OU}/site : une archive nommée \`sauvegarde.tar.gz\`, placée dans ${OU}.`, kr: `Fè yon sovgad konprese pou dosye ${OU}/site: yon achiv ki rele \`sauvegarde.tar.gz\`, mete nan ${OU}.` },
    [
      { fr: '`tar` : c pour créer, z pour compresser avec gzip, f pour donner le nom de l\'archive (et v pour voir les fichiers).', kr: '`tar`: c pou kreye, z pou konprese ak gzip, f pou bay non achiv la (ak v pou wè fichye yo).' },
      { fr: `\`cd ${OU}\` puis \`tar -czvf sauvegarde.tar.gz site\`, et \`tar -tzf sauvegarde.tar.gz\` pour vérifier.`, kr: `\`cd ${OU}\` epi \`tar -czvf sauvegarde.tar.gz site\`, ak \`tar -tzf sauvegarde.tar.gz\` pou verifye.` },
    ],
    { type: 'all', of: [{ type: 'contains', path: OU + '/sauvegarde.tar.gz', re: '^\\x1f\\x8bGZSIM\\nTARSIM1' }, { type: 'contains', path: OU + '/sauvegarde.tar.gz', re: 'site/index\\.html"' }, { type: 'contains', path: OU + '/sauvegarde.tar.gz', re: 'site/css/style\\.css"' }] },
    [{ path: OU + '/site/index.html', content: '<h1>Mon site</h1>\n' }, { path: OU + '/site/css/style.css', content: 'h1 { color: navy; }\n' }], [OU + '/site', OU + '/sauvegarde.tar.gz']);

  m('25', 4, 'CARTE', 'prompt',
    { fr: 'Une commande dans une commande', kr: 'Yon kòmand andedan yon kòmand' },
    { fr: `Crée le fichier ${OU}/carte.txt contenant exactement la phrase « Je suis NOM sur MACHINE », où NOM est le résultat de \`whoami\` et MACHINE celui de \`hostname\` — sans les taper toi-même.`, kr: `Kreye fichye ${OU}/carte.txt ki gen egzakteman fraz «Je suis NON sur MACHIN», kote NON se rezilta \`whoami\` epi MACHIN se rezilta \`hostname\` — san w pa tape yo ou menm.` },
    [
      { fr: '`$(commande)` est remplacé par ce que la commande affiche. Entre guillemets doubles, ça marche aussi.', kr: '`$(kòmand)` ranplase pa sa kòmand lan ekri. Nan gimè doub, li mache tou.' },
      { fr: `\`echo "Je suis $(whoami) sur $(hostname)" > ${OU}/carte.txt\``, kr: `\`echo "Je suis $(whoami) sur $(hostname)" > ${OU}/carte.txt\`` },
    ],
    { type: 'all', of: [{ type: 'cmd', re: '\\$\\(|`' }, { type: 'contains', path: OU + '/carte.txt', re: '^Je suis etidyan sur tishell$', flags: 'm' }] },
    [{ path: OU, dir: true }], [OU + '/carte.txt']);

  K.packs.push({
    id: 'admin',
    title: { fr: 'Droits, groupes et administration', kr: 'Dwa, gwoup ak administrasyon' },
    levelBase: 7,
    levels: [
      { fr: 'Droits et groupes', kr: 'Dwa ak gwoup' },
      { fr: 'Utilisateurs et groupes', kr: 'Itilizatè ak gwoup' },
      { fr: 'Processus et services', kr: 'Pwosesis ak sèvis' },
      { fr: 'Outils avancés', kr: 'Zouti avanse' },
    ],
    missions,
  });
})(globalThis);
