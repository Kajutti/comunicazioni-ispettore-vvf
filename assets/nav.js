/* Tasto indietro del telefono: ogni passo avanti (scheda, chat, cartella) e' una voce della cronologia, cosi' "indietro" torna di un passo invece di uscire. */
window.VVFNav=(()=>{
  let moving=0,applying=false,on=false;
  // Fondo: voci sotto la schermata iniziale. Chi ci arriva con "indietro" viene riportato su, cosi' l'app non si chiude; piu' di una, per chi preme due volte in fretta.
  // Si mettono al primo tocco: Chrome salta quelle aggiunte senza un gesto della persona.
  const FLOOR=3;
  function floor(){
    if(history.state?.vvf)return;const from=history.state?.floor;
    if(from===undefined)history.replaceState({floor:0},"");
    for(let i=(from??0)+1;i<FLOOR;i++)history.pushState({floor:i},"");
    history.pushState({vvf:[]},"");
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
    const low=history.state?.floor,up=low===undefined?1:FLOOR-low;
    if(moving&&low===undefined){moving=0;sync();return;}
    if(low!==undefined&&(moving||!on||!document.querySelector("dialog[open],.menu"))){moving=1;history.go(up);return;}
    if(!on)return;
    if(!document.body.classList.contains("in-app"))return;
    const open=[...document.querySelectorAll("dialog[open]")].at(-1),menu=document.querySelector(".menu");
    // Con una finestra aperta "indietro" chiude quella e si resta dove si era. Il blocco con PIN non si chiude.
    if(open||menu){
      moving=1;history.go(up);
      if(menu)menu.remove();else if(!open.classList.contains("lock")){const e=new Event("cancel",{cancelable:true});if(open.dispatchEvent(e)&&open.open)open.close();}
      return;
    }
    apply(history.state?.vvf||[]);
  });
  return{sync,start(){on=true;sync();}};
})();
