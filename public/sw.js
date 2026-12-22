// Production build injects the immutable asset list and build ID.
const version='__LASEM_BUILD__'
const cacheName='perpus-lasem-shell-'+version
const assets=['/','/index.html','/manifest.webmanifest','/logo-terang-literasi-transparent.png',/* LASEM_ASSETS */]
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets)))
})
self.addEventListener('message',event=>{
  if(event.data==='activate')self.skipWaiting()
})
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if((name.startsWith('perpus-lasem-shell-')||name==='perpus-lasem-v1')&&name!==cacheName)await caches.delete(name)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const r=event.request, url=new URL(r.url)
 if(r.method!=='GET'||url.origin!==location.origin)return
 if(r.mode==='navigate'){
   event.respondWith(fetch(r).catch(()=>caches.open(cacheName).then(c=>c.match('/index.html'))))
 }else if(assets.includes(url.pathname)){
   event.respondWith(caches.open(cacheName).then(async c=>await c.match(url.pathname)||fetch(r)))
 }
})
