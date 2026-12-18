
/* BLFesport — Gestion complète des matchs */
(() => {
  "use strict";

  const data = window.BLF_DATA || {};
  const SCRIM_API =
  "https://blfesport-scrim-results.enzo-reuziault.workers.dev/api/matches";
  const $ = selector => document.querySelector(selector);
  const blfMatchLogo = () =>
    document.documentElement.dataset.themeChoice === "light"
      ? "assets/blflogoblack.svg"
      : "assets/blflogowhite.svg";
  const syncBlfMatchLogos = () => {
    const src = blfMatchLogo();
    document.querySelectorAll("img[data-blf-theme-logo]").forEach(img => {
      if (img.getAttribute("src") !== src) img.setAttribute("src", src);
    });
  };
  document.addEventListener("blf:themechange", syncBlfMatchLogos);

  const SUPABASE_URL = "https://qaamyuiwhnarkrpmfahk.supabase.co";
  const SUPABASE_KEY = "sb_publishable_HHMdnbjXq7BzmG4ApQRyYA_8jg3SH0s";
  const supabase = window.BLF_SUPABASE_CLIENT || (window.BLF_SUPABASE_CLIENT = window.supabase?.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null);
  let flameSession = null;
  const flameCounts = new Map();
  const myFlames = new Set();
  async function loadFlameState() {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    flameSession = data?.session || null;
    const { data: rows, error } = await supabase.from("match_flames").select("match_key,user_id");
    if (error) { console.warn("BLF match flames:", error.message); return; }
    flameCounts.clear(); myFlames.clear();
    (rows || []).forEach(row => {
      flameCounts.set(row.match_key, (flameCounts.get(row.match_key) || 0) + 1);
      if (flameSession && row.user_id === flameSession.user.id) myFlames.add(row.match_key);
    });
    updateFlameButtons();
  }
  function updateFlameButtons() {
    const christmasMode = document.documentElement.classList.contains("christmas-theme");
    const reactionEmoji = christmasMode ? "❄️" : "🔥";
    const reactionName = christmasMode ? "flocon" : "flamme";
    document.querySelectorAll(".match-flame-button").forEach(button => {
      const key = button.dataset.flameKey;
      const count = flameCounts.get(key) || 0;
      const active = myFlames.has(key);
      button.classList.toggle("is-active", active);
      button.innerHTML = '<span class="match-flame-emoji" aria-hidden="true">' + reactionEmoji + '</span><span class="match-flame-count">' + count + '</span>';
      button.setAttribute("aria-pressed", String(active));
      button.title = flameSession ? (active ? "Retirer ta " + reactionName : "Envoyer une " + reactionName) : "Connecte-toi pour envoyer une " + reactionName;
      button.setAttribute("aria-label", "Envoyer une " + reactionName + " à ce match");
    });
  }
  async function handleFlameClick(button) {
    const key = button.dataset.flameKey;
    if (!flameSession) {
      button.title = "Connecte-toi à ton compte BLFesport pour envoyer " + (document.documentElement.classList.contains("christmas-theme") ? "un flocon." : "une flamme.");
      window.location.href = "profil.html";
      return;
    }
    if (button.disabled) return;
    button.disabled = true;
    button.classList.add("is-bursting");
    try {
      if (myFlames.has(key)) {
        const { error } = await supabase.from("match_flames").delete()
          .eq("match_key", key).eq("user_id", flameSession.user.id);
        if (error) throw error;
        myFlames.delete(key);
        flameCounts.set(key, Math.max(0, (flameCounts.get(key) || 0) - 1));
      } else {
        const { error } = await supabase.from("match_flames")
          .insert({ match_key: key, user_id: flameSession.user.id });
        if (error && error.code !== "23505") throw error;
        if (!error) {
          myFlames.add(key);
          flameCounts.set(key, (flameCounts.get(key) || 0) + 1);
        }
      }
      updateFlameButtons();
    } catch (error) {
      console.error("Impossible d'enregistrer la flamme :", error);
      button.title = "Impossible d'enregistrer. Réessaie.";
    } finally {
      window.setTimeout(() => { button.disabled = false; button.classList.remove("is-bursting"); }, 350);
    }
  }


  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const empty = message =>
    `<div class="empty-state">${esc(message)}</div>`;

  const formatDate = value => {
    if (!value) return "Date à annoncer";
    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "Date à annoncer"
      : new Intl.DateTimeFormat("fr-FR", {
          day: "2-digit",
          month: "short",
          year: "numeric"
        }).format(date);
  };

  const formatDateTime = value => {
    if (!value) return "Date à annoncer";
    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "Date à annoncer"
      : new Intl.DateTimeFormat("fr-FR", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit"
        }).format(date);
  };

  const extractOpponentName = value => {
    const title = String(value || "").trim();
    const match = title.match(/\bBLFesport\s*VS\s*(.+)$/i);
    const opponent = match ? match[1].trim() : title;
    return opponent.replace(/\s*\([^)]*\)/g, "").trim();
  };

  const normalizeOpponentName = value =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");

  const normalizeRosterKey = value => {
    const roster = normalizeOpponentName(value)
      .replace(/^blfesport\s+/, "")
      .replace(/^roster\s+/, "");
    if (["dream", "alkarab"].includes(roster)) return "roster dream";
    if (["c", "academique"].includes(roster)) return "roster academique";
    if (roster === "a") return "roster dream";
    if (["b", "star"].includes(roster)) return "roster b";
    return normalizeOpponentName(value);
  };

  const extractEventInfo = value => {
    const title = String(value || "");
    const rosterMatch = title.match(/\bROSTER\s*(DREAM|ALKARAB|ACADEMIQUE|STAR|A|B|C)\b/i);
    const formatMatch = title.match(/\bBO(3|5|7)\b/i);
    const rosterKey = rosterMatch?.[1]?.toUpperCase();
    return {
      roster: rosterKey
        ? normalizeRosterKey("ROSTER " + rosterKey).toUpperCase()
        : "BLFesport",
      format: formatMatch ? "BO" + formatMatch[1] : "Événement"
    };
  };

  const formatRosterLabel = value => {
    const roster = normalizeRosterKey(value);
    if (roster === "roster dream") return "ROSTER DREAM";
    if (roster === "roster academique") return "ROSTER ACADEMIQUE";
    if (roster === "roster b") return "ROSTER STAR";
    return value || "Roster à confirmer";
  };

  // Le BO est déterminé par le nombre de manches gagnées dans le score final.
  // 2 manches = BO3, 3 = BO5, 4 = BO7.
  const getSeriesFormat = match => {
    const score = String(match?.result || "").match(/^\s*(\d+)\s*[-–:]\s*(\d+)\s*$/);
    if (score) {
      const wins = Math.max(Number(score[1]), Number(score[2]));
      if (wins === 2) return "BO3";
      if (wins === 3) return "BO5";
      if (wins === 4) return "BO7";
    }
    return match?.format || "";
  };

  const getOpponentLogo = match => {
    const opponent = normalizeOpponentName(match?.opponent);
    const logos = data.opponentLogos || {};
    const manualLogoKey = Object.keys(logos).find(key =>
      normalizeOpponentName(key) === opponent
    );
    return (manualLogoKey ? logos[manualLogoKey] : "") ||
      match?.opponentLogo ||
      "assets/nologo.png";
  };

  const validUrl = value => {
    try {
      const url = new URL(value, document.baseURI);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch {
      return "";
    }
  };

 let discordMatches = [];
  let discordMatchesLoadError = false;
  let discordScheduledEvents = [];
  let airtableMatches = [];
  let selectedMatchDetails = null;
let showAllMatches = false;
let lastDiscordEventsSignature = null;

async function loadDiscordMatches() {
  try {
    const response = await fetch(SCRIM_API);

    if (!response.ok) {
      throw new Error("Erreur API : " + response.status);
    }

    const payload = await response.json();
    const matches = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.matches)
        ? payload.matches
        : Array.isArray(payload?.results)
          ? payload.results
          : null;

    if (!matches) throw new Error("Format de réponse des matchs invalide.");
    discordMatchesLoadError = false;

    discordMatches = matches
      .filter(match => match && typeof match === "object")
      .map(match => ({
        ...match,
        date: parseDiscordDate(match.date),
        status: "finished",
        type: "friendly",
        competition: match.competition || "Scrim",
        format: getSeriesFormat(match) || match.format || ""
      }));

console.log("Résultats Discord chargés :", discordMatches.length);
    
    render();
  } catch (error) {
    console.error("Impossible de charger les résultats Discord :", error);
    // Ne pas effacer les matchs locaux/Airtable : ils servent de secours.
    discordMatchesLoadError = false;
    render();
  }
}

function parseDiscordDate(value) {
  const match = String(value || "").match(
    /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{1,2})h(\d{2})$/
  );

  if (!match) return value;

  const parsed = new Date(
    Number(match[3]),
    Number(match[2]) - 1,
    Number(match[1]),
    Number(match[4]),
    Number(match[5])
  );

  // Une date incorrecte ne doit pas empêcher le chargement de tous les matchs.
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

function sortMatchesNewestFirst(a, b) {
  const dateDifference =
    new Date(b.date).getTime() - new Date(a.date).getTime();

  if (dateDifference !== 0) return dateDifference;

  return new Date(b.createdAt || 0).getTime() -
         new Date(a.createdAt || 0).getTime();
}
  
   
function activeMatches() {
  // Discord reste la source prioritaire. Les données locales et Airtable
  // restent disponibles si le Worker Discord est momentanément indisponible.
  const local = (data.matches || []).filter(match => !match.example);
  const scheduledEvents = discordScheduledEvents.filter(event => {
    const start = new Date(event.date).getTime();
    return Number.isFinite(start) && start > 0 && ![3, 4].includes(Number(event.discordStatus));
  });
  const externalMatches = [...discordMatches, ...airtableMatches, ...scheduledEvents];
  const localWithoutExternalDuplicate = local.filter(localMatch =>
    !externalMatches.some(externalMatch => {
      const sameOpponent = String(localMatch.opponent || "").trim().toLowerCase() ===
        String(externalMatch.opponent || "").trim().toLowerCase();
      const sameResult = String(localMatch.result || "") === String(externalMatch.result || "");
      const localDate = new Date(localMatch.date).getTime();
      const externalDate = new Date(externalMatch.date).getTime();
      const sameDate = Number.isFinite(localDate) && Number.isFinite(externalDate) &&
        Math.abs(localDate - externalDate) < 60000;
      return sameOpponent && sameResult && sameDate;
    })
  );
  return [...externalMatches, ...localWithoutExternalDuplicate].map(match => ({
    ...match,
    roster: formatRosterLabel(match.roster || "Roster à confirmer")
  }));
}


  function getStats(matches = activeMatches()) {
    const finished = matches.filter(match =>
      match.status === "finished" && !match.example
    );

    let played = 0;
    let wins = 0;
    let losses = 0;

    finished.forEach(match => {
      const score = String(match.result || "")
        .match(/(\d+)\s*[-–:]\s*(\d+)/);
      if (!score) return;

      const blf = Number(score[1]);
      const opponent = Number(score[2]);
      if (blf === opponent) return;

      played++;
      if (blf > opponent) wins++;
      else losses++;
    });

    const percentage = played
      ? ((wins / played) * 100).toFixed(1)
      : "0.0";

    return [
      { label: "Matchs joués", value: played },
      { label: "Victoires", value: wins },
      { label: "Défaites", value: losses },
      { label: "Taux de victoire", value: percentage + "%" }
    ];
  }

  function updateCountdown() {
    document.querySelectorAll("[data-countdown]").forEach(element => {
      const target = new Date(element.dataset.countdown).getTime();
      if (!Number.isFinite(target)) return;

      const diff = Math.max(0, target - Date.now());

      const values = {
        days: Math.floor(diff / 86400000),
        hours: Math.floor(diff % 86400000 / 3600000),
        minutes: Math.floor(diff % 3600000 / 60000),
        seconds: Math.floor(diff % 60000 / 1000)
      };

      Object.entries(values).forEach(([key, value]) => {
        const node = element.querySelector(`[data-${key}]`);
        if (node) node.textContent = String(value).padStart(2, "0");
      });
    });
  }


function renderMatchDetails(match) {
  const players = Array.isArray(match.players) ? match.players : [];
  const games = Array.isArray(match.games) ? match.games : [];
  const rosterKey = normalizeOpponentName(match.roster || "");
  const roster = formatRosterLabel(match.roster || "Roster non renseigné");
  const opponent = match.opponent || "Adversaire non renseigné";
  const date = match.date ? new Date(match.date) : null;
  const validDate = date && !Number.isNaN(date.getTime());
  const dateLabel = validDate
    ? new Intl.DateTimeFormat("fr-FR", {
        weekday: "long", day: "2-digit", month: "long", year: "numeric"
      }).format(date)
    : "Date non renseignée";
  const timeLabel = validDate
    ? new Intl.DateTimeFormat("fr-FR", {
        hour: "2-digit", minute: "2-digit"
      }).format(date)
    : "Heure non renseignée";
  const competition = match.competition || (match.type === "friendly" ? "Scrim" : "");
  const format = getSeriesFormat(match) || (games.length ? "" : "");
  const statusLabel = match.status === "finished" ? "MATCH TERMINÉ" : "MATCH À VENIR";
  const playerNames = players.map(player => {
    if (typeof player === "string" || typeof player === "number") return String(player);
    return player?.name || player?.nickname || player?.displayName ||
      player?.username || player?.id || "Joueur";
  }).filter(Boolean);

  const gameCards = games.map((game, index) => {
    const gameNumber = game && typeof game === "object"
      ? (game.game ?? index + 1)
      : index + 1;
    const gameScore = game && typeof game === "object"
      ? (game.score || game.result || "Score non renseigné")
      : String(game || "Score non renseigné");
    const overtime = Boolean(game && typeof game === "object" && game.overtime);
    return `
      <div class="match-details-game">
        <span>GAME ${esc(gameNumber)}</span>
        <strong>${esc(gameScore)}</strong>
        ${overtime ? "<span class='match-game-ot'>OVERTIME</span>" : ""}
      </div>
    `;
  }).join("");

  return `
    <div class="match-details-panel">
      <div class="match-details-topline">
        <span class="match-details-status">${esc(statusLabel)}</span>
        ${competition ? `<span>${esc(competition)}</span>` : ""}
        ${format ? `<span>${esc(format)}</span>` : ""}
      </div>
      <div class="match-details-simple-result">
        <strong>${esc(opponent)}</strong>
      </div>
      <div class="match-details-summary">
        <span><small>ROSTER</small><strong>${esc(roster)}</strong></span>
        <span><small>DATE</small><strong>${esc(dateLabel)}</strong></span>
        <span><small>HEURE</small><strong>${esc(timeLabel)}</strong></span>
      </div>
      <div class="match-details-section">
        <h4>JOUEURS PARTICIPANTS</h4>
        <div class="match-details-players">
          ${playerNames.length
            ? playerNames.map(name => `<span class="match-player-name">${esc(name)}</span>`).join("")
            : "<span class='match-details-unavailable'>Les joueurs ne sont pas renseignés.</span>"}
        </div>
      </div>
      <div class="match-details-section">
        <h4>DÉTAIL DES GAMES</h4>
        <div class="match-details-games">
          ${gameCards || "<span class='match-details-unavailable'>Les scores des games ne sont pas disponibles.</span>"}
        </div>
      </div>
    </div>
  `;
}

  
  function openOpponentHistory(opponentName) {
    const key = normalizeOpponentName(opponentName);
    if (!key) return;
    const matches = activeMatches().filter(match => normalizeOpponentName(match.opponent || "") === key).sort(sortMatchesNewestFirst);
    const previous = document.getElementById("opponentHistoryModal");
    if (previous) previous.remove();
    const opponentLogo = getOpponentLogo(matches[0] || { opponent: opponentName });
    const rows = matches.map(match => {
      const score = String(match.result || "").match(/(\\d+)\\s*[-–:]\\s*(\\d+)/);
      const resultClass = match.status === "finished" && score ? (Number(score[1]) > Number(score[2]) ? "win" : Number(score[1]) < Number(score[2]) ? "loss" : "draw") : "";
      const resultLabel = match.status === "finished" ? (resultClass === "win" ? "VICTOIRE" : resultClass === "loss" ? "DÉFAITE" : resultClass === "draw" ? "ÉGALITÉ" : "TERMINÉ") : "À VENIR";
      const resultScore = match.status === "finished" && match.result ? esc(match.result) : "—";
      return `<article class="opponent-history-row ${resultClass}">
        <div class="opponent-history-date"><span>DATE DU MATCH</span><strong>${esc(formatDateTime(match.date))}</strong></div>
        <div class="opponent-history-matchup">
          <div class="opponent-history-team opponent-history-team-blf"><img data-blf-theme-logo src="${blfMatchLogo()}" alt="BLFesport"><strong>BLF</strong></div>
          <div class="opponent-history-score"><strong>${resultScore}</strong><span>VS</span></div>
          <div class="opponent-history-team opponent-history-team-opponent"><img src="${esc(getOpponentLogo(match))}" alt="" onerror="this.onerror=null;this.src='assets/nologo.png';"><strong>${esc(match.opponent || opponentName)}</strong></div>
        </div>
        <div class="opponent-history-meta"><span>${esc(formatRosterLabel(match.roster || "BLFesport"))}</span><span>${esc(match.competition || "Scrim")}</span><span>${esc(getSeriesFormat(match) || "Format non précisé")}</span></div>
        <span class="opponent-history-result ${resultClass}">${resultLabel}</span>
      </article>`;
    }).join("");
    const modal = document.createElement("div");
    modal.id = "opponentHistoryModal";
    modal.className = "opponent-history-backdrop";
    modal.innerHTML = `<section class="opponent-history-dialog" role="dialog" aria-modal="true" aria-labelledby="opponentHistoryTitle"><header class="opponent-history-header"><div class="opponent-history-hero"><div class="opponent-history-hero-logos opponent-history-hero-opponent-only"><img class="opponent-history-opponent-logo" src="${esc(opponentLogo)}" alt="Logo de ${esc(opponentName)}" onerror="this.onerror=null;this.src='assets/nologo.png';"></div><div class="opponent-history-hero-copy"><span class="eyebrow">DOSSIER DE CONFRONTATION</span><h2 id="opponentHistoryTitle">${esc(opponentName)}</h2><p>Historique complet face à BLFesport</p><div class="opponent-history-total"><strong>${matches.length}</strong><span>RENCONTRE${matches.length > 1 ? "S" : ""}</span></div></div></div><button type="button" class="opponent-history-close" aria-label="Fermer">×</button></header><div class="opponent-history-list">${rows || '<div class="empty-state">Aucun match enregistré contre cette équipe pour le moment.</div>'}</div></section>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.querySelector(".opponent-history-close").addEventListener("click", close);
    modal.addEventListener("click", event => { if (event.target === modal) close(); });
    const onKey = event => { if (event.key === "Escape" && document.getElementById("opponentHistoryModal") === modal) { close(); document.removeEventListener("keydown", onKey); } };
    document.addEventListener("keydown", onKey);
  }
  function initMatchFilters() {
    const toggle = $("#matchFiltersToggle");
    const panel = $("#matchFiltersPanel");
    const selects = ["#matchRosterFilter", "#matchResultFilter", "#matchTypeFilter"]
      .map(selector => $(selector))
      .filter(Boolean);
    const reset = $("#matchFiltersReset");
    if (!document.documentElement.dataset.opponentHistoryBound) {
      document.documentElement.dataset.opponentHistoryBound = "true";
      document.addEventListener("click", event => {
        const logoButton = event.target.closest("[data-opponent-history]");
        if (!logoButton) return;
        event.preventDefault();
        event.stopPropagation();
        openOpponentHistory(logoButton.dataset.opponentHistory);
      });
    }

    if (toggle && panel) {
      toggle.onclick = () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute("aria-expanded", String(!panel.hidden));
        toggle.textContent = panel.hidden ? "FILTRER LES MATCHS" : "MASQUER LES FILTRES";
      };
    }

    selects.forEach(select => {
      select.onchange = () => {
        showAllMatches = false;
        renderMatches();
      };
    });

    if (reset) {
      reset.onclick = () => {
        selects.forEach(select => { select.value = "all"; });
        showAllMatches = false;
        renderMatches();
      };
    }
  }

  function renderMatches() {
   const matches = activeMatches()
  .sort(sortMatchesNewestFirst);

    const now = new Date();

    const upcoming = matches
      .filter(match =>
        match.status !== "finished" &&
        new Date(match.date) >= now
      )
      .sort((a, b) =>
        new Date(a.date).getTime() - new Date(b.date).getTime()
      );

    const next = upcoming[0];
    const host = $("#nextMatch");

    if (host) {
      if (!next) {
        host.innerHTML = `
          <div>
            <span class="match-kicker">PROCHAIN RENDEZ-VOUS</span>
            <h3 class="match-title">LE PROCHAIN MATCH SE PRÉPARE.</h3>
            <p class="match-note">
              Aucun match confirmé pour le moment.
              Les informations seront publiées ici dès qu'elles seront disponibles.
            </p>
          </div>
          <div class="countdown-wrap">
            <div class="countdown-label">COMPTE À REBOURS</div>
            <div class="countdown">
              <div class="countdown-unit"><strong>—</strong><small>JOURS</small></div>
              <div class="countdown-unit"><strong>—</strong><small>HEURES</small></div>
              <div class="countdown-unit"><strong>—</strong><small>MIN</small></div>
            </div>
            <div class="match-note">En attente d'une date confirmée</div>
          </div>
        `;
      } else {
        const stream = validUrl(next.streamUrl);

        host.innerHTML = `
          <div>
            <span class="match-kicker">
              ✦ PROCHAIN RENDEZ-VOUS • ${esc(next.roster || "BLFesport")}
            </span>
            <h3 class="match-title">
              ${
                `BLFesport <span style="color:#c77aff">VS</span> ${esc(next.opponent || "Adversaire à confirmer")}`
              }
            </h3>
            <div class="match-detail">
              <span>◷ ${esc(formatDateTime(next.date))}</span>
              <span>⌁ ${esc(next.competition || "Compétition à confirmer")}</span>
              <span>▣ ${esc(next.format || "Format à confirmer")}</span>
            </div>
            ${
              stream
                ? `<p><a class="text-link" href="${esc(stream)}" target="_blank" rel="noopener">Accéder au stream ↗</a></p>`
                : ""
            }
          </div>
          <div class="countdown-wrap">
            <div class="countdown-label">LE MATCH COMMENCE DANS</div>
            <div class="countdown" data-countdown="${esc(next.date)}">
              <div class="countdown-unit"><strong data-days>00</strong><small>JOURS</small></div>
              <div class="countdown-unit"><strong data-hours>00</strong><small>HEURES</small></div>
              <div class="countdown-unit"><strong data-minutes>00</strong><small>MIN</small></div>
              <div class="countdown-unit"><strong data-seconds>00</strong><small>SEC</small></div>
            </div>
            <div class="match-note">Heure locale de votre appareil</div>
          </div>
        `;
      }
    }

    const list = $("#matchList");
    let statsMatches = matches;

    if (list) {
      {
      const recent = matches
        .filter(match => match.status === "finished" || (Number.isFinite(new Date(match.date).getTime()) && new Date(match.date).getTime() < now.getTime()))
        .sort(sortMatchesNewestFirst);

const rows = [
  ...upcoming,
  ...recent
];

const rosterValue = $("#matchRosterFilter")?.value || "all";
const resultValue = $("#matchResultFilter")?.value || "all";
const typeValue = $("#matchTypeFilter")?.value || "all";

const filteredRows = rows.filter(match => {
  const roster = normalizeRosterKey(match.roster || "");
   const selectedRoster = normalizeRosterKey(rosterValue);
   const rosterMatches = rosterValue === "all" || roster === selectedRoster;

  const score = String(match.result || "").match(/(\d+)\s*[-–:]\s*(\d+)/);
  const result = score
    ? Number(score[1]) > Number(score[2]) ? "win"
      : Number(score[1]) < Number(score[2]) ? "loss" : "draw"
    : "";
  const resultMatches = resultValue === "all" ||
    (resultValue === "upcoming"
      ? match.status !== "finished" && new Date(match.date) >= now
      : match.status === "finished" && result === resultValue);

  const isScrim = normalizeOpponentName(match.competition || "").includes("scrim") ||
    normalizeOpponentName(match.type || "") === "friendly";
  const typeMatches = typeValue === "all" ||
    (typeValue === "scrim" ? isScrim : !isScrim);

  return rosterMatches && resultMatches && typeMatches;
});

statsMatches = filteredRows;

const upcomingRows = filteredRows.filter(match =>
  match.status !== "finished" && Number.isFinite(new Date(match.date).getTime()) &&
  new Date(match.date).getTime() >= now.getTime()
);
const pastRows = filteredRows.filter(match =>
  match.status === "finished" ||
  (Number.isFinite(new Date(match.date).getTime()) && new Date(match.date).getTime() < now.getTime())
);
const limitRows = items => showAllMatches ? items : items.slice(0, 3);

const renderMatchRows = items => items.map(match => {
  const scoreParts = String(match.result || "").split(/[-–:]/);
  const scoreA = Number(scoreParts[0]);
  const scoreB = Number(scoreParts[1]);
  const resultClass = match.status === "finished"
    ? (scoreA > scoreB ? "win" : scoreA < scoreB ? "loss" : "draw")
    : "";
  const statusLabel = match.status === "finished"
    ? esc(match.result || "Résultat à renseigner")
    : "À venir";
  const rosterLabel = formatRosterLabel(match.roster);

  let replay = "";
  if (match.replayUrl && validUrl(match.replayUrl)) {
    const replayUrl = validUrl(match.replayUrl);
    const videoId = replayUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/)?.[1];
    if (videoId) {
      replay = '<a class="match-replay" href="' + esc(replayUrl) + '" target="_blank" rel="noopener noreferrer">' +
        '<img src="https://img.youtube.com/vi/' + videoId + '/hqdefault.jpg" alt="Rediffusion du match" loading="lazy">' +
        '<span><span class="replay-play">▶</span> VOIR LA REDIFFUSION</span></a>';
    }
  }

  const matchKey = String(match.id || [
    match.date, match.roster, match.opponent, match.competition, match.result
  ].join("|"));

  return `
    <div class="match-row${match.status === "finished" && match.result ? " has-match-flame" : ""}" data-match-key="${esc(matchKey)}">
      <div class="match-date">${esc(["Roster A", "Roster B", "Roster STAR", "Roster C", "ROSTER DREAM"].includes(match.roster) ? formatDateTime(match.date) : formatDate(match.date))}</div>
      <div class="match-teams">
        <div class="match-team-logo"><img data-blf-theme-logo src="${blfMatchLogo()}" alt="BLFesport"></div>
        <div class="match-team-name">
          <strong>BLFesport</strong><span>VS</span>
          <strong>${esc(match.opponent || "Adversaire à confirmer")}</strong>
        </div>
        <button type="button" class="match-opponent-logo" data-opponent-history="${esc(match.opponent || "")}" aria-label="Voir tous les matchs contre ${esc(match.opponent || "cet adversaire")}" title="Voir l’historique contre cette équipe">
          <img src="${esc(getOpponentLogo(match))}" alt="" onerror="this.onerror=null;this.src='assets/nologo.png';">
        </button>
      </div>
      <div class="match-info match-extra">
        <span>${esc(rosterLabel)}</span>
        <span>${esc(match.competition || "Scrim")}</span>
        <span>${esc(getSeriesFormat(match) || "Format à confirmer")}</span>
      </div>
      <span class="match-status ${resultClass}">${statusLabel}</span>
      <button type="button" class="match-details-toggle" aria-expanded="false" onclick="
        const panel = this.parentElement.querySelector('.match-details-content');
        if (!panel) return;
        panel.hidden = !panel.hidden;
        this.setAttribute('aria-expanded', String(!panel.hidden));
        this.textContent = panel.hidden ? 'EN SAVOIR PLUS' : 'MASQUER LES DÉTAILS';
      ">EN SAVOIR PLUS</button>
      ${match.status === "finished" && match.result
        ? '<button type="button" class="match-flame-button" data-flame-key="' + esc(matchKey) + '" aria-label="Envoyer une flamme à ce match" aria-pressed="false"><span class="match-flame-emoji" aria-hidden="true">🔥</span><span class="match-flame-count">0</span></button>'
        : ""}
      <div class="match-details-content" hidden>${renderMatchDetails(match)}</div>
      ${replay}
    </div>
  `;
}).join("");

const sections = [];
if (upcomingRows.length) {
  sections.push(
    '<section class="competition-match-group competition-match-upcoming">' +
      '<div class="competition-match-group-heading"><span class="competition-match-group-indicator"></span><div><h3>MATCHS À VENIR</h3><p>' + upcomingRows.length + (upcomingRows.length > 1 ? ' rencontres programmées' : ' rencontre programmée') + '</p></div></div>' +
      renderMatchRows(limitRows(upcomingRows)) +
    '</section>'
  );
}
if (pastRows.length) {
  sections.push(
    '<section class="competition-match-group competition-match-past">' +
      '<div class="competition-match-group-heading"><span class="competition-match-group-indicator"></span><div><h3>ANCIENS MATCHS</h3><p>' + pastRows.length + (pastRows.length > 1 ? ' rencontres disputées' : ' rencontre disputée') + '</p></div></div>' +
      renderMatchRows(limitRows(pastRows)) +
    '</section>'
  );
}

// Mémorise les détails ouverts avant de reconstruire les cartes.
const openedMatchKeys = new Set(
  Array.from(list.querySelectorAll(".match-row")).filter(row => {
    const panel = row.querySelector(".match-details-content");
    return panel && !panel.hidden;
  }).map(row => row.dataset.matchKey)
);

list.innerHTML = sections.length
  ? sections.join("")
  : empty("Aucun match ne correspond aux filtres sélectionnés.");
list.querySelectorAll(".match-flame-button").forEach(button => {
  button.addEventListener("click", () => handleFlameClick(button));
});
updateFlameButtons();

// Restaure les détails ouverts après l'affichage de matchs supplémentaires.
list.querySelectorAll(".match-row").forEach(row => {
  if (!openedMatchKeys.has(row.dataset.matchKey)) return;
  const panel = row.querySelector(".match-details-content");
  const button = row.querySelector(".match-details-toggle");
  if (panel && button) {
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    button.textContent = "MASQUER LES DÉTAILS";
  }
});

const toggle = $("#matchListToggle");

if (toggle) {
toggle.style.display = upcomingRows.length > 3 || pastRows.length > 3 ? "" : "none";
  toggle.textContent = showAllMatches
    ? "Réduire ↑"
    : "Voir tous les matchs ↓";

  toggle.onclick = event => {
    event.preventDefault();
    event.stopPropagation();
    showAllMatches = !showAllMatches;
    renderMatches();
  };
}
      }
    }
    
    const stats = $("#seasonStats");

    if (stats) {
      stats.innerHTML = getStats(statsMatches).map(stat => `
        <div class="stat-box">
          <strong>${esc(stat.value)}</strong>
          <span>${esc(stat.label)}</span>
        </div>
      `).join("");
    }

    updateCountdown();
  }

  function renderHomeResults() {
    const host = $("#homeResultsGrid");
    if (!host) return;

   const results = activeMatches()
      .filter(match => match.status === "finished" && !match.example)
      .sort(sortMatchesNewestFirst)
      .slice(0, 3);

    host.innerHTML = results.length
      ? results.map(match => {
          const score = String(match.result || "—");
          const numbers = score.match(/(\d+)\s*[-–:]\s*(\d+)/);

          let status = "";

          if (numbers) {
            status = Number(numbers[1]) > Number(numbers[2])
              ? "win"
              : Number(numbers[1]) < Number(numbers[2])
                ? "loss"
                : "draw";
          }

          const statusText = status === "win"
            ? "VICTOIRE"
            : status === "loss"
              ? "DÉFAITE"
              : status === "draw"
                ? "ÉGALITÉ"
                : "TERMINÉ";

          const opponentName = String(match.opponent || "Adversaire");
          const opponentKey = opponentName.trim().toLowerCase();
          const resolvedOpponentLogo = getOpponentLogo(match);
          const opponentLogo = resolvedOpponentLogo === "assets/nologo.png" ? "" : resolvedOpponentLogo;
          const opponentInitials = opponentName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(part => part[0].toUpperCase())
            .join("");

          return `
            <article class="home-result-card">
              <div class="home-result-heading">
                <span class="home-result-competition">${esc(match.competition || "Compétition")}</span>
                <span class="home-result-status ${status}">${statusText}</span>
              </div>
              <div class="home-result-teams">
                <div class="home-result-team home-result-team--blf">
                  <img data-blf-theme-logo src="${blfMatchLogo()}" alt="Logo BLFesport">
                  <strong>BLFesport</strong>
                </div>
                <div class="home-result-score">${esc(score)}</div>
                <div class="home-result-team home-result-team--opponent">
                  <button type="button" class="home-result-opponent-logo-button" data-opponent-history="${esc(opponentName)}" aria-label="Voir tous les matchs contre ${esc(opponentName)}" title="Voir l’historique contre cette équipe">
                    ${opponentLogo
                      ? `<img src="${esc(opponentLogo)}" alt="">`
                      : `<span class="home-result-monogram" aria-hidden="true">${esc(opponentInitials || "?")}</span>`
                    }
                  </button>
                  <strong>${esc(opponentName)}</strong>
                </div>
              </div>
              <div class="home-result-footer">
                <span class="home-result-roster">${esc(formatRosterLabel(match.roster || "BLFesport"))}</span>
                <span class="home-result-date">${esc(formatDate(match.date))}</span>
              </div>
            </article>
          `;
        }).join("")
      : empty("Aucun résultat disponible pour le moment.");
  }

  function render() {
    renderMatches();
    renderHomeResults();
  }

   initMatchFilters();
   const themeObserver = new MutationObserver(() => updateFlameButtons());
   themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
   loadFlameState();
   if (supabase) supabase.auth.onAuthStateChange((_event, session) => {
     flameSession = session;
     loadFlameState();
   });
   loadDiscordMatches();
  window.BLF_MATCH = {
    getStats,
    render,
    renderMatches,
    renderHomeResults,
    updateCountdown,
    setDiscordMatches(matches) {
      discordMatches = Array.isArray(matches) ? matches : [];
      render();
    },
    setDiscordEvents(events) {
      const nextEvents = (Array.isArray(events) ? events : [])
        .map(event => ({
          id: "discord-event-" + String(event.id || event.guild_scheduled_event_id || event.name || ""),
          opponent: extractOpponentName(event.name || event.title || "Adversaire à confirmer"),
          date: event.scheduled_start_time || event.scheduledStartTime || event.date || "",
          ...extractEventInfo(event.name || event.title || ""),
          competition: "Événement Discord",
          status: "upcoming",
          result: "",
          isDiscordEvent: true,
          discordStatus: event.status
        }))
        .filter(event => event.date);

      // La synchronisation Discord tourne régulièrement : ne reconstruire
      // les matchs que si les informations réellement affichées ont changé.
      const signature = JSON.stringify(nextEvents
        .map(({ id, opponent, date, discordStatus }) => ({ id, opponent, date, discordStatus }))
        .sort((a, b) => a.id.localeCompare(b.id)));

      if (signature === lastDiscordEventsSignature) return;

      lastDiscordEventsSignature = signature;
      discordScheduledEvents = nextEvents;
      render();
    },
    setAirtableMatches(matches) {
      airtableMatches = Array.isArray(matches) ? matches : [];
      render();
    }
  };

  if (window.BLF_AIRTABLE && typeof window.BLF_AIRTABLE.loadMatches === "function") {
    window.BLF_AIRTABLE.loadMatches()
      .then(matches => window.BLF_MATCH.setAirtableMatches(matches))
      .catch(error => console.warn("Synchronisation Airtable BLFesport indisponible :", error));
  }
})();
