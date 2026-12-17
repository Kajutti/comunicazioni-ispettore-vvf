/* Anagrafica del Distretto e dei Corpi: scheda di lettura e modulo di modifica. */
window.VVFOrg=(()=>{
  const F={nome:["Nome"],indirizzo:["Indirizzo"],telefono:["Telefono","tel"],telefono_comandante:["Telefono del Comandante","tel"],email:["E-mail","email"],pec:["PEC","email"],partita_iva:["Partita IVA"],codice_fiscale:["Codice fiscale"],sito:["Sito web","url"],note:["Note"]};
  const CORPO=["nome","indirizzo","telefono","telefono_comandante","email","pec","partita_iva","codice_fiscale","note"],DISTRETTO=["nome","indirizzo","telefono","email","pec","partita_iva","codice_fiscale","sito","note"];
  const el=(t,x={},...k)=>{const e=Object.assign(document.createElement(t),x);e.append(...k);return e;};
  const label=(k,corpo)=>k==="telefono"&&corpo?"Telefono del Corpo":F[k][0];
  // Cifra di controllo della partita IVA: intercetta gli errori di battitura.
  const iva=s=>/^\d{11}$/.test(s)&&[...s].reduce((a,c,i)=>{let n=+c;if(i%2)n=n*2>9?n*2-9:n*2;return a+n;},0)%10===0;
  function view(d,corpo){
    const dl=el("dl",{className:"org"});
    const add=(k,v,href)=>{if(!v)return;const x=href?el("a",{href,textContent:v}):v;if(href?.startsWith("http")){x.target="_blank";x.rel="noopener noreferrer";}dl.append(el("dt",{textContent:k}),el("dd",{},x));};
    for(const k of (corpo?CORPO:DISTRETTO).slice(1)){const v=d?.[k];if(!v)continue;const t=F[k][1];
      add(label(k,corpo),v,t==="tel"?"tel:"+v.replace(/[^\d+]/g,""):t==="email"?"mailto:"+v:t==="url"?(/^https?:\/\//i.test(v)?v:"https://"+v):null);}
    (d?.altri||[]).forEach(x=>add(x.voce,x.valore));
    return dl.children.length?dl:el("p",{className:"muted",textContent:"Dati ancora da inserire."});
  }
  function edit(title,d,corpo,save){
    const m=el("dialog",{className:"modal"}),form=el("form",{className:"orgform",noValidate:true}),inp={},msg=el("p",{className:"status"});msg.setAttribute("role","alert");
    for(const k of corpo?CORPO:DISTRETTO){
      const i=el(k==="note"?"textarea":"input",{value:d?.[k]||"",maxLength:k==="note"?2000:250});
      if(k==="note")i.rows=3;else{i.type=F[k][1]==="tel"?"tel":F[k][1]==="email"?"email":"text";i.autocomplete="off";if(k==="partita_iva")i.inputMode="numeric";}
      if(k==="telefono_comandante"&&d?.cell)i.placeholder=d.cell+" (dal suo profilo)";
      inp[k]=i;form.append(el("label",{className:["nome","indirizzo","note"].includes(k)?"wide":""},label(k,corpo)+(k==="nome"?" (obbligatorio)":""),i));
    }
    const extra=el("div",{className:"wide extra"}),more=el("button",{type:"button",className:"secondary",textContent:"Aggiungi un altro dato"});
    const row=(x={})=>{const a=el("input",{value:x.voce||"",placeholder:"Voce, es. Fax",maxLength:60}),b=el("input",{value:x.valore||"",placeholder:"Valore",maxLength:300}),c=el("button",{type:"button",className:"icon",textContent:"✕"}),r=el("div",{},a,b,c);
      a.setAttribute("aria-label","Nome del dato");b.setAttribute("aria-label","Valore del dato");c.setAttribute("aria-label","Togli questo dato");c.onclick=()=>{r.remove();more.hidden=false;};extra.append(r);more.hidden=extra.children.length>=15;return a;};
    (d?.altri||[]).forEach(row);more.onclick=()=>row().focus();
    const ok=el("button",{className:"primary",textContent:"Salva"}),no=el("button",{type:"button",className:"secondary",textContent:"Annulla"});
    form.append(extra,el("div",{className:"wide"},more),el("div",{className:"wide"},msg,el("div",{className:"row end"},no,ok)));
    const x=el("button",{type:"button",className:"icon",textContent:"✕"});x.setAttribute("aria-label","Chiudi");
    m.append(el("header",{},el("h2",{textContent:title}),x),el("div",{className:"modal-body"},form));
    let dirty=false;form.oninput=()=>dirty=true;const quit=()=>{if(!dirty||confirm("Chiudere senza salvare le modifiche?"))m.close();};
    x.onclick=no.onclick=quit;m.oncancel=e=>{e.preventDefault();quit();};m.onclose=()=>m.remove();
    form.onsubmit=async e=>{
      e.preventDefault();const v={};for(const k in inp)v[k]=inp[k].value.trim();
      v.partita_iva=v.partita_iva.replace(/\s/g,"").replace(/^IT/i,"");v.codice_fiscale=v.codice_fiscale.replace(/\s/g,"").toUpperCase();
      v.altri=[...extra.children].map(r=>({voce:r.children[0].value.trim(),valore:r.children[1].value.trim()}));
      const bad=(k,t)=>{msg.textContent=t;inp[k]?.focus();};
      if(!v.nome)return bad("nome","Inserisci il nome.");
      for(const k of["email","pec"])if(v[k]&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v[k]))return bad(k,(k==="pec"?"La PEC":"L'e-mail")+" non è scritta correttamente.");
      if(v.partita_iva&&!iva(v.partita_iva))return bad("partita_iva","La partita IVA non è valida: controlla le 11 cifre.");
      if(v.codice_fiscale&&!/^(\d{11}|[A-Z0-9]{16})$/.test(v.codice_fiscale))return bad("codice_fiscale","Il codice fiscale deve avere 11 cifre o 16 caratteri.");
      if(v.altri.some(a=>!a.voce!==!a.valore))return bad("","Negli altri dati compila sia la voce sia il valore.");
      ok.disabled=true;msg.textContent="Salvataggio…";
      try{await save(v);m.close();}catch(err){msg.textContent="Non salvato: "+(err.message||"errore");ok.disabled=false;}
    };
    document.body.append(m);m.showModal();
  }
  return{view,edit};
})();
