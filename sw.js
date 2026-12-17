const CACHE="comunicazioni-vvf-v73";
const ASSETS=["./","./index.html","./manifest.webmanifest","./assets/app.css","./assets/chat.css","./assets/phone.js","./assets/chat.js","./assets/settings.js","./assets/look.js","./assets/forms.js","./assets/docs.js","./assets/org.js","./assets/app.js","./assets/config.js","./assets/stemma-192.png","./assets/theme.css","./assets/curve.svg","./assets/monti.svg"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// Prima la rete: gli aggiornamenti arrivano subito. La copia locale serve solo senza connessione.
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));}return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true})));
});

self.addEventListener("push",event=>{
  let payload={};
  try{payload=event.data?event.data.json():{};}catch{payload={body:event.data?.text?.()||"Hai ricevuto una nuova comunicazione."};}
  const title=!payload.title||payload.title==="Comunicazioni VVF"?"Ispettore":payload.title;
  const options={
    body:payload.body||"Hai ricevuto una nuova comunicazione.",
    icon:"./assets/stemma-192.png",
    badge:"./assets/badge-96.png",
    data:{url:payload.url||"./"},
    tag:payload.conversation_id||"comunicazione-vvf",
    renotify:true
  };
  event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||"./",self.location.origin).href;
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){
      if(new URL(client.url).origin===self.location.origin){
        client.postMessage({vvfOpen:target});return client.focus();
      }
    }
    return clients.openWindow(target);
  }));
});
