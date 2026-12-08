/* BLFesport — actualisation des objectifs sociaux
   Le Worker doit renvoyer du JSON du type :
   { "tiktok": {"followers": 1200}, "twitch": {"followers": 270},
     "youtube": {"followers": 80}, "instagram": {"followers": 35} }
   Remplacer l'URL vide ci-dessous après création/configuration du Worker.
*/
(() => {
  "use strict";

  const STATS_ENDPOINT = "https://blfesport-social-stats.enzo-reuziault.workers.dev/stats";
  const REFRESH_INTERVAL = 5 * 60 * 1000;

  const numberFormat = new Intl.NumberFormat("fr-FR");
  const cards = [...document.querySelectorAll(".social-goal-card[data-network]")];
  const status = document.getElementById("socialGoalsStatus");

  if (!cards.length) return;

  const getCount = value => {
    if (Number.isFinite(value)) return value;
    if (value && typeof value === "object") {
      const candidate = value.followers ?? value.subscribers ?? value.count ?? value.total;
      if (Number.isFinite(Number(candidate))) return Number(candidate);
    }
    return null;
  };

  function updateCard(card, count) {
    const target = Number(card.dataset.target || 0);
    const progress = card.querySelector(".social-goal-progress");
    const fill = progress?.querySelector("span");
    const current = card.querySelector("[data-current]");
    const remaining = card.querySelector("[data-remaining]");
    if (count === null || target <= 0) return;

    const safeCount = Math.max(0, Math.floor(count));
    const percent = Math.min(100, (safeCount / target) * 100);
    if (current) current.textContent = numberFormat.format(safeCount);
    if (fill) fill.style.width = percent.toFixed(2) + "%";
    if (progress) progress.setAttribute("aria-valuenow", String(Math.min(target, safeCount)));
    if (remaining) {
      remaining.textContent = safeCount >= target
        ? "Objectif atteint !"
        : numberFormat.format(target - safeCount) + " abonnés restants";
    }
  }

  async function refresh() {
    if (!STATS_ENDPOINT) {
      if (status) status.textContent = "Connexion en attente : l’URL du Worker de statistiques doit encore être configurée.";
      return;
    }

    try {
      const response = await fetch(STATS_ENDPOINT, {
        method: "GET",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const payload = await response.json();
      const stats = payload.stats && typeof payload.stats === "object" ? payload.stats : payload;

      let updated = 0;
      for (const card of cards) {
        const network = card.dataset.network;
        const count = getCount(stats[network]);
        if (count === null) continue;
        updateCard(card, count);
        updated++;
      }
      if (!updated) throw new Error("Aucune statistique reconnue dans la réponse du Worker.");
      if (status) {
        const date = new Date();
        status.textContent = "Statistiques actualisées automatiquement · " + date.toLocaleTimeString("fr-FR", {hour:"2-digit", minute:"2-digit"});
      }
    } catch (error) {
      if (status) status.textContent = "Statistiques temporairement indisponibles. Les derniers chiffres affichés sont conservés.";
      console.warn("[BLFesport] Impossible de charger les statistiques sociales :", error);
    }
  }

  refresh();
  window.setInterval(refresh, REFRESH_INTERVAL);
})();
