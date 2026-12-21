/* Moduli PDF: preparazione dei campi, compilazione con i dati del Corpo, firma sullo schermo, copia e condivisione. */
window.VVFForms=(()=>{
  const el=(t,x={},...k)=>{const e=Object.assign(document.createElement(t),x);e.append(...k);return e;};
  const V=new URL("./assets/vendor/",document.baseURI).href;
  // Campi compilati da soli con i dati registrati in Gestione.
  const AUTO={"corpo.nome":"Nome del Corpo","corpo.indirizzo":"Indirizzo del Corpo","corpo.telefono":"Telefono del Corpo","corpo.email":"E-mail del Corpo","corpo.pec":"PEC del Corpo","corpo.partita_iva":"Partita IVA del Corpo","corpo.codice_fiscale":"Codice fiscale del Corpo","comandante":"Nome del Comandante","comandante.telefono":"Telefono del Comandante","distretto.nome":"Nome del Distretto","oggi":"Data di oggi","ora":"Ora attuale"};
  const HAND={testo:"Testo da scrivere",data:"Data da scegliere",check:"Casella da barrare",firma:"Firma"};
  const SIZE={check:[.025,.018],firma:[.32,.06],data:[.16,.02],oggi:[.16,.02],ora:[.1,.02]};
  const K=window.VVFStore;let sb,me,libs;
  const must=({data,error})=>{if(error)throw error;return data;},toast=t=>window.VVFChat.toast(t);
  const script=s=>new Promise((ok,no)=>document.head.append(el("script",{src:s,onload:ok,onerror:()=>no(new Error("Componente PDF non caricato: controlla la connessione."))})));
  const load=()=>libs||=(async()=>{const [p]=await Promise.all([import(V+"pdf.js"),window.PDFLib||script(V+"pdf-lib.min.js")]);p.GlobalWorkerOptions.workerSrc=V+"pdf.worker.js";return p;})().catch(e=>{libs=null;throw e;});
  const openPdf=async bytes=>{const p=await load();return p.getDocument({data:bytes.slice(0),isEvalSupported:false,standardFontDataUrl:V+"fonts/"}).promise;};
  const raw=async b=>new Uint8Array(await b.arrayBuffer()),fetchDoc=async d=>raw(await window.VVFDocs.blob(d));

  /* ---- finestra a tutto schermo ---- */
  function full(title,guard){
    const d=el("dialog",{className:"pdfbox"}),x=el("button",{type:"button",className:"icon",textContent:"✕"}),body=el("div",{className:"pdfbody"}),bar=el("footer"),h=el("h2",{textContent:title});
    x.setAttribute("aria-label","Chiudi");const quit=()=>{if(!guard()||confirm("Chiudere? Quello che non hai salvato andrà perso."))d.close();};
    x.onclick=quit;d.oncancel=e=>{e.preventDefault();quit();};d.onclose=()=>d.remove();d.append(el("header",{},h,x),body,bar);document.body.append(d);d.showModal();return{d,body,bar,h};
  }
  async function pages(doc,into){
    const out=[];into.replaceChildren();
    for(let n=1;n<=doc.numPages;n++){
      const pg=await doc.getPage(n),v=pg.getViewport({scale:1}),k=Math.min(2.2,Math.max(1.4,900/v.width)),vp=pg.getViewport({scale:k}),c=el("canvas",{width:Math.round(vp.width),height:Math.round(vp.height)}),w=el("div",{className:"pdfpage"},c);
      into.append(w);await pg.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;out.push({w,pg,v});
    }
    return out;
  }

  /* ---- preparazione del modulo (Ispettore, Vice, Amministratore) ---- */
  const guess=s=>{s=s.toLowerCase();const r=[[/partita|p\.? ?iva|piva/,"corpo.partita_iva"],[/proprietar|richiedent|committent|cognome|nato|residen/,null],[/pec/,"corpo.pec"],[/comandante/,"comandante"],[/distretto|unione/,"distretto.nome"],[/corpo|caserma/,/indirizzo|sede/.test(s)?"corpo.indirizzo":/tel/.test(s)?"corpo.telefono":/mail/.test(s)?"corpo.email":/fiscale/.test(s)?"corpo.codice_fiscale":"corpo.nome"]].find(([k])=>k.test(s));return r?.[1]||null;};
  const embedded=bytes=>{const m=new TextDecoder("latin1").decode(bytes).match(/\/VVFCampi\s*\(([A-Za-z0-9+/=]+)\)/);if(!m)return[];try{const c=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]),c=>c.charCodeAt(0))));return Array.isArray(c)?c:[];}catch{return[];}};
  async function adopt(path,file){const c=embedded(new Uint8Array(await file.arrayBuffer()));if(!c.length)return false;must(await sb.rpc("save_campi",{p_path:path,p_campi:c}));return true;}
  async function importFields(pp){
    const out=[];
    for(let i=0;i<pp.length;i++)for(const a of await pp[i].pg.getAnnotations()){
      if(a.subtype!=="Widget"||a.hidden||a.pushButton)continue;const q=pp[i].v.convertToViewportRectangle(a.rect),W=pp[i].v.width,H=pp[i].v.height,l=(a.alternativeText||a.fieldName||"Campo").replace(/[_.]+/g," ").trim().slice(0,80);
      const t=a.fieldType==="Sig"||/firma/i.test(l)?"firma":a.checkBox||a.radioButton?"check":guess(l)||(/^data\b/i.test(l)?"data":"testo");
      out.push({t,l:AUTO[t]||l,p:i,x:Math.min(q[0],q[2])/W,y:Math.min(q[1],q[3])/H,w:Math.abs(q[2]-q[0])/W,h:Math.abs(q[3]-q[1])/H});
    }
    return out;
  }
  async function prepare(doc){
    let dirty=false,adding=null,campi=[];const ui=full("Prepara modulo",()=>dirty);ui.body.textContent="Apertura del PDF…";
    let pp;try{const [bytes,row]=await Promise.all([fetchDoc(doc),sb.from("documenti_file").select("campi").eq("path",doc.path).maybeSingle()]);const pdf=await openPdf(bytes);await testEdit(bytes);
      const holder=el("div",{className:"pdfpages"});ui.body.replaceChildren(holder);pp=await pages(pdf,holder);campi=structuredClone(row.data?.campi||[]);
      if(!campi.length){campi=embedded(bytes);if(!campi.length)campi=await importFields(pp);if(campi.length){dirty=true;toast(`Trovati ${campi.length} campi nel PDF: controllali e salva.`);}}
    }catch(e){ui.body.textContent="Non riesco ad aprire questo PDF: "+why(e);return;}
    const tip=el("p",{className:"pdftip"}),pick=el("select"),add=el("button",{type:"button",className:"secondary",textContent:"Aggiungi campo"}),save=el("button",{type:"button",className:"primary",textContent:"Salva modulo"});
    pick.setAttribute("aria-label","Tipo di campo");pick.append(el("optgroup",{label:"Da compilare a mano"},...Object.entries(HAND).map(([value,textContent])=>el("option",{value,textContent}))),el("optgroup",{label:"Compilati dall'app"},...Object.entries(AUTO).map(([value,textContent])=>el("option",{value,textContent}))));
    const help=()=>{tip.textContent=adding?"Ora tocca il foglio sulla riga, dove deve iniziare la scritta.":"Scegli il tipo e premi «Aggiungi campo». Trascina un campo per spostarlo, dall'angolo per ingrandirlo, toccalo per rinominarlo o toglierlo.";ui.d.classList.toggle("adding",!!adding);};
    ui.bar.append(tip,el("div",{className:"row"},pick,add,save));help();
    const place=(e,f)=>Object.assign(e.style,{left:f.x*100+"%",top:f.y*100+"%",width:f.w*100+"%",height:f.h*100+"%"});
    function draw(){
      pp.forEach(({w})=>w.querySelectorAll(".campo").forEach(x=>x.remove()));
      campi.forEach(f=>{if(!pp[f.p])return;const g=el("i"),b=el("div",{className:"campo "+(AUTO[f.t]?"auto":f.t),tabIndex:0},el("span",{textContent:f.l}),g);b.setAttribute("role","button");b.setAttribute("aria-label","Campo "+f.l);place(b,f);pp[f.p].w.append(b);
        b.onkeydown=e=>{if(e.key==="Enter")props(f);};
        b.onpointerdown=e=>{e.preventDefault();e.stopPropagation();const r=pp[f.p].w.getBoundingClientRect(),o={...f},size=e.target===g;let moved=false;b.setPointerCapture(e.pointerId);
          b.onpointermove=m=>{const dx=(m.clientX-e.clientX)/r.width,dy=(m.clientY-e.clientY)/r.height;if(!moved&&Math.hypot(m.clientX-e.clientX,m.clientY-e.clientY)<6)return;moved=dirty=true;
            if(size){f.w=Math.min(1-f.x,Math.max(.015,o.w+dx));f.h=Math.min(1-f.y,Math.max(.01,o.h+dy));}else{f.x=Math.min(1-f.w,Math.max(0,o.x+dx));f.y=Math.min(1-f.h,Math.max(0,o.y+dy));}place(b,f);};
          b.onpointerup=b.onpointercancel=()=>{b.onpointermove=b.onpointerup=b.onpointercancel=null;if(!moved)props(f);};};});
    }
    function props(f){
      const m=el("dialog",{className:"modal"}),l=el("input",{value:f.l,maxLength:80}),s=pick.cloneNode(true),r=el("input",{type:"checkbox",checked:!!f.r}),ok=el("button",{className:"primary",textContent:"Fatto"}),del=el("button",{type:"button",className:"danger",textContent:"Togli campo"});s.value=f.t;
      const la=el("label",{},"Nome del campo, come lo leggerà il Comandante",l),rq=el("label",{className:"check"},r," Obbligatorio"),sync=()=>{la.hidden=!!AUTO[s.value];rq.hidden=!!AUTO[s.value]||s.value==="check";};s.onchange=sync;sync();
      const form=el("form",{},el("label",{},"Tipo",s),la,rq,el("div",{className:"row end"},del,ok));
      form.onsubmit=e=>{e.preventDefault();f.t=s.value;f.l=AUTO[f.t]||l.value.trim()||HAND[f.t];f.r=r.checked&&!AUTO[f.t]&&f.t!=="check";dirty=true;m.close();draw();};del.onclick=()=>{campi.splice(campi.indexOf(f),1);dirty=true;m.close();draw();};
      m.onclose=()=>m.remove();m.append(el("header",{},el("h2",{textContent:"Campo"})),el("div",{className:"modal-body"},form));document.body.append(m);m.showModal();if(!AUTO[f.t])l.select();
    }
    add.onclick=()=>{adding=adding?null:pick.value;add.textContent=adding?"Annulla":"Aggiungi campo";help();};
    pp.forEach(({w},p)=>w.onclick=e=>{if(!adding||e.target.closest(".campo"))return;const r=w.getBoundingClientRect(),[W,H]=SIZE[adding]||[.34,.02],t=adding,f={t,l:AUTO[t]||HAND[t],p,w:W,h:H,x:Math.min(1-W,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.min(1-H,Math.max(0,(e.clientY-r.top)/r.height-(t==="check"?H/2:H)))};
      campi.push(f);dirty=true;adding=null;add.textContent="Aggiungi campo";help();draw();if(!AUTO[t])props(f);});
    save.onclick=async()=>{save.disabled=true;try{must(await sb.rpc("save_campi",{p_path:doc.path,p_campi:campi}));dirty=false;ui.d.close();toast(campi.length?"Modulo pronto: ora si può compilare.":"Campi tolti.");window.VVFDocs.load();}catch(e){toast("Non salvato: "+e.message);save.disabled=false;}};
    draw();
  }
  const why=e=>/encrypt|password/i.test(e?.message||e?.name||"")?"è protetto da password. Serve una copia senza protezione.":e?.message||"file non leggibile";
  const testEdit=bytes=>PDFLib.PDFDocument.load(bytes);

  /* ---- scrittura nel PDF ---- */
  async function build(bytes,campi,val,title){
    const {PDFDocument,StandardFonts,rgb,degrees}=PDFLib,pdf=await PDFDocument.load(bytes),font=await pdf.embedFont(StandardFonts.Helvetica),ink=rgb(.05,.1,.35),known=new Set(font.getCharacterSet()),imgs=new Map();
    try{const f=pdf.getForm();if(f.getFields().length)f.flatten();}catch{try{pdf.catalog.delete(PDFLib.PDFName.of("AcroForm"));}catch{}}
    const clean=s=>[...s.normalize("NFC").replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"')].map(c=>c==="\n"||known.has(c.codePointAt(0))?c:(c.normalize("NFD")[0]||"?")).map(c=>c==="\n"||known.has(c.codePointAt(0))?c:"?").join("");
    const wrap=(s,fs,w)=>s.split("\n").flatMap(line=>{const out=[];let cur="";for(const word of line.split(" ")){const t=cur?cur+" "+word:word;if(cur&&font.widthOfTextAtSize(t,fs)>w){out.push(cur);cur=word;}else cur=t;}return[...out,cur];});
    // testo lungo distribuito sulle righe del modulo, rimpicciolito finche' ci sta
    const rows=(pg,f,s,x,y,w,h,at,rotate)=>{
      const rs=f.rs.map(([a,b,c,d])=>({x:x+a*w,y:y+b*h,w:c*w,h:d*h})),words=s.split(/\s+/);let fs=Math.min(11,rs[0].h*.82),out;
      for(;;fs-=.25){out=rs.map(()=>"");let i=0;for(const t of words){while(i<rs.length-1&&out[i]&&font.widthOfTextAtSize(out[i]+" "+t,fs)>rs[i].w-4)i++;out[i]+=(out[i]?" ":"")+t;}if(fs<=4||rs.every((q,j)=>font.widthOfTextAtSize(out[j],fs)<=q.w-4))break;}
      rs.forEach((q,j)=>out[j]&&pg.drawText(out[j],{...at(q.x+2,q.y+q.h/2+fs*.35),size:fs,font,color:ink,rotate}));
    };
    const list=pdf.getPages();
    for(const f of campi){
      const v=val(f),pg=list[f.p];if(!pg||v==null||v===""||v===false)continue;
      const b=pg.getCropBox(),R=((pg.getRotation().angle%360)+360)%360,side=R%180!==0,W=side?b.height:b.width,H=side?b.width:b.height,x=f.x*W,y=f.y*H,w=f.w*W,h=f.h*H;
      // dal foglio come si vede alle coordinate interne del PDF, anche se la pagina e' ruotata
      const at=(a,c)=>R===90?{x:b.x+c,y:b.y+a}:R===180?{x:b.x+b.width-a,y:b.y+c}:R===270?{x:b.x+b.width-c,y:b.y+b.height-a}:{x:b.x+a,y:b.y+b.height-c},rotate=degrees(R);
      if(f.t==="firma"){if(!imgs.has(v))imgs.set(v,await pdf.embedPng(v));const i=imgs.get(v),k=Math.min(w/i.width,h/i.height),iw=i.width*k,ih=i.height*k;pg.drawImage(i,{...at(x+(w-iw)/2,y+h-(h-ih)/2),width:iw,height:ih,rotate});continue;}
      if(f.t==="check"){const fs=Math.min(h*1.1,w*1.3,16),tw=font.widthOfTextAtSize("X",fs);pg.drawText("X",{...at(x+(w-tw)/2,y+h/2+fs*.36),size:fs,font,color:ink,rotate});continue;}
      const s=clean((f.pre||"")+String(v));if(f.rs){rows(pg,f,s,x,y,w,h,at,rotate);continue;}let fs=Math.min(f.s||11,h*.82),lines=[s];
      if((h>26&&!f.s)||s.includes("\n")||f.wr){fs=f.s||11;for(;;fs-=.5){lines=wrap(s,fs,w-4);if(fs<=5||(lines.length*fs*1.18<=h&&lines.every(l=>font.widthOfTextAtSize(l,fs)<=w-4)))break;}}
      else while(fs>5&&font.widthOfTextAtSize(s,fs)>w-3)fs-=.25;
      const top=lines.length>1||(h>26&&!f.s)?y+fs:y+h/2+fs*.35;lines.forEach((l,i)=>pg.drawText(l,{...at(f.a==="c"?x+(w-font.widthOfTextAtSize(l,fs))/2:x+2,top+i*fs*1.18),size:fs,font,color:ink,rotate}));
    }
    pdf.setTitle(title);pdf.setProducer("Ispettore - Comunicazioni VVF");return pdf.save();
  }

  /* ---- firma ---- */
  const sign=label=>new Promise(res=>{
    const m=el("dialog",{className:"modal signbox"}),c=el("canvas",{width:1400,height:560}),x=c.getContext("2d"),ok=el("button",{type:"button",className:"primary",textContent:"Usa questa firma",disabled:true}),re=el("button",{type:"button",className:"secondary",textContent:"Cancella"}),no=el("button",{type:"button",className:"secondary",textContent:"Annulla"});
    c.setAttribute("aria-label","Area per la firma");x.lineWidth=7;x.lineCap=x.lineJoin="round";x.strokeStyle="#10205c";let last=null,b=[1e9,1e9,0,0],out=null;
    const pt=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height];};
    const line=p=>{x.beginPath();x.moveTo(...last);x.lineTo(...p);x.stroke();last=p;b=[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])];};
    c.onpointerdown=e=>{e.preventDefault();c.setPointerCapture(e.pointerId);last=pt(e);line([last[0]+.1,last[1]]);ok.disabled=false;};c.onpointermove=e=>{if(last)(e.getCoalescedEvents?.()||[e]).forEach(q=>line(pt(q)));};c.onpointerup=c.onpointercancel=()=>last=null;
    re.onclick=()=>{x.clearRect(0,0,c.width,c.height);b=[1e9,1e9,0,0];ok.disabled=true;};no.onclick=()=>m.close();
    ok.onclick=()=>{const p=12,l=Math.max(0,b[0]-p),t=Math.max(0,b[1]-p),w=Math.min(c.width,b[2]+p)-l,h=Math.min(c.height,b[3]+p)-t,k=el("canvas",{width:Math.ceil(w),height:Math.ceil(h)});k.getContext("2d").drawImage(c,l,t,w,h,0,0,w,h);out=k.toDataURL("image/png");m.close();};
    m.onclose=()=>{m.remove();res(out);};m.append(el("header",{},el("h2",{textContent:label})),el("div",{className:"modal-body"},el("p",{textContent:"Firma qui sotto con il dito."}),c,el("div",{className:"row end"},no,re,ok)));document.body.append(m);m.showModal();
  });

  /* ---- compilazione ---- */
  const LONG=f=>f.h>.034;
  async function compile(doc){
    let dirty=false;const ui=full(doc.titolo.replace(/\.pdf$/i,""),()=>dirty);ui.body.textContent="Preparazione del modulo…";
    let bytes,campi,corpi;
    try{const saved=()=>{const s=window.VVFDocs.saved();if(!s.campi[doc.path])throw new Error("ora non c'è connessione e questo modulo non è stato scaricato.");return[s.campi[doc.path],s.corpi];};
      const info=async()=>{if(K.off())return saved();try{const [a,b]=await Promise.all([sb.from("documenti_file").select("campi").eq("path",doc.path).single(),sb.rpc("dati_per_modulo")]);return[must(a).campi||[],must(b)];}catch(e){if(K.net(e))return saved();throw e;}};
      const r=await Promise.all([fetchDoc(doc),info(),load()]);bytes=r[0];[campi,corpi]=r[1];}
    catch(e){ui.body.textContent="Modulo non disponibile: "+why(e);return;}
    const key=f=>AUTO[f.t]?f.t:f.t+"|"+f.l,vals=new Map(),uniq=[...new Map([...campi].sort((a,b)=>a.p-b.p||(Math.abs(a.y-b.y)>.012?a.y-b.y:a.x-b.x)).map(f=>[key(f),f])).entries()];
    const now=new Date(),D=d=>d.toLocaleDateString("it-IT",{day:"2-digit",month:"2-digit",year:"numeric"});let corpo=corpi.length===1||!["ispettore","vice_ispettore","amministratore"].includes(me.role)?corpi[0]:null;
    const fill=t=>t==="oggi"?D(now):t==="ora"?now.toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"}):!corpo?(t==="distretto.nome"?corpi[0]?.distretto?.nome:""):t==="corpo.nome"?corpo.nome:t==="comandante"?corpo.comandante:t==="comandante.telefono"?corpo.dati.telefono_comandante||corpo.cellulare:t==="distretto.nome"?corpo.distretto?.nome:corpo.dati[t.split(".")[1]];
    const form=el("form",{className:"fillform",noValidate:true}),autoBox=el("section",{className:"box"}),handBox=el("section",{className:"box"},el("h3",{textContent:"Dati da inserire"})),signBox=el("section",{className:"box"},el("h3",{textContent:"Firma"})),msg=el("p",{className:"status"});msg.setAttribute("role","alert");const inputs=new Map();
    function autos(){
      const list=uniq.filter(([,f])=>AUTO[f.t]);autoBox.replaceChildren(el("h3",{textContent:"Compilati dall'app"}));
      if(corpi.length>1){const s=el("select",{},el("option",{value:"",textContent:"Scegli il Corpo…"}),...corpi.map(c=>el("option",{value:c.corpo_id,textContent:c.nome,selected:c===corpo})));s.onchange=()=>{corpo=corpi.find(c=>c.corpo_id===s.value)||null;autos();};autoBox.append(el("label",{},"Corpo",s));}
      else if(!corpi.length)autoBox.append(el("p",{className:"warn",textContent:"Non sei assegnato a un Corpo: chiedi all'Ispettore, oppure scrivi i dati a mano."}));
      list.forEach(([k,f])=>{const v=fill(f.t)||"",i=el("input",{value:v,maxLength:250});vals.set(k,v);i.oninput=()=>{vals.set(k,i.value);dirty=true;};const l=el("label",{},f.l,i);if(!v&&corpo)l.append(el("small",{className:"warn",textContent:"Manca nella scheda del Corpo"}));autoBox.append(l);});
      autoBox.hidden=!list.length&&corpi.length<2;
    }
    autos();
    let group="";uniq.filter(([,f])=>!AUTO[f.t]).forEach(([k,f])=>{
      if(f.g&&f.g!==group&&f.t!=="firma")handBox.append(el("h4",{textContent:group=f.g}));
      if(f.t==="firma"){const b=el("button",{type:"button",className:"signhere",textContent:"Tocca per firmare"});b.onclick=async()=>{const s=await sign(f.l);if(!s)return;vals.set(k,s);dirty=true;b.replaceChildren(el("img",{src:s,alt:"Firma inserita"}));};inputs.set(k,b);signBox.append(el("label",{},f.l+(f.r?" *":"")),b);return;}
      let i;if(f.t==="check"){i=el("input",{type:"checkbox"});i.onchange=()=>{vals.set(k,i.checked);dirty=true;};handBox.append(el("label",{className:"check"},i," "+f.l));}
      else{i=f.t==="data"?el("input",{type:"date"}):LONG(f)?el("textarea",{rows:3,maxLength:2000}):el("input",{maxLength:250});if(f.m)i.maxLength=f.m;if(f.v&&f.t==="testo"){i.value=f.v;vals.set(k,f.v);}i.autocomplete="off";i.oninput=()=>{vals.set(k,f.t==="data"?(i.value?D(new Date(i.value+"T12:00")):""):i.value.trim());dirty=true;};handBox.append(el("label",{},f.l+(f.r?" *":""),i));}
      inputs.set(k,i);
    });
    form.oninput=()=>msg.textContent="";handBox.hidden=handBox.children.length<2;signBox.hidden=signBox.children.length<2;form.append(autoBox,handBox,signBox,msg);
    const next=el("button",{type:"submit",className:"primary",textContent:"Anteprima"});form.id="fillform";next.setAttribute("form","fillform");
    const step1=()=>{ui.body.replaceChildren(form);ui.bar.replaceChildren(el("div",{className:"row end"},next));next.disabled=false;};step1();
    form.onsubmit=async e=>{
      e.preventDefault();msg.textContent="";if(corpi.length>1&&!corpo&&uniq.some(([,f])=>/^corpo|^comandante/.test(f.t))){msg.textContent="Scegli il Corpo.";autoBox.querySelector("select").focus();return;}
      const miss=uniq.find(([k,f])=>f.r&&!vals.get(k));if(miss){msg.textContent="Manca: "+miss[1].l;inputs.get(miss[0])?.focus();return;}
      next.disabled=true;const title=`${doc.titolo.replace(/\.pdf$/i,"")} - ${corpo?.nome?corpo.nome+" - ":""}${D(now).replace(/\//g,"-")}`;
      try{const out=await build(bytes,campi,f=>vals.get(key(f)),title),holder=el("div",{className:"pdfpages"}),top=ui.body.scrollTop;ui.body.replaceChildren(holder);ui.body.scrollTop=0;await pages(await openPdf(out),holder);
        const back=el("button",{type:"button",className:"secondary",textContent:"Correggi"}),ok=el("button",{type:"button",className:"primary",textContent:"Conferma"});back.onclick=()=>{step1();ui.body.scrollTop=top;};
        ok.onclick=()=>{dirty=true;send(new File([out],fileName(title),{type:"application/pdf"}),title);};
        ui.bar.replaceChildren(el("p",{className:"pdftip",textContent:"Controlla bene: dopo la conferma non si può più modificare."}),el("div",{className:"row end"},back,ok));
      }catch(x){step1();msg.textContent="PDF non creato: "+why(x);}
    };
    // Il modulo non resta nell'app: parte dalla posta del Corpo (PEC o normale), sempre con l'Ispettore in copia.
    function send(file,title){
      ui.h.textContent="Invia il modulo";const ad=corpo?.dati||{},box=el("form",{className:"fillform sendform",noValidate:true}),msg=el("p",{className:"status"});msg.setAttribute("role","alert");
      const from=el("section",{className:"box"},el("h3",{textContent:"Da quale casella del Corpo"}));let via=ad.pec?"pec":"mail";
      [["pec","PEC del Corpo",ad.pec],["mail","Mail normale del Corpo",ad.email]].forEach(([v,t,a])=>{const i=el("input",{type:"radio",name:"via",value:v,checked:v===via});i.onchange=()=>{via=v;tip();};from.append(el("label",{className:"check"},i," "+t+(a?" ("+a+")":"")));});
      const to=el("section",{className:"box"},el("h3",{textContent:"Destinatari"})),list=el("div"),saved=()=>{try{return JSON.parse(localStorage.getItem(REC))||[];}catch{return[];}},keep=a=>{try{localStorage.setItem(REC,JSON.stringify(a));}catch{}};
      const extra=[...(ad.altri||[]),...(corpo?.distretto?.altri||[])].filter(x=>MAIL.test(x.valore||"")).map(x=>({a:x.valore.trim(),n:x.voce}));
      const pick=new Set();
      function rows(){
        list.replaceChildren(el("label",{className:"check"},el("input",{type:"checkbox",checked:true,disabled:true})," Ispettore ("+ISP+") — sempre in copia"));
        const all=[...saved(),...extra.filter(x=>!saved().some(y=>y.a===x.a))];
        all.forEach(x=>{const i=el("input",{type:"checkbox",checked:pick.has(x.a)});i.onchange=()=>{i.checked?pick.add(x.a):pick.delete(x.a);tip();};
          const del=el("button",{type:"button",className:"icon",textContent:"✕"});del.setAttribute("aria-label","Togli "+x.a+" dagli indirizzi proposti");del.hidden=!saved().some(y=>y.a===x.a);del.onclick=()=>{keep(saved().filter(y=>y.a!==x.a));pick.delete(x.a);rows();tip();};
          list.append(el("div",{className:"recrow"},el("label",{className:"check"},i," "+(x.n?x.n+": ":"")+x.a),del));});
      }
      const nm=el("input",{placeholder:"Chi è, es. Comune di Ledro",maxLength:60}),ad2=el("input",{type:"email",placeholder:"indirizzo@esempio.it",maxLength:120,autocomplete:"off"}),add=el("button",{type:"button",className:"secondary",textContent:"Aggiungi"});
      nm.setAttribute("aria-label","Nome del destinatario");ad2.setAttribute("aria-label","Indirizzo e-mail");
      add.onclick=()=>{const a=ad2.value.trim().toLowerCase();if(!MAIL.test(a)){msg.textContent="L'indirizzo non è scritto correttamente.";ad2.focus();return;}
        if(a!==ISP){keep([...saved().filter(y=>y.a!==a),{a,n:nm.value.trim()}]);pick.add(a);}nm.value=ad2.value="";msg.textContent="";rows();tip();};
      to.append(list,el("h4",{textContent:"Altro indirizzo (Comune, VVF Trento…)"}),el("div",{className:"recadd"},nm,ad2,add),el("small",{className:"muted",textContent:"Gli indirizzi aggiunti restano proposti su questo telefono per le prossime volte."}));
      const how=el("p",{className:"pdftip"});
      function tip(){const n=1+pick.size;how.textContent=`Il modulo non resta nell'app. «Invia»: scegli l'app della ${via==="pec"?"PEC":"posta"} del Corpo, il PDF è già allegato; i ${n} indirizzi vengono copiati, da incollare nel campo «A».`;}
      rows();tip();box.append(from,to,msg);ui.body.replaceChildren(box);ui.body.scrollTop=0;
      const go=el("button",{type:"button",className:"primary",textContent:"Invia"}),dl=el("button",{type:"button",className:"secondary",textContent:"Scarica"}),close=el("button",{type:"button",className:"secondary",textContent:"Chiudi"});
      const rec=()=>[ISP,...pick].join(", "),subject=title,body=`In allegato il modulo «${title}».\n\n${corpo?.comandante||me.display_name||""}${corpo?.nome?"\n"+corpo.nome:""}`;
      dl.onclick=()=>{const u=URL.createObjectURL(file);el("a",{href:u,download:file.name}).click();setTimeout(()=>URL.revokeObjectURL(u),6e4);};
      close.onclick=()=>ui.d.close();
      go.onclick=async()=>{
        if(ad2.value.trim()){add.onclick();if(msg.textContent)return;}
        const r=rec();
        if(navigator.canShare?.({files:[file]})){
          let copied=false;try{await navigator.clipboard.writeText(r);copied=true;}catch{}
          try{await navigator.share({files:[file],title:subject,text:body});dirty=false;sent(copied,r);}catch(e){if(e.name!=="AbortError")msg.textContent="Invio non riuscito: premi «Scarica» e allega il file a mano.";}
        }else{dl.onclick();location.href="mailto:"+encodeURIComponent(ISP)+"?"+(pick.size?"cc="+encodeURIComponent([...pick].join(","))+"&":"")+"subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body+"\n\n(Allega il file appena scaricato: "+file.name+")");dirty=false;sent(true,r,true);}
      };
      function sent(copied,r,pc){msg.textContent="";how.textContent=pc?"Si è aperta la posta con i destinatari già scritti: allega il PDF appena scaricato e invia.":copied?"Indirizzi copiati: "+r+". Nella mail tieni premuto il campo «A» e scegli «Incolla», poi invia.":"Scrivi nella mail questi indirizzi: "+r;
        go.textContent="Invia di nuovo";ui.h.textContent="Modulo pronto";}
      ui.bar.replaceChildren(how,el("div",{className:"row end"},close,dl,go));
    }
  }
  const ISP="ispettore@distrettoriva.it",REC="vvf-destinatari",MAIL=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const fileName=t=>t.replace(/[^\p{L}\p{N} ._-]/gu,"").slice(0,120)+".pdf";
  function shareButtons(file,label="Invia"){
    const dl=el("button",{type:"button",className:"secondary",textContent:"Scarica"});dl.onclick=()=>{const u=URL.createObjectURL(file);el("a",{href:u,download:file.name}).click();setTimeout(()=>URL.revokeObjectURL(u),6e4);};
    if(!navigator.canShare?.({files:[file]})){dl.className="primary";return[dl];}
    const s=el("button",{type:"button",className:"primary",textContent:label});s.onclick=()=>navigator.share({files:[file],title:file.name}).catch(e=>e.name!=="AbortError"&&toast("Invio non riuscito: scarica il file e allegalo a mano."));return[dl,s];
  }

  /* ---- lettura nell'app: si disegnano solo le pagine vicine, anche nei documenti lunghi ---- */
  async function reader(doc,body){
    const into=el("div",{className:"pdfpages"}),first=(await doc.getPage(1)).getViewport({scale:1}),map=new Map();let zoom=1;body.replaceChildren(into);
    const base=()=>Math.min(900,body.clientWidth-32),fit=()=>{into.classList.toggle("zoomed",zoom>1);for(const w of map.keys())w.style.width=base()*zoom+"px";};
    async function paint(it){
      if(it.busy||!it.on||it.z===zoom)return;it.busy=true;const z=zoom;
      try{const pg=await doc.getPage(it.n),v=pg.getViewport({scale:1}),k=Math.min(2600,base()*z*Math.min(3,devicePixelRatio||1))/v.width,vp=pg.getViewport({scale:k}),c=el("canvas",{width:Math.round(vp.width),height:Math.round(vp.height)});it.w.style.aspectRatio=v.width+"/"+v.height;
        await pg.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;if(it.on){it.w.replaceChildren(c);it.z=z;}pg.cleanup();}catch{it.z=z;}
      it.busy=false;if(it.on&&it.z!==zoom)paint(it);
    }
    const io=new IntersectionObserver(l=>l.forEach(e=>{const it=map.get(e.target);it.on=e.isIntersecting;if(it.on)paint(it);else{it.w.replaceChildren();it.z=0;}}),{root:body,rootMargin:"100% 0px"});
    for(let n=1;n<=doc.numPages;n++){const w=el("div",{className:"pdfpage"});w.style.aspectRatio=first.width+"/"+first.height;w.setAttribute("aria-label","Pagina "+n);map.set(w,{w,n,z:0});into.append(w);}
    fit();map.forEach((_,w)=>io.observe(w));
    const b=(t,l,f)=>{const x=el("button",{type:"button",className:"secondary zoom",textContent:t});x.setAttribute("aria-label",l);x.onclick=()=>{const p=(body.scrollTop+body.clientHeight/2)/body.scrollHeight;zoom=Math.min(4,Math.max(1,f(zoom)));fit();body.scrollTop=p*body.scrollHeight-body.clientHeight/2;map.forEach(paint);};return x;};
    return[b("−","Rimpicciolisci",z=>z/1.5),b("+","Ingrandisci",z=>z*1.5)];
  }
  // Word ed Excel della Federazione: si mostra la versione PDF gia' convertita, il file originale resta quello da inviare.
  const READY=new Set(["elenco-moduli-per-denuncia-infortunio","fcv201-delibera-direttivo-assunzione-nuovo-aspirante-vigile","fcv202-richiesta-trasferimento-e-o-deroga-residenza","fcv203-collaborazione-vigile-tra-corpi","fcv204-nomina-nuovo-direttivo","fcv205-delibera-direttivo-assunzione-allievo","fcv206-autocertificazione-qualita-legale-rappresentante","fcv207-liberatoria-per-immagini-e-riprese-allievi","fcv208-domanda-assunzione-allievi","fcv209-nomina-membri-onorari","fcv401-ricevuta-per-erogazioni-liberali","fcv402-avviso-di-potenziale-pericolo","fcv403-nota-spese-per-servizi-tecnici-a-pagamento","fcv608-b8-proposta-riparto-budget-distrettuale","mod-1-denuncia-di-infortunio","mod-2-certificato-medico-curante","mod-3-certificato-di-prosecuzione-malattia","mod-4-certificato-medico-definitivo","mod-5-elenco-delle-spese-sostenute","mod-6-dichiarazione-dati-personali-e-privacy"]);
  const ready=p=>{const m=p.match(/^federazione\/(.+)\.(docx?|xlsx?)$/);return m&&READY.has(m[1])?new URL("./assets/anteprime/"+m[1]+".pdf",document.baseURI).href:null;};
  async function word(b,body){
    if(!window.JSZip)await script(V+"jszip.min.js");if(!window.docx)await script(V+"docx-preview.min.js");
    const box=el("div",{className:"wordview"});body.replaceChildren(box);let k=1;
    await window.docx.renderAsync(b,box,box,{renderAltChunks:false,ignoreLastRenderedPageBreak:false,useBase64URL:true});
    box.querySelectorAll("iframe,script,object,embed").forEach(x=>x.remove());box.querySelectorAll("a[href]").forEach(a=>{if(/^(https?:|mailto:|tel:)/i.test(a.getAttribute("href"))){a.target="_blank";a.rel="noopener noreferrer";}else a.removeAttribute("href");});
    const w=Math.max(400,...[...box.querySelectorAll("section")].map(x=>x.offsetWidth)),fit=()=>box.style.zoom=Math.min(1,(body.clientWidth-24)/w)*k;fit();
    const z=(t,l,f)=>{const x=el("button",{type:"button",className:"secondary zoom",textContent:t});x.setAttribute("aria-label",l);x.onclick=()=>{k=Math.min(5,Math.max(1,f(k)));fit();};return x;};
    return[z("−","Rimpicciolisci",v=>v/1.5),z("+","Ingrandisci",v=>v*1.5)];
  }
  async function view(d,given){
    const ui=full(d.titolo.replace(/\.[a-z0-9]{3,4}$/i,""),()=>false),bar=el("div",{className:"row end"});ui.body.textContent="Apertura…";let file;
    try{
      const b=given||await window.VVFDocs.blob(d),ext=(d.path.match(/\.([a-z0-9]+)$/i)||["",""])[1].toLowerCase();file=new File([b],fileName(d.titolo.replace(/\.[a-z0-9]{3,4}$/i,"")).replace(/pdf$/,ext||"pdf"),{type:b.type});ui.bar.append(bar);
      if(ext==="pdf"){const p=await openPdf(await raw(b));bar.append(...await reader(p,ui.body),...shareButtons(file));return;}
      const pdf=ready(d.path);
      if(pdf)try{const q=await fetch(pdf);if(q.ok){bar.append(...await reader(await openPdf(await raw(q)),ui.body),...shareButtons(file,"Apri o invia"));return;}}catch{}
      if(ext==="docx")try{bar.append(...await word(b,ui.body),...shareButtons(file,"Apri o invia"));return;}catch{bar.replaceChildren();}
      const url=URL.createObjectURL(b);ui.d.addEventListener("close",()=>URL.revokeObjectURL(url));
      if(/^(jpe?g|png)$/.test(ext)){ui.body.replaceChildren(el("img",{src:url,alt:d.titolo,className:"docimg"}));bar.append(...shareButtons(file));}
      else if(ext==="mp3"){ui.body.replaceChildren(el("audio",{src:url,controls:true}));bar.append(...shareButtons(file));}
      else{ui.body.replaceChildren(el("p",{textContent:(/^xls/.test(ext)?"I file Excel":"I file Word di vecchio tipo (.doc)")+" non si possono mostrare qui dentro. Aprilo con l'app che usi di solito: il file è già pronto, non serve la rete."}));bar.append(...shareButtons(file,"Apri o invia"));}
    }catch(e){ui.body.textContent="Documento non disponibile: "+why(e);if(file)bar.replaceChildren(...shareButtons(file));}
  }

  /* ---- moduli gia' compilati ---- */
  async function show(m,canDelete){
    const ui=full(m.titolo,()=>false);ui.body.textContent="Apertura…";
    try{if(K.off())throw new Error("serve la connessione.");const b=await raw(must(await sb.storage.from("moduli").download(m.path))),file=new File([b],fileName(m.titolo),{type:"application/pdf"}),doc=await openPdf(b);const bar=el("div",{className:"row end"});
      if(canDelete){const x=el("button",{type:"button",className:"danger",textContent:"Elimina"});x.onclick=async()=>{if(!confirm("Eliminare definitivamente questa copia?"))return;try{must(await sb.storage.from("moduli").remove([m.path]));must(await sb.rpc("delete_modulo",{p_path:m.path}));ui.d.close();window.VVFDocs.load();}catch(e){toast("Non eliminato: "+e.message);}};bar.append(x);}
      bar.append(...await reader(doc,ui.body),...shareButtons(file));ui.bar.append(bar);
    }catch(e){ui.body.textContent="Copia non disponibile: "+why(e);}
  }
  return{adopt,start:(c,p)=>{sb=c;me=p;},prepare,compile,show,view};
})();
