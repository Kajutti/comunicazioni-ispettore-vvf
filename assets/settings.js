/* Impostazioni personali: foto, privacy, categorie e blocco con PIN. */
window.VVFSettings=(()=>{
  const $=id=>document.getElementById(id),say=(id,t)=>{$(id).textContent=t||"";};
  const DEF={favorite:"Preferite",normal:"Normali",silent:"Silenziose"};
  let sb,me,onOut,box;
  const ls={get:k=>{try{return localStorage.getItem(k);}catch{return null;}},set:(k,v)=>{try{localStorage.setItem(k,v);return true;}catch{return false;}},del:k=>{try{localStorage.removeItem(k);}catch{}}};
  const key=()=>"vvf-pin-"+me.id,b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))),raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  async function hash(pin,salt){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(pin),"PBKDF2",false,["deriveBits"]);return b64(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:310000},k,256));}
  const pin=()=>{try{return JSON.parse(ls.get(key()));}catch{return null;}};

  /* ---- foto ---- */
  function showPhoto(){const p=window.VVFChat.state?.people.get(me.id),u=p?.avatar_path&&window.VVFChat.state.urls.get("av:"+p.avatar_path);$("myPhoto").innerHTML=u?'<img alt="La tua foto">':"";if(u)$("myPhoto").firstChild.src=u;else $("myPhoto").textContent=[me.nome,me.cognome].filter(Boolean).map(x=>x[0]).join("").toUpperCase()||"?";$("photoDel").hidden=!u;}
  async function setPhoto(file){
    const old=window.VVFChat.state?.people.get(me.id)?.avatar_path;let path=null;say("photoStatus","Salvataggio…");
    try{
      if(file){
        const img=await createImageBitmap(file),n=Math.min(img.width,img.height),c=document.createElement("canvas");c.width=c.height=512;
        const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,512,512);x.drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,512,512);
        const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",.86));path=me.id+"/"+crypto.randomUUID()+".jpg";
        const {error}=await sb.storage.from("avatars").upload(path,blob,{contentType:"image/jpeg"});if(error)throw error;
      }
      const {error}=await sb.rpc("set_my_avatar",{p_path:path});if(error)throw error;
      if(old)sb.storage.from("avatars").remove([old]);
      await window.VVFChat.refresh();showPhoto();say("photoStatus",file?"Foto aggiornata.":"Foto rimossa.");
    }catch(e){say("photoStatus","Foto non salvata: "+(e?.name==="InvalidStateError"?"questo file non è un'immagine leggibile.":e?.message||"errore"));}
  }

  /* ---- PIN ---- */
  function showPin(){const on=!!pin();$("pinOff").hidden=on;$("pinOn").hidden=!on;$("pinNew").value=$("pinAgain").value="";}
  function lock(){
    if(!me||!pin())return false;if(box)return true;
    ls.set("vvf-locked",me.id);document.querySelectorAll("dialog.modal,dialog.pdfbox,.menu").forEach(x=>x.remove());
    box=document.createElement("dialog");box.className="lock";
    box.innerHTML='<form><img src="'+document.querySelector(".brand img").src+'" alt=""><h2>App bloccata</h2><label for="pinTry">Inserisci il PIN</label><input id="pinTry" type="password" inputmode="numeric" autocomplete="off" maxlength="6" required><button class="primary">Sblocca</button><p class="status" id="pinMsg" role="alert"></p><button type="button" class="text-button" id="pinForgot">PIN dimenticato? Esci e usa la password</button></form>';
    const dlg=box;dlg.oncancel=e=>e.preventDefault();dlg.onclose=()=>{if(box===dlg&&dlg.isConnected)dlg.showModal();};
    document.body.append(dlg);dlg.showModal();$("pinTry").focus();
    $("pinForgot").onclick=()=>out("Accedi di nuovo con la password. Potrai impostare un nuovo PIN.");
    let busy=false;
    dlg.querySelector("form").onsubmit=async e=>{
      e.preventDefault();if(busy)return;busy=true;const p=pin(),v=$("pinTry").value;if(!p){out("Accedi di nuovo.");return;}
      const good=await hash(v,raw(p.salt))===p.hash;busy=false;
      if(good){p.fails=0;ls.set(key(),JSON.stringify(p));close();window.dispatchEvent(new Event("vvf-unlocked"));return;}
      p.fails=(p.fails||0)+1;ls.set(key(),JSON.stringify(p));$("pinTry").value="";
      if(p.fails>=5)out("Troppi PIN sbagliati. Accedi di nuovo con la password.");else{say("pinMsg","PIN errato. Tentativi rimasti: "+(5-p.fails)+".");$("pinTry").focus();}
    };
    return true;
  }
  const close=()=>{ls.del("vvf-locked");const d=box;box=null;d?.remove();};
  function out(t){ls.del(key());close();onOut(t);}

  async function start(client,profile,signOut){
    sb=client;me=profile;onOut=signOut;
    showPhoto();showPin();say("photoStatus");say("privacyStatus");say("pinStatus");
    $("photoPick").onclick=()=>$("photoFile").click();$("photoFile").onchange=e=>{const f=e.target.files[0];e.target.value="";if(f)setPhoto(f);};$("photoDel").onclick=()=>setPhoto(null);
    const {data}=await sb.from("user_settings").select("presence_visibility,category_labels").eq("user_id",me.id).maybeSingle();
    $("presenceWho").value=data?.presence_visibility||"all";
    for(const k in DEF)$("lab_"+k).value=data?.category_labels?.[k]||DEF[k];
    $("privacyForm").onsubmit=async e=>{e.preventDefault();const l={};for(const k in DEF)l[k]=$("lab_"+k).value.trim()||DEF[k];
      const {error}=await sb.rpc("update_my_chat_settings",{p_presence:$("presenceWho").value,p_labels:l});
      if(error)return say("privacyStatus","Non salvato: "+error.message);
      for(const k in DEF)$("lab_"+k).value=l[k];if(window.VVFChat.state)Object.assign(window.VVFChat.state.labels,l);window.VVFChat.refresh();say("privacyStatus","Impostazioni salvate.");};
    $("pinForm").onsubmit=async e=>{e.preventDefault();const a=$("pinNew").value;
      if(!/^\d{6}$/.test(a))return say("pinStatus","Il PIN deve avere 6 cifre.");if(a!==$("pinAgain").value)return say("pinStatus","I due PIN non coincidono.");
      if(/^(\d)\1+$/.test(a)||"0123456789 9876543210".includes(a))return say("pinStatus","PIN troppo facile: scegline un altro.");
      const salt=crypto.getRandomValues(new Uint8Array(16)),ok=ls.set(key(),JSON.stringify({salt:b64(salt),hash:await hash(a,salt),fails:0}));
      showPin();say("pinStatus",ok?"PIN attivo su questo dispositivo.":"Questo browser non permette di salvare il PIN.");};
    $("pinRemove").onclick=()=>{ls.del(key());showPin();say("pinStatus","PIN rimosso.");};$("lockNow").onclick=lock;
  }
  return{start,lock,hasPin:()=>!!(me&&pin()),offline:(p,f)=>{me=p;onOut=f;},photo:()=>me&&showPhoto(),get locked(){return !!box;},mustLock:(id,minutes)=>{const t=+ls.get("vvf-last")||0;return ls.get("vvf-locked")===id||Date.now()-t>minutes*6e4;},touch:()=>ls.set("vvf-last",Date.now()),fresh:()=>{ls.del("vvf-locked");ls.set("vvf-last",Date.now());}};
})();
