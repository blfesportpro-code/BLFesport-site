/* BLFesport — BLF Predictions Center */
(() => {
  "use strict";
  const API = "https://blfesport-airtable-api.enzo-reuziault.workers.dev/api/predictions";
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const dateLabel = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date à confirmer" :
      new Intl.DateTimeFormat("fr-FR", {
        weekday: "short", day: "2-digit", month: "short",
        hour: "2-digit", minute: "2-digit"
      }).format(date);
  };
  let participantId = (() => {
    try {
      let id = localStorage.getItem("blfesport_prediction_participant");
      if (!id || !/^[a-zA-Z0-9-]{20,64}$/.test(id)) {
        id = crypto.randomUUID().replace(/-/g, "");
        localStorage.setItem("blfesport_prediction_participant", id);
      }
      return id;
    } catch {
      return crypto.randomUUID().replace(/-/g, "");
    }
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

  $("#predictionRestoreProfile")?.addEventListener("click", async () => {
    const raw = ($("#predictionRestoreCode")?.value || "").trim().toUpperCase();
    const restored = raw.replace(/^BLF-/, "");
    if (!/^[a-f0-9]{32}$/.test(restored)) {
      if (recoveryMessage) recoveryMessage.textContent = "Code invalide. Vérifie les 32 caractères après BLF-.";
      return;
    }
    participantId = restored;
    try { localStorage.setItem("blfesport_prediction_participant", participantId); } catch {}
    refreshRecoveryCode();
    if (recoveryMessage) recoveryMessage.textContent = "Profil retrouvé. Chargement de tes points…";
    await loadPredictions();
  });

  const matchesHost = $("#predictionMatches");
  const leaderboardHost = $("#predictionLeaderboard");
  const form = $("#predictionForm");
  if (!matchesHost || !leaderboardHost || !form) return;

  let currentMatches = [];
  let selectedMatch = null;
  let myPredictions = [];

  async function loadPredictions() {
    try {
      const response = await fetch(API + "?participant=" + encodeURIComponent(participantId), { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Service temporairement indisponible.");
      currentMatches = Array.isArray(payload.matches) ? payload.matches : [];
      myPredictions = Array.isArray(payload.myPredictions) ? payload.myPredictions : [];
      renderMatches();
      renderLeaderboard(payload.leaderboard || []);
      const totals = $("#predictionTotals");
      if (totals) totals.textContent = (payload.totals?.participants || 0) + " participants · " +
        (payload.totals?.predictions || 0) + " pronostics enregistrés";
      const pseudo = $("#predictionPseudo");
      if (pseudo && !pseudo.value) {
        try { pseudo.value = localStorage.getItem("blfesport_prediction_pseudo") || ""; } catch {}
      }
    } catch (error) {
      matchesHost.innerHTML = '<div class="empty-state">Le centre de pronostics est momentanément indisponible. Réessaie dans quelques instants.</div>';
      leaderboardHost.innerHTML = '<div class="empty-state">Classement indisponible pour le moment.</div>';
      console.error("BLF Predictions:", error);
    }
  }

  function renderMatches() {
    if (!currentMatches.length) {
      matchesHost.innerHTML = '<div class="prediction-empty"><span>◷</span><strong>Aucun match ouvert aux pronostics</strong><p>Les pronostics apparaîtront automatiquement dès qu’un prochain match sera programmé.</p></div>';
      form.hidden = true;
      return;
    }
    matchesHost.innerHTML = currentMatches.map(match => {
      const previous = myPredictions.find(item => item.matchId === match.id);
      const isSelected = selectedMatch?.id === match.id;
      return '<article class="prediction-match-card' + (isSelected ? ' is-selected' : '') + '">' +
        '<div class="prediction-match-meta"><span>' + esc(match.roster) + '</span><span>' + esc(match.format) + '</span></div>' +
        '<div class="prediction-match-versus"><strong>BLFesport</strong><span>VS</span><strong>' + esc(match.opponent) + '</strong></div>' +
        '<div class="prediction-match-bottom"><time>' + esc(dateLabel(match.date)) + '</time>' +
        (previous
          ? '<span class="prediction-already">Pronostic : ' + esc(previous.blfScore) + '–' + esc(previous.opponentScore) + '</span>'
          : '<button type="button" class="prediction-select" data-match-id="' + esc(match.id) + '">' + (isSelected ? 'SÉLECTIONNÉ' : 'PRONOSTIQUER') + ' <span>→</span></button>') +
        '</div></article>';
    }).join("");
    matchesHost.querySelectorAll("[data-match-id]").forEach(button => {
      button.addEventListener("click", () => selectMatch(button.dataset.matchId));
    });
  }

  function renderLeaderboard(rows) {
    if (!rows.length) {
      leaderboardHost.innerHTML = '<div class="prediction-empty prediction-empty-small"><span>✦</span><strong>Le classement commence ici</strong><p>Sois parmi les premiers à pronostiquer.</p></div>';
      return;
    }
    leaderboardHost.innerHTML = rows.map(item =>
      '<div class="prediction-rank-row' + (item.rank <= 3 ? ' is-top' : '') + '">' +
      '<span class="prediction-rank-number">' + String(item.rank).padStart(2, "0") + '</span>' +
      '<span class="prediction-rank-name"><strong>' + esc(item.pseudo) + '</strong><small>' + esc(item.pronostics) + ' pronostics validés</small></span>' +
      '<strong class="prediction-rank-points">' + esc(item.points) + ' <small>PTS</small></strong></div>'
    ).join("");
  }

  function selectMatch(id) {
    selectedMatch = currentMatches.find(match => match.id === id) || null;
    if (!selectedMatch) return;
    $("#predictionMatchId").value = selectedMatch.id;
    $("#predictionSelected").innerHTML = '<span>TON PRONOSTIC POUR</span><strong>BLFesport vs ' +
      esc(selectedMatch.opponent) + '</strong><small>' +
      esc(selectedMatch.roster + " · " + selectedMatch.format) + '</small>';
    const opponentLabel = $("#predictionOpponentLabel");
    opponentLabel.childNodes[0].textContent = "Score " + selectedMatch.opponent + " ";
    const target = selectedMatch.format === "BO3" ? 2 : selectedMatch.format === "BO7" ? 4 : 3;
    const options = Array.from({length: target + 1}, (_, value) =>
      '<option value="' + value + '">' + value + '</option>').join("");
    $("#predictionBlfScore").innerHTML = options;
    $("#predictionOpponentScore").innerHTML = options;
    $("#predictionBlfScore").value = String(target);
    $("#predictionOpponentScore").value = "0";
    $("#predictionMessage").textContent = "";
    form.hidden = false;
    renderMatches();
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!selectedMatch) return;
    const button = $("#predictionSubmit");
    const message = $("#predictionMessage");
    const pseudo = $("#predictionPseudo").value.trim();
    const blfScore = Number($("#predictionBlfScore").value);
    const opponentScore = Number($("#predictionOpponentScore").value);
    if (blfScore === opponentScore) {
      message.textContent = "Un match ne peut pas se terminer sur une égalité.";
      message.className = "prediction-message is-error";
      return;
    }
    button.disabled = true;
    button.textContent = "ENREGISTREMENT…";
    message.textContent = "";
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ matchId: selectedMatch.id, pseudo, participant: participantId, blfScore, opponentScore })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible d’enregistrer le pronostic.");
      try { localStorage.setItem("blfesport_prediction_pseudo", pseudo); } catch {}
      message.textContent = "Pronostic enregistré ! Bonne chance.";
      message.className = "prediction-message is-success";
      selectedMatch = null;
      form.hidden = true;
      await loadPredictions();
    } catch (error) {
      message.textContent = error.message;
      message.className = "prediction-message is-error";
    } finally {
      button.disabled = false;
      button.innerHTML = 'VALIDER MON PRONOSTIC <span>↗</span>';
    }
  });

  loadPredictions();
  window.setInterval(loadPredictions, 60000);
})();