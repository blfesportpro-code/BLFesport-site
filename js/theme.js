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
  };

  apply();
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-color-theme-choice]");
    if (!button) return;
    choice = valid(button.dataset.colorThemeChoice);
    try { localStorage.setItem(KEY, choice); } catch (_) {}
    apply();
  });
})();
