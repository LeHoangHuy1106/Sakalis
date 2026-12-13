const CACHE='sakalis-reader-web-1.6.0';
const SHELL=['./','./index.html','./assets/css/app.css','./assets/js/app.js','./assets/data/sakalis.json','./assets/data/sakalis-embedded.js','./assets/images/eink-grain.png','./assets/images/icon.svg','./assets/audio/sakalis-background.mp3'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;event.respondWith(fetch(req).then(res=>{if(res.ok){const clone=res.clone();caches.open(CACHE).then(cache=>cache.put(req,clone));}return res;}).catch(()=>caches.match(req).then(r=>r||caches.match('./index.html'))));});
