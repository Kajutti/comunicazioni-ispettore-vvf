/* Tasto indietro del telefono: ogni passo avanti (scheda, chat, cartella) e' una voce della cronologia, cosi' "indietro" torna di un passo invece di uscire. */
window.VVFNav=(()=>{
  let moving=0,applying=false,on=false;
  // Fondo: una voce sotto la schermata iniziale. Il primo "indietro" ci arriva e avvisa; il secondo, entro due secondi, esce dall'app. Altrimenti si torna su.
  // Si mette al primo tocco: Chrome salta le voci aggiunte senza un gesto della persona.
  let leaving=0,note=null;
  function floor(){
    if(history.state?.vvf)return;stay();
    history.replaceState({floor:0},"");history.pushState({vvf:[]},"");
  }
  function stay(){clearTimeout(leaving);leaving=0;note?.remove();note=null;}
  function warn(){
    stay();document.querySelectorAll(".toast").forEach(t=>t.remove());note=document.createElement("div");note.className="toast";note.setAttribute("role","status");note.textContent="Premi ancora per uscire";
    document.body.append(note);
    leaving=setTimeout(()=>{stay();if(history.state?.floor!==undefined){moving=1;history.go(1);}},2000);
  }
  addEventListener("click",e=>{if(e.isTrusted)floor();},true);
  const depth=()=>history.state?.vvf?.length||0;
  // Dove siamo: lista dei passi dopo la schermata iniziale (elenco delle chat).
  function route(){
    const tab=document.querySelector(".tab.active")?.dataset.tab||"messages",r=[];
    if(tab!=="messages"&&!document.body.classList.contains("offline"))r.push("tab:"+tab);
    const chat=window.VVFChat?.state?.active?.id,folder=window.VVFDocs?.folder?.();
    if(tab==="messages"&&chat)r.push("chat:"+chat);if(tab==="files"&&folder)r.push("folder:"+folder);
    return r;
  }
  function sync(){
    if(!on||applying||moving||history.state?.floor!==undefined||!document.body.classList.contains("in-app"))return;
    const r=route(),d=depth();if(r.length)floor();
    if(r.length<d){moving=1;history.go(r.length-d);return;}
    if(d)history.replaceState({vvf:r.slice(0,d)},"");
    for(let i=d;i<r.length;i++)history.pushState({vvf:r.slice(0,i+1)},"");
  }
  function apply(r){
    const has=p=>r.find(x=>x.startsWith(p))?.slice(p.length),tab=has("tab:")||(document.body.classList.contains("offline")?"files":"messages"),chat=has("chat:"),folder=has("folder:")||null;
    applying=true;
    try{
      if(document.querySelector(".tab.active")?.dataset.tab!==tab)document.querySelector('.tab[data-tab="'+tab+'"]')?.click();
      const now=window.VVFChat.state?.active?.id;if(tab==="messages"&&now!==chat){if(chat)window.VVFChat.open(chat);else if(now)window.VVFChat.close();}
      if(tab==="files"&&window.VVFDocs.folder()!==folder)window.VVFDocs.go(folder);
    }finally{applying=false;}
  }
  addEventListener("popstate",()=>{
    const low=history.state?.floor!==undefined;
    if(low&&!document.querySelector("dialog[open]:not(.lock),.menu")){moving=0;warn();return;}
    stay();
    if(moving&&!low){moving=0;sync();return;}
    if(!on)return;
    if(!document.body.classList.contains("in-app"))return;
    const open=[...document.querySelectorAll("dialog[open]")].at(-1),menu=document.querySelector(".menu");
    // Con una finestra aperta "indietro" chiude quella e si resta dove si era. Il blocco con PIN non si chiude.
    if(open||menu){
      moving=1;history.go(1);
      if(menu)menu.remove();else if(!open.classList.contains("lock")){const e=new Event("cancel",{cancelable:true});if(open.dispatchEvent(e)&&open.open)open.close();}
      return;
    }
    apply(history.state?.vvf||[]);
  });
  return{sync,start(){on=true;sync();}};
})();
