(function(){
  'use strict';
  const endpoint = 'https://blfesport-rosters.enzo-reuziault.workers.dev/profile';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const validUrl = value => { try { const u = new URL(value); return ['https:','http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
  function closeProfile(){ document.getElementById('blfPlayerProfile')?.remove(); }
  function openProfile(id, name){
    if(!id) return;
    closeProfile();
    const overlay = document.createElement('div'); overlay.id='blfPlayerProfile'; overlay.className='blf-profile-overlay';
    overlay.innerHTML = '<section class="blf-profile-modal" role="dialog" aria-modal="true" aria-labelledby="blfProfileTitle"><button class="blf-profile-close" type="button" aria-label="Fermer">×</button><span class="eyebrow">BLFESPORT · PLAYER PROFILE</span><h2 id="blfProfileTitle"></h2><div class="blf-profile-content"><p class="blf-profile-loading">Chargement du profil joueur…</p></div></section>';
    overlay.querySelector('h2').textContent = name || 'Joueur BLFesport';
    overlay.querySelector('.blf-profile-close').addEventListener('click', closeProfile);
    overlay.addEventListener('click', e => { if(e.target===overlay) closeProfile(); });
    document.body.appendChild(overlay); overlay.querySelector('button').focus();
    fetch(endpoint + '?id=' + encodeURIComponent(id), {cache:'no-store'})
      .then(r => { if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); })
      .then(data => {
        const p = data.profile || data;
        const fields = [['Pseudo en jeu',p.gameNickname],['Jeu principal',p.mainGame],['Rang actuel',p.currentRank],['Disponibilités',p.availability],['Expérience esport',p.esportsExperience],['Présentation',p.otherInfo]].filter(x => x[1] && String(x[1]).trim());
        const tracker = validUrl(p.trackerUrl);
        const host = overlay.querySelector('.blf-profile-content');
        host.innerHTML = fields.length ? fields.map(x => '<article class="blf-profile-field"><span>'+esc(x[0])+'</span><p>'+esc(x[1])+'</p></article>').join('') + (tracker ? '<a class="blf-profile-tracker" href="'+esc(tracker)+'" target="_blank" rel="noopener noreferrer">Voir le profil Tracker.gg ↗</a>' : '') : '<p class="blf-profile-empty">La présentation de ce joueur n’est pas encore disponible.</p>';
      })
      .catch(err => { console.warn('Profil joueur indisponible :',err); overlay.querySelector('.blf-profile-content').innerHTML='<p class="blf-profile-empty">La synchronisation des profils Discord n’est pas encore activée sur le Worker.</p>'; });
  }
  document.addEventListener('click', e => { const card=e.target.closest('.player-chip-clickable'); if(card) openProfile(card.dataset.playerId,card.dataset.playerName); });
  document.addEventListener('keydown', e => { const card=e.target.closest && e.target.closest('.player-chip-clickable'); if(card && (e.key==='Enter'||e.key===' ')){ e.preventDefault(); openProfile(card.dataset.playerId,card.dataset.playerName); } if(e.key==='Escape') closeProfile(); });
})();