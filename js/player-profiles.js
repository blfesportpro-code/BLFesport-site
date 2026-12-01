(function () {
  "use strict";

  const endpoint = "https://blfesport-rosters.enzo-reuziault.workers.dev/rosters";

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);

  const validUrl = value => {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch {
      return "";
    }
  };

  let rosterRequest = null;

  function loadRosters() {
    if (!rosterRequest) {
      rosterRequest = fetch(endpoint, { cache: "no-store" })
        .then(response => {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(data => {
          if (!Array.isArray(data.players)) throw new Error("Réponse Worker invalide.");
          return data.players;
        })
        .catch(error => {
          rosterRequest = null;
          throw error;
        });
    }
    return rosterRequest;
  }

  function closeProfile() {
    const modal = document.getElementById("blfPlayerProfile");
    if (modal) {
      modal.classList.remove("is-visible");
      window.setTimeout(() => modal.remove(), 180);
    }
    document.body.classList.remove("blf-profile-open");
  }

  async function openProfile(id, cardName) {
    if (!id) return;
    closeProfile();

    const overlay = document.createElement("div");
    overlay.id = "blfPlayerProfile";
    overlay.className = "blf-profile-overlay";
    overlay.innerHTML =
      '<section class="blf-profile-modal" role="dialog" aria-modal="true" aria-labelledby="blfProfileTitle">' +
        '<button class="blf-profile-close" type="button" aria-label="Fermer">×</button>' +
        '<div class="blf-profile-loading"><span class="blf-profile-loader"></span><p>Chargement du profil</p></div>' +
      '</section>';

    overlay.addEventListener("click", event => {
      if (event.target === overlay) closeProfile();
    });
    overlay.querySelector(".blf-profile-close").addEventListener("click", closeProfile);
    document.body.appendChild(overlay);
    document.body.classList.add("blf-profile-open");
    requestAnimationFrame(() => overlay.classList.add("is-visible"));

    try {
      const players = await loadRosters();
      const player = players.find(item => String(item.id) === String(id));
      if (!player) throw new Error("Joueur introuvable.");

      const profile = player.profile || {};
      const displayName = profile.preferredName || player.displayName || cardName || player.username || "Joueur";
      const avatar = validUrl(player.avatar);
      const tracker = validUrl(profile.trackerUrl);
      const roster = player.roster || "BLFESPORT";

      const fields = [
        ["PSEUDO EN JEU", profile.pseudo, "⌁"],
        ["JEU PRINCIPAL", "Rocket League", "◈"]
      ].filter(([, value]) => value && String(value).trim());

      const rankField =
        '<article class="blf-profile-field blf-profile-rank-field">' +
          '<span class="blf-profile-field-icon">✦</span><div><small>RANG ACTUEL</small>' +
          (tracker
            ? '<a class="blf-profile-tracker" href="' + esc(tracker) + '" target="_blank" rel="noopener noreferrer"><span>CONSULTER LE TRACKER</span><b>↗</b></a>'
            : '<p class="blf-profile-no-tracker">Profil Tracker.gg non renseigné</p>') +
          '</div></article>';

      const modal = overlay.querySelector(".blf-profile-modal");
      modal.innerHTML =
        '<button class="blf-profile-close" type="button" aria-label="Fermer">×</button>' +
        '<div class="blf-profile-cover"><span class="blf-profile-cover-mark">BLF</span><span class="blf-profile-kicker">PLAYER IDENTITY</span></div>' +
        '<div class="blf-profile-heading">' +
          '<div class="blf-profile-avatar">' +
            (avatar ? '<img src="' + esc(avatar) + '" alt="Avatar de ' + esc(displayName) + '">' : '<span>' + esc(displayName.slice(0, 2).toUpperCase()) + '</span>') +
          '</div>' +
          '<div class="blf-profile-heading-copy"><span class="blf-profile-roster">' + esc(roster) + '</span>' +
            '<h2 id="blfProfileTitle">' + esc(displayName) + '</h2>' +
            '<span class="blf-profile-handle">@' + esc(player.username || "") + '</span></div>' +
        '</div>' +
        '<div class="blf-profile-divider"><span>INFORMATIONS JOUEUR</span><i></i></div>' +
        '<div class="blf-profile-fields">' +
          (fields.length
            ? fields.map(([label, value, icon]) =>
                '<article class="blf-profile-field"><span class="blf-profile-field-icon">' + icon + '</span><div><small>' + esc(label) + '</small><p>' + esc(value) + '</p></div></article>'
              ).join("")
            : '<p class="blf-profile-empty">La présentation de ce joueur sera bientôt disponible.</p>') +
          rankField +
        '</div>' +
        '<div class="blf-profile-actions">' +
          '<span class="blf-profile-footer-mark">BLFESPORT <i>·</i> GAGNER. PROGRESSER. S’AMUSER.</span>' +
        '</div>';

      modal.querySelector(".blf-profile-close").addEventListener("click", closeProfile);
    } catch (error) {
      console.warn("Profil joueur indisponible :", error);
      const modal = overlay.querySelector(".blf-profile-modal");
      modal.innerHTML =
        '<button class="blf-profile-close" type="button" aria-label="Fermer">×</button>' +
        '<div class="blf-profile-error"><span>BLF</span><h2>Profil indisponible</h2><p>Impossible de charger ce profil pour le moment.</p></div>';
      modal.querySelector(".blf-profile-close").addEventListener("click", closeProfile);
    }
  }

  document.addEventListener("click", event => {
    const card = event.target.closest(".player-chip-clickable");
    if (card) openProfile(card.dataset.playerId, card.dataset.playerName);
  });

  document.addEventListener("keydown", event => {
    const card = event.target.closest && event.target.closest(".player-chip-clickable");
    if (card && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openProfile(card.dataset.playerId, card.dataset.playerName);
    }
    if (event.key === "Escape") closeProfile();
  });
})();