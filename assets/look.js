/* Sfondo e loghi della schermata di accesso, pubblici e modificabili da Ispettore e Amministratore. */
window.VVFLook=(()=>{
  const $=id=>document.getElementById(id),KEY="vvf-aspetto";let sb,cur={bg:null,logos:[],dim:35,lock:true},ed;
  const url=p=>sb.storage.from("aspetto").getPublicUrl(p).data.publicUrl,src=x=>x?.blob?(x.u||=URL.createObjectURL(x.blob)):x?url(x.path):"";
  function show(v){
    const r=document.documentElement;r.toggleAttribute("data-foto",!!v.bg);r.toggleAttribute("data-fotolock",!!v.bg&&v.lock);
    r.style.setProperty("--foto",v.bg?`url("${v.bg}")`:"none");r.style.setProperty("--velo",v.dim/100);
    $("loginLogos").replaceChildren(...v.logos.map(u=>{const i=new Image();i.src=u;i.alt="";i.onerror=()=>i.remove();return i;}));
  }
  async function start(client){
    sb=client;try{const c=JSON.parse(localStorage.getItem(KEY));if(c)show(c);}catch{}
    const {data}=await sb.from("app_branding").select("background_path,logos,dim,on_lock").eq("id",1).maybeSingle();if(!data)return;
    cur={bg:data.background_path?{path:data.background_path}:null,logos:(data.logos||[]).map(path=>({path})),dim:data.dim,lock:data.on_lock};publish();
  }
  function publish(){const v={bg:src(cur.bg)||null,logos:cur.logos.map(src),dim:cur.dim,lock:cur.lock};show(v);try{localStorage.setItem(KEY,JSON.stringify(v));}catch{}}
  // Ridimensiona e converte: si accettano anche SVG e WebP, ma online vanno solo PNG e JPG.
  async function fit(file,w,h,type){
    const u=URL.createObjectURL(file),i=new Image();i.src=u;
    try{await i.decode();}catch{throw new Error("«"+file.name+"» non è un'immagine leggibile.");}
    const iw=i.naturalWidth||w,ih=i.naturalHeight||h,k=file.type.includes("svg")?Math.min(w/iw,h/ih):Math.min(1,w/iw,h/ih),c=document.createElement("canvas");
    c.width=Math.max(1,Math.round(iw*k));c.height=Math.max(1,Math.round(ih*k));c.getContext("2d").drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);
    const blob=await new Promise(r=>c.toBlob(r,type,.82));if(blob.size>3e6)throw new Error("«"+file.name+"» è troppo pesante.");return{blob,ext:type==="image/png"?"png":"jpg"};
  }
  function draw(){
    const p=$("lookPreview");p.style.setProperty("--foto",ed.bg?`url("${src(ed.bg)}")`:"none");p.style.setProperty("--velo",ed.dim/100);p.classList.toggle("has",!!ed.bg);
    p.querySelector(".logos").replaceChildren(...ed.logos.map(l=>{const i=new Image();i.src=src(l);i.alt="";return i;}));
    $("lookBgDel").hidden=!ed.bg;$("lookDim").value=ed.dim;$("lookLock").checked=ed.lock;$("lookLogoPick").disabled=ed.logos.length>=4;
    $("lookLogos").replaceChildren(...ed.logos.map((l,n)=>{const d=document.createElement("div"),i=new Image();i.src=src(l);i.alt="Logo "+(n+1);
      const b=(t,a,f,off)=>{const x=document.createElement("button");x.type="button";x.className="secondary";x.textContent=t;x.setAttribute("aria-label",a+" logo "+(n+1));x.disabled=!!off;x.onclick=()=>{f();draw();};return x;};
      d.append(i,b("←","Sposta a sinistra",()=>ed.logos.splice(n-1,0,ed.logos.splice(n,1)[0]),!n),b("→","Sposta a destra",()=>ed.logos.splice(n+1,0,ed.logos.splice(n,1)[0]),n===ed.logos.length-1),b("Togli","Togli",()=>ed.logos.splice(n,1)));return d;}));
  }
  function edit(allowed){
    $("lookTab").classList.toggle("hidden",!allowed);if(!allowed)return;
    const say=t=>{$("lookStatus").textContent=t||"";},reset=()=>{ed={...cur,logos:[...cur.logos]};draw();};reset();say();
    const pick=(id,f)=>{$(id).onchange=async e=>{const l=[...e.target.files];e.target.value="";say();try{await f(l);draw();say("Anteprima aggiornata. Premi «Pubblica» per renderla visibile a tutti.");}catch(x){draw();say(x.message);}};};
    $("lookBgPick").onclick=()=>$("lookBgFile").click();$("lookLogoPick").onclick=()=>$("lookLogoFile").click();
    pick("lookBgFile",async([f])=>{if(f)ed.bg=await fit(f,2200,1600,"image/jpeg");});
    pick("lookLogoFile",async l=>{for(const f of l){if(ed.logos.length>=4)throw new Error("Puoi mettere al massimo 4 loghi.");ed.logos.push(await fit(f,700,400,"image/png"));}});
    $("lookBgDel").onclick=()=>{ed.bg=null;draw();};$("lookDim").oninput=e=>{ed.dim=+e.target.value;$("lookPreview").style.setProperty("--velo",ed.dim/100);};$("lookLock").onchange=e=>{ed.lock=e.target.checked;};
    $("lookUndo").onclick=()=>{reset();say("Modifiche annullate.");};
    $("lookSave").onclick=async()=>{
      const b=$("lookSave"),made=[];b.disabled=true;say("Pubblicazione…");
      const put=async x=>{if(!x||x.path)return x;const path=crypto.randomUUID()+"."+x.ext,{error}=await sb.storage.from("aspetto").upload(path,x.blob,{contentType:x.blob.type,cacheControl:"31536000"});if(error)throw error;made.push(path);return{path};};
      try{
        const next={...ed,bg:await put(ed.bg),logos:[]};for(const l of ed.logos)next.logos.push(await put(l));
        const {error}=await sb.rpc("set_app_branding",{p_background:next.bg?.path||null,p_logos:next.logos.map(l=>l.path),p_dim:next.dim,p_on_lock:next.lock});if(error)throw error;
        const keep=new Set([next.bg?.path,...next.logos.map(l=>l.path)]),old=[cur.bg?.path,...cur.logos.map(l=>l.path)].filter(p=>p&&!keep.has(p));
        cur=next;publish();reset();if(old.length)sb.storage.from("aspetto").remove(old);say("Pubblicato. Lo vedrai alla prossima schermata di accesso.");
      }catch(e){if(made.length)sb.storage.from("aspetto").remove(made);say("Non pubblicato: "+(e.message||"errore"));}
      b.disabled=false;
    };
  }
  return{start,edit};
})();
