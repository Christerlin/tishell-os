/* TiShell OS — service worker: tout fichye yo nan kach, pou paj la mache san entènèt.
 * Chanje VERSION chak fwa yon fichye chanje, pou navigatè yo pran nouvo vèsyon an. */
'use strict';
const VERSION = 'tishell-os-v14';
const ASSETS = [
  './',
  'index.html',
  'css/style.css',
  'js/util.js',
  'js/commands.js',
  'js/textutils.js',
  'js/sysadmin.js',
  'js/vfs.js',
  'js/shell.js',
  'js/flow.js',
  'js/secu.js',
  'js/disk.js',
  'js/config.js',
  'js/i18n.js',
  'js/challenges.js',
  'challenges/baz.js',
  'challenges/reseau.js',
  'challenges/admin.js',
  'challenges/avance.js',
  'challenges/systeme.js',
  'js/online.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Kach an premye pou fichye paj la; tout rès la (pakè, sèvè klasman) ale dirèk sou rezo a.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).catch(() => {
      if (req.mode === 'navigate') return caches.match('index.html');
      return Response.error();
    })),
  );
});
