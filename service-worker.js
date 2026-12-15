/* Netlify migration: replace and retire any previous Sakalis Service Worker.
   No fetch interception: missing assets MUST return 404, never index.html. */
self.addEventListener('install',event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('sakalis-')) await caches.delete(key);
  await self.clients.claim();await self.registration.unregister();
})());});
