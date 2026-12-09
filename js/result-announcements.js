/* BLFesport — Annonces animées des nouveaux résultats */
(() => {
  "use strict";

  const SUPABASE_URL = "https://qaamyuiwhnarkrpmfahk.supabase.co";
  const SUPABASE_KEY = "sb_publishable_HHMdnbJxq7BzmG4ApQRyYA_8jg3SH0s";
  const RESULTS_API = "https://blfesport-scrim-results.enzo-reuziault.workers.dev/api/matches";
  // Les résultats déjà présents avant le lancement ne déclenchent pas d'annonce.
  const ACTIVATION_DATE = "2026-12-09T00:00:00+01:00";
  const client = window.BLF_SUPABASE_CLIENT || (window.BLF_SUPABASE_CLIENT = window.supabase?.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null);

  let currentUser = null;
  let queue = [];
  let active = false;
  let scanning = false;

  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function getMatches(payload) {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.matches)) return payload.matches;
    if (Array.isArray(payload?.results)) return payload.results;
    return [];
  }

  function resultScore(match) {
    const score = String(match.result || "").match(/^(\d+)\s*[-–:]\s*(\d+)$/);
    if (!score) return null;
    return { blf: Number(score[1]), opponent: Number(score[2]) };
  }

  function getFlameKey(match) {
    return String(match.id || [
      match.date, match.roster, match.opponent, match.competition, match.result
    ].join("|"));
  }

  function formatMatchDate(value) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value || "Date non renseignée");
    return new Intl.DateTimeFormat("fr-FR", {
      weekday: "long", day: "2-digit", month: "long", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    }).format(parsed);
  }

  async function getSeenIds(userId) {
    const { data, error } = await client
      .from("match_result_announcements_seen")
      .select("match_id")
      .eq("user_id", userId);
    if (error) throw error;
    return new Set((data || []).map(row => String(row.match_id)));
  }

  async function rememberSeen(matchId) {
    const { error } = await client
      .from("match_result_announcements_seen")
      .insert({ user_id: currentUser.id, match_id: String(matchId) });
    if (error?.code === "23505") return false;
    if (error) throw error;
    return true;
  }

  async function loadFlame(match) {
    const key = getFlameKey(match);
    const [{ count, error: countError }, { data: mine, error: mineError }] = await Promise.all([
      client.from("match_flames").select("*", { count: "exact", head: true }).eq("match_key", key),
      client.from("match_flames").select("user_id").eq("match_key", key).eq("user_id", currentUser.id).maybeSingle()
    ]);
    if (countError) console.warn("BLF annonce — compteur de flammes :", countError.message);
    if (mineError) console.warn("BLF annonce — état de la flamme :", mineError.message);
    return { key, count: count || 0, active: Boolean(mine) };
  }

  async function toggleFlame(button, match) {
    if (button.disabled || !currentUser) return;
    button.disabled = true;
    const key = button.dataset.flameKey;
    const wasActive = button.dataset.active === "true";
    try {
      if (wasActive) {
        const { error } = await client.from("match_flames").delete()
          .eq("match_key", key).eq("user_id", currentUser.id);
        if (error) throw error;
        button.dataset.active = "false";
        button.classList.remove("is-active");
        const count = Math.max(0, Number(button.dataset.count || 0) - 1);
        button.dataset.count = String(count);
        button.querySelector(".blf-announcement-flame-count").textContent = String(count);
      } else {
        const { error } = await client.from("match_flames")
          .insert({ match_key: key, user_id: currentUser.id });
        if (error && error.code !== "23505") throw error;
        button.dataset.active = "true";
        button.classList.add("is-active");
        const count = Number(button.dataset.count || 0) + (error ? 0 : 1);
        button.dataset.count = String(count);
        button.querySelector(".blf-announcement-flame-count").textContent = String(count);
      }
      button.setAttribute("aria-pressed", button.dataset.active);
    } catch (error) {
      console.error("BLF annonce — impossible d'enregistrer la flamme :", error);
      button.title = "Impossible d'enregistrer la flamme. Réessaie.";
    } finally {
      button.disabled = false;
    }
  }

  async function closeAnnouncement() {
    const modal = document.getElementById("blfResultAnnouncement");
    if (modal) {
      modal.classList.add("is-closing");
      await new Promise(resolve => window.setTimeout(resolve, 220));
      modal.remove();
    }
    active = false;
    window.setTimeout(showNext, 180);
  }

  async function showMatch(match) {
    const id = String(match.id || match.discordMessageId || "");
    if (!id) return false;

    // Enregistrement avant l'ouverture : navigation ou changement d'appareil
    // ne peut pas faire réapparaître la même annonce.
    try {
      const claimed = await rememberSeen(id);
      if (!claimed) return false;
    } catch (error) {
      console.error("BLF annonce — impossible d'enregistrer le résultat vu :", error);
      return false;
    }

    const score = resultScore(match);
    const outcome = score ? (score.blf > score.opponent ? "VICTOIRE" : score.blf < score.opponent ? "DÉFAITE" : "ÉGALITÉ") : "RÉSULTAT FINAL";
    const outcomeClass = score ? (score.blf > score.opponent ? "is-win" : score.blf < score.opponent ? "is-loss" : "is-draw") : "";
    const flame = await loadFlame(match);
    const players = Array.isArray(match.players)
      ? match.players.map(player => typeof player === "string" ? player : player?.name || player?.nickname || "").filter(Boolean)
      : [];
    const games = Array.isArray(match.games) ? match.games : [];
    const gameMarkup = games.map((game, index) =>
      '<span class="blf-announcement-game"><small>GAME ' + (index + 1) + '</small><strong>' +
      escapeHtml(game?.score || game?.result || "—") + (game?.overtime ? '<em>OT</em>' : '') +
      '</strong></span>'
    ).join("");

    const modal = document.createElement("div");
    modal.id = "blfResultAnnouncement";
    modal.className = "blf-announcement-backdrop";
    modal.innerHTML = `
      <section class="blf-announcement-panel" role="dialog" aria-modal="true" aria-labelledby="blfAnnouncementTitle">
        <button class="blf-announcement-close" type="button" aria-label="Fermer l'annonce">×</button>
        <div class="blf-announcement-kicker"><span></span> NOUVEAU RÉSULTAT BLFESPORT</div>
        <div class="blf-announcement-title"><span>LE SCORE EST TOMBÉ</span><h2 id="blfAnnouncementTitle">${escapeHtml(match.roster || "BLFESPORT")}</h2></div>
        <div class="blf-announcement-versus">
          <div class="blf-announcement-team"><img src="assets/blflogoneww.png" alt="BLFesport"><strong>BLFESPORT</strong></div>
          <div class="blf-announcement-score ${outcomeClass}">
            <span>${escapeHtml(match.result || "—")}</span><small>${outcome}</small>
          </div>
          <div class="blf-announcement-team"><img src="assets/nologo.png" alt="Adversaire"><strong>${escapeHtml(match.opponent || "ADVERSAIRE")}</strong></div>
        </div>
        <div class="blf-announcement-meta">
          <span>${escapeHtml(match.elo || "Niveau non renseigné")}</span>
          <span>${escapeHtml(formatMatchDate(match.date))}</span>
        </div>
        ${gameMarkup ? '<div class="blf-announcement-games">' + gameMarkup + '</div>' : ''}
        ${players.length ? '<div class="blf-announcement-players"><small>JOUEURS</small><p>' + players.map(escapeHtml).join(' · ') + '</p></div>' : ''}
        <div class="blf-announcement-actions">
          <button type="button" class="blf-announcement-flame${flame.active ? ' is-active' : ''}" data-flame-key="${escapeHtml(flame.key)}" data-count="${flame.count}" data-active="${flame.active ? 'true' : 'false'}" aria-pressed="${flame.active}">
            <span aria-hidden="true">🔥</span> <b class="blf-announcement-flame-count">${flame.count}</b> <span>ENVOYER UNE FLAMME</span>
          </button>
          <button type="button" class="blf-announcement-continue">CONTINUER</button>
        </div>
      </section>`;
    document.body.appendChild(modal);
    active = true;
    modal.querySelector(".blf-announcement-close").addEventListener("click", closeAnnouncement);
    modal.querySelector(".blf-announcement-continue").addEventListener("click", closeAnnouncement);
    modal.addEventListener("click", event => {
      if (event.target === modal) closeAnnouncement();
    });
    modal.querySelector(".blf-announcement-flame").addEventListener("click", event => toggleFlame(event.currentTarget, match));
    const onKey = event => {
      if (event.key === "Escape" && document.getElementById("blfResultAnnouncement") === modal) {
        document.removeEventListener("keydown", onKey);
        closeAnnouncement();
      }
    };
    document.addEventListener("keydown", onKey);
    return true;
  }

  async function showNext() {
    if (active || !currentUser || !queue.length) return;
    const next = queue.shift();
    await showMatch(next);
    if (!document.getElementById("blfResultAnnouncement")) {
      active = false;
      if (queue.length) window.setTimeout(showNext, 500);
    }
  }

  async function scanForNewResults() {
    if (!client || !currentUser || scanning) return;
    scanning = true;
    try {
      const response = await fetch(RESULTS_API, { cache: "no-store" });
      if (!response.ok) throw new Error("API résultats : " + response.status);
      const matches = getMatches(await response.json());
      const activation = new Date(ACTIVATION_DATE).getTime();
      const seen = await getSeenIds(currentUser.id);
      queue = matches
        .filter(match => {
          const id = String(match?.id || match?.discordMessageId || "");
          const created = new Date(match?.createdAt || "").getTime();
          return id && Number.isFinite(created) && created >= activation && !seen.has(id);
        })
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      showNext();
    } catch (error) {
      console.warn("BLF annonce — vérification des nouveaux résultats impossible :", error);
    } finally {
      scanning = false;
    }
  }

  async function start(session) {
    const nextUser = session?.user || null;
    if (!nextUser) {
      currentUser = null;
      queue = [];
      return;
    }
    if (currentUser?.id === nextUser.id) return;
    currentUser = nextUser;
    await scanForNewResults();
  }

  if (!client) return;
  client.auth.getSession().then(({ data, error }) => {
    if (!error) start(data?.session || null);
  });
  client.auth.onAuthStateChange((_event, session) => {
    start(session);
  });
})();
