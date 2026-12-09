/* BLFesport — Predictions Center : vote du vainqueur */
(() => {
  "use strict";
  const API = "https://blfesport-airtable-api.enzo-reuziault.workers.dev/api/predictions";
  const SUPABASE_URL = "https://qaamyuiwhnarkrpmfahk.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_HHMdnbjXq7BzmG4ApQRyYA_8jg3SH0s";
  const supabaseClient = window.BLF_SUPABASE_CLIENT || (window.BLF_SUPABASE_CLIENT =
    window.supabase?.createClient
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
      : null);
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
  const cleanTeamName = value => String(value || "").replace(/\s*\([^)]*\)/g, "").trim();
  const normalizeRosterLabel = value => /^(?:roster\s*)?c$/i.test(String(value || "").trim()) || /^roster\s*c$/i.test(String(value || "").trim()) || /^roster\s*academique$/i.test(String(value || "").trim()) ? "ROSTER ACADEMIQUE" : String(value || "").trim();
  const extractMatchInfo = value => {
    const source = String(value || "");
    const rosterMatch = source.match(/\bROSTER\s*(DREAM|ACADEMIQUE|A|B|C)\b/i);
    const formatMatch = source.match(/\bBO(3|5|7)\b/i);
    const key = rosterMatch?.[1]?.toUpperCase();
    return {
      roster: key
        ? key === "ACADEMIQUE" || key === "C"
          ? "ROSTER ACADEMIQUE"
          : "ROSTER " + key
        : "",
      format: formatMatch ? "BO" + formatMatch[1] : ""
    };
  };
  const normalizeTeamName = value => cleanTeamName(value).normalize("NFD")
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
  const recoveryMessage = $("#predictionRecoveryMessage");

  const matchesHost = $("#predictionMatches");
  const leaderboardHost = $("#predictionLeaderboard");
  if (!matchesHost || !leaderboardHost) return;
  let currentMatches = [];
  let myPredictions = [];
  const profileDashboard = $("#predictionProfileDashboard");
  const accountSection = $(".prediction-account");
  const accountMenu = $("#predictionAccountMenu");
  const guestCta = $("#predictionGuestCta");
  const guestLogin = $("#predictionGuestLogin");
  let activeSession = null;
  const openAccountMenu = ({ scroll = false } = {}) => {
    if (accountSection) accountSection.hidden = false;
    if (accountMenu) accountMenu.hidden = false;
    if (scroll) window.setTimeout(() => accountSection?.scrollIntoView({ behavior:"smooth", block:"start" }), 60);
  };
  guestLogin?.addEventListener("click", () => openAccountMenu({ scroll:true }));
  if (window.location.hash === "#mon-espace-pronostics") openAccountMenu({ scroll:true });
  document.querySelectorAll(".nav-prediction-link").forEach(link => {
    link.addEventListener("click", event => {
      const currentPage = window.location.pathname.split("/").pop() || "index.html";
      if (currentPage !== "index.html") return;
      event.preventDefault();
      if (window.location.hash !== "#mon-espace-pronostics") window.location.hash = "mon-espace-pronostics";
      openAccountMenu({ scroll:true });
    });
  });

  const authStatus = $("#predictionAuthStatus");
  const emailInput = $("#predictionEmail");
  const passwordInput = $("#predictionPassword");
  const authSubmitButton = $("#predictionPasswordSubmit");
  const signOutButton = $("#predictionSignOut");
  const authModeButtons = document.querySelectorAll("[data-auth-mode]");
  let authMode = "login";
  authModeButtons.forEach(button => button.addEventListener("click", () => {
    authMode = button.dataset.authMode === "signup" ? "signup" : "login";
    authModeButtons.forEach(item => {
      const selected = item.dataset.authMode === authMode;
      item.classList.toggle("is-active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    const hint = $("#predictionAuthHint");
    if (hint) hint.textContent = authMode === "signup"
      ? "Choisis ton e-mail et un mot de passe pour créer ton compte BLFesport."
      : "Entre l'e-mail et le mot de passe de ton compte BLFesport.";
    if (passwordInput) passwordInput.autocomplete = authMode === "signup" ? "new-password" : "current-password";
    if (authSubmitButton) authSubmitButton.textContent = authMode === "signup" ? "CRÉER MON COMPTE" : "SE CONNECTER";
    if (identitySection) identitySection.hidden = authMode !== "signup" || Boolean(activeSession?.user);
    if (pseudoInput && authMode === "signup") pseudoInput.disabled = false;
    setAuthStatus(authMode === "signup"
      ? "Choisis ton pseudo, ton e-mail et un mot de passe d'au moins 8 caractères."
      : "Connecte-toi avec ton adresse e-mail et ton mot de passe.");
  }));
  const setAuthStatus = message => {
    if (emailRateLimitUntil > Date.now()) return;
    if (authStatus) {
      authStatus.classList.remove("is-rate-limited");
      authStatus.textContent = message;
    }
  };
  let emailRateLimitUntil = 0;
  let emailRateLimitTimer = null;
  let emailRateLimitPoller = null;
  const formatCountdown = milliseconds => {
    const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
  };
  const showEmailRateLimit = untilValue => {
    const until = new Date(untilValue || 0).getTime();
    if (!Number.isFinite(until) || until <= Date.now()) {
      emailRateLimitUntil = 0;
      if (emailRateLimitTimer) window.clearInterval(emailRateLimitTimer);
      emailRateLimitTimer = null;
      if (authStatus?.classList.contains("is-rate-limited")) {
        authStatus.classList.remove("is-rate-limited");
        authStatus.textContent = "Le service d'envoi est de nouveau disponible.";
      }
      if (authSubmitButton) authSubmitButton.disabled = false;
      return;
    }
    emailRateLimitUntil = until;
    if (!authStatus) return;
    if (emailRateLimitTimer) window.clearInterval(emailRateLimitTimer);
    authStatus.classList.add("is-rate-limited");
    authStatus.innerHTML =
      '<span class="prediction-rate-limit-message">L\'envoi de cet e-mail est momentanément indisponible.</span>' +
      '<span class="prediction-rate-limit-countdown">Une nouvelle tentative sera possible dans : <strong id="predictionEmailRateLimitTimer">--:--</strong></span>' +
      '<span class="prediction-rate-limit-thanks">Merci de votre compréhension.</span>';
    const timerNode = $("#predictionEmailRateLimitTimer");
    const updateCountdown = () => {
      const remaining = emailRateLimitUntil - Date.now();
      if (remaining <= 0) {
        if (timerNode) timerNode.textContent = "00:00";
        refreshSharedEmailRateLimit();
        return;
      }
      if (timerNode) timerNode.textContent = formatCountdown(remaining);
    };
    if (authSubmitButton) authSubmitButton.disabled = true;
    updateCountdown();
    emailRateLimitTimer = window.setInterval(updateCountdown, 1000);
  };
  const refreshSharedEmailRateLimit = async () => {
    if (!supabaseClient) return;
    try {
      const { data, error } = await supabaseClient.rpc("get_shared_email_rate_limit");
      if (error) throw error;
      showEmailRateLimit(data);
    } catch (error) {
      console.warn("Impossible de vérifier le délai partagé des e-mails :", error);
    }
  };
  const activateSharedEmailRateLimit = async () => {
    if (!supabaseClient) return;
    try {
      const { data, error } = await supabaseClient.rpc("set_shared_email_rate_limit");
      if (error) throw error;
      showEmailRateLimit(data);
    } catch (error) {
      console.error("Impossible de synchroniser le délai d'envoi :", error);
      showEmailRateLimit(new Date(Date.now() + 60 * 60 * 1000).toISOString());
    }
  };
  const isEmailRateLimitError = error => {
    const details = String(error?.message || "") + " " + String(error?.code || "");
    return error?.status === 429 ||
      /email.*rate.?limit|rate.?limit.*email|over_email_send_rate_limit/i.test(details);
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
    activeSession = session || null;
    const connected = Boolean(session?.user);
    if (guestCta) guestCta.hidden = connected;
    if (accountSection && connected) accountSection.hidden = true;
    if (accountMenu && connected) accountMenu.hidden = true;
    if (loginFields) loginFields.hidden = connected;
    if (emailInput) emailInput.hidden = connected;
    if (passwordInput) passwordInput.hidden = connected;
    if (authSubmitButton) authSubmitButton.hidden = connected;
    if (signOutButton) signOutButton.hidden = !connected;
    if (identitySection) {
      identitySection.hidden = connected || authMode !== "signup";
    }
    if (authStatus && connected) {
      authStatus.textContent = "Connecté avec " + (session.user.email || "ton adresse e-mail") + ".";
    }
    if (!connected && authStatus && !authStatus.textContent) {
      authStatus.textContent = "Connecte-toi par e-mail pour accéder à tes pronostics.";
    }
  };

  authSubmitButton?.addEventListener("click", async () => {
    const email = (emailInput?.value || "").trim();
    const password = passwordInput?.value || "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthStatus("Entre une adresse e-mail valide.");
      return;
    }
    if (password.length < 8) {
      setAuthStatus("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (!supabaseClient) {
      setAuthStatus("Le service de connexion n'a pas pu être chargé. Actualise la page.");
      return;
    }
    authSubmitButton.disabled = true;
    try {
      if (authMode === "signup") {
        const pseudo = (pseudoInput?.value || "").trim();
        if (pseudo.length < 2 || pseudo.length > 18 || !/^[\\p{L}\\p{N}_ .-]+$/u.test(pseudo)) {
          setAuthStatus("Pseudo invalide : 2 à 18 caractères, lettres, chiffres, espace, point, tiret ou underscore.");
          return;
        }
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + window.location.pathname,
            data: { pseudo }
          }
        });
        if (error) throw error;
        if (data.session && data.user) {
          const { data: existingProfile, error: profileReadError } = await supabaseClient
            .from("profiles").select("id,pseudo").eq("id", data.user.id).maybeSingle();
          if (profileReadError) throw profileReadError;
          if (!existingProfile) {
            const { error: profileInsertError } = await supabaseClient
              .from("profiles").insert({ id: data.user.id, pseudo });
            if (profileInsertError) throw profileInsertError;
          }
          setAuthStatus("Compte créé et pseudo enregistré. Chargement de tes pronostics…");
          await loadPredictions();
        } else if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setAuthStatus("Un compte existe déjà avec cet e-mail. Connecte-toi plutôt que de créer un nouveau compte.");
        } else {
          setAuthStatus("Compte créé. Vérifie ta boîte mail pour confirmer ton adresse, puis connecte-toi ici. Ton pseudo sera enregistré automatiquement.");
        }
      } else {
        const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setAuthStatus("Connexion réussie. Chargement de tes pronostics…");
      }
    } catch (error) {
      const message = String(error?.message || "");
      if (/invalid login credentials/i.test(message)) {
        setAuthStatus("E-mail ou mot de passe incorrect. Si ton compte date de l'ancien système, définis d'abord un mot de passe depuis Mon profil.");
      } else if (/user already registered/i.test(message)) {
        setAuthStatus("Un compte existe déjà avec cet e-mail. Si tu n'as pas encore de mot de passe, définis-le depuis Mon profil.");
      } else {
        setAuthStatus(message || "Impossible de continuer.");
      }
    } finally {
      authSubmitButton.disabled = false;
    }
  });

  signOutButton?.addEventListener("click", async () => {
    if (!supabaseClient) return;
    const { error } = await supabaseClient.auth.signOut();
    if (error) setAuthStatus(error.message);
    else {
      updateAuthUI(null);
      myPredictions = [];
      setAuthStatus("Tu es déconnecté. Les pronostics restent visibles.");
      await loadPredictions();
    }
  });

  const leaderboardButton = $("#predictionViewLeaderboard");
  const leaderboardContent = $("#predictionLeaderboardContent");
  const LEADERBOARD_OPEN_KEY = "blfesport_prediction_leaderboard_open_v1";
  let leaderboardOpen = false;
  try {
    leaderboardOpen = localStorage.getItem(LEADERBOARD_OPEN_KEY) === "true";
  } catch {}
  if (leaderboardContent) leaderboardContent.hidden = !leaderboardOpen;
  if (leaderboardButton) {
    leaderboardButton.textContent = leaderboardOpen ? "MASQUER LE CLASSEMENT" : "VOIR LE CLASSEMENT";
    leaderboardButton.setAttribute("aria-expanded", String(leaderboardOpen));
  }
  leaderboardButton?.addEventListener("click", () => {
    leaderboardOpen = !leaderboardOpen;
    if (leaderboardContent) leaderboardContent.hidden = !leaderboardOpen;
    if (leaderboardButton) {
      leaderboardButton.textContent = leaderboardOpen ? "MASQUER LE CLASSEMENT" : "VOIR LE CLASSEMENT";
      leaderboardButton.setAttribute("aria-expanded", String(leaderboardOpen));
    }
    try {
      localStorage.setItem(LEADERBOARD_OPEN_KEY, String(leaderboardOpen));
    } catch {}
  });
  const getPredictionMatch = item => [...currentMatches, ...(window.BLF_DATA?.matches || [])]
    .find(match => String(match.id || "") === String(item.matchId || ""));
  const predictionOpponent = item => {
    const knownMatch = getPredictionMatch(item);
    return cleanTeamName(
      knownMatch?.opponent || knownMatch?.matchName || knownMatch?.title ||
      item.opponent || item.matchName || item.matchTitle || ""
    );
  };
  const predictionMatchLabel = item => {
    const opponent = predictionOpponent(item);
    return opponent ? "BLFesport VS " + opponent : "Match BLFesport";
  };
  const renderProfile = () => {
    const hasIdentity = Boolean(activeSession?.user);
    if (!profileDashboard || !hasIdentity) return;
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
      '<div class="prediction-history-row"><span><strong>' + esc(predictionMatchLabel(item)) +
      '</strong><small>' + esc(item.date ? dateLabel(item.date) : "Date non renseignée") +
      '</small><small class="prediction-history-roster">' +
      esc(item.roster || "Roster non renseigné") +
      '</small></span><span class="prediction-history-choice">' +
      (item.winner === "blf" ? "BLFesport" : esc(predictionOpponent(item) || "Adversaire")) +
      '</span><b class="prediction-history-result ' +
      (String(item.status || "").toLowerCase() === "gagné" ? "is-win" :
       String(item.status || "").toLowerCase() === "perdu" ? "is-loss" : "") + '">' +
      esc(item.status || "En attente") + ' · ' + (Number(item.points) || 0) + ' pt</b></div>'
    ).join("") : '<p>Aucun pronostic enregistré pour le moment.</p>';
  };
  let busyMatchId = "";
  async function loadPredictions() {
    try {
      const sessionResult = supabaseClient
        ? await supabaseClient.auth.getSession()
        : { data:{ session:null }, error:null };
      if (sessionResult.error) throw sessionResult.error;
      const session = sessionResult.data?.session || null;
      updateAuthUI(session);
      const headers = session?.access_token
        ? { authorization:"Bearer " + session.access_token }
        : {};
      const response = await fetch(API,{cache:"no-store",headers});
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Service temporairement indisponible.");
      currentMatches = Array.isArray(payload.matches) ? payload.matches : [];
      myPredictions = Array.isArray(payload.myPredictions) ? payload.myPredictions : [];

      // Après migration, récupère le pseudo historique depuis les anciens pronostics.
      const historicalPseudo = myPredictions
        .map(item => String(item.pseudo || "").trim())
        .find(Boolean);
      let storedPseudo = "";
      try { storedPseudo = localStorage.getItem("blfesport_prediction_pseudo") || ""; } catch {}
      let accountPseudo = "";
      if (session?.user && supabaseClient) {
        const profileResult = await supabaseClient.from("profiles").select("pseudo").eq("id", session.user.id).maybeSingle();
        if (profileResult.error) throw profileResult.error;
        accountPseudo = String(profileResult.data?.pseudo || "").trim();
        // Récupère le pseudo choisi à l'inscription après la confirmation de l'e-mail.
        const signupPseudo = String(session.user.user_metadata?.pseudo || "").trim();
        if (!accountPseudo && signupPseudo) {
          const inserted = await supabaseClient.from("profiles")
            .insert({ id: session.user.id, pseudo: signupPseudo });
          if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
          const refreshed = await supabaseClient.from("profiles")
            .select("pseudo").eq("id", session.user.id).maybeSingle();
          if (refreshed.error) throw refreshed.error;
          accountPseudo = String(refreshed.data?.pseudo || "").trim();
        }
      }
      const recoveredPseudo = accountPseudo || historicalPseudo || storedPseudo;
      leaderboardMyPseudo = recoveredPseudo;
      const pseudoInput = $("#predictionPseudo");
      if (pseudoInput && recoveredPseudo) {
        pseudoInput.value = recoveredPseudo;
        pseudoInput.readOnly = Boolean(accountPseudo);
        pseudoInput.disabled = Boolean(accountPseudo);
      }
      updateAuthUI(session);
      renderMatches();
      renderProfile();
      await loadLeaderboardAvatars();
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
      const opponentName = cleanTeamName(match.opponent);
      const metadata = extractMatchInfo(match.opponent);
      const rosterLabel = metadata.roster || normalizeRosterLabel(match.roster) || "BLFesport";
      const formatLabel = metadata.format || match.format || "BO5";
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
        '<div class="prediction-vote-percentages"><span>BLF ' + blfPercent + '%</span><span>' + esc(opponentName) + ' ' + opponentPercent + '%</span></div>' +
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
          logoButton("BLFesport","blf","assets/blflogoneww.png","blf",blfPercent) +
          logoButton(opponentName,"opponent",teamLogo(opponentName),"opponent",opponentPercent) +
          '</div>';
      return '<article class="prediction-match-card">' +
        '<div class="prediction-match-meta"><span>' + esc(rosterLabel) + '</span><span>' + esc(formatLabel) + '</span></div>' +
        '<div class="prediction-match-bottom"><time>' + esc(dateLabel(match.date)) + '</time><span class="prediction-vote-status">' + (closed ? "FERMÉ" : "VOTE OUVERT") + '</span></div>' +
        buttons + resultLine +
        (selected ? '<p class="prediction-vote-confirmation">Ton choix actuel : <strong>' + (selected === "blf" ? "BLFesport" : esc(opponentName)) + '</strong>. Tu peux le modifier avant le début du match.</p>' : '') +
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
    const message = matchesHost.querySelector('[data-message-for="' + CSS.escape(matchId) + '"]');
    const sessionResult = supabaseClient
      ? await supabaseClient.auth.getSession()
      : { data:{ session:null }, error:null };
    const session = sessionResult.data?.session || null;
    if (!session?.user) {
      setAuthStatus("Pour voter, utilise le bouton sous les pronostics pour te connecter ou créer un compte.");
      if (message) {
        message.textContent = "Utilise le bouton sous les pronostics pour te connecter ou créer un compte.";
        message.className = "prediction-card-message is-error";
      }
      return;
    }
    const profileResult = await supabaseClient.from("profiles").select("pseudo").eq("id", session.user.id).maybeSingle();
    if (profileResult.error) {
      if (message) { message.textContent = "Impossible de vérifier ton pseudo. Réessaie."; message.className = "prediction-card-message is-error"; }
      return;
    }
    const pseudo = String(profileResult.data?.pseudo || "").trim();
    if (pseudo.length < 2 || pseudo.length > 18) {
      setAuthStatus("Ouvre ton profil avec le rond en haut à droite pour choisir ton pseudo.");
      if (recoveryMessage) recoveryMessage.textContent = "Choisis ton pseudo (2 à 18 caractères) depuis ton profil, avec le rond en haut à droite.";
      if (message) {
        message.textContent = "Indique ton pseudo depuis ton profil, avec le rond en haut à droite, avant de voter.";
        message.className = "prediction-card-message is-error";
      }
      return;
    }
    busyMatchId = matchId;
    renderMatches();
    try {
      const token = session.access_token;
      const response = await fetch(API,{
        method:"POST",
        headers:{"content-type":"application/json","authorization":"Bearer " + token},
        body:JSON.stringify({matchId,pseudo,winner})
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
  let leaderboardAvatars = {};
  let currentLeaderboardRows = [];
  let leaderboardShowAll = false;
  let leaderboardMyPseudo = "";
  async function loadLeaderboardAvatars() {
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient.from("public_profiles").select("pseudo,avatar_url");
    if (error) {
      console.warn("BLF leaderboard avatars:", error.message);
      return;
    }
    leaderboardAvatars = Object.fromEntries((data || [])
      .filter(profile => profile.pseudo)
      .map(profile => [
        normalizeLeaderboardPseudo(profile.pseudo),
        String(profile.avatar_url || "").trim()
      ]));
  }
  // Classement de référence figé après le premier match terminé.
  const FIRST_MATCH_RANKS = {
    "zaiox": 1,
    "bifyud_": 2,
    "nox": 3,
    "noyzy": 4,
    "thiboolt": 5
  };
  const normalizeLeaderboardPseudo = value => String(value || "").normalize("NFD").split("").filter(char => { const code = char.charCodeAt(0); return code < 768 || code > 879; }).join("").trim().toLowerCase();
  const leaderboardRole = pseudo => {
    const key = normalizeLeaderboardPseudo(pseudo);
    if (key === "bifyud_" || key === "bifyud") return "FONDATEUR";
    if (key === "zaiox" || key === "zaiox_gaming") return "GÉRANT STAFF";
    return "";
  };
  function closeLeaderboardProfile() {
    document.getElementById("predictionLeaderboardProfileModal")?.remove();
  }
  function openLeaderboardProfile(key) {
    const item = currentLeaderboardRows.find(row => normalizeLeaderboardPseudo(row.pseudo) === key);
    if (!item) return;
    closeLeaderboardProfile();
    const pseudo = String(item.pseudo || "Joueur");
    const avatar = leaderboardAvatars[key];
    const rank = Number(item.rank) || 0;
    const points = Number(item.points) || 0;
    const completed = Number(item.pronostics) || 0;
    const initialRank = FIRST_MATCH_RANKS[key];
    const difference = Number.isFinite(initialRank) ? initialRank - rank : null;
    const movement = difference === null ? "Nouveau joueur" :
      difference > 0 ? "↑ " + difference + " place(s) gagnée(s)" :
      difference < 0 ? "↓ " + Math.abs(difference) + " place(s) perdue(s)" : "Position inchangée";
    const modal = document.createElement("div");
    modal.id = "predictionLeaderboardProfileModal";
    modal.className = "prediction-player-modal";
    modal.innerHTML =
      '<section class="prediction-player-card" role="dialog" aria-modal="true" aria-labelledby="predictionPlayerTitle">' +
        '<button type="button" class="prediction-player-close" aria-label="Fermer">×</button>' +
        '<div class="prediction-player-top">' +
          (avatar ? '<img src="' + esc(avatar) + '" alt="Photo de ' + esc(pseudo) + '">' :
            '<span class="prediction-player-avatar-fallback">' + esc(pseudo.trim().slice(0,2).toUpperCase()) + '</span>') +
          '<div><small>PROFIL PRONOSTIQUEUR</small><h2 id="predictionPlayerTitle">' + esc(pseudo) + '</h2><p>Classement de la communauté BLFesport</p>' + (leaderboardRole(pseudo) ? '<span class="blf-role-badge">' + esc(leaderboardRole(pseudo)) + '</span>' : '') + '</div>' +
        '</div>' +
        '<div class="prediction-player-stats">' +
          '<article><small>POSITION ACTUELLE</small><strong>#' + rank + '</strong></article>' +
          '<article><small>POINTS</small><strong>' + points + ' <em>PTS</em></strong></article>' +
          '<article><small>VOTES TERMINÉS</small><strong>' + completed + '</strong></article>' +
          '<article><small>ÉVOLUTION</small><strong class="prediction-player-movement">' + esc(movement) + '</strong></article>' +
        '</div>' +
        '<p class="prediction-player-note">Statistiques calculées à partir des données disponibles dans le classement des pronostics.</p>' +
      '</section>';
    modal.addEventListener("click", event => { if (event.target === modal) closeLeaderboardProfile(); });
    modal.querySelector(".prediction-player-close").addEventListener("click", closeLeaderboardProfile);
    document.body.appendChild(modal);
    modal.querySelector(".prediction-player-close").focus();
  }
  leaderboardHost.addEventListener("click", event => {
    const moreButton = event.target.closest("[data-leaderboard-show-all]");
    if (moreButton) {
      leaderboardShowAll = !leaderboardShowAll;
      renderLeaderboard(currentLeaderboardRows);
      return;
    }
    const trigger = event.target.closest("[data-leaderboard-profile]");
    if (trigger) openLeaderboardProfile(trigger.dataset.leaderboardProfile);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeLeaderboardProfile();
  });
  function renderLeaderboard(rows) {
    currentLeaderboardRows = Array.isArray(rows) ? rows : [];
    if (!rows.length) {
      leaderboardHost.innerHTML = '<div class="prediction-empty prediction-empty-small"><span>✦</span><strong>Le classement commence ici</strong><p>Sois parmi les premiers à voter.</p></div>';
      return;
    }
    const styleId = "prediction-rank-movement-styles";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = ".prediction-rank-movement{display:inline-flex;align-items:center;gap:3px;margin-left:7px;font-size:.72rem;font-weight:800;white-space:nowrap}.prediction-rank-movement.is-up{color:#55d69a}.prediction-rank-movement.is-down{color:#ff737d}.prediction-rank-movement.is-same,.prediction-rank-movement.is-new{color:#9b9ba8}.prediction-rank-movement-label{font-size:.58rem;font-weight:600;opacity:.8}";
      document.head.appendChild(style);
    }
    const visibleRows = leaderboardShowAll ? rows : rows.slice(0, 10);
    leaderboardHost.innerHTML = visibleRows.map(item => {
      const pseudo = String(item.pseudo || "");
      const key = normalizeLeaderboardPseudo(pseudo);
      const rank = Number(item.rank);
      const firstMatchRank = FIRST_MATCH_RANKS[key];
      let movement = '<span class="prediction-rank-movement is-new" title="Absent du classement de référence du premier match">N</span>';
      if (Number.isFinite(firstMatchRank) && Number.isFinite(rank) && rank > 0) {
        const difference = firstMatchRank - rank;
        if (difference > 0) {
          movement = '<span class="prediction-rank-movement is-up" title="A gagné ' + difference + ' place(s) depuis le premier match">↑ ' + difference + '</span>';
        } else if (difference < 0) {
          movement = '<span class="prediction-rank-movement is-down" title="A perdu ' + Math.abs(difference) + ' place(s) depuis le premier match">↓ ' + Math.abs(difference) + '</span>';
        } else {
          movement = '<span class="prediction-rank-movement is-same" title="Même position qu’après le premier match">—</span>';
        }
      }
      const avatar = leaderboardAvatars[key];
      const initials = pseudo.trim().slice(0,2).toUpperCase();
      return '<div class="prediction-rank-row' + (item.rank <= 3 ? ' is-top' : '') + '">' +
        '<span class="prediction-rank-number">' + String(item.rank).padStart(2,"0") + movement + '</span>' +
        (avatar
          ? '<button type="button" class="prediction-rank-avatar-button" data-leaderboard-profile="' + esc(key) + '" aria-label="Voir le profil de ' + esc(pseudo) + '"><img class="prediction-rank-avatar" src="' + esc(avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></button>'
          : '<button type="button" class="prediction-rank-avatar-button" data-leaderboard-profile="' + esc(key) + '" aria-label="Voir le profil de ' + esc(pseudo) + '"><span class="prediction-rank-avatar prediction-rank-avatar-fallback">' + esc(initials) + '</span></button>') +
        '<button type="button" class="prediction-rank-name prediction-rank-name-button" data-leaderboard-profile="' + esc(key) + '" aria-label="Voir le profil de ' + esc(pseudo) + '"><strong>' + esc(pseudo) + (leaderboardRole(pseudo) ? ' <span class="blf-role-badge">' + esc(leaderboardRole(pseudo)) + '</span>' : '') + '</strong><small>' + esc(item.pronostics) + ' votes terminés</small></button>' +
        '<strong class="prediction-rank-points">' + esc(item.points) + ' <small>PTS</small></strong></div>';
    }).join("") + (() => {
      const myKey = normalizeLeaderboardPseudo(leaderboardMyPseudo);
      const myRow = myKey ? rows.find(row => normalizeLeaderboardPseudo(row.pseudo) === myKey) : null;
      if (!myRow || Number(myRow.rank) <= 10) return "";
      return '<div class="prediction-my-rank">' +
        '<div><small>TA POSITION HORS TOP 10</small><strong>#' + Number(myRow.rank) + '</strong></div>' +
        '<div class="prediction-my-rank-name"><strong>' + esc(myRow.pseudo) + '</strong><small>' + esc(myRow.points) + ' PTS</small></div>' +
        '<button type="button" data-leaderboard-profile="' + esc(myKey) + '">VOIR MON PROFIL</button>' +
      '</div>';
    })() + (rows.length > 10
      ? '<button type="button" class="prediction-leaderboard-more" data-leaderboard-show-all aria-expanded="' + String(leaderboardShowAll) + '">' +
          (leaderboardShowAll ? "RÉDUIRE LE CLASSEMENT" : "VOIR TOUS LES PARTICIPANTS") + '</button>'
      : "");
  }
  if (supabaseClient) {
    supabaseClient.auth.getSession().then(({ data, error }) => {
      if (error) setAuthStatus(error.message);
      updateAuthUI(data?.session || null);
      loadPredictions();
    });
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      updateAuthUI(session);
      loadPredictions();
    });
  } else {
    setAuthStatus("La connexion est momentanément indisponible. Les pronostics restent consultables.");
    loadPredictions();
  }
  window.setInterval(loadPredictions,20000);
})();
