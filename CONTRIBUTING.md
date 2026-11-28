# Kontribye nan TiShell OS / Contribuer à TiShell OS

Mèsi paske w vle ede! Dokiman sa a an fransè, paske se lang kòd la ak kòmantè teknik yo. Ou ka ouvri yon «issue» oswa yon
«pull request» an kreyòl, an fransè oswa an angle.

Merci de vouloir aider ! La façon la plus simple de contribuer est d'**écrire un paquet de missions** : c'est un fichier
JSON, sans une ligne de code.

## Écrire un paquet de missions

Pars de [packs/egzanp.json](packs/egzanp.json). Un paquet a cette forme :

```json
{
  "id": "mon-paquet",
  "title": { "fr": "Mon paquet", "kr": "Pakè mwen" },
  "levels": [{ "fr": "Niveau 1", "kr": "Nivo 1" }],
  "missions": [
    {
      "id": "premiere",
      "code": "PREMIERE",
      "icon": "search",
      "level": 1,
      "title": { "fr": "…", "kr": "…" },
      "goal": { "fr": "Ce que l'étudiant doit faire.", "kr": "Sa etidyan an dwe fè." },
      "hints": [{ "fr": "Un premier indice.", "kr": "Yon premye endis." }],
      "setup": [{ "path": "~/mon-paquet/notes.txt", "content": "bonjour\n" }],
      "check": { "type": "contains", "path": "~/mon-paquet/copie.txt", "re": "bonjour" },
      "clean": ["~/mon-paquet/copie.txt"]
    }
  ]
}
```

`code` est le nom de code affiché en majuscules (16 caractères au plus : majuscules sans accent, chiffres, espaces,
tirets). `icon` est l'une des icônes fournies : `compass`, `flag`, `ghost`, `space`, `dash`, `search`, `folder`, `copy`,
`trash`, `lines`, `basket`, `hash`, `code`, `list`, `dollar`, `lock`, `play`, `crown`, `redirect`, `target`, `pin`,
`gateway`, `signal`, `book`, `users`, `plug`, `route`, `globe`, `download`, `tag`, `radar`, `key`, `shield`, `mask`, `tack`,
`userplus`, `userminus`, `idcard`, `eye`, `moon`, `power`, `clock`, `link`, `swap`, `columns`, `box`, `prompt`.
Les deux sont facultatifs (sans `icon`, la mission reçoit le drapeau).

Tout texte destiné à l'étudiant (`title`, `goal`, `hints`, `levels`, `content`) peut être une chaîne, ou un objet
`{ "fr": "…", "kr": "…" }`. Donne les deux langues quand tu peux.

### `setup` : ce qui est installé

| Entrée | Effet |
|---|---|
| `{ "path": "~/a/b.txt", "content": "…" }` | Crée le fichier (et les dossiers parents). |
| `{ "path": "~/a", "dir": true }` | Crée un dossier vide. |
| `"mode": "600"` | Permissions en octal (défaut `644`, ou `755` pour un dossier). |
| `"owner": "root"` | Propriétaire : `etidyan` (défaut), `root`, `bandi` ou `www-data`. |
| `{ "env": { "NOM": "valeur" } }` | Définit une variable d'environnement. |
| `{ "group": "equipe", "members": ["etidyan"] }` | Crée un groupe et y ajoute des utilisateurs existants. |
| `"grp": "equipe"` | Sur un fichier : son groupe (créé plus haut dans le même `setup`). |

Les chemins sont absolus ou commencent par `~` (le dossier personnel de `etidyan`). `clean` liste ce que
`mission recommencer` efface avant de réinstaller.

### `check` : quand la mission est réussie

| Type | Réussi quand… |
|---|---|
| `{ "type": "flag", "value": "TISHELL{…}" }` | l'étudiant soumet ce drapeau (`soumettre`). |
| `{ "type": "cmd", "re": "^pwd$" }` | la dernière commande tapée correspond à l'expression régulière. |
| `{ "type": "output", "re": "…" }` | la sortie de la dernière commande correspond. |
| `{ "type": "cwd", "path": "~/a" }` | l'étudiant se trouve dans ce dossier. |
| `{ "type": "exists", "path": "…", "kind": "file" }` | le fichier (`file`) ou le dossier (`dir`) existe. |
| `{ "type": "missing", "path": "…" }` | le chemin n'existe plus. |
| `{ "type": "contains", "path": "…", "re": "…" }` | le contenu du fichier correspond. |
| `{ "type": "lacks", "path": "…", "re": "…" }` | le fichier existe et ne contient PAS le motif. |
| `{ "type": "mode", "path": "…", "mode": "444" }` | les permissions valent exactement `444` ; ou `"has": "u+x"`. |
| `{ "type": "owner", "path": "…", "user": "…", "group": "…" }` | le propriétaire et/ou le groupe du fichier sont ceux indiqués. |
| `{ "type": "user", "name": "ana", "groups": ["sudo"] }` | le compte existe et appartient à ces groupes ; `"exists": false` : il n'existe plus. |
| `{ "type": "group", "name": "etudiants" }` | le groupe existe (`"exists": false` : il n'existe plus). |
| `{ "type": "service", "name": "nginx", "active": false }` | le service (`ssh`, `nginx`, `cron`, `cups`) est arrêté, ou démarré avec `true`. |
| `{ "type": "acl", "path": "…", "user": "bandi", "perm": "r" }` | une ACL donne exactement ce droit à l'utilisateur (ou `"group": "…"` pour un groupe). |
| `{ "type": "sudo", "user": "bandi", "cmd": "systemctl", "allowed": true }` | `/etc/sudoers` autorise (ou, avec `false`, n'autorise pas) cet utilisateur à lancer la commande avec sudo. |
| `{ "type": "link", "path": "…", "target": "…" }` | `path` est un lien symbolique qui mène bien à `target`. |
| `{ "type": "all", "of": [ … ] }` | toutes les vérifications de la liste sont vraies. |

Les expressions régulières acceptent `"flags"` (`i`, `m`, `s`, `u`).

### Limites imposées aux paquets chargés par URL

Un paquet vient d'internet : il est validé strictement et **aucun code n'est jamais exécuté**.

- `id` du paquet : `^[a-z0-9-]{1,40}$` ; `id` de mission : `^[a-z0-9-]{1,20}$`, unique dans le paquet.
- 100 missions au plus ; 200 entrées `setup` et 10 indices par mission.
- 100 Ko par fichier, 1 Mo de texte au total.
- Expressions régulières : 200 caractères au plus, sans répétitions imbriquées (`(a+)+`, `(a|aa)*`) ni références
  arrière (`\1`), pour qu'un paquet ne puisse pas bloquer le navigateur.
- Tout champ inconnu est ignoré. Pas de `gen` : seul le paquet intégré peut générer du contenu par programme.

### Tester ton paquet

```bash
python3 -m http.server 8765
```

Puis, dans le terminal de TiShell OS :

```
tishell paquet http://localhost:8765/packs/mon-paquet.json
mission liste
```

Un paquet refusé affiche la raison (`Paquet refusé — missions[0].check: …`). Résous chaque mission toi-même, en
partant d'une session neuve (`tishell reset --oui`), avant de le partager.

## Modifier le code

Règles du projet — elles viennent toutes de l'objectif « ça marche hors ligne, sur n'importe quel appareil » :

- **Pas de modules ES, pas de bundler, aucune dépendance.** Scripts classiques attachés à `globalThis.TiShell`.
  `index.html` doit s'ouvrir en double-clic.
- **Les messages d'erreur des commandes sont ceux de GNU/bash, en anglais.** Les textes pédagogiques (missions, `man`,
  `help`, indices) existent en français **et** en créole.
- **Les noms de fichiers et de dossiers du système simulé sont en français**, sans accent.
- **`localStorage` toujours dans un `try/catch`** (voir `K.store` dans `js/online.js`).
- **Jamais de `innerHTML`** avec du texte venant de l'utilisateur ou d'un paquet : `textContent` uniquement.

Ajouter une commande, dans `js/commands.js` :

```js
C.bonjour = function (ctx) {          // ctx : sh, fs, user, args, stdin, tty, out(), err(), abs(), action()
  ctx.out('Bonjour ' + (ctx.args[0] || ctx.user) + '\n');
  return 0;                           // code de sortie
};
doc('bonjour', 'bonjour [NOM]', 'Dit bonjour.', 'Di bonjou.', ['bonjour Ana']);
```

Chaque commande doit avoir sa page `man` dans les deux langues : un test le vérifie.

Avant d'envoyer une modification :

```bash
node test/run.js       # doit se terminer par « ✔ … tès pase, 0 echwe »
node tools/build.js    # le fichier unique doit encore se construire
```

Si tu modifies un fichier servi par la page, augmente `VERSION` dans `sw.js`.

## Licence

En contribuant, tu acceptes que ta contribution soit publiée sous la [licence MIT](LICENSE) du projet.
