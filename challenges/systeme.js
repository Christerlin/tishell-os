/* TiShell — pak «systeme»: 16 misyon sou disk, konfigirasyon rezo ak sèvis, sovgad ak zouti (nivo 15 a 17). */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;

  const OU = '~/missions/outils';
  const F = (value) => ({ type: 'flag', value: `TISHELL{${value}}` });
  const has = (path, re) => ({ type: 'contains', path, re, flags: 'm' });
  const all = (...of) => ({ type: 'all', of });

  const missions = [];
  function m(id, level, code, icon, title, goal, hints, check, setup, clean) {
    missions.push({ id, level, code, icon, title, goal, hints, check, setup: setup || [], clean: clean || [] });
  }

  /* ---------------- Nivo 15 — Disk ak sistèm fichye ---------------- */
  m('01', 1, 'DECOUPAGE', 'columns',
    { fr: 'Une première partition', kr: 'Yon premye patisyon' },
    { fr: 'Un deuxième disque vient d\'être branché : /dev/sdb (2 Gio, vide). Crée dessus une partition de 500 Mio : /dev/sdb1 doit apparaître dans `lsblk`.',
      kr: 'Yo fèk konekte yon dezyèm disk: /dev/sdb (2 Gio, vid). Kreye yon patisyon 500 Mio sou li: /dev/sdb1 dwe parèt nan `lsblk`.' },
    [
      { fr: '`lsblk` montre les disques. `sudo fdisk /dev/sdb` ouvre le dialogue : `n` crée une partition, Entrée garde les valeurs proposées, `+500M` fixe la taille, `w` écrit.', kr: '`lsblk` montre disk yo. `sudo fdisk /dev/sdb` ouvri dyalòg la: `n` kreye yon patisyon, Antre kenbe valè li pwopoze yo, `+500M` fikse gwosè a, `w` ekri.' },
      { fr: 'Sans dialogue : `sudo parted -s /dev/sdb mklabel gpt` puis `sudo parted -s /dev/sdb mkpart primary ext4 1MiB 501MiB`', kr: 'San dyalòg: `sudo parted -s /dev/sdb mklabel gpt` epi `sudo parted -s /dev/sdb mkpart primary ext4 1MiB 501MiB`' },
    ],
    all({ type: 'exists', path: '/dev/sdb1', kind: 'file' }, has('/proc/partitions', '\\bsdb1$')));

  m('02', 1, 'FORMATAGE', 'download',
    { fr: 'Formater et monter', kr: 'Fòmate epi monte' },
    { fr: 'Une partition vide ne sert à rien. Crée un système de fichiers ext4 sur /dev/sdb1, puis monte-le sur /mnt/data (le dossier est à créer).',
      kr: 'Yon patisyon vid pa sèvi anyen. Kreye yon sistèm fichye ext4 sou /dev/sdb1, epi monte l sou /mnt/data (se ou ki pou kreye dosye a).' },
    [
      { fr: '`sudo mkfs.ext4 /dev/sdb1` crée le système de fichiers. Le point de montage est un simple dossier : `sudo mkdir /mnt/data`.', kr: '`sudo mkfs.ext4 /dev/sdb1` kreye sistèm fichye a. Pwen montaj la se yon senp dosye: `sudo mkdir /mnt/data`.' },
      { fr: '`sudo mount /dev/sdb1 /mnt/data` puis `df -h` pour vérifier.', kr: '`sudo mount /dev/sdb1 /mnt/data` epi `df -h` pou verifye.' },
    ],
    has('/proc/mounts', '^/dev/sdb1 /mnt/data ext4 '));

  m('03', 1, 'PERMANENT', 'pin',
    { fr: 'Survivre au redémarrage', kr: 'Rete apre redemaraj' },
    { fr: 'Un montage fait à la main disparaît au redémarrage. Ajoute dans /etc/fstab la ligne qui monte /dev/sdb1 sur /mnt/data en ext4, puis redémarre pour le prouver : après `sudo reboot`, /mnt/data doit être monté tout seul.',
      kr: 'Yon montaj ou fè alamen disparèt lè machin nan redemare. Ajoute nan /etc/fstab liy ki monte /dev/sdb1 sou /mnt/data an ext4, epi redemare pou pwouve l: apre `sudo reboot`, /mnt/data dwe monte poukont li.' },
    [
      { fr: 'Une ligne de fstab a six champs : périphérique, dossier, type, options, dump, ordre de vérification. Exemple : `/dev/sdb1  /mnt/data  ext4  defaults  0  2`', kr: 'Yon liy fstab gen sis chan: aparèy, dosye, tip, opsyon, dump, lòd verifikasyon. Egzanp: `/dev/sdb1  /mnt/data  ext4  defaults  0  2`' },
      { fr: '`echo "/dev/sdb1 /mnt/data ext4 defaults 0 2" | sudo tee -a /etc/fstab` puis `sudo reboot` et `mount`. (`sudo mount -a` teste la ligne sans redémarrer.)', kr: '`echo "/dev/sdb1 /mnt/data ext4 defaults 0 2" | sudo tee -a /etc/fstab` epi `sudo reboot` ak `mount`. (`sudo mount -a` teste liy lan san redemare.)' },
    ],
    all(has('/etc/fstab', '^\\s*(/dev/sdb1|UUID=\\S+|LABEL=\\S+)\\s+/mnt/data/?\\s+ext4\\b'), has('/proc/mounts', '^/dev/sdb1 /mnt/data ext4 '), { type: 'cmd', re: '\\b(reboot|shutdown\\s+-r)\\b' }));

  m('04', 1, 'RESERVE', 'swap',
    { fr: 'Ajouter du swap', kr: 'Ajoute swap' },
    { fr: 'La machine manque de mémoire. Crée une deuxième partition sur /dev/sdb (300 Mio suffisent), prépare-la comme espace d\'échange et active-la. `swapon` doit la montrer à côté de /dev/sda2.',
      kr: 'Machin nan manke memwa. Kreye yon dezyèm patisyon sou /dev/sdb (300 Mio ase), prepare l kòm espas echanj epi aktive l. `swapon` dwe montre l bò kote /dev/sda2.' },
    [
      { fr: 'Trois étapes : la partition (`fdisk` ou `parted`), puis `mkswap`, puis `swapon`.', kr: 'Twa etap: patisyon an (`fdisk` oswa `parted`), apre sa `mkswap`, apre sa `swapon`.' },
      { fr: '`sudo parted -s /dev/sdb mkpart primary linux-swap 501MiB 801MiB`, `sudo mkswap /dev/sdb2`, `sudo swapon /dev/sdb2`, puis `free -h`.', kr: '`sudo parted -s /dev/sdb mkpart primary linux-swap 501MiB 801MiB`, `sudo mkswap /dev/sdb2`, `sudo swapon /dev/sdb2`, epi `free -h`.' },
    ],
    has('/proc/swaps', '^/dev/sdb\\d+ '));

  m('05', 1, 'ELASTIQUE', 'hash',
    { fr: 'Un volume logique', kr: 'Yon volim lojik' },
    { fr: 'Avec LVM on agrandit un volume sans tout refaire. Sur le disque /dev/sdc : crée un volume physique, un groupe nommé vg0, puis un volume logique nommé web de 400 Mio. /dev/vg0/web doit exister.',
      kr: 'Ak LVM ou ka agrandi yon volim san refè tout bagay. Sou disk /dev/sdc: kreye yon volim fizik, yon gwoup ki rele vg0, epi yon volim lojik ki rele web ak 400 Mio. /dev/vg0/web dwe egziste.' },
    [
      { fr: 'Trois couches, trois commandes : `pvcreate`, `vgcreate`, `lvcreate`. Vérifie chaque étape avec `sudo pvs`, `sudo vgs`, `sudo lvs`.', kr: 'Twa kouch, twa kòmand: `pvcreate`, `vgcreate`, `lvcreate`. Verifye chak etap ak `sudo pvs`, `sudo vgs`, `sudo lvs`.' },
      { fr: '`sudo pvcreate /dev/sdc`, `sudo vgcreate vg0 /dev/sdc`, `sudo lvcreate -L 400M -n web vg0`', kr: '`sudo pvcreate /dev/sdc`, `sudo vgcreate vg0 /dev/sdc`, `sudo lvcreate -L 400M -n web vg0`' },
    ],
    { type: 'exists', path: '/dev/vg0/web', kind: 'file' });

  m('06', 1, 'RATION', 'basket',
    { fr: 'Un quota pour bandi', kr: 'Yon kota pou bandi' },
    { fr: 'bandi remplit le disque partagé. Active les quotas utilisateurs sur /mnt/data et limite bandi à 2000 Kio (limite stricte), avec un avertissement à 1000 Kio.',
      kr: 'bandi ap plen disk pataje a. Aktive kota itilizatè sou /mnt/data epi limite bandi a 2000 Kio (limit strik), ak yon avètisman a 1000 Kio.' },
    [
      { fr: 'Quatre étapes : remonter avec l\'option usrquota, `quotacheck -cum`, `quotaon`, puis `setquota`.', kr: 'Kat etap: remonte ak opsyon usrquota, `quotacheck -cum`, `quotaon`, epi `setquota`.' },
      { fr: '`sudo mount -o remount,usrquota /mnt/data`, `sudo quotacheck -cum /mnt/data`, `sudo quotaon /mnt/data`, `sudo setquota -u bandi 1000 2000 0 0 /mnt/data`, puis `sudo repquota /mnt/data`.', kr: '`sudo mount -o remount,usrquota /mnt/data`, `sudo quotacheck -cum /mnt/data`, `sudo quotaon /mnt/data`, `sudo setquota -u bandi 1000 2000 0 0 /mnt/data`, epi `sudo repquota /mnt/data`.' },
    ],
    all(has('/proc/mounts', ' /mnt/data \\S+ \\S*usrquota'), has('/mnt/data/aquota.user', '^bandi 1000 2000 ')));

  /* ---------------- Nivo 16 — Konfigirasyon rezo ak sèvis ---------------- */
  m('07', 2, 'BAPTEME', 'tag',
    { fr: 'Renommer la machine', kr: 'Chanje non machin nan' },
    { fr: 'Cette machine devient un serveur web. Donne-lui le nom serveur-web, de façon durable.',
      kr: 'Machin sa a ap tounen yon sèvè web. Ba li non serveur-web, pou tout bon.' },
    [
      { fr: '`hostname NOM` ne tient que jusqu\'au redémarrage. Le nom durable est dans /etc/hostname, et une commande l\'écrit pour toi.', kr: '`hostname NON` kenbe sèlman jiska redemaraj. Non ki dire a nan /etc/hostname, e gen yon kòmand ki ekri l pou ou.' },
      { fr: '`sudo hostnamectl set-hostname serveur-web` puis `hostnamectl`', kr: '`sudo hostnamectl set-hostname serveur-web` epi `hostnamectl`' },
    ],
    has('/etc/hostname', '^serveur-web\\s*$'));

  m('08', 2, 'BAIL FIXE', 'globe',
    { fr: 'Une adresse fixe', kr: 'Yon adrès fiks' },
    { fr: 'Un serveur ne doit pas changer d\'adresse. Dans /etc/network/interfaces, remplace le DHCP de eth0 par l\'adresse fixe 192.168.1.50/24 avec la passerelle 192.168.1.1. Applique la configuration, puis affiche tes adresses avec `ip -br a`.',
      kr: 'Yon sèvè pa dwe chanje adrès. Nan /etc/network/interfaces, ranplase DHCP eth0 a ak adrès fiks 192.168.1.50/24 ak pasrèl 192.168.1.1. Aplike konfigirasyon an, epi montre adrès ou yo ak `ip -br a`.' },
    [
      { fr: 'La section devient : `iface eth0 inet static`, puis en dessous `address 192.168.1.50/24` et `gateway 192.168.1.1`. Édite avec `sudo nano /etc/network/interfaces`.', kr: 'Seksyon an vin: `iface eth0 inet static`, epi anba l `address 192.168.1.50/24` ak `gateway 192.168.1.1`. Edite ak `sudo nano /etc/network/interfaces`.' },
      { fr: 'Pour appliquer : `sudo systemctl restart networking` (ou `sudo ifdown eth0` puis `sudo ifup eth0`). Ensuite `ip -br a` et `ping -c 2 ecole.ht`.', kr: 'Pou aplike: `sudo systemctl restart networking` (oswa `sudo ifdown eth0` epi `sudo ifup eth0`). Apre sa `ip -br a` ak `ping -c 2 ecole.ht`.' },
    ],
    all(has('/etc/network/interfaces', '^\\s*iface\\s+eth0\\s+inet\\s+static'), has('/etc/network/interfaces', '^\\s*address\\s+192\\.168\\.1\\.50\\b'),
      { type: 'cmd', re: '\\bip\\b.*\\ba' }, { type: 'output', re: 'eth0[\\s\\S]*\\b192\\.168\\.1\\.50/24' }));

  m('09', 2, 'REMPART', 'shield',
    { fr: 'Fermer les portes inutiles', kr: 'Fèmen pòt ki pa nesesè yo' },
    { fr: 'Protège le serveur avec ufw : autorise SSH (22/tcp) et le web (80/tcp), puis active le pare-feu. Tout le reste sera refusé en entrée.',
      kr: 'Pwoteje sèvè a ak ufw: otorize SSH (22/tcp) ak web la (80/tcp), epi aktive parefe a. Tout rès la ap refize lè l ap antre.' },
    [
      { fr: 'L\'ordre compte sur un vrai serveur : autorise SSH avant `ufw enable`, sinon ta propre connexion est coupée.', kr: 'Lòd la konte sou yon vrè sèvè: otorize SSH anvan `ufw enable`, sinon pwòp koneksyon ou koupe.' },
      { fr: '`sudo ufw allow ssh`, `sudo ufw allow 80/tcp`, `sudo ufw enable`, puis `sudo ufw status verbose`', kr: '`sudo ufw allow ssh`, `sudo ufw allow 80/tcp`, `sudo ufw enable`, epi `sudo ufw status verbose`' },
    ],
    all(has('/etc/ufw/ufw.conf', '^ENABLED=yes'), has('/etc/ufw/user.rules', 'tuple ### allow (tcp|any) 22 '), has('/etc/ufw/user.rules', 'tuple ### allow (tcp|any) 80 ')));

  m('10', 2, 'PORTE DEROBEE', 'lock',
    { fr: 'Durcir le serveur SSH', kr: 'Ranfòse sèvè SSH la' },
    { fr: 'Des robots essaient le port 22 toute la journée. Dans /etc/ssh/sshd_config, fais écouter SSH sur le port 2222 et interdis la connexion de root (PermitRootLogin no). Vérifie le fichier, redémarre le service, puis montre les ports ouverts avec `ss -tln`.',
      kr: 'Gen wobo k ap eseye pò 22 tout jounen. Nan /etc/ssh/sshd_config, fè SSH koute sou pò 2222 epi entèdi root konekte (PermitRootLogin no). Verifye fichye a, relanse sèvis la, epi montre pò ki ouvri yo ak `ss -tln`.' },
    [
      { fr: 'Les lignes qui commencent par `#` sont des commentaires : enlève le `#` devant `Port` et `PermitRootLogin`, puis change les valeurs. `sudo sshd -t` vérifie le fichier.', kr: 'Liy ki kòmanse ak `#` se kòmantè: retire `#` devan `Port` ak `PermitRootLogin`, epi chanje valè yo. `sudo sshd -t` verifye fichye a.' },
      { fr: 'Rien ne change avant `sudo systemctl restart ssh`. Si le service refuse de démarrer : `sudo journalctl -u ssh -n 5`.', kr: 'Anyen pa chanje anvan `sudo systemctl restart ssh`. Si sèvis la refize demare: `sudo journalctl -u ssh -n 5`.' },
    ],
    all(has('/etc/ssh/sshd_config', '^\\s*Port\\s+2222\\b'), has('/etc/ssh/sshd_config', '^\\s*PermitRootLogin\\s+no\\b'), { type: 'service', name: 'ssh', active: true },
      { type: 'cmd', re: '\\b(ss|netstat)\\b' }, { type: 'output', re: ':2222\\b' }));

  m('11', 2, 'DEMON', 'play',
    { fr: 'Ton propre service', kr: 'Pwòp sèvis pa w' },
    { fr: 'Le script /opt/veille.sh doit tourner en permanence, même après un redémarrage. Crée l\'unité /etc/systemd/system/veille.service qui le lance, fais-la connaître à systemd, démarre-la et active-la au démarrage.',
      kr: 'Script /opt/veille.sh dwe mache toutan, menm apre yon redemaraj. Kreye inite /etc/systemd/system/veille.service ki lanse l, fè systemd konnen l, demare l epi aktive l pou demaraj.' },
    [
      { fr: 'Une unité a trois sections : `[Unit]` avec `Description=…`, `[Service]` avec `ExecStart=/opt/veille.sh`, `[Install]` avec `WantedBy=multi-user.target`. `systemctl cat nginx` montre un modèle.', kr: 'Yon inite gen twa seksyon: `[Unit]` ak `Description=…`, `[Service]` ak `ExecStart=/opt/veille.sh`, `[Install]` ak `WantedBy=multi-user.target`. `systemctl cat nginx` montre yon modèl.' },
      { fr: 'Ensuite : `sudo systemctl daemon-reload`, `sudo systemctl start veille`, `sudo systemctl enable veille`, `systemctl status veille`.', kr: 'Apre sa: `sudo systemctl daemon-reload`, `sudo systemctl start veille`, `sudo systemctl enable veille`, `systemctl status veille`.' },
    ],
    all(has('/etc/systemd/system/veille.service', '^\\s*ExecStart\\s*=\\s*/opt/veille\\.sh'), { type: 'exists', path: '/etc/systemd/system/multi-user.target.wants/veille.service' }, { type: 'service', name: 'veille', active: true },
      has('/var/log/syslog', 'Started veille\\.service')),
    [{ path: '/opt/veille.sh', content: '#!/bin/bash\n# Surveille le dossier /srv et note chaque passage dans le journal.\nwhile true; do\n    logger -t veille "tout va bien"\n    sleep 60\ndone\n', mode: '755', owner: 'root' }],
    ['/etc/systemd/system/veille.service', '/etc/systemd/system/multi-user.target.wants/veille.service']);

  /* ---------------- Nivo 17 — Sovgad ak zouti ---------------- */
  const conf = (seed, special) => {
    const r = U.rng(seed), keys = ['port', 'adresse', 'delai', 'journal', 'cache', 'limite', 'mode', 'racine', 'utilisateur', 'groupe', 'tampon', 'essais'];
    let s = '# Configuration du service (ne pas modifier a la main)\n';
    for (let i = 1; i <= 180; i++) s += i === 127 ? `jeton_${i} = ${special}\n` : `${U.pick(r, keys)}_${i} = ${U.hex(r, 8)}\n`;
    return s;
  };
  const FLAG12 = 'd1ff_tr0uv3';
  m('12', 3, 'COMPARAISON', 'search',
    { fr: 'Une seule ligne a changé', kr: 'Yon sèl liy chanje' },
    { fr: `Le service ne démarre plus depuis qu'on a touché à sa configuration. Compare ${OU}/service.conf avec la sauvegarde ${OU}/service.conf.bak : la ligne qui a changé contient le drapeau.`,
      kr: `Sèvis la pa demare ankò depi yo manyen konfigirasyon l. Konpare ${OU}/service.conf ak sovgad ${OU}/service.conf.bak: liy ki chanje a gen drapo a ladan l.` },
    [
      { fr: 'Lire 180 lignes à l\'œil prendrait longtemps. `diff A B` n\'affiche que les différences : `<` vient du premier fichier, `>` du second.', kr: 'Li 180 liy ak je ap pran tan. `diff A B` montre sèlman diferans yo: `<` soti nan premye fichye a, `>` nan dezyèm nan.' },
      { fr: `\`diff ${OU}/service.conf.bak ${OU}/service.conf\``, kr: `\`diff ${OU}/service.conf.bak ${OU}/service.conf\`` },
    ],
    F(FLAG12),
    [{ path: OU, dir: true }, { path: OU + '/service.conf.bak', gen: () => conf(1207, 'a81c33f0') }, { path: OU + '/service.conf', gen: () => conf(1207, `TISHELL{${FLAG12}}`) }]);

  m('13', 3, 'MIROIR', 'copy',
    { fr: 'Sauvegarder avec rsync', kr: 'Sovgade ak rsync' },
    { fr: `Fais une copie exacte du CONTENU de ${OU}/site dans ${OU}/miroir, en gardant les droits et les dates. Attention : ${OU}/miroir/index.html doit exister, pas ${OU}/miroir/site/index.html.`,
      kr: `Fè yon kopi egzak KONTNI ${OU}/site nan ${OU}/miroir, pandan w ap kenbe dwa ak dat yo. Atansyon: ${OU}/miroir/index.html dwe egziste, pa ${OU}/miroir/site/index.html.` },
    [
      { fr: 'Avec rsync, la barre finale change tout : `site/` veut dire « le contenu de site », `site` veut dire « le dossier site lui-même ».', kr: 'Ak rsync, ba ki nan fen an chanje tout bagay: `site/` vle di « kontni site », `site` vle di « dosye site li menm ».' },
      { fr: `\`rsync -av ${OU}/site/ ${OU}/miroir/\` (ajoute \`-n\` pour voir d'abord ce qui serait copié).`, kr: `\`rsync -av ${OU}/site/ ${OU}/miroir/\` (ajoute \`-n\` pou wè anvan sa li t ap kopye).` },
    ],
    all(has(OU + '/miroir/index.html', 'Bienvenue'), { type: 'exists', path: OU + '/miroir/css/style.css', kind: 'file' }, { type: 'exists', path: OU + '/miroir/images/logo.txt', kind: 'file' },
      { type: 'missing', path: OU + '/miroir/site' }, { type: 'mode', path: OU + '/miroir/deploy.sh', has: 'u+x' }),
    [{ path: OU + '/site', dir: true }, { path: OU + '/site/index.html', content: '<!doctype html>\n<html><head><title>Site</title></head>\n<body><h1>Bienvenue</h1></body></html>\n' },
      { path: OU + '/site/css/style.css', content: 'body { font-family: sans-serif; margin: 2rem; }\nh1 { color: #2a7; }\n' }, { path: OU + '/site/images/logo.txt', content: '[logo]\n' },
      { path: OU + '/site/deploy.sh', content: '#!/bin/bash\necho "deploiement"\n', mode: '755' }],
    [OU + '/miroir']);

  m('14', 3, 'PAQUET', 'box',
    { fr: 'Une archive zip', kr: 'Yon achiv zip' },
    { fr: `Un collègue sous Windows veut le site. Crée l'archive ${OU}/site.zip qui contient le dossier ${OU}/site avec tout ce qu'il y a dedans.`,
      kr: `Yon kòlèg ki sou Windows vle sit la. Kreye achiv ${OU}/site.zip ki gen dosye ${OU}/site ak tout sa ki ladan l.` },
    [
      { fr: 'Sans `-r`, zip range le dossier mais pas son contenu. `unzip -l archive.zip` liste ce qu\'une archive contient.', kr: 'San `-r`, zip mete dosye a men pa kontni l. `unzip -l achiv.zip` bay lis sa ki nan yon achiv.' },
      { fr: `\`cd ${OU}\` puis \`zip -r site.zip site\` et \`unzip -l site.zip\``, kr: `\`cd ${OU}\` epi \`zip -r site.zip site\` ak \`unzip -l site.zip\`` },
    ],
    all(has(OU + '/site.zip', '^ZIPSIM1'), has(OU + '/site.zip', 'css/style\\.css'), has(OU + '/site.zip', 'index\\.html')), [], [OU + '/site.zip']);

  const VRAC = OU + '/vrac', DOOMED = [2, 5, 7, 11, 13, 14, 19, 22, 23, 26, 28, 30];
  const name = (i) => `rapport_${String(i).padStart(2, '0')}.txt`;
  m('15', 3, 'EN SERIE', 'trash',
    { fr: 'Supprimer d\'après une liste', kr: 'Efase dapre yon lis' },
    { fr: `Le fichier ${OU}/a_supprimer.txt donne le nom de 12 rapports périmés du dossier ${VRAC}. Supprime-les tous, sans toucher aux 18 autres.`,
      kr: `Fichye ${OU}/a_supprimer.txt bay non 12 rapò ki pase dat nan dosye ${VRAC}. Efase yo tout, san manyen 18 lòt yo.` },
    [
      { fr: '`rm` ne lit pas son entrée, il veut des arguments. `xargs` transforme des lignes lues en arguments d\'une commande.', kr: '`rm` pa li antre li, li vle agiman. `xargs` chanje liy li li an agiman pou yon kòmand.' },
      { fr: `\`cd ${VRAC}\` puis \`cat ../a_supprimer.txt | xargs rm\` (essaie d'abord avec \`xargs echo rm\`).`, kr: `\`cd ${VRAC}\` epi \`cat ../a_supprimer.txt | xargs rm\` (eseye anvan ak \`xargs echo rm\`).` },
    ],
    all(...DOOMED.map((i) => ({ type: 'missing', path: `${VRAC}/${name(i)}` })), ...[1, 3, 4, 12, 20, 29].map((i) => ({ type: 'exists', path: `${VRAC}/${name(i)}`, kind: 'file' }))),
    [{ path: VRAC, dir: true }, { path: OU + '/a_supprimer.txt', content: DOOMED.map(name).join('\n') + '\n' }]
      .concat(Array.from({ length: 30 }, (x, i) => ({ path: `${VRAC}/${name(i + 1)}`, content: `Rapport numero ${i + 1}\n` }))));

  m('16', 3, 'RENDEZ-VOUS', 'clock',
    { fr: 'Programmer une tâche unique', kr: 'Pwograme yon travay yon sèl fwa' },
    { fr: `cron répète ; \`at\` ne lance qu'une fois. Programme pour dans 5 minutes la commande qui crée le fichier ${OU}/fait.txt, puis affiche la file d'attente avec \`atq\`.`,
      kr: `cron repete; \`at\` lanse yon sèl fwa. Pwograme pou nan 5 minit kòmand ki kreye fichye ${OU}/fait.txt, epi montre fil datant lan ak \`atq\`.` },
    [
      { fr: '`at` lit la commande sur son entrée : envoie-la avec `echo "…" |`. L\'heure s\'écrit `now + 5 minutes`.', kr: '`at` li kòmand lan sou antre li: voye l ak `echo "…" |`. Lè a ekri `now + 5 minutes`.' },
      { fr: `\`echo "touch ${OU}/fait.txt" | at now + 5 minutes\` puis \`atq\``, kr: `\`echo "touch ${OU}/fait.txt" | at now + 5 minutes\` epi \`atq\`` },
    ],
    all({ type: 'cmd', re: '^\\s*(atq|at\\s+-l)\\b' }, { type: 'output', re: '^\\d+\\t\\w{3} \\w{3} .* a etidyan' }), [], [OU + '/fait.txt']);

  K.packs.push({
    id: 'systeme',
    title: { fr: 'Disques, services et sauvegardes', kr: 'Disk, sèvis ak sovgad' },
    levelBase: 14,
    levels: [
      { fr: 'Disques et systèmes de fichiers', kr: 'Disk ak sistèm fichye' },
      { fr: 'Configuration réseau et services', kr: 'Konfigirasyon rezo ak sèvis' },
      { fr: 'Sauvegarde et outils', kr: 'Sovgad ak zouti' },
    ],
    missions,
  });
})(globalThis);
