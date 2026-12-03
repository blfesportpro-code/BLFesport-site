/* BLFesport — page profil et statistiques personnelles */
(() => {
  "use strict";
  const API = "https://blfesport-airtable-api.enzo-reuziault.workers.dev/api/predictions";
  const SUPABASE_URL = "https://qaamyuiwhnarkrpmfahk.supabase.co";
  const SUPABASE_KEY = "sb_publishable_HHMdnbjXq7BzmG4ApQRyYA_8jg3SH0s";
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
  const clean = value => String(value || "").replace(/\s*\([^)]*\)/g, "").trim();
  const client = window.supabase?.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;
  const authPanel = $("#profileAuthPanel");
  const dashboard = $("#profileDashboard");
  const authMessage = $("#profileAuthMessage");
  const emailInput = $("#profileEmail");
  const sendButton = $("#profileSendLink");
  const pseudoInput = $("#profilePseudo");
  const saveMessage = $("#profileSaveMessage");
  let authMode = "login";
  let currentSession = null;

  const say = message => { if (authMessage) authMessage.textContent = message; };
  const dateLabel = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date non renseignée" :
      new Intl.DateTimeFormat("fr-FR", {day:"2-digit",month:"short",year:"numeric"}).format(date);
  };
  document.querySelectorAll("[data-profile-mode]").forEach(button => {
    button.addEventListener("click", () => {
      authMode = button.dataset.profileMode === "signup" ? "signup" : "login";
      document.querySelectorAll("[data-profile-mode]").forEach(item => {
        const active = item === button;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      say(authMode === "signup"
        ? "Entre ton e-mail pour recevoir le lien de création de compte."
        : "Entre l'adresse e-mail associée à ton compte.");
    });
  });

  sendButton?.addEventListener("click", async () => {
    const email = (emailInput?.value || "").trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      say("Entre une adresse e-mail valide.");
      return;
    }
    if (!client) {
      say("Le service de connexion n'a pas pu être chargé. Actualise la page.");
      return;
    }
    sendButton.disabled = true;
    try {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: authMode === "signup",
          emailRedirectTo: window.location.origin + window.location.pathname
        }
      });
      if (error) throw error;
      say(authMode === "signup"
        ? "Lien de confirmation envoyé. Ouvre-le depuis ta boîte mail pour activer ton compte."
        : "Lien de connexion envoyé. Consulte ta boîte mail et ouvre le lien sur ce site.");
    } catch (error) {
      say(error.message || "Impossible d'envoyer le lien de connexion.");
    } finally {
      sendButton.disabled = false;
    }
  });

  $("#profileSavePseudo")?.addEventListener("click", () => {
    const pseudo = (pseudoInput?.value || "").trim();
    if (pseudo.length < 2 || pseudo.length > 18) {
      if (saveMessage) saveMessage.textContent = "Ton pseudo doit contenir entre 2 et 18 caractères.";
      return;
    }
    try { localStorage.setItem("blfesport_prediction_pseudo", pseudo); } catch {}
    if ($("#profileDisplayName")) $("#profileDisplayName").textContent = pseudo;
    if ($("#profileAvatar")) $("#profileAvatar").textContent = pseudo.slice(0,2).toUpperCase();
    if (saveMessage) saveMessage.textContent = "Pseudo enregistré. Il sera utilisé pour tes prochains pronostics.";
    loadProfile(currentSession);
  });

  $("#profileSignOut")?.addEventListener("click", async () => {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) {
      if (saveMessage) saveMessage.textContent = error.message;
    } else {
      currentSession = null;
      if (dashboard) dashboard.classList.add("profile-hidden");
      if (authPanel) authPanel.classList.remove("profile-hidden");
      say("Tu es déconnecté. Les pronostics publics restent accessibles.");
    }
  });

  function renderHistory(items) {
    const host = $("#profileHistory");
    if (!host) return;
    if (!items.length) {
      host.innerHTML = '<p class="profile-muted">Aucun pronostic enregistré pour le moment.</p>';
      return;
    }
    host.innerHTML = items.map(item => {
      const opponent = clean(item.opponent) || item.matchId || "Match";
      const choice = item.winner === "blf" ? "BLFesport" : (clean(item.opponent) || "Adversaire");
      const status = String(item.status || "En attente");
      const resultClass = status.toLowerCase() === "gagné" ? "is-win" :
        status.toLowerCase() === "perdu" ? "is-loss" : "";
      return '<div class="profile-history-row"><span><strong>' + esc(opponent) +
        '</strong><small>' + esc(dateLabel(item.date)) + '</small></span><span class="profile-history-choice">' +
        esc(choice) + '</span><b class="profile-history-result ' + resultClass + '">' +
        esc(status) + ' · ' + (Number(item.points) || 0) + ' pt</b></div>';
    }).join("");
  }

  async function loadProfile(session) {
    currentSession = session || null;
    const connected = Boolean(session?.user);
    if (authPanel) authPanel.classList.toggle("profile-hidden", connected);
    if (dashboard) dashboard.classList.toggle("profile-hidden", !connected);
    if (!connected) return;

    if ($("#profileEmailLabel")) $("#profileEmailLabel").textContent = session.user.email || "";
    const historyHost = $("#profileHistory");
    if (historyHost) historyHost.innerHTML = '<p class="profile-muted">Chargement de ton historique…</p>';

    try {
      const response = await fetch(API, {
        cache:"no-store",
        headers: { authorization:"Bearer " + session.access_token }
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Impossible de charger tes statistiques.");
      const predictions = Array.isArray(payload.myPredictions) ? payload.myPredictions : [];
      const leaderboard = Array.isArray(payload.leaderboard) ? payload.leaderboard : [];
      const oldPseudo = predictions.map(item => String(item.pseudo || "").trim()).find(Boolean) || "";
      let savedPseudo = "";
      try { savedPseudo = localStorage.getItem("blfesport_prediction_pseudo") || ""; } catch {}
      const pseudo = savedPseudo || oldPseudo;
      if (pseudoInput && !pseudoInput.value) pseudoInput.value = pseudo;
      const displayName = pseudo || "Mon profil";
      if ($("#profileDisplayName")) $("#profileDisplayName").textContent = displayName;
      if ($("#profileAvatar")) $("#profileAvatar").textContent = (pseudo || session.user.email || "BLF").slice(0,2).toUpperCase();

      const points = predictions.reduce((sum,item) => sum + (Number(item.points) || 0), 0);
      const wins = predictions.filter(item => String(item.status || "").toLowerCase() === "gagné").length;
      const losses = predictions.filter(item => String(item.status || "").toLowerCase() === "perdu").length;
      const completed = wins + losses;
      const rate = completed ? Math.round((wins / completed) * 100) : 0;
      const rankRow = pseudo ? leaderboard.find(item => String(item.pseudo || "").toLowerCase() === pseudo.toLowerCase()) : null;
      if ($("#profilePoints")) $("#profilePoints").textContent = String(points);
      if ($("#profileCount")) $("#profileCount").textContent = String(predictions.length);
      if ($("#profileWins")) $("#profileWins").textContent = String(wins);
      if ($("#profileRate")) $("#profileRate").textContent = rate + "%";
      if ($("#profileRank")) $("#profileRank").textContent = rankRow?.rank ? "#" + rankRow.rank : "—";
      renderHistory(predictions);
    } catch (error) {
      if (historyHost) historyHost.innerHTML = '<p class="profile-muted">' + esc(error.message || "Erreur de chargement.") + '</p>';
    }
  }

  if (!client) {
    say("Le service de connexion n'a pas pu être chargé. Actualise la page.");
    return;
  }
  client.auth.getSession().then(({data,error}) => {
    if (error) say(error.message);
    loadProfile(data?.session || null);
  });
  client.auth.onAuthStateChange((_event, session) => loadProfile(session));
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();
})();
