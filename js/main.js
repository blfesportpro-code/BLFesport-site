
/* BLFesport — moteur du site multipages */
(() => {
  "use strict";

  // Mémorise et restaure précisément la position de défilement.
  const SCROLL_POSITION_KEY = "blfesport_scroll_position_v3:" + location.pathname + location.search;
  let userMovedAfterRestore = false;
  let scrollRestored = false;
  const readScrollPosition = () => {
    try {
      const saved = sessionStorage.getItem(SCROLL_POSITION_KEY)
        ?? sessionStorage.getItem("blfesport_scroll_position_v2:" + location.pathname + location.search);
      return Math.max(0, Number(saved) || 0);
    } catch { return 0; }
  };
  const saveScrollPosition = () => {
    try {
      sessionStorage.setItem(SCROLL_POSITION_KEY, String(Math.max(0, window.scrollY || window.pageYOffset || 0)));
    } catch {}
  };
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.addEventListener("scroll", saveScrollPosition, { passive:true });
  window.addEventListener("pagehide", saveScrollPosition);
  window.addEventListener("beforeunload", saveScrollPosition);
  document.addEventListener("click", event => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = link.getAttribute("target");
    if (target && target !== "_self") return;
    saveScrollPosition();
  }, true);
  const markUserMovement = () => { userMovedAfterRestore = true; };
  window.addEventListener("wheel", markUserMovement, { passive:true });
  window.addEventListener("touchstart", markUserMovement, { passive:true });
  window.addEventListener("pointerdown", markUserMovement, { passive:true });
  window.addEventListener("keydown", event => {
    if (["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key)) markUserMovement();
  });
  const restoreScrollPosition = () => {
    if (userMovedAfterRestore || scrollRestored) return;
    const position = readScrollPosition();
    if (position <= 0) { scrollRestored = true; return; }
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (maxScroll < position) return;
    window.scrollTo(0, position);
    scrollRestored = Math.abs(window.scrollY - position) < 3;
    if (scrollRestored && scrollResizeObserver) scrollResizeObserver.disconnect();
  };
  const scrollResizeObserver = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(restoreScrollPosition)
    : null;
  if (scrollResizeObserver) scrollResizeObserver.observe(document.documentElement);
  document.addEventListener("DOMContentLoaded", restoreScrollPosition, { once:true });
  window.addEventListener("load", restoreScrollPosition, { once:true });
  window.addEventListener("pageshow", () => {
    userMovedAfterRestore = false;
    scrollRestored = false;
    restoreScrollPosition();
  });
  [100, 350, 800, 1400, 2500, 4000].forEach(delay => window.setTimeout(restoreScrollPosition, delay));
  if (document.fonts?.ready) document.fonts.ready.then(restoreScrollPosition).catch(() => {});

  // Thème de Noël : actif par défaut du 1er au 30 décembre 2026.
  const CHRISTMAS_THEME_KEY = "blfesport_christmas_theme_v2";
  const christmasNow = new Date();
  const christmasStart = new Date(2026, 11, 1, 0, 0, 0, 0);
  const christmasEnd = new Date(2026, 11, 31, 0, 0, 0, 0);
  const christmasAvailable = christmasNow >= christmasStart && christmasNow < christmasEnd;
  const setChristmasTheme = enabled => {
    const active = christmasAvailable && enabled;
    document.documentElement.classList.toggle("christmas-theme", active);
    document.documentElement.dataset.christmasTheme = active ? "on" : "off";
    const toggle = document.querySelector("#christmasThemeToggle");
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(active));
      toggle.disabled = !christmasAvailable;
      toggle.setAttribute("aria-label", christmasAvailable
        ? (active ? "Désactiver le mode Noël" : "Activer le mode Noël")
        : "Le thème de Noël est terminé pour cette année");
      const state = toggle.querySelector("[data-theme-state]");
      if (state) state.textContent = christmasAvailable ? (active ? "Activé" : "Désactivé") : "Terminé";
      toggle.classList.toggle("is-enabled", active);

    }
    syncChristmasGarland(active);
  };

  let christmasThemeEnabled = christmasAvailable;
  try {
    const savedPreference = localStorage.getItem(CHRISTMAS_THEME_KEY);
    if (christmasAvailable && savedPreference !== null) {
      christmasThemeEnabled = savedPreference === "true";
    } else if (!christmasAvailable) {
      localStorage.removeItem(CHRISTMAS_THEME_KEY);
    }
  } catch (error) {
    console.warn("Préférence du thème de Noël inaccessible :", error);
  }
  setChristmasTheme(christmasThemeEnabled);

  // Décorations et compte à rebours visibles uniquement si le thème est activé.
  function syncChristmasGarland(active) {
    const existing = document.querySelector(".christmas-garland");
    if (!active || !christmasAvailable) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) {
      const garland = document.createElement("div");
      garland.className = "christmas-garland";
      garland.setAttribute("aria-label", "Décorations de Noël BLFesport");
      garland.innerHTML = '<span class="christmas-countdown-label">NOËL DANS</span><strong class="christmas-countdown" id="christmasCountdown" role="timer" aria-label="Compte à rebours avant Noël">Chargement…</strong>';
      const header = document.querySelector(".site-header");
      if (header) header.insertAdjacentElement("afterend", garland);
    }
    updateChristmasCountdown();
  }

  // Compte à rebours jusqu'au 25 décembre à minuit (heure locale du visiteur).
  function updateChristmasCountdown() {
    const host = document.querySelector("#christmasCountdown");
    if (!host) return;
    const now = new Date();
    const christmas = new Date(now.getFullYear(), 11, 25, 0, 0, 0, 0);
    const remaining = christmas.getTime() - now.getTime();
    if (remaining <= 0) {
      host.textContent = "JOYEUX NOËL !";
      host.setAttribute("aria-label", "Joyeux Noël");
      return;
    }
    const totalSeconds = Math.floor(remaining / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = value => String(value).padStart(2, "0");
    host.textContent = days > 0
      ? `${days} J  ${pad(hours)} H  ${pad(minutes)} MIN  ${pad(seconds)} S`
      : `${pad(hours)} H  ${pad(minutes)} MIN  ${pad(seconds)} S`;
    host.setAttribute("aria-label", `Noël dans ${days} jours, ${hours} heures, ${minutes} minutes et ${seconds} secondes`);
  }
  updateChristmasCountdown();
  window.setInterval(() => {
    if (document.documentElement.classList.contains("christmas-theme")) updateChristmasCountdown();
  }, 1000);

  document.addEventListener("click", event => {
    const toggle = event.target.closest("#christmasThemeToggle");
    if (!toggle || !christmasAvailable) return;
    christmasThemeEnabled = !christmasThemeEnabled;
    setChristmasTheme(christmasThemeEnabled);
    try {
      localStorage.setItem(CHRISTMAS_THEME_KEY, String(christmasThemeEnabled));
    } catch (error) {
      console.warn("Impossible d'enregistrer le thème de Noël :", error);
    }
  });

  const data = window.BLF_DATA || {};
  const $ = (selector, root = document) => root.querySelector(selector);

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  
const validUrl = value => {
  if (!value) return "";

  try {
    const url = new URL(value, document.baseURI);
    return ["http:", "https:"].includes(url.protocol)
      ? url.href
      : "";
  } catch {
    return "";
  }
};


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

  const initials = value =>
    String(value || "BLF")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part[0] || "")
      .join("")
      .toUpperCase() || "BLF";


  /* =========================
     ACTUALITÉS
  ========================= */

  function renderNews() {
    const host = $("#newsGrid");
    if (!host) return;

    const cacheKey = "blfesport_discord_announcements_v1";

    const parseNewsDate = value => {
      if (value === null || value === undefined || value === "") return null;
      let date;
      if (typeof value === "number" || /^\d+(\.\d+)?$/.test(String(value).trim())) {
        let numeric = Number(value);
        if (!Number.isFinite(numeric)) return null;
        if (numeric < 1e12) numeric *= 1000;
        date = new Date(numeric);
      } else {
        date = new Date(value);
      }
      return Number.isNaN(date.getTime()) ? null : date;
    };

    const isImportant = value =>
      value === true || value === 1 ||
      ["true", "1", "yes", "oui", "important", "priority", "prioritaire"]
        .includes(String(value ?? "").trim().toLowerCase());

    const normalize = items => items.map(item => ({
      title: item.title || item.name || "Annonce Discord",
      description: item.description || item.content || item.message || "",
      date: item.date || item.posted_at || item.created_at || item.timestamp || "",
      category: item.category || item.type || "Discord",
      important: isImportant(item.important ?? item.is_important ?? item.priority)
    }));

    const render = items => {
      const sorted = [...items].sort((a, b) => {
        if (a.important !== b.important) return Number(b.important) - Number(a.important);
        const dateA = parseNewsDate(a.date)?.getTime() || 0;
        const dateB = parseNewsDate(b.date)?.getTime() || 0;
        return dateB - dateA;
      }).slice(0, 3);

      host.innerHTML = sorted.length
        ? sorted.map(item => {
            const date = parseNewsDate(item.date);
            const dateLabel = date
              ? new Intl.DateTimeFormat("fr-FR", {
                  day: "2-digit", month: "long", year: "numeric"
                }).format(date)
              : "Date non renseignée";
            const timeLabel = date
              ? new Intl.DateTimeFormat("fr-FR", {
                  hour: "2-digit", minute: "2-digit"
                }).format(date)
              : "";
            return `
              <article class="news-card${item.important ? " news-card-important" : ""}">
                <div class="news-meta">
                  <span class="category-pill">${esc(item.category || "Discord")}</span>
                  <span class="news-kind${item.important ? " news-kind-important" : ""}">
                    ${item.important ? "✦ À LA UNE" : "ACTUALITÉ"}
                  </span>
                </div>
                <h3>${esc(item.title || "Annonce BLFesport")}</h3>
                <p>${esc(item.description || "")}</p>
                <div class="news-bottom">
                  <time${date ? ` datetime="${esc(date.toISOString())}"` : ""}>
                    ${esc(dateLabel)}${timeLabel ? ` · ${esc(timeLabel)}` : ""}
                  </time>
                  <span class="news-arrow" aria-hidden="true">↗</span>
                </div>
              </article>
            `;
          }).join("")
        : empty("Aucune annonce disponible pour le moment.");
    };

    let cached = [];
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey) || "[]");
      if (Array.isArray(saved)) cached = saved;
    } catch (error) {
      console.warn("Cache des annonces indisponible.", error);
    }

    const localAnnouncements = Array.isArray(data.announcements)
      ? data.announcements
      : [];

    render(cached.length ? cached : normalize(localAnnouncements));

    let requestInFlight = false;
    let lastSuccessfulFetch = 0;

    const syncAnnouncements = async () => {
      if (requestInFlight || document.visibilityState === "hidden") return;
      requestInFlight = true;
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 12000);

      try {
        const response = await fetch(
          "https://api.dispresso.co/api/espresso/servers/1305208753150365697/site-feed",
          { signal: controller.signal, cache: "no-store" }
        );
        if (!response.ok) throw new Error("Flux Discord indisponible : " + response.status);

        const feed = await response.json();
        const announcements = feed.announcements || feed.data?.announcements;
        if (!Array.isArray(announcements)) {
          throw new Error("Format du flux Discord invalide.");
        }

        const items = normalize(announcements);
        render(items);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(items));
        } catch (error) {
          console.warn("Impossible de sauvegarder les annonces.", error);
        }
        lastSuccessfulFetch = Date.now();
      } catch (error) {
        console.warn("Synchronisation des annonces Discord impossible :", error);
      } finally {
        window.clearTimeout(timeout);
        requestInFlight = false;
      }
    };

    // Vérification immédiate, puis toutes les 15 secondes tant que la page est ouverte.
    syncAnnouncements();
    window.setInterval(syncAnnouncements, 15000);

    // Actualisation immédiate lorsque le visiteur revient sur l'onglet.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" &&
          Date.now() - lastSuccessfulFetch >= 15000) {
        syncAnnouncements();
      }
    });
  }

  /* =========================
     MATCHS ET ÉVÉNEMENTS
  ========================= */

let discordEvents = [];
const DISCORD_EVENTS_CACHE_KEY = "blfesport_discord_events_cache_v1";
const DISCORD_EVENTS_CACHE_MAX_AGE = 6 * 60 * 60 * 1000;

function readCachedDiscordEvents() {
  try {
    const saved = JSON.parse(localStorage.getItem(DISCORD_EVENTS_CACHE_KEY) || "null");
    if (!saved || !Array.isArray(saved.events) || !Number.isFinite(saved.savedAt)) return null;
    if (Date.now() - saved.savedAt > DISCORD_EVENTS_CACHE_MAX_AGE) return null;
    return saved.events;
  } catch {
    return null;
  }
}

function saveCachedDiscordEvents(events) {
  try {
    localStorage.setItem(DISCORD_EVENTS_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      events
    }));
  } catch (error) {
    console.warn("Cache des événements Discord indisponible.", error);
  }
}

let discordEventsRequestInFlight = false;
let lastLiveEventSignature = null;

  function isEventCurrentlyActive(event) {
    const now = Date.now();
    const start = new Date(event.scheduled_start_time).getTime();

    if (!Number.isFinite(start) || start > now) return false;

    const end = event.scheduled_end_time
      ? new Date(event.scheduled_end_time).getTime()
      : null;

    if (end && Number.isFinite(end) && now >= end) return false;

    // Statut 2 : événement Discord déjà commencé.
    // Statut 1 : événement programmé dont l'heure de début est passée.
    return event.status === 2 || event.status === 1;
  }

  function renderLiveEvent() {
    const section = $("#liveEventSection");
    const host = $("#liveEvent");

    if (!section || !host) return;

    const currentEvent = discordEvents.find(isEventCurrentlyActive);

    if (!currentEvent) {
      if (lastLiveEventSignature !== "none") {
        section.hidden = true;
        host.innerHTML = "";
        lastLiveEventSignature = "none";
      }
      return;
    }

    const signature = JSON.stringify({
      id: currentEvent.id || currentEvent.guild_scheduled_event_id || "",
      name: currentEvent.name || "",
      description: currentEvent.description || "",
      start: currentEvent.scheduled_start_time || "",
      end: currentEvent.scheduled_end_time || "",
      status: currentEvent.status
    });

    // Ne touche pas au DOM si l'événement affiché n'a pas changé.
    if (signature === lastLiveEventSignature) return;

    lastLiveEventSignature = signature;
    section.hidden = false;

    const endText = currentEvent.scheduled_end_time
      ? formatDateTime(currentEvent.scheduled_end_time)
      : "Heure de fin non renseignée";

    host.innerHTML = `
      <div class="live-event-box">
        <div class="live-event-label">
          <span class="live-event-dot"></span>
          ÉVÉNEMENT EN COURS
        </div>

        <h2>${esc(currentEvent.name || "Événement BLFesport")}</h2>

        ${
          currentEvent.description
            ? `<p>${esc(currentEvent.description)}</p>`
            : ""
        }

        <div class="live-event-time">
          FIN PRÉVUE · ${esc(endText)}
        </div>
      </div>
    `;
  }

  async function loadDiscordEvents() {
    if (discordEventsRequestInFlight) return;
    discordEventsRequestInFlight = true;

    try {
      const response = await fetch(
        "https://blfesport-discord.enzo-reuziault.workers.dev/",
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Erreur Worker : " + response.status);
      }

      const events = await response.json();

      if (!Array.isArray(events)) {
        throw new Error("Réponse Discord invalide.");
      }

      let eventsToApply = events;

      if (events.length) {
        // Une réponse non vide confirme la liste actuelle des événements.
        saveCachedDiscordEvents(events);
      } else {
        // Un tableau vide ponctuel du Worker ne doit pas faire clignoter
        // les événements déjà connus dans l'onglet Compétitions.
        const cachedEvents = readCachedDiscordEvents();
        if (cachedEvents && cachedEvents.some(event => {
          const start = new Date(event.scheduled_start_time || event.scheduledStartTime || event.date || "").getTime();
          return Number.isFinite(start) && start > Date.now() && ![3, 4].includes(Number(event.status));
        })) {
          eventsToApply = cachedEvents;
        }
      }

      discordEvents = eventsToApply;

      // Met à jour le calendrier, le compte à rebours et les autres affichages.
      window.BLF_MATCH?.setDiscordEvents(eventsToApply);
      renderLiveEvent();

    } catch (error) {
      console.error("Synchronisation Discord impossible :", error);
      // En cas d'échec réseau, restaurer les derniers événements encore valides.
      const cachedEvents = readCachedDiscordEvents();
      if (cachedEvents) {
        discordEvents = cachedEvents;
        window.BLF_MATCH?.setDiscordEvents(cachedEvents);
      }
      renderLiveEvent();
    } finally {
      discordEventsRequestInFlight = false;
    }
  }

  
/* =========================
   DERNIERS RÉSULTATS — ACCUEIL
========================= */



  /* =========================
     ÉQUIPES
  ========================= */

  async function renderRosters() {
    const host = $("#rosterGrid");
    if (!host) return;

    const rosterNames = ["ROSTER DREAM", "ROSTER A", "ROSTER B", "ROSTER ACADEMIQUE"];
    const rosterKeys = ["ROSTER DREAM", "ROSTER A", "ROSTER B", "ROSTER ACADEMIQUE"];
    const getLocalRoster = name => localRosters.find(roster =>
      String(roster.name || "").trim().toUpperCase() === name
    ) || {};
    const localRosters = data.rosters || [];

    host.innerHTML = empty("Chargement des équipes BLFesport…");

    try {
      const response = await fetch(
        "https://blfesport-rosters.enzo-reuziault.workers.dev/",
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Erreur Worker : " + response.status);
      }

      const result = await response.json();

      if (!Array.isArray(result.players)) {
        throw new Error("Données des joueurs invalides.");
      }

      host.innerHTML = rosterNames.map((rosterName, index) => {
        const roster = getLocalRoster(rosterName);

        const players = result.players.filter(player =>
          player.roster === rosterKeys[index]
        );

        return `
          <article class="roster-card">
            <div class="roster-top">
              <div class="roster-emblem">
                BLF<span style="font-size:10px">${String.fromCharCode(65 + index)}</span>
              </div>
              <span class="roster-game">${esc(roster.game || "Rocket League")}</span>
            </div>

            <h3>${esc(rosterName)}</h3>

            <div class="roster-subtitle">
              ${esc(roster.subtitle || "Équipe BLFesport")}
            </div>

            <p>${esc(roster.description || "Roster officiel de BLFesport.")}</p>

            <span class="roster-status">
              ${players.length ? "ROSTER ACTIF" : "RECRUTEMENT / À ANNONCER"}
            </span>

            <div class="players-wrap">
              <h4>JOUEURS · ${players.length}</h4>

              ${
                players.length
                  ? players.map(player => `
                      <div class="player-chip player-chip-clickable" data-player-id="${esc(player.id || "")}" data-player-name="${esc(player.displayName || player.username)}" role="button" tabindex="0" aria-label="Voir le profil de ${esc(player.displayName || player.username)}">
                        <div class="player-avatar">
                          ${
                            validUrl(player.avatar)
                              ? `<img loading="lazy" src="${esc(validUrl(player.avatar))}" alt="Avatar de ${esc(player.displayName || player.username)}">`
                              : esc(initials(player.displayName || player.username))
                          }
                        </div>
                        <div>
                          <strong>${esc(player.displayName || player.username)}</strong>
                          <small>@${esc(player.username || "")}</small>
                        </div>
                      </div>
                    `).join("")
                  : empty("Aucun joueur annoncé officiellement.")
              }
            </div>

            <div class="roster-foot">
              ${esc(roster.game || "Rocket League")} / BLFESPORT
            </div>
          </article>
        `;
      }).join("");

    } catch (error) {
      console.error("Synchronisation des rosters impossible :", error);

      host.innerHTML = localRosters.length
        ? rosterNames.map((rosterName, index) => {
            const roster = getLocalRoster(rosterName);
            if (!roster.name) return "";
            const players = roster.players || [];

            return `
              <article class="roster-card">
                <div class="roster-top">
                  <div class="roster-emblem">
                    BLF<span style="font-size:10px">${String.fromCharCode(65 + index)}</span>
                  </div>
                  <span class="roster-game">${esc(roster.game || "Rocket League")}</span>
                </div>

                <h3>${esc(roster.name || rosterName || "Roster")}</h3>
                <div class="roster-subtitle">${esc(roster.subtitle || "Équipe BLFesport")}</div>
                <p>${esc(roster.description || "Présentation à venir.")}</p>

                <span class="roster-status">${esc(roster.status || "Informations à venir")}</span>

                <div class="players-wrap">
                  <h4>JOUEURS · ${players.length}</h4>

                  ${
                    players.length
                      ? players.map(player => `
                          <div class="player-chip">
                            <div class="player-avatar">
                              ${
                                validUrl(player.avatar)
                                  ? `<img loading="lazy" src="${esc(validUrl(player.avatar))}" alt="">`
                                  : esc(initials(player.nickname))
                              }
                            </div>
                            <div>
                              <strong>${esc(player.nickname || "Pseudo à renseigner")}</strong>
                              <small>${esc(player.role || "Joueur")}</small>
                            </div>
                          </div>
                        `).join("")
                      : empty("Aucun joueur disponible.")
                  }
                </div>

                <div class="roster-foot">
                  ${esc(roster.game || "Esport")} / BLFESPORT
                </div>
              </article>
            `;
          }).join("")
        : empty("Impossible de charger les rosters pour le moment.");
    }
  }


  /* =========================
     VIDÉOS
  ========================= */

  function renderVideos() {
    const host = $("#videoGrid");
    if (!host) return;

    const videos = Array.isArray(data.videos) ? data.videos : [];

    const render = items => {
      host.innerHTML = items.length
        ? items.map(video => {
            const id = video.youtubeId || "";
            const url = validUrl(video.url) ||
              (id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : "");

            const thumbnail = id
              ? `https://img.youtube.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`
              : "";

            return `
              <article class="video-card">
                ${
                  thumbnail
                    ? `<a class="video-thumb" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
                         <img loading="lazy" src="${esc(thumbnail)}" alt="${esc(video.title || "Vidéo BLFesport")}">
                       </a>`
                    : ""
                }
                <div class="video-body">
                  <small>${esc(video.type || "Publication")} · ${esc(formatDate(video.date))}</small>
                  <h4>${esc(video.title || "Vidéo BLFesport")}</h4>
                  <p>${esc(video.description || "")}</p>
                  ${
                    url
                      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Regarder la vidéo ↗</a>`
                      : ""
                  }
                </div>
              </article>
            `;
          }).join("")
        : empty("Aucune vidéo publiée pour le moment.");
    };

    // Affiche les vidéos renseignées dans data.js.
    render(videos);

    /*
      Pour activer la récupération automatique YouTube,
      une clé API devra être configurée séparément dans
      window.BLF_YOUTUBE_API_KEY.

      La clé qui était écrite directement dans l'ancien
      main.js n'est volontairement pas recopiée ici.
    */
    const apiKey = window.BLF_YOUTUBE_API_KEY;
    const handle = "@BLFesport";

    if (!apiKey) return;

    fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&forHandle=${encodeURIComponent(handle)}&key=${encodeURIComponent(apiKey)}`
    )
      .then(response => {
        if (!response.ok) throw new Error("Erreur de récupération de la chaîne.");
        return response.json();
      })
      .then(channel => {
        const playlist = channel.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
        if (!playlist) throw new Error("Playlist YouTube introuvable.");

        return fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(playlist)}&maxResults=3&key=${encodeURIComponent(apiKey)}`
        );
      })
      .then(response => {
        if (!response.ok) throw new Error("Erreur de récupération des vidéos.");
        return response.json();
      })
      .then(result => {
        if (!result.items?.length) return;

        const latestVideos = result.items.map(item => ({
          title: item.snippet.title,
          description: item.snippet.description,
          date: item.snippet.publishedAt,
          youtubeId: item.snippet.resourceId?.videoId,
          type: "YouTube"
        }));

        render(latestVideos);
      })
      .catch(error => {
        console.warn("Synchronisation YouTube impossible :", error);
      });
  }


  /* =========================
     STAFF
  ========================= */

 
const STAFF_SUPABASE_URL = "https://qaamyuiwhnarkrpmfahk.supabase.co";
  const STAFF_SUPABASE_KEY = "sb_publishable_HHMdnbjXq7BzmG4ApQRyYA_8jg3SH0s";
  const STAFF_PREDICTIONS_API = "https://blfesport-airtable-api.enzo-reuziault.workers.dev/api/predictions";
  const staffSupabase = window.supabase?.createClient
    ? window.supabase.createClient(STAFF_SUPABASE_URL, STAFF_SUPABASE_KEY)
    : null;
  const normalizeStaffPseudo = value => String(value || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  const STAFF_AVATAR_CACHE_KEY = "blfesport_staff_avatar_backup_v1";
  let staffPublicProfilesPromise = null;
  let staffLeaderboardPromise = null;
  let staffAvatarMap = (() => {
    try {
      return JSON.parse(localStorage.getItem(STAFF_AVATAR_CACHE_KEY) || "{}") || {};
    } catch {
      return {};
    }
  })();
  let staffAvatarSyncStarted = false;

  async function loadStaffPublicProfiles(forceRefresh = false) {
    if (!staffSupabase) return [];
    if (forceRefresh) staffPublicProfilesPromise = null;
    if (!staffPublicProfilesPromise) {
      staffPublicProfilesPromise = staffSupabase.from("public_profiles")
        .select("pseudo,avatar_url")
        .then(({ data, error }) => {
          if (error) throw error;
          return data || [];
        }).catch(error => {
          console.warn("BLF Staff — photos de profil :", error.message);
          staffPublicProfilesPromise = null;
          return [];
        });
    }
    return staffPublicProfilesPromise;
  }

  function applyStaffAvatar(img, url) {
    if (!img || !url || img.dataset.currentAvatar === url) return;
    const probe = new Image();
    probe.onload = () => {
      img.src = url;
      img.dataset.currentAvatar = url;
      img.hidden = false;
      const fallback = img.previousElementSibling;
      if (fallback) fallback.hidden = true;
    };
    probe.onerror = () => {};
    probe.src = url;
  }

  async function refreshStaffAvatars() {
    const profiles = await loadStaffPublicProfiles(true);
    if (!profiles.length) return;
    const nextMap = {};
    profiles.forEach(profile => {
      const pseudo = normalizeStaffPseudo(profile.pseudo);
      const url = validUrl(profile.avatar_url);
      if (pseudo && url) nextMap[pseudo] = url;
    });
    if (!Object.keys(nextMap).length) return;
    staffAvatarMap = { ...staffAvatarMap, ...nextMap };
    try {
      localStorage.setItem(STAFF_AVATAR_CACHE_KEY, JSON.stringify(staffAvatarMap));
    } catch (error) {
      console.warn("BLF Staff — sauvegarde locale des photos impossible :", error);
    }
    document.querySelectorAll("[data-staff-avatar-for]").forEach(img => {
      const url = staffAvatarMap[img.dataset.staffAvatarFor]
        || validUrl(img.dataset.staffAvatarFallback);
      applyStaffAvatar(img, url);
    });
    const modalAvatar = document.querySelector("[data-staff-modal-avatar]");
    if (modalAvatar) {
      const pseudo = normalizeStaffPseudo(modalAvatar.dataset.staffPseudo || "");
      const url = staffAvatarMap[pseudo];
      if (url) applyStaffModalAvatar(modalAvatar, url, pseudo);
    }
  }

  function applyStaffModalAvatar(current, url, pseudo) {
    if (!current || !url || current.dataset.currentAvatar === url) return;
    const probe = new Image();
    probe.onload = () => {
      const img = current.tagName === "IMG" ? current : document.createElement("img");
      img.alt = "Photo de profil de " + pseudo;
      img.dataset.staffModalAvatar = "true";
      img.dataset.staffPseudo = pseudo;
      img.dataset.currentAvatar = url;
      img.referrerPolicy = "no-referrer";
      img.src = url;
      if (img !== current) current.replaceWith(img);
    };
    probe.onerror = () => {};
    probe.src = url;
  }

  function startStaffAvatarSync() {
    if (staffAvatarSyncStarted) return;
    staffAvatarSyncStarted = true;
    refreshStaffAvatars();
    window.setInterval(() => {
      if (document.visibilityState === "visible") refreshStaffAvatars();
    }, 10000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshStaffAvatars();
    });
  }

  async function loadStaffLeaderboard() {
    if (!staffLeaderboardPromise) {
      staffLeaderboardPromise = fetch(STAFF_PREDICTIONS_API, { cache: "no-store" })
        .then(async response => {
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.error || "Statistiques indisponibles.");
          return Array.isArray(payload.leaderboard) ? payload.leaderboard : [];
        }).catch(error => {
          console.warn("BLF Staff — classement des pronostics :", error.message);
          staffLeaderboardPromise = null;
          throw error;
        });
    }
    return staffLeaderboardPromise;
  }

  function closeStaffProfile() {
    document.getElementById("staffProfileModal")?.remove();
    document.body.classList.remove("staff-profile-open");
  }

  async function openStaffProfile(member) {
    closeStaffProfile();
    const pseudo = String(member.predictionPseudo || member.nickname || "").trim();
    const key = normalizeStaffPseudo(pseudo);
    const modal = document.createElement("div");
    modal.id = "staffProfileModal";
    modal.className = "prediction-player-modal staff-profile-modal";
    modal.innerHTML =
      '<section class="prediction-player-card staff-profile-card" role="dialog" aria-modal="true" aria-labelledby="staffProfileTitle">' +
        '<button type="button" class="prediction-player-close" aria-label="Fermer">×</button>' +
        '<div class="prediction-player-top">' +
          '<span class="prediction-player-avatar-fallback" data-staff-modal-avatar>' + esc(initials(pseudo)) + '</span>' +
          '<div><small>PROFIL STAFF · PRONOSTICS</small><h2 id="staffProfileTitle">' + esc(member.nickname || pseudo) + '</h2>' +
          '<p>' + esc(member.role || "Membre du staff") + ' · Compte : ' + esc(pseudo) + '</p></div>' +
        '</div>' +
        '<div class="staff-profile-description"><small>À PROPOS</small><p>' + esc(member.bio || "Présentation à venir.") + '</p></div>' +
        '<div class="staff-profile-stats-heading">STATISTIQUES DE PRONOSTICS</div>' +
        '<div class="prediction-player-stats staff-profile-stats" data-staff-stats>' +
          '<p class="staff-profile-loading">Chargement des statistiques…</p>' +
        '</div>' +
      '</section>';
    modal.addEventListener("click", event => {
      if (event.target === modal) closeStaffProfile();
    });
    modal.querySelector(".prediction-player-close").addEventListener("click", closeStaffProfile);
    document.body.appendChild(modal);
    document.body.classList.add("staff-profile-open");
    modal.querySelector(".prediction-player-close").focus();

    const publicProfiles = await loadStaffPublicProfiles();
    if (!modal.isConnected) return;
    staffAvatarMap = Object.fromEntries(publicProfiles
      .filter(profile => profile.pseudo)
      .map(profile => [normalizeStaffPseudo(profile.pseudo), validUrl(profile.avatar_url)]));
    const avatar = staffAvatarMap[key] || validUrl(member.avatar);
    if (avatar) {
      const avatarHost = modal.querySelector("[data-staff-modal-avatar]");
      const img = document.createElement("img");
      img.alt = "Photo de profil de " + pseudo;
      img.dataset.staffModalAvatar = "true";
      img.dataset.staffPseudo = key;
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => {
        const fallback = document.createElement("span");
        fallback.className = "prediction-player-avatar-fallback";
        fallback.textContent = initials(pseudo);
        fallback.dataset.staffModalAvatar = "true";
        fallback.dataset.staffPseudo = key;
        img.replaceWith(fallback);
      }, { once: true });
      img.dataset.currentAvatar = avatar;
      img.src = avatar;
      avatarHost.replaceWith(img);
    }

    const statsHost = modal.querySelector("[data-staff-stats]");
    try {
      const rows = await loadStaffLeaderboard();
      const row = rows.find(item => normalizeStaffPseudo(item.pseudo) === key);
      if (!modal.isConnected) return;
      if (!row) {
        statsHost.innerHTML = '<p class="staff-profile-loading">Aucune statistique de pronostics trouvée pour ce compte.</p>';
        return;
      }
      statsHost.innerHTML =
        '<article><small>CLASSEMENT</small><strong>#' + esc(row.rank ?? "—") + '</strong></article>' +
        '<article><small>POINTS</small><strong>' + esc(row.points ?? 0) + ' <em>PTS</em></strong></article>' +
        '<article><small>PRONOSTICS TERMINÉS</small><strong>' + esc(row.pronostics ?? 0) + '</strong></article>';
    } catch (error) {
      if (modal.isConnected) statsHost.innerHTML = '<p class="staff-profile-loading">Les statistiques ne sont pas disponibles pour le moment.</p>';
    }
  }

  function renderStaff() {
    const host = $("#staffGrid");
    if (!host) return;
    const items = Array.isArray(data.staff) ? data.staff : [];
    host.innerHTML = items.length
      ? items.map((member, index) => {
          const pseudo = member.predictionPseudo || member.nickname || "BLF";
          return `
            <article class="staff-card" data-staff-card data-staff-index="${index}" role="button" tabindex="0"
              aria-label="Ouvrir le profil et les statistiques de ${esc(member.nickname || pseudo)}">
              <div class="staff-avatar">
                <span class="staff-avatar-fallback">${esc(initials(pseudo))}</span>
                <img data-staff-avatar-for="${esc(normalizeStaffPseudo(pseudo))}" data-staff-avatar-fallback="${esc(member.avatar || "")}" alt="Photo de profil de ${esc(pseudo)}" loading="lazy" referrerpolicy="no-referrer" hidden>
              </div>
              <div class="staff-info">
                <span class="staff-label">BLFESPORT STAFF</span>
                <h3>${esc(member.nickname || "Pseudo à renseigner")}</h3>
                <div class="staff-role">${esc(member.role || "Fonction à renseigner")}</div>
                <div class="staff-card-hint"><span>VOIR LE PROFIL & LES STATS</span><span class="staff-card-hint-icon" aria-hidden="true">↗</span></div>
              </div>
            </article>
          `;
        }).join("")
      : empty("Les responsables seront présentés ici.");

    host.querySelectorAll("[data-staff-avatar-for]").forEach(img => {
      const cachedAvatar = staffAvatarMap[img.dataset.staffAvatarFor]
        || validUrl(img.dataset.staffAvatarFallback);
      applyStaffAvatar(img, cachedAvatar);
    });
    startStaffAvatarSync();

    const openCard = card => {
      const member = items[Number(card.dataset.staffIndex)];
      if (member) openStaffProfile(member);
    };
    if (!host.dataset.staffInteractionsReady) {
      host.addEventListener("click", event => {
        const card = event.target.closest("[data-staff-card]");
        if (card && host.contains(card)) openCard(card);
      });
      host.addEventListener("keydown", event => {
        const card = event.target.closest("[data-staff-card]");
        if (!card || !host.contains(card) || !["Enter", " "].includes(event.key)) return;
        event.preventDefault();
        openCard(card);
      });
      host.dataset.staffInteractionsReady = "true";
    }
    if (!document.documentElement.dataset.staffProfileEscapeReady) {
      document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeStaffProfile();
      });
      document.documentElement.dataset.staffProfileEscapeReady = "true";
    }
  }


  /* =========================
     PARTENAIRES
  ========================= */

  function renderPartners() {
    const host = $("#partnerGrid");
    if (!host) return;

    const items = data.partners || [];

    host.innerHTML = items.length
      ? items.map(partner => `
          <article class="partner-card">
            ${
              validUrl(partner.logo)
                ? `<img class="partner-logo" loading="lazy" src="${esc(validUrl(partner.logo))}" alt="">`
                : `<div class="partner-placeholder">${esc(initials(partner.name))}</div>`
            }

            <strong>${esc(partner.name || "Partenaire à annoncer")}</strong>
            <p>${esc(partner.description || "Informations à venir.")}</p>

            ${
              validUrl(partner.url)
                ? `<a href="${esc(validUrl(partner.url))}" target="_blank" rel="noopener noreferrer">Visiter le site ↗</a>`
                : ""
            }
          </article>
        `).join("")
      : empty("Les partenaires officiels seront affichés ici.");
  }


  /* =========================
     BOUTIQUE
  ========================= */

  function renderShop() {
    const host = $("#shopGrid");
    if (!host) return;

    const items = data.shop || [];

    host.innerHTML = items.length
      ? items.map(product => `
          <article class="shop-card">
            <div class="shop-image">
              ${
                validUrl(product.image)
                  ? `<img loading="lazy" src="${esc(validUrl(product.image))}" alt="">`
                  : "BLF"
              }
            </div>

            <div class="shop-body">
              <h3>${esc(product.name || "Produit BLFesport")}</h3>
              <div class="shop-price">${esc(product.price || "Prix à définir")}</div>
              <p>${esc(product.description || "Description à venir.")}</p>

              <button
                class="button button-ghost"
                type="button"
                disabled
                title="La boutique n'est pas encore ouverte">
                ${product.available ? "Bientôt disponible" : "Indisponible pour le moment"}
              </button>
            </div>
          </article>
        `).join("")
      : empty("Les produits seront annoncés ici.");
  }


  /* =========================
     RÉSEAUX SOCIAUX
  ========================= */

  function renderSocial() {
    const social = data.site?.social || {};

    const labels = {
      discord: "Discord",
      twitch: "Twitch",
      youtube: "YouTube",
      tiktok: "TikTok",
      instagram: "Instagram",
      x: "X"
    };

    document.querySelectorAll(".external-social").forEach(link => {
      const key = link.dataset.social;
      const url = validUrl(social[key] || "");

      if (url) {
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.classList.remove("unavailable");
      } else {
        link.href = "#";
        link.classList.add("unavailable");
        link.setAttribute(
          "aria-label",
          `${labels[key] || key} : lien à renseigner`
        );
        link.addEventListener("click", event => event.preventDefault());
      }
    });

    const host = $("#socialLinks");

    if (host) {
      const icons = {
        discord: ["https://cdn.simpleicons.org/discord/5865F2", "Discord"],
        twitch: ["https://cdn.simpleicons.org/twitch/9146FF", "Twitch"],
        youtube: ["https://cdn.simpleicons.org/youtube/FF0033", "YouTube"],
        tiktok: ["https://cdn.simpleicons.org/tiktok/FFFFFF", "TikTok"],
        instagram: ["https://cdn.simpleicons.org/instagram/E4405F", "Instagram"],
        x: ["https://cdn.simpleicons.org/x/FFFFFF", "X"]
      };

      host.innerHTML = Object.entries(labels)
        .map(([key, label]) => {
          const url = validUrl(social[key] || "");
          const icon = icons[key];

          return url
            ? `<a class="social-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}" title="${esc(label)}"><img src="${icon[0]}" alt="${esc(label)}" loading="lazy"></a>`
            : "";
        })
        .join("");
    }
  }


  /* =========================
     INITIALISATION
  ========================= */

  function setup() {
    if (data.site) {
      const tagline = $("#heroTagline");
      const description = $("#heroDescription");

      if (tagline) {
        tagline.textContent =
          data.site.tagline || "L'ambition. La précision. La victoire.";
      }

      if (description) {
        description.textContent = data.site.description || "";
      }

      document.title =
        `${data.site.name || "BLFesport"} — Organisation esport`;
    }

    const year = $("#year");
    if (year) year.textContent = new Date().getFullYear();

    renderNews();
    window.BLF_MATCH?.render();
    renderLiveEvent();
    loadDiscordEvents();
    // Synchronisation des événements Discord toutes les 20 secondes.
    window.setInterval(loadDiscordEvents, 20000);
    renderRosters();
    renderVideos();
    renderStaff();
    renderPartners();
    renderShop();
    renderSocial();

    setInterval(() => window.BLF_MATCH?.updateCountdown(), 1000);

    const toggle = $("#menuToggle");
    const nav = $("#mainNav");
    const currentPage = window.location.pathname.split("/").pop() || "index.html";

nav?.querySelectorAll("a").forEach(link => {
  const linkPage = new URL(link.href, window.location.href).pathname.split("/").pop() || "index.html";
  const isCurrent = linkPage === currentPage && !link.classList.contains("nav-prediction-link");

  link.classList.toggle("active", isCurrent);

  if (isCurrent) {
    link.setAttribute("aria-current", "page");
  } else {
    link.removeAttribute("aria-current");
  }
});

    toggle?.addEventListener("click", () => {
      if (!nav) return;

      const open = nav.classList.toggle("open");

      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute(
        "aria-label",
        open ? "Fermer le menu" : "Ouvrir le menu"
      );
    });

    nav?.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        nav.classList.remove("open");
        toggle?.setAttribute("aria-expanded", "false");
      });
    });

     /* =========================
   COMPTEURS ANIMÉS
========================= */

// Les compteurs gardent directement leur valeur finale au chargement.
// Cela évite le retour visuel à zéro à chaque actualisation.
document.querySelectorAll(".count-up").forEach(counter => {
  const target = Number(counter.dataset.target);
  if (Number.isFinite(target)) {
    counter.textContent = String(target).padStart(2, "0");
  }
});
    
    // Pas d'animation qui masque puis révèle les textes au rechargement.
    // Les contenus restent visibles immédiatement sur toutes les pages.

  }

  document.addEventListener("DOMContentLoaded", setup);

})();
