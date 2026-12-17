/* Archivio sul dispositivo: documenti scaricati, elenco e moduli in attesa di invio. */
window.VVFStore=(()=>{
  let db;
  const open=()=>db||=new Promise((ok,no)=>{const r=indexedDB.open("vvf-offline",1);r.onupgradeneeded=()=>r.result.createObjectStore("kv");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);}).catch(e=>{db=null;throw e;});
  const run=async(mode,f)=>{const d=await open();return new Promise((ok,no)=>{const t=d.transaction("kv",mode),q=f(t.objectStore("kv"));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error||new Error("Memoria del dispositivo non disponibile"));});};
  const range=p=>IDBKeyRange.bound(p,p+"\uffff");
  // Il telefono puo' dirsi connesso senza esserlo: si prova davvero a raggiungere il server.
  async function reachable(){
    if(window.VVF_PROBE)return window.VVF_PROBE();if(!navigator.onLine)return false;
    const c=new AbortController(),t=setTimeout(()=>c.abort(),6000);
    try{await fetch(window.APP_CONFIG.SUPABASE_URL+"/auth/v1/health",{cache:"no-store",signal:c.signal,headers:{apikey:window.APP_CONFIG.SUPABASE_ANON_KEY}});return true;}catch{return false;}finally{clearTimeout(t);}
  }
  return{get:k=>run("readonly",s=>s.get(k)).catch(()=>undefined),set:(k,v)=>run("readwrite",s=>s.put(v,k)),del:k=>run("readwrite",s=>s.delete(k)),
    keys:p=>run("readonly",s=>s.getAllKeys(range(p))).catch(()=>[]),clear:p=>run("readwrite",s=>s.delete(range(p))).catch(()=>{}),reachable,
    off:()=>document.body.classList.contains("offline")||!navigator.onLine,net:e=>/fetch|network|load failed|timeout|aborted/i.test((e?.message||"")+(e?.originalError?.message||""))||!navigator.onLine};
})();
