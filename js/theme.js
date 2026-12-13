/* BLFesport — préférences d'affichage */
(() => {
  "use strict";
  const KEY = "blfesport_color_theme";
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const valid = value => ["auto", "light", "dark"].includes(value) ? value : "auto";
  let choice = "auto";
  try { choice = valid(localStorage.getItem(KEY) || "auto"); } catch (_) {}

  const apply = () => {
    const resolved = choice === "auto" ? (media.matches ? "dark" : "light") : choice;
    root.dataset.colorTheme = resolved;
    root.dataset.themeChoice = choice;
    root.style.colorScheme = resolved;
    if (meta) meta.setAttribute("content", resolved === "light" ? "#f5f3f8" : "#100b16");
    document.querySelectorAll("[data-color-theme-choice]").forEach(button => {
      const active = button.dataset.colorThemeChoice === choice;
      button.setAttribute("aria-pressed", String(active));
      button.classList.toggle("is-active", active);
    });
  };

  apply();
  if (media.addEventListener) media.addEventListener("change", () => { if (choice === "auto") apply(); });
  else if (media.addListener) media.addListener(() => { if (choice === "auto") apply(); });

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-color-theme-choice]");
    if (!button) return;
    choice = valid(button.dataset.colorThemeChoice);
    try { localStorage.setItem(KEY, choice); } catch (_) {}
    apply();
  });
})();