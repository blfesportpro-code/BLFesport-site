/* BLFesport — profil, pseudo verrouillé et photo de profil */
(() => {
  "use strict";
  const API = "https://blfesport-airtable-api.enzo-reuziault.workers.dev/api/predictions";
  const SUPABASE_URL = "https://qaamyuiwhnarkrpmfahk.supabase.co";
  const SUPABASE_KEY = "sb_publishable_HHMdnbjXq7BzmG4ApQRyYA_8jg3SH0s";
  const AVATAR_BUCKET = "profile-avatars";
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const client = window.BLF_SUPABASE_CLIENT || (window.BLF_SUPABASE_CLIENT = window.supabase?.createClient ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null);
  const authPanel=$("#profileAuthPanel"), dashboard=$("#profileDashboard"), authMessage=$("#profileAuthMessage");
  const emailInput=$("#profileEmail"), passwordInput=$("#profilePassword"), sendButton=$("#profilePasswordSubmit"), resetButton=$("#profilePasswordReset"), pseudoInput=$("#profilePseudo");
  const saveMessage=$("#profileSaveMessage"), pseudoStatus=$("#profilePseudoStatus");
  const roleForPseudo = value => {
    const key=String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
    if(key==="bifyud_"||key==="bifyud") return "FONDATEUR";
    if(key==="zaiox"||key==="zaiox_gaming") return "GÉRANT STAFF";
    return "";
  };
  const updateRoleBadge = value => {
    const badge=$("#profileRoleBadge");
    if(!badge) return;
    const role=roleForPseudo(value);
    badge.textContent=role;
    badge.hidden=!role;
  };
  let authMode="login", currentSession=null, currentProfile=null;

  const say = m => { if(authMessage) authMessage.textContent=m; };
  const saveSay = m => { if(saveMessage) saveMessage.textContent=m; };
  const dateLabel = v => { const d=new Date(v); return Number.isNaN(d.getTime()) ? "Date non renseignée" : new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"short",year:"numeric"}).format(d); };
  const setAvatar = url => {
    ["#profileAvatar","#profileAvatarPreview"].forEach(sel=>{
      const el=$(sel); if(!el) return;
      el.textContent="";
      el.style.setProperty("--profile-avatar-image",url ? 'url("'+String(url).replace(/["\\]/g,"")+'")' : "none");
      el.style.backgroundImage=url ? 'url("'+String(url).replace(/["\\]/g,"")+'")' : "none","important");
      el.style.backgroundSize="cover";
      el.style.backgroundPosition="center";
      el.style.backgroundRepeat="no-repeat";
      el.classList.toggle("has-photo",Boolean(url));
      if(!url) el.textContent=(currentProfile?.pseudo || "BLF").slice(0,2).toUpperCase();
    });
    const headerLink=$("#blfUserAvatarLink");
    const headerLabel=$("#blfUserAvatarLinkLabel");
    if(headerLink){
      headerLink.style.setProperty("--profile-avatar-image",url ? 'url("'+String(url).replace(/["\\]/g,"")+'")' : "none");
      headerLink.style.backgroundImage=url ? 'url("'+String(url).replace(/["\\]/g,"")+'")' : "none","important");
      headerLink.style.backgroundSize="cover";
      headerLink.style.backgroundPosition="center";
      headerLink.classList.toggle("has-photo",Boolean(url));
      if(headerLabel) headerLabel.textContent=url ? "" : (currentProfile?.pseudo || "BLF").slice(0,2).toUpperCase();
    }
  };
  document.querySelectorAll("[data-profile-mode]").forEach(b=>b.addEventListener("click",()=>{
    authMode=b.dataset.profileMode==="signup"?"signup":"login";
    document.querySelectorAll("[data-profile-mode]").forEach(x=>{const on=x===b;x.classList.toggle("is-active",on);x.setAttribute("aria-pressed",String(on));});
    if(sendButton) sendButton.textContent=authMode==="signup"?"CRÉER MON COMPTE":"SE CONNECTER";
    if(passwordInput) passwordInput.autocomplete=authMode==="signup"?"new-password":"current-password";
    say(authMode==="signup"?"Choisis une adresse e-mail et un mot de passe d'au moins 8 caractères.":"Entre l'adresse e-mail et le mot de passe de ton compte.");
  }));
  sendButton?.addEventListener("click",async()=>{
    const email=(emailInput?.value||"").trim();
    const password=passwordInput?.value||"";
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){say("Entre une adresse e-mail valide.");return;}
    if(password.length<8){say("Ton mot de passe doit contenir au moins 8 caractères.");return;}
    if(!client){say("Le service de connexion n'a pas pu être chargé.");return;}
    sendButton.disabled=true;
    try{
      if(authMode==="signup"){
        const {data,error}=await client.auth.signUp({email,password});
        if(error) throw error;
        if(data.session) say("Compte créé et connexion réussie. Chargement de ton profil…");
        else say("Compte créé. Vérifie ta boîte mail pour confirmer ton adresse, puis connecte-toi ici.");
      }else{
        const {error}=await client.auth.signInWithPassword({email,password});
        if(error) throw error;
        say("Connexion réussie. Chargement de ton profil…");
      }
    }catch(e){say(e.message||"Impossible de continuer.");}
    finally{sendButton.disabled=false;}
  });
  resetButton?.addEventListener("click",async()=>{
    const email=(emailInput?.value||"").trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){say("Entre ton adresse e-mail avant de demander une réinitialisation.");return;}
    resetButton.disabled=true;
    try{
      const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
      if(error) throw error;
      say("E-mail de réinitialisation envoyé. Ouvre le lien, définis ton mot de passe, puis reviens dans l’application.");
    }catch(e){say(e.message||"Impossible d'envoyer l'e-mail de réinitialisation.");}
    finally{resetButton.disabled=false;}
  });

  async function loadProfile(session){
    currentSession=session||null;
    const connected=Boolean(session?.user);
    authPanel?.classList.toggle("profile-hidden",connected);
    dashboard?.classList.toggle("profile-hidden",!connected);
    if(!connected) return;
    $("#profileEmailLabel") && ($("#profileEmailLabel").textContent=session.user.email||"");
    const historyHost=$("#profileHistory");
    if(historyHost) historyHost.innerHTML='<p class="profile-muted">Chargement de ton historique…</p>';
    try{
      let {data:profile,error}=await client.from("profiles").select("id,pseudo,avatar_url").eq("id",session.user.id).maybeSingle();
      if(error) throw error;
      if(!profile){
        let legacyPseudo="";
        try { legacyPseudo=localStorage.getItem("blfesport_prediction_pseudo")||""; } catch {}
        // Si le navigateur ne possède plus l'ancien pseudo, tente de le récupérer
        // depuis les pronostics historiques associés au compte.
        if(!legacyPseudo){
          try {
            const legacyResponse=await fetch(API,{cache:"no-store",headers:{authorization:"Bearer "+session.access_token}});
            const legacyPayload=await legacyResponse.json();
            if(legacyResponse.ok && Array.isArray(legacyPayload.myPredictions)){
              legacyPseudo=String(legacyPayload.myPredictions.map(x=>x.pseudo||"").find(Boolean)||"").trim();
            }
          } catch {}
        }
        if(legacyPseudo){
          const inserted=await client.from("profiles").insert({id:session.user.id,pseudo:legacyPseudo.trim()}).select("id,pseudo,avatar_url").single();
          if(inserted.error && inserted.error.code!=="23505") throw inserted.error;
          if(inserted.data) profile=inserted.data;
          else {
            const retry=await client.from("profiles").select("id,pseudo,avatar_url").eq("id",session.user.id).single();
            if(retry.error) throw retry.error;
            profile=retry.data;
          }
        }
      }
      const response=await fetch(API,{cache:"no-store",headers:{authorization:"Bearer "+session.access_token}});
      const payload=await response.json();
      if(!response.ok) throw new Error(payload.error||"Impossible de charger tes statistiques.");
      const predictions=Array.isArray(payload.myPredictions)?payload.myPredictions:[];
      currentProfile=profile||null;
      const pseudo=profile?.pseudo||"";
      if(pseudoInput){pseudoInput.value=pseudo;pseudoInput.readOnly=Boolean(pseudo);pseudoInput.disabled=Boolean(pseudo);}
      const savePseudo=$("#profileSavePseudo");
      if(savePseudo) savePseudo.hidden=Boolean(pseudo);
      if(pseudoStatus) pseudoStatus.textContent=pseudo?"Pseudo verrouillé définitivement.":"Choisis ton pseudo : il ne pourra plus être modifié après validation.";
      $("#profileDisplayName") && ($("#profileDisplayName").textContent=pseudo||"Mon profil");
      updateRoleBadge(pseudo);
      setAvatar(profile?.avatar_url||"");
      const points=predictions.reduce((s,x)=>s+(Number(x.points)||0),0);
      const wins=predictions.filter(x=>String(x.status||"").toLowerCase()==="gagné").length;
      const losses=predictions.filter(x=>String(x.status||"").toLowerCase()==="perdu").length;
      const completed=wins+losses, rate=completed?Math.round(wins/completed*100):0;
      const leaderboard=Array.isArray(payload.leaderboard)?payload.leaderboard:[];
      const rank=leaderboard.find(x=>String(x.pseudo||"").toLowerCase()===pseudo.toLowerCase());
      $("#profilePoints") && ($("#profilePoints").textContent=String(points));
      $("#profileCount") && ($("#profileCount").textContent=String(predictions.length));
      $("#profileWins") && ($("#profileWins").textContent=String(wins));
      $("#profileRate") && ($("#profileRate").textContent=rate+"%");
      $("#profileRank") && ($("#profileRank").textContent=rank?.rank?"#"+rank.rank:"—");
      if(!predictions.length){if(historyHost) historyHost.innerHTML='<p class="profile-muted">Aucun pronostic enregistré pour le moment.</p>';}
      else if(historyHost) historyHost.innerHTML=predictions.map(x=>{
        const opponent=String(x.opponent||x.matchId||"Match").replace(/\s*\([^)]*\)/g,"").trim();
        const status=String(x.status||"En attente"), cls=status.toLowerCase()==="gagné"?"is-win":status.toLowerCase()==="perdu"?"is-loss":"";
        return '<div class="profile-history-row"><span><strong>'+esc(opponent)+'</strong><small>'+esc(dateLabel(x.date))+'</small></span><span class="profile-history-choice">'+(x.winner==="blf"?"BLFesport":esc(opponent))+'</span><b class="profile-history-result '+cls+'">'+esc(status)+' · '+(Number(x.points)||0)+' pt</b></div>';
      }).join("");
    }catch(e){
      if(historyHost) historyHost.innerHTML='<p class="profile-muted">'+esc(e.message||"Erreur de chargement.")+'</p>';
    }
  }

  $("#profileSavePseudo")?.addEventListener("click",async()=>{
    const pseudo=(pseudoInput?.value||"").trim();
    if(!currentSession?.user){saveSay("Connecte-toi pour enregistrer ton pseudo.");return;}
    if(pseudo.length<2||pseudo.length>18||! /^[\p{L}\p{N}_ .-]+$/u.test(pseudo)){saveSay("Pseudo invalide : 2 à 18 caractères, lettres, chiffres, espace, point, tiret ou underscore.");return;}
    const button=$("#profileSavePseudo"); button.disabled=true;
    try{
      const {data,error}=await client.from("profiles").insert({id:currentSession.user.id,pseudo}).select("id,pseudo,avatar_url").single();
      if(error){
        if(error.code==="23505") throw new Error("Un profil existe déjà pour ce compte. Actualise la page.");
        throw error;
      }
      currentProfile=data; pseudoInput.readOnly=true; pseudoInput.disabled=true; button.hidden=true;
      if(pseudoStatus) pseudoStatus.textContent="Pseudo verrouillé définitivement.";
      $("#profileDisplayName") && ($("#profileDisplayName").textContent=pseudo);
      updateRoleBadge(pseudo);
      setAvatar(data.avatar_url||""); saveSay("Pseudo enregistré et verrouillé sur ton compte.");
    }catch(e){saveSay(e.message||"Impossible d'enregistrer le pseudo.");}
    finally{button.disabled=false;}
  });

  $("#profileUploadAvatar")?.addEventListener("click",async()=>{
    const file=$("#profileAvatarFile")?.files?.[0];
    if(!currentSession?.user){saveSay("Connecte-toi pour modifier ta photo.");return;}
    if(!file){saveSay("Choisis d'abord une image.");return;}
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>2*1024*1024){saveSay("Image invalide : PNG, JPG ou WebP de 2 Mo maximum.");return;}
    if(!currentProfile?.pseudo){saveSay("Enregistre d'abord ton pseudo.");return;}
    const button=$("#profileUploadAvatar");button.disabled=true;
    try{
      const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
      const path=currentSession.user.id+"/avatar."+ext;
      const {error:uploadError}=await client.storage.from(AVATAR_BUCKET).upload(path,file,{upsert:true,contentType:file.type,cacheControl:"3600"});
      if(uploadError) throw uploadError;
      const {data:publicData}=client.storage.from(AVATAR_BUCKET).getPublicUrl(path);
      const avatarUrl=publicData.publicUrl+"?v="+Date.now();
      const {data,error}=await client.from("profiles").update({avatar_url:avatarUrl}).eq("id",currentSession.user.id).select("id,pseudo,avatar_url").single();
      if(error) throw error;
      currentProfile=data;setAvatar(avatarUrl);saveSay("Photo de profil mise à jour.");
      const picker=$("#profileAvatarFile");if(picker) picker.value="";
    }catch(e){saveSay(e.message||"Impossible d'enregistrer la photo.");}
    finally{button.disabled=false;}
  });

  $("#profileSignOut")?.addEventListener("click",async()=>{
    const {error}=await client.auth.signOut();
    if(error) saveSay(error.message);
    else{currentSession=null;currentProfile=null;dashboard?.classList.add("profile-hidden");authPanel?.classList.remove("profile-hidden");say("Tu es déconnecté. Les pronostics publics restent accessibles.");}
  });
  if(!client){say("Le service de connexion n'a pas pu être chargé. Actualise la page.");return;}
  client.auth.getSession().then(({data,error})=>{if(error)say(error.message);loadProfile(data?.session||null);});
  const recoveryPanel=$("#profilePasswordRecovery");
  const recoveryMessage=$("#profileRecoveryMessage");
  const recoverySay=m=>{if(recoveryMessage) recoveryMessage.textContent=m;};
  $("#profileSaveNewPassword")?.addEventListener("click",async()=>{
    const password=$("#profileNewPassword")?.value||"";
    const confirmation=$("#profileNewPasswordConfirm")?.value||"";
    if(password.length<8){recoverySay("Le mot de passe doit contenir au moins 8 caractères.");return;}
    if(password!==confirmation){recoverySay("Les deux mots de passe ne correspondent pas.");return;}
    const button=$("#profileSaveNewPassword");button.disabled=true;
    try{
      const {error}=await client.auth.updateUser({password});
      if(error) throw error;
      recoverySay("Mot de passe enregistré ! Tu peux maintenant te connecter avec ton adresse e-mail et ce nouveau mot de passe.");
      $("#profileNewPassword").value="";
      $("#profileNewPasswordConfirm").value="";
      setTimeout(()=>{
        recoveryPanel?.classList.add("profile-hidden");
        authPanel?.classList.remove("profile-hidden");
        dashboard?.classList.add("profile-hidden");
        say("Ton mot de passe a été modifié. Connecte-toi avec tes nouveaux identifiants.");
        client.auth.signOut();
      },1200);
    }catch(e){recoverySay(e.message||"Impossible de modifier le mot de passe.");}
    finally{button.disabled=false;}
  });
  client.auth.onAuthStateChange((event,session)=>{
    if(event==="PASSWORD_RECOVERY"){
      authPanel?.classList.add("profile-hidden");
      dashboard?.classList.add("profile-hidden");
      recoveryPanel?.classList.remove("profile-hidden");
      recoverySay("Définis ton nouveau mot de passe ci-dessous.");
      return;
    }
    if(event==="SIGNED_OUT") recoveryPanel?.classList.add("profile-hidden");
    if(!recoveryPanel?.classList.contains("profile-hidden")) return;
    loadProfile(session);
  });
  $("#year") && ($("#year").textContent=new Date().getFullYear());
})();