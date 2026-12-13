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
    const select = document.querySelector("#blfColorTheme");
    if (select && select.value !== choice) select.value = choice;
  };
  apply();
  if (media.addEventListener) media.addEventListener("change", () => { if (choice === "auto") apply(); });
  else if (media.addListener) media.addListener(() => { if (choice === "auto") apply(); });
  const mount = () => {
    const header = document.querySelector(".site-header");
    if (!header || document.querySelector("#blfColorTheme")) return;
    const select = document.createElement("select");
    select.id = "blfColorTheme";
    select.className = "blf-theme-select";
    select.setAttribute("aria-label", "Thème du site");
    select.title = "Choisir le thème";
    select.innerHTML = '<option value="auto">Auto</option><option value="light">Clair</option><option value="dark">Sombre</option>';
    select.value = choice;
    select.addEventListener("change", () => {
      choice = valid(select.value);
      try { localStorage.setItem(KEY, choice); } catch (_) {}
      apply();
    });
    header.appendChild(select);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();