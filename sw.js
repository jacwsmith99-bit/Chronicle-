const CACHE='chronicle-shell-v2'
const entries=['./','./index.html','./style.css','./app.js','./map.js','./game.js','./world.js','./icons.js','./flags.js','./store.js','./earth.json','./manifest.webmanifest','./fonts/DMSans_400Regular.woff','./fonts/DMSans_700Bold.woff','./fonts/Lora_400Regular.woff','./fonts/Lora_700Bold.woff']
const shell=new Set(entries.map(path=>new URL(path,self.registration.scope).href))
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(entries)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('chronicle-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||!shell.has(req.url))return
  event.respondWith(fetch(req).then(resp=>{
    if(resp.ok&&!resp.redirected){let copy=resp.clone();caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{})}
    return resp
  }).catch(()=>caches.match(req)))
})
