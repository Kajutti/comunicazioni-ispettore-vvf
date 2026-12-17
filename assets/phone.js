/* Telefono con "Sito desktop" attivo: il browser finge uno schermo da computer. Qui si ripristina l'aspetto da telefono. */
(()=>{
  const big=()=>Math.max(screen.width,screen.height),small=()=>Math.min(screen.width,screen.height);
  const rules=[];for(const s of document.styleSheets)try{for(const r of s.cssRules)if(r.media&&/max-width:\s*760px/.test(r.media.mediaText))rules.push([r,r.media.mediaText]);}catch{}
  function fit(){
    // Non ci si fida di quello che il browser dichiara: schermo tattile, alto e stretto = telefono.
    const touch=navigator.maxTouchPoints>0||"ontouchstart" in window,root=document.documentElement;
    const tall=screen.height/screen.width>1.6||innerHeight/innerWidth>1.6,wide=innerWidth>innerHeight&&screen.width>screen.height;
    const fake=touch&&tall&&!wide&&innerWidth>760;
    const z=fake?innerWidth/(small()<600?small():400):1;window.VVFZoom=z;
    rules.forEach(([r,t])=>r.media.mediaText=fake?"all":t);root.classList.toggle("phone",fake);root.style.zoom=fake?z:"";
    root.style.setProperty("--z",z);
  }
  fit();addEventListener("resize",fit);screen.orientation?.addEventListener?.("change",()=>setTimeout(fit,200));
})();
