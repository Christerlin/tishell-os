# TiShell OS

```
================================================================
  _____   _   ____    _              _   _        ___    ____
 |_   _| (_) / ___|  | |__     ___  | | | |      / _ \  / ___|
   | |   | | \___ \  | '_ \   / _ \ | | | |     | | | | \___ \
   | |   | |  ___) | | | | | |  __/ | | | |     | |_| |  ___) |
   |_|   |_| |____/  |_| |_|  \___| |_| |_|      \___/  |____/
----------------------------------------------------------------
                Développé par Christerlin Joseph
================================================================
```

**TiShell OS se yon sistèm Linux similasyon pou aprann tèminal la.** Li mache nan nenpòt navigatè, sou telefòn, tablèt
oswa vye òdinatè, **san entènèt** e san enstale anyen.

**▶ Eseye l kounye a / Essayer maintenant : <https://christerlin.github.io/tishell-os/>**

> 🇫🇷 [Version française plus bas](#français).

![Biwo TiShell OS: panèl anlè, dock anba, ak non an an ASCII kòm fon ekran](screenshots/bureau.jpg)

| Akèy / Accueil | Tèminal / Terminal | Misyon / Missions |
|---|---|---|
| ![Tèminal la ki louvri sou banyè TiShell OS la](screenshots/accueil.jpg) | ![Kòmand ls, pwd, whoami ak mkdir nan tèminal la](screenshots/terminal.jpg) | ![Prezantasyon misyon 02 an ASCII](screenshots/mission.jpg) |

Li fèt pou etidyan ki pa ka enstale Linux: pa gen ase memwa, vityalizasyon pa mache, oswa pa gen koneksyon.

**Atansyon: se yon similasyon.** TiShell OS pa yon vrè sistèm operasyon. Li pa ranplase sistèm aparèy ou, li pa manyen
vrè fichye w yo, e pa gen anyen pou «enstale». Tout sa w fè rete andedan paj la.

## Sa ki ladan l

- **Yon biwo Linux**: panèl anlè, dock anba, fenèt ki deplase, ak yon dosye `~/Bureau` ki parèt sou biwo a.
- **Yon tèminal** ak plis pase 210 kòmand (`ls`, `cd`, `cat`, `grep`, `find`, `chmod`, `sudo`, `nano`, `apt`, `sed`, `awk`, `tar`…),
  pipe (`|`), redireksyon (`>`, `>>`, `2>`), `$(...)`, travay dèyè (`&`), jokè (`*`, `?`), varyab, alias, istwa ak konplesyon ak Tab.
- **Script bash**: `if`, `for`, `while`, `case`, fonksyon, `test`, `read`, `$1`, `$@`. Ou ka ekri yon blòk sou plizyè liy nan tèminal la.
- **Dwa avanse ak jounal**: ACL (`setfacl`, `getfacl`), SUID/SGID, `/etc/sudoers` ak `visudo`, `chage`, `journalctl`, `/var/log`, `who`, `last`, `logrotate`.
- **Disk ak estokaj**: de disk vid pou egzèsis (`/dev/sdb`, `/dev/sdc`), `fdisk`, `parted`, `mkfs`, `mount`, `/etc/fstab`, swap, kota, LVM (`pvcreate`, `vgcreate`, `lvcreate`, `lvextend`), `dd`.
  `sudo reboot` reli `/etc/fstab`: sa ki pa ladan l pa tounen.
- **Konfigirasyon rezo ak sèvis**: `ip addr add`, `ip link set`, `ip route`, `/etc/network/interfaces`, `hostnamectl`, `ufw`, `/etc/ssh/sshd_config` ak `sshd -t`,
  pwòp inite systemd ou (`daemon-reload`, `enable`, `disable`).
- **Sovgad ak zouti**: `rsync`, `zip`, `unzip`, `diff`, `cmp`, `xargs`, `at`.
- **Administrasyon sistèm, an similasyon**: lyen (`ln`), pwosesis (`ps`, `top`, `kill`, `jobs`), sèvis (`systemctl`),
  itilizatè ak gwoup (`useradd`, `usermod`, `passwd`, `su`), achiv (`tar`, `gzip`), `crontab`, `mount`, `fdisk -l`, `dpkg`, `/proc`, `/dev`.
- **Kòmand rezo sou yon rezo imajinè** (`ping`, `ip`, `ifconfig`, `netstat`, `ss`, `traceroute`, `nslookup`, `dig`, `curl`,
  `wget`, `ssh`, `nmap`): adrès yo ak repons yo envante, anyen pa soti nan aparèy la.
- **Mesaj erè yo se vrè mesaj GNU/bash yo, an angle**, pou etidyan an rekonèt yo sou yon vrè Linux.
- **Yon sistèm fichye ak pèmisyon Unix**: pwopriyetè, gwoup, `rwx`, `root`, `Permission denied`.
- **Aplikasyon Fichiers**, ki montre menm dosye ak tèminal la.
- **Plizyè tèminal**: onglet (bouton `+`) ak fenèt (bouton `⧉`). Chak onglet gen dosye kouran pa l, istorik pa l ak varyab pa l; yo tout pataje menm fichye yo ak menm sistèm nan. `exit` fèmen onglet la. Onglet yo ak fenèt yo tounen lè ou rechaje paj la.
  Sou òdinatè, liy kòmand lan konpòte l tankou nan yon vrè tèminal: kisè blòk, `Ctrl+Shift+C` pou kopye, `Ctrl+Shift+V` pou kole, klik dwat pou meni an.
- **88 misyon** sou 17 nivo: baz yo, rezo a, dwa, gwoup, itilizatè, pwosesis, zouti avanse, script bash, dwa avanse, jounal, epi disk, konfigirasyon sèvis ak sovgad. Yo tout gen endis.
  Chak misyon gen yon non kòd ak yon ikon.
  Misyon yo se yon aplikasyon apa: yo pa kòmanse toutotan etidyan an pa mande sa.
- **De lang**: fransè ak kreyòl ayisyen (bouton `KR` / `FR` nan panèl la).
- **Pwogrè a sove** nan navigatè a.

## Kijan pou louvri l

| Fason | Kijan | Pou ki moun |
|---|---|---|
| **Double-klik** | Louvri `index.html` nan navigatè a. | Yon moun ki gen dosye pwojè a. |
| **Yon sèl fichye** | `node tools/build.js` kreye `dist/tishell.html`. Voye fichye sa a pa WhatsApp, Bluetooth oswa kle USB; moun nan louvri l nan navigatè li. | Pataje nan yon klas san entènèt. |
| **Sou yon sit** | Louvri <https://christerlin.github.io/tishell-os/>, oswa mete dosye a sou pwòp sèvè wèb ou. Apre premye vizit la, paj la mache san entènèt e li ka «enstale» sou ekran telefòn nan (PWA). | Yon lekòl ki gen yon sit. |

**iPhone ak iPad:** fichye inik la pa mache sou yo. iOS louvri yon fichye HTML lokal nan yon aperçu ki pa egzekite
JavaScript. Sou iPhone, fòk paj la soti nan yon adrès wèb (twazyèm fason an, oswa sèvè lokal ki anba a).

Pou eseye sou pwòp machin ou ak yon sèvè lokal:

```bash
python3 -m http.server 8765      # epi louvri http://localhost:8765
```

Pou yon telefòn sou menm Wi-Fi a, sèvi fichye inik la epi louvri `http://<adrès-IP-òdinatè-a>:8765/tishell.html`:

```bash
node tools/build.js
python3 -m http.server 8765 --bind 0.0.0.0 --directory dist
```

## Premye pa

1. Klike sou ikon **Terminal** nan dock anba a.
2. Tape `pwd`, `ls`, `cd Documents`, `cat cours-linux.txt`.
3. `help` bay lis kòmand yo; `man ls` esplike youn an detay.
4. Klik dwat sou biwo a (oswa peze lontan sou telefòn) pou kreye yon dosye. Li parèt nan `ls ~/Bureau`.
5. Lè w pare, louvri **Missions** epi klike «Commencer les missions».

Pou rekòmanse a zewo: `tishell reset --wi` nan tèminal la, oswa bouton ki nan aplikasyon **Aide** a.

## Pou pwofesè

### Ajoute pwòp misyon ou

Yon pakè misyon se yon senp fichye JSON. Gade [CONTRIBUTING.md](CONTRIBUTING.md) pou fòma a ak
[packs/egzanp.json](packs/egzanp.json) pou yon egzanp. Etidyan an chaje l ak:

```
tishell pake https://sit-ou.example/pake-mwen.json
```

Pakè a verifye sevèman anvan li aksepte (li pa janm egzekite kòd), epi li rete disponib san entènèt apre sa.

### Sèvè klasman (opsyonèl)

TiShell OS pa bay okenn sèvè. Si w vle yon klasman, ou dwe ekri yon ti sèvè ki respekte kontra sa a:

| Rekèt | Kò / repons |
|---|---|
| `POST {sèvè}/api/progress` | Kò JSON: `{"name": "Ana", "solved": ["baz:01", "baz:02"], "count": 2, "total": 20, "hints": 1, "version": "0.1.0", "ts": 1790000000000}`. Nenpòt repons `2xx` ki gen JSON ladan l vle di «resevwa». |
| `GET {sèvè}/api/leaderboard` | Repons JSON: `[{"name": "Ana", "count": 12}, …]` oswa `{"entries": [...]}`. Paj la montre 20 premye yo. |

Sèvè a dwe otorize CORS (`Access-Control-Allow-Origin: *`, antèt `Content-Type`, ak rekèt `OPTIONS`).

Etidyan an konfigire l konsa: `tishell non Ana`, `tishell sèvè https://sèvè-ou.example`, `tishell sync`, `tishell klasman`.

**Limit pou konnen:** non an se etidyan an ki chwazi l, e drapo yo menm pou tout moun. Klasman an se yon jwèt pou
motive klas la, pa yon egzamen: pa sèvi avè l pou bay nòt.

## Devlopman

Pa gen okenn depandans. Kòd la se script klasik ki tache sou `globalThis.TiShell`, pou paj la ka mache an double-klik.

```
index.html            paj la
css/style.css         estil biwo a
js/util.js            zouti (glob, base64, koulè, PRNG)
js/commands.js        kòmand baz yo ak rezo a + paj man
js/textutils.js       sed, awk, tar, gzip
js/sysadmin.js        lyen, pwosesis, sèvis, itilizatè, disk, pakè
js/flow.js            script bash: if, for, while, case, fonksyon, test, read
js/secu.js            ACL, SGID, sudoers, chage, jounal (journalctl, last, logrotate)
js/disk.js            disk: fdisk, parted, mkfs, mount, fstab, swap, kota, LVM, dd
js/config.js          ip, ufw, hostnamectl, sshd_config, inite systemd, rsync, zip, diff, xargs, at
js/vfs.js             sistèm fichye vityèl ak pèmisyon
js/shell.js           shell la (pipe, redireksyon, varyab, glob)
js/i18n.js            tèks fr / kr, bandwòl ASCII
js/challenges.js      motè misyon yo + kòmand jwèt
challenges/baz.js     20 misyon baz yo
challenges/reseau.js  11 misyon rezo yo
challenges/admin.js   25 misyon sou dwa, gwoup, itilizatè, pwosesis, zouti
challenges/avance.js  16 misyon sou script bash, dwa avanse, jounal
challenges/systeme.js 16 misyon sou disk, konfigirasyon rezo ak sèvis, sovgad
js/online.js          sovgad, pakè JSON, senkronizasyon
js/app.js             biwo a (fenèt, tèminal, fichye, misyon, editè)
sw.js                 service worker (mòd san entènèt)
tools/                build.js, icons.js, repl.js
test/run.js           tès yo
```

```bash
node test/run.js      # tout tès yo (shell, rezo, 88 misyon yo nan 2 lang, pakè, PWA, build)
node tools/repl.js    # tèminal la nan Node, san navigatè
node tools/build.js   # dist/tishell.html, yon sèl fichye
node tools/icons.js   # rejenere ikon yo
```

Lè w chanje yon fichye paj la, ogmante `VERSION` nan `sw.js`, sinon navigatè ki te deja vizite sit la ap kenbe ansyen vèsyon an.

## Lisans

[MIT](LICENSE) — © 2026 Christerlin Joseph.

---

# Français

**TiShell OS est un système Linux simulé pour apprendre le terminal.** Il fonctionne dans n'importe quel navigateur,
sur téléphone, tablette ou vieil ordinateur, **sans internet** et sans rien installer.

Il s'adresse aux étudiants qui ne peuvent pas installer Linux : mémoire insuffisante, virtualisation impossible,
pas de connexion.

**Attention : c'est une simulation.** TiShell OS n'est pas un vrai système d'exploitation. Il ne remplace pas le système
de ton appareil, ne touche pas à tes vrais fichiers, et il n'y a rien à « installer ». Tout reste dans la page.

## Contenu

- **Un bureau Linux** : panneau en haut, dock en bas, fenêtres déplaçables, et un dossier `~/Bureau` affiché sur le bureau.
- **Un terminal** avec plus de 210 commandes (`ls`, `cd`, `cat`, `grep`, `find`, `chmod`, `sudo`, `nano`, `apt`, `sed`, `awk`, `tar`…),
  les pipes, les redirections, `$(...)`, les tâches de fond (`&`), les jokers, les variables, les alias, l'historique et la complétion par Tab.
- **Plusieurs terminaux** : onglets (bouton `+`) et fenêtres (bouton `⧉`). Chaque onglet a son dossier courant, son historique et ses variables ; tous partagent les mêmes fichiers et le même système. `exit` ferme l'onglet. Les onglets et les fenêtres reviennent au rechargement de la page.
  Sur ordinateur, la ligne de commande se comporte comme dans un vrai terminal : curseur bloc, `Ctrl+Shift+C` pour copier, `Ctrl+Shift+V` pour coller, clic droit pour le menu.
- **Les scripts bash** : `if`, `for`, `while`, `case`, fonctions, `test`, `read`, `$1`, `$@`. Un bloc peut s'écrire sur plusieurs lignes dans le terminal.
- **Les droits avancés et les journaux** : ACL (`setfacl`, `getfacl`), SUID/SGID, `/etc/sudoers` et `visudo`, `chage`, `journalctl`, `/var/log`, `who`, `last`, `logrotate`.
- **Les disques et le stockage** : deux disques vides pour s'exercer (`/dev/sdb`, `/dev/sdc`), `fdisk`, `parted`, `mkfs`, `mount`, `/etc/fstab`, swap, quotas, LVM (`pvcreate`, `vgcreate`, `lvcreate`, `lvextend`), `dd`.
  `sudo reboot` relit `/etc/fstab` : ce qui n'y figure pas ne revient pas.
- **La configuration du réseau et des services** : `ip addr add`, `ip link set`, `ip route`, `/etc/network/interfaces`, `hostnamectl`, `ufw`, `/etc/ssh/sshd_config` et `sshd -t`,
  ses propres unités systemd (`daemon-reload`, `enable`, `disable`).
- **La sauvegarde et les outils** : `rsync`, `zip`, `unzip`, `diff`, `cmp`, `xargs`, `at`.
- **L'administration système, en simulation** : liens (`ln`), processus (`ps`, `top`, `kill`, `jobs`), services (`systemctl`),
  utilisateurs et groupes (`useradd`, `usermod`, `passwd`, `su`), archives (`tar`, `gzip`), `crontab`, `mount`, `fdisk -l`, `dpkg`, `/proc`, `/dev`.
- **Des commandes réseau sur un réseau imaginaire** (`ping`, `ip`, `ifconfig`, `netstat`, `ss`, `traceroute`, `nslookup`,
  `dig`, `curl`, `wget`, `ssh`, `nmap`) : adresses et réponses sont fictives, rien ne sort de l'appareil.
- **Les messages d'erreur sont ceux de GNU/bash, en anglais**, pour que l'étudiant les reconnaisse sur un vrai Linux.
- **Un système de fichiers avec les permissions Unix** : propriétaire, groupe, `rwx`, `root`, `Permission denied`.
- **L'application Fichiers**, qui montre les mêmes dossiers que le terminal.
- **88 missions** sur 17 niveaux (les bases, le réseau, les droits, les groupes, les utilisateurs, les processus, les outils avancés, les scripts bash, les droits avancés, les journaux, puis les disques, la configuration des services et les sauvegardes), avec des indices, un nom de code et une icône chacune. Les missions sont une application à part : rien ne démarre tant que
  l'étudiant ne le demande pas.
- **Deux langues** : français et créole haïtien (bouton `KR` / `FR`).
- **La progression est enregistrée** dans le navigateur.

## Comment l'ouvrir

| Méthode | Comment | Pour qui |
|---|---|---|
| **Double-clic** | Ouvrir `index.html` dans le navigateur. | Quelqu'un qui a le dossier du projet. |
| **Fichier unique** | `node tools/build.js` crée `dist/tishell.html`. Ce fichier s'envoie par WhatsApp, Bluetooth ou clé USB et s'ouvre dans le navigateur. | Partager dans une classe sans internet. |
| **Sur un site** | Ouvrir <https://christerlin.github.io/tishell-os/>, ou déposer le dossier sur ton propre serveur web. Après la première visite, la page fonctionne hors ligne et peut être ajoutée à l'écran d'accueil du téléphone (PWA). | Une école qui a un site. |

**iPhone et iPad :** le fichier unique n'y fonctionne pas. iOS ouvre un fichier HTML local dans un aperçu qui n'exécute
pas JavaScript. Sur iPhone, la page doit venir d'une adresse web (troisième méthode, ou un serveur local).

## Premiers pas

1. Clique sur l'icône **Terminal** dans le dock.
2. Tape `pwd`, `ls`, `cd Documents`, `cat cours-linux.txt`.
3. `help` liste les commandes ; `man ls` en explique une en détail.
4. Clic droit sur le bureau (appui long sur téléphone) pour créer un dossier. Il apparaît dans `ls ~/Bureau`.
5. Quand tu es prêt, ouvre **Missions** et clique « Commencer les missions ».

Pour tout remettre à zéro : `tishell reset --oui` dans le terminal, ou le bouton de l'application **Aide**.

## Pour les enseignants

**Ajouter ses propres missions** : un paquet de missions est un simple fichier JSON, décrit dans
[CONTRIBUTING.md](CONTRIBUTING.md) ; exemple dans [packs/egzanp.json](packs/egzanp.json). L'étudiant le charge avec
`tishell paquet https://ton-site.example/mon-paquet.json`. Le paquet est validé strictement (aucun code n'est exécuté)
et reste disponible hors ligne.

**Serveur de classement (facultatif)** : TiShell OS ne fournit pas de serveur. Le contrat à respecter :

| Requête | Corps / réponse |
|---|---|
| `POST {serveur}/api/progress` | Corps JSON : `{"name", "solved": ["baz:01", …], "count", "total", "hints", "version", "ts"}`. Toute réponse `2xx` contenant du JSON vaut accusé de réception. |
| `GET {serveur}/api/leaderboard` | Réponse JSON : `[{"name", "count"}, …]` ou `{"entries": [...]}`. Les 20 premiers sont affichés. |

Le serveur doit autoriser CORS (`Access-Control-Allow-Origin: *`, en-tête `Content-Type`, requêtes `OPTIONS`).
Côté étudiant : `tishell nom Ana`, `tishell serveur https://ton-serveur.example`, `tishell sync`, `tishell classement`.

**Limite à connaître :** le nom est déclaré par l'étudiant et les drapeaux sont les mêmes pour tous. Le classement est
un jeu pour motiver la classe, pas un examen : ne t'en sers pas pour noter.

## Développement

Aucune dépendance. Le code est fait de scripts classiques attachés à `globalThis.TiShell`, pour que la page s'ouvre en
double-clic. L'arborescence et les commandes (`node test/run.js`, `node tools/repl.js`, `node tools/build.js`) sont
décrites dans la partie créole ci-dessus. Pense à augmenter `VERSION` dans `sw.js` à chaque modification.

## Licence

[MIT](LICENSE) — © 2026 Christerlin Joseph.
