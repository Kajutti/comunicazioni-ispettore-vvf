/* Archivio documenti con cartelle. Le cartelle le gestisce chi amministra, tutti possono aprire e leggere. */
window.VVFDocs=(()=>{
  const $=id=>document.getElementById(id),el=(t,x={},...k)=>{const e=Object.assign(document.createElement(t),x);e.append(...k);return e;};
  const svg=p=>{const s=el("span",{className:"dic"});s.innerHTML=`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;return s;};
  const FOLDER='<path d="M3 6h6l2 2h10v11H3z"/>',FILE='<path d="M6 3h8l5 5v13H6zM14 3v5h5"/>',LINK='<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>';
  const K=window.VVFStore,FLAG="vvf-docs-offline";let have=new Set(),pend=[],when=null,busy=null,flushing=null,sb,me,boss,folders=[],docs=[],done=[],open=null;const DONE="moduli-compilati",FILL="moduli-da-compilare";
  const size=b=>!b?"":b>1048576?(b/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round(b/1024))+" kB",toast=t=>window.VVFChat.toast(t);
  const dkey=d=>"doc:"+(d.bytes||0)+":"+d.created_at+":"+d.path,listKey=()=>"lista:"+me.id,queue=()=>"coda:"+me.id+":";
  async function online(){
    const r=await Promise.all([sb.from("documenti_cartelle").select("id,nome").order("nome"),sb.rpc("list_documenti"),sb.from("moduli_compilati").select("path,titolo,corpo_nome,autore_nome,created_at").order("created_at",{ascending:false}),sb.from("documenti_link").select("id,titolo,url,cartella_id,created_at").order("titolo"),sb.rpc("dati_per_modulo")]);
    for(const x of r)if(x.error)throw x.error;const [a,b,c,l,d]=r.map(x=>x.data),campi={},forms=(b||[]).filter(x=>x.modulo).map(x=>x.path);
    if(forms.length){const {data,error}=await sb.from("documenti_file").select("path,campi").in("path",forms);if(error)throw error;data.forEach(x=>campi[x.path]=x.campi);}
    return{folders:a||[],docs:b||[],done:c||[],links:l||[],corpi:d||[],campi,when:Date.now()};
  }
  let L={corpi:[],campi:{}};
  async function load(){
    const uid=me.id;let x;when=null;
    if(!K.off()){await flush();try{x=await online();K.set(listKey(),x).catch(()=>{});}catch(e){if(!K.net(e)){$("fileList").textContent="Impossibile caricare i documenti: "+e.message;return;}}}
    if(!x){x=await K.get(listKey());if(!x){if(me?.id===uid)$("fileList").textContent="Senza connessione. Apri i documenti almeno una volta con la rete per averli anche qui.";return;}when=x.when;}
    if(me?.id!==uid)return;
    L=x;folders=x.folders;docs=[...x.docs,...x.links];done=x.done;have=new Set(await K.keys("doc:"));pend=await Promise.all((await K.keys(queue())).map(async k=>({k,...await K.get(k)})));
    if(open&&open!==DONE&&open!==FILL&&!folders.some(f=>f.id===open))open=null;draw();
    if(!when){const good=new Set(x.docs.map(dkey));for(const k of have)if(!good.has(k)){have.delete(k);K.del(k).catch(()=>{});}auto();}
  }
  // Prima la copia sul dispositivo, poi la rete.
  async function blob(d){
    const k=dkey(d),b=await K.get(k);if(b)return b;
    if(K.off())throw new Error("questo documento non è stato scaricato e ora non c'è connessione.");
    const n=must(await sb.storage.from("documenti").download(d.path));try{await K.set(k,n);have.add(k);}catch{}return n;
  }
  const rest=()=>docs.filter(d=>!d.url&&!have.has(dkey(d))),sum=l=>l.reduce((t,d)=>t+(+d.bytes||0),0);
  // Da solo al primo ingresso, senza premere nulla: prima i moduli da compilare, poi tutti gli altri documenti. Con "Ferma", "Libera spazio" o il risparmio dati del telefono restano solo i moduli.
  function auto(){
    const want=localStorage.getItem(FLAG);
    fetchAll(want==="1"||(want!=="0"&&!navigator.connection?.saveData)?rest():rest().filter(d=>d.modulo));
  }
  async function fetchAll(todo=rest()){
    if(busy)return;todo=[...todo].sort((a,b)=>(b.modulo===true)-(a.modulo===true)||(a.bytes||0)-(b.bytes||0));if(!todo.length)return status();const job=busy={n:0,tot:todo.length};navigator.storage?.persist?.().catch(()=>{});status();
    const work=async()=>{for(let d;!job.stop&&(d=todo.shift());){if(!have.has(dkey(d))){
        // Un documento difettoso non ferma gli altri; se invece manca la rete ci si ferma e si riprende alla prossima apertura.
        const {data:b,error:e}=await sb.storage.from("documenti").download(d.path);if(e){if(await K.reachable())continue;throw e;}
        await K.set(dkey(d),b);have.add(dkey(d));}job.n++;status();}};
    try{await Promise.all([work(),work(),work()]);}catch(e){job.stop=true;toast(/quota/i.test(e.name+e.message)?"Spazio insufficiente sul dispositivo.":"Scaricamento dei documenti interrotto: riprende da solo quando riapri l'app con la rete.");}
    busy=null;draw();
  }
  function status(){
    const box=$("docOffline"),left=rest(),all=docs.filter(d=>!d.url).length,b=(t,f,c)=>{const x=el("button",{type:"button",className:c||"secondary",textContent:t});x.onclick=f;return x;},on=localStorage.getItem(FLAG)==="1";
    box.hidden=!!open||!all||!!$("docSearch").value.trim();if(box.hidden)return;
    if(busy)return box.replaceChildren(el("span",{textContent:`Scaricamento ${busy.n} di ${busy.tot}…`}),b("Ferma",()=>{busy.stop=true;localStorage.setItem(FLAG,"0");}));
    if(K.off()||when)return box.replaceChildren(el("span",{textContent:`Senza connessione · ${all-left.length} documenti su ${all} disponibili`}));
    if(!left.length){const t=el("span",{textContent:"✓ Tutti i documenti si aprono anche senza rete."});if(!window.VVFSettings.hasPin?.())t.append(el("small",{textContent:"Imposta il PIN in Impostazioni: senza, dopo una pausa l'app chiede la password, e per quella serve la rete."}));
      return box.replaceChildren(t,b("Libera spazio",async()=>{if(!confirm("Togliere i documenti scaricati da questo dispositivo? Restano nell'app quando c'è la rete."))return;localStorage.setItem(FLAG,"0");await K.clear("doc:");have.clear();draw();auto();}));}
    box.replaceChildren(el("span",{textContent:on?"Scaricamento da completare.":left.some(d=>d.modulo)||!docs.some(d=>d.modulo)?"Vuoi aprirli anche senza rete?":"I moduli da compilare funzionano già senza rete. Vuoi anche gli altri documenti?"}),b(`Scarica ${left.length===all?"tutto":"i "+left.length+" mancanti"} (${size(sum(left))})`,()=>{localStorage.setItem(FLAG,"1");fetchAll();},"primary"));
  }
  // Moduli compilati senza rete: partono da soli appena torna.
  async function enqueue(m){await K.set(queue()+m.path,m);}
  const flush=()=>flushing||=(async()=>{
    for(const k of await K.keys(queue())){
      const m=await K.get(k);if(!m)continue;
      try{const u=await sb.storage.from("moduli").upload(m.path,m.file,{contentType:"application/pdf"});if(u.error&&!/exist|duplicate/i.test(u.error.message))throw u.error;
        const s=await sb.rpc("save_modulo",{p_path:m.path,p_titolo:m.titolo,p_modello:m.modello,p_corpo:m.corpo});if(s.error&&s.error.code!=="23505")throw s.error;
        await K.del(k);toast("Modulo inviato all'archivio: "+m.titolo);}
      catch(e){if(K.net(e))break;toast("Modulo in attesa non inviato: "+e.message);}
    }
  })().finally(()=>flushing=null);
  function draw(){
    window.VVFNav.sync();
    const off=K.off()||!!when;
    const q=$("docSearch").value.trim().toLocaleLowerCase("it"),f=open===DONE?{id:DONE,nome:"Moduli compilati"}:open===FILL?{id:FILL,nome:"Moduli da compilare"}:folders.find(x=>x.id===open),name=id=>folders.find(x=>x.id===id)?.nome;
    $("docBack").hidden=!f;$("docTitle").textContent=f?f.nome:"Documenti";$("docFolderNew").hidden=off||!boss||!!f;$("docFolderEdit").hidden=off||!boss||!f||open===DONE||open===FILL;$("docUpload").hidden=off||open===DONE||open===FILL;$("docLink").hidden=off||!boss||open===DONE||open===FILL;status();
    $("docHint").textContent=off?"Senza connessione: elenco del "+new Date(when||L.when).toLocaleString("it-IT",{dateStyle:"short",timeStyle:"short"})+".":open===DONE?"Ogni copia la vedono solo chi l'ha compilata, l'Ispettore e il Vice.":open===FILL?"Tutti i moduli che si compilano nell'app, ovunque si trovino.":f?"I documenti che carichi qui finiscono in questa cartella.":"I file sono visibili a tutti gli utenti dell'app.";
    const list=[];
    const copy=m=>{const b=el("button",{type:"button",className:"docrow"},svg(FILE),el("span",{},el("strong",{textContent:m.titolo}),el("small",{textContent:[new Date(m.created_at).toLocaleString("it-IT",{dateStyle:"short",timeStyle:"short"}),m.autore_nome].filter(Boolean).join(" · ")})));b.onclick=()=>window.VVFForms.show(m,["ispettore","vice_ispettore"].includes(me.role));return b;};
    const hit=m=>(m.titolo+" "+(m.corpo_nome||"")+" "+(m.autore_nome||"")).toLocaleLowerCase("it").includes(q);
    const wait=m=>{const b=el("button",{type:"button",className:"docrow"},svg(FILE),el("span",{},el("strong",{textContent:m.titolo}),el("small",{className:"warn",textContent:"In attesa della rete: parte da solo"})));b.onclick=()=>window.VVFForms.view({titolo:m.titolo+".pdf",path:"x.pdf"},m.file);return b;};
    if(open===DONE||(!f&&q))list.push(...pend.filter(m=>!q||hit(m)).map(wait),...done.filter(m=>!q||hit(m)).map(copy));
    const tiles=[],fill=docs.filter(d=>d.modulo);
    // Prima cartella, sempre: raccoglie da sola tutti i moduli compilabili; restano anche nella loro cartella.
    if(!f&&!q&&fill.length){const b=el("button",{type:"button",className:"docrow tile fill"},svg(FOLDER),el("span",{},el("strong",{textContent:"Moduli da compilare"}),el("small",{textContent:fill.length===1?"1 modulo":fill.length+" moduli"})));b.onclick=()=>{open=FILL;draw();$("filesPane").scrollTop=0;};tiles.push(b);}
    const many=done.length+pend.length;if(!f&&!q&&many){const b=el("button",{type:"button",className:"docrow tile"},svg(FOLDER),el("span",{},el("strong",{textContent:"Moduli compilati"}),el("small",{textContent:(many===1?"1 copia":many+" copie")+(pend.length?" · "+pend.length+" in attesa della rete":"")})));b.onclick=()=>{open=DONE;draw();$("filesPane").scrollTop=0;};tiles.push(b);}
    if(!f&&!q)for(const x of folders){const n=docs.filter(d=>d.cartella_id===x.id).length;const b=el("button",{type:"button",className:"docrow tile"},svg(FOLDER),el("span",{},el("strong",{textContent:x.nome}),el("small",{textContent:n===1?"1 documento":n+" documenti"})));b.onclick=()=>{open=x.id;draw();$("filesPane").scrollTop=0;};tiles.push(b);}
    // Cartelle una accanto all'altra: due per riga sul telefono, di piu' sugli schermi larghi.
    if(tiles.length)list.push(el("div",{className:"foldergrid"},...tiles));
    if(q&&!f)folders.filter(x=>x.nome.toLocaleLowerCase("it").includes(q)).forEach(x=>{const b=el("button",{type:"button",className:"docrow"},svg(FOLDER),el("span",{},el("strong",{textContent:x.nome}),el("small",{textContent:"Cartella"})));b.onclick=()=>{$("docSearch").value="";open=x.id;draw();};list.push(b);});
    (open===DONE?[]:open===FILL?(q?fill.filter(d=>d.titolo.toLocaleLowerCase("it").includes(q)):fill):docs.filter(d=>(q?d.titolo.toLocaleLowerCase("it").includes(q)&&(!f||d.cartella_id===f.id):(d.cartella_id||null)===(f?.id||null)))).forEach(d=>{
      const b=el("button",{type:"button",className:"docopen"},svg(d.url?LINK:FILE),el("span",{},el("strong",{textContent:d.titolo}),el("small",{textContent:d.url?[q&&name(d.cartella_id),"Apre il sito "+new URL(d.url).hostname].filter(Boolean).join(" · "):[(q||open===FILL)&&name(d.cartella_id),new Date(d.created_at).toLocaleDateString("it-IT"),size(d.bytes),d.autore,have.has(dkey(d))?"✓ offline":off?"non scaricato":""].filter(Boolean).join(" · ")})));
      b.onclick=()=>d.url?window.open(d.url,"_blank","noopener"):window.VVFForms.view(d);const row=el("div",{className:"docrow"+(off&&(d.url||!have.has(dkey(d)))?" far":"")},b);
      if(d.modulo){const c=el("button",{type:"button",className:"go-fill",textContent:"Compila"});c.setAttribute("aria-label","Compila "+d.titolo);c.onclick=()=>window.VVFForms.compile(d);row.append(c);}
      if(!off&&(boss||d.mio)){const m=el("button",{type:"button",className:"icon",textContent:"⋮"});m.setAttribute("aria-label","Rinomina o sposta "+d.titolo);m.title="Rinomina, sposta in un'altra cartella o elimina";m.onclick=()=>d.url?link(d):edit(d);row.append(m);}
      list.push(row);
    });
    $("fileList").replaceChildren(...(list.length?list:[el("p",{className:"muted",textContent:q?"Nessun risultato.":f?"Questa cartella è vuota.":"Nessun documento disponibile."})]));
  }
  function dialog(title,body,ok,run,del){
    const m=el("dialog",{className:"modal"}),msg=el("p",{className:"status"}),form=el("form",{},...body,msg),no=el("button",{type:"button",className:"secondary",textContent:"Annulla"}),yes=el("button",{className:"primary",textContent:ok});msg.setAttribute("role","alert");
    const go=async f=>{yes.disabled=true;try{await f();m.close();await load();}catch(e){msg.textContent=e.message||"Operazione non riuscita";yes.disabled=false;}};
    const bar=el("div",{className:"row end"});if(del){const x=el("button",{type:"button",className:"danger",textContent:del[0]});x.onclick=()=>confirm(del[1])&&go(del[2]);bar.append(x);}
    bar.append(no,yes);form.append(bar);no.onclick=()=>m.close();form.onsubmit=e=>{e.preventDefault();go(run);};m.onclose=()=>m.remove();
    m.append(el("header",{},el("h2",{textContent:title})),el("div",{className:"modal-body"},form));document.body.append(m);m.showModal();
  }
  const must=({data,error})=>{if(error)throw error;return data;};
  function folder(f){
    const i=el("input",{value:f?.nome||"",maxLength:80,required:true});
    dialog(f?"Modifica cartella":"Nuova cartella",[el("label",{},"Nome della cartella",i)],f?"Salva":"Crea cartella",async()=>{const id=must(await sb.rpc("save_cartella",{p_id:f?.id||null,p_nome:i.value}));if(!f)open=id;},
      f&&["Elimina","Eliminare la cartella «"+f.nome+"»? I documenti non si perdono: tornano fuori dalle cartelle.",async()=>{must(await sb.rpc("delete_cartella",{p_id:f.id}));open=null;}]);
  }
  const choose=id=>el("select",{},el("option",{value:"",textContent:"Nessuna cartella"}),...folders.map(f=>el("option",{value:f.id,textContent:f.nome,selected:f.id===id})));
  function link(d){
    const t=el("input",{value:d?.titolo||"",maxLength:200,required:true}),u=el("input",{type:"url",value:d?.url||"",maxLength:1000,required:true,placeholder:"https://"}),s=choose(d?d.cartella_id:open);
    dialog(d?"Collegamento":"Nuovo collegamento",[el("label",{},"Nome",t),el("label",{},"Indirizzo della pagina",u),el("label",{},d?"Sposta nella cartella":"Cartella",s)],d?"Salva":"Aggiungi",async()=>must(await sb.rpc("save_link",{p_id:d?.id||null,p_titolo:t.value,p_url:u.value,p_cartella:s.value||null})),
      d&&["Elimina","Eliminare il collegamento «"+d.titolo+"»?",async()=>must(await sb.rpc("delete_link",{p_id:d.id}))]);
  }
  function edit(d){
    const t=el("input",{value:d.titolo,maxLength:200,required:true}),s=choose(d.cartella_id);
    const extra=[];if(boss&&/\.pdf$/i.test(d.path)){const p=el("button",{type:"button",className:"secondary",textContent:d.modulo?"Modifica i campi del modulo":"Prepara come modulo da compilare"});p.onclick=()=>{p.closest("dialog").close();window.VVFForms.prepare(d);};extra.push(el("div",{className:"row"},p));}
    dialog("Rinomina o sposta",[el("label",{},"Nome",t),el("label",{},"Sposta nella cartella",s),...extra],"Salva",async()=>must(await sb.rpc("save_documento",{p_path:d.path,p_titolo:t.value,p_cartella:s.value||null})),
      ["Elimina","Eliminare definitivamente «"+d.titolo+"»?",async()=>must(await sb.storage.from("documenti").remove([d.path]))]);
  }
  async function upload(files){
    let ok=0,ready=false;const b=$("docUpload"),to=open;b.disabled=true;
    for(const f of files){
      b.textContent=`Caricamento ${ok+1} di ${files.length}…`;
      if(f.size>20971520){toast(`«${f.name}» supera i 20 MB.`);continue;}
      const path=`${me.id}/${Date.now()}-${f.name.normalize("NFD").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90)}`;
      const {error}=await sb.storage.from("documenti").upload(path,f,{upsert:false,contentType:f.type||(/\.mp3$/i.test(f.name)?"audio/mpeg":undefined)});
      if(error){toast(`«${f.name}» non caricato: ${error.message}`);continue;}
      const r=await sb.rpc("save_documento",{p_path:path,p_titolo:f.name,p_cartella:to});if(r.error)toast("Caricato, ma non messo nella cartella: "+r.error.message);ok++;
      if(boss&&/\.pdf$/i.test(f.name))try{if(await window.VVFForms.adopt(path,f))ready=true;}catch(e){toast("Campi del modulo non salvati: "+e.message);}
    }
    b.disabled=false;b.textContent="Carica documenti";if(ok)toast(ready?"Modulo caricato: è già pronto da compilare.":ok===1?"Documento caricato.":ok+" documenti caricati.");load();
  }
  function start(client,profile,manager){
    sb=client;me=profile;boss=manager;window.VVFForms.start(client,profile);open=null;busy=null;$("docSearch").value="";
    $("docSearch").oninput=draw;$("docBack").onclick=()=>{open=null;draw();};$("docFolderNew").onclick=()=>folder();$("docFolderEdit").onclick=()=>folder(folders.find(f=>f.id===open));
    $("docLink").onclick=()=>link();$("docUpload").onclick=()=>$("fileInput").click();$("fileInput").onchange=e=>{const f=[...e.target.files];e.target.value="";if(f.length)upload(f);};
    return load();
  }
  addEventListener("online",()=>{if(sb&&me&&document.body.classList.contains("in-app")&&!document.body.classList.contains("offline"))load();});
  return{start,folder:()=>open,go:id=>{open=id;draw();$("filesPane").scrollTop=0;},load:()=>sb&&load(),blob,enqueue,saved:()=>L,wipe:async()=>{busy&&(busy.stop=true);try{localStorage.removeItem(FLAG);}catch{}await K.clear("doc:");await K.clear("lista:");}};
})();
