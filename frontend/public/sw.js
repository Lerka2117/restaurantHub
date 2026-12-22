const CACHE = 'restauranthub-lab8-v2';
const SHELL = ['/mobile.html', '/icons.svg', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache=await caches.open(CACHE);
    await cache.addAll(SHELL);
    const shell=await cache.match('/mobile.html');
    const markup=await shell.text();
    const assets=[...markup.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match=>match[1]);
    await cache.addAll(assets);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('restauranthub-lab8-')&&key!==CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')) return;
  if (event.request.mode==='navigate' && url.pathname==='/mobile.html') {
    event.respondWith(fetch(event.request).catch(()=>caches.match('/mobile.html')));
  } else if (SHELL.includes(url.pathname)||url.pathname.startsWith('/assets/')||url.pathname.startsWith('/img/')) {
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      const cached=await cache.match(event.request);
      if(cached)return cached;
      const response=await fetch(event.request);
      if(response.ok)await cache.put(event.request,response.clone());
      return response;
    })());
  }
});
