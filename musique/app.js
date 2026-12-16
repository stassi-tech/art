// MNEMOMUSIQUE v1 — app.js
// v1 (16 déc. 2026, demande de Stéphane) : première page de jeu. On écoute 30 secondes d'un morceau (joué directement depuis
// Wikimedia Commons, dans la version MP3 que Commons fabrique pour chaque fichier son : elle marche aussi sur iPhone),
// puis on retrouve l'époque, le compositeur ou l'œuvre parmi 4 propositions. Les données viennent de donnees.js,
// fabriqué à partir de musique.xlsx.
// Pourquoi il faut toucher ▶ : les navigateurs refusent de jouer un son tant que l'utilisateur n'a pas touché la page.
const APP_VERSION = 'v1';
const DUREE = 30;                 // secondes d'écoute par extrait
const $ = (id) => document.getElementById(id);
const D = window.MUSIQUE || { morceaux: [], epoques: [], accueil: '' };
const audio = $('audio');

let reglage = { type: 'epoque', n: 10 };
let partie = null;   // { liste, i, score, erreurs, q }
let finExtrait = 0, minuterie = null;

// ---------- outils ----------
const melange = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uniques = (a) => [...new Set(a)];
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ordreEpoques = D.epoques.map((e) => e.nom);
const rangEpoque = (e) => { const k = ordreEpoques.indexOf(e); return k < 0 ? 99 : k; };
function montre(ecran) { ['ecran-accueil', 'ecran-question', 'ecran-bilan'].forEach((id) => $(id).classList.toggle('cache', id !== ecran)); window.scrollTo(0, 0); }

// ---------- accueil ----------
$('version').textContent = APP_VERSION;
if (D.accueil) $('img-accueil').src = D.accueil; else document.querySelector('.tableau-accueil').classList.add('cache');
$('liste-epoques').innerHTML = D.epoques.map((e) => `<div class="epoque"><b>${esc(e.nom)}</b> <small>${esc(e.dates)}</small><br>${esc(e.texte)}</div>`).join('');
function boutons(idGroupe, attr, cle, conv) {
  $(idGroupe).addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    $(idGroupe).querySelectorAll('button').forEach((x) => x.classList.toggle('actif', x === b));
    reglage[cle] = conv(b.dataset[attr]);
  });
}
boutons('choix-type', 'type', 'type', (v) => v);
boutons('choix-nombre', 'n', 'n', (v) => Number(v));

// ---------- questions ----------
function choisirType(m) {
  let t = reglage.type;
  if (t === 'melange') t = melange(['epoque', 'compositeur', 'oeuvre'])[0];
  if (t === 'compositeur' && /^anonyme/i.test(m.c)) t = 'epoque';   // pas de question « compositeur » pour un chant anonyme
  return t;
}
function propositions(m, t) {
  const autres = D.morceaux.filter((x) => x !== m);
  let bonne, pool;
  if (t === 'epoque') {
    bonne = m.e;
    // les époques voisines d'abord : c'est là qu'on hésite vraiment
    pool = uniques(D.morceaux.map((x) => x.e)).filter((e) => e !== bonne).sort((a, b) => Math.abs(rangEpoque(a) - rangEpoque(m.e)) - Math.abs(rangEpoque(b) - rangEpoque(m.e)) || Math.random() - .5);
    pool = melange(pool.slice(0, 4)).slice(0, 3);
  } else if (t === 'compositeur') {
    bonne = m.c;
    const proches = melange(uniques(autres.filter((x) => x.e === m.e).map((x) => x.c)));
    const loin = melange(uniques(autres.map((x) => x.c)));
    pool = uniques([...proches.slice(0, 2), ...loin]).filter((c) => c !== bonne && !/^anonyme/i.test(c)).slice(0, 3);
  } else {
    bonne = m.t;
    pool = melange(uniques(autres.filter((x) => x.c !== m.c).map((x) => x.t))).slice(0, 3);
  }
  return { bonne, choix: melange([bonne, ...pool]) };
}
const TEXTES = { epoque: 'De quelle époque est cette musique ?', compositeur: 'Qui a composé cette musique ?', oeuvre: 'Quelle est cette œuvre ?' };

// ---------- partie ----------
function nouvellePartie() {
  let liste = melange(D.morceaux);
  if (reglage.n) liste = liste.slice(0, reglage.n);
  partie = { liste, i: 0, score: 0, erreurs: [] };
  montre('ecran-question'); poserQuestion();
}
function poserQuestion() {
  arreter();
  const m = partie.liste[partie.i]; const t = choisirType(m); const p = propositions(m, t);
  partie.q = { m, t, ...p, repondu: false };
  $('num-question').textContent = `Morceau ${partie.i + 1} sur ${partie.liste.length}`;
  $('score-cours').textContent = `${partie.score} bonne${partie.score > 1 ? 's' : ''} réponse${partie.score > 1 ? 's' : ''}`;
  $('texte-question').textContent = TEXTES[t];
  $('reponses').innerHTML = p.choix.map((c, k) => `<button class="reponse" data-k="${k}">${esc(c)}</button>`).join('');
  $('correction').classList.add('cache');
  $('barre').style.width = '0';
  $('etat-son').textContent = 'Touchez ▶ pour écouter l\'extrait';
}
$('reponses').addEventListener('click', (ev) => {
  const b = ev.target.closest('.reponse'); const q = partie && partie.q; if (!b || !q || q.repondu) return;
  q.repondu = true;
  const choix = q.choix[Number(b.dataset.k)]; const juste = choix === q.bonne;
  if (juste) partie.score++; else partie.erreurs.push(q.m);
  $('reponses').querySelectorAll('.reponse').forEach((x) => {
    x.disabled = true;
    if (q.choix[Number(x.dataset.k)] === q.bonne) x.classList.add('bonne'); else if (x === b) x.classList.add('fausse');
  });
  $('verdict').className = 'verdict ' + (juste ? 'ok' : 'ko');
  $('verdict').textContent = juste ? '✔ Bravo !' : `✘ C'était : ${q.bonne}`;
  $('fiche').innerHTML = fiche(q.m);
  $('correction').classList.remove('cache');
  $('btn-suivant').textContent = partie.i + 1 < partie.liste.length ? 'Suivant →' : 'Voir mon bilan →';
  $('correction').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
function fiche(m) {
  const interp = [m.i, m.a].filter(Boolean).join(', ');
  return `<div class="titre">${esc(m.t)}</div>
    <div><b>${esc(m.c)}</b>${m.d ? ' — ' + esc(m.d) : ''}</div>
    <div>${esc(m.e)} · ${esc(m.g)} · ${esc(m.f)}</div>
    ${interp ? `<div>Interprétation : ${esc(interp)}</div>` : ''}
    <div class="credit">Enregistrement : <a href="${esc(m.page)}" target="_blank" rel="noopener">Wikimedia Commons</a> (${esc(m.lic)})</div>`;
}
$('btn-suivant').addEventListener('click', () => {
  partie.i++;
  if (partie.i < partie.liste.length) poserQuestion(); else bilan();
});
$('btn-reecouter').addEventListener('click', () => jouer(partie.q.m));
$('btn-quitter').addEventListener('click', () => { arreter(); montre('ecran-accueil'); });
$('btn-jouer').addEventListener('click', nouvellePartie);
$('btn-rejouer').addEventListener('click', nouvellePartie);
$('btn-accueil').addEventListener('click', () => { arreter(); montre('ecran-accueil'); });

function bilan() {
  arreter();
  const n = partie.liste.length, s = partie.score;
  $('bilan-titre').textContent = s === n ? '🏆 Sans faute !' : s >= n / 2 ? '👏 Bien joué !' : '🎧 Continuez à écouter !';
  $('bilan-texte').textContent = `${s} bonne${s > 1 ? 's' : ''} réponse${s > 1 ? 's' : ''} sur ${n}.`;
  $('bilan-erreurs').innerHTML = partie.erreurs.length ? '<h2>À réécouter</h2>' + partie.erreurs.map((m, k) =>
    `<div class="erreur-ligne"><button data-k="${k}" aria-label="Écouter">▶</button><div><i>${esc(m.t)}</i><br><small>${esc(m.c)} · ${esc(m.e)}</small></div></div>`).join('') : '';
  montre('ecran-bilan');
}
$('bilan-erreurs').addEventListener('click', (ev) => {
  const b = ev.target.closest('button'); if (!b) return;
  const m = partie.erreurs[Number(b.dataset.k)];
  if (audio.dataset.src === m.src && !audio.paused) arreter(); else jouer(m);
});

// ---------- son ----------
$('btn-ecoute').addEventListener('click', () => {
  const m = partie && partie.q && partie.q.m; if (!m) return;
  if (!audio.paused && audio.dataset.src === m.src) arreter(); else jouer(m);
});
function jouer(m) {
  arreter();
  $('etat-son').textContent = 'Chargement du morceau…';
  if (audio.dataset.src !== m.src) { audio.src = m.src; audio.dataset.src = m.src; }
  const depart = () => {
    try { audio.currentTime = m.deb || 0; } catch (e) { /* on part du début */ }
    finExtrait = (m.deb || 0) + DUREE;
    audio.play().then(() => {
      $('btn-ecoute').classList.add('joue'); $('btn-ecoute').textContent = '■';
      $('etat-son').textContent = 'Écoute en cours…';
      minuterie = setInterval(suivre, 250);
    }).catch(() => { $('etat-son').textContent = 'Le son n\'a pas pu démarrer : touchez ▶ à nouveau.'; });
  };
  if (audio.readyState >= 1) depart(); else audio.addEventListener('loadedmetadata', depart, { once: true });
  audio.load && audio.readyState < 1 && audio.load();
}
function suivre() {
  const deb = finExtrait - DUREE;
  const fait = Math.min(1, Math.max(0, (audio.currentTime - deb) / DUREE));
  $('barre').style.width = (fait * 100) + '%';
  if (audio.currentTime >= finExtrait || audio.ended) { arreter(); $('barre').style.width = '100%'; $('etat-son').textContent = 'Touchez ▶ pour réécouter'; }
}
function arreter() {
  clearInterval(minuterie); minuterie = null;
  if (!audio.paused) audio.pause();
  $('btn-ecoute').classList.remove('joue'); $('btn-ecoute').textContent = '▶';
}
audio.addEventListener('error', () => {
  arreter();
  $('etat-son').textContent = 'Cet extrait est indisponible pour le moment. Vous pouvez quand même répondre.';
});
