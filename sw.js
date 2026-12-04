const CACHE='tatanka-v84';
// Fichiers de l'appli : indispensables, mis en cache à l'installation
const ASSETS=[
  '/',
  '/index.html',
  '/hero.jpg',
  '/logo.png',
  '/logo-header.png'
];
// Moteur du scanner (site extérieur) : mis en cache si possible, sans bloquer l'installation
const CDN_ASSETS=[
  'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.5/dist/iife/ponyfill.js'
];

self.addEventListener('install',e=>{
  e.waitUntil(
    caches.open(CACHE).then(c=>
      c.addAll(ASSETS).then(()=>Promise.all(CDN_ASSETS.map(u=>c.add(u).catch(()=>{}))))
    ).then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys().then(keys=>
      Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))
    ).then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);

  // index.html — réseau en priorité, mis en cache à chaque succès, servi depuis le cache hors-ligne
  if(url.pathname==='/'||url.pathname==='/index.html'){
    e.respondWith(
      fetch(e.request).then(response=>{
        if(response.ok){
          const clone=response.clone();
          caches.open(CACHE).then(c=>c.put('/index.html',clone));
        }
        return response;
      }).catch(()=>caches.match('/index.html'))
    );
    return;
  }

  // Supabase et APIs — toujours réseau
  if(url.hostname.includes('supabase.co')||url.hostname.includes('openfoodfacts.org')){
    e.respondWith(fetch(e.request).catch(()=>new Response('{}',{headers:{'Content-Type':'application/json'}})));
    return;
  }

  // Assets statiques — cache first
  e.respondWith(
    caches.match(e.request).then(cached=>{
      if(cached)return cached;
      return fetch(e.request).then(response=>{
        if(response.ok&&(url.origin===self.location.origin||url.hostname.includes('cdnjs')||url.hostname.endsWith('jsdelivr.net'))){
          const clone=response.clone();
          caches.open(CACHE).then(c=>c.put(e.request,clone));
        }
        return response;
      }).catch(()=>{
        if(e.request.destination==='document')return caches.match('/index.html');
      });
    })
  );
});
