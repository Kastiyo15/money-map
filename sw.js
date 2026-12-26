// Generated.
const RELEASE="b579cdbff8fa20aea3ca";
const FILES=[
  "app.json",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "css/app.css",
  "index.html",
  "js/app.js",
  "js/core.js",
  "js/myspace.js",
  "js/offline.js",
  "js/selftest.js",
  "js/theme.js",
  "manifest.webmanifest"
];
const scope=self.registration.scope;
const prefix='myspace-app:money-map:'+scope+':', cacheName=prefix+RELEASE;
const allowed=new Set(FILES.map(f=>new URL(f,scope).href));allowed.add(scope);
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(FILES.map(f=>new Request(new URL(f,scope),{cache:'reload',credentials:'same-origin'}))))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET'||request.headers.has('Authorization')||!allowed.has(request.url))return;
 const key=request.url===scope?new URL('index.html',scope).href:request.url;
 event.respondWith(caches.open(cacheName).then(cache=>cache.match(key)).then(hit=>hit||fetch(request)));
});
