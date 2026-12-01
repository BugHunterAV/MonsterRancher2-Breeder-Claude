// sw.js — Service Worker para funcionamento 100% offline do MR2 Breeder DX
const CACHE_NAME = 'mr2-breeder-v32';

const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.webmanifest',
    './assets/favicon.svg',
    './vendor/chart.umd.min.js',
    './css/tokens.css?v=32',
    './css/base.css?v=32',
    './css/components.css?v=32',
    './css/views.css?v=32',
    './js/variations_data.js?v=32',
    './js/unlocks_data.js?v=32',
    './js/data.js?v=32',
    './js/icons.js?v=32',
    './js/breeding.js?v=32',
    './js/advisor.js?v=32',
    './js/explorer.js?v=32',
    './js/target.js?v=32',
    './js/save_parser.js?v=32',
    './js/storage.js?v=32',
    './js/ui/core.js?v=32',
    './js/ui/forms.js?v=32',
    './js/ui/calculator_ui.js?v=32',
    './js/ui/explorer_ui.js?v=32',
    './js/ui/target_ui.js?v=32',
    './js/ui/dex_ui.js?v=32',
    './js/ui/modals.js?v=32',
    './js/ui/app.js?v=32'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(CORE_ASSETS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        caches.match(req).then(cached => {
            if (cached) return cached;
            return fetch(req).then(response => {
                if (response && response.status === 200 && response.type === 'basic') {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
                }
                return response;
            });
        })
    );
});
