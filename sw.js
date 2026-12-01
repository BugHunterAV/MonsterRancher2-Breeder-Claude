// sw.js — Service Worker para funcionamento 100% offline do MR2 Breeder DX
const CACHE_NAME = 'mr2-breeder-v36';

const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.webmanifest',
    './assets/favicon.svg',
    './vendor/chart.umd.min.js?v=36',
    './css/tokens.css?v=36',
    './css/base.css?v=36',
    './css/components.css?v=36',
    './css/views.css?v=36',
    './js/variations_data.js?v=36',
    './js/unlocks_data.js?v=36',
    './js/data.js?v=36',
    './js/icons.js?v=36',
    './js/game_icons.js?v=36',
    './js/breeding.js?v=36',
    './js/advisor.js?v=36',
    './js/explorer.js?v=36',
    './js/target.js?v=36',
    './js/copilot.js?v=36',
    './js/save_parser.js?v=36',
    './js/storage.js?v=36',
    './js/ui/core.js?v=36',
    './js/ui/forms.js?v=36',
    './js/ui/calculator_ui.js?v=36',
    './js/ui/explorer_ui.js?v=36',
    './js/ui/target_ui.js?v=36',
    './js/ui/dex_ui.js?v=36',
    './js/ui/copilot_ui.js?v=36',
    './js/ui/modals.js?v=36',
    './js/ui/app.js?v=36'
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
    if (url.pathname.startsWith('/api/') || url.pathname === '/ws') return;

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
