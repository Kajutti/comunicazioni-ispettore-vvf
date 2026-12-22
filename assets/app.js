(() => {
  const cfg = window.APP_CONFIG || {};
  const configured = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("INSERISCI") && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("INSERISCI");
  const $ = id => document.getElementById(id);
  let sb, profile;
  const say = (id, msg) => { $(id).textContent = msg || ""; };
  const normalizedRole = role => String(role || "").trim().toLowerCase();
  const isManager = role => ["ispettore", "vice_ispettore", "amministratore"].includes(normalizedRole(role));
  let testMode = false;
  const isPublisher = role => ["ispettore", "vice_ispettore"].includes(normalizedRole(role)) || (testMode && normalizedRole(role) === "amministratore");
  const ROLE = {ispettore:"Ispettore",vice_ispettore:"Vice Ispettore",comandante:"Comandante",ispettore_designato:"Ispettore designato",amministratore:"Amministratore tecnico"};
  const isTop = () => ["ispettore","amministratore"].includes(profile?.role);
  let inviteToken = null;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  if (!configured || !window.supabase) { say("loginStatus","Configurazione Supabase da completare in assets/config.js."); return; }
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const lookReady = window.VVFLook.start(sb).catch(() => {});

  // Link di attivazione gia' usato: non e' un vicolo cieco, si entra o si va all'accesso.
  const USED = "vvf-invito-usato";
  async function leaveSetup(message) {
    inviteToken = null;
    history.replaceState(null, "", location.pathname);
    $("passwordSetupView").classList.add("hidden");
    $("loginView").classList.remove("hidden");
    const {data:{session}} = await sb.auth.getSession();
    if (session) await enter(true); else say("loginStatus", message || "");
  }
  const alreadyActive = "Questo link è già stato usato o è scaduto. Se hai già scelto la password, accedi qui con la tua e-mail. Altrimenti chiedi un nuovo link.";

  /* Senza rete: si entra con l'ultimo accesso riuscito e si lavora sui documenti del dispositivo. */
  const OFF="vvf-offline";
  const lastUser=()=>{try{return JSON.parse(localStorage.getItem(OFF));}catch{return null;}};
  function forget(){try{localStorage.removeItem(OFF);}catch{}}
  async function goOffline(){
    const p=lastUser();if(!p)return false;
    profile=p;autoLockMinutes=p.minutes||5;document.body.classList.add("in-app","offline");
    $("loginView").classList.add("hidden");$("appView").classList.remove("hidden");
    $("welcomeTitle").textContent="Ciao"+(p.nome?", "+p.nome.trim().split(/\s+/)[0]:"");$("roleChip").textContent=ROLE[p.role]||"";
    window.VVFSettings.offline(p,t=>lockApp(t,true));
    if(window.VVFSettings.mustLock(p.id,autoLockMinutes))window.VVFSettings.lock();else window.VVFSettings.fresh();
    resetAutoLockTimer();document.querySelector('.tab[data-tab="files"]').click();await loadFiles();window.VVFNav.start();
    let trying=false;const back=async()=>{if(trying||document.querySelector("dialog[open]:not(.lock)"))return;trying=true;if(await window.VVFStore.reachable())location.reload();trying=false;};
    addEventListener("online",back);setInterval(back,10000);return true;
  }
  async function boot() {
    if(!location.hash&&lastUser()&&!(await window.VVFStore.reachable())&&await goOffline())return;
    const hashParams = new URLSearchParams(location.hash.slice(1));
    inviteToken = hashParams.get("invito");
    const setupType = inviteToken ? "invite" : hashParams.get("type");
    const authError = hashParams.get("error_description") || hashParams.get("error");
    if (authError) {
      $("loginView").classList.remove("hidden");
      say("loginStatus", "Verifica e-mail non riuscita: " + authError);
      return;
    }
    const {data:{session},error} = await sb.auth.getSession();
    if (error) {
      say("loginStatus", "Impossibile verificare la sessione: " + error.message);
      return;
    }
    let usedToken = null; try { usedToken = localStorage.getItem(USED); } catch {}
    if (inviteToken && inviteToken === usedToken) { await leaveSetup(alreadyActive); return; }
    $("setupToLogin").onclick = () => leaveSetup("");
    if (setupType === "invite" || setupType === "recovery") {
      $("loginView").classList.add("hidden");
      $("appView").classList.add("hidden");
      $("passwordSetupView").classList.remove("hidden");
      $("passwordSetupTitle").textContent = setupType === "invite" ? "Completa l'attivazione" : "Imposta una nuova password";
      $("passwordSetupDescription").textContent = setupType === "invite"
        ? "Scegli la tua password personale per attivare l'account. La conoscerai solo tu."
        : "Scegli una nuova password per il tuo account.";
      if (!session && !inviteToken) {
        $("passwordSetupForm").classList.add("hidden");
        say("passwordSetupStatus", "Collegamento non valido o scaduto. Chiedi all'amministratore di inviare un nuovo invito.");
      }
      return;
    }
    if (session) await enter(true);
  }

  async function loadCandidateTransferPanel(){
    const {data,error}=await sb.rpc("get_my_inspector_transfer");
    if(error){say("candidateTransferStatus","Impossibile verificare l'invito: "+error.message);return;}
    const transfer=(data||[]).find(x=>x.is_incoming);
    const button=$("acceptInspectorTransfer");
    if(!transfer){say("candidateTransferStatus","Non risulta un invito valido associato a questo account.");button.disabled=true;return;}
    if(transfer.status==="invited"){
      say("candidateTransferStatus","Invito ricevuto da "+transfer.outgoing_email+". Accetta per confermare la disponibilità.");
      button.disabled=false;
    }else if(transfer.status==="accepted"){
      say("candidateTransferStatus","Invito accettato. Attendi che l'Ispettore uscente completi le operazioni sulle proprie chat private.");
      button.disabled=true;button.textContent="INVITO ACCETTATO";
    }else{
      say("candidateTransferStatus","Stato invito: "+transfer.status);
      button.disabled=true;
    }
    button.onclick=async()=>{
      button.disabled=true;
      const {error:acceptError}=await sb.rpc("accept_inspector_transfer");
      if(acceptError){button.disabled=false;say("candidateTransferStatus","Accettazione non riuscita: "+acceptError.message);return;}
      button.textContent="INVITO ACCETTATO";
      say("candidateTransferStatus","Accettazione registrata. Il tuo account non ha accesso alle chat private dell'Ispettore uscente. Attendi il completamento del passaggio.");
    };
  }

  async function loadInspectorTransferPanel(){
    const {data,error}=await sb.rpc("get_my_inspector_transfer");
    const status=$("transferInspectorStatus");
    const complete=$("completeInspectorTransfer");
    const remove=$("deleteOutgoingInspector");
    if(!status||!complete||!remove)return;
    complete.classList.add("hidden");remove.classList.add("hidden");
    if(error){status.textContent="Verifica trasferimento non riuscita: "+error.message;return;}
    const transfer=(data||[])[0];
    if(!transfer){status.textContent="Nessun trasferimento in corso.";return;}
    if(transfer.is_outgoing){
      if(transfer.status==="invited"){
        status.textContent="Invito inviato a "+transfer.incoming_email+". In attesa dell'accettazione. Il tuo account resta attivo.";
      }else if(transfer.status==="accepted"){
        status.textContent="Il successore ha accettato. Chat private ancora da archiviare o rimuovere: "+transfer.pending_private_chats+". Il tuo account resta attivo.";
        complete.classList.remove("hidden");
        complete.disabled=Number(transfer.pending_private_chats)>0;
        complete.textContent=Number(transfer.pending_private_chats)>0?"ARCHIVIA PRIMA LE CHAT PRIVATE":"HO COMPLETATO TUTTE LE OPERAZIONI";
      }else if(transfer.status==="completed"){
        status.textContent="Passaggio completato. Il tuo account resta attivo finché il nuovo Ispettore non decide di eliminarlo.";
      }else status.textContent="Stato trasferimento: "+transfer.status;
    }else if(transfer.is_incoming){
      if(transfer.status==="completed"){
        status.textContent="Sei il nuovo Ispettore. Le conversazioni private del predecessore non sono state trasferite.";
        if(transfer.outgoing_user_id)remove.classList.remove("hidden");
      }else{
        status.textContent=transfer.status==="accepted"?"Hai accettato l'invito. In attesa del completamento da parte dell'Ispettore uscente.":"Invito non ancora accettato.";
      }
    }
    complete.onclick=async()=>{
      if(!confirm("Confermi di aver archiviato o rimosso tutte le chat private? Questa conferma sblocca il passaggio al nuovo Ispettore."))return;
      complete.disabled=true;
      const {error:completeError}=await sb.rpc("complete_inspector_transfer");
      complete.disabled=false;
      if(completeError){status.textContent="Passaggio non completato: "+completeError.message;await loadInspectorTransferPanel();return;}
      status.textContent="Passaggio completato. Il nuovo Ispettore può ora assumere l'incarico. Il tuo account non è stato eliminato.";
      await loadInspectorTransferPanel();
    };
    remove.onclick=async()=>{
      if(!transfer.outgoing_user_id||!confirm("Confermi l'eliminazione definitiva dell'account del precedente Ispettore? Le sue chat private non saranno trasferite. I messaggi storici resteranno senza accesso al vecchio account."))return;
      remove.disabled=true;
      const {data:result,error:deleteError}=await sb.functions.invoke("admin-users",{body:{action:"delete",user_id:transfer.outgoing_user_id}});
      remove.disabled=false;
      if(deleteError||result?.error){status.textContent="Eliminazione non riuscita: "+(result?.error||deleteError?.message||"errore");return;}
      status.textContent="Account precedente eliminato.";
      remove.classList.add("hidden");
      await loadPersonnel();
    };
  }

  let pushEnabled=false;
  const base64UrlToBytes=value=>{
    const padding="=".repeat((4-value.length%4)%4);
    const base64=(value+padding).replace(/-/g,"+").replace(/_/g,"/");
    return Uint8Array.from(atob(base64),char=>char.charCodeAt(0));
  };
  async function deviceSub(){try{return await (await navigator.serviceWorker.getRegistration()).pushManager.getSubscription();}catch{return null;}}
  async function loadPushPreferences(){
    const {data,error}=await sb.from("profiles").select("push_enabled,push_preview").eq("id",profile.id).single();
    if(error){say("pushStatus","Impostazioni notifiche non disponibili: "+error.message);return;}
    const here=await deviceSub();
    pushEnabled=!!data.push_enabled&&!!here;
    $("pushPreviewToggle").checked=!!data.push_preview;
    $("enablePush").classList.toggle("hidden",pushEnabled);
    $("disablePush").classList.toggle("hidden",!pushEnabled);
    $("pushPreviewToggle").disabled=!pushEnabled;
    say("pushStatus",pushEnabled?"Notifiche attive su questo dispositivo.":"Notifiche non attive su questo dispositivo.");
  }
  $("enablePush")?.addEventListener("click",async()=>{
    const button=$("enablePush");
    if(!("Notification" in window)||!("PushManager" in window)||!("serviceWorker" in navigator)){
      say("pushStatus","Questo browser non supporta le notifiche push.");return;
    }
    button.disabled=true;say("pushStatus","Attivazione notifiche…");
    try{
      let permission=Notification.permission;
      if(permission==="default")permission=await Notification.requestPermission();
      if(permission!=="granted")throw new Error("Permesso notifiche non concesso. Abilitalo dalle impostazioni del browser.");
      const registration=await navigator.serviceWorker.ready;
      const {data:keyData,error:keyError}=await sb.functions.invoke("push-public-key",{body:{}});
      if(keyError||!keyData?.publicKey)throw new Error(keyData?.error||keyError?.message||"Chiave pubblica non disponibile");
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlToBytes(keyData.publicKey)});
      const sub=subscription.toJSON();
      if(!sub.keys?.p256dh||!sub.keys?.auth)throw new Error("Il browser non ha restituito le chiavi del dispositivo.");
      const {error:saveError}=await sb.from("push_subscriptions").upsert({
        user_id:profile.id,endpoint:subscription.endpoint,p256dh:sub.keys.p256dh,auth:sub.keys.auth
      },{onConflict:"user_id,endpoint"});
      if(saveError)throw saveError;
      const {error:prefError}=await sb.rpc("update_my_push_preferences",{p_enabled:true,p_preview:$("pushPreviewToggle").checked});
      if(prefError)throw prefError;
      await loadPushPreferences();
      say("pushStatus","Notifiche push attivate su questo dispositivo.");
    }catch(error){say("pushStatus","Attivazione non riuscita: "+(error?.message||String(error)));}
    finally{button.disabled=false;}
  });
  $("disablePush")?.addEventListener("click",async()=>{
    const button=$("disablePush");button.disabled=true;
    try{
      const registration=await navigator.serviceWorker.ready;
      const subscription=await registration.pushManager.getSubscription();
      if(subscription){
        const endpoint=subscription.endpoint;
        await subscription.unsubscribe();
        const {error}=await sb.from("push_subscriptions").delete().eq("user_id",profile.id).eq("endpoint",endpoint);
        if(error)throw error;
      }
      const {data:others}=await sb.from("push_subscriptions").select("id").eq("user_id",profile.id);
      if(!others?.length){const {error:prefError}=await sb.rpc("update_my_push_preferences",{p_enabled:false,p_preview:false});if(prefError)throw prefError;}
      await loadPushPreferences();
    }catch(error){say("pushStatus","Disattivazione non riuscita: "+(error?.message||String(error)));}
    finally{button.disabled=false;}
  });
  $("pushPreviewToggle")?.addEventListener("change",async()=>{
    if(!pushEnabled)return;
    const {error}=await sb.rpc("update_my_push_preferences",{p_enabled:true,p_preview:$("pushPreviewToggle").checked});
    if(error){say("pushStatus","Preferenza non salvata: "+error.message);return;}
    say("pushStatus","Preferenza anteprima aggiornata.");
  });

  let autoLockMinutes=5,autoLockTimer=null,lastActivityAt=Date.now(),sessionCheckBusy=false,lastTouch=0;
  window.addEventListener("vvf-unlocked",()=>resetAutoLockTimer());
  function resetAutoLockTimer(){
    if(!profile||profile.role==="ispettore_designato")return;
    if(window.VVFSettings.locked)return;
    if(Date.now()-lastTouch>5000){lastTouch=Date.now();window.VVFSettings.touch();}
    lastActivityAt=Date.now();
    clearTimeout(autoLockTimer);
    autoLockTimer=setTimeout(()=>lockApp("Sessione bloccata per inattività. Accedi nuovamente."),autoLockMinutes*60*1000);
  }
  async function lockApp(reason,force=false){
    if(!profile)return;
    if(!force&&window.VVFSettings.lock()){clearTimeout(autoLockTimer);return;}
    // Senza rete e senza PIN non si potrebbe piu' rientrare: si resta dentro fino al ritorno della connessione.
    if(!force&&(document.body.classList.contains("offline")||!navigator.onLine||!(await window.VVFStore.reachable())))return;
    if(!profile)return;
    clearTimeout(autoLockTimer);profile=null;window.VVFChat.stop();document.body.classList.remove("in-app");forget();
    if(document.body.classList.contains("offline")){for(const k of Object.keys(localStorage))if(/^sb-.*auth-token/.test(k))localStorage.removeItem(k);location.reload();return;}
    await sb.auth.signOut({scope:"local"});
    $("appView").classList.add("hidden");$("loginView").classList.remove("hidden");$("logout").classList.add("hidden");
    say("loginStatus",reason);
  }
  async function checkActiveSession(){
    if(!profile||document.body.classList.contains("offline")||sessionCheckBusy)return;
    sessionCheckBusy=true;
    try{
      const {data,error}=await sb.rpc("is_active_user");
      if(!error&&data===false)await lockApp("Sessione revocata da un altro dispositivo. Accedi nuovamente.",true);
    }finally{sessionCheckBusy=false;}
  }
  ["pointerdown","keydown","touchstart","scroll"].forEach(eventName=>
    window.addEventListener(eventName,resetAutoLockTimer,{passive:true})
  );
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden||!profile)return;
    if(Date.now()-lastActivityAt>=autoLockMinutes*60*1000)lockApp("Sessione bloccata per inattività.");
    else checkActiveSession();
  });
  setInterval(checkActiveSession,30000);

  async function loadDeviceSessions(){
    const list=$("deviceSessionList");if(!list)return;
    const {data,error}=await sb.rpc("list_my_sessions");
    list.innerHTML="";
    if(error){list.textContent="Dispositivi non disponibili: "+error.message;return;}
    (data||[]).forEach(session=>{
      const row=document.createElement("div");row.className="device-session-row";
      const info=document.createElement("div");info.className="device-session-info";
      const agent=document.createElement("strong");agent.textContent=session.user_agent||"Browser o dispositivo";
      const meta=document.createElement("small");
      meta.textContent=(session.is_current?"Sessione corrente · ":"")+
        (session.updated_at?new Date(session.updated_at).toLocaleString("it-IT"):"Data non disponibile")+
        (session.ip_address?" · IP "+session.ip_address:"");
      info.append(agent,meta);row.append(info);
      if(session.is_current){
        const current=document.createElement("span");current.className="chip";current.textContent="Questo dispositivo";row.append(current);
      }else{
        const revoke=document.createElement("button");revoke.type="button";revoke.className="message-action danger";revoke.textContent="Disconnetti";
        revoke.onclick=async()=>{
          if(!confirm("Disconnettere questo dispositivo? La sessione verrà revocata."))return;
          revoke.disabled=true;
          const {data:ok,error:revokeError}=await sb.rpc("revoke_my_session",{p_session_id:session.session_id});
          if(revokeError||!ok){revoke.disabled=false;alert("Disconnessione non riuscita: "+(revokeError?.message||"sessione non trovata"));return;}
          await loadDeviceSessions();
        };
        row.append(revoke);
      }
      list.append(row);
    });
    if(!list.children.length)list.textContent="Nessuna sessione attiva.";
  }
  // Senza PIN, dopo una pausa serve la password e quindi la rete: in intervento si resterebbe fuori. Si propone una volta al giorno.
  function askPin(){
    const day=new Date().toDateString();let seen;try{seen=localStorage.getItem("vvf-pin-ask");}catch{}
    if(window.VVF_NOASK||window.VVFSettings.hasPin()||seen===day||document.querySelector("dialog[open]"))return;
    try{localStorage.setItem("vvf-pin-ask",day);}catch{}
    const d=document.createElement("dialog");d.className="modal";d.id="pinAsk";
    d.innerHTML='<header><h2>Scegli un PIN</h2></header><div class="modal-body"><p>Serve per entrare anche quando non c\'è rete. Senza PIN, dopo una pausa l\'app chiede la password e senza connessione resteresti fuori.</p><div class="row end"><button type="button" class="secondary" data-no>Più tardi</button><button type="button" class="primary" data-si>Scegli il PIN</button></div></div>';
    d.onclose=()=>d.remove();d.querySelector("[data-no]").onclick=()=>d.close();
    d.querySelector("[data-si]").onclick=()=>{d.close();document.querySelector('.tab[data-tab="settings"]').click();$("pinNew").scrollIntoView({block:"center"});$("pinNew").focus();};
    document.body.append(d);d.showModal();
  }
  async function loadSecuritySettings(restored){
    const {data,error}=await sb.from("profiles").select("auto_lock_minutes").eq("id",profile.id).single();
    if(error){say("pushStatus","Impostazioni sicurezza non disponibili: "+error.message);return;}
    autoLockMinutes=Number(data.auto_lock_minutes)||5;
    $("autoLockMinutes").value=String(autoLockMinutes);
    if(restored&&window.VVFSettings.mustLock(profile.id,autoLockMinutes))window.VVFSettings.lock();else window.VVFSettings.fresh();
    window.VVFNav.start();
    resetAutoLockTimer();
    await loadDeviceSessions();
  }
  $("refreshSessions")?.addEventListener("click",loadDeviceSessions);
  $("autoLockMinutes")?.addEventListener("change",async()=>{
    const value=Number($("autoLockMinutes").value);
    const {error}=await sb.rpc("update_my_auto_lock_minutes",{p_minutes:value});
    if(error){$("autoLockMinutes").value=String(autoLockMinutes);say("pushStatus","Impostazione blocco non salvata: "+error.message);return;}
    autoLockMinutes=value;resetAutoLockTimer();
  });

  async function enter(restored=false) {
    const {data:{user}} = await sb.auth.getUser();
    if (!user) { if(!(await window.VVFStore.reachable()))await goOffline(); return; }
    const {data:sessionActive,error:sessionCheckError}=await sb.rpc("is_active_user");
    if(sessionCheckError&&!(await window.VVFStore.reachable())&&await goOffline())return;
    if(sessionCheckError||sessionActive!==true){
      forget();
      await sb.auth.signOut({scope:"local"});
      say("loginStatus","Sessione non valida o revocata. Accedi nuovamente.");
      return;
    }
    const {data,error} = await sb.from("profiles").select("display_name,nome,cognome,cellulare,indirizzo,pec,codice_fiscale,email,role,is_active,account_deleted_at").eq("id",user.id).single();
    if (error || !data || !data.is_active) {
      await sb.auth.signOut();
      say("loginStatus","Account non attivo o profilo non configurato. Contatta l'amministratore.");
      return;
    }
    profile = {...data,id:user.id};
    if(profile.role==="ispettore_designato"){
      $("loginView").classList.add("hidden");
      $("appView").classList.remove("hidden");
      $("logout").classList.remove("hidden");
      $("welcomeTitle").textContent="Invito a Ispettore";
      $("roleChip").textContent="ISPETTORE DESIGNATO";
      ["profileDetailsPanel","appTabs","messagesPane","officialPane","adminPane","filesPane"].forEach(id=>$(id)?.classList.add("hidden"));
      $("inspectorCandidatePanel")?.classList.remove("hidden");
      await loadCandidateTransferPanel();
      return;
    }
    $("inspectorCandidatePanel")?.classList.add("hidden");
    await loadPushPreferences();
    const viceOption = $("personRole")?.querySelector('option[value="vice_ispettore"]');
    if (viceOption) viceOption.hidden = viceOption.disabled = !isTop();
    const ispOption = $("personRole")?.querySelector('option[value="ispettore"]');
    if (ispOption) ispOption.hidden = ispOption.disabled = profile.role !== "amministratore";
    if (isManager(profile.role) && (!profile.nome || profile.nome.trim().toLowerCase() === "ispettore")) {
      const nomeInserito = prompt("Benvenuto. Inserisci il tuo nome di battesimo per configurare il profilo:");
      if (!nomeInserito || !nomeInserito.trim()) {
        await sb.auth.signOut();
        say("loginStatus","Per proseguire, l'Ispettore deve inserire il proprio nome.");
        return;
      }
      const { error: nomeError } = await sb.rpc("set_my_initial_name", { p_nome: nomeInserito.trim() });
      if (nomeError) {
        say("loginStatus","Non è stato possibile salvare il nome: " + nomeError.message);
        return;
      }
      profile.nome = nomeInserito.trim();
    }
    $("loginView").classList.add("hidden");
    $("appView").classList.remove("hidden");document.body.classList.add("in-app");
    $("logout").classList.remove("hidden");
    const nomeDiBattesimo = (profile.nome || profile.display_name || "").trim().split(/\s+/)[0];
    $("welcomeTitle").textContent = nomeDiBattesimo && nomeDiBattesimo.toLowerCase() !== "ispettore" ? `Ciao, ${nomeDiBattesimo}` : "Ciao";
    $("roleChip").textContent = ROLE[profile.role] || "";
    $("myRole").textContent = ROLE[profile.role] || "";
    const {data:mode}=await sb.from("app_branding").select("test_mode").eq("id",1).maybeSingle();
    testMode=!!mode?.test_mode;
    const showMode=()=>{$("testBox").classList.toggle("hidden",!isTop());$("testMode").checked=testMode;$("officialForm").classList.toggle("hidden",!isPublisher(profile.role));};
    showMode();
    $("testMode").onchange=async e=>{
      const on=e.target.checked,{error:modeError}=await sb.rpc("set_test_mode",{p_on:on});
      if(modeError)say("testStatus",modeError.message);else{testMode=on;say("testStatus",on?"Modalità prova attiva.":"Modalità prova spenta.");}
      showMode();loadOfficial();
    };
    $("adminTab").classList.toggle("hidden",!isManager(profile.role));
    $("adminTab").setAttribute("aria-hidden",String(!isManager(profile.role)));
    $("transferInspectorPanel")?.classList.toggle("hidden",profile.role!=="ispettore");
    await window.VVFSettings.start(sb,profile,t=>lockApp(t,true));
    await loadSecuritySettings(restored);
    const before=lastUser();if(before&&before.id!==profile.id)await window.VVFDocs.wipe();
    try{localStorage.setItem(OFF,JSON.stringify({id:profile.id,role:profile.role,nome:profile.nome,display_name:profile.display_name,minutes:autoLockMinutes}));}catch{}
    const startupTasks=[window.VVFChat.start(sb,profile).then(()=>window.VVFSettings.photo()),loadOfficial(),loadFiles()];
    if(isManager(profile.role)){
      startupTasks.push(loadAdminPanel());
    }
    // Un errore in una sezione non deve bloccare il caricamento delle altre.
    await startupTasks[0];
    await Promise.allSettled(startupTasks);
    if ($("myProfileForm")) { $("myProfileNome").value=profile.nome||""; $("myProfileCognome").value=profile.cognome||""; $("myProfileCellulare").value=profile.cellulare||""; $("myProfileEmail").value=profile.email||"";$("myProfileIndirizzo").value=profile.indirizzo||"";$("myProfilePec").value=profile.pec||"";$("myProfileCf").value=profile.codice_fiscale||""; }
    lookReady.then(()=>window.VVFLook.edit(isTop()));
    if(profile.role==="ispettore") await loadInspectorTransferPanel();
    const notificationUrl=new URLSearchParams(location.search);
    const requestedConversation=notificationUrl.get("conversation");
    if(requestedConversation){
      await window.VVFChat.open(requestedConversation);
      history.replaceState(null,"",location.pathname);
    }else if(notificationUrl.get("tab")==="official"){
      document.querySelector('.tab[data-tab="official"]')?.click();
      history.replaceState(null,"",location.pathname);
    }
    if(profile)askPin();
  }

  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const button=$("loginForm").querySelector('button[type="submit"]');
    button.disabled=true;
    button.textContent="Accesso in corso…";
    say("loginStatus","Verifica delle credenziali…");
    try {
      const {data,error}=await sb.auth.signInWithPassword({
        email:$("email").value.trim(),
        password:$("password").value
      });
      if(error){say("loginStatus","Accesso non riuscito: "+error.message);return;}
      if(!data?.user){say("loginStatus","Accesso non completato: Supabase non ha restituito un utente.");return;}
      say("loginStatus","Credenziali verificate. Caricamento del profilo…");
      await enter();
    } catch(err) {
      console.error("Errore durante l'accesso:",err);
      say("loginStatus","Errore durante il caricamento: "+(err?.message||String(err))+". Riprova aggiornando la pagina.");
    } finally {
      button.disabled=false;
      button.textContent="Accedi";
    }
  });

  $("passwordSetupForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const password = $("newAccountPassword").value;
    const confirmation = $("confirmAccountPassword").value;
    if (password.length < 8) {
      say("passwordSetupStatus", "La password deve contenere almeno 8 caratteri.");
      return;
    }
    if (password !== confirmation) {
      say("passwordSetupStatus", "Le due password non coincidono.");
      return;
    }
    const button = $("passwordSetupForm").querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Attivazione in corso…";
    say("passwordSetupStatus", "Salvataggio della password…");
    try {
      if (inviteToken) {
        const {error: tokenError} = await sb.auth.verifyOtp({token_hash: inviteToken, type: "invite"});
        if (tokenError) {await leaveSetup(alreadyActive); return;}
        try { localStorage.setItem(USED, inviteToken); } catch {}
        inviteToken = null;
      }
      const {error} = await sb.auth.updateUser({password});
      if (error) {
        say("passwordSetupStatus", "Password non salvata: " + error.message);
        return;
      }
      history.replaceState(null, "", location.pathname + location.search);
      $("passwordSetupView").classList.add("hidden");
      $("passwordSetupForm").reset();
      await enter();
    } catch (err) {
      say("passwordSetupStatus", "Attivazione non riuscita: " + (err?.message || String(err)));
    } finally {
      button.disabled = false;
      button.textContent = "Conferma e attiva account";
    }
  });

  // Codice fiscale: formato e lettera di controllo, per intercettare gli errori di battitura.
  function cfOk(s){
    if(!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-EHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(s))return false;
    const odd=[1,0,5,7,9,13,15,17,19,21,2,4,18,20,11,3,6,8,12,14,16,10,22,25,24,23];let n=0;
    for(let i=0;i<15;i++){const c=s.charCodeAt(i),v=c<58?c-48:c-65;n+=i%2?v:odd[v];}
    return s.charCodeAt(15)-65===n%26;
  }
  function personData(address,pec,cf){
    const d={indirizzo:address.value.trim(),pec:pec.value.trim().toLowerCase(),codice_fiscale:cf.value.replace(/\s/g,"").toUpperCase()};
    if(d.pec&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.pec)){pec.focus();throw new Error("controlla l'indirizzo PEC.");}
    if(d.codice_fiscale&&!cfOk(d.codice_fiscale)){cf.focus();throw new Error("il codice fiscale non è corretto: ricontrolla lettere e numeri.");}
    return d;
  }
  async function savePerson(id,d){const {error}=await sb.rpc("save_dati_persona",{p_id:id,p_indirizzo:d.indirizzo,p_pec:d.pec,p_codice_fiscale:d.codice_fiscale});if(error)throw error;}

  $("myProfileForm")?.addEventListener("submit",async e=>{
    e.preventDefault();
    let more;try{more=personData($("myProfileIndirizzo"),$("myProfilePec"),$("myProfileCf"));}catch(x){say("myProfileStatus","Non salvato: "+x.message);return;}
    const button=$("myProfileForm").querySelector("button[type=submit]");
    button.disabled=true;
    const {error}=await sb.rpc("update_my_profile_data",{p_nome:$("myProfileNome").value.trim(),p_cognome:$("myProfileCognome").value.trim(),p_cellulare:$("myProfileCellulare").value.trim()});
    let failed=error;if(!failed)try{await savePerson(profile.id,more);Object.assign(profile,more);$("myProfileCf").value=more.codice_fiscale;$("myProfilePec").value=more.pec;}catch(x){failed=x;}
    button.disabled=false;
    if(failed){say("myProfileStatus","Salvataggio non riuscito: "+failed.message);return;}
    profile.nome=$("myProfileNome").value.trim(); profile.cognome=$("myProfileCognome").value.trim(); profile.cellulare=$("myProfileCellulare").value.trim();
    $("welcomeTitle").textContent="Ciao, "+profile.nome;
    say("myProfileStatus","Dati personali aggiornati.");
    if(isManager(profile.role)) await loadPersonnel();
  });

  $("logout").addEventListener("click",async()=>{
    const left=await window.VVFStore.keys("coda:"+profile.id+":");
    if(left.length&&!confirm("Ci sono moduli compilati che aspettano la rete. Restano su questo dispositivo e partiranno al tuo prossimo accesso. Uscire lo stesso?"))return;
    forget();await window.VVFDocs.wipe();
    try{const sub=await deviceSub();
      if(sub){await sb.from("push_subscriptions").delete().eq("user_id",profile.id).eq("endpoint",sub.endpoint);await sub.unsubscribe();}}catch{}
    window.VVFChat.stop();
    await sb.auth.signOut();
    location.reload();
  });

  const applyTheme=theme=>{
    document.documentElement.dataset.theme=theme;
    const toggle=$("themeToggle");
    if(toggle){toggle.textContent=theme==="dark"?"Tema chiaro":"Tema scuro";toggle.setAttribute("aria-label",theme==="dark"?"Attiva tema chiaro":"Attiva tema scuro");}
  };
  let savedTheme="light";
  try{savedTheme=localStorage.getItem("comunicazioni-vvf-theme")==="dark"?"dark":"light";}catch{}
  applyTheme(savedTheme);
  $("themeToggle")?.addEventListener("click",()=>{
    const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
    applyTheme(next);
    try{localStorage.setItem("comunicazioni-vvf-theme",next);}catch{}
  });

  $("resetPassword").addEventListener("click",async()=>{
    const email=$("email").value.trim();
    if(!email){say("loginStatus","Inserisci prima la tua e-mail.");return;}
    const {error}=await sb.auth.resetPasswordForEmail(email,{
      redirectTo:location.origin+location.pathname
    });
    say("loginStatus",error?error.message:"Se l'indirizzo è registrato, riceverai le istruzioni.");
  });

  document.querySelectorAll(".admin-subtab").forEach(b=>b.addEventListener("click",()=>{
    document.querySelectorAll(".admin-subtab").forEach(x=>x.classList.toggle("active",x===b));
    ["personnelSection","corpiSection","distrettoSection","receiptsSection","lookSection"].forEach(id=>
      $(id).classList.toggle("hidden",id!==b.dataset.adminTab)
    );
  }));

  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{
    document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));
    ["messages","official","files","admin","settings"].forEach(x=>
      $(`${x}Pane`).classList.toggle("hidden",x!==b.dataset.tab)
    );
    if(profile&&(b.dataset.tab==="official"||b.dataset.tab==="messages")&&!document.body.classList.contains("offline"))loadOfficial();
    if(profile&&b.dataset.tab==="files")window.VVFDocs.load();
    window.VVFNav.sync();
  }));

  addEventListener("vvf-notice",e=>{const go=()=>document.querySelector('[data-notice="'+e.detail+'"]')?.scrollIntoView({block:"center"});go();setTimeout(go,900);});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&profile&&profile.role!=="ispettore_designato"&&navigator.onLine&&!document.body.classList.contains("offline"))loadOfficial();});
  const loadConversations=()=>window.VVFChat.refresh();
  async function loadOfficial(){
    const {data,error}=await sb.from("official_notices")
      .select("id,title,body,created_at,author_name,author_role")
      .order("created_at",{ascending:false});

    const el=$("officialList");
    if(error){el.textContent=error.message;return;}
    const me=(await sb.auth.getUser()).data.user.id;
    const {data:receipts,error:receiptError}=await sb.from("notice_reads")
      .select("notice_id,user_id,read_at");
    if(receiptError){el.textContent="Impossibile caricare le conferme di lettura: "+receiptError.message;return;}
    const mine=new Set((receipts||[]).filter(r=>r.user_id===me).map(r=>r.notice_id));
    const {data:pinRows}=await sb.from("notice_pins").select("notice_id,pinned_at");if(!profile)return;
    const pins=new Map((pinRows||[]).map(x=>[x.notice_id,x.pinned_at])),sorted=[...(data||[])].sort((a,b)=>pins.has(b.id)-pins.has(a.id));
    const confirms=!isManager(profile.role);
    window.VVFChat.board(sorted.filter(n=>pins.has(n.id)).map(n=>({...n,todo:confirms&&!mine.has(n.id)})),isPublisher(profile.role));
    el.innerHTML="";
    sorted.forEach(n=>{
      const article=document.createElement("article");
      article.className="list-item"+(pins.has(n.id)?" pinned":"");article.dataset.notice=n.id;
      const content=document.createElement("div");
      if(pins.has(n.id)){const tag=document.createElement("span");tag.className="pin-tag";tag.textContent="In evidenza";content.append(tag);}
      const title=document.createElement("strong");
      title.textContent=n.title;
      const body=document.createElement("p");
      body.textContent=n.body;
      const meta=document.createElement("small");
      meta.textContent=new Date(n.created_at).toLocaleString("it-IT")+" · "+(n.author_name||"Ispettore")+(n.author_role==="vice_ispettore"?", Vice Ispettore":n.author_role==="ispettore"?", Ispettore":n.author_role==="amministratore"?", Amministratore tecnico (prova)":"");
      content.append(title,body,meta);
      article.append(content);
      if(isManager(profile.role)){
        const count=(receipts||[]).filter(r=>r.notice_id===n.id).length;
        const badge=document.createElement("small");
        badge.textContent="Conferme di lettura: "+count;
        article.append(badge);
        if(isPublisher(profile.role)){
          const on=!pins.has(n.id),pin=document.createElement("button");pin.className="secondary";pin.textContent=on?"Metti in evidenza":"Togli dall'evidenza";
          pin.onclick=async()=>{pin.disabled=true;const {error}=await sb.rpc("pin_notice",{p_id:n.id,p_on:on});if(error){pin.disabled=false;alert(error.message);return;}await loadOfficial();};
          article.append(pin);
          const del=document.createElement("button");del.className="danger";del.textContent="Cancella";
          del.onclick=async()=>{
            if(!confirm("Cancellare «"+n.title+"»? Sparirà dall'app per tutti, insieme alle conferme di lettura."))return;
            del.disabled=true;const {error}=await sb.rpc("delete_official_notice",{p_id:n.id});
            if(error){del.disabled=false;alert("Non cancellata: "+error.message);return;}
            await Promise.allSettled([loadOfficial(),loadReceipts(),loadAdminStats()]);
          };
          article.append(del);
        }
      }else{
        const button=document.createElement("button");
        button.className="secondary";
        button.textContent=mine.has(n.id)?"Lettura confermata":"Conferma lettura";
        button.disabled=mine.has(n.id);
        button.addEventListener("click",async()=>{
          button.disabled=true;
          const {error}=await sb.from("notice_reads").insert({notice_id:n.id,user_id:me});
          if(error){button.disabled=false;alert("Conferma non registrata: "+error.message);return;}
          button.textContent="Lettura confermata";
        });
        article.append(button);
      }
      el.append(article);
    });
    if(!el.children.length)el.innerHTML='<p class="muted">Nessuna comunicazione pubblicata.</p>';
    if(confirms)popNotice(sorted.filter(n=>!mine.has(n.id)).reverse(),me);
  }
  // Comunicazioni ufficiali non ancora lette: una finestra alla volta, dalla piu' vecchia, che si chiude solo con "Ho letto".
  function popNotice(list,me){
    const n=list[0];if(!n||$("noticePop")||document.querySelector("dialog[open]"))return;
    const d=document.createElement("dialog");d.className="modal notice-pop";d.id="noticePop";
    const h=document.createElement("h2"),b=document.createElement("p"),m=document.createElement("small"),ok=document.createElement("button"),err=document.createElement("p"),head=document.createElement("header"),body=document.createElement("div"),row=document.createElement("div");
    h.textContent="Comunicazione ufficiale";const t=document.createElement("strong");t.textContent=n.title;b.textContent=n.body;b.className="notice-text";
    m.textContent=new Date(n.created_at).toLocaleString("it-IT",{dateStyle:"short",timeStyle:"short"})+" · "+(n.author_name||"Ispettore")+(list.length>1?" · altre "+(list.length-1)+" da leggere":"");
    ok.type="button";ok.className="primary";ok.textContent="Ho letto";err.className="status";err.setAttribute("role","alert");row.className="row end";row.append(ok);
    head.append(h);body.className="modal-body";body.append(t,b,m,err,row);d.append(head,body);
    d.oncancel=e=>e.preventDefault();d.onclose=()=>d.remove();
    ok.onclick=async()=>{ok.disabled=true;ok.textContent="Un momento…";
      const {error}=await sb.from("notice_reads").insert({notice_id:n.id,user_id:me});
      if(error&&error.code!=="23505"){ok.disabled=false;ok.textContent="Ho letto";err.textContent="Lettura non registrata: "+(window.VVFStore.net(error)?"manca la rete, riprova.":error.message);return;}
      d.close();list.shift();await loadOfficial();};
    document.body.append(d);d.showModal();ok.focus();
  }

  $("officialForm").addEventListener("submit",async e=>{
    e.preventDefault();

    const {data:notice,error}=await sb.from("official_notices").insert({
      title:$("officialTitle").value.trim(),
      body:$("officialBody").value.trim()
    }).select("id").single();

    if(error){alert(error.message);return;}
    if(notice?.id)sb.functions.invoke("push-send",{body:{official_notice_id:notice.id}}).catch(error=>console.warn("Push comunicazione non inviata:",error));

    $("officialTitle").value="";
    $("officialBody").value="";
    await loadOfficial();
  });

  const loadFiles=()=>window.VVFDocs.start(sb,profile,isManager(profile.role));

  async function loadAdminPanel(){
    await Promise.allSettled([loadPersonnel(),loadCorpi(),loadDistretto(),loadReceipts(),loadAdminStats()]);
  }

  async function loadAdminStats(){
    const results=await Promise.all([
      sb.from("profiles").select("is_active"),
      sb.from("corpi").select("id"),
      sb.from("official_notices").select("id")
    ]);
    if(results.some(x=>x.error)) return;
    const people=results[0].data||[];
    $("statActive").textContent=people.filter(x=>x.is_active).length;
    $("statInactive").textContent=people.filter(x=>!x.is_active).length;
    $("statCorpi").textContent=(results[1].data||[]).length;
    $("statNotices").textContent=(results[2].data||[]).length;
  }

  async function saveCorpo(id,dati){
    const {error}=await sb.rpc("save_corpo",{p_id:id,p_dati:dati});if(error)throw error;
    await Promise.allSettled([loadCorpi(),loadAdminStats(),loadPersonnel()]);
  }
  async function loadDistretto(){
    const el=$("distrettoView"),{data,error}=await sb.from("distretto").select("*").eq("id",1).maybeSingle();
    if(error){el.textContent="Errore: "+error.message;return;}
    const name=document.createElement("strong");name.className="org-name";name.textContent=data?.nome||"Distretto";
    el.replaceChildren(name,window.VVFOrg.view(data,false));
    $("distrettoEdit").onclick=()=>window.VVFOrg.edit("Dati del Distretto",data,false,async dati=>{const {error}=await sb.rpc("save_distretto",{p_dati:dati});if(error)throw error;await loadDistretto();});
  }
  async function loadCorpi(){
    const el=$("corpiList");
    const extra=await sb.from("corpi_dati").select("*"),dataOf=new Map((extra.data||[]).map(x=>[x.corpo_id,x]));
    const [corpi,maps,people]=await Promise.all([
      sb.from("corpi").select("id,nome").order("nome"),
      sb.from("profile_corpi").select("corpo_id,profile_id"),
      sb.from("profiles").select("id,nome,cognome,display_name,is_active,role").eq("role","comandante").eq("is_active",true).order("display_name")
    ]);
    const err=corpi.error||maps.error||people.error;
    if(err){el.textContent="Errore: "+err.message;return;}
    const names=new Map((people.data||[]).map(p=>[p.id,[p.nome,p.cognome].filter(Boolean).join(" ")||p.display_name]));
    const allProfiles=await sb.from("profiles").select("id,nome,cognome,display_name,role,is_active,cellulare");
    if(allProfiles.error){el.textContent=allProfiles.error.message;return;}
    const profileMap=new Map((allProfiles.data||[]).map(p=>[p.id,p]));
    const assignedByCorpo=new Map((maps.data||[]).map(m=>[m.corpo_id,m.profile_id]));
    const assignedProfiles=new Set((maps.data||[]).map(m=>m.profile_id));
    el.innerHTML="";
    (corpi.data||[]).forEach(c=>{
      const row=document.createElement("article");row.className="corpo-card";
      const title=document.createElement("strong");title.textContent=c.nome;row.append(title);
      const currentId=assignedByCorpo.get(c.id)||"";
      const current=profileMap.get(currentId);
      const detail=document.createElement("p");detail.textContent="Comandante: "+(current?([current.nome,current.cognome].filter(Boolean).join(" ")||current.display_name):"Nessuno assegnato");
      const dati={...dataOf.get(c.id),nome:c.nome,cell:current?.cellulare||""};
      row.append(detail,window.VVFOrg.view({...dati,telefono_comandante:dati.telefono_comandante||dati.cell},true));
      const select=document.createElement("select");select.className="corpo-select";
      select.innerHTML='<option value="">Nessun Comandante</option>';
      (allProfiles.data||[]).filter(p=>p.role==="comandante"&&p.is_active&&(!assignedProfiles.has(p.id)||p.id===currentId)).forEach(p=>{
        const option=document.createElement("option");option.value=p.id;option.textContent=[p.nome,p.cognome].filter(Boolean).join(" ")||p.display_name;option.selected=p.id===currentId;select.append(option);
      });
      const actions=document.createElement("div");actions.className="row-actions";
      const save=document.createElement("button");save.className="primary";save.textContent="Salva assegnazione";
      save.onclick=async()=>{
        const next=select.value||null;
        if(next===currentId)return;
        if(!confirm(next?"Confermi l’assegnazione del Comandante a "+c.nome+"?":"Rimuovere il Comandante da "+c.nome+"?"))return;
        const {error}=await sb.rpc("assign_commander_to_corpo",{p_corpo_id:c.id,p_profile_id:next});
        if(error){alert("Assegnazione non riuscita: "+error.message);return;}
        await loadCorpi();await loadPersonnel();await loadConversations();
      };
      const edit=document.createElement("button");edit.className="secondary";edit.textContent="Modifica dati";
      edit.onclick=()=>window.VVFOrg.edit("Dati del Corpo",dati,true,v=>saveCorpo(c.id,v));
      const del=document.createElement("button");del.className="secondary";del.textContent="Elimina";
      del.onclick=async()=>{if(currentId){alert("Rimuovi prima il Comandante assegnato.");return;}if(!confirm("Eliminare "+c.nome+" e tutti i suoi dati?"))return;const {error}=await sb.from("corpi").delete().eq("id",c.id);if(error){alert(error.message);return;}await loadCorpi();await loadAdminStats();};
      actions.append(save,edit,del);row.append(select,actions);el.append(row);
    });
    if(!el.children.length)el.textContent="Nessun Corpo registrato.";
  }

  $("corpoAdd").onclick=()=>window.VVFOrg.edit("Nuovo Corpo",null,true,v=>saveCorpo(null,v));

  async function loadReceipts(){
    const el=$("receiptList");
    const [n,r,p]=await Promise.all([
      sb.from("official_notices").select("id,title").order("created_at",{ascending:false}),
      sb.from("notice_reads").select("notice_id,user_id,read_at,reader_name"),
      sb.from("profiles").select("id,display_name,nome,cognome,role,is_active")
    ]);
    const err=n.error||r.error||p.error;
    if(err){el.textContent="Errore: "+err.message;return;}
    const names=new Map((p.data||[]).map(x=>[x.id,[x.nome,x.cognome].filter(Boolean).join(" ")||x.display_name||"Utente"]));
    el.innerHTML="";
    (n.data||[]).forEach(notice=>{
      const reads=(r.data||[]).filter(x=>x.notice_id===notice.id);
      const row=document.createElement("div");row.className="list-item";
      const box=document.createElement("div");
      const title=document.createElement("strong");title.textContent=notice.title;
      const count=document.createElement("small");count.textContent=reads.length+" conferme";
      const detail=document.createElement("p");detail.textContent=reads.length?reads.map(x=>(x.reader_name||names.get(x.user_id)||"Utente")+" · "+new Date(x.read_at).toLocaleString("it-IT")).join("\n"):"Nessuna conferma";
      const missing=(p.data||[]).filter(x=>x.is_active&&x.role==="comandante"&&!reads.some(y=>y.user_id===x.id));
      const todo=document.createElement("p");todo.className="todo";todo.textContent=missing.length?"Non ancora confermata da: "+missing.map(x=>names.get(x.id)).join(", "):"";
      box.append(title,count,detail,todo);row.append(box);el.append(row);
    });
    if(!el.children.length)el.textContent="Nessuna comunicazione pubblicata.";
  }

  async function loadPersonnel(){
    const el=$("personnelList");
    if(!el)return;
    el.innerHTML='<p class="muted">Caricamento del personale…</p>';
    try {
    const {data,error}=await sb.from("profiles")
      .select("id,display_name,nome,cognome,email,cellulare,indirizzo,pec,codice_fiscale,is_active,role,account_deleted_at")
      .is("account_deleted_at",null)
      .order("cognome");
    if(error){el.textContent=error.message;return;}
    el.innerHTML="";
    const {data:userData,error:userError}=await sb.auth.getUser();
    if(userError||!userData?.user?.id) throw new Error("Sessione non disponibile. Esci e accedi di nuovo.");
    const currentUserId=userData.user.id;
    const [maps,corpi]=await Promise.all([sb.from("profile_corpi").select("profile_id,corpo_id"),sb.from("corpi").select("id,nome")]);
    const corpoNames=new Map((corpi.data||[]).map(c=>[c.id,c.nome]));
    const assigned=new Map((maps.data||[]).map(m=>[m.profile_id,corpoNames.get(m.corpo_id)||""]));
    const {data:wait}=await sb.rpc("pending_accounts");const pending=new Set(wait||[]);
    (data||[]).forEach(p=>{
      const row=document.createElement("div");
      row.className="list-item";
      const label=document.createElement("span");
      const nome=[p.nome,p.cognome].filter(Boolean).join(" ")||p.display_name||p.email||"Utente";
      label.innerHTML="<strong>"+esc(nome)+"</strong><small>"+esc(p.email||"")+" · "+esc(p.cellulare||"Cellulare non inserito")+" · "+(p.role==="comandante"?esc(assigned.get(p.id)||"Nessun Corpo")+" · ":"")+esc(ROLE[p.role]||"")+" · "+(!p.is_active?"DISATTIVATO":pending.has(p.id)?"IN ATTESA DI ATTIVAZIONE":"ATTIVO")+"</small>";
      row.append(label);
      if(pending.has(p.id)&&p.is_active){
        const again=document.createElement("button");again.className="secondary";again.textContent="Nuovo link";
        again.onclick=async()=>{again.disabled=true;try{showLink(nome,await adminCall({action:"relink",user_id:p.id}));}catch(e){alert("Link non creato: "+e.message);}again.disabled=false;};
        row.append(again);
      }
      if(p.role==="amministratore"&&profile.role==="ispettore"&&p.is_active){
        const off=document.createElement("button");off.className="danger";off.textContent="Revoca accesso tecnico";
        off.onclick=async()=>{if(!confirm("Togliere l'accesso tecnico a "+nome+"? Non potrà più entrare nell'app."))return;const {error}=await sb.rpc("revoke_tech_admin",{p_user_id:p.id});if(error)alert(error.message);await loadPersonnel();};
        row.append(off);
      }
      // Modifica dati e ruolo: disponibile solo nel pannello dei profili amministrativi.
      if((p.role==="comandante" || p.role==="vice_ispettore") && p.is_active){
        const editor=document.createElement("details");
        editor.className="commander-editor";
        const summary=document.createElement("summary");
        summary.textContent="Modifica dati";
        const form=document.createElement("form");
        form.className="compose";
        form.innerHTML='<label>Nome</label><input name="nome" maxlength="80" required><label>Cognome</label><input name="cognome" maxlength="80" required><label>Cellulare</label><input name="cellulare" type="tel" maxlength="30"><label>Indirizzo</label><input name="indirizzo" maxlength="250" autocomplete="off"><label>PEC</label><input name="pec" type="email" maxlength="200" autocomplete="off"><label>Codice fiscale</label><input name="codice_fiscale" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false"><label>E-mail (non modificabile da qui)</label><input name="email" type="email" disabled><label>Ruolo</label><select name="role" required><option value="comandante">Comandante</option><option value="vice_ispettore">Vice Ispettore</option></select><button class="primary" type="submit">Salva modifiche</button>';
        form.elements.nome.value=p.nome||"";
        form.elements.cognome.value=p.cognome||"";
        form.elements.cellulare.value=p.cellulare||"";
        form.elements.email.value=p.email||"";
        for(const k of ["indirizzo","pec","codice_fiscale"])form.elements[k].value=p[k]||"";
        form.elements.role.value=p.role;
        if(!isTop()) form.elements.role.disabled=true;
        form.addEventListener("submit",async ev=>{
          ev.preventDefault();
          const nomeNuovo=form.elements.nome.value.trim();
          const cognomeNuovo=form.elements.cognome.value.trim();
          const ruoloNuovo=form.elements.role.value;
          if(!nomeNuovo||!cognomeNuovo){alert("Nome e cognome sono obbligatori.");return;}
          if(!["comandante","vice_ispettore"].includes(ruoloNuovo)){alert("Ruolo non valido.");return;}
          if(ruoloNuovo!==p.role && !confirm("Confermi la modifica del ruolo di "+nome+" in "+(ruoloNuovo==="vice_ispettore"?"Vice Ispettore":"Comandante")+"?"))return;
          let more;try{more=personData(form.elements.indirizzo,form.elements.pec,form.elements.codice_fiscale);}catch(x){alert("Non salvato: "+x.message);return;}
          const save=form.querySelector('button[type="submit"]');
          save.disabled=true;
          const {data,error}=await sb.functions.invoke("admin-users",{body:{action:"update",
            user_id:p.id,nome:nomeNuovo,cognome:cognomeNuovo,
            cellulare:form.elements.cellulare.value.trim(),role:ruoloNuovo
          }});
          save.disabled=false;
          if(error||data?.error){let detail=data?.error||error?.message||"Errore sconosciuto"; if(error?.context?.json){try{const body=await error.context.json();detail=body.error||body.message||detail;}catch{}} alert("Modifica non riuscita: "+detail);return;}
          try{await savePerson(p.id,more);}catch(x){alert("Nome e ruolo salvati, ma non indirizzo, PEC e codice fiscale: "+x.message);return;}
          await loadPersonnel();
        });
        editor.append(summary,form);
        row.append(editor);
      }
      // Disattivazione e riattivazione atomiche, con revoca delle sessioni e pulizia delle appartenenze.
      if(p.role==="comandante" && p.id!==currentUserId){
        const removeBtn=document.createElement("button");
        removeBtn.className="secondary";
        removeBtn.textContent=p.is_active?"Disattiva":"Riattiva";
        removeBtn.addEventListener("click",async()=>{
          const nextActive=!p.is_active;
          const promptText=nextActive
            ? "Riattivare l'account di "+nome+"? Dovrà effettuare un nuovo accesso. Corpo e chat precedenti non verranno ripristinati."
            : "Disattivare "+nome+"? Le chat private con Ispettore/Vice saranno rese inaccessibili a entrambi. Le altre chat verranno rimosse dal suo elenco, i messaggi resteranno nello storico degli altri partecipanti e l'assegnazione al Corpo verrà rimossa.";
          if(!confirm(promptText))return;
          removeBtn.disabled=true;
          const {error}=await sb.rpc("admin_set_commander_active",{p_user_id:p.id,p_active:nextActive});
          removeBtn.disabled=false;
          if(error){alert((nextActive?"Riattivazione":"Disattivazione")+" non riuscita: "+error.message);return;}
          alert(nextActive?"Account riattivato. Il Comandante dovrà effettuare un nuovo accesso.":"Account disattivato. Sessioni revocate e appartenenze aggiornate.");
          await Promise.all([loadPersonnel(),loadCorpi(),loadAdminStats(),loadConversations()]);
        });
        row.append(removeBtn);
      }
      if((p.role==="comandante"||(p.role==="vice_ispettore"&&isTop())||(p.role==="ispettore"&&profile.role==="amministratore"&&pending.has(p.id))) && p.id!==currentUserId && p.is_active && !p.account_deleted_at){
        const deleteBtn=document.createElement("button"); deleteBtn.className="danger"; deleteBtn.textContent="Elimina";
        deleteBtn.addEventListener("click",async()=>{
          if(!confirm("ELIMINARE DEFINITIVAMENTE l’account di "+nome+"? L’accesso verrà cancellato, le chat private archiviate, il personale rimosso dalle conversazioni e dal Corpo. I messaggi storici resteranno conservati. L’operazione non è reversibile."))return;
          deleteBtn.disabled=true;
          const {data,error}=await sb.functions.invoke("admin-users",{body:{action:"delete",user_id:p.id}});
          deleteBtn.disabled=false;
          if(error||data?.error){alert("Eliminazione non riuscita: "+(data?.error||error.message));return;}
          alert("Account eliminato. I messaggi storici sono conservati.");
          await Promise.all([loadPersonnel(),loadCorpi(),loadAdminStats(),loadConversations()]);
        });
        row.append(deleteBtn);
      }
      el.append(row);
    });
    if(!el.children.length)el.innerHTML='<p class="muted">Nessun utente registrato.</p>';
    } catch(err) {
      console.error("Errore nel caricamento del personale:",err);
      el.textContent="Errore nel caricamento del personale: "+(err?.message||String(err));
    }
  }

  $("transferInspectorForm")?.addEventListener("submit",async e=>{
    e.preventDefault();
    if(profile?.role!=="ispettore"){say("transferInspectorStatus","Solo l'Ispettore in carica può invitare il successore.");return;}
    const email=$("transferInspectorEmail").value.trim();
    const button=$("transferInspectorForm").querySelector('button[type="submit"]');
    button.disabled=true;say("transferInspectorStatus","Invio invito al successore…");
    let link;
    try{link=await adminCall({action:"create",nome:"Nuovo Ispettore",cognome:"Designato",email,role:"ispettore_designato"});}
    catch(e){button.disabled=false;say("transferInspectorStatus","Invito non riuscito: "+e.message);return;}
    button.disabled=false;showLink("nuovo Ispettore",link);
    $("transferInspectorForm").reset();
    say("transferInspectorStatus","Invito creato per "+email+". Il tuo account resta attivo fino alla conferma finale.");
    await loadInspectorTransferPanel();
    await loadPersonnel();
  });

  $("personnelForm").addEventListener("submit",async e=>{
    e.preventDefault();
    let more;try{more=personData($("personIndirizzo"),$("personPec"),$("personCf"));}catch(x){say("personnelStatus","Account non creato: "+x.message);return;}
    const mail=$("personEmail").value.trim().toLowerCase();
    say("personnelStatus","Creazione account in corso…");
    const nome=$("personNome").value.trim(),cognome=$("personCognome").value.trim(),button=$("personnelForm").querySelector("button");
    button.disabled=true;
    try{
      const link=await adminCall({action:"create",nome,cognome,cellulare:$("personCellulare").value.trim(),email:$("personEmail").value.trim(),role:$("personRole").value});
      let note="";
      if(more.indirizzo||more.pec||more.codice_fiscale)try{const {data,error}=await sb.from("profiles").select("id").eq("email",mail).is("account_deleted_at",null).single();if(error)throw error;await savePerson(data.id,more);}catch(x){note=" Indirizzo, PEC e codice fiscale non sono stati salvati: inseriscili da «Modifica dati».";}
      $("personnelForm").reset();say("personnelStatus","Account creato. Manda il link a "+nome+"."+note);showLink(nome+" "+cognome,link);
    }catch(e){say("personnelStatus","Account non creato: "+e.message);}
    button.disabled=false;
    await loadPersonnel();
  });

  async function adminCall(body){
    const {data,error}=await sb.functions.invoke("admin-users",{body});
    if(error){let m=error.message;try{m=(await error.context.json()).error||m;}catch{}throw new Error(m);}
    if(data?.error)throw new Error(data.error);
    return data.link;
  }
  function showLink(nome,link){
    const d=document.createElement("dialog");d.className="modal";
    d.innerHTML='<header><h2>Link di attivazione</h2></header><div class="modal-body"><p>Manda questo link a <b></b>. Aprendolo sceglierà la propria password.</p><input readonly aria-label="Link di attivazione"><p class="note">Vale una volta sola e scade presto, di solito entro un\'ora. Se scade, premi «Nuovo link» accanto al nome nell\'elenco. Non darlo ad altri: chi lo apre attiva l\'account.</p><div class="row end"><button class="secondary" data-k="x">Chiudi</button><button class="secondary" data-k="c">Copia</button><button class="primary" data-k="s">Condividi</button></div></div>';
    d.querySelector("b").textContent=nome;d.querySelector("input").value=link;if(!navigator.share)d.querySelector("[data-k=s]").remove();
    d.onclose=()=>d.remove();
    d.onclick=e=>{const k=e.target.dataset?.k;if(k==="x")d.close();
      if(k==="c")navigator.clipboard.writeText(link).then(()=>window.VVFChat.toast("Link copiato."),()=>d.querySelector("input").select());
      if(k==="s")navigator.share({title:"Ispettore",text:"Attiva il tuo account:",url:link}).catch(()=>{});};
    document.body.append(d);d.showModal();
  }

  // Installazione sul telefono o sul computer
  let installEvent=null;
  const standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
  document.querySelectorAll(".install").forEach(b=>{b.hidden=standalone;b.onclick=async()=>{
    if(installEvent){installEvent.prompt();await installEvent.userChoice;installEvent=null;return;}
    const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
    alert(ios?"Su iPhone e iPad: apri questa pagina in Safari, premi il pulsante Condividi (quadrato con la freccia) e scegli «Aggiungi alla schermata Home».":"Apri questa pagina in Chrome o Edge, apri il menu del browser e scegli «Installa app» o «Aggiungi a schermata Home».");
  };});
  addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvent=e;});
  addEventListener("appinstalled",()=>document.querySelectorAll(".install").forEach(b=>b.hidden=true));

  boot();

  navigator.serviceWorker?.addEventListener("message",e=>{
    if(e.data?.vvfNotice&&profile&&profile.role!=="ispettore_designato"){loadOfficial();return;}
    if(!e.data?.vvfOpen||!profile)return;const q=new URL(e.data.vvfOpen).searchParams,id=q.get("conversation");
    document.querySelector('.tab[data-tab="'+(id?"messages":"official")+'"]')?.click();if(id)window.VVFChat.open(id);else loadOfficial();
  });
  if("serviceWorker" in navigator)
    window.addEventListener("load",async()=>{
      // Aggiornamento automatico: la nuova versione si carica da sola, ma mai mentre si sta scrivendo.
      const had=!!navigator.serviceWorker.controller;let waiting=false;
      const swap=()=>{if(waiting&&!document.getElementById("txt")?.value&&!document.querySelector(".recbar,.attached,dialog[open]"))location.reload();};
      navigator.serviceWorker.addEventListener("controllerchange",()=>{if(had){waiting=true;swap();}});
      try{const reg=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});reg.update().catch(()=>{});
        document.addEventListener("visibilitychange",()=>{if(!document.hidden)reg.update().catch(()=>{});swap();});}catch{}
    });

})();

