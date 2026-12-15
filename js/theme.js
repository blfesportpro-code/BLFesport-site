/* BLFesport — trois thèmes indépendants */
(() => {
  "use strict";
  const KEY = "blfesport_color_theme";
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  const valid = value => ["light", "dark", "christmas"].includes(value) ? value : "dark";
  let choice = "dark";
  try {
    const saved = localStorage.getItem(KEY);
    choice = saved === "auto" ? "dark" : valid(saved || "dark");
  } catch (_) {}

  const apply = () => {
    const isChristmas = choice === "christmas";
    root.classList.toggle("christmas-theme", isChristmas);
    root.dataset.colorTheme = isChristmas ? "dark" : choice;
    root.dataset.themeChoice = choice;
    root.dataset.christmasTheme = isChristmas ? "on" : "off";
    root.style.colorScheme = isChristmas ? "dark" : choice;
    if (meta) meta.setAttribute("content", isChristmas ? "#08140e" : choice === "light" ? "#f1f1f3" : "#100b16");
    document.querySelectorAll("[data-color-theme-choice]").forEach(button => {
      const active = button.dataset.colorThemeChoice === choice;
      button.setAttribute("aria-pressed", String(active));
      button.classList.toggle("is-active", active);
    });
    const quick = document.getElementById("blfChristmasQuickToggle");
    if (quick) {
      const enabled = choice === "christmas";
      quick.classList.toggle("is-enabled", enabled);
      quick.setAttribute("aria-pressed", String(enabled));
      quick.setAttribute("aria-label", enabled ? "Désactiver le thème de Noël" : "Activer le thème de Noël");
      quick.querySelector(".blf-christmas-quick-label").textContent = enabled ? "Quitter Noël" : "Mode Noël";
    }
    document.dispatchEvent(new CustomEvent("blf:themechange", { detail: { choice, isChristmas } }));
  };

  const createQuickToggle = () => {
    if (document.getElementById("blfChristmasQuickToggle")) return;
    const quick = document.createElement("button");
    quick.type = "button";
    quick.id = "blfChristmasQuickToggle";
    quick.className = "blf-christmas-quick-toggle";
    quick.innerHTML = '<span aria-hidden="true">🎄</span><span class="blf-christmas-quick-label">Mode Noël</span>';
    quick.addEventListener("click", () => {
      choice = choice === "christmas" ? "dark" : "christmas";
      try { localStorage.setItem(KEY, choice); } catch (_) {}
      apply();
    });
    document.body.appendChild(quick);
    apply();
  };

  apply();
  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : event.target && event.target.parentElement;
    const button = target && target.closest("[data-color-theme-choice]");
    if (!button) return;
    choice = valid(button.dataset.colorThemeChoice);
    try { localStorage.setItem(KEY, choice); } catch (_) {}
    apply();
  });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createQuickToggle, { once: true });
  } else {
    createQuickToggle();
  }
})();
