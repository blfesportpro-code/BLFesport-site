(function () {
  "use strict";

  const endpoint = "https://blfesport-rosters.enzo-reuziault.workers.dev/rosters";

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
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
          if (!Array.isArray(data.players)) {
            throw new Error("Réponse du Worker invalide.");
          }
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
    document.getElementById("blfPlayerProfile")?.remove();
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
        '<span class="eyebrow">BLFESPORT · PLAYER PROFILE</span>' +
        '<h2 id="blfProfileTitle"></h2>' +
        '<div class="blf-profile-content"><p class="blf-profile-loading">Chargement du profil joueur…</p></div>' +
      '</section>';

    overlay.querySelector("h2").textContent = cardName || "Joueur BLFesport";
    overlay.querySelector(".blf-profile-close").addEventListener("click", closeProfile);
    overlay.addEventListener("click", event => {
      if (event.target === overlay) closeProfile();
    });

    document.body.appendChild(overlay);
    overlay.querySelector(".blf-profile-close").focus();

    try {
      const players = await loadRosters();
      const player = players.find(item => String(item.id) === String(id));

      if (!player) throw new Error("Joueur introuvable dans les rosters.");

      const profile = player.profile || {};
      const preferredName = profile.preferredName || player.displayName || cardName || "Joueur BLFesport";
      overlay.querySelector("#blfProfileTitle").textContent = preferredName;

      const fields = [
        ["Pseudo en jeu", profile.pseudo],
        ["Nom d'affichage", profile.preferredName],
        ["Jeu principal", profile.game],
        ["Rang actuel", profile.rank]
      ].filter(([, value]) => value && String(value).trim());

      const tracker = validUrl(profile.trackerUrl);
      const host = overlay.querySelector(".blf-profile-content");

      if (!fields.length && !tracker) {
        host.innerHTML = '<p class="blf-profile-empty">La présentation de ce joueur n’est pas encore disponible.</p>';
        return;
      }

      host.innerHTML = fields.map(([label, value]) =>
        '<article class="blf-profile-field"><span>' + esc(label) +
        '</span><p>' + esc(value) + '</p></article>'
      ).join("") +
      (tracker
        ? '<a class="blf-profile-tracker" href="' + esc(tracker) +
          '" target="_blank" rel="noopener noreferrer">Voir le profil Tracker.gg ↗</a>'
        : "");
    } catch (error) {
      console.warn("Profil joueur indisponible :", error);
      overlay.querySelector(".blf-profile-content").innerHTML =
        '<p class="blf-profile-empty">Impossible de charger ce profil pour le moment. Réessaie dans quelques instants.</p>';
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
