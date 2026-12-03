/* BLFesport — ouverture robuste du profil */
(() => {
  "use strict";
  const open = () => {
    const overlay = document.getElementById("blfProfileOverlay");
    const content = document.getElementById("blfProfilePageContent");
    const dashboard = document.getElementById("predictionProfileDashboard");
    const identity = document.getElementById("predictionIdentitySection");
    const signOut = document.getElementById("predictionSignOut");
    if (!overlay || !content) return;
    [dashboard, identity, signOut].forEach(node => {
      if (node && node.parentElement !== content) content.appendChild(node);
    });
    overlay.hidden = false;
    if (dashboard) dashboard.hidden = false;
    document.body.classList.add("blf-profile-open");
    overlay.setAttribute("tabindex", "-1");
    overlay.focus({preventScroll:true});
  };
  const close = () => {
    const overlay = document.getElementById("blfProfileOverlay");
    if (overlay) overlay.hidden = true;
    document.body.classList.remove("blf-profile-open");
  };
  document.addEventListener("click", event => {
    if (event.target.closest("#blfUserAvatar")) {
      event.preventDefault();
      open();
    }
    if (event.target.closest("#blfProfileClose")) close();
    if (event.target.id === "blfProfileOverlay") close();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") close();
  });
})();