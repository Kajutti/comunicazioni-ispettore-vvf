/* Archivio documenti con cartelle. Le cartelle le gestisce chi amministra, tutti possono aprire e leggere. */
window.VVFDocs=(()=>{
  const $=id=>document.getElementById(id),el=(t,x={},...k)=>{const e=Object.assign(document.createElement(t),x);e.append(...k);return e;};
  const svg=p=>{const s=el("span",{className:"dic"});s.innerHTML=`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;return s;};
  const FOLDER='<path d="M3 6h6l2 2h10v11H3z"/>',FILE='<path d="M6 3h8l5 5v13H6zM14 3v5h5"/>';
  let sb,me,boss,folders=[],docs=[],open=null;
  const size=b=>!b?"":b>1048576?(b/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round(b/1024))+" kB",toast=t=>window.VVFChat.toast(t);
  async function load(){
    const [a,b]=await Promise.all([sb.from("documenti_cartelle").select("id,nome").order("nome"),sb.rpc("list_documenti")]);
    if(a.error||b.error){$("fileList").textContent="Impossibile caricare i documenti: "+(a.error||b.error).message;return;}
    folders=a.data;docs=b.data;if(open&&!folders.some(f=>f.id===open))open=null;draw();
  }
  function draw(){
    const q=$("docSearch").value.trim().toLocaleLowerCase("it"),f=folders.find(x=>x.id===open),name=id=>folders.find(x=>x.id===id)?.nome;
    $("docBack").hidden=!f;$("docTitle").textContent=f?f.nome:"Documenti";$("docFolderNew").hidden=!boss||!!f;$("docFolderEdit").hidden=!boss||!f;
    $("docHint").textContent=f?"I documenti che carichi qui finiscono in questa cartella.":"I file sono visibili a tutti gli utenti dell'app.";
    const list=[];
    if(!f&&!q)for(const x of folders){const n=docs.filter(d=>d.cartella_id===x.id).length;const b=el("button",{type:"button",className:"docrow"},svg(FOLDER),el("span",{},el("strong",{textContent:x.nome}),el("small",{textContent:n===1?"1 documento":n+" documenti"})));b.onclick=()=>{open=x.id;draw();$("filesPane").scrollTop=0;};list.push(b);}
    if(q&&!f)folders.filter(x=>x.nome.toLocaleLowerCase("it").includes(q)).forEach(x=>{const b=el("button",{type:"button",className:"docrow"},svg(FOLDER),el("span",{},el("strong",{textContent:x.nome}),el("small",{textContent:"Cartella"})));b.onclick=()=>{$("docSearch").value="";open=x.id;draw();};list.push(b);});
    docs.filter(d=>(q?d.titolo.toLocaleLowerCase("it").includes(q)&&(!f||d.cartella_id===f.id):(d.cartella_id||null)===(f?.id||null))).forEach(d=>{
      const b=el("button",{type:"button",className:"docopen"},svg(FILE),el("span",{},el("strong",{textContent:d.titolo}),el("small",{textContent:[q&&name(d.cartella_id),new Date(d.created_at).toLocaleDateString("it-IT"),size(d.bytes),d.autore].filter(Boolean).join(" · ")})));
      b.onclick=()=>view(d);const row=el("div",{className:"docrow"},b);
      if(boss||d.mio){const m=el("button",{type:"button",className:"icon",textContent:"⋮"});m.setAttribute("aria-label","Gestisci "+d.titolo);m.onclick=()=>edit(d);row.append(m);}
      list.push(row);
    });
    $("fileList").replaceChildren(...(list.length?list:[el("p",{className:"muted",textContent:q?"Nessun risultato.":f?"Questa cartella è vuota.":"Nessun documento disponibile."})]));
  }
  // La finestra si apre subito, altrimenti il telefono la blocca; il collegamento vale 5 minuti.
  async function view(d){
    const w=window.open("","_blank"),{data,error}=await sb.storage.from("documenti").createSignedUrl(d.path,300);
    if(error||!data?.signedUrl){w?.close();return toast("Documento non disponibile.");}
    if(w){w.opener=null;w.location.href=data.signedUrl;}else location.href=data.signedUrl;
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
  function edit(d){
    const t=el("input",{value:d.titolo,maxLength:200,required:true}),s=el("select",{},el("option",{value:"",textContent:"Nessuna cartella"}),...folders.map(f=>el("option",{value:f.id,textContent:f.nome,selected:f.id===d.cartella_id})));
    dialog("Documento",[el("label",{},"Nome",t),el("label",{},"Cartella",s)],"Salva",async()=>must(await sb.rpc("save_documento",{p_path:d.path,p_titolo:t.value,p_cartella:s.value||null})),
      ["Elimina","Eliminare definitivamente «"+d.titolo+"»?",async()=>must(await sb.storage.from("documenti").remove([d.path]))]);
  }
  async function upload(files){
    let ok=0;const b=$("docUpload"),to=open;b.disabled=true;
    for(const f of files){
      b.textContent=`Caricamento ${ok+1} di ${files.length}…`;
      if(f.size>20971520){toast(`«${f.name}» supera i 20 MB.`);continue;}
      const path=`${me.id}/${Date.now()}-${f.name.normalize("NFD").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90)}`;
      const {error}=await sb.storage.from("documenti").upload(path,f,{upsert:false,contentType:f.type||(/\.mp3$/i.test(f.name)?"audio/mpeg":undefined)});
      if(error){toast(`«${f.name}» non caricato: ${error.message}`);continue;}
      const r=await sb.rpc("save_documento",{p_path:path,p_titolo:f.name,p_cartella:to});if(r.error)toast("Caricato, ma non messo nella cartella: "+r.error.message);ok++;
    }
    b.disabled=false;b.textContent="Carica documenti";if(ok)toast(ok===1?"Documento caricato.":ok+" documenti caricati.");load();
  }
  function start(client,profile,manager){
    sb=client;me=profile;boss=manager;open=null;$("docSearch").value="";
    $("docSearch").oninput=draw;$("docBack").onclick=()=>{open=null;draw();};$("docFolderNew").onclick=()=>folder();$("docFolderEdit").onclick=()=>folder(folders.find(f=>f.id===open));
    $("docUpload").onclick=()=>$("fileInput").click();$("fileInput").onchange=e=>{const f=[...e.target.files];e.target.value="";if(f.length)upload(f);};
    return load();
  }
  return{start,load:()=>sb&&load()};
})();
