const CACHE="comunicazioni-vvf-v86";
const ASSETS=["./","./index.html","./manifest.webmanifest","./assets/app.css","./assets/chat.css","./assets/phone.js","./assets/chat.js","./assets/settings.js","./assets/look.js","./assets/nav.js","./assets/store.js","./assets/forms.js","./assets/docs.js","./assets/org.js","./assets/app.js","./assets/config.js","./assets/stemma-192.png","./assets/theme.css","./assets/curve.svg","./assets/monti.svg"];
// Librerie e caratteri: pesano e non cambiano, quindi restano tra una versione e l'altra. Se ne cambia una, aumentare il numero.
const LIB="vvf-librerie-1",LIBS=["./assets/vendor/jszip.min.js","./assets/vendor/docx-preview.min.js","./assets/anteprime/elenco-moduli-per-denuncia-infortunio.pdf","./assets/anteprime/fcv201-delibera-direttivo-assunzione-nuovo-aspirante-vigile.pdf","./assets/anteprime/fcv202-richiesta-trasferimento-e-o-deroga-residenza.pdf","./assets/anteprime/fcv203-collaborazione-vigile-tra-corpi.pdf","./assets/anteprime/fcv204-nomina-nuovo-direttivo.pdf","./assets/anteprime/fcv205-delibera-direttivo-assunzione-allievo.pdf","./assets/anteprime/fcv206-autocertificazione-qualita-legale-rappresentante.pdf","./assets/anteprime/fcv207-liberatoria-per-immagini-e-riprese-allievi.pdf","./assets/anteprime/fcv208-domanda-assunzione-allievi.pdf","./assets/anteprime/fcv209-nomina-membri-onorari.pdf","./assets/anteprime/fcv401-ricevuta-per-erogazioni-liberali.pdf","./assets/anteprime/fcv402-avviso-di-potenziale-pericolo.pdf","./assets/anteprime/fcv403-nota-spese-per-servizi-tecnici-a-pagamento.pdf","./assets/anteprime/fcv608-b8-proposta-riparto-budget-distrettuale.pdf","./assets/anteprime/mod-1-denuncia-di-infortunio.pdf","./assets/anteprime/mod-2-certificato-medico-curante.pdf","./assets/anteprime/mod-3-certificato-di-prosecuzione-malattia.pdf","./assets/anteprime/mod-4-certificato-medico-definitivo.pdf","./assets/anteprime/mod-5-elenco-delle-spese-sostenute.pdf","./assets/anteprime/mod-6-dichiarazione-dati-personali-e-privacy.pdf","./assets/vendor/supabase.js","./assets/vendor/pdf.js","./assets/vendor/pdf.worker.js","./assets/vendor/pdf-lib.min.js","./assets/fonts/barlow-latin-400-normal.woff2","./assets/fonts/barlow-latin-500-normal.woff2","./assets/fonts/barlow-latin-700-normal.woff2","./assets/fonts/barlow-semi-condensed-latin-600-normal.woff2","./assets/fonts/barlow-semi-condensed-latin-700-normal.woff2","./assets/vendor/fonts/FoxitDingbats.pfb","./assets/vendor/fonts/FoxitFixed.pfb","./assets/vendor/fonts/FoxitFixedBold.pfb","./assets/vendor/fonts/FoxitFixedBoldItalic.pfb","./assets/vendor/fonts/FoxitFixedItalic.pfb","./assets/vendor/fonts/FoxitSerif.pfb","./assets/vendor/fonts/FoxitSerifBold.pfb","./assets/vendor/fonts/FoxitSerifBoldItalic.pfb","./assets/vendor/fonts/FoxitSerifItalic.pfb","./assets/vendor/fonts/FoxitSymbol.pfb","./assets/vendor/fonts/LiberationSans-Bold.ttf","./assets/vendor/fonts/LiberationSans-BoldItalic.ttf","./assets/vendor/fonts/LiberationSans-Italic.ttf","./assets/vendor/fonts/LiberationSans-Regular.ttf"];
self.addEventListener("install",e=>e.waitUntil((async()=>{
  await (await caches.open(CACHE)).addAll(ASSETS);
  const c=await caches.open(LIB);for(const u of LIBS)if(!await c.match(u))await c.add(u);
  await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!==LIB).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// Prima la rete: gli aggiornamenti arrivano subito. Se manca, o non risponde entro 5 secondi, si usa la copia locale.
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;
  if(/\/assets\/(vendor|fonts|anteprime)\//.test(u.pathname)){e.respondWith(caches.open(LIB).then(async c=>await c.match(e.request,{ignoreSearch:true})||fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r;})));return;}
  const local=async()=>{const c=await caches.open(CACHE);return await c.match(e.request)||await c.match(e.request,{ignoreSearch:true})||(e.request.mode==="navigate"?c.match("./index.html"):undefined);};
  const net=fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));}return r;});
  const slow=new Promise(ok=>setTimeout(async()=>{const h=await local();if(h)ok(h);},5000));
  e.respondWith(Promise.race([net,slow]).catch(async()=>await local()||Response.error()));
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
  // Comunicazione ufficiale: resta finche' non la si chiude, e l'app aperta mostra subito la finestra da confermare.
  const official=/^Comunicazione ufficiale/.test(title);
  if(official){options.requireInteraction=true;options.tag="ufficiale-"+Date.now();}
  event.waitUntil(Promise.all([self.registration.showNotification(title,options),official&&clients.matchAll({type:"window"}).then(l=>l.forEach(c=>c.postMessage({vvfNotice:true})))]));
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
