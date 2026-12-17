/* Schermata chat. Tutto l'accesso ai dati passa dalle regole del database. */
window.VVFChat=(()=>{
  const $=(s,r=document)=>r.querySelector(s);
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const MAX=20*1024*1024,PAGE=50,COLS="id,conversation_id,body,reply_to_id,created_at,sender_id,sender_name_snapshot,attachment_path,attachment_name,attachment_mime,attachment_size,attachment_duration,is_forwarded";
  const MIME={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",ppt:"application/vnd.ms-powerpoint",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",odt:"application/vnd.oasis.opendocument.text",ods:"application/vnd.oasis.opendocument.spreadsheet",txt:"text/plain",csv:"text/csv",zip:"application/zip",mp3:"audio/mpeg",m4a:"audio/mp4",ogg:"audio/ogg",webm:"audio/webm",aac:"audio/aac"};
  const I={back:'<path d="M15 5l-7 7 7 7"/>',plus:'<path d="M12 5v14M5 12h14"/>',more:'<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',search:'<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',clip:'<path d="M19 11l-7.5 7.5a4.5 4.5 0 01-6.4-6.4L13 4.2a3 3 0 014.3 4.3l-7.800 7.800a1.500 1.500 0 01-2.200-2.200L14 7.500"/>',mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',send:'<path d="M4 12l16-8-5 16-3-7z"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',play:'<path d="M8 5l11 7-11 7z" fill="currentColor"/>',pause:'<path d="M8 5v14M16 5v14"/>',file:'<path d="M6 3h8l5 5v13H6zM14 3v5h5"/>',pin:'<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>',star:'<path d="M12 4l2.500 5 5.500.8-4 3.900.9 5.500L12 16.600 7.100 19.200 8 13.700 4 9.800l5.500-.8z"/>',mute:'<path d="M4 10v4h4l5 4V6l-5 4zM17 9l4 6M21 9l-4 6"/>',down:'<path d="M6 9l6 6 6-6"/>',group:'<circle cx="9" cy="9" r="3"/><path d="M3 19a6 6 0 0112 0M16 6.500a3 3 0 010 5.500M18 14a6 6 0 013 5"/>',trash:'<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13"/>'};
  const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
  let sb,me,S,root,db,room,poll,starting;
  const fresh=()=>({convs:[],people:new Map(),labels:{favorite:"Preferite",normal:"Normali",silent:"Silenziose"},filter:"all",active:null,msgs:[],react:new Map(),saved:new Set(),pins:[],reply:null,files:[],more:false,urls:new Map(),newFrom:null});
  const manager=()=>["ispettore","vice_ispettore","amministratore"].includes(me.role);
  const roleName=r=>({ispettore:"Ispettore",vice_ispettore:"Vice Ispettore",comandante:"Comandante",amministratore:"Amministratore tecnico"}[r]||"");
  const person=id=>S.people.get(id);
  const nameOf=(id,fb)=>person(id)?.display_name||fb||"Utente";
  const titleOf=c=>c.kind==="direct"?(c.other_user_id?nameOf(c.other_user_id):c.title.replace(/^Chat · /,"").split(" / ").filter(n=>n!==nameOf(me.id)).join(" / ")||c.title):c.title;
  const hm=d=>new Date(d).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"});
  const dayKey=d=>new Date(d).toDateString();
  const day=d=>{const t=new Date(d),n=new Date(),y=new Date(n);y.setDate(n.getDate()-1);return dayKey(t)===dayKey(n)?"Oggi":dayKey(t)===dayKey(y)?"Ieri":t.toLocaleDateString("it-IT",{day:"numeric",month:"long",year:t.getFullYear()===n.getFullYear()?undefined:"numeric"});};
  const short=d=>day(d)==="Oggi"?hm(d):day(d)==="Ieri"?"Ieri":new Date(d).toLocaleDateString("it-IT",{day:"2-digit",month:"2-digit",year:"2-digit"});
  const clock=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");};
  const size=b=>b>1048576?(b/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round(b/1024))+" kB";
  const kindText=(mime,name)=>!mime?"":mime.startsWith("image/")?"Foto":mime.startsWith("audio/")?"Messaggio vocale":name||"Documento";
  const link=t=>esc(t).replace(/https?:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  const hue=id=>[...String(id)].reduce((a,c)=>(a*31+c.charCodeAt(0))%6,0);

  function toast(t){const e=document.createElement("div");e.className="toast";e.setAttribute("role","status");e.textContent=t;document.body.append(e);setTimeout(()=>e.remove(),4200);}
  const fail=(what,e)=>toast(what+": "+(e?.message||e||"errore"));
  function modal(title,html){
    const d=document.createElement("dialog");d.className="modal";
    d.innerHTML=`<header><h2>${esc(title)}</h2><button class="icon" data-close aria-label="Chiudi">${ic("x")}</button></header><div class="modal-body">${html}</div>`;
    d.onclick=e=>{if(e.target===d||e.target.closest("[data-close]"))d.close();};
    d.onclose=()=>d.remove();document.body.append(d);d.showModal();return d;
  }
  const ask=(title,text,ok)=>new Promise(res=>{const d=modal(title,`<p>${esc(text)}</p><div class="row end"><button class="secondary" data-close>Annulla</button><button class="danger" data-ok>${esc(ok)}</button></div>`);let v=false;$("[data-ok]",d).onclick=()=>{v=true;d.close();};d.addEventListener("close",()=>res(v));});
  function menu(anchor,items,head=""){
    $(".menu")?.remove();
    const m=document.createElement("div");m.className="menu";m.setAttribute("role","menu");
    m.innerHTML=head+items.map((x,i)=>`<button role="menuitem" data-i="${i}" class="${x.bad?"bad":""}">${esc(x.t)}${x.on?" <b>✓</b>":""}</button>`).join("");
    document.body.append(m);const z=window.VVFZoom||1,q=anchor.getBoundingClientRect(),r={right:q.right/z,bottom:q.bottom/z,top:q.top/z},vw=innerWidth/z,vh=innerHeight/z;
    m.style.left=Math.max(8,Math.min(r.right-m.offsetWidth,vw-m.offsetWidth-8))+"px";
    m.style.top=(r.bottom+m.offsetHeight+8>vh?Math.max(8,r.top-m.offsetHeight-4):r.bottom+4)+"px";
    const close=e=>{if(e.type==="keydown"&&e.key!=="Escape")return;if(e.type==="pointerdown"&&m.contains(e.target))return;m.remove();removeEventListener("pointerdown",close,true);removeEventListener("keydown",close,true);anchor.focus?.();};
    m.onclick=e=>{const b=e.target.closest("[data-i]");if(b){m.remove();items[b.dataset.i].f();}};
    setTimeout(()=>{addEventListener("pointerdown",close,true);addEventListener("keydown",close,true);});
    $("button",m)?.focus();return m;
  }
  const avatar=(id,name,url,group)=>`<span class="av h${hue(id)}">${url?`<img src="${esc(url)}" alt="">`:group?ic("group"):esc((name||"?").split(/\s+/).map(x=>x[0]).slice(0,2).join("").toUpperCase())}</span>`;
  const avPerson=id=>avatar(id,nameOf(id),S.urls.get("av:"+person(id)?.avatar_path));
  const avChat=c=>c.kind==="direct"&&c.other_user_id?avPerson(c.other_user_id):avatar(c.id,titleOf(c),null,c.kind==="group");

  /* ---------- dati ---------- */
  async function loadPeople(){
    const {data,error}=await sb.rpc("chat_directory");if(error)return;
    S.people=new Map(data.map(p=>[p.user_id,p]));
    const need=data.map(p=>p.avatar_path).filter(p=>p&&!S.urls.has("av:"+p));
    if(need.length){const {data:u}=await sb.storage.from("avatars").createSignedUrls(need,86400);(u||[]).forEach(x=>x.signedUrl&&S.urls.set("av:"+x.path,x.signedUrl));}
  }
  async function loadConvs(){
    const {data,error}=await sb.rpc("chat_overview");
    if(error){if(!S.convs.length)$("#convList").innerHTML=`<p class="hint">Chat non disponibili: ${esc(error.message)}</p>`;return;}
    S.convs=data;if(S.active){const c=data.find(x=>x.id===S.active.id);if(c)S.active=c;}
    renderConvs();badge();
  }
  const badge=()=>{const n=S.convs.filter(c=>c.unread&&c.category!=="silent"&&!c.archived_at).length,b=document.getElementById("chatBadge");if(b){b.textContent=n||"";b.hidden=!n;}document.title=(n?`(${n}) `:"")+"Ispettore";};
  let rt;const soon=()=>{clearTimeout(rt);rt=setTimeout(loadConvs,250);};
  async function tick(){if(document.hidden||!S)return;sb.rpc("heartbeat").then(()=>{});await Promise.all([loadPeople(),loadConvs()]);if(S?.active)status();}

  /* ---------- elenco ---------- */
  function shell(){
    root.innerHTML=`<aside class="side" aria-label="Elenco chat"><header class="side-head"><h1>Chat</h1><button class="icon" id="newChat" aria-label="Nuova chat" title="Nuova chat">${ic("plus")}</button></header>
      <div class="searchbox">${ic("search")}<input id="q" type="search" placeholder="Cerca chat, persone o messaggi" aria-label="Cerca chat, persone o messaggi"><button class="text" id="qMore" aria-expanded="false">Filtri</button></div>
      <div id="qFilters" class="filters" hidden><label>Persona<select id="fWho"></select></label><label>Contenuto<select id="fType"><option value="">Tutto</option><option value="photo">Foto</option><option value="voice">Vocali</option><option value="file">Documenti</option><option value="link">Link</option></select></label><label>Dal<input id="fFrom" type="date"></label><label>Al<input id="fTo" type="date"></label><label class="check"><input id="fSaved" type="checkbox"> Solo messaggi salvati</label></div>
      <div id="chips" class="chips" role="group" aria-label="Categorie"></div><div id="convList" class="convs"><p class="hint">Caricamento chat…</p></div></aside>
      <section class="talk" id="talk" aria-label="Conversazione"></section>`;drawBoard();
    $("#newChat").onclick=newChat;
    $("#qMore").onclick=e=>{const f=$("#qFilters");f.hidden=!f.hidden;e.target.setAttribute("aria-expanded",!f.hidden);if(!f.hidden)$("#fWho").innerHTML='<option value="">Chiunque</option>'+[...S.people.values()].map(p=>`<option value="${p.user_id}">${esc(p.user_id===me.id?"Io":p.display_name)}</option>`).join("");else{["fWho","fType","fFrom","fTo"].forEach(i=>$("#"+i).value="");$("#fSaved").checked=false;find();}};
    let t;const later=()=>{clearTimeout(t);t=setTimeout(find,250);};
    $("#q").oninput=later;$("#qFilters").onchange=later;
    $("#chips").onclick=e=>{const b=e.target.closest("[data-f]");if(b){S.filter=b.dataset.f;renderConvs();}};
    $("#convList").onclick=e=>{const r=e.target.closest("[data-c]");if(!r)return;const c=S.convs.find(x=>x.id===r.dataset.c);if(!c)return;if(e.target.closest(".conv-more"))convMenu(e.target.closest(".conv-more"),c);else open(c.id,r.dataset.m,r.dataset.at);};
    $("#convList").oncontextmenu=e=>{const r=e.target.closest(".conv");if(!r||r.dataset.m)return;e.preventDefault();convMenu($(".conv-more",r),S.convs.find(x=>x.id===r.dataset.c));};
  }
  const searching=()=>!!($("#q").value.trim()||$("#fWho").value||$("#fType").value||$("#fFrom").value||$("#fTo").value||$("#fSaved").checked);
  const convRow=c=>{const last=c.last_id?(c.last_sender_id===me.id?"Tu: ":c.kind==="group"?nameOf(c.last_sender_id,c.last_sender_name).split(" ")[0]+": ":"")+(c.last_body||kindText(c.last_mime,c.last_attachment)):"Nessun messaggio";
    return `<div class="conv ${S.active?.id===c.id?"on":""}" data-c="${c.id}"><button class="conv-open">${avChat(c)}${c.kind==="direct"&&person(c.other_user_id)?.online?'<i class="dot" title="Online"></i>':""}<span class="conv-main"><span class="conv-top"><strong>${esc(titleOf(c))}</strong><time>${short(c.sort_at)}</time></span><span class="conv-bot"><span>${esc(last)}</span>${c.category==="favorite"?ic("star"):c.category==="silent"?ic("mute"):""}${c.unread?`<b class="badge ${c.category==="silent"?"quiet-b":""}" aria-label="${c.unread} non letti">${c.unread>99?"99+":c.unread}</b>`:""}</span></span></button><button class="icon conv-more" aria-label="Opzioni chat ${esc(titleOf(c))}">${ic("more")}</button></div>`;};
  function renderConvs(){
    const arch=S.convs.filter(c=>c.archived_at||c.closed_at).length;
    $("#chips").innerHTML=[["all","Tutte"],["favorite",S.labels.favorite],["normal",S.labels.normal],["silent",S.labels.silent],["arch","Archiviate"+(arch?" "+arch:"")]].map(([k,l])=>`<button data-f="${k}" aria-pressed="${S.filter===k}">${esc(l)}</button>`).join("");
    if(searching())return;
    const list=S.convs.filter(c=>{const a=!!(c.archived_at||c.closed_at);return S.filter==="arch"?a:!a&&(S.filter==="all"||c.category===S.filter);}).sort((a,b)=>(b.category==="favorite")-(a.category==="favorite")||new Date(b.sort_at)-new Date(a.sort_at));
    $("#convList").innerHTML=list.map(convRow).join("")||`<p class="hint">${S.filter==="all"?"Non hai ancora chat. Premi + per iniziarne una.":"Nessuna chat qui."}</p>`;
  }
  let findNo=0;
  async function find(){
    if(!searching()){renderConvs();return;}
    const no=++findNo,q=$("#q").value.trim(),low=q.toLocaleLowerCase("it"),to=$("#fTo").value;
    const chats=q?S.convs.filter(c=>titleOf(c).toLocaleLowerCase("it").includes(low)):[];
    const {data,error}=await sb.rpc("search_messages",{p_query:q||null,p_sender:$("#fWho").value||null,p_type:$("#fType").value||null,p_from:$("#fFrom").value?new Date($("#fFrom").value+"T00:00").toISOString():null,p_to:to?new Date(new Date(to+"T00:00").getTime()+864e5).toISOString():null,p_saved:$("#fSaved").checked});
    if(no!==findNo)return;
    $("#convList").innerHTML=(chats.length?"<h3>Chat</h3>"+chats.map(convRow).join(""):"")+"<h3>Messaggi</h3>"+(error?`<p class="hint">Ricerca non riuscita: ${esc(error.message)}</p>`:data.map(m=>{const c=S.convs.find(x=>x.id===m.conversation_id);return c?`<div class="conv" data-c="${c.id}" data-m="${m.id}" data-at="${m.created_at}"><button class="conv-open">${avChat(c)}<span class="conv-main"><span class="conv-top"><strong>${esc(titleOf(c))}</strong><time>${short(m.created_at)}</time></span><span class="conv-bot"><span>${esc(m.sender_id===me.id?"Tu":nameOf(m.sender_id,m.sender_name))}: ${esc(m.body||m.attachment_name)}</span></span></span></button></div>`:"";}).join("")||'<p class="hint">Nessun messaggio trovato.</p>');
  }
  function convMenu(a,c){
    const cat=async v=>{const {error}=await sb.from("conversation_members").update({category:v}).eq("conversation_id",c.id).eq("user_id",me.id);if(error)return fail("Categoria non salvata",error);loadConvs();};
    menu(a,[...["favorite","normal","silent"].map(v=>({t:S.labels[v],on:c.category===v,f:()=>cat(v)})),
      ...(c.closed_at?[]:[{t:c.archived_at?"Togli dall'archivio":"Archivia",f:async()=>{const {error}=await sb.rpc("set_my_conversation_archived",{p_conversation_id:c.id,p_archived:!c.archived_at});error?fail("Operazione non riuscita",error):loadConvs();}}]),
      {t:c.kind==="group"?"Esci dal gruppo":"Elimina chat per me",bad:1,f:()=>leave(c)}]);
  }
  async function leave(c){
    if(!await ask(c.kind==="group"?"Esci dal gruppo":"Elimina chat",c.kind==="group"?`Non riceverai più i messaggi di «${c.title}».`:`I messaggi con ${titleOf(c)} spariranno dal tuo elenco. All'altra persona restano.`,c.kind==="group"?"Esci":"Elimina"))return;
    const {error}=await sb.rpc("remove_my_conversation",{p_conversation_id:c.id});
    if(error)return fail("Operazione non riuscita",error);
    $("dialog")?.close();if(S.active?.id===c.id)closeChat();loadConvs();
  }
  function newChat(){
    const people=[...S.people.values()].filter(p=>p.active&&p.user_id!==me.id);
    const d=modal("Nuova chat",`${manager()?'<div class="seg" role="group"><button data-mode="direct" aria-pressed="true">Chat privata</button><button data-mode="group" aria-pressed="false">Gruppo</button></div><div id="gf" hidden><label>Nome del gruppo<input id="gName" maxlength="80"></label><label>Descrizione (facoltativa)<input id="gDesc" maxlength="500"></label><label class="check"><input type="checkbox" id="gAll"> Seleziona tutti</label></div>':""}<input type="search" id="pq" placeholder="Cerca per nome o Corpo" aria-label="Cerca persona"><div class="people">${people.map(p=>`<label class="person" data-s="${esc((p.display_name+" "+(p.corpo||"")).toLowerCase())}"><input type="checkbox" value="${p.user_id}" hidden>${avPerson(p.user_id)}<span><strong>${esc(p.display_name)}</strong><small>${esc([roleName(p.role),p.corpo].filter(Boolean).join(" · "))}</small></span></label>`).join("")||'<p class="hint">Non ci sono altri utenti attivi. Le persone si invitano dalla sezione Gestione.</p>'}</div><div class="row end" id="gGo" hidden><button class="primary">Crea gruppo</button></div>`);
    let group=false;
    d.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{group=b.dataset.mode==="group";d.querySelectorAll("[data-mode]").forEach(x=>x.setAttribute("aria-pressed",x===b));$("#gf",d).hidden=$("#gGo",d).hidden=!group;d.querySelectorAll(".person input").forEach(i=>{i.hidden=!group;i.checked=false;});});
    if($("#gAll",d))$("#gAll",d).onchange=e=>d.querySelectorAll(".person input").forEach(i=>i.checked=e.target.checked);
    $("#pq",d).oninput=e=>d.querySelectorAll(".person").forEach(p=>p.hidden=!p.dataset.s.includes(e.target.value.trim().toLowerCase()));
    $(".people",d).onclick=async e=>{const p=e.target.closest(".person");if(!p||group)return;e.preventDefault();const {data,error}=await sb.rpc("start_direct_conversation",{p_other_user_id:$("input",p).value});if(error)return fail("Chat non aperta",error);d.close();await loadConvs();open(data);};
    $("#gGo button",d).onclick=async()=>{const ids=[...d.querySelectorAll(".person input:checked")].map(i=>i.value),n=$("#gName",d).value.trim();if(!n)return toast("Inserisci il nome del gruppo.");if(!ids.length)return toast("Scegli almeno un partecipante.");const {data,error}=await sb.rpc("create_group",{p_title:n,p_description:$("#gDesc",d).value,p_members:ids});if(error)return fail("Gruppo non creato",error);d.close();await loadConvs();open(data);};
  }

  /* ---------- conversazione ---------- */
  function closeChat(){stopRec(true);if(room){sb.removeChannel(room);room=null;}S.active=null;root.classList.remove("open");document.body.classList.remove("chat-open");drawBoard();renderConvs();window.VVFNav.sync();}
  // Spazio a destra quando nessuna chat e' aperta: comunicazioni ufficiali in evidenza.
  let notices=[],mayPin=false;
  function board(list,publisher){notices=list;mayPin=publisher;if(S&&!S.active)drawBoard();}
  function drawBoard(){
    const t=root&&root.querySelector("#talk");if(!t)return;
    t.innerHTML=notices.length?`<div class="empty board"><header><img src="./assets/stemma-192.png" alt=""><div><h2>In evidenza</h2><p>Comunicazioni ufficiali</p></div></header><div class="notes">${notices.map(n=>`<button type="button" class="note-card" data-n="${esc(n.id)}"><strong>${esc(n.title)}</strong><span>${esc(n.body)}</span><small>${esc(new Date(n.created_at).toLocaleDateString("it-IT",{day:"numeric",month:"long",year:"numeric"}))} · ${esc(n.author_name||"Ispettore")}${n.todo?" · <b>Da confermare</b>":""}</small></button>`).join("")}</div></div>`
      :`<div class="empty"><img src="./assets/stemma-192.png" alt=""><h2>Ispettore</h2><p>Scegli una chat dall'elenco oppure iniziane una nuova.</p>${mayPin?"<p>Le comunicazioni che metti in evidenza da Ufficiali compaiono qui.</p>":""}</div>`;
    t.querySelectorAll("[data-n]").forEach(b=>b.onclick=()=>{document.querySelector('.tab[data-tab="official"]').click();dispatchEvent(new CustomEvent("vvf-notice",{detail:b.dataset.n}));});
  }
  async function open(id,msg,at){
    let c=S.convs.find(x=>x.id===id);if(!c){await loadConvs();c=S.convs.find(x=>x.id===id);}if(!c)return toast("Chat non disponibile.");
    stopRec(true);if(room){sb.removeChannel(room);room=null;}
    Object.assign(S,{active:c,msgs:[],reply:null,files:[],pins:[],more:false,newFrom:c.unread?(c.last_read_at||"1970"):null});
    root.classList.add("open");document.body.classList.add("chat-open");window.VVFNav.sync();
    $("#talk").innerHTML=`<header class="talk-head"><button class="icon back" id="back" aria-label="Torna alle chat">${ic("back")}</button><button class="who" id="who">${avChat(c)}<span><strong>${esc(titleOf(c))}</strong><small id="st" aria-live="polite"></small></span></button><button class="icon" id="tMore" aria-label="Opzioni chat">${ic("more")}</button></header>
      <button id="pin" class="pinbar" hidden></button><div id="msgs" class="msgs" tabindex="0" aria-label="Messaggi"><p class="hint">Caricamento…</p></div><button id="toEnd" class="icon to-end" hidden aria-label="Vai all'ultimo messaggio">${ic("down")}</button><div id="comp"></div>`;
    $("#back").onclick=closeChat;$("#who").onclick=info;$("#tMore").onclick=e=>convMenu(e.currentTarget,S.active);
    const box=$("#msgs");
    box.onscroll=()=>{$("#toEnd").hidden=atEnd(160);if(box.scrollTop<80&&S.more)older();};
    box.onclick=msgClick;box.oncontextmenu=e=>{const b=e.target.closest(".bub");if(b&&!e.target.closest("a,img")){e.preventDefault();msgMenu($(".bub-more",b),b.dataset.id);}};
    $("#toEnd").onclick=()=>box.scrollTo({top:box.scrollHeight,behavior:"smooth"});
    status();composer();renderConvs();
    let pinIdx=0;$("#pin").onclick=()=>{const p=S.pins[pinIdx++%S.pins.length];if(p)jump(p.id,p.created_at);};
    await Promise.all([loadMsgs(at),extras()]);if(S.active?.id!==id)return;
    render();msg?jump(msg,at):toUnread();read();listen(id);
  }
  const base=()=>{let q=sb.from("messages").select(COLS).eq("conversation_id",S.active.id);if(S.active.cleared_at)q=q.gt("created_at",S.active.cleared_at);return q;};
  async function loadMsgs(since){
    const id=S.active.id,lim=since?1000:PAGE;let q=base();if(since)q=q.gte("created_at",since);
    const {data,error}=await q.order("created_at",{ascending:false}).limit(lim);
    if(S.active?.id!==id)return;if(error)return fail("Messaggi non caricati",error);
    S.msgs=data.reverse();S.more=!!since||data.length===lim;await sign(S.msgs);
  }
  let busy;
  async function older(){
    if(busy||!S.msgs.length)return;busy=true;const id=S.active.id;
    const {data}=await base().lt("created_at",S.msgs[0].created_at).order("created_at",{ascending:false}).limit(PAGE);
    if(data&&S.active?.id===id){S.more=data.length===PAGE;await sign(data);const b=$("#msgs"),h=b.scrollHeight,t=b.scrollTop;S.msgs=[...data.reverse(),...S.msgs];render();b.scrollTop=t+b.scrollHeight-h;}
    busy=false;
  }
  async function extras(){
    const id=S.active.id,[r,s,p]=await Promise.all([sb.from("message_reactions").select("id,message_id,user_id,emoji").eq("conversation_id",id),sb.from("saved_messages").select("message_id").eq("user_id",me.id).eq("conversation_id",id),sb.from("conversation_pins").select("message_id,created_at").eq("conversation_id",id)]);
    if(S.active?.id!==id)return;
    S.react=new Map();(r.data||[]).forEach(x=>S.react.set(x.message_id,[...(S.react.get(x.message_id)||[]),x]));
    S.saved=new Set((s.data||[]).map(x=>x.message_id));
    const ids=(p.data||[]).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).map(x=>x.message_id);
    if(ids.length){const {data}=await sb.from("messages").select(COLS).in("id",ids);S.pins=ids.map(i=>(data||[]).find(m=>m.id===i)).filter(Boolean);}else S.pins=[];
    const b=$("#pin");if(b){b.hidden=!S.pins.length;if(S.pins.length)b.innerHTML=ic("pin")+`<span><small>${S.pins.length>1?S.pins.length+" messaggi fissati":"Messaggio fissato"}</small>${esc(S.pins[0].body||kindText(S.pins[0].attachment_mime,S.pins[0].attachment_name))}</span>`;}
  }
  async function sign(list){const need=list.map(m=>m.attachment_path).filter(p=>p&&!S.urls.has(p));if(!need.length)return;const {data}=await sb.storage.from("chat-allegati").createSignedUrls(need,21600);(data||[]).forEach(x=>x.signedUrl&&S.urls.set(x.path,x.signedUrl));}
  const att=m=>{const u=S.urls.get(m.attachment_path);if(!u)return'<span class="hint">Allegato non disponibile</span>';
    if(m.attachment_mime.startsWith("image/"))return`<a class="pic" href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${esc(m.attachment_name)}" loading="lazy"></a>`;
    if(m.attachment_mime.startsWith("audio/"))return`<span class="voice" data-u="${esc(u)}" data-d="${m.attachment_duration||0}"><button class="icon vp" aria-label="Riproduci vocale">${ic("play")}</button><input type="range" min="0" max="1000" value="0" aria-label="Posizione"><span class="vt">${m.attachment_duration?clock(m.attachment_duration):"--:--"}</span><button class="vs" aria-label="Velocità">1×</button></span>`;
    return`<a class="doc" href="${esc(u)}" target="_blank" rel="noopener">${ic("file")}<span><strong>${esc(m.attachment_name)}</strong><small>${size(m.attachment_size)}</small></span></a>`;};
  const bubble=(m,prev)=>{const mine=m.sender_id===me.id,first=!prev||prev.sender_id!==m.sender_id||dayKey(prev.created_at)!==dayKey(m.created_at),q=m.reply_to_id&&S.msgs.find(x=>x.id===m.reply_to_id),g=new Map();
    (S.react.get(m.id)||[]).forEach(r=>{const x=g.get(r.emoji)||{n:0,mine:false,who:[]};x.n++;x.mine||=r.user_id===me.id;x.who.push(nameOf(r.user_id));g.set(r.emoji,x);});
    return `<div class="bub ${S.fresh===m.id?"pop":""} ${mine?"mine":""} ${first?"first":""} ${m.attachment_mime?.startsWith("image/")?"has-pic":""}" data-id="${m.id}">${!mine&&first&&S.active.kind==="group"?`<span class="from h${hue(m.sender_id)}">${esc(nameOf(m.sender_id,m.sender_name_snapshot))}</span>`:""}${m.is_forwarded?'<small class="fwd">Inoltrato</small>':""}${m.reply_to_id?`<button class="quote" data-q="${m.reply_to_id}"><b>${q?esc(q.sender_id===me.id?"Tu":nameOf(q.sender_id,q.sender_name_snapshot)):"Messaggio precedente"}</b><span>${q?esc((q.body||kindText(q.attachment_mime,q.attachment_name)).slice(0,160)):"Premi per vederlo"}</span></button>`:""}${m.attachment_path?att(m):""}${m.body?`<span class="txt">${link(m.body)}</span>`:""}<span class="meta">${S.saved.has(m.id)?ic("star"):""}<time>${hm(m.created_at)}</time></span><button class="icon bub-more" aria-label="Azioni messaggio">${ic("down")}</button>${g.size?`<span class="reacts">${[...g].map(([e,x])=>`<button data-e="${esc(e)}" class="${x.mine?"on":""}" title="${esc(x.who.join(", "))}">${esc(e)}${x.n>1?" "+x.n:""}</button>`).join("")}</span>`:""}</div>`;};
  function render(){
    const b=$("#msgs");if(!b)return;let h="",seen=false;
    S.msgs.forEach((m,i)=>{const p=S.msgs[i-1];if(!p||dayKey(p.created_at)!==dayKey(m.created_at))h+=`<div class="sep"><span>${day(m.created_at)}</span></div>`;if(!seen&&S.newFrom&&m.sender_id!==me.id&&m.created_at>S.newFrom){seen=true;h+='<div class="sep new"><span>Nuovi messaggi</span></div>';}h+=bubble(m,p);});
    stopAudio();b.innerHTML=h||'<p class="hint">Nessun messaggio. Scrivi il primo.</p>';
  }
  const atEnd=(n=80)=>{const b=$("#msgs");return b.scrollHeight-b.scrollTop-b.clientHeight<n;};
  const end=()=>{const b=$("#msgs");if(b){b.scrollTop=b.scrollHeight;b.querySelectorAll(".pic img").forEach(i=>i.complete||(i.onload=()=>atEnd(400)&&(b.scrollTop=b.scrollHeight)));}};
  const toUnread=()=>{const n=$(".sep.new");end();if(n)n.scrollIntoView({block:"center"});};
  async function jump(id,at){
    let e=$(`.bub[data-id="${CSS.escape(id)}"]`);
    if(!e){if(!at){const {data}=await sb.from("messages").select("created_at").eq("id",id).maybeSingle();at=data?.created_at;}if(!at)return toast("Messaggio non più disponibile.");await loadMsgs(at);render();e=$(`.bub[data-id="${CSS.escape(id)}"]`);}
    if(!e)return toast("Messaggio non più disponibile.");e.scrollIntoView({block:"center"});e.classList.add("flash");setTimeout(()=>e.classList.remove("flash"),1600);
  }
  async function read(){if(!S.active||document.hidden)return;await sb.rpc("mark_conversation_read",{p_conversation_id:S.active.id});soon();}
  let hintTimer;
  function status(text){
    const e=$("#st");if(!e||!S.active)return;clearTimeout(hintTimer);e.classList.toggle("live",!!text);
    if(text){e.innerHTML=esc(text.replace("…",""))+'<i class="dots"><i></i><i></i><i></i></i>';hintTimer=setTimeout(()=>status(),text.includes("registrando")?6000:3000);return;}
    const c=S.active,p=person(c.other_user_id);
    e.textContent=c.closed_at?"Conversazione chiusa":c.kind==="group"?c.member_count+(c.member_count===1?" partecipante":" partecipanti"):!p?"":!p.active?"Account non attivo":p.online?"Online":p.last_seen_at?`Ultimo accesso ${day(p.last_seen_at).toLowerCase()} alle ${hm(p.last_seen_at)}`:roleName(p.role);
  }
  function listen(id){
    room=sb.channel("chat-"+id,{config:{private:true}}).on("broadcast",{event:"typing"},({payload:p})=>p?.user_id!==me.id&&status((S.active.kind==="group"?nameOf(p.user_id).split(" ")[0]+" sta":"Sta")+" scrivendo…")).on("broadcast",{event:"voice_recording"},({payload:p})=>{if(p?.user_id===me.id)return;p.recording?status((S.active.kind==="group"?nameOf(p.user_id).split(" ")[0]+" sta":"Sta")+" registrando un vocale…"):status();}).subscribe();
  }
  const tell=(event,x={})=>room?.send({type:"broadcast",event,payload:{user_id:me.id,...x}});
  async function incoming(m){
    if(S.active?.id===m.conversation_id&&!S.msgs.some(x=>x.id===m.id)){
      await sign([m]);if(S.active?.id!==m.conversation_id||S.msgs.some(x=>x.id===m.id))return;
      const stick=atEnd(160)||m.sender_id===me.id,playing=!!cur;S.msgs.push(m);S.msgs.sort((a,b)=>a.created_at<b.created_at?-1:1);S.fresh=m.id;
      if(playing)$("#msgs").insertAdjacentHTML("beforeend",bubble(m,S.msgs.at(-2)));else render();
      S.fresh=null;if(stick)end();else $("#toEnd").hidden=false;if(m.sender_id!==me.id){status();read();}
    }
    soon();
  }

  /* ---------- azioni sui messaggi ---------- */
  function msgClick(e){
    const b=e.target.closest(".bub");if(!b)return;const id=b.dataset.id;
    if(e.target.closest(".bub-more"))return msgMenu(e.target.closest(".bub-more"),id);
    const q=e.target.closest("[data-q]");if(q)return jump(q.dataset.q);
    const r=e.target.closest("[data-e]");if(r)return react(id,r.dataset.e);
    const v=e.target.closest(".voice");if(v)voice(v,e);
  }
  function msgMenu(a,id){
    const m=S.msgs.find(x=>x.id===id);if(!m)return;const mine=(S.react.get(id)||[]).filter(r=>r.user_id===me.id).map(r=>r.emoji),pinned=S.pins.some(p=>p.id===id),saved=S.saved.has(id);
    const run=async(q,w)=>{const {error}=await q;if(error)return fail(w,error);const k=$("#msgs").scrollTop;await extras();render();$("#msgs").scrollTop=k;};
    const items=[...(S.active.closed_at?[]:[{t:"Rispondi",f:()=>{S.reply=m;composer(true);}}]),{t:"Inoltra",f:()=>forward(m)},
      {t:saved?"Togli dai salvati":"Salva messaggio",f:()=>run(saved?sb.from("saved_messages").delete().eq("user_id",me.id).eq("message_id",id):sb.from("saved_messages").insert({user_id:me.id,message_id:id,conversation_id:m.conversation_id}),"Non salvato")},
      {t:pinned?"Togli dai fissati":"Fissa in alto",f:()=>run(pinned?sb.from("conversation_pins").delete().eq("conversation_id",m.conversation_id).eq("message_id",id):sb.from("conversation_pins").insert({conversation_id:m.conversation_id,message_id:id,pinned_by:me.id}),"Non fissato")},
      ...(m.body?[{t:"Copia testo",f:()=>navigator.clipboard.writeText(m.body).then(()=>toast("Testo copiato."),()=>toast("Copia non riuscita."))}]:[])];
    const el=menu(a,items,`<div class="emos">${["👍","❤️","😂","😮","🙏","🔥","✅","🚒"].map(x=>`<button data-x="${x}" class="${mine.includes(x)?"on":""}" aria-label="Reagisci con ${x}">${x}</button>`).join("")}</div>`);
    el.addEventListener("click",e=>{const x=e.target.closest("[data-x]");if(x){el.remove();react(id,x.dataset.x);}});
  }
  async function react(id,emoji){
    const old=(S.react.get(id)||[]).find(r=>r.user_id===me.id&&r.emoji===emoji);
    const {error}=old?await sb.from("message_reactions").delete().eq("id",old.id):await sb.from("message_reactions").insert({message_id:id,conversation_id:S.active.id,user_id:me.id,emoji});
    if(error)return fail("Reazione non salvata",error);await redo();
  }
  const redo=async()=>{if(!S.active)return;await extras();if(cur||!$("#msgs"))return;const b=$("#msgs"),k=b.scrollTop,e=atEnd();render();e?end():b.scrollTop=k;};
  function forward(m){
    const list=S.convs.filter(c=>!c.closed_at&&c.id!==m.conversation_id);
    const d=modal("Inoltra a…",`<div class="people">${list.map(c=>`<label class="person"><input type="checkbox" value="${c.id}">${avChat(c)}<span><strong>${esc(titleOf(c))}</strong></span></label>`).join("")||'<p class="hint">Nessun\'altra chat disponibile.</p>'}</div><div class="row end"><button class="primary" id="fw" ${list.length?"":"disabled"}>Inoltra</button></div>`);
    $("#fw",d).onclick=async e=>{
      const ids=[...d.querySelectorAll("input:checked")].map(i=>i.value);if(!ids.length)return toast("Scegli almeno una chat.");e.target.disabled=true;let blob,ok=0;
      try{if(m.attachment_path){const r=await sb.storage.from("chat-allegati").download(m.attachment_path);if(r.error)throw r.error;blob=r.data;}
        for(const c of ids){const x={conversation_id:c,body:m.body||"",sender_id:me.id,is_forwarded:true};if(blob)Object.assign(x,await upload(c,blob,m.attachment_name,m.attachment_mime),{attachment_duration:m.attachment_duration});await insert(x);ok++;}
        d.close();toast(ok>1?`Inoltrato a ${ok} chat.`:"Messaggio inoltrato.");
      }catch(err){e.target.disabled=false;fail(`Inoltrato a ${ok} chat su ${ids.length}`,err);}
      soon();
    };
  }

  /* ---------- invio ---------- */
  async function upload(conv,file,name,mime){
    const path=`${conv}/${me.id}/${crypto.randomUUID()}-${name.normalize("NFD").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90)}`;
    const {error}=await sb.storage.from("chat-allegati").upload(path,file,{upsert:false,contentType:mime});if(error)throw error;
    return{attachment_path:path,attachment_name:name,attachment_mime:mime,attachment_size:file.size};
  }
  async function insert(x){
    const {data,error}=await sb.from("messages").insert(x).select(COLS).single();
    if(error){if(x.attachment_path)sb.storage.from("chat-allegati").remove([x.attachment_path]);throw error.message?.includes("row-level")?new Error("in questo gruppo possono scrivere solo gli amministratori"):error;}
    sb.functions.invoke("push-send",{body:{message_id:data.id}}).catch(()=>{});return data;
  }
  async function shrink(f){
    if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size<350*1024)return f;
    try{const i=await createImageBitmap(f),k=Math.min(1,1920/Math.max(i.width,i.height)),c=document.createElement("canvas");c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,"image/jpeg",.84));return b&&b.size<f.size?new File([b],f.name.replace(/\.\w+$/,"")+".jpg",{type:"image/jpeg"}):f;}catch{return f;}
  }
  let drafts=new Map();
  function composer(focus){
    const c=S.active,box=$("#comp");if(!c||!box)return;const old=$("#txt")?.value??drafts.get(c.id)??"";
    if(c.closed_at){box.innerHTML='<p class="locked">Questa conversazione è chiusa: puoi solo leggerla.</p>';return;}
    if(c.kind==="group"&&c.only_admins_can_send&&c.member_role!=="admin"){box.innerHTML='<p class="locked">Solo gli amministratori possono scrivere in questo gruppo.</p>';return;}
    const r=S.reply;
    box.innerHTML=`${r?`<div class="replying"><span><b>${esc(r.sender_id===me.id?"Tu":nameOf(r.sender_id,r.sender_name_snapshot))}</b>${esc((r.body||kindText(r.attachment_mime,r.attachment_name)).slice(0,140))}</span><button class="icon" id="noReply" aria-label="Annulla risposta">${ic("x")}</button></div>`:""}${S.files.length?`<div class="attached">${S.files.map((f,i)=>`<span>${f.type.startsWith("image/")?`<img src="${f._u||=URL.createObjectURL(f)}" alt="">`:ic("file")}<em>${esc(f.name)}<small>${size(f.size)}</small></em><button class="icon" data-rm="${i}" aria-label="Togli ${esc(f.name)}">${ic("x")}</button></span>`).join("")}</div>`:""}<form class="write" id="form"><button type="button" class="icon" id="att" aria-label="Allega foto o documenti">${ic("clip")}</button><input type="file" id="file" multiple hidden accept="image/*,audio/*,${Object.keys(MIME).map(x=>"."+x).join(",")}"><textarea id="txt" rows="1" maxlength="4000" placeholder="Scrivi un messaggio" aria-label="Scrivi un messaggio"></textarea><button type="submit" class="go" id="go"></button></form>`;
    const t=$("#txt");t.value=old;
    const fit=()=>{t.style.height="auto";t.style.height=Math.min(t.scrollHeight,140)+"px";const w=t.value.trim()||S.files.length;$("#go").innerHTML=ic(w?"send":"mic");$("#go").setAttribute("aria-label",w?"Invia":"Registra un vocale");};
    let last=0;t.oninput=()=>{fit();drafts.set(c.id,t.value);if(Date.now()-last>1500&&t.value){last=Date.now();tell("typing");}};
    t.onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&matchMedia("(hover:hover)").matches){e.preventDefault();$("#form").requestSubmit();}};
    t.onpaste=e=>{const f=[...e.clipboardData.files];if(f.length){e.preventDefault();add(f);}};
    const dz=$("#talk");dz.ondragover=e=>e.preventDefault();dz.ondrop=e=>{e.preventDefault();add([...e.dataTransfer.files]);};
    $("#att").onclick=()=>$("#file").click();$("#file").onchange=e=>add([...e.target.files]);
    if(r)$("#noReply").onclick=()=>{S.reply=null;composer(true);};
    box.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>{S.files.splice(+b.dataset.rm,1);composer();});
    $("#form").onsubmit=e=>{e.preventDefault();t.value.trim()||S.files.length?send(t.value.trim()):record();};
    fit();if(focus)t.focus();
  }
  function add(files){
    for(const f of files){const mime=(Object.values(MIME).includes(f.type.split(";")[0])&&f.type.split(";")[0])||MIME[f.name.split(".").pop().toLowerCase()];
      if(S.files.length>=10){toast("Massimo 10 allegati per volta.");break;}if(!mime){toast(`«${f.name}»: formato non ammesso.`);continue;}
      if(f.size>MAX&&!mime.startsWith("image/")){toast(`«${f.name}» supera i 20 MB.`);continue;}S.files.push(mime===f.type?f:new File([f],f.name,{type:mime}));}
    composer(true);
  }
  async function send(text){
    const c=S.active,files=S.files,reply=S.reply,b={conversation_id:c.id,sender_id:me.id,...(reply?{reply_to_id:reply.id}:{})};
    $("#go").disabled=true;let i=0;
    try{
      if(!files.length)await incoming(await insert({...b,body:text}));
      for(;i<files.length;i++){const f=await shrink(files[i]);if(f.size>MAX)throw new Error(f.name+" supera i 20 MB");await incoming(await insert({...b,body:i?"":text,...await upload(c.id,f,f.name,f.type)}));text="";}
      drafts.delete(c.id);if(S.active?.id===c.id){S.files=[];S.reply=null;$("#txt").value="";composer(true);}
    }catch(e){fail("Messaggio non inviato",e);if(S.active?.id===c.id){S.files=files.slice(i);$("#txt").value=text;composer();}}
  }

  /* ---------- vocali ---------- */
  let rec;
  async function record(){
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast("Questo browser non permette di registrare vocali.");
    let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true});}catch{return toast("Microfono non disponibile: controlla i permessi del browser.");}
    const type=["audio/mp4;codecs=mp4a.40.2","audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find(t=>MediaRecorder.isTypeSupported(t)),c=S.active,reply=S.reply;
    const m=new MediaRecorder(stream,type?{mimeType:type}:{}),chunks=[],t0=Date.now();
    const bar=document.createElement("div");bar.className="recbar";bar.innerHTML=`<button class="icon" id="rx" aria-label="Annulla registrazione">${ic("trash")}</button><i></i><span id="rt" role="timer">0:00</span><em>Registrazione in corso</em><button class="go" id="rs" aria-label="Invia vocale">${ic("send")}</button>`;
    $("#form").hidden=true;$("#comp").append(bar);tell("voice_recording",{recording:true});
    const timer=setInterval(()=>{const s=(Date.now()-t0)/1000;$("#rt",bar).textContent=clock(s);if(Math.round(s)%4===0)tell("voice_recording",{recording:true});if(s>600)done(false);},1000);
    const done=cancel=>{if(!rec)return;rec=null;clearInterval(timer);tell("voice_recording",{recording:false});const secs=Math.max(1,Math.round((Date.now()-t0)/1000));
      m.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());bar.remove();if($("#form"))$("#form").hidden=false;if(cancel)return;
        const mime=(m.mimeType||"audio/webm").split(";")[0],blob=new Blob(chunks,{type:mime});
        try{const x=await insert({conversation_id:c.id,sender_id:me.id,body:"",...(reply?{reply_to_id:reply.id}:{}),...await upload(c.id,blob,"vocale."+({"audio/mp4":"m4a","audio/ogg":"ogg"}[mime]||"webm"),mime),attachment_duration:secs});S.reply=null;if(S.active?.id===c.id)composer();await incoming(x);}catch(e){fail("Vocale non inviato",e);}};
      m.stop();};
    rec={done};m.ondataavailable=e=>e.data.size&&chunks.push(e.data);m.start(1000);$("#rx",bar).onclick=()=>done(true);$("#rs",bar).onclick=()=>done(false);
  }
  const stopRec=c=>rec?.done(c);
  let cur;const stopAudio=()=>{if(cur){cur.a.pause();cur=null;}};
  function voice(v,e){
    const same=cur?.v===v,range=$("input",v);
    if(e.target.closest(".vs")){const b=$(".vs",v),n={"1×":"1,5×","1,5×":"2×","2×":"1×"}[b.textContent];b.textContent=n;if(same)cur.a.playbackRate=parseFloat(n.replace(",","."));return;}
    if(e.target===range){if(same)cur.a.currentTime=range.value/1000*(+v.dataset.d||cur.a.duration||0);return;}
    if(!e.target.closest(".vp"))return;
    if(same){cur.a.paused?cur.a.play():cur.a.pause();return;}
    if(cur){cur.a.pause();$(".vp",cur.v).innerHTML=ic("play");}
    const a=new Audio(v.dataset.u),dur=()=>+v.dataset.d||(isFinite(a.duration)?a.duration:0);cur={a,v};a.playbackRate=parseFloat($(".vs",v).textContent.replace(",","."));
    a.onplay=()=>$(".vp",v).innerHTML=ic("pause");a.onpause=()=>$(".vp",v).innerHTML=ic("play");
    a.ontimeupdate=()=>{const d=dur();if(d)range.value=a.currentTime/d*1000;$(".vt",v).textContent=clock(a.currentTime);};
    a.onended=()=>{range.value=0;$(".vt",v).textContent=clock(dur());cur=null;};a.onerror=()=>{toast("Vocale non riproducibile su questo dispositivo.");cur=null;};
    a.play().catch(()=>{});
  }

  /* ---------- scheda persona / gruppo ---------- */
  async function info(){
    const c=S.active;
    if(c.kind==="direct"){const p=person(c.other_user_id);modal(titleOf(c),`<div class="card">${avChat(c)}<h3>${esc(titleOf(c))}</h3><p>${esc([roleName(p?.role),p?.corpo].filter(Boolean).join(" · "))}</p><p>${esc($("#st").textContent)}</p></div>`);return;}
    const {data,error}=await sb.from("conversation_members").select("user_id,member_role").eq("conversation_id",c.id);if(error)return fail("Partecipanti non disponibili",error);
    const adm=!c.closed_at&&(c.member_role==="admin"||manager()),inside=new Set(data.map(x=>x.user_id)),out=[...S.people.values()].filter(p=>p.active&&!inside.has(p.user_id));
    data.sort((a,b)=>(b.member_role==="admin")-(a.member_role==="admin")||nameOf(a.user_id).localeCompare(nameOf(b.user_id)));
    $("dialog")?.close();
    const d=modal("Informazioni gruppo",`${adm?`<label>Nome<input id="gn" maxlength="80" value="${esc(c.title)}"></label><label>Descrizione<input id="gd" maxlength="500" value="${esc(c.description||"")}"></label><div class="row end"><button class="secondary" id="gs">Salva</button></div><label class="check"><input type="checkbox" id="go1" ${c.only_admins_can_send?"checked":""}> Possono scrivere solo gli amministratori</label>`:`<h3>${esc(c.title)}</h3><p>${esc(c.description||"")}</p>`}
      <h3>${data.length} partecipanti</h3><div class="people">${data.map(x=>`<div class="person">${avPerson(x.user_id)}<span><strong>${esc(x.user_id===me.id?"Tu":nameOf(x.user_id))}</strong><small>${x.member_role==="admin"?"Amministratore":esc(roleName(person(x.user_id)?.role))}</small></span>${adm&&x.user_id!==c.created_by&&x.user_id!==me.id?`<button class="icon" data-u="${x.user_id}" data-r="${x.member_role}" aria-label="Gestisci ${esc(nameOf(x.user_id))}">${ic("more")}</button>`:""}</div>`).join("")}</div>
      ${adm&&out.length?`<div class="row"><select id="ga" aria-label="Persona da aggiungere">${out.map(p=>`<option value="${p.user_id}">${esc(p.display_name)}</option>`).join("")}</select><button class="secondary" id="gb">Aggiungi</button></div>`:""}<div class="row end"><button class="danger" id="gl">Esci dal gruppo</button></div>`);
    const after=async({error})=>{if(error)return fail("Operazione non riuscita",error);await loadConvs();if(S.active?.id!==c.id)return;status();composer();$(".who strong").textContent=titleOf(S.active);info();};
    const mg=async(a,u,r="member")=>after(await sb.rpc("manage_group_member",{p_conversation_id:c.id,p_action:a,p_target_user_id:u,p_member_role:r}));
    $("#gl",d).onclick=()=>leave(c);
    if(adm){$("#gs",d).onclick=async()=>after(await sb.rpc("update_group_info",{p_conversation_id:c.id,p_title:$("#gn",d).value,p_description:$("#gd",d).value}));$("#go1",d).onchange=async e=>after(await sb.rpc("set_group_posting_mode",{p_conversation_id:c.id,p_admins_only:e.target.checked}));
      if($("#gb",d))$("#gb",d).onclick=()=>mg("add",$("#ga",d).value);
      d.querySelectorAll("[data-u]").forEach(b=>b.onclick=()=>{const m=menu(b,[{t:b.dataset.r==="admin"?"Togli amministratore":"Nomina amministratore",f:()=>mg("role",b.dataset.u,b.dataset.r==="admin"?"member":"admin")},{t:"Rimuovi dal gruppo",bad:1,f:()=>mg("remove",b.dataset.u)}]);d.append(m);});}
  }

  /* ---------- avvio ---------- */
  const visible=()=>{if(!S||document.hidden)return;tick();if(S.active)base().gt("created_at",S.msgs.at(-1)?.created_at||"1970-01-01").order("created_at",{ascending:true}).then(({data})=>(data||[]).forEach(incoming));};
  async function start(client,profile){
    stop();sb=client;me=profile;S=fresh();root=document.getElementById("messagesPane");shell();
    const {data}=await sb.from("user_settings").select("category_labels,presence_visibility").eq("user_id",me.id).maybeSingle();if(data)Object.assign(S.labels,data.category_labels);
    sb.rpc("heartbeat").then(()=>{});await loadPeople();await loadConvs();
    db=sb.channel("utente-"+me.id,{config:{private:true}}).on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},p=>incoming(p.new)).on("postgres_changes",{event:"*",schema:"public",table:"message_reactions"},redo).on("postgres_changes",{event:"*",schema:"public",table:"conversation_pins"},redo).subscribe(s=>{if(s==="SUBSCRIBED"){if(starting)visible();starting=true;}});
    poll=setInterval(tick,45000);document.addEventListener("visibilitychange",visible);addEventListener("online",visible);
  }
  function stop(){clearInterval(poll);starting=false;document.removeEventListener("visibilitychange",visible);removeEventListener("online",visible);if(sb){db&&sb.removeChannel(db);room&&sb.removeChannel(room);}db=room=null;stopAudio();stopRec(true);document.querySelectorAll("dialog.modal,dialog.pdfbox,.menu").forEach(x=>x.remove());document.body.classList.remove("chat-open");if(root)root.innerHTML="";S=null;}
  return{start,stop,open,board,close:()=>S?.active&&closeChat(),refresh:()=>S&&Promise.all([loadPeople(),loadConvs()]),toast,get state(){return S;}};
})();
