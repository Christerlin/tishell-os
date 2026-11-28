#!/usr/bin/env node
/* TiShell — tès (Node, san framework): `npm test` */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const SCRIPTS = ['js/util', 'js/commands', 'js/textutils', 'js/sysadmin', 'js/vfs', 'js/shell', 'js/flow', 'js/secu', 'js/disk', 'js/config', 'js/i18n', 'js/challenges', 'challenges/baz', 'challenges/reseau', 'challenges/admin', 'challenges/avance', 'challenges/systeme', 'js/online'];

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
      all: strip(r.chunks.map((c) => c.s).join('')),
      code: r.code, actions: r.actions, ev: env.game.after(line),
    };
    return res;
  };
  env.eq = (line, exp, code) => {
    const r = env.run(line);
    const same = exp instanceof RegExp ? exp.test(r.all) : r.all === exp;
    ok(same && (code === undefined || r.code === code), line,
      `got ${JSON.stringify(r.all)} (${r.code})\n    exp ${exp instanceof RegExp ? String(exp) : JSON.stringify(exp)}${code === undefined ? '' : ` (${code})`}`);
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

/* ---------------- 1c. Kou a: lyen, pwosesis, itilizatè, sèvis, achiv, sed, awk ---------------- */
{
  const s = session('fr', { idle: true });
  const BS = String.fromCharCode(92), D = String.fromCharCode(36);
  // $(…), `…`, $((…))
  s.eq('echo "moi: ' + D + '(whoami)" ' + D + '(echo a b | wc -w) `hostname` ' + D + '((2+3*4)) "' + D + '((10/3))"', 'moi: etidyan 2 tishell 14 3\n');
  s.eq('F=' + D + '(ls /etc | grep -c host); echo ' + D + 'F; for=1; echo ' + D + '(echo ' + D + '(echo imbrique))', '3\nimbrique\n');
  s.eq('echo ' + D + '(nope) fin', 'bash: nope: command not found\nPeut-être voulais-tu dire : more\nfin\n');
  // Lyen senbolik ak lyen fizik
  s.eq('ln -s Documents docs; ls -l | grep docs | awk \'{print ' + D + '1, ' + D + '9, ' + D + '10, ' + D + '11}\'; readlink docs; ls docs | cat; cd docs; pwd; cd ~', 'lrwxrwxrwx docs -> Documents\nDocuments\ncours-linux.txt\n/home/etidyan/docs\n');
  s.eq('ln lisez-moi.txt deux.txt; ls -l deux.txt | cut -d" " -f2; echo fin >> deux.txt; tail -1 lisez-moi.txt; rm lisez-moi.txt; ls -l deux.txt | cut -d" " -f2; tail -1 deux.txt', '2\nfin\n1\nfin\n');
  s.eq('ln -s /nope casse; cat casse; ln -s a casse; ln Documents x', "cat: casse: No such file or directory\nln: failed to create symbolic link 'casse': File exists\nln: Documents: hard link not allowed for directory\n", 1);
  s.eq('rm docs casse; ls Documents | cat; find . -maxdepth 1 -type l | wc -l', 'cours-linux.txt\n0\n');
  {
    // Yon lyen fizik rete yon sèl fichye apre sovgad + rechajman
    s.run('echo a > h1; ln h1 h2');
    const saved = JSON.parse(JSON.stringify(s.sh.fs.dump()));
    const fs2 = new s.K.VFS(saved);
    const a = fs2.get('/home/etidyan/h1'), b = fs2.get('/home/etidyan/h2');
    ok(a === b && fs2.nlink(a) === 2 && s.sh.fs.get('/home/etidyan/h1').id === undefined, 'lyen fizik: menm fichye a apre sovgad');
  }
  // umask, chgrp
  s.eq('umask; umask 027; touch u.txt; mkdir ud; ls -ld u.txt ud | cut -c1-10; umask -S; umask 022', '0022\n-rw-r-----\ndrwxr-x---\nu=rwx,g=rx,o=\n');
  s.eq('chgrp sudo u.txt; ls -l u.txt | cut -d" " -f4; chgrp root u.txt; chgrp nope u.txt', "sudo\nchgrp: changing group of 'u.txt': Operation not permitted\nchgrp: invalid group: 'nope'\n", 1);
  // Pwosesis ak travay dèyè
  s.eq('sleep 300 & sleep 200 &', '[1] 1400\n[2] 1401\n');
  s.eq('jobs; ps | grep -c sleep; pgrep sleep | wc -l', '[1]-  Running                 sleep 300 &\n[2]+  Running                 sleep 200 &\n2\n2\n');
  s.eq('kill %1; kill -9 1401; jobs; kill 999999; kill 212; kill abc', '[1]+  Terminated              sleep 300\n[2]+  Killed              sleep 200\nbash: kill: (999999) - No such process\nbash: kill: (212) - Operation not permitted\nbash: kill: abc: arguments must be process or job IDs\n', 1);
  s.eq('echo salut &', /^\[1\] \d+\nsalut\n\[1\]\+  Done                    echo salut\n$/);
  s.eq('ps aux | grep -c "sshd\\|nginx\\|cron"; ps -ef | head -1; kill -l | head -1 | cut -c1-21; sleep 9 & fg; killall nope', /^4\nUID          PID    PPID  C STIME TTY          TIME CMD\n 1\) SIGHUP\t 2\) SIGINT\n\[1\] \d+\nsleep 9\nnope: no process found\n$/, 1);
  ok(/Tasks:/.test(s.run('top').out) && /systemd─┬─cron/.test(s.run('pstree').out), 'top ak pstree');
  // Sèvis
  s.eq('systemctl is-active nginx; systemctl stop nginx; sudo systemctl stop nginx; systemctl is-active nginx; curl localhost; ss -tln | grep -c ":80 "; pgrep nginx; sudo service nginx start; curl localhost; systemctl status nope',
    "active\nFailed to stop nginx.service: Interactive authentication required.\nSee system logs and 'systemctl status nginx.service' for details.\ninactive\ncurl: (7) Failed to connect to localhost port 80 after 0 ms: Connection refused\n0\n<h1>TiShell</h1>\nUnit nope.service could not be found.\n", 5);
  ok(s.run('sudo killall nginx').code === 0 && s.run('systemctl is-active nginx').out === 'inactive\n' && s.run('sudo systemctl start nginx').code === 0, 'touye yon sèvis fè l inaktif');
  // Itilizatè ak gwoup
  s.eq('useradd ana', 'useradd: Permission denied.\nuseradd: cannot lock /etc/passwd; try again later.\n', 1);
  s.eq('sudo useradd -m -G sudo ana; id ana; tail -1 /etc/passwd; grep ^sudo /etc/group; ls -ld /home/ana | cut -d" " -f1,3,4; ls -A /home/ana | cat',
    'uid=1002(ana) gid=1002(ana) groups=1002(ana),27(sudo)\nana:x:1002:1002:ana:/home/ana:/bin/bash\nsudo:x:27:etidyan,ana\ndrwxr-xr-x ana ana\n.bashrc\n.profile\n');
  s.eq('sudo useradd ana; sudo useradd 9bad; sudo useradd -G nope bob', "useradd: user 'ana' already exists\nuseradd: invalid user name '9bad': use --badname to ignore\nuseradd: group 'nope' does not exist\n", 6);
  s.eq('sudo su - ana; whoami; pwd; touch a; ls -l a | cut -d" " -f3,4; cat /etc/shadow; sudo whoami; exit; whoami; pwd', 'ana\n/home/ana\nana ana\ncat: /etc/shadow: Permission denied\nroot\nlogout\netidyan\n/home/etidyan\n');
  s.eq('su ana', 'Password: \nsu: Authentication failure\n(Astuce : sur ce système, on devient root avec `sudo -i`, puis `exit` pour revenir.)\n', 1);
  s.eq('sudo groupadd etudiants; sudo gpasswd -a ana etudiants; groups ana; sudo usermod -G etudiants ana; groups ana; sudo usermod -aG sudo ana; groups ana; sudo groupdel ana; sudo gpasswd -d ana etudiants; sudo groupdel etudiants; grep -c etudiants /etc/group',
    "Adding user ana to group etudiants\nana : ana sudo etudiants\nana : ana etudiants\nana : ana etudiants sudo\ngroupdel: cannot remove the primary group of user 'ana'\nRemoving user ana from group etudiants\n0\n", 1);
  s.eq('passwd bandi; sudo passwd ana | tail -1; sudo grep -c "^ana:' + BS + D + '6" /etc/shadow', 'passwd: You may not view or modify password information for bandi.\n(Simulation : aucun mot de passe n\'est demandé ni enregistré.)\npasswd: password updated successfully\n1\n');
  {
    // Kont yo sove ak sesyon an
    const st = JSON.parse(JSON.stringify({ sh: s.sh.serialize(), fs: s.sh.fs.dump() }));
    const sh2 = new s.K.Shell(new s.K.VFS(st.fs), st.sh);
    ok(!!s.K.USERS.ana && s.K.USERS.ana.groups.includes('sudo') && sh2.fs.get('/home/ana').o === 'ana', 'kont ana tounen apre rechajman');
    new s.K.Shell(new s.K.VFS());
    ok(!s.K.USERS.ana && !('ana' in s.K.GIDS), 'yon nouvo sesyon rekòmanse ak kont pa defo yo');
    s.K.resetAccounts(s.sh.accounts);
  }
  s.eq('sudo userdel etidyan; sudo userdel -r ana; id ana; ls /home | cat; sudo userdel ana', "userdel: user etidyan is currently used by process 1337\nid: 'ana': no such user\nbandi\netidyan\nuserdel: user 'ana' does not exist\n", 6);
  s.eq('sudo adduser pye 2>/dev/null | head -2; sudo adduser pye sudo; id pye | cut -d" " -f3', "Adding user `pye' ...\nAdding new group `pye' (1002) ...\nAdding user `pye' to group `sudo' ...\nDone.\ngroups=1002(pye),27(sudo)\n");
  // sed
  s.run('printf x; cp /etc/passwd pw; cp Documents/cours-linux.txt c.txt');
  s.eq("sed 's/Linux/LINUX/' c.txt | head -1; sed -n '2p' pw | cut -d: -f1; sed '1d' pw | head -1 | cut -d: -f1; sed -n '/bash/p' pw | wc -l; sed '2,$d' pw | wc -l",
    "LINUX est un noyau (kernel) de système d'exploitation.\netidyan\netidyan\n4\n1\n");
  s.eq("echo 'a b a' | sed 's/a/X/'; echo 'a b a' | sed 's/a/X/g'; echo 'un deux' | sed -E 's/(un) (deux)/" + BS + "2 " + BS + "1/'; echo chat | sed 's/chat/[&]/'; echo /a/b | sed 's#/a#/z#'", 'X b a\nX b X\ndeux un\n[chat]\n/z/b\n');
  s.eq("sed -i 's/noyau/NOYAU/g' c.txt; grep -c NOYAU c.txt; sed -i 's/x/y/' /etc/hostname; sed 's/a/b' c.txt; sed -n 'p;p' c.txt | wc -l", "2\nsed: couldn't open temporary file /etc/hostname: Permission denied\nsed: -e expression #1, char 6: unterminated `s' command\n4\n");
  // awk
  s.eq("awk -F: '{print " + D + "1, " + D + "3}' pw | head -2; awk -F: '" + D + "3 >= 1000 {print " + D + "1}' pw; awk -F: 'NR == 1 {print NF}' pw; awk -F: '/nologin/ {print " + D + "NF}' pw",
    'root 0\netidyan 1000\netidyan\nbandi\npye\n7\n/usr/sbin/nologin\n');
  s.eq("seq 1 5 | awk '{s += " + D + "1} END {print s, NR, s / NR}'; echo 'a b c' | awk '{print NF, " + D + "NF, length(" + D + "0), toupper(" + D + "2), substr(" + D + "0, 3, 3)}'; echo '7 3' | awk '{if (" + D + "1 > " + D + "2) print \"gwo\"; else print \"piti\"}'",
    '15 5 3\n3 c 5 B b c\ngwo\n');
  s.eq("awk 'BEGIN {printf \"%5.2f|%-4s|%03d" + BS + "n\", 3.14159, \"ab\", 7; x = 2 ^ 10; print x \" octets\"}'; echo 'a:b' | awk -F: -v OFS=- '{" + D + "1 = \"z\"; print}'; awk -F: '" + D + "1 ~ /^b/ || " + D + "3 == 0 {n++} END {print n}' pw",
    ' 3.14|ab  |007\n1024 octets\nz-b\n2\n');
  s.eq("awk '{print' pw; awk '{for (i=1;i<3;i++) print}' pw", /^awk: line 1: syntax error.*\nawk: line 1: `for' n'est pas pris en charge par cet awk simulé\n$/, 2);
  // tar ak gzip
  s.run('mkdir -p p/src; echo un > p/a.txt; echo de > p/src/b.txt; chmod 600 p/a.txt');
  s.eq('tar -cvf p.tar p; ls -l p.tar | cut -d" " -f5; tar -tf p.tar | wc -l; rm -r p; tar -xf p.tar; cat p/src/b.txt; ls -l p/a.txt | cut -c1-10', 'p/\np/a.txt\np/src/\np/src/b.txt\n10240\n4\nde\n-rw-------\n');
  s.eq('tar czf p.tgz p; file p.tgz p.tar | cut -d: -f2 | cut -c1-17; mkdir o; tar -xzvf p.tgz -C o p/src | cat; ls o/p | cat; tar -xzf p.tar; tar tf nope.tar; tar cf', /^ gzip compressed \n POSIX tar archiv\np\/src\/\np\/src\/b\.txt\nsrc\n\ngzip: stdin: not in gzip format\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now\ntar: nope\.tar: No such file or directory\ntar: Error is not recoverable: exiting now\ntar: .*\n(.*\n)?$/, 2);
  s.eq('gzip p/src/b.txt; ls p/src | cat; zcat p/src/b.txt.gz; gzip p/src/b.txt.gz; gunzip p/src/b.txt.gz; cat p/src/b.txt; gzip -k p/a.txt; ls p | cat', 'b.txt.gz\nde\ngzip: p/src/b.txt.gz already has .gz suffix -- unchanged\nde\na.txt\na.txt.gz\nsrc\n');
  ok(+s.run('seq 1 400 > gros.txt; gzip -k gros.txt; ls -l gros.txt.gz | cut -d" " -f5').out < +s.run('ls -l gros.txt | cut -d" " -f5').out, 'gzip: fichye a vin pi piti');
  // Sistèm
  s.eq('du -s Documents; du -sh /root; cat /proc/cpuinfo | grep -c processor; ls /dev | grep -c sda; mount | wc -l; mount /dev/sdb1 /mnt; fdisk -l; lsblk | wc -l',
    "8\tDocuments\ndu: cannot read directory '/root': Permission denied\n4.0K\t/root\n2\n4\n4\nmount: /mnt: must be superuser to use mount.\nfdisk: cannot open /dev/sda: Permission denied\n7\n", 0);
  s.eq('locate cours-linux; locate zzzz; logger -t test salut; sudo tail -1 /var/log/syslog | cut -d" " -f4-; crontab -l; echo "0 7 * * * date" > ct; crontab ct; crontab -l; crontab -r; crontab -l',
    '/home/etidyan/Documents/cours-linux.txt\ntishell test: salut\nno crontab for etidyan\n0 7 * * * date\nno crontab for etidyan\n', 1);
  ok(s.run('crontab -e').actions.some((a) => a.type === 'edit' && a.path === '/var/spool/cron/crontabs/etidyan'), 'crontab -e louvri editè a');
  s.eq('dpkg -S /usr/bin/ls; dpkg -l | grep -c ^ii; apt-cache search web; apt show nmap | head -1; dpkg -s nope', "coreutils: /usr/bin/ls\n8\nnginx - small, powerful, scalable web/proxy server\nPackage: nmap\ndpkg-query: package 'nope' is not installed and no information is available\n", 1);
  s.eq("echo 'echo arg=" + D + "1' > sc.sh; bash sc.sh wi;" + ' ' + ' sh -c "echo ' + D + '((6*7))"; bash nope.sh', 'arg=wi\n42\nbash: nope.sh: No such file or directory\n', 127);
  s.eq('reboot; sudo shutdown -c; runlevel; locale | head -1; lsmod | head -2 | tail -1 | cut -c1-5; iwconfig | head -1', 'reboot: must be superuser.\nShutdown cancelled.\nN 5\nLANG=ht_HT.UTF-8\ne1000\nlo        no wireless extensions.\n');
  // Rezo (rès la)
  s.eq('whois ecole.ht | head -1; whois nope.ht; mtr serveur.lan | wc -l; scp a.txt serveur.lan:/tmp 2>&1 | head -1; scp a.txt nope.ht:/tmp 2>&1 | head -1', 'Domain Name: ECOLE.HT\nNo match for "NOPE.HT".\n3\netidyan@serveur.lan: Permission denied (publickey,password).\nssh: Could not resolve hostname nope.ht: Name or service not known\n');
  s.eq('ssh-keygen -q; ls -l .ssh | tail -2 | awk \'{print ' + D + '1, ' + D + '9}\'; ssh-keygen -q | tail -1; head -1 .ssh/id_rsa', '-rw------- id_rsa\n-rw-r--r-- id_rsa.pub\nOverwrite (y/n)? \n-----BEGIN OPENSSH PRIVATE KEY-----\n');
  s.eq('iptables -L; sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT; sudo iptables -P INPUT DROP; sudo iptables -S; sudo iptables -L INPUT | tail -1; sudo iptables -D INPUT 1; sudo iptables -F; sudo iptables -S | wc -l',
    'iptables v1.8.9 (nf_tables): Could not fetch rule set generation id: Permission denied (you must be root)\n-P INPUT DROP\n-P FORWARD ACCEPT\n-P OUTPUT ACCEPT\n-A INPUT -p tcp --dport 22 -j ACCEPT\nACCEPT     tcp  --  anywhere             anywhere             tcp dpt:22\n3\n');
  ok(/Processus/.test(s.run('help').out) && /lien symbolique/.test(s.run('ln --help').out) && s.run('which tar sed awk kill').out === '/usr/bin/tar\n/usr/bin/sed\n/usr/bin/awk\n', 'help, --help ak binè nouvo kòmand yo');
}

/* ---------------- 2. 20 misyon yo, ak vrè kòmand ---------------- */
const FLAG = /TISHELL\{[^}\s]+\}/;
const DOL = String.fromCharCode(36);
/* ---------- Disk: patisyon, sistèm fichye, fstab, swap, kota, LVM, dd ---------- */
{
  const s = session('fr');
  s.eq('lsblk | grep -c disk; ls /dev | grep -c "^sd[bc]$"', '3\n2\n');
  s.eq('fdisk /dev/sdb', 'fdisk: cannot open /dev/sdb: Permission denied\n', 1);
  s.eq('sudo fdisk /dev/sdz', 'fdisk: cannot open /dev/sdz: No such file or directory\n', 1);
  s.eq("printf 'n\\n\\n\\n\\n+500M\\nq\\n' | sudo fdisk /dev/sdb > /dev/null; ls /dev | grep -c sdb1", '0\n');
  s.eq("printf 'g\\nn\\n\\n\\n+500M\\nn\\n\\n\\n+300M\\nt\\n2\\nswap\\nw\\n' | sudo fdisk /dev/sdb | grep -c 'Created a new'", '4\n');
  s.eq('sudo fdisk -l /dev/sdb | grep "^/dev"', '/dev/sdb1    2048 1026047 1024000 500M Linux filesystem\n/dev/sdb2 1026048 1640447  614400 300M Linux swap\n');
  s.eq('lsblk | grep sdb', 'sdb       8:16   0    2G  0 disk \n├─sdb1    8:17   0  500M  0 part \n└─sdb2    8:18   0  300M  0 part \n');
  s.eq('sudo mkdir /mnt/data; sudo mount /dev/sdb1 /mnt/data', /wrong fs type, bad option, bad superblock on \/dev\/sdb1/, 32);
  s.eq('mkfs.ext4 /dev/sdb1', 'mkfs.ext4: Permission denied while trying to determine filesystem size\n', 1);
  s.eq('sudo mkfs.ext4 -L donnees /dev/sdb1 | head -2', 'mke2fs 1.47.0 (5-Feb-2023)\nCreating filesystem with 128000 4k blocks and 32000 inodes\n');
  s.eq('sudo mount /dev/sdb1 /mnt/nope', 'mount: /mnt/nope: mount point does not exist.\n', 32);
  s.eq('sudo mount /dev/sdb9 /mnt/data', 'mount: /mnt/data: special device /dev/sdb9 does not exist.\n', 32);
  s.eq('sudo touch /mnt/data/dessous; sudo mount /dev/sdb1 /mnt/data; ls /mnt/data', 'lost+found\n');
  s.eq('mount | tail -1; grep -c sdb1 /proc/mounts', '/dev/sdb1 on /mnt/data type ext4 (rw,relatime)\n1\n');
  s.eq('df -h /mnt/data', 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sdb1       465M   28K  442M   1% /mnt/data\n');
  s.eq('sudo mkfs.ext4 /dev/sdb1', '/dev/sdb1 is mounted; will not make a filesystem here!\n', 1);
  s.eq('sudo touch /mnt/data/garde.txt; cd /mnt/data; sudo umount /mnt/data', 'umount: /mnt/data: target is busy.\n', 32);
  s.eq('cd; sudo umount /mnt/data; ls /mnt/data; sudo umount /mnt/data', 'dessous\numount: /mnt/data: not mounted.\n', 32);
  s.eq('sudo mount -o ro LABEL=donnees /mnt/data; ls /mnt/data | cat; sudo touch /mnt/data/x', "garde.txt\nlost+found\ntouch: cannot touch '/mnt/data/x': Read-only file system\n", 1);
  s.eq('sudo mount -o remount,rw /mnt/data; sudo touch /mnt/data/x; echo $?', '0\n');
  s.eq('sudo blkid /dev/sdb1', /^\/dev\/sdb1: LABEL="donnees" UUID="[0-9a-f-]{36}" BLOCK_SIZE="4096" TYPE="ext4"\n$/);
  // espas ak kota
  s.eq('sudo chmod 777 /mnt/data; dd if=/dev/zero of=/mnt/data/gros bs=1M count=600', "dd: error writing '/mnt/data/gros': No space left on device\n", 1);
  s.eq('dd if=/dev/zero of=/mnt/data/z bs=1M count=10 2>&1 | head -2; ls -lh /mnt/data/z | cut -d" " -f5', '10+0 records in\n10+0 records out\n10M\n');
  s.eq('rm /mnt/data/z; sudo quotacheck -cum /mnt/data', 'quotacheck: Mountpoint (or device) /mnt/data not found or has no quota enabled.\n', 1);
  s.eq('sudo mount -o remount,usrquota /mnt/data; sudo quotacheck -cum /mnt/data; sudo quotaon /mnt/data; sudo setquota -u etidyan 4 8 0 0 /mnt/data; echo $?', '0\n');
  s.eq('seq 1 5000 > /mnt/data/trop.txt', 'bash: /mnt/data/trop.txt: Disk quota exceeded\n');
  s.eq('quota | tail -1 | tr -s " "', ' /dev/sdb1 0 4 8 1 0 0 \n');
  s.eq('sudo repquota /mnt/data | grep -c etidyan; sudo quotaoff /mnt/data; seq 1 5000 > /mnt/data/trop.txt; echo $?', '1\n0\n');
  // swap
  s.eq('sudo swapon /dev/sdb2', 'swapon: /dev/sdb2: read swap header failed\n', 255);
  s.eq('sudo mkswap /dev/sdb2 | head -1; sudo swapon /dev/sdb2; swapon | wc -l; free -h | grep Swap | tr -s " "', 'Setting up swapspace version 1, size = 300 MiB (314568704 bytes)\n3\nSwap: 1.3Gi 0B 1.3Gi\n');
  // fstab ak redemaraj
  s.eq('sudo mount -a; echo $?', '0\n');
  s.eq('echo "/dev/sdb1 /mnt/data ext4 defaults 0 2" | sudo tee -a /etc/fstab > /dev/null; sudo reboot > /dev/null 2>&1; mount | tail -1; swapon | wc -l', '/dev/sdb1 on /mnt/data type ext4 (rw,relatime)\n2\n');
  s.eq('sudo umount /mnt/data; sudo mount /mnt/data; grep -c /mnt/data /proc/mounts', '1\n');
  // LVM
  s.eq('sudo pvcreate /dev/sdb1', "  Can't open /dev/sdb1 exclusively.  Mounted filesystem?\n", 5);
  s.eq('sudo parted -s /dev/sdc mklabel gpt > /dev/null; sudo parted -s /dev/sdc mkpart primary 1MiB 100% > /dev/null; sudo parted /dev/sdc print | tail -2 | tr -s " "', ' 1 1049kB 1.07GB 1.07GB primary \n\n');
  s.eq('sudo pvcreate /dev/sdc1; sudo vgcreate vg0 /dev/sdc1', '  Physical volume "/dev/sdc1" successfully created.\n  Volume group "vg0" successfully created\n', 0);
  s.eq('sudo lvcreate -L 5G -n gros vg0', '  Volume group "vg0" has insufficient free space (255 extents): 1280 required.\n', 5);
  s.eq('sudo lvcreate -L 500M -n web vg0; sudo mkfs.ext4 -q /dev/vg0/web; sudo mkdir /srv/web; sudo mount /dev/mapper/vg0-web /srv/web; df -h /srv/web | tail -1 | tr -s " "', '  Logical volume "web" created.\n/dev/mapper/vg0-web 465M 28K 442M 1% /srv/web\n');
  s.eq('sudo lvextend -L +200M /dev/vg0/web | head -1; df -h /srv/web | tail -1 | tr -s " " | cut -d" " -f2', '  Size of logical volume vg0/web changed from 500.00 MiB (125 extents) to 700.00 MiB (175 extents).\n465M\n');
  s.eq('sudo resize2fs /dev/vg0/web > /dev/null; df -h /srv/web | tail -1 | tr -s " " | cut -d" " -f2; sudo lvs | tail -1 | tr -s " "', '651M\n web vg0 -wi-ao---- 700.00m\n');
  s.eq('sudo lvremove /dev/vg0/web', '  Logical volume vg0/web contains a filesystem in use.\n', 5);
  s.eq('lsblk | tail -2', '└─sdc1        8:33   0 1023M  0 part \n  └─vg0-web 253:0    0  700M  0 lvm  /srv/web\n');
  s.eq('sudo dd if=/dev/zero of=/dev/sdb1 bs=1M count=1', /Device or resource busy/, 1);
  {
    // Sovgad: yon volim ki monte ak yon volim ki demonte tounen jan yo te ye a
    s.run('sudo touch /srv/web/index.html; sudo umount /mnt/data');
    const st = JSON.parse(JSON.stringify({ sh: s.sh.serialize(), fs: s.sh.fs.dump() }));
    const sh2 = new s.K.Shell(new s.K.VFS(st.fs), st.sh);
    const out = (l) => strip(sh2.run(l).chunks.map((c) => c.s).join(''));
    ok(out('ls /srv/web | cat; ls /mnt/data | cat') === 'index.html\nlost+found\ndessous\n', 'sovgad: volim ki monte a rete, sa ki demonte a kache', out('ls /srv/web; ls /mnt/data'));
    ok(out('sudo mount /mnt/data; ls /mnt/data | cat') === 'aquota.user\ngarde.txt\nlost+found\ntrop.txt\nx\n', 'sovgad: fichye volim demonte a tounen lè w remonte l', out('ls /mnt/data'));
  }
}

/* ---------- Rezo, parefe, sèvis ---------- */
{
  const s = session('fr');
  s.eq('ip -br a | tail -1 | tr -s " "', 'eth0 UP 192.168.1.42/24 fe80::42:c0ff:fea8:12a/64 \n');
  s.eq('ip addr add 192.168.1.50/24 dev eth0', 'RTNETLINK answers: Operation not permitted\n', 2);
  s.eq('sudo ip addr add 192.168.1.50/24', 'Not enough information: "dev" argument is required.\n', 1);
  s.eq('sudo ip addr add 192.168.1.50/24 dev eth0; ip a show eth0 | grep -c "inet "; hostname -I', '2\n192.168.1.42\n');
  s.eq('sudo ip link set eth0 down; ping -c 1 serveur.lan; curl -s ecole.ht; ping -c 1 localhost | grep -c "1 received"', "ping: connect: Network is unreachable\ncurl: (7) Failed to connect to ecole.ht port 80 after 0 ms: Couldn't connect to server\n1\n");
  s.eq('sudo ip link set eth0 up; sudo ip route del default; ping -c 1 ecole.ht; ping -c 1 serveur.lan | grep -c "1 received"; ip route | wc -l', 'ping: connect: Network is unreachable\n1\n1\n');
  s.eq('sudo ip route add default via 10.0.0.1', 'Error: Nexthop has invalid gateway.\n', 2);
  s.eq('sudo ip route add default via 192.168.1.1; ping -c 1 ecole.ht | grep -c "1 received"', '1\n');
  s.eq('sudo cp /etc/resolv.conf /tmp/r; echo "" | sudo tee /etc/resolv.conf > /dev/null; ping -c 1 ecole.ht; ping -c 1 203.0.113.25 | grep -c "1 received"; sudo cp /tmp/r /etc/resolv.conf', 'ping: ecole.ht: Temporary failure in name resolution\n1\n');
  s.sh.fs.writeFile('/etc/network/interfaces', 'auto eth0\niface eth0 inet static\n    address 10.0.0.5\n    netmask 255.255.255.0\n    gateway 10.0.0.1\n', 'root');
  s.eq('sudo ifup eth0; sudo ifdown eth0; ip -br a | tail -1 | tr -s " "; sudo ifup eth0; ip -br a | tail -1 | tr -s " "; ip route | head -1', 'ifup: interface eth0 already configured\neth0 DOWN \neth0 UP 10.0.0.5/24 fe80::42:c0ff:fea8:12a/64 \ndefault via 10.0.0.1 dev eth0\n');
  s.eq('sudo reboot > /dev/null 2>&1; hostname -I', '10.0.0.5\n');
  s.eq('hostnamectl set-hostname x', 'Could not set static hostname: Interactive authentication required.\n', 1);
  s.eq('sudo hostnamectl set-hostname srv-web; hostname; cat /etc/hostname; hostnamectl | head -1', 'srv-web\nsrv-web\n Static hostname: srv-web\n');
  ok(s.sh.prompt().host === 'srv-web', 'envit la montre nouvo non machin nan');
  s.eq('sudo hostname temporaire; hostname; sudo reboot > /dev/null 2>&1; hostname', 'temporaire\nsrv-web\n');
  // ufw
  s.eq('ufw status', 'ERROR: You need to be root to run this script\n', 1);
  s.eq('sudo ufw status; sudo ufw allow ssh; sudo ufw allow 80/tcp; sudo ufw allow 80/tcp; sudo ufw allow from 192.168.1.20 to any port 3306; sudo ufw deny 23', 'Status: inactive\nRules updated\nRules updated\nSkipping adding existing rule\nRules updated\nRules updated\n');
  s.eq('sudo ufw allow nimporte; sudo ufw allow 99999', "ERROR: Could not find a profile matching 'nimporte'\nERROR: Bad port\n", 1);
  s.eq('sudo ufw enable; sudo ufw status numbered | grep -c "^\\["; sudo ufw delete 4; sudo ufw status | grep -c DENY; sudo grep -c tuple /etc/ufw/user.rules', 'Firewall is active and enabled on system startup\n4\nRule deleted\n0\n3\n');
  s.eq('sudo ufw status | sed -n 5,7p', '22/tcp                     ALLOW       Anywhere\n80/tcp                     ALLOW       Anywhere\n3306                       ALLOW       192.168.1.20\n');
  // sshd_config
  s.eq('sudo sshd -t; echo $?', '0\n');
  s.eq("sudo sed -i 's/^#Port 22/Port 2222/' /etc/ssh/sshd_config; ss -tln | grep -c ':22 '; sudo systemctl restart ssh; ss -tln | grep -c ':2222 '; ssh -p 22 localhost", '2\n2\nssh: connect to host localhost port 22: Connection refused\n', 255);
  s.eq('echo "Prot 99" | sudo tee -a /etc/ssh/sshd_config > /dev/null; sudo sshd -t', '/etc/ssh/sshd_config: line 24: Bad configuration option: Prot\n/etc/ssh/sshd_config: terminating, 1 bad configuration options\n', 255);
  s.eq('sudo systemctl restart ssh; systemctl is-active ssh; sudo journalctl -u ssh | grep -c "Bad configuration option"', /^Job for ssh\.service failed[\s\S]*\ninactive\n1\n$/);
  s.eq("sudo sed -i '/^Prot/d' /etc/ssh/sshd_config; sudo systemctl start ssh; systemctl is-active ssh", 'active\n', 0);
  // inite systemd
  s.eq('systemctl is-enabled cups; sudo systemctl disable --now cups 2>&1 | cut -c1-8; systemctl is-enabled cups; systemctl is-active cups', 'enabled\nRemoved \ndisabled\ninactive\n', 3);
  s.eq('sudo systemctl stop nginx; sudo reboot > /dev/null 2>&1; systemctl is-active nginx; systemctl is-active cups', 'active\ninactive\n', 3);
  s.sh.fs.writeFile('/etc/systemd/system/monapp.service', '[Unit]\nDescription=Mon application\n\n[Service]\nExecStart=/opt/monapp.sh --port 8080\nUser=www-data\n\n[Install]\nWantedBy=multi-user.target\n', 'root');
  s.eq('sudo systemctl start monapp', 'Unit monapp.service could not be found.\n', 5);
  s.eq('sudo systemctl daemon-reload; systemctl is-active monapp; sudo systemctl start monapp; sudo journalctl -u monapp | grep -c "No such file"', /^inactive\nJob for monapp\.service failed[\s\S]*\n1\n$/);
  s.eq('echo "echo ok" | sudo tee /opt/monapp.sh > /dev/null; sudo systemctl start monapp; sudo journalctl -u monapp | grep -c "Permission denied"', /\n1\n$/);
  s.eq('sudo chmod +x /opt/monapp.sh; sudo systemctl start monapp; systemctl is-active monapp; ps aux | grep -c "^www-data.*monapp.sh --port 8080"; systemctl status monapp | sed -n 2p', 'active\n1\n     Loaded: loaded (/etc/systemd/system/monapp.service; disabled; preset: enabled)\n');
  s.eq('sudo reboot > /dev/null 2>&1; systemctl is-active monapp; sudo systemctl enable --now monapp 2>&1 | cut -c1-15; sudo reboot > /dev/null 2>&1; systemctl is-active monapp', 'inactive\nCreated symlink\nactive\n');
  s.eq('systemctl list-unit-files | grep -c service; systemctl cat monapp | head -1', '6\n# /etc/systemd/system/monapp.service\n');
}

/* ---------- Zouti: diff, cmp, xargs, zip, rsync, at ---------- */
{
  const s = session('fr');
  s.run("printf 'un\\ndeux\\ntrois\\nquatre\\n' > a.txt; printf 'un\\ndos\\ntrois\\nquatre\\ncinq\\n' > b.txt; printf 'un\\ntrois\\nquatre\\n' > c.txt");
  s.eq('diff a.txt a.txt; echo $?', '0\n');
  s.eq('diff a.txt b.txt', '2c2\n< deux\n---\n> dos\n4a5\n> cinq\n', 1);
  s.eq('diff a.txt c.txt', '2d1\n< deux\n', 1);
  s.eq('diff -u a.txt b.txt | tail -n +3', '@@ -1,4 +1,5 @@\n un\n-deux\n+dos\n trois\n quatre\n+cinq\n', 0);
  s.eq('diff -q a.txt b.txt; diff a.txt nope', 'Files a.txt and b.txt differ\ndiff: nope: No such file or directory\n', 2);
  s.eq('cmp a.txt b.txt; cmp -s a.txt a.txt; echo $?', 'a.txt b.txt differ: byte 5, line 2\n0\n');
  s.eq('mkdir -p d1/sub d2; cp a.txt d1; cp b.txt d2/a.txt; echo x > d1/sub/f; echo y > d1/seul; diff -rq d1 d2', 'Files d1/a.txt and d2/a.txt differ\nOnly in d1: seul\nOnly in d1: sub\n', 1);
  s.eq('ls *.txt | xargs -n 2 echo', 'a.txt b.txt\nc.txt lisez-moi.txt\n');
  s.eq('printf "a b\\nc\\n" | xargs -I {} echo "[{}]"', '[a b]\n[c]\n');
  s.eq('ls [abc].txt | xargs -I {} cp {} {}.bak; ls *.bak | wc -l; find . -name "*.bak" | xargs rm; ls *.bak 2>&1 | wc -l', '3\n1\n');
  s.eq('echo nope | xargs ls > /dev/null 2>&1; echo $?; echo | xargs -r echo vide', '123\n');
  s.eq('zip -r arch.zip d1 a.txt | wc -l; unzip -l arch.zip | tail -1 | tr -s " "; zip vide.zip nope', "6\n 46 6 files\n\tzip warning: name not matched: nope\n\nzip error: Nothing to do! (vide.zip)\n", 12);
  s.eq('unzip -q arch.zip -d out; cat out/d1/sub/f; diff -r d1 out/d1; echo $?; unzip a.txt 2>&1 | grep -c "not found"', 'x\n0\n1\n');
  s.eq('rsync -av d1/ sauve/ | head -5', 'sending incremental file list\n./\na.txt\nseul\nsub/\n');
  s.eq('echo plus > d1/nouveau; rm d1/seul; rsync -avn --delete d1/ sauve/ | sed -n 2,3p; ls sauve | wc -l', 'deleting seul\nnouveau\n3\n');
  s.eq('rsync -a --delete d1/ sauve/; diff -r d1 sauve; echo $?; rsync -av d1/ sauve/ | sed -n 2p', '0\n\n');
  s.eq('rsync -a d1 sauve2; ls sauve2; rsync d1 x', 'd1\nskipping directory d1\n');
  s.eq('chmod 700 d1/a.txt; rsync -a d1/ sauve/; ls -l sauve/a.txt | cut -c1-10', '-rwx------\n');
  s.eq('rsync -a d1 etidyan@nimporte.lan:/srv/ 2>&1 | head -1', 'ssh: Could not resolve hostname nimporte.lan: Name or service not known\n');
  s.eq('at now + 5 minutes', /at: no command given/, 1);
  s.eq('echo "touch ~/fait.txt" | at demain', 'syntax error. Last token seen: demain\nGarbled time\n', 1);
  s.eq('echo "touch ~/fait.txt" | at now + 5 minutes 2>&1 | head -1; atq | cut -f1; at -c 1 | tail -1', 'warning: commands will be executed using /bin/sh\n1\ntouch ~/fait.txt\n');
  ok(!s.sh.fs.get('/home/etidyan/fait.txt'), 'at: travay la poko egzekite');
  s.sh.sys.at.jobs[0].t = Date.now() - 1000;
  s.eq('ls ~/fait.txt; atq | wc -l', '/home/etidyan/fait.txt\n0\n');
  s.eq('echo "echo x" | sudo at noon tomorrow 2>/dev/null; atq | wc -l; atrm 2; sudo atrm 2; sudo atq | wc -l', '0\n2: Not owner\n0\n');
}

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
  'admin:01': (s) => 'echo TISHELL{' + s.run('stat ~/missions/droits/rapport.txt | grep Uid | cut -c11-13').out.trim() + '}',
  'admin:02': (s) => s.run('chmod 750 ~/missions/droits/outil.sh'),
  'admin:03': (s) => s.run('chmod g+r ~/missions/droits/notes.txt'),
  'admin:04': (s) => s.run('chmod go-rwx ~/missions/droits/coffre'),
  'admin:05': (s) => { ok(/equipe/.test(s.run('groups').out), 'admin 05: etidyan nan gwoup equipe'); ok(!s.run('chgrp equipe ~/missions/droits/projet.txt').ev, 'admin 05: chgrp sèl pa ase'); return s.run('chmod 660 ~/missions/droits/projet.txt'); },
  'admin:06': (s) => { s.run('umask 077'); const r = s.run('touch ~/missions/droits/secret.txt'); s.run('umask 022'); return r; },
  'admin:07': (s) => s.run('chmod 1777 ~/missions/droits/commun'),
  'admin:08': (s) => { ok(s.run('chown etidyan ~/missions/droits/recu.txt').code === 1, 'admin 08: chown san sudo refize'); return s.run('sudo chown etidyan ~/missions/droits/recu.txt'); },
  'admin:09': (s) => { const f = s.run('find /srv/depot -group equipe').out.trim().split('\n'); ok(f.length === 1, 'admin 09: yon sèl fichye pou gwoup equipe', f.join(' ')); return 'cat ' + f[0]; },
  'admin:10': (s) => s.run('sudo useradd -m ana'),
  'admin:11': (s) => s.run('sudo groupadd etudiants'),
  'admin:12': (s) => s.run('sudo gpasswd -a ana etudiants'),
  'admin:13': (s) => { s.run('sudo usermod -G sudo ana'); ok(!s.game.test(s.game.current().m.check), 'admin 13: -G san -a retire etudiants'); return s.run('sudo usermod -aG etudiants ana'); },
  'admin:14': (s) => 'echo TISHELL{' + s.run('grep ^sudo /etc/group | cut -d: -f3').out.trim() + '}',
  'admin:15': (s) => { s.run('sudo mkdir /srv/etudiants'); s.run('sudo chgrp etudiants /srv/etudiants'); return s.run('sudo chmod 770 /srv/etudiants'); },
  'admin:16': (s) => s.run('sudo userdel -r ana'),
  'admin:17': (s) => 'echo TISHELL{' + s.run("ps aux | grep 'worker' | awk '{print " + String.fromCharCode(36) + "1}'").out.trim().split('\n')[0] + '}',
  'admin:18': (s) => { s.run('sleep 500 &'); ok(/sleep 500/.test(s.run('jobs').out), 'admin 18: travay la ap mache'); return s.run('kill %1'); },
  'admin:19': (s) => { ok(s.run('systemctl stop cups').code === 1, 'admin 19: stop san sudo refize'); return s.run('sudo systemctl stop cups'); },
  'admin:20': (s) => { s.run('echo "30 7 * * * date >> ~/reveil.txt" > /tmp/ct'); return s.run('crontab /tmp/ct'); },
  'admin:21': (s) => { ok(!s.run('ln -s Documents ~/missions/outils/docs').ev, 'admin 21: yon lyen relatif ki kase pa valide'); s.run('rm ~/missions/outils/docs'); return s.run('ln -s ~/Documents ~/missions/outils/docs'); },
  'admin:22': (s) => { ok(!s.run("sed -i 's/localhost/serveur.lan/' ~/missions/outils/config.ini").ev, 'admin 22: san g, yon localhost rete'); return s.run("sed -i 's/localhost/serveur.lan/g' ~/missions/outils/config.ini"); },
  'admin:23': (s) => 'echo TISHELL{' + s.run("awk -F';' '{s += " + String.fromCharCode(36) + "2} END {print s}' ~/missions/outils/ventes.csv").out.trim() + '}',
  'admin:24': (s) => { s.run('cd ~/missions/outils'); ok(!s.run('tar -cvf sauvegarde.tar.gz site').ev, 'admin 24: san z, achiv la pa konprese'); return s.run('tar -czvf sauvegarde.tar.gz site'); },
  'admin:25': (s) => { ok(!s.run('echo "Je suis etidyan sur tishell" > ~/missions/outils/carte.txt').ev, 'admin 25: tape repons lan alamen pa valide'); return s.run('echo "Je suis ' + String.fromCharCode(36) + '(whoami) sur ' + String.fromCharCode(36) + '(hostname)" > ~/missions/outils/carte.txt'); },
  'avance:01': (s) => { s.sh.fs.writeFile('/home/etidyan/missions/scripts/salut.sh', '#!/bin/bash\necho "Bonjour le monde"\n', 'etidyan'); ok(!s.run('bash ~/missions/scripts/salut.sh').ev, 'avance 01: fòk li egzekitab'); s.run('chmod +x ~/missions/scripts/salut.sh'); return s.run('~/missions/scripts/salut.sh'); },
  'avance:02': (s) => { s.sh.fs.writeFile('/home/etidyan/missions/scripts/bonjour.sh', '#!/bin/bash\necho "Bonjour ' + DOL + '1"\n', 'etidyan'); ok(!s.run('bash ~/missions/scripts/bonjour.sh Ana').ev, 'avance 02: fòk agiman an se Linux'); return s.run('bash ~/missions/scripts/bonjour.sh Linux'); },
  'avance:03': (s) => { s.sh.fs.writeFile('/home/etidyan/missions/scripts/verif.sh', '#!/bin/bash\nif [ -e "' + DOL + '1" ]; then\n  echo existe\nelse\n  echo absent\nfi\n', 'etidyan'); ok(s.run('bash ~/missions/scripts/verif.sh /etc/passwd').out === 'existe\n', 'avance 03: branch «existe»'); return s.run('bash ~/missions/scripts/verif.sh /etc/fantome'); },
  'avance:04': (s) => s.run('for i in {1..5}; do mkdir ~/missions/scripts/projets/p' + DOL + 'i; done'),
  'avance:05': (s) => s.run('while read nom; do echo "serveur: ' + DOL + 'nom"; done < ~/missions/scripts/serveurs.txt > ~/missions/scripts/rapport.txt'),
  'avance:06': (s) => { s.sh.fs.writeFile('/home/etidyan/missions/scripts/service.sh', '#!/bin/bash\ncase "' + DOL + '1" in\n  start) echo ON ;;\n  stop) echo OFF ;;\n  *) echo usage ;;\nesac\n', 'etidyan'); ok(s.run('bash ~/missions/scripts/service.sh start').out === 'ON\n' && s.run('bash ~/missions/scripts/service.sh x').out === 'usage\n', 'avance 06: lòt branch yo'); return s.run('bash ~/missions/scripts/service.sh stop'); },
  'avance:07': (s) => { ok(!s.run('setfacl -m u:bandi:rw ~/missions/acces/dossier.txt').ev, 'avance 07: rw twòp'); return s.run('setfacl -m u:bandi:r ~/missions/acces/dossier.txt'); },
  'avance:08': (s) => s.run('setfacl -m g:equipe:rw ~/missions/acces/planning.txt'),
  'avance:09': (s) => { s.run('chgrp equipe ~/missions/acces/partage'); const r = s.run('chmod 2770 ~/missions/acces/partage'); s.run('touch ~/missions/acces/partage/x'); ok(/ equipe /.test(s.run('ls -l ~/missions/acces/partage').out), 'avance 09: nouvo fichye a eritye gwoup la'); return r; },
  'avance:10': (s) => { const f = s.run('find /opt/outils -perm -4000').out.trim().split('\n'); ok(f.length === 1, 'avance 10: yon sèl fichye SUID', f.join(' ')); return 'cat ' + f[0]; },
  'avance:11': (s) => { ok(!s.run('echo "bandi ALL=(ALL) ALL" | sudo tee /etc/sudoers.d/bandi').ev, 'avance 11: ALL twòp'); return s.run('echo "bandi ALL=(ALL) /usr/bin/systemctl" | sudo tee /etc/sudoers.d/bandi'); },
  'avance:12': (s) => { ok(s.run('chage -M 90 bandi').code === 1, 'avance 12: chage san sudo refize'); return s.run('sudo chage -M 90 bandi'); },
  'avance:13': (s) => 'echo TISHELL{' + s.run('grep "Failed password" ~/missions/journaux/auth.log | grep -o "from [0-9.]*" | sort | uniq -c | sort -n | tail -1').out.trim().split(' ').pop() + '}',
  'avance:14': (s) => 'echo TISHELL{' + (s.run('who | grep bandi').out.match(/\(([\d.]+)\)/) || [])[1] + '}',
  'avance:15': (s) => 'echo TISHELL{' + (s.run('journalctl -u ssh | grep "Accepted password for bandi"').out.match(/sshd\[(\d+)\]/) || [])[1] + '}',
  'avance:16': (s) => { ok(!s.run('sudo logrotate /etc/logrotate.conf').ev, 'avance 16: san -f anyen pa vire'); return s.run('sudo logrotate -f /etc/logrotate.conf'); },
  'systeme:01': (s) => { ok(!s.run('lsblk').ev, 'systeme 01: gade pa ase'); return s.run("printf 'n\\n\\n\\n\\n+500M\\nw\\n' | sudo fdisk /dev/sdb"); },
  'systeme:02': (s) => { s.run('sudo mkfs.ext4 /dev/sdb1'); s.run('sudo mkdir /mnt/data'); return s.run('sudo mount /dev/sdb1 /mnt/data'); },
  'systeme:03': (s) => { ok(!s.run('echo "/dev/sdb1 /mnt/data ext4 defaults 0 2" | sudo tee -a /etc/fstab').ev, 'systeme 03: fòk gen yon reboot'); return s.run('sudo reboot'); },
  'systeme:04': (s) => { s.run('sudo parted -s /dev/sdb mkpart primary linux-swap 501MiB 801MiB'); ok(!s.run('sudo mkswap /dev/sdb2').ev, 'systeme 04: mkswap pa ase'); return s.run('sudo swapon /dev/sdb2'); },
  'systeme:05': (s) => { s.run('sudo pvcreate /dev/sdc'); s.run('sudo vgcreate vg0 /dev/sdc'); return s.run('sudo lvcreate -L 400M -n web vg0'); },
  'systeme:06': (s) => { s.run('sudo mount -o remount,usrquota /mnt/data'); s.run('sudo quotacheck -cum /mnt/data'); s.run('sudo quotaon /mnt/data'); return s.run('sudo setquota -u bandi 1000 2000 0 0 /mnt/data'); },
  'systeme:07': (s) => { ok(!s.run('sudo hostname serveur-web').ev, 'systeme 07: hostname sèl pa dire'); return s.run('sudo hostnamectl set-hostname serveur-web'); },
  'systeme:08': (s) => {
    s.sh.fs.writeFile('/etc/network/interfaces', 'auto lo\niface lo inet loopback\n\nauto eth0\niface eth0 inet static\n    address 192.168.1.50/24\n    gateway 192.168.1.1\n', 'root');
    ok(!s.run('ip -br a').ev, 'systeme 08: fòk konfigirasyon an aplike');
    s.run('sudo systemctl restart networking');
    return s.run('ip -br a');
  },
  'systeme:09': (s) => { s.run('sudo ufw allow ssh'); s.run('sudo ufw allow 80/tcp'); return s.run('sudo ufw enable'); },
  'systeme:10': (s) => {
    s.run("sudo sed -i 's/^#Port 22/Port 2222/' /etc/ssh/sshd_config"); s.run("sudo sed -i 's/^#PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config");
    ok(!s.run('ss -tln').ev, 'systeme 10: fòk sèvis la relanse');
    s.run('sudo systemctl restart ssh');
    return s.run('ss -tln');
  },
  'systeme:11': (s) => {
    s.sh.fs.writeFile('/etc/systemd/system/veille.service', '[Unit]\nDescription=Veille\n\n[Service]\nExecStart=/opt/veille.sh\n\n[Install]\nWantedBy=multi-user.target\n', 'root');
    ok(s.run('sudo systemctl start veille').code === 5, 'systeme 11: san daemon-reload inite a pa egziste');
    s.run('sudo systemctl daemon-reload');
    ok(!s.run('sudo systemctl start veille').ev, 'systeme 11: start san enable pa ase');
    return s.run('sudo systemctl enable veille');
  },
  'systeme:12': () => 'diff ~/missions/outils/service.conf.bak ~/missions/outils/service.conf',
  'systeme:13': (s) => s.run('rsync -a ~/missions/outils/site/ ~/missions/outils/miroir/'),
  'systeme:14': (s) => s.run('cd ~/missions/outils && zip -r site.zip site'),
  'systeme:15': (s) => s.run('cd ~/missions/outils/vrac && cat ../a_supprimer.txt | xargs rm'),
  'systeme:16': (s) => { ok(!s.run('echo "touch ~/missions/outils/fait.txt" | at now + 5 minutes').ev, 'systeme 16: fòk atq'); return s.run('atq'); },
  'baz:20': (s) => {
    const found = s.run('find /var/cache -user bandi -size 1033c').out.trim().split('\n');
    ok(found.length === 1, '20: find jwenn yon sèl fichye', found.join(' '));
    return 'head -n 1 ' + found[0];
  },
};

for (const lang of ['fr', 'kr']) {
  const s = session(lang);
  const TOTAL = 88;
  ok(s.game.list.length === TOTAL && s.game.list[20].key === 'reseau:01' && s.game.list[31].key === 'admin:01', `[${lang}] 88 misyon chaje (20 baz + 11 rezo + 25 admin + 16 avance + 16 systeme)`, String(s.game.list.length));
  ok(s.game.list.every((x) => x.m.code && s.K.MISSION_ICONS[x.m.icon]) && new Set(s.game.list.map((x) => x.m.code)).size === TOTAL
    && new Set(s.game.list.map((x) => x.pack.id + ':' + x.m.icon)).size === TOTAL, `[${lang}] chak misyon gen pwòp non kòd, ak yon ikon ki inik nan pak li`);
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
  ok(/88 \/ 88/.test(s.run('pwogre').out) && /7 · /.test(s.run('pwogre').out) && /17 · /.test(s.run('pwogre').out), `[${lang}] pwogre montre 88 / 88 ak nivo 7 ak 17`);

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
  rejects('check owner san user ni group', (p) => { p.missions[0].check = { type: 'owner', path: '~/x' }; });
  rejects('check user ak yon non ki pa valid', (p) => { p.missions[0].check = { type: 'user', name: 'Ana Maria' }; });
  rejects('check service enkoni', (p) => { p.missions[0].check = { type: 'service', name: 'mysql' }; });
  rejects('gwoup ak yon manm enkoni', (p) => { p.missions[0].setup.push({ group: 'klas', members: ['hacker'] }); });
  {
    const p = raw();
    p.missions[0].setup.push({ group: 'klas', members: ['etidyan'] }, { path: '~/egzanp/g.txt', content: 'x', grp: 'klas' });
    p.missions[0].check = { type: 'all', of: [{ type: 'owner', path: '~/egzanp/g.txt', group: 'klas' }, { type: 'user', name: 'etidyan', groups: ['klas'] }, { type: 'group', name: 'klas' }, { type: 'service', name: 'nginx', active: true }, { type: 'link', path: '~/a', target: '~/b' }, { type: 'lacks', path: '~/egzanp/g.txt', re: 'zzz' }] };
    let okv = null; try { okv = V(p); } catch (e) { okv = e.message; }
    ok(typeof okv === 'object' && okv.missions[0].check.of.length === 6 && okv.missions[0].setup[1].group === 'klas', 'nouvo kalite check ak setup yo valide', String(okv));
  }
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
    ok(s.game.list.length === 90, 'pakè egzanp lan ajoute 2 misyon');
    s.run('misyon 89');
    const n = s.run('grep -c bash ~/egzanp/kont.txt').out.trim();
    ok(s.run(`soumet TISHELL{${n}}`).code === 0 && s.game.isSolved(s.game.list[88]), 'egzanp 1: grep -c + soumet');
    s.run('cp ~/egzanp/kont.txt ~/egzanp/kont.sov');
    const r = s.run('chmod 444 ~/egzanp/kont.sov');
    ok(!!r.ev && r.ev.mission === s.game.list[89], 'egzanp 2: cp + chmod 444 rezoud otomatikman');
    const pl = s.K.online.payload(s.game);
    ok(pl.count === 2 && pl.total === 90 && pl.solved.includes('egzanp:kont'), 'payload senkronizasyon an');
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

/* ---------------- Scripts bash : if, for, while, case, fonctions ---------------- */
{
  const s = session();
  const K = s.K;
  s.eq('for i in 1 2 3; do echo "tour $i"; done', 'tour 1\ntour 2\ntour 3\n', 0);
  s.eq('for i in {1..4}; do echo -n $i; done; echo', '1234\n');
  s.eq('echo a{1,2}b f{3..1}', 'a1b a2b f3 f2 f1\n');
  s.eq('if [ -d Documents ]; then echo oui; else echo non; fi', 'oui\n');
  s.eq('if [ -f nope ]; then echo a; elif [ 3 -gt 2 ]; then echo b; else echo c; fi', 'b\n');
  s.eq('if grep -q root /etc/passwd; then echo trouve; fi', 'trouve\n');
  s.eq('i=1; while [ $i -le 3 ]; do echo $i; i=$((i+1)); done', '1\n2\n3\n');
  s.eq('n=0; until [ $n -ge 2 ]; do ((n++)); done; echo $n', '2\n');
  s.eq('let k=5*2; ((k+=1)); echo $k', '11\n');
  s.eq('case start in st*) echo S ;; stop|halt) echo H ;; *) echo D ;; esac', 'S\n');
  s.eq('x=zzz; case $x in a) echo A;; *) echo def;; esac', 'def\n');
  s.eq('salut() { echo "Bonjour $1 ($#)"; return 3; }; salut Ana Bob; echo $?', 'Bonjour Ana (2)\n3\n');
  s.eq('while read l; do echo "> $l"; done < /etc/hostname', '> tishell\n');
  s.eq('head -2 /etc/passwd | cut -d: -f1 | while read u; do echo "u=$u"; done', 'u=root\nu=etidyan\n');
  s.eq('for u in $(head -2 /etc/passwd | cut -d: -f1); do echo $u; done > /tmp/o.txt; cat /tmp/o.txt', 'root\netidyan\n');
  s.eq('for i in 1 2 3 4; do [ $i = 2 ] && continue; [ $i = 4 ] && break; echo $i; done', '1\n3\n');
  s.eq('while true; do :; done; echo apre', /^tishell: boucle arrêtée après 20000 tours/, 130);
  // Bloc tapé sur plusieurs lignes : invite `>` jusqu'à `done`
  s.run('for i in a b');
  ok(s.sh.pending !== null && s.sh.prompt().cont, 'bloc ouvert: le shell attend la suite');
  s.run('do echo $i');
  s.eq('done', 'a\nb\n', 0);
  ok(s.sh.pending === null, 'bloc fermé');
  s.eq('fi', "bash: syntax error near unexpected token `fi'\n", 2);
  s.eq('echo for if done', 'for if done\n');
  // test / [ ]
  s.eq('[ 1 -eq 1 ] && echo ok; [ a = b ] || echo diff; [ -z "" ] && echo vide', 'ok\ndiff\nvide\n');
  s.eq('[ $VIDE = x ]', 'bash: [: =: unary operator expected\n', 2);
  s.eq('[ 1 -eq 1', "bash: [: missing `]'\n", 2);
  s.eq('test -x /usr/bin/ls -a ! -d /etc/passwd; echo $?', '0\n');
  s.eq('[ -r /etc/shadow ]; echo $?', '1\n');
  s.eq('[ -L /nope ] || [ -s /etc/passwd ] && echo plein', 'plein\n');
  s.eq('[[ abc == a* ]] && echo glob', 'glob\n');
  s.eq('printf "%-5s|%03d|%.1f\\n" ab 7 2.55', 'ab   |007|2.5\n');
  // read : question posée à l'utilisateur
  const rep = ['Ana'];
  K.ask = () => (rep.length ? rep.shift() : null);
  s.eq('read -p "Nom : " nom; echo "Bonjour $nom"', 'Nom : Ana\nBonjour Ana\n');
  s.eq('echo "a b c" > /tmp/l; read x y < /tmp/l; echo "$y"', 'b c\n');
  // Scripts dans des fichiers
  s.sh.fs.writeFile('/home/etidyan/s.sh', '#!/bin/bash\n# commentaire\nif [ $# -lt 1 ]; then\n  echo "usage: $0 nom"\n  exit 2\nfi\nfor a in "$@"; do\n  echo "arg $a"\ndone\necho fin\n', 'etidyan');
  s.eq('bash s.sh; echo "code $?"', 'usage: s.sh nom\ncode 2\n');
  s.eq('bash s.sh x "y z"; echo "code $?"', 'arg x\narg y z\nfin\ncode 0\n');
  s.eq('./s.sh k', 'bash: ./s.sh: Permission denied\n', 126);
  s.eq('chmod +x s.sh; ./s.sh k | wc -l', '2\n');
  s.eq('echo "V=42; f() { echo fn; }" > lib.sh; source lib.sh; echo $V; f', '42\nfn\n');
  s.sh.fs.writeFile('/home/etidyan/u.sh', 'n=0\nwhile read ligne; do\n  n=$((n+1))\ndone < /etc/passwd\necho "$n comptes"\n[ $n -gt 2 ] || exit 1\ncase $1 in\n  -v) echo verbeux ;;\n  *) echo normal ;;\nesac\n', 'etidyan');
  s.eq('bash u.sh -v', /^\d+ comptes\nverbeux\n$/, 0);
  s.eq('man if | head -1', /^IF\(1\)/);
}

/* ---------------- Droits avancés : SUID/SGID, ACL, sudoers, chage ---------------- */
{
  const s = session();
  s.eq('ls -l /usr/bin/passwd | cut -c1-10', '-rwsr-xr-x\n');
  s.eq('find /usr/bin -perm -4000 | wc -l', '9\n');
  s.eq('touch a; chmod u+s,g+s a; ls -l a | cut -c1-10', '-rwSr-Sr--\n');
  s.eq('chmod 4755 a; ls -l a | cut -c1-10; chmod u-s a; ls -l a | cut -c1-10', '-rwsr-xr-x\n-rwxr-xr-x\n');
  // SGID sur un dossier : le groupe est hérité
  s.run('sudo mkdir /srv/projet; sudo chgrp sudo /srv/projet; sudo chmod 2775 /srv/projet');
  s.eq('touch /srv/projet/f; mkdir /srv/projet/d; ls -l /srv/projet | cut -d" " -f1,3,4', 'total\ndrwxr-sr-x etidyan sudo\n-rw-r--r-- etidyan sudo\n');
  // ACL
  s.run('echo secret > r.txt; chmod 600 r.txt');
  s.eq('setfacl -m u:bandi:r r.txt; ls -l r.txt | cut -c1-11', '-rw-------+\n');
  s.eq('getfacl r.txt', '# file: r.txt\n# owner: etidyan\n# group: etidyan\nuser::rw-\nuser:bandi:r--\ngroup::---\nmask::r--\nother::---\n\n', 0);
  s.run('sudo su - bandi');
  s.eq('cat /home/etidyan/r.txt', 'secret\n', 0);
  s.eq('echo x >> /home/etidyan/r.txt', 'bash: /home/etidyan/r.txt: Permission denied\n', 1);
  s.run('exit');
  s.eq('setfacl -m g:sudo:rw,m::r r.txt; getfacl r.txt | grep sudo', 'group:sudo:rw-\t#effective:r--\n');
  s.eq('setfacl -x u:bandi r.txt; getfacl r.txt | grep -c bandi', '0\n');
  s.eq('setfacl -b r.txt; ls -l r.txt | cut -c1-11', '-rw------- \n');
  s.eq('setfacl -m u:personne:r r.txt', 'setfacl: Option -m: Invalid argument near character 3\n', 2);
  s.eq('setfacl -m u:bandi:r /etc/hostname', 'setfacl: /etc/hostname: Operation not permitted\n', 1);
  s.eq('getfacl /etc/hostname | head -2', "getfacl: Removing leading '/' from absolute path names\n# file: etc/hostname\n# owner: root\n");
  // sudoers
  s.eq('sudo -l | tail -1', '    (ALL : ALL) ALL\n');
  s.eq('sudo visudo -c', '/etc/sudoers: parsed OK\n', 0);
  s.eq('visudo', 'visudo: /etc/sudoers: Permission denied\n', 1);
  ok(s.run('sudo visudo').actions.some((a) => a.type === 'edit' && a.path === '/etc/sudoers' && a.user === 'root'), 'visudo ouvre /etc/sudoers en root');
  s.run('sudo useradd -m ana; echo "ana ALL=(ALL) NOPASSWD: /usr/bin/systemctl" | sudo tee /etc/sudoers.d/ana > /dev/null');
  s.run('sudo su - ana');
  s.eq('sudo -l | tail -1', '    (ALL) NOPASSWD: /usr/bin/systemctl\n');
  s.eq('sudo systemctl stop cups; systemctl is-active cups', 'inactive\n');
  s.eq('sudo cat /etc/shadow', "Sorry, user ana is not allowed to execute '/usr/bin/cat /etc/shadow' as root on tishell.\n", 1);
  s.eq('sudo -i', "Sorry, user ana is not allowed to execute '/usr/bin/bash' as root on tishell.\n", 1);
  s.run('exit'); s.run('sudo su - bandi');
  s.eq('sudo ls', 'bandi is not in the sudoers file.  This incident will be reported.\n', 1);
  s.run('exit');
  s.eq('whoami', 'etidyan\n');
  // chage
  s.eq('sudo chage -l bandi | grep Maximum', 'Maximum number of days between password change\t\t: 99999\n');
  s.eq('sudo chage -M 90 -W 14 -E 2027-06-30 bandi; sudo grep bandi /etc/shadow', 'bandi:!:19000:0:90:14::20999:\n');
  s.eq('sudo chage -l bandi | grep "Account expires"', 'Account expires\t\t\t\t\t\t: Jun 30, 2027\n');
  s.eq('chage -l bandi', 'chage: Permission denied.\n', 1);
  s.eq('chage -M 30 etidyan', 'chage: Permission denied.\n', 1);
  s.eq('sudo chage -l zzz', "chage: user 'zzz' does not exist in /etc/passwd\n", 1);
}

/* ---------------- Journaux : journalctl, /var/log, who, last, logrotate ---------------- */
{
  const s = session();
  s.eq('cat /var/log/auth.log', 'cat: /var/log/auth.log: Permission denied\n', 1);
  s.eq('sudo grep -c "Failed password" /var/log/auth.log', '5\n');   // 4 tentatives + la ligne de sudo qui contient la commande, comme en vrai
  s.eq('sudo cat /var/log/auth.log | grep -c "sshd.*Failed password"', '4\n');
  s.eq('journalctl -k | wc -l', '6\n');
  s.eq('journalctl -u ssh | head -1', /sshd\[398\]: Server listening on 0\.0\.0\.0 port 22\.\n$/);
  s.eq('journalctl -u zzz', '-- No entries --\n', 0);
  s.eq('sudo systemctl stop nginx; journalctl -u nginx -n 1', /systemd\[1\]: Stopped nginx\.service\.\n$/);
  s.eq('sudo systemctl start nginx; journalctl -n 1 -r', /COMMAND=\/usr\/bin\/systemctl start nginx\n$|Started nginx\.service\.\n$/);
  s.eq('journalctl -p err | grep -c "NOT in sudoers"', '1\n');
  s.eq('logger -t test bonjour; journalctl -n 1', /test: bonjour\n$/);
  s.eq('sudo tail -1 /var/log/auth.log', /sudo:\s+etidyan : TTY=pts\/0 ; PWD=\/home\/etidyan ; USER=root ; COMMAND=\/usr\/bin\/tail -1 \/var\/log\/auth\.log\n$/);
  s.eq('who | cut -d" " -f1', 'etidyan\nbandi\n');
  s.eq('who -q', 'etidyan bandi\n# users=2\n');
  s.eq('users', 'bandi etidyan\n');
  s.eq('w | sed -n 2p', 'USER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU WHAT\n');
  s.eq('last -n 2 | wc -l', '4\n');
  s.eq('last bandi | grep -c bandi', '2\n');
  s.eq('lastb', 'lastb: cannot open /var/log/btmp: Permission denied\n', 1);
  s.eq('sudo lastb | head -1', /^etidyan  ssh:notty    203\.0\.113\.77/);
  s.eq('lastlog -u bandi | tail -1', /^bandi            pts\/1    192\.168\.1\.37/);
  s.eq('lastlog -u root | tail -1', /\*\*Never logged in\*\*\n$/);
  s.eq('logrotate -f /etc/logrotate.conf', 'error: error creating output file /var/lib/logrotate/status.tmp: Permission denied\n', 1);
  s.eq('sudo logrotate -f /etc/logrotate.conf; ls /var/log', 'auth.log    dpkg.log    nginx       syslog.1\nauth.log.1  kern.log    syslog\n');
  s.eq('sudo wc -c /var/log/syslog | cut -d" " -f1; sudo logrotate -f /etc/logrotate.conf; ls /var/log | grep -c syslog', '0\n3\n');
  s.eq('logrotate -d /etc/logrotate.conf 2>&1 | head -1', 'rotating pattern: /var/log/syslog  weekly (4 rotations)\n');
  // Une ancienne sauvegarde reçoit les fichiers manquants, sans rien écraser
  const fs = s.sh.fs;
  delete fs.get('/etc').c.sudoers; fs.get('/etc').c['login.defs'].s = 'perso\n';
  const again = new s.K.Shell(fs, s.sh.serialize());
  ok(fs.get('/etc/sudoers') && fs.get('/etc/login.defs').s === 'perso\n' && again.user === 'etidyan', 'sysInit: complète sans écraser');
}

console.log(`${fail ? '✘' : '✔'} ${pass} tès pase, ${fail} echwe`);
process.exit(fail ? 1 : 0);
