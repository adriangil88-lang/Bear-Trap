// Service worker de Bear Trap. La versión (BUILD) la estampa release.js en cada publicación.
// - Guarda el juego (y los PDF) en el dispositivo: tras la primera visita funciona sin conexión.
// - Una versión nueva se descarga en segundo plano y NO se activa sola: la página avisa («Hay una versión nueva») y el jugador pulsa Actualizar.
const C='beartrap-202612220435';
const FILES=['./','./index.html','./manifest.webmanifest','./icon.png','./pdf/rulebook.pdf','./pdf/aid.pdf','./pdf/playbook.pdf'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(FILES.map(u=>
  fetch(new Request(u,{cache:'reload'})).then(r=>{if(!r.ok)throw new Error(u+' '+r.status);return c.put(u,r)}).catch(err=>{if(/index|^\.\/$/.test(u))throw err})   // los PDF son opcionales; la página no
))))});
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k.startsWith('beartrap-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.origin!==location.origin||u.pathname.endsWith('/version.json'))return;      // version.json siempre de la red
  e.respondWith(caches.open(C).then(c=>c.match(r,{ignoreSearch:true}).then(hit=>hit||fetch(r).then(res=>{if(res&&res.ok)c.put(r,res.clone());return res}).catch(()=>r.mode==='navigate'?c.match('./index.html'):Response.error()))));
});
