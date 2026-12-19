// Caché de la app para poder abrirla sin conexión una vez instalada.
// Estrategia: red primero (para recibir mejoras) y caché como respaldo.
const CACHE = 'calculadora-estructuras-v11';
const ARCHIVOS = [
    './',
    'index.html',
    'style.css?v=11',
    'script.js?v=11',
    'math.js?v=11',
    'manifest.webmanifest',
    'icon.svg',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then((cache) => cache.addAll(ARCHIVOS)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    event.respondWith(
        fetch(event.request, { cache: 'no-cache' })
            .then((respuesta) => {
                const copia = respuesta.clone();
                caches.open(CACHE).then((cache) => cache.put(event.request, copia));
                return respuesta;
            })
            .catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
});
