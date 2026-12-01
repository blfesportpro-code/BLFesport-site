/* BLFesport — Predictions Center : vote du vainqueur */
(() => {
  "use strict";
  const API = "https://blfesport-airtable-api.enzo-reuziault.workers.dev/api/predictions";
  const SUPABASE_URL = "https://qaamyuiwhnarkrpmfahk.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_HHMdnbjXq7BzmG4ApQRyYA_8jg3SH0s";
  const supabaseClient = window.supabase?.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    : null;
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
  const normalizeTeamName = value => String(value || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  const teamLogo = name => {
    const logos = window.BLF_DATA?.opponentLogos || {};
    const wanted = normalizeTeamName(name);
    const entry = Object.entries(logos).find(([team]) => normalizeTeamName(team) === wanted);
    return entry?.[1] || "assets/nologo.png";
  };
  const dateLabel = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date à confirmer" :
      new Intl.DateTimeFormat("fr-FR", {
        weekday:"short",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"
      }).format(date);
  };
  let participantId = (() => {
    try {
      let id = localStorage.getItem("blfesport_prediction_participant");
      if (!id || !/^[a-zA-Z0-9-]{20,64}$/.test(id)) {
        id = crypto.randomUUID().replace(/-/g,"");
        localStorage.setItem("blfesport_prediction_participant",id);
      }
      return id;
    } catch { return crypto.randomUUID().replace(/-/g,""); }
  })();
  const recoveryField = $("#predictionRecoveryCode");
  const recoveryMessage = $("#predictionRecoveryMessage");
  const refreshRecoveryCode = () => {
    if (recoveryField) recoveryField.value = "BLF-" + participantId;
  };
  refreshRecoveryCode();
  $("#predictionCopyRecovery")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(recoveryField.value);
      if (recoveryMessage) recoveryMessage.textContent = "Code copié. Conserve-le dans un endroit privé.";
    } catch {
      recoveryField?.select();
      if (recoveryMessage) recoveryMessage.textContent = "Sélectionne le code puis copie-le manuellement.";
    }
  });

  const matchesHost = $("#predictionMatches");
  const leaderboardHost = $("#predictionLeaderboard");
  if (!matchesHost || !leaderboardHost) return;
  let currentMatches = [];
  let myPredictions = [];
  let profileOpen = false;
  const profileButton = $("#predictionViewProfile");
  const profileDashboard = $("#predictionProfileDashboard");
  const accountToggle = $("#predictionManageProfile");
  const accountMenu = $("#predictionAccountMenu");
  let accountMenuOpen = false;
  const openAccountMenu = () => {
    accountMenuOpen = true;
    if (accountMenu) accountMenu.hidden = false;
    if (accountToggle) accountToggle.setAttribute("aria-expanded","true");
  };
  accountToggle?.addEventListener("click", () => {
    accountMenuOpen = !accountMenuOpen;
    if (accountMenu) accountMenu.hidden = !accountMenuOpen;
    if (accountToggle) accountToggle.setAttribute("aria-expanded",String(accountMenuOpen));
  });

  const authStatus = $("#predictionAuthStatus");
  const emailInput = $("#predictionEmail");
  const sendMagicLinkButton = $("#predictionSendMagicLink");
  const signOutButton = $("#predictionSignOut");
  const setAuthStatus = message => {
    if (authStatus) authStatus.textContent = message;
  };
  const getAccessToken = async () => {
    if (!supabaseClient) throw new Error("Le service de connexion n'a pas pu être chargé. Actualise la page.");
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    return data.session?.access_token || null;
  };
  const loginFields = $("#predictionLoginFields");
  const identitySection = $("#predictionIdentitySection");
  const pseudoInput = $("#predictionPseudo");
  const updateAuthUI = session => {
    const connected = Boolean(session?.user);
    if (loginFields) loginFields.hidden = connected;
    if (emailInput) emailInput.hidden = connected;
    if (sendMagicLinkButton) sendMagicLinkButton.hidden = connected;
    if (signOutButton) signOutButton.hidden = !connected;
    if (identitySection) {
      identitySection.hidden = connected && Boolean((pseudoInput?.value || "").trim());
    }
    if (authStatus && connected) {
      authStatus.textContent = "Connecté avec " + (session.user.email || "ton adresse e-mail") + ".";
    }
    if (!connected && authStatus && !authStatus.textContent) {
      authStatus.textContent = "Connecte-toi par e-mail pour accéder à tes pronostics.";
    }
  };

  sendMagicLinkButton?.addEventListener("click", async () => {
    const email = (emailInput?.value || "").trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthStatus("Entre une adresse e-mail valide.");
      return;
    }
    if (!supabaseClient) {
      setAuthStatus("Le service de connexion n'a pas pu être chargé. Actualise la page.");
      return;
    }
    sendMagicLinkButton.disabled = true;
    try {
      const { error } = await supabaseClient.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.href.split("#")[0] }
      });
      if (error) throw error;
      setAuthStatus("Lien de connexion envoyé. Consulte ta boîte mail et ouvre le lien sur ce site.");
    } catch (error) {
      setAuthStatus(error.message || "Impossible d'envoyer le lien de connexion.");
    } finally {
      sendMagicLinkButton.disabled = false;
    }
  });

  signOutButton?.addEventListener("click", async () => {
    if (!supabaseClient) return;
    const { error } = await supabaseClient.auth.signOut();
    if (error) setAuthStatus(error.message);
    else {
      updateAuthUI(null);
      setAuthStatus("Tu es déconnecté.");
      matchesHost.innerHTML = '<div class="empty-state">Connecte-toi pour consulter les pronostics.</div>';
      leaderboardHost.innerHTML = '<div class="empty-state">Connecte-toi pour voir le classement.</div>';
    }
  });

  const legacyRecoveryInput = $("#predictionRestoreCode");
  if (legacyRecoveryInput && !legacyRecoveryInput.value) {
    legacyRecoveryInput.value = "BLF-" + participantId;
  }
  $("#predictionRestoreProfile")?.addEventListener("click", async () => {
    const recoveryCode = (legacyRecoveryInput?.value || "").trim().toUpperCase();
    if (!/^BLF-[a-zA-Z0-9-]{20,64}$/.test(recoveryCode)) {
      setAuthStatus("Entre ton ancien code BLF complet pour récupérer tes pronostics.");
      return;
    }
    try {
      const token = await getAccessToken();
      if (!token) {
        setAuthStatus("Connecte-toi d'abord avec le lien reçu par e-mail.");
        return;
      }
      const response = await fetch(API + "/migrate", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "authorization": "Bearer " + token
        },
        body: JSON.stringify({ recoveryCode })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Récupération du profil impossible.");
      setAuthStatus(result.message || "Récupération du profil terminée. Actualisation de tes pronostics…");
      await loadPredictions();
    } catch (error) {
      setAuthStatus(error.message || "Récupération du profil impossible.");
    }
  });
  const leaderboardButton = $("#predictionViewLeaderboard");
  const leaderboardContent = $("#predictionLeaderboardContent");
  let leaderboardOpen = false;
  leaderboardButton?.addEventListener("click", () => {
    leaderboardOpen = !leaderboardOpen;
    if (leaderboardContent) leaderboardContent.hidden = !leaderboardOpen;
    if (leaderboardButton) {
      leaderboardButton.textContent = leaderboardOpen ? "MASQUER LE CLASSEMENT" : "VOIR LE CLASSEMENT";
      leaderboardButton.setAttribute("aria-expanded", String(leaderboardOpen));
    }
  });
  profileButton?.addEventListener("click", () => {
    profileOpen = !profileOpen;
    if (profileDashboard) profileDashboard.hidden = !profileOpen;
    if (profileButton) profileButton.textContent = profileOpen ? "MASQUER MON PROFIL" : "VOIR MON PROFIL";
    renderProfile();
  });
  const renderProfile = () => {
    const hasIdentity = Boolean(participantId);
    if (profileButton) profileButton.hidden = !hasIdentity;
    if (!profileDashboard || !profileOpen) return;
    const recoveredPseudo = myPredictions
      .map(item => String(item.pseudo || "").trim())
      .find(Boolean);
    const profilePseudo = recoveredPseudo ||
      ($("#predictionPseudo")?.value || "").trim() ||
      (() => { try { return localStorage.getItem("blfesport_prediction_pseudo") || ""; } catch { return ""; } })() ||
      "Mon profil";
    const points = myPredictions.reduce((sum,item) => sum + (Number(item.points) || 0),0);
    const wins = myPredictions.filter(item => String(item.status || "").toLowerCase() === "gagné").length;
    const losses = myPredictions.filter(item => String(item.status || "").toLowerCase() === "perdu").length;
    const el = id => document.getElementById(id);
    if (el("predictionProfileName")) el("predictionProfileName").textContent = profilePseudo;
    if (el("predictionProfilePoints")) el("predictionProfilePoints").textContent = points;
    if (el("predictionProfileCount")) el("predictionProfileCount").textContent = myPredictions.length;
    if (el("predictionProfileWins")) el("predictionProfileWins").textContent = wins;
    if (el("predictionProfileLosses")) el("predictionProfileLosses").textContent = losses;
    const history = el("predictionProfileHistory");
    if (history) history.innerHTML = myPredictions.length ? myPredictions.map(item =>
      '<div class="prediction-history-row"><span><strong>' + esc(item.opponent || item.matchId || "Match") +
      '</strong><small>' + esc(item.date ? dateLabel(item.date) : "Date non renseignée") +
      '</small></span><span class="prediction-history-choice">' +
      (item.winner === "blf" ? "BLFesport" : esc(item.opponent || "Adversaire")) +
      '</span><b class="prediction-history-result ' +
      (String(item.status || "").toLowerCase() === "gagné" ? "is-win" :
       String(item.status || "").toLowerCase() === "perdu" ? "is-loss" : "") + '">' +
      esc(item.status || "En attente") + ' · ' + (Number(item.points) || 0) + ' pt</b></div>'
    ).join("") : '<p>Aucun pronostic enregistré pour le moment.</p>';
  };
  let busyMatchId = "";
  async function loadPredictions() {
    try {
      const token = await getAccessToken();
      if (!token) {
        matchesHost.innerHTML = '<div class="empty-state">Connecte-toi dans « Gérer mon profil » pour consulter les pronostics.</div>';
        leaderboardHost.innerHTML = '<div class="empty-state">Connecte-toi pour voir le classement.</div>';
        return;
      }
      const response = await fetch(API,{cache:"no-store",headers:{authorization:"Bearer " + token}});
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Service temporairement indisponible.");
      currentMatches = Array.isArray(payload.matches) ? payload.matches : [];
      myPredictions = Array.isArray(payload.myPredictions) ? payload.myPredictions : [];

      // Après migration, récupère le pseudo historique depuis les anciens pronostics.
      const recoveredPseudo = myPredictions
        .map(item => String(item.pseudo || "").trim())
        .find(Boolean);
      const pseudoInput = $("#predictionPseudo");
      if (pseudoInput && recoveredPseudo) {
        pseudoInput.value = recoveredPseudo;
        try { localStorage.setItem("blfesport_prediction_pseudo", recoveredPseudo); } catch {}
      } else if (pseudoInput && !pseudoInput.value) {
        try { pseudoInput.value = localStorage.getItem("blfesport_prediction_pseudo") || ""; } catch {}
      }
      const activeSession = (await supabaseClient.auth.getSession()).data?.session || null;
      updateAuthUI(activeSession);

      renderMatches();
      renderProfile();
      renderLeaderboard(payload.leaderboard || []);
      const totals = $("#predictionTotals");
      if (totals) totals.textContent = (payload.totals?.participants || 0) + " participants · " +
        (payload.totals?.predictions || 0) + " votes enregistrés";
    } catch (error) {
      matchesHost.innerHTML = '<div class="empty-state">Le centre de pronostics est momentanément indisponible. Réessaie dans quelques instants.</div>';
      leaderboardHost.innerHTML = '<div class="empty-state">Classement indisponible pour le moment.</div>';
      console.error("BLF Predictions:",error);
    }
  }
  function renderMatches() {
    if (!currentMatches.length) {
      matchesHost.innerHTML = '<div class="prediction-empty"><span>◷</span><strong>Aucun match ouvert aux pronostics</strong><p>Les votes apparaîtront automatiquement dès qu’un prochain match sera programmé.</p></div>';
      return;
    }
    matchesHost.innerHTML = currentMatches.map(match => {
      const previous = myPredictions.find(item => item.matchId === match.id);
      const voteCounts = match.votes || {};
      const blfVotes = Math.max(0,Number(voteCounts.blf) || 0);
      const opponentVotes = Math.max(0,Number(voteCounts.opponent) || 0);
      const total = blfVotes + opponentVotes;
      const blfPercent = total ? Math.round(blfVotes / total * 100) : 0;
      const opponentPercent = total ? 100 - blfPercent : 0;
      const closed = Boolean(match.closed) ||
        Number(match.timestamp || new Date(match.date).getTime()) <= Date.now();
      const disabled = closed || busyMatchId === match.id;
      const selected = previous?.winner || "";
      const resultLine = '<div class="prediction-vote-results">' +
        '<div class="prediction-vote-label"><strong>Votes de la communauté</strong><b>' + total + '</b></div>' +
        '<div class="prediction-vote-track"><span style="width:' + blfPercent + '%"></span></div>' +
        '<div class="prediction-vote-percentages"><span>BLF ' + blfPercent + '%</span><span>' + esc(match.opponent) + ' ' + opponentPercent + '%</span></div>' +
        '</div>';
      const logoButton = (team, winner, logo, extraClass, percent) =>
        '<button type="button" class="prediction-team-choice ' + extraClass +
        (selected === winner ? ' is-selected' : '') + '" data-match-id="' + esc(match.id) +
        '" data-winner="' + winner + '" aria-label="Voter pour ' + esc(team) + '" ' +
        (disabled ? 'disabled' : '') + '>' +
        '<img src="' + esc(logo) + '" alt="" loading="lazy" onerror="this.onerror=null;this.src=\'assets/nologo.png\'">' +
        '<strong>' + esc(team) + '</strong><small>' + (selected === winner ? 'TON CHOIX' : 'VOTER') + '</small></button>';
      const buttons = closed
        ? '<div class="prediction-vote-closed">Pronostics fermés</div>'
        : '<div class="prediction-team-choices">' +
          logoButton("BLFesport","blf","assets/blflogo.webp","blf",blfPercent) +
          logoButton(match.opponent,"opponent",teamLogo(match.opponent),"opponent",opponentPercent) +
          '</div>';
      return '<article class="prediction-match-card">' +
        '<div class="prediction-match-meta"><span>' + esc(match.roster || "BLFesport") + '</span><span>' + esc(match.format || "BO5") + '</span></div>' +
        '<div class="prediction-match-bottom"><time>' + esc(dateLabel(match.date)) + '</time><span class="prediction-vote-status">' + (closed ? "FERMÉ" : "VOTE OUVERT") + '</span></div>' +
        buttons + resultLine +
        (selected ? '<p class="prediction-vote-confirmation">Ton choix actuel : <strong>' + (selected === "blf" ? "BLFesport" : esc(match.opponent)) + '</strong>. Tu peux le modifier avant le début du match.</p>' : '') +
        '<p class="prediction-card-message" data-message-for="' + esc(match.id) + '" aria-live="polite"></p>' +
        '</article>';
    }).join("");
    matchesHost.querySelectorAll("[data-winner]").forEach(button => {
      button.addEventListener("click",() => submitVote(button.dataset.matchId,button.dataset.winner));
    });
  }
  async function submitVote(matchId,winner) {
    const match = currentMatches.find(item => item.id === matchId);
    if (!match || !["blf","opponent"].includes(winner) || busyMatchId) return;
    const pseudo = ($("#predictionPseudo")?.value || "").trim();
    const message = matchesHost.querySelector('[data-message-for="' + CSS.escape(matchId) + '"]');
    if (pseudo.length < 2 || pseudo.length > 18) {
      openAccountMenu();
      if (recoveryMessage) recoveryMessage.textContent = "Pour voter, commence par choisir ton pseudo (2 à 18 caractères) dans ton espace personnel.";
      if (message) {
        message.textContent = "Ouvre « Gérer mon profil » et indique ton pseudo pour voter.";
        message.className = "prediction-card-message is-error";
      }
      window.setTimeout(() => $("#predictionPseudo")?.focus(),80);
      return;
    }
    busyMatchId = matchId;
    renderMatches();
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Connecte-toi avec le lien reçu par e-mail avant de voter.");
      const response = await fetch(API,{
        method:"POST",
        headers:{"content-type":"application/json","authorization":"Bearer " + token},
        body:JSON.stringify({matchId,pseudo,participant:participantId,winner})
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible d’enregistrer le vote.");
      try { localStorage.setItem("blfesport_prediction_pseudo",pseudo); } catch {}
      await loadPredictions();
      const updatedMessage = matchesHost.querySelector('[data-message-for="' + CSS.escape(matchId) + '"]');
      if (updatedMessage) {
        updatedMessage.textContent = result.updated ? "Ton vote a été modifié." : "Ton vote est enregistré !";
        updatedMessage.className = "prediction-card-message is-success";
      }
    } catch (error) {
      const currentMessage = matchesHost.querySelector('[data-message-for="' + CSS.escape(matchId) + '"]');
      if (currentMessage) {
        currentMessage.textContent = error.message;
        currentMessage.className = "prediction-card-message is-error";
      }
    } finally {
      busyMatchId = "";
      renderMatches();
    }
  }
  function renderLeaderboard(rows) {
    if (!rows.length) {
      leaderboardHost.innerHTML = '<div class="prediction-empty prediction-empty-small"><span>✦</span><strong>Le classement commence ici</strong><p>Sois parmi les premiers à voter.</p></div>';
      return;
    }
    leaderboardHost.innerHTML = rows.map(item =>
      '<div class="prediction-rank-row' + (item.rank <= 3 ? ' is-top' : '') + '">' +
      '<span class="prediction-rank-number">' + String(item.rank).padStart(2,"0") + '</span>' +
      '<span class="prediction-rank-name"><strong>' + esc(item.pseudo) + '</strong><small>' + esc(item.pronostics) + ' votes terminés</small></span>' +
      '<strong class="prediction-rank-points">' + esc(item.points) + ' <small>PTS</small></strong></div>'
    ).join("");
  }
  if (supabaseClient) {
    supabaseClient.auth.getSession().then(({ data, error }) => {
      if (error) setAuthStatus(error.message);
      updateAuthUI(data?.session || null);
      if (data?.session) loadPredictions();
      else {
        matchesHost.innerHTML = '<div class="empty-state">Connecte-toi dans « Gérer mon profil » pour consulter les pronostics.</div>';
        leaderboardHost.innerHTML = '<div class="empty-state">Connecte-toi pour voir le classement.</div>';
      }
    });
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      updateAuthUI(session);
      if (session) loadPredictions();
      else {
        matchesHost.innerHTML = '<div class="empty-state">Connecte-toi dans « Gérer mon profil » pour consulter les pronostics.</div>';
        leaderboardHost.innerHTML = '<div class="empty-state">Connecte-toi pour voir le classement.</div>';
      }
    });
  } else {
    setAuthStatus("Le service de connexion n'a pas pu être chargé. Actualise la page.");
  }
  window.setInterval(() => {
    if (supabaseClient) loadPredictions();
  },20000);
})();
