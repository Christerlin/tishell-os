#!/usr/bin/env node
/* TiShell — tès (Node, san framework): `npm test` */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const SCRIPTS = ['js/util', 'js/commands', 'js/vfs', 'js/shell', 'js/i18n', 'js/challenges', 'challenges/baz', 'challenges/reseau', 'js/online'];

function boot(lang, opts) {
  const ctx = vm.createContext({ console, TextEncoder, TextDecoder, btoa, atob });
  SCRIPTS.forEach((f) => {
    const p = path.join(root, f + '.js');
    vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
  });
  const K = ctx.TiShell;
  if (lang) K.i18n.set(lang);
  const sh = new K.Shell(new K.VFS());
  const game = new K.Game(sh);
  if (!opts || !opts.idle) game.start();
  return { K, sh, game };
}

const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; return; }
  fail++;
  console.log(`✘ ${name}${detail !== undefined ? '\n    ' + detail : ''}`);
}

function session(lang, opts) {
  const env = boot(lang, opts);
  env.run = (line) => {
    const r = env.sh.run(line);
    const res = {
      out: strip(r.chunks.filter((c) => !c.err).map((c) => c.s).join('')),
      err: strip(r.chunks.filter((c) => c.err).map((c) => c.s).join('')),
      code: r.code, actions: r.actions, ev: env.game.after(line),
    };
    return res;
  };
  env.eq = (line, exp, code) => {
    const r = env.run(line);
    ok(r.out + r.err === exp && (code === undefined || r.code === code), line,
      `got ${JSON.stringify(r.out + r.err)} (${r.code})\n    exp ${JSON.stringify(exp)}${code === undefined ? '' : ` (${code})`}`);
  };
  return env;
}

/* ---------------- 1. Shell: pipe, redireksyon, glob, pèmisyon ---------------- */
{
  const s = session();
  const BS = String.fromCharCode(92);
  s.eq('pwd', '/home/etidyan\n', 0);
  s.eq('/usr/bin/pwd', '/home/etidyan\n', 0);
  s.eq('which ls', '/usr/bin/ls\n', 0);
  s.eq('X=5 env | grep ^X=', 'X=5\n');
  s.eq('echo "[$X]"', '[]\n');
  s.eq('Y=7; echo $Y', '7\n');
  s.eq('echo $NOPE a', 'a\n');
  s.eq('cd Documents && pwd; cd -', '/home/etidyan/Documents\n/home/etidyan\n');
  s.eq('cd /nope', 'bash: cd: /nope: No such file or directory\n', 1);
  s.eq('ls | cat', 'Bureau\nDocuments\nImages\nlisez-moi.txt\nmissions\nTelechargements\n');
  s.eq('ls nope', "ls: cannot access 'nope': No such file or directory\n", 2);
  s.eq('ls /root', "ls: cannot open directory '/root': Permission denied\n", 2);
  s.eq('false || echo wi; true && echo non', 'wi\nnon\n');
  s.eq('echo a > /tmp/f; echo b >> /tmp/f; cat < /tmp/f', 'a\nb\n');
  s.eq('ls nope 2> /tmp/e; cat /tmp/e', "ls: cannot access 'nope': No such file or directory\n");
  s.eq('ls nope 2>&1 | wc -l', '1\n');
  s.eq('ls nope > /dev/null 2>&1; echo $?', '2\n');
  s.eq('echo x > /etc/nope', 'bash: /etc/nope: Permission denied\n', 1);
  s.eq('echo -e "b\\na\\nb\\nc" > f.txt; sort f.txt | uniq -u', 'a\nc\n');
  s.eq('sort f.txt | uniq -c', '      1 a\n      2 b\n      1 c\n');
  s.eq('wc -l f.txt', '4 f.txt\n');
  s.eq('cat f.txt | wc', '      4       4       8\n');
  s.eq('head -n 2 f.txt | tail -n 1', 'a\n');
  s.eq('tail -n +3 f.txt', 'b\nc\n');
  s.eq('grep -n b f.txt', '1:b\n3:b\n');
  s.eq('grep -c b f.txt; grep -v b f.txt', '2\na\nc\n');
  s.eq('grep zzz f.txt', '', 1);
  s.eq('grep -E "^(a|c)$" f.txt', 'a\nc\n');
  s.eq('grep "a' + BS + '|c" f.txt', 'a\nc\n');
  s.eq('echo Bonjou | base64', 'Qm9uam91Cg==\n');
  s.eq('echo Qm9uam91Cg== | base64 -d', 'Bonjou\n');
  s.eq('echo bonjou | tr a-z A-Z', 'BONJOU\n');
  s.eq('echo a1b2 | tr -d "[:digit:]"', 'ab\n');
  s.eq('cut -d: -f1,3 /etc/passwd | head -2', 'root:0\netidyan:1000\n');
  s.eq('sort -t: -k3 -n -r /etc/passwd | cut -d: -f1 | head -1', 'bandi\n');
  s.eq('seq 2 2 6 | tr "' + BS + 'n" " "', '2 4 6 ');
  s.eq('touch a.tmp b.tmp c.txt; rm *.tmp; ls *.txt | cat', 'c.txt\nf.txt\nlisez-moi.txt\n');
  s.eq('echo *.nope', '*.nope\n');
  s.eq('echo "echo OK $1" > s.sh; ./s.sh', 'bash: ./s.sh: Permission denied\n', 126);
  s.eq('chmod u+x s.sh && ./s.sh; ls -l s.sh | cut -c1-10', 'OK\n-rwxr--r--\n');
  s.eq('chmod 000 f.txt; cat f.txt', 'cat: f.txt: Permission denied\n', 1);
  s.eq('chmod 644 f.txt; chmod 777 /etc/passwd', "chmod: changing permissions of '/etc/passwd': Operation not permitted\n", 1);
  s.eq('chown bandi f.txt', "chown: changing ownership of 'f.txt': Operation not permitted\n", 1);
  s.eq('cat /etc/shadow', 'cat: /etc/shadow: Permission denied\n', 1);
  s.eq('sudo head -1 /etc/shadow | cut -d: -f1', 'root\n');
  s.eq('rm /etc/passwd', "rm: cannot remove '/etc/passwd': Permission denied\n", 1);
  s.eq('rm -rf /', "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n", 1);
  s.eq('mkdir -p p/src; cp -r p p2; mv p2 p/; find p -type d', 'p\np/p2\np/p2/src\np/src\n');
  s.eq('rm p', "rm: cannot remove 'p': Is a directory\n", 1);
  s.eq('find Documents -type f -exec cat {} ' + BS + '; | wc -l', '2\n');
  s.eq('find /home -maxdepth 1 -user bandi', '/home/bandi\n');
  s.eq('cowsay hi', "Command 'cowsay' not found, but can be installed with:\n\nsudo apt install cowsay\n", 127);
  s.run('sudo apt install cowsay');
  s.eq('which cowsay; cowsay hi | head -2', '/usr/bin/cowsay\n ____\n< hi >\n');
  s.eq('sudo -i; whoami; pwd; exit; whoami', 'root\n/root\nlogout\netidyan\n');
  s.eq('type cd ls ll', "cd is a shell builtin\nls is /usr/bin/ls\nll is aliased to `ls -la'\n");
  s.eq('lss', 'bash: lss: command not found\nPeut-être voulais-tu dire : ls\n', 127);
  s.eq('echo "a', "bash: unexpected EOF while looking for matching `\"'\n", 2);
  s.eq('!!', "echo \"a\nbash: unexpected EOF while looking for matching `\"'\n", 2);
  ok(s.sh.complete('cat li').line === 'cat lisez-moi.txt ', 'konplesyon fichye');
  ok(s.sh.complete('mis').line === 'mis' && s.sh.complete('misy').line === 'misyon ', 'konplesyon kòmand');
  const noman = Object.keys(s.K.commands).filter((n) => !s.K.man[n]);
  ok(!noman.length, 'chak kòmand gen paj man', noman.join(' '));
  const half = Object.keys(s.K.man).filter((n) => !s.K.man[n].fr || !s.K.man[n].kr);
  ok(!half.length, 'paj man yo an fr AK kr', half.join(' '));
}

/* ---------------- 1b. Kòmand rezo yo (similasyon) ---------------- */
{
  const s = session('fr', { idle: true });
  const r = (l) => s.run(l);
  let p = r('ping -c 3 tishell.ht');
  ok(p.code === 0 && /^PING tishell\.ht \(203\.0\.113\.10\) 56\(84\) bytes of data\.\n(64 bytes from tishell\.ht \(203\.0\.113\.10\): icmp_seq=\d ttl=54 time=[\d.]+ ms\n){3}\n--- tishell\.ht ping statistics ---\n3 packets transmitted, 3 received, 0% packet loss, time \d+ms\nrtt min\/avg\/max\/mdev = [\d.\/]+ ms\n$/.test(p.out), 'ping: fòma GNU', p.out);
  ok(r('ping -c 3 tishell.ht').out === p.out, 'ping: menm repons chak fwa (detèminis)');
  ok(r('ping 192.168.1.1 | grep -c "64 bytes"').out === '4\n', 'ping: 4 pakè pa defo');
  p = r('ping -c 2 192.168.1.77');
  ok(p.code === 1 && /Destination Host Unreachable/.test(p.out) && /100% packet loss/.test(p.out), 'ping: machin ki pa egziste');
  s.eq('ping nope.example', 'ping: nope.example: Name or service not known\n', 2);
  s.eq('ping', 'ping: usage error: Destination address required\n', 2);
  s.eq('hostname -I', '192.168.1.42\n');
  s.eq('ip a | grep "inet " | cut -d" " -f6', '127.0.0.1/8\n192.168.1.42/24\n');
  s.eq('ip r | head -1 | cut -d" " -f1-3', 'default via 192.168.1.1\n');
  s.eq('ip xyz', 'Object "xyz" is unknown, try "ip help".\n', 1);
  s.eq('ifconfig eth0 | grep -c 192.168.1.42; ifconfig wlan9', '1\nwlan9: error fetching interface information: Device not found\n', 1);
  s.eq('arp -a | wc -l; route -n | tail -2 | cut -c1-11', '4\n0.0.0.0    \n192.168.1.0\n');
  s.eq('netstat -tln | grep -c LISTEN; ss -tln | grep -c LISTEN; sudo ss -tlnp | grep -c nginx', '4\n4\n1\n');
  s.eq('host ecole.ht; host nope.ht', 'ecole.ht has address 203.0.113.25\nHost nope.ht not found: 3(NXDOMAIN)\n', 1);
  s.eq('dig +short tishell.ht; nslookup tishell.ht | tail -3 | head -2', '203.0.113.10\nName:\ttishell.ht\nAddress: 203.0.113.10\n');
  ok(/status: NXDOMAIN/.test(r('dig nope.ht').out) && /ANSWER SECTION:\ntishell\.ht\.\t\t300\tIN\tA\t203\.0\.113\.10/.test(r('dig tishell.ht').out), 'dig: repons ak NXDOMAIN');
  s.eq('traceroute serveur.lan | wc -l; traceroute tishell.ht | tail -1 | cut -c1-31', '2\n 6  tishell.ht (203.0.113.10)  \n');
  s.eq('curl -s tishell.ht | grep -c "<h1>TiShell OS</h1>"; curl -I ecole.ht | head -1', '1\nHTTP/1.1 200 OK\n');
  s.eq('curl localhost', '<h1>TiShell</h1>\n');
  s.eq('echo bonjou | sudo tee /var/www/html/a.txt > /dev/null; curl localhost/a.txt; curl -s localhost/nope | grep -c 404', 'bonjou\n2\n');
  s.eq('curl nope.ht', 'curl: (6) Could not resolve host: nope.ht\n', 6);
  s.eq('curl imprimante.lan:22', 'curl: (7) Failed to connect to imprimante.lan port 22 after 0 ms: Connection refused\n', 7);
  s.eq('curl -o p.html tishell.ht; wc -l p.html; wget -q ecole.ht; grep -c Linux index.html; wget -q nope.ht', '9 p.html\n1\n', 4);
  ok(/Saving to: ‘index.html’/.test(r('wget tishell.ht').err) && /ERROR 404/.test(r('wget tishell.ht/nope').err), 'wget: mesaj yo');
  s.eq('ssh serveur.lan 2>&1 | head -1; ssh root@imprimante.lan; ssh nope.ht', 'etidyan@serveur.lan: Permission denied (publickey,password).\nssh: connect to host imprimante.lan port 22: Connection refused\nssh: Could not resolve hostname nope.ht: Name or service not known\n', 255);
  s.eq('nmap serveur.lan', "Command 'nmap' not found, but can be installed with:\n\nsudo apt install nmap\n", 127);
  r('sudo apt install nmap');
  s.eq('nmap serveur.lan | grep open', '22/tcp   open  ssh\n80/tcp   open  http\n3306/tcp open  mysql\n');
  s.eq('nmap -sn 192.168.1.0/24 | grep -c "Host is up"; nmap -sn 192.168.1.0/24 | tail -1 | cut -d" " -f3-8', '5\n256 IP addresses (5 hosts up)\n');
  s.eq('echo "192.168.1.10 bd" | sudo tee -a /etc/hosts > /dev/null; ping -c 1 bd | head -1', 'PING bd (192.168.1.10) 56(84) bytes of data.\n');
  delete s.sh.fs.get('/usr/bin').c.ping; delete s.sh.fs.get('/bin').c.ping;
  ok(r('which ping').code === 1 && s.sh.fs.syncBins() === 2 && r('which ping').out === '/usr/bin/ping\n', 'syncBins: ansyen sovgad resevwa nouvo kòmand yo');
  ok(/Réseau simulé/.test(r('man ping').out) && /Réseau \(simulé\)/.test(r('help').out), 'man ak help di rezo a se yon similasyon');
}

/* ---------------- 2. 20 misyon yo, ak vrè kòmand ---------------- */
const FLAG = /TISHELL\{[^}\s]+\}/;
const SOLVE = {
  'baz:01': (s) => s.run('pwd'),
  'baz:02': (s) => { s.run('cd ~/missions/02'); s.run('ls'); return 'cat drapeau.txt'; },
  'baz:03': (s) => { s.run('cd ~/missions/03'); ok(/\.drapeau_cache/.test(s.run('ls -a').out), '03: ls -a montre fichye kache a'); return 'cat .drapeau_cache'; },
  'baz:04': (s) => { s.run('cd ~/missions/04'); return 'cat "drapeau avec espaces.txt"'; },
  'baz:05': (s) => { s.run('cd ~/missions/05'); return 'cat ./-'; },
  'baz:06': (s) => 'cat ' + s.run('find ~/missions/06 -name drapeau.txt').out.trim(),
  'baz:07': (s) => { s.run('mkdir -p ~/projet/src'); return s.run('touch ~/projet/README.md'); },
  'baz:08': (s) => { s.run('cd ~/missions/08'); s.run('cp original.txt copie.txt'); return s.run('mv vieux.log archives/'); },
  'baz:09': (s) => { s.run('cd ~/missions/09'); return s.run('rm *.tmp'); },
  'baz:10': () => 'grep SECRET ~/missions/10/journal.log',
  'baz:11': (s) => 'echo TISHELL{' + s.run('sort ~/missions/11/marche.txt | uniq -u').out.trim() + '}',
  'baz:12': (s) => 'echo TISHELL{' + s.run('cat ~/missions/12/inscriptions.txt | wc -l').out.trim() + '}',
  'baz:13': () => 'base64 -d ~/missions/13/message.b64',
  'baz:14': () => 'head -n 137 ~/missions/14/drapeaux.txt | tail -n 1',
  'baz:15': () => 'echo $SECRET',
  'baz:16': (s) => { ok(s.run('cat ~/missions/16/cadenas.txt').code === 1, '16: fichye a pa ka li anvan chmod'); s.run('chmod u+r ~/missions/16/cadenas.txt'); return 'cat ~/missions/16/cadenas.txt'; },
  'baz:17': (s) => { s.run('cd ~/missions/17'); ok(s.run('./lancer.sh').code === 126, '17: Permission denied anvan chmod'); s.run('chmod +x lancer.sh'); return s.run('./lancer.sh'); },
  'baz:18': (s) => { ok(s.run('cat /root/drapeau.txt').code === 1, '18: /root fèmen san sudo'); return 'sudo cat /root/drapeau.txt'; },
  'baz:19': (s) => s.run('ls /etc > ~/missions/19/resultat.txt'),
  'reseau:01': (s) => 'echo TISHELL{' + s.run('ip a | grep "inet " | tail -1 | cut -d" " -f6 | cut -d/ -f1').out.trim() + '}',
  'reseau:02': (s) => 'echo TISHELL{' + s.run('ip r | head -1 | cut -d" " -f3').out.trim() + '}',
  'reseau:03': (s) => { ok(!s.run('ping -c 2 192.168.1.77').ev, 'reseau 03: yon ping ki echwe pa valide'); return s.run('ping -c 3 serveur.lan'); },
  'reseau:04': (s) => 'echo TISHELL{' + s.run('host ecole.ht | cut -d" " -f4').out.trim() + '}',
  'reseau:05': (s) => 'echo TISHELL{' + s.run('arp -a | grep 01:0a | cut -d" " -f1').out.trim() + '}',
  'reseau:06': (s) => { ok(!/nginx/.test(s.run('ss -tlnp').out), 'reseau 06: san sudo, non pwogram nan pa parèt'); return 'echo TISHELL{' + (s.run('sudo ss -tlnp | grep ":80 "').out.match(/\(\("([a-z]+)"/) || [])[1] + '}'; },
  'reseau:07': (s) => 'echo TISHELL{' + (s.run('traceroute tishell.ht | head -4 | tail -1').out.trim().split(/\s+/)[1]) + '}',
  'reseau:08': () => 'curl -s intranet.lan',
  'reseau:09': (s) => { s.run('cd ~/missions/reseau'); return s.run('wget -q -O page.html tishell.ht'); },
  'reseau:10': (s) => { ok(s.run('echo "192.168.1.10 bd" >> /etc/hosts').code === 1, 'reseau 10: /etc/hosts pwoteje san sudo'); const r = s.run('echo "192.168.1.10 bd" | sudo tee -a /etc/hosts'); ok(s.run('ping -c 1 bd').code === 0, 'reseau 10: ping bd mache'); return r; },
  'reseau:11': (s) => { s.run('sudo apt install nmap'); return 'echo TISHELL{' + s.run('nmap serveur.lan | grep mysql | cut -d/ -f1').out.trim() + '}'; },
  'baz:20': (s) => {
    const found = s.run('find /var/cache -user bandi -size 1033c').out.trim().split('\n');
    ok(found.length === 1, '20: find jwenn yon sèl fichye', found.join(' '));
    return 'head -n 1 ' + found[0];
  },
};

for (const lang of ['fr', 'kr']) {
  const s = session(lang);
  const TOTAL = 31;
  ok(s.game.list.length === TOTAL && s.game.list[20].key === 'reseau:01', `[${lang}] 31 misyon chaje (20 baz + 11 rezo)`, String(s.game.list.length));
  ok(s.game.list.every((x) => x.m.code && s.K.MISSION_ICONS[x.m.icon]) && new Set(s.game.list.map((x) => x.m.code)).size === TOTAL
    && new Set(s.game.list.map((x) => x.m.icon)).size === TOTAL, `[${lang}] chak misyon gen pwòp non kòd ak pwòp ikon li`);
  ok(s.run('soumet TISHELL{fo}').code === 1, `[${lang}] yon fo drapo refize`);
  for (const it of s.game.list.slice()) {
    const id = it.m.id, tag = `[${lang}] misyon ${it.key}`;
    ok(s.game.current() === it, `${tag} se misyon kouran an`, s.game.current() && s.game.current().m.id);
    ok(!!s.K.i18n.L(it.m.title) && !!s.K.i18n.L(it.m.goal) && it.m.hints.length >= 2, `${tag} gen tit, objektif, endis`);
    ok(strip(s.run('misyon').out).includes(s.K.i18n.L(it.m.title)), `${tag}: \`misyon\` montre tit la`);
    let r = SOLVE[it.key](s);
    if (typeof r === 'string') {
      // Misyon ak drapo: kòmand lan dwe montre drapo a, epi `soumet` valide l
      const o = s.run(r);
      const f = (o.out.match(FLAG) || [])[0];
      ok(!!f, `${tag}: kòmand lan montre yon drapo`, o.out.slice(0, 200) + o.err);
      ok(!s.game.isSolved(it), `${tag} pa rezoud anvan soumet`);
      r = s.run('soumet ' + f);
      ok(r.code === 0 && s.game.isSolved(it), `${tag}: soumet ${f}`, r.out + r.err);
    } else {
      ok(!!r.ev && r.ev.mission === it, `${tag} rezoud otomatikman`, r.out + r.err);
    }
  }
  {
    // Prezantasyon ASCII: gwo tit si ekran an laj, tèks senp si li etwat
    const it = s.game.list[2];
    s.sh.cols = 100;
    const wide = s.game.briefing(it, false).split('\n');
    ok(wide.slice(1, 6).join('\n') === s.K.ascii('MISSION 03').join('\n') && wide.every((l) => l.length <= 99), `[${lang}] briefing: gwo tit «MISSION 03»`);
    s.sh.cols = 64;
    ok(s.game.briefing(it, false).split('\n').slice(1, 6).join('\n') === s.K.ascii('MISSION').join('\n'), `[${lang}] briefing: «MISSION» sèlman sou 64 kolòn`);
    s.sh.cols = 36;
    const narrow = s.game.briefing(it, false);
    ok(/M I S S I O N\s+0 3|M I S Y O N\s+0 3/.test(narrow) && narrow.includes(it.m.code) && narrow.includes(s.K.i18n.L(it.m.title))
      && narrow.split('\n').filter((l) => /^[=-]+$/.test(l)).every((l) => l.length <= 35), `[${lang}] briefing: vèsyon etwat pou telefòn`);
    s.sh.cols = 80;
  }
  {
    const r1 = s.run('misyon'), r2 = s.run('misyon 3'), r3 = s.run('misyon lis'), r4 = s.run('misyon | cat');
    ok(r1.actions.some((a) => a.type === 'clear') && r2.actions.some((a) => a.type === 'clear') && /03/.test(r2.out), `[${lang}] misyon ak misyon N netwaye ekran an`);
    ok(!r3.actions.length && !r4.actions.length && r4.out.length > 50, `[${lang}] misyon lis ak misyon | cat pa netwaye`);
  }
  ok(s.game.allDone(), `[${lang}] tout misyon rezoud`, `${s.game.doneCount()}/${TOTAL}`);
  ok(/31 \/ 31/.test(s.run('pwogre').out) && /6 · /.test(s.run('pwogre').out) && /7 · /.test(s.run('pwogre').out), `[${lang}] pwogre montre 31 / 31 ak nivo 6 ak 7`);

  // Leurres : aucun faux drapeau n'est accepté
  const s2 = session(lang);
  const decoy = s2.run('head -n 1 ~/missions/14/drapeaux.txt').out.trim();
  ok(FLAG.test(decoy) && s2.run('soumet ' + decoy).code === 1, `[${lang}] fo drapo misyon 14 refize`);
  const d20 = s2.run('head -n 1 /var/cache/fichier-05.dat').out.trim();
  ok(FLAG.test(d20) && s2.run('soumet ' + d20).code === 1, `[${lang}] fo drapo misyon 20 refize`);

  // Indices, recommencer, saut de mission, sauvegarde
  ok(/1\/2/.test(s2.run('endis').out) && /2\/2/.test(s2.run('indice').out), `[${lang}] endis yo vini youn pa youn`);
  s2.run('misyon 9'); s2.run('rm ~/missions/09/*');
  ok(s2.run('ls ~/missions/09 | wc -l').out.trim() === '0', `[${lang}] 09 vid apre rm *`);
  s2.run('misyon rekòmanse');
  ok(s2.run('ls ~/missions/09 | wc -l').out.trim() === '10', `[${lang}] rekòmanse remete 10 fichye yo`);
  const saved = JSON.parse(JSON.stringify({ g: s2.game.serialize(), sh: s2.sh.serialize(), fs: s2.sh.fs.root }));
  const sh3 = new s2.K.Shell(new s2.K.VFS(saved.fs), saved.sh);
  const g3 = new s2.K.Game(sh3, saved.g);
  g3.installAll();
  ok(g3.current().m.id === '09' && sh3.env.SECRET === s2.sh.env.SECRET, `[${lang}] eta a sove epi li tounen`);
}

/* ---------------- 2b. Misyon yo se yon fonksyonalite apa: anyen pa kòmanse poukont li ---------------- */
{
  const s = session('fr', { idle: true });
  ok(!s.game.active && s.run('ls ~/missions').code === 2, 'anvan start: pa gen dosye ~/missions');
  ok(s.sh.env.SECRET === undefined && s.run('sudo ls /root/drapeau.txt').code === 2, 'anvan start: okenn fichye misyon enstale');
  const r = s.run('pwd');
  ok(r.ev === null && s.game.doneCount() === 0, 'anvan start: pwd pa rezoud anyen');
  ok(s.run('indice').code === 1 && s.run('soumettre TISHELL{x}').code === 1 && s.run('progres').code === 1, 'anvan start: indice/soumettre/progres refize');
  ok(!/missions/.test(s.run('ls').out), 'anvan start: dosye pèsonèl la pwòp');
  ok(s.run('mission').code === 0 && s.game.active && s.run('ls ~/missions | wc -l').out.trim() !== '0', '`mission` kòmanse misyon yo');
  ok(!!s.run('pwd').ev, 'apre start: pwd rezoud misyon 01');
}

/* ---------------- 2c. Migrasyon ansyen non dosye yo (Biwo → Bureau…) ---------------- */
{
  const s = session('fr', { idle: true });
  const home = s.sh.fs.get('/home/etidyan'), F = s.K.F, D = s.K.D;
  // Ansyen sovgad: Biwo ak Bureau ansanm, plis ansyen non kreyòl yo
  home.c.Biwo = D('etidyan', 0o755, { Pwoje: D('etidyan', 0o755, {}), 'notes.txt': F('ansyen\n', 'etidyan') });
  home.c.Bureau.c['notes.txt'] = F('nouvo\n', 'etidyan');
  home.c.Dokiman = home.c.Documents; delete home.c.Documents;
  home.c['Téléchargements'] = home.c.Telechargements; delete home.c.Telechargements;
  s.sh.cwd = '/home/etidyan/Biwo/Pwoje';
  ok(s.K.migrateHome(s.sh) === true, 'migrasyon: li detekte ansyen dosye yo');
  s.eq('ls ~ | cat', 'Bureau\nDocuments\nImages\nlisez-moi.txt\nTelechargements\n');
  s.eq('ls ~/Bureau | cat', 'notes.txt\nnotes.txt (2)\nPwoje\n');
  s.eq('cat ~/Bureau/notes.txt ~/Documents/cours-linux.txt | head -1; pwd', 'nouvo\n/home/etidyan/Bureau/Pwoje\n');
  ok(s.K.migrateHome(s.sh) === false, 'migrasyon: pa gen anyen pou fè dezyèm fwa a');

  // Ansyen sovgad ak misyon ki te kòmanse (rev 1): ansyen fichye yo retire, nouvo yo enstale
  const o = session('fr', { idle: true });
  const oh = o.sh.fs.get('/home/etidyan');
  oh.c['li-m.txt'] = oh.c['lisez-moi.txt']; delete oh.c['lisez-moi.txt'];
  oh.c.misyon = D('etidyan', 0o755, { '02': D('etidyan', 0o755, { 'drapo.txt': F('x\n', 'etidyan') }) });
  o.sh.env.SEKRE = 'ansyen';
  o.K.migrateHome(o.sh);
  const g2 = new o.K.Game(o.sh, { active: true, cur: 'baz:03', solved: { 'baz:01': 1, 'baz:02': 2 }, installed: { 'baz:01': true, 'baz:02': true, 'baz:03': true } });
  g2.installAll();
  o.game = g2;
  o.eq('ls ~ | cat', 'Bureau\nDocuments\nImages\nlisez-moi.txt\nmissions\nTelechargements\n');
  ok(o.sh.env.SEKRE === undefined && /^TISHELL/.test(o.sh.env.SECRET) && g2.doneCount() === 2 && g2.current().m.id === '03', 'rev 1 → 2: pwogrè a rete, fichye yo an fransè');
  o.eq('ls -a ~/missions/03 | cat', '.\n..\n.drapeau_cache\nlisez-moi.txt\n');
}

/* ---------------- 3. Detèminis ---------------- */
{
  const a = boot(), b = boot();
  const dump = (e) => JSON.stringify(e.sh.fs.root, (k, v) => (k === 'mt' ? 0 : v));
  ok(dump(a) === dump(b), 'de demaraj bay egzakteman menm fichye yo');
}

/* ---------------- 4. Pakè sou entènèt: validasyon strik + pakè egzanp lan ---------------- */
{
  const s = session();
  const V = s.K.online.validatePack;
  const raw = () => JSON.parse(fs.readFileSync(path.join(root, 'packs/egzanp.json'), 'utf8'));
  const rejects = (name, mut) => {
    const p = raw(); mut(p);
    let err = null;
    try { V(p); } catch (e) { err = e; }
    ok(!!err, 'pakè refize: ' + name);
  };
  let clean = null;
  try { clean = V(raw()); } catch (e) { ok(false, 'pakè egzanp lan valid', e.message); }
  ok(!!clean && clean.missions.length === 2, 'pakè egzanp lan valid');
  rejects('id ak majiskil', (p) => { p.id = 'Egzanp'; });
  rejects('id yon pakè entegre', (p) => { p.id = 'baz'; });
  rejects('san misyon', (p) => { p.missions = []; });
  rejects('101 misyon', (p) => { p.missions = Array.from({ length: 101 }, (_, i) => Object.assign({}, p.missions[0], { id: 'm' + i })); });
  rejects('id misyon an doub', (p) => { p.missions[1].id = p.missions[0].id; });
  rejects('kalite check enkoni', (p) => { p.missions[0].check = { type: 'eval', code: '1' }; });
  rejects('regex twò long', (p) => { p.missions[1].check.of[0].re = 'a'.repeat(201); });
  rejects('regex ki pa valid', (p) => { p.missions[1].check.of[0].re = '('; });
  rejects('kontni twò gwo', (p) => { p.missions[0].setup[0].content = 'x'.repeat(100 * 1024 + 1); });
  rejects('pwopriyetè enkoni', (p) => { p.missions[0].setup[0].owner = 'hacker'; });
  rejects('pwopriyetè __proto__', (p) => { p.missions[0].setup[0].owner = 'constructor'; });
  rejects('chemen relatif', (p) => { p.missions[0].setup[0].path = 'kont.txt'; });
  rejects('setup san content (gen sèlman)', (p) => { delete p.missions[0].setup[0].content; p.missions[0].setup[0].gen = 'x'; });
  rejects('ikon enkoni', (p) => { p.missions[0].icon = 'dragon'; });
  rejects('non kòd ak miniskil', (p) => { p.missions[0].code = 'recensement'; });
  rejects('all twò fon', (p) => { let c = { type: 'cwd', path: '~' }; for (let i = 0; i < 5; i++) c = { type: 'all', of: [c] }; p.missions[0].check = c; });
  rejects('regex ak repetisyon anbrike (a+)+', (p) => { p.missions[1].check.of[0].re = '^(a+)+$'; });
  rejects('regex (a|aa)*', (p) => { p.missions[1].check.of[0].re = '(a|aa)*b'; });
  rejects('regex ak referans aryè', (p) => { p.missions[1].check.of[0].re = '(a)\\1'; });
  rejects('plis pase 1 Mo tèks antou', (p) => {
    p.missions[0].setup = Array.from({ length: 12 }, (_, i) => ({ path: '~/egzanp/f' + i, content: 'x'.repeat(100 * 1024) }));
  });
  const R = s.K.online.riskyRegex;
  ok(!R('^karl:/bin/bash$') && !R('(passwd|hostname)') && !R('[a-z]+\\.txt') && !R('TISHELL\\{[0-9a-f]{10}\\}') && !R('^(ab)+$'), 'regex nòmal yo aksepte');
  const extra = raw(); extra.evil = 1; extra.missions[0].gen = 'x'; extra.missions[0].setup[0].gen = 'alert(1)';
  const c2 = V(extra);
  ok(c2.evil === undefined && c2.missions[0].gen === undefined && c2.missions[0].setup[0].gen === undefined, 'chan enkoni yo pa pase');

  if (clean) {
    s.game.addPack(clean, false);
    s.game.installAll();
    ok(s.game.list.length === 33, 'pakè egzanp lan ajoute 2 misyon');
    s.run('misyon 32');
    const n = s.run('grep -c bash ~/egzanp/kont.txt').out.trim();
    ok(s.run(`soumet TISHELL{${n}}`).code === 0 && s.game.isSolved(s.game.list[31]), 'egzanp 1: grep -c + soumet');
    s.run('cp ~/egzanp/kont.txt ~/egzanp/kont.sov');
    const r = s.run('chmod 444 ~/egzanp/kont.sov');
    ok(!!r.ev && r.ev.mission === s.game.list[32], 'egzanp 2: cp + chmod 444 rezoud otomatikman');
    const pl = s.K.online.payload(s.game);
    ok(pl.count === 2 && pl.total === 33 && pl.solved.includes('egzanp:kont'), 'payload senkronizasyon an');
  }
}

/* ---------------- 5. PWA ak fichye inik ---------------- */
{
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const assets = (sw.match(/const ASSETS = \[([\s\S]*?)\];/) || ['', ''])[1].match(/'[^']+'/g).map((x) => x.slice(1, -1));
  const missing = assets.filter((a) => a !== './' && !fs.existsSync(path.join(root, a)));
  ok(!missing.length, 'sw.js: tout fichye nan kach la egziste', missing.join(' '));
  const used = [...html.matchAll(/<script src="([^"]+)"|<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1] || m[2]);
  const uncached = used.filter((u) => !assets.includes(u));
  ok(used.length >= 10 && !uncached.length, 'sw.js: tout CSS ak JS index.html yo nan kach la', uncached.join(' '));
  ok(used.slice(1).join(' ') === SCRIPTS.map((f) => f + '.js').concat('js/app.js').join(' '), 'index.html: script yo nan bon lòd', used.join(' '));
  const man = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  ok(man.icons.every((i) => fs.existsSync(path.join(root, i.src))) && man.start_url && man.display === 'standalone', 'manifest: ikon yo egziste');
  ok(/\/\^https\?:\$\/\.test\(G\.location\.protocol\)/.test(fs.readFileSync(path.join(root, 'js/app.js'), 'utf8')), 'service worker anrejistre sèlman sou http(s)');

  const { build } = require(path.join(root, 'tools/build.js'));
  const one = build().html;
  ok(!/<script src=|<link rel="stylesheet"|rel="manifest"/.test(one), 'build: yon sèl fichye, okenn resous ekstèn');
  ok(!/(src|href)="(?!data:|#)[^"]*\.(js|css|png|svg|webmanifest)"/.test(one), 'build: okenn lyen sou yon fichye lokal');
  // JS ki nan fichye inik la dwe egzekite menm jan (san DOM: nou sote app.js)
  const blocks = [...one.matchAll(/<script>\n([\s\S]*?)\n  <\/script>/g)].map((m) => m[1]);
  ok(blocks.length === SCRIPTS.length + 1, 'build: tout script yo antre', String(blocks.length));
  const ctx = vm.createContext({ console, TextEncoder, TextDecoder, btoa, atob });
  let err = null;
  try { blocks.slice(0, -1).forEach((b) => vm.runInContext(b.replace(/<\\\/script/g, '</script'), ctx)); } catch (e) { err = e; }
  ok(!err && Object.keys(ctx.TiShell.commands).length > 70 && ctx.TiShell.packs[0].missions.length === 20, 'build: motè a mache apati fichye inik la', err && err.message);
}

console.log(`${fail ? '✘' : '✔'} ${pass} tès pase, ${fail} echwe`);
process.exit(fail ? 1 : 0);
