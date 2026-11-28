/* TiShell — pak «reseau»: 11 misyon sou rezo similasyon an (nivo 6 ak 7), apre pak «baz» la. */
(function (G) {
  'use strict';
  const K = (G.TiShell = G.TiShell || {});
  const U = K.util;

  const flag = (n) => 'TISHELL{' + U.hex(U.rng(9000 + n * 41), 10) + '}';
  const DIR = '~/missions/reseau';

  // Le site de l'intranet : son drapeau n'existe que dans la page, il faut la télécharger pour le voir
  K.NET.sites['intranet.lan'] =
    '<!doctype html>\n<html lang="fr">\n<head><title>Intranet</title></head>\n<body>\n  <h1>Intranet du réseau local</h1>\n  <p>Réservé aux machines de 192.168.1.0/24.</p>\n' +
    `  <!-- note pour l'administrateur : ${flag(8)} -->\n</body>\n</html>\n`;

  const missions = [];
  function m(id, level, code, icon, title, goal, hints, check, setup, clean) {
    missions.push({ id, level, code, icon, title, goal, hints, check, setup: setup || [], clean: clean || [] });
  }
  const F = (value) => ({ type: 'flag', value: `TISHELL{${value}}` });

  /* ---------------- Nivo 6 — Rezo: dyagnostik ---------------- */
  m('01', 1, 'ADRESSE', 'pin',
    { fr: 'Mon adresse IP', kr: 'Adrès IP mwen' },
    { fr: 'Quelle est l\'adresse IP de ta machine sur la carte réseau `eth0` ? Le drapeau est TISHELL{adresse}, sans le `/24`.', kr: 'Ki adrès IP machin ou an genyen sou kat rezo `eth0` la? Drapo a se TISHELL{adrès}, san `/24` la.' },
    [
      { fr: '`ip a` (ou `ifconfig`) liste les interfaces. Cherche la ligne `inet` sous `eth0` ; `lo` est la boucle locale.', kr: '`ip a` (oswa `ifconfig`) bay lis entèfas yo. Chèche liy `inet` ki anba `eth0`; `lo` se bouk lokal la.' },
      { fr: '`ip a`, puis `soumettre TISHELL{192.168.x.x}` avec l\'adresse trouvée.', kr: '`ip a`, epi `soumet TISHELL{192.168.x.x}` ak adrès ou jwenn nan.' },
    ],
    F(K.NET.ip));

  m('02', 1, 'PASSERELLE', 'gateway',
    { fr: 'La sortie du réseau', kr: 'Sòti rezo a' },
    { fr: 'Pour sortir du réseau local, les paquets passent par la passerelle. Quelle est son adresse IP ? Drapeau : TISHELL{adresse}.', kr: 'Pou soti nan rezo lokal la, pakè yo pase pa pasrèl la. Ki adrès IP li? Drapo: TISHELL{adrès}.' },
    [
      { fr: 'La table de routage contient une ligne `default via …` : c\'est la passerelle.', kr: 'Tablo wout yo gen yon liy `default via …`: se pasrèl la.' },
      { fr: '`ip r` (ou `route -n`).', kr: '`ip r` (oswa `route -n`).' },
    ],
    F(K.NET.gw));

  m('03', 1, 'ECHO', 'signal',
    { fr: 'Tu m\'entends ?', kr: 'Ou tande m?' },
    { fr: 'Vérifie que la machine `serveur.lan` est allumée et répond.', kr: 'Verifye si machin `serveur.lan` limen epi l ap reponn.' },
    [
      { fr: '`ping` envoie de petits paquets et attend la réponse.', kr: '`ping` voye ti pakè epi li tann repons lan.' },
      { fr: '`ping -c 3 serveur.lan` : « 0% packet loss » veut dire que tout est revenu.', kr: '`ping -c 3 serveur.lan`: «0% packet loss» vle di tout tounen.' },
    ],
    { type: 'all', of: [
      { type: 'cmd', re: '^(sudo\\s+)?ping\\b.*(serveur|192\\.168\\.1\\.10)' },
      { type: 'output', re: ' 0% packet loss' },
    ] });

  m('04', 1, 'ANNUAIRE', 'book',
    { fr: 'L\'annuaire d\'internet', kr: 'Anyè entènèt la' },
    { fr: 'Les machines se parlent avec des adresses, pas avec des noms : c\'est le DNS qui traduit. Quelle adresse IP se cache derrière `ecole.ht` ? Drapeau : TISHELL{adresse}.', kr: 'Machin yo pale youn ak lòt ak adrès, pa ak non: se DNS la ki tradui. Ki adrès IP ki dèyè `ecole.ht`? Drapo: TISHELL{adrès}.' },
    [
      { fr: 'Trois commandes interrogent le DNS : `host`, `nslookup` et `dig`.', kr: 'Twa kòmand poze DNS la kesyon: `host`, `nslookup` ak `dig`.' },
      { fr: '`host ecole.ht`', kr: '`host ecole.ht`' },
    ],
    F('203.0.113.25'));

  m('05', 1, 'VOISINS', 'users',
    { fr: 'Qui est là ?', kr: 'Kiyès ki la?' },
    { fr: 'Sur le réseau local, une machine a l\'adresse MAC `02:42:c0:a8:01:0a`. Quel est son nom ? Drapeau : TISHELL{nom}.', kr: 'Nan rezo lokal la, gen yon machin ki gen adrès MAC `02:42:c0:a8:01:0a`. Ki non li? Drapo: TISHELL{non}.' },
    [
      { fr: 'La table ARP associe chaque adresse IP du réseau local à une adresse MAC.', kr: 'Tablo ARP a mete chak adrès IP rezo lokal la ansanm ak yon adrès MAC.' },
      { fr: '`arp -a` (ou `ip n`), puis cherche la bonne ligne.', kr: '`arp -a` (oswa `ip n`), epi chèche bon liy lan.' },
    ],
    F('serveur.lan'));

  m('06', 1, 'PORT 80', 'plug',
    { fr: 'Qui écoute sur le port 80 ?', kr: 'Kiyès k ap koute sou port 80?' },
    { fr: 'Sur ta machine, un programme attend des connexions sur le port TCP 80. Quel est son nom ? Drapeau : TISHELL{nom}.', kr: 'Sou machin ou an, gen yon pwogram k ap tann koneksyon sou port TCP 80. Ki non li? Drapo: TISHELL{non}.' },
    [
      { fr: '`ss -tln` liste les ports en écoute ; l\'option `-p` ajoute le programme… mais seul root a le droit de le voir.', kr: '`ss -tln` bay lis port k ap koute; opsyon `-p` ajoute pwogram nan… men se root sèlman ki gen dwa wè l.' },
      { fr: '`sudo ss -tlnp` (ou `sudo netstat -tlnp`), ligne `0.0.0.0:80`.', kr: '`sudo ss -tlnp` (oswa `sudo netstat -tlnp`), liy `0.0.0.0:80`.' },
    ],
    F('nginx'));

  m('07', 1, 'TRAJET', 'route',
    { fr: 'Le chemin des paquets', kr: 'Chemen pakè yo' },
    { fr: 'Pour atteindre `tishell.ht`, tes paquets traversent plusieurs routeurs. Quel est le nom du 3e ? Drapeau : TISHELL{nom}.', kr: 'Pou rive sou `tishell.ht`, pakè w yo travèse plizyè routè. Ki non 3yèm lan? Drapo: TISHELL{non}.' },
    [
      { fr: '`traceroute` affiche une ligne par routeur traversé, dans l\'ordre.', kr: '`traceroute` montre yon liy pou chak routè yo travèse, nan lòd.' },
      { fr: '`traceroute tishell.ht`, ligne numéro 3.', kr: '`traceroute tishell.ht`, liy nimewo 3.' },
    ],
    F('fai-pap-1.net.ht'));

  /* ---------------- Nivo 7 — Rezo: sèvis ---------------- */
  m('08', 2, 'INTRANET', 'globe',
    { fr: 'Lire une page sans navigateur', kr: 'Li yon paj san navigatè' },
    { fr: 'Le site `intranet.lan` cache un drapeau dans le code de sa page. Affiche cette page dans le terminal.', kr: 'Sit `intranet.lan` sere yon drapo nan kòd paj li a. Fè paj sa a parèt nan tèminal la.' },
    [
      { fr: '`curl URL` télécharge une page et l\'affiche telle quelle, commentaires compris.', kr: '`curl URL` telechaje yon paj epi li montre l jan l ye a, ak kòmantè yo.' },
      { fr: '`curl intranet.lan` — ou `curl -s intranet.lan | grep TISHELL`.', kr: '`curl intranet.lan` — oswa `curl -s intranet.lan | grep TISHELL`.' },
    ],
    { type: 'flag', value: flag(8) });

  m('09', 2, 'COLIS', 'download',
    { fr: 'Télécharger un fichier', kr: 'Telechaje yon fichye' },
    { fr: `Télécharge la page d'accueil de \`tishell.ht\` et enregistre-la dans le fichier ${DIR}/page.html.`, kr: `Telechaje paj akèy \`tishell.ht\` la epi anrejistre l nan fichye ${DIR}/page.html.` },
    [
      { fr: '`wget -O FICHIER URL` et `curl -o FICHIER URL` enregistrent au lieu d\'afficher.', kr: '`wget -O FICHYE URL` ak `curl -o FICHYE URL` anrejistre olye yo montre.' },
      { fr: `\`wget -O ${DIR}/page.html tishell.ht\``, kr: `\`wget -O ${DIR}/page.html tishell.ht\`` },
    ],
    { type: 'contains', path: DIR + '/page.html', re: '<h1>TiShell OS</h1>' },
    [{ path: DIR, dir: true }], [DIR + '/page.html']);

  m('10', 2, 'SURNOM', 'tag',
    { fr: 'Donner un surnom à une machine', kr: 'Bay yon machin yon ti non' },
    { fr: 'Fais en sorte que le nom `bd` désigne la machine 192.168.1.10, en ajoutant une ligne au fichier /etc/hosts. Ensuite, `ping bd` fonctionnera.', kr: 'Fè non `bd` vle di machin 192.168.1.10, lè w ajoute yon liy nan fichye /etc/hosts. Apre sa, `ping bd` ap mache.' },
    [
      { fr: 'Une ligne de /etc/hosts s\'écrit `ADRESSE NOM`. Le fichier appartient à root : il faut `sudo`.', kr: 'Yon liy nan /etc/hosts ekri `ADRÈS NON`. Fichye a se pou root: fòk ou sèvi ak `sudo`.' },
      { fr: '`sudo nano /etc/hosts`, ou bien `echo "192.168.1.10 bd" | sudo tee -a /etc/hosts`.', kr: '`sudo nano /etc/hosts`, oswa `echo "192.168.1.10 bd" | sudo tee -a /etc/hosts`.' },
    ],
    { type: 'contains', path: '/etc/hosts', re: '^192\\.168\\.1\\.10\\s.*\\bbd\\b', flags: 'm' });

  m('11', 2, 'INVENTAIRE', 'radar',
    { fr: 'Inventaire des services', kr: 'Envantè sèvis yo' },
    { fr: 'La machine `serveur.lan` héberge une base de données MySQL. Sur quel port écoute-t-elle ? Il te faudra d\'abord installer l\'outil `nmap`. Drapeau : TISHELL{port}.', kr: 'Machin `serveur.lan` gen yon baz done MySQL sou li. Sou ki port l ap koute? Fòk ou enstale zouti `nmap` la anvan. Drapo: TISHELL{port}.' },
    [
      { fr: '`sudo apt install nmap`, puis `nmap HÔTE` liste les ports ouverts d\'une machine.', kr: '`sudo apt install nmap`, epi `nmap MACHIN` bay lis port ki louvri sou yon machin.' },
      { fr: '`nmap serveur.lan`, ligne `mysql`. Sur un vrai réseau, on ne scanne que les machines qu\'on a le droit de tester.', kr: '`nmap serveur.lan`, liy `mysql`. Sou yon vrè rezo, ou eskane sèlman machin ou gen dwa teste.' },
    ],
    F('3306'));

  K.packs.push({
    id: 'reseau',
    title: { fr: 'Le réseau', kr: 'Rezo a' },
    levelBase: 5, // ses niveaux 1 et 2 s'affichent « Niveau 6 » et « Niveau 7 », à la suite du paquet de base
    levels: [
      { fr: 'Réseau : diagnostic', kr: 'Rezo: dyagnostik' },
      { fr: 'Réseau : services', kr: 'Rezo: sèvis' },
    ],
    missions,
  });
})(globalThis);
