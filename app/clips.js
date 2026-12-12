'use strict';
// Interface de Spolia.
const $ = s => document.querySelector(s);
const RATIO_CAM = 1080 / 730, RATIO_JEU = 1080 / 1190;
let R = {};           // réglages gardés (facecam, options)
let RES = null;       // résultat de l'analyse
let actif = null;     // moment affiché
const coches = new Set();

const hms = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
function toast(t, ms = 4000) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, ms); }
function ecran(n) { for (const e of document.querySelectorAll('.ecran')) e.hidden = e.id !== 'ecran-' + n; $('#btn-nouveau').hidden = n === 'accueil'; }
function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

// ---------- Démarrage ----------
(async function init() {
  R = await NC.reglages();
  if (R.nombre) $('#opt-nombre').value = R.nombre;
  if (R.dureeMax) $('#opt-duree').value = R.dureeMax;
  if (R.jeu) $('#opt-jeu').value = R.jeu;
  if (R.derniere) $('#entree').value = R.derniere;
  if (R.pseudo) $('#opt-pseudo').value = R.pseudo;
  if (R.decalage) $('#opt-decalage').value = R.decalage;
  majJeu();
  $('#opt-cam').checked = R.facecamActive !== false;
  $('#opt-st').checked = R.sousTitres !== false;
  $('#opt-viral').checked = R.viral !== false;
  $('#jeu-x').value = R.jeuX ?? 0.5;
  const manque = await NC.outilsManquants();
  if (manque.length) ouvrirOutils(manque);
  else if (!R.aideVue) { $('#fen-aide').hidden = false; }
})();

// ---------- Outils (premier lancement) ----------
function ouvrirOutils(manque) {
  $('#taille-outils').textContent = manque.reduce((a, o) => a + o.taille, 0) + ' Mo';
  const ul = $('#liste-outils'); ul.innerHTML = '';
  for (const o of manque) ul.append(el('li', '', o.nom + ' (' + o.taille + ' Mo)'));
  $('#fen-outils').hidden = false;
}
$('#btn-installer').onclick = async () => {
  const b = $('#btn-installer'); b.disabled = true; b.textContent = 'Installation…';
  const stop = NC.surOutils(p => {
    $('#outils-barre').style.width = ((p.i + p.f) / p.n * 100).toFixed(1) + '%';
    $('#outils-detail').textContent = p.outil + ' : ' + Math.round(p.f * 100) + ' %';
    [...$('#liste-outils').children].forEach((li, k) => li.classList.toggle('fait', k < p.i || (k === p.i && p.f >= 1)));
  });
  const r = await NC.installerOutils(); stop();
  if (r.ok) { $('#fen-outils').hidden = true; toast('Outils installés, c\'est prêt !'); if (!R.aideVue) $('#fen-aide').hidden = false; }
  else { b.disabled = false; b.textContent = 'Réessayer'; $('#outils-detail').textContent = 'Erreur : ' + r.erreur + '. Vérifie ta connexion internet puis réessaie.'; }
};

// ---------- Aide ----------
$('#btn-aide').onclick = () => { $('#fen-aide').hidden = false; };
$('#btn-fermer-aide').onclick = () => { $('#fen-aide').hidden = true; if (!R.aideVue) { R.aideVue = true; NC.sauver({ aideVue: true }); } };
document.addEventListener('click', e => { const l = e.target.closest('[data-lien]'); if (l) NC.ouvrirLien(l.dataset.lien); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#fen-aide').hidden = true; } });

// ---------- Analyse ----------
$('#btn-fichier').onclick = async () => { const f = await NC.choisirFichier(); if (f) { $('#entree').value = f; lancer(); } };
$('#btn-analyser').onclick = () => lancer();
$('#entree').addEventListener('keydown', e => { if (e.key === 'Enter') lancer(); });
$('#btn-nouveau').onclick = () => { $('#video').pause(); ecran('accueil'); };
$('#btn-arreter-analyse').onclick = () => NC.arreter();

// ---------- Minecraft ----------
let journaux = [];
function majJeu() { const mc = $('#opt-jeu').value === 'minecraft'; $('#options-mc').hidden = !mc; $('#note-mc').hidden = !mc; }
$('#opt-jeu').addEventListener('change', majJeu);
$('#btn-journaux').onclick = async () => {
  const f = await NC.choisirJournaux();
  if (f.length) journaux = f;
  $('#nb-journaux').textContent = journaux.length ? journaux.length + ' fichier' + (journaux.length > 1 ? 's' : '') + ' : ' + journaux.map(x => x.split(/[\\/]/).pop()).join(', ') : 'Aucun fichier choisi';
};

async function lancer() {
  const entree = $('#entree').value.trim();
  if (!entree) return toast('Colle d\'abord le lien de ta VOD Twitch.');
  const jeu = $('#opt-jeu').value;
  const opt = { entree, nombre: +$('#opt-nombre').value, dureeMax: +$('#opt-duree').value, cs2: jeu === 'cs2', jeu,
    journaux, pseudo: $('#opt-pseudo').value.trim(), decalage: +$('#opt-decalage').value || 0 };
  if (jeu === 'minecraft' && !journaux.length) return toast('Choisis d\'abord les journaux du serveur (panel › Fichiers › logs).');
  R = { ...R, derniere: entree, nombre: opt.nombre, dureeMax: opt.dureeMax, jeu, pseudo: opt.pseudo, decalage: opt.decalage };
  NC.sauver({ derniere: entree, nombre: opt.nombre, dureeMax: opt.dureeMax, jeu, pseudo: opt.pseudo, decalage: opt.decalage });
  ecran('analyse');
  const li = [...$('#etapes').children];
  li.forEach(x => x.className = '');
  $('#analyse-titre').textContent = ''; $('#analyse-detail').textContent = ''; $('#analyse-barre').style.width = '0';
  const stop = NC.surAnalyse(p => {
    li.forEach((x, k) => { x.className = k < p.n || (k === p.n && p.f >= 1) ? 'fait' : k === p.n ? 'encours' : ''; });
    $('#analyse-barre').style.width = ((p.n + Math.min(1, p.f)) / li.length * 100).toFixed(1) + '%';
    if (p.n === 0 && p.f >= 1 && p.txt) $('#analyse-titre').textContent = p.txt;
    else if (p.txt) $('#analyse-detail').textContent = p.txt + (p.f > 0 && p.f < 1 ? ' — ' + Math.round(p.f * 100) + ' %' : '');
    else if (p.f > 0 && p.f < 1) $('#analyse-detail').textContent = $('#analyse-detail').textContent.replace(/ — \d+ %$/, '') + ' — ' + Math.round(p.f * 100) + ' %';
  });
  const r = await NC.analyser(opt); stop();
  if (!r.ok) { ecran('accueil'); return toast(r.erreur, 9000); }
  RES = r; afficherResultats();
}

// ---------- Résultats ----------
function afficherResultats() {
  ecran('resultats');
  $('#titre-vod').textContent = RES.titre + ' · ' + hms(RES.duree);
  coches.clear(); RES.moments.forEach(m => coches.add(m.id));
  const liste = $('#moments'); liste.innerHTML = '';
  if (!RES.moments.length) liste.append(el('p', 'sous', 'Aucun moment fort trouvé. Essaie avec « Autre jeu » ou une VOD plus longue.'));
  for (const m of RES.moments) {
    const d = el('div', 'moment'); d.dataset.id = m.id;
    const c = el('input'); c.type = 'checkbox'; c.checked = true;
    c.onclick = e => { e.stopPropagation(); c.checked ? coches.add(m.id) : coches.delete(m.id); majResume(); };
    const img = el('img'); img.src = m.vignette; img.alt = '';
    const info = el('div', 'info');
    info.append(el('b', '', 'Moment ' + m.id), el('div', 'temps', hms(m.debut) + ' → ' + hms(m.fin) + ' · ' + (m.fin - m.debut) + ' s'));
    const b = el('div', 'badges'); m.etiquettes.forEach(t => b.append(el('span', 'badge' + (t.includes('kill') || t.includes('ACE') || /PvP|boss|mort|défi/.test(t) ? ' kill' : ''), t)));
    info.append(b);
    d.append(c, img, info); d.onclick = () => choisir(m);
    liste.append(d);
  }
  const s = RES.stats;
  $('#nb-moments').textContent = RES.moments.length + ' moments' + (s.kills ? ' · ' + s.kills + ' kills repérés' : '') + (s.mc ? ' · ' + s.mc + ' événements Minecraft' : '') + (s.chat ? ' · ' + s.chat + ' messages' : '');
  $('#video').src = RES.apercu;
  $('#image-page').src = RES.image;
  if (RES.moments[0]) choisir(RES.moments[0], true);
  majResume();
}
$('#btn-tout').onclick = () => {
  const tous = coches.size === RES.moments.length;
  RES.moments.forEach(m => (tous ? coches.delete(m.id) : coches.add(m.id)));
  document.querySelectorAll('.moment input').forEach(c => { c.checked = !tous; });
  majResume();
};
function majResume() {
  const n = coches.size;
  $('#resume-export').textContent = n ? n + ' clip' + (n > 1 ? 's' : '') + ' sélectionné' + (n > 1 ? 's' : '') : 'Aucun clip coché';
  $('#btn-exporter').disabled = !n;
  $('#btn-tout').textContent = n === RES.moments.length ? 'Tout décocher' : 'Tout cocher';
}
function choisir(m, sansLecture) {
  actif = m;
  document.querySelectorAll('.moment').forEach(d => d.classList.toggle('actif', +d.dataset.id === m.id));
  $('#duree-clip').textContent = (m.fin - m.debut) + ' s';
  const v = $('#video');
  const go = () => { v.currentTime = m.debut; if (!sansLecture) v.play().catch(() => {}); };
  if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true });
}
$('#video').addEventListener('timeupdate', () => { const v = $('#video'); if (actif && !v.paused && v.currentTime >= actif.fin) { v.pause(); } });
$('#btn-rejouer').onclick = () => actif && choisir(actif);
$('#reglage-clip').addEventListener('click', e => {
  const b = e.target.closest('button[data-d],button[data-f]'); if (!b || !actif) return;
  if (b.dataset.d) actif.debut = Math.max(0, Math.min(actif.fin - 5, actif.debut + +b.dataset.d));
  if (b.dataset.f) actif.fin = Math.min(RES.duree, Math.max(actif.debut + 5, actif.fin + +b.dataset.f));
  if (actif.fin - actif.debut > 180) actif.fin = actif.debut + 180;
  const d = document.querySelector('.moment.actif .temps');
  if (d) d.textContent = hms(actif.debut) + ' → ' + hms(actif.fin) + ' · ' + (actif.fin - actif.debut) + ' s';
  choisir(actif, !!b.dataset.f);
  if (b.dataset.f) $('#video').currentTime = Math.max(actif.debut, actif.fin - 4), $('#video').play().catch(() => {});
});

// ---------- Mise en page (facecam + jeu) ----------
const img = $('#image-page'), rect = $('#rect-cam'), rjeu = $('#rect-jeu');
function camParDefaut() { // coin bas gauche, comme la plupart des overlays
  const w = 0.24, h = w / RATIO_CAM / ratioImg();
  return { x: 0.015, y: 1 - h - 0.03, w, h };
}
function ratioImg() { return img.naturalHeight ? img.naturalHeight / img.naturalWidth : 9 / 16; }
function cam() { if (!R.facecam) R.facecam = camParDefaut(); return R.facecam; }
function bornes(c) {
  c.w = Math.min(1, Math.max(0.06, c.w)); c.h = c.w / RATIO_CAM / ratioImg();
  if (c.h > 1) { c.h = 1; c.w = RATIO_CAM * ratioImg(); }
  c.x = Math.min(1 - c.w, Math.max(0, c.x)); c.y = Math.min(1 - c.h, Math.max(0, c.y));
  return c;
}
function dessinerPage() {
  const c = bornes(cam());
  const avecCam = $('#opt-cam').checked;
  rect.hidden = !avecCam;
  Object.assign(rect.style, { left: c.x * 100 + '%', top: c.y * 100 + '%', width: c.w * 100 + '%', height: c.h * 100 + '%' });
  const gw = avecCam ? Math.min(1, RATIO_JEU * ratioImg()) : 1, jx = +$('#jeu-x').value;
  $('#jeu-x').disabled = !avecCam;
  Object.assign(rjeu.style, { left: (1 - gw) * jx * 100 + '%', top: 0, width: gw * 100 + '%', height: '100%' });
  // Mini aperçu du clip vertical
  const mc = document.querySelector('.mini-cam'), mj = document.querySelector('.mini-jeu');
  mc.hidden = !avecCam;
  mc.style.backgroundImage = mj.style.backgroundImage = 'url("' + img.src + '")';
  mc.style.backgroundSize = (100 / c.w) + '% ' + (100 / c.h) + '%';
  mc.style.backgroundPosition = (c.w < 1 ? c.x / (1 - c.w) * 100 : 0) + '% ' + (c.h < 1 ? c.y / (1 - c.h) * 100 : 0) + '%';
  if (avecCam) { mj.style.backgroundSize = (100 / gw) + '% 100%'; mj.style.backgroundPosition = jx * 100 + '% 0'; }
  else { mj.style.backgroundSize = 'contain'; mj.style.backgroundPosition = 'center'; mj.style.backgroundRepeat = 'no-repeat'; }
}
img.addEventListener('load', dessinerPage);
['#opt-cam', '#opt-st', '#opt-viral', '#jeu-x'].forEach(s => $(s).addEventListener('input', () => { dessinerPage(); sauverPage(); }));
function sauverPage() { NC.sauver({ facecam: R.facecam, jeuX: +$('#jeu-x').value, facecamActive: $('#opt-cam').checked, sousTitres: $('#opt-st').checked, viral: $('#opt-viral').checked }); }

rect.addEventListener('pointerdown', e => {
  e.preventDefault();
  const boite = $('#cadre-image').getBoundingClientRect();
  const c = cam(), x0 = e.clientX, y0 = e.clientY, d = { ...c };
  const taille = e.target.classList.contains('poignee');
  rect.setPointerCapture(e.pointerId);
  const bouge = ev => {
    const dx = (ev.clientX - x0) / boite.width, dy = (ev.clientY - y0) / boite.height;
    if (taille) { c.w = d.w + dx; c.x = d.x; c.y = d.y; } else { c.x = d.x + dx; c.y = d.y + dy; }
    dessinerPage();
  };
  const fin = () => { rect.removeEventListener('pointermove', bouge); sauverPage(); };
  rect.addEventListener('pointermove', bouge);
  rect.addEventListener('pointerup', fin, { once: true });
  rect.addEventListener('pointercancel', fin, { once: true });
});

// ---------- Export ----------
$('#btn-exporter').onclick = async () => {
  const moments = RES.moments.filter(m => coches.has(m.id)).map(m => ({ id: m.id, debut: m.debut, fin: m.fin, etiquettes: m.etiquettes, kills: m.kills, reaction: m.reaction, chat: m.chat, tKills: m.tKills || [], tPics: m.tPics || [] }));
  if (!moments.length) return;
  $('#video').pause();
  const page = { facecam: $('#opt-cam').checked ? bornes(cam()) : null, jeuX: +$('#jeu-x').value, sousTitres: $('#opt-st').checked, viral: $('#opt-viral').checked };
  $('#fen-export').hidden = false; $('#export-fin').hidden = true; $('#btn-arreter-export').hidden = false;
  $('#export-titre').textContent = 'Export des clips'; $('#export-barre').style.width = '0';
  const stop = NC.surExport(p => {
    $('#export-barre').style.width = ((p.i + p.f) / p.n * 100).toFixed(1) + '%';
    $('#export-detail').textContent = 'Clip ' + (p.i + 1) + ' sur ' + p.n + ' · ' + (p.txt || '') + ' (' + Math.round(p.f * 100) + ' %)';
  });
  const r = await NC.exporter({ moments, page }); stop();
  $('#btn-arreter-export').hidden = true; $('#export-fin').hidden = false;
  $('#export-titre').textContent = r.ok ? '✅ Clips prêts !' : '⚠ Export incomplet';
  $('#export-detail').textContent = '';
  let t = r.ok ? r.faits + ' clip' + (r.faits > 1 ? 's' : '') + ' dans Vidéos › Spolia.' : (r.erreur || 'Erreur inconnue');
  if (r.erreurs && r.erreurs.length && r.ok) t += ' ' + r.erreurs.length + ' clip(s) en erreur : ' + r.erreurs[0];
  if (r.aRevoir && r.aRevoir.length) t += ' ⚠️ À revoir avant de poster : ' + r.aRevoir.map(v => v.nom.replace(/\.mp4$/, '') + ' (' + v.problemes.join(', ') + ')').join(' · ');
  else if (r.ok) t += ' ✅ Tous vérifiés : prêts à poster.';
  $('#export-resultat').textContent = t;
  $('#btn-dossier').hidden = !r.dossier;
  $('#btn-dossier').onclick = () => NC.ouvrirDossier(r.dossier);
};
$('#btn-arreter-export').onclick = () => NC.arreter();
$('#btn-fermer-export').onclick = () => { $('#fen-export').hidden = true; };
