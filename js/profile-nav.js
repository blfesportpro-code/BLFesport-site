/* BLFesport — navigation vers le profil utilisateur */
(() => {
  "use strict";
  const URL = "https://qaamyuiwhnarkrpmfahk.supabase.co";
  const KEY = "sb_publishable_HHMdnbjXq7BzmG4ApQRyYA_8jg3SH0s";
  const link = document.getElementById("blfUserAvatarLink");
  const label = document.getElementById("blfUserAvatarLinkLabel");
  if (!link || !window.supabase?.createClient) return;
  const client = window.supabase.createClient(URL, KEY);
  const update = session => {
    const user = session?.user;
    link.hidden = !user;
    if (!user || !label) return;
    let pseudo = "";
    try { pseudo = localStorage.getItem("blfesport_prediction_pseudo") || ""; } catch {}
    label.textContent = (pseudo || user.email || "BLF").trim().slice(0, 2).toUpperCase();
  };
  client.auth.getSession().then(({ data, error }) => {
    if (!error) update(data?.session || null);
  });
  client.auth.onAuthStateChange((_event, session) => update(session));
})();
