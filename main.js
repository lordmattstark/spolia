// Spolia : trouve les meilleurs moments d'un live Twitch et en fait des clips
// verticaux pour TikTok, YouTube Shorts et Instagram Reels. Tout se passe sur le PC.
// Licence MIT, voir LICENSE.
const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const O = require('./moteur/outils');
const A = require('./moteur/analyse');
const R = require('./moteur/rendu');
const VF = require('./moteur/verif');
const MC = require('./moteur/minecraft');

if (!app.requestSingleInstanceLock()) app.quit();
app.setName('Spolia');

let fen = null;
const envoyer = (canal, x) => { if (fen && !fen.isDestroyed()) fen.webContents.send(canal, x); };
const DOSSIER = () => app.getPath('userData');
const TRAVAIL = () => path.join(DOSSIER(), 'travail');
const FICHIER_REGLAGES = () => path.join(DOSSIER(), 'reglages.json');

function creerFenetre() {
  fen = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700,
    backgroundColor: '#0c0c10', title: 'Spolia', show: false,
    icon: path.join(__dirname, 'app', 'icone.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  Menu.setApplicationMenu(null);
  fen.once('ready-to-show', () => { fen.maximize(); fen.show(); });
  fen.loadFile(path.join(__dirname, 'app', 'index.html'));
  fen.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  fen.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  fen.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'F11') fen.setFullScreen(!fen.isFullScreen());
    if (i.type === 'keyDown' && i.key === 'F12' && i.shift) fen.webContents.toggleDevTools();
  });
}

app.whenReady().then(() => {
  O.init(path.join(DOSSIER(), 'outils'));
  creerFenetre();
});
app.on('second-instance', () => { if (fen) { if (fen.isMinimized()) fen.restore(); fen.focus(); } });
app.on('window-all-closed', () => { O.toutArreter(); app.quit(); });

// ---------- Réglages ----------
function lireReglages() { try { return JSON.parse(fs.readFileSync(FICHIER_REGLAGES(), 'utf8')); } catch (e) { return {}; } }
ipcMain.handle('reglages:lire', () => lireReglages());
ipcMain.handle('reglages:ecrire', (e, r) => { fs.writeFileSync(FICHIER_REGLAGES(), JSON.stringify({ ...lireReglages(), ...r }, null, 1)); return true; });

// ---------- Outils ----------
ipcMain.handle('outils:manquants', () => O.manquants().map(o => ({ nom: o.nom, taille: o.taille })));
ipcMain.handle('outils:installer', async () => {
  try { await O.installer(p => envoyer('outils:prog', p)); return { ok: true }; }
  catch (e) { return { ok: false, erreur: e.message }; }
});

// ---------- Analyse ----------
let session = null; // { src, infos, dossier, apercu }
const nomSur = s => String(s).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'clips';

function nettoyer(garder) {
  try {
    const d = fs.readdirSync(TRAVAIL()).map(n => ({ n, t: fs.statSync(path.join(TRAVAIL(), n)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const x of d.slice(3)) if (x.n !== garder) fs.rmSync(path.join(TRAVAIL(), x.n), { recursive: true, force: true });
  } catch (e) { /* rien */ }
}

ipcMain.handle('choisir:fichier', async () => {
  const r = await dialog.showOpenDialog(fen, { title: 'Choisir une vidéo de ton live', properties: ['openFile'], filters: [{ name: 'Vidéos', extensions: ['mp4', 'mkv', 'mov', 'flv', 'ts', 'webm'] }] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('choisir:journaux', async () => {
  const r = await dialog.showOpenDialog(fen, { title: 'Choisir les journaux du serveur Minecraft (dossier logs)', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Journaux Minecraft', extensions: ['log', 'gz', 'txt'] }] });
  return r.canceled ? [] : r.filePaths;
});

let dossierEnCours = null;
ipcMain.handle('analyser', async (e, opt) => {
  dossierEnCours = null;
  const etape = (n, f, txt) => envoyer('analyse:prog', { n, f, txt });
  try {
    const src = A.lireSource(opt.entree);
    etape(0, 0, 'Lecture des informations');
    const inf = await A.infos(src);
    const cle = src.type === 'twitch' ? 'vod-' + src.id : 'fichier-' + nomSur(path.basename(src.fichier)) + '-' + fs.statSync(src.fichier).size;
    const dossier = path.join(TRAVAIL(), cle);
    dossierEnCours = dossier;
    fs.mkdirSync(dossier, { recursive: true });
    fs.utimesSync(dossier, new Date(), new Date());
    nettoyer(cle);
    etape(0, 1, inf.titre);

    etape(1, 0, src.type === 'twitch' ? 'Téléchargement de la VOD (qualité légère pour l\'analyse)' : 'Vidéo du PC');
    const apercu = await A.telechargerApercu(src, path.join(dossier, 'apercu-v2.mp4'), f => etape(1, f));
    etape(1, 1);

    etape(2, 0, 'Récupération du chat');
    const chat = await A.telechargerChat(src, path.join(dossier, 'chat.json'));
    etape(2, 1, chat === null ? 'Chat indisponible : on continue sans' : chat.length ? chat.length + ' messages' : (src.type === 'twitch' ? 'Aucun message' : 'Pas de chat pour une vidéo du PC'));

    const cache = path.join(dossier, 'signaux-v3.json');
    let sig = null;
    try { sig = JSON.parse(fs.readFileSync(cache, 'utf8')); } catch (er) { /* à calculer */ }
    if (!sig) {
      etape(3, 0, 'Écoute du son (cris, réactions)');
      const db = await A.serieAudio(apercu, inf.duree, f => etape(3, f));
      etape(3, 1);
      etape(4, 0, 'Lecture du fil des kills');
      const kills = await A.serieKills(apercu, inf.duree, f => etape(4, f));
      sig = { db: db.map(v => Math.round(v * 10) / 10), kills };
      fs.writeFileSync(cache, JSON.stringify(sig));
    } else { etape(3, 1); }
    etape(4, 1);

    // Minecraft : événements lus dans les journaux du serveur, recalés sur la vidéo.
    const jeu = opt.jeu || (opt.cs2 ? 'cs2' : 'autre');
    let mc = null, chatTotal = chat;
    if (jeu === 'minecraft') {
      etape(4, 0.5, 'Lecture des journaux du serveur Minecraft');
      if (!(opt.pseudo || '').trim()) throw new Error('Mode Minecraft : indique ton pseudo sur le serveur.');
      if (!(opt.journaux || []).length) throw new Error('Mode Minecraft : choisis d\'abord les journaux du serveur (fichiers .log ou .log.gz du dossier logs).');
      const debutMs = MC.debutVideo({ src, infos: inf, fichierStat: src.type === 'fichier' ? fs.statSync(src.fichier) : null });
      if (!debutMs) throw new Error('Impossible de connaître l\'heure de début de la vidéo.');
      const r = MC.charger({ fichiers: opt.journaux, pseudo: opt.pseudo || '', debutMs, duree: inf.duree, decalage: opt.decalage || 0 });
      mc = r.actions;
      if (r.chat.length) chatTotal = [...(chat || []), ...r.chat].sort((a, b) => a.t - b.t);
      const h = new Date(debutMs + (opt.decalage || 0) * -1000);
      etape(4, 1, mc.length + ' événements Minecraft pendant ce live (début du live : ' + String(h.getHours()).padStart(2, '0') + 'h' + String(h.getMinutes()).padStart(2, '0') + ')');
      if (!mc.length && !r.chat.length) throw new Error(r.total
        ? 'Les journaux choisis ne couvrent pas l\'heure de ce live (début ' + h.toLocaleString('fr-BE') + '). Prends les journaux du bon jour, ou vérifie l\'heure du PC.'
        : 'Aucun événement trouvé dans ces journaux pour le pseudo « ' + (opt.pseudo || '') + ' ». Vérifie le pseudo (exactement comme sur le serveur).');
    }

    etape(5, 0, 'Choix des meilleurs moments');
    const r = A.detecter({ duree: inf.duree, db: sig.db, kills: jeu === 'cs2' ? sig.kills : null, chat: chatTotal, mc, nombre: opt.nombre, dureeMax: opt.dureeMax });
    for (const m of r.moments) {
      const v = path.join(dossier, 'vignette-' + m.debut + '.jpg');
      if (!fs.existsSync(v)) await A.vignette(apercu, Math.min(inf.duree - 1, (m.debut + m.fin) / 2), v);
      m.vignette = pathToFileURL(v).href;
    }
    const image = path.join(dossier, 'image-page.jpg');
    if (!fs.existsSync(image)) await A.vignette(apercu, Math.min(inf.duree - 1, r.moments[0] ? (r.moments[0].debut + r.moments[0].fin) / 2 : inf.duree / 2), image);
    etape(5, 1);
    session = { src, infos: inf, dossier, apercu, jeu };
    return { ok: true, titre: inf.titre, duree: inf.duree, apercu: pathToFileURL(apercu).href, image: pathToFileURL(image).href, moments: r.moments, stats: r.stats };
  } catch (er) {
    // Vidéo d'analyse illisible : on l'efface pour la retélécharger au prochain essai.
    try { if (/ffmpeg|ffprobe/i.test(er.message) && dossierEnCours) for (const n of ['apercu-v2.mp4', 'signaux-v3.json']) fs.rmSync(path.join(dossierEnCours, n), { force: true }); } catch (x) { /* rien */ }
    return { ok: false, erreur: er.message === 'ARRET' ? 'Analyse arrêtée.' : er.message };
  }
});

ipcMain.handle('image', async (e, t) => {
  if (!session) return null;
  const v = path.join(session.dossier, 'image-' + Math.round(t) + '.jpg');
  if (!fs.existsSync(v)) await A.vignette(session.apercu, t, v);
  return pathToFileURL(v).href;
});

ipcMain.handle('arreter', () => { O.toutArreter(); return true; });

// ---------- Export ----------
ipcMain.handle('exporter', async (e, { moments, page }) => {
  if (!session) return { ok: false, erreur: 'Aucune analyse en cours.' };
  if (page.sousTitres && !fs.existsSync(O.chemin('modele')) && process.platform === 'win32') return { ok: false, erreur: 'Le modèle des sous-titres manque : relance le logiciel pour l\'installer.' };
  const sortieDossier = path.join(app.getPath('videos'), 'Spolia', nomSur(session.infos.titre));
  fs.mkdirSync(sortieDossier, { recursive: true });
  const faits = [], erreurs = [], verifs = [];
  for (let i = 0; i < moments.length; i++) {
    const m = moments[i];
    const nom = `clip-${String(m.id).padStart(2, '0')}-${nomSur(m.etiquettes[0].replace(/[^\p{L}\p{N} ]/gu, '')).replace(/ /g, '-').toLowerCase()}.mp4`;
    const sortie = path.join(sortieDossier, nom);
    try {
      await R.fabriquer({
        src: session.src, clip: { debut: m.debut, fin: m.fin }, page, moment: m,
        chaine: session.src.type === 'twitch' ? session.infos.chaine : '', jeu: session.jeu,
        dossierTmp: path.join(session.dossier, 'rendu'), sortie,
        prog: (f, txt) => envoyer('export:prog', { i, n: moments.length, f, txt })
      });
      faits.push(sortie);
      // Vérification avant de poster : format, son, durée, texte TikTok.
      try {
        const chaine = session.src.type === 'twitch' ? session.infos.chaine : '';
        const v = await VF.verifier({ fichier: sortie, sonAttendu: true, chaine: page.viral ? chaine : '' });
        verifs.push({ nom, ...v });
      } catch (er) { if (er.message === 'ARRET') throw er; verifs.push({ nom, ok: false, problemes: ['vérification impossible : ' + er.message] }); }
    } catch (er) {
      if (er.message === 'ARRET') return { ok: false, erreur: 'Export arrêté.', dossier: sortieDossier, faits };
      erreurs.push('Clip ' + m.id + ' : ' + er.message);
    }
  }
  const aRevoir = verifs.filter(v => !v.ok);
  try {
    fs.writeFileSync(path.join(sortieDossier, 'verification.txt'), ['VÉRIFICATION AVANT DE POSTER', '',
      ...verifs.map(v => (v.ok ? '✅ ' : '⚠️ ') + v.nom + (v.ok ? ' : prêt' : ' : ' + v.problemes.join(', ')))].join('\n'), 'utf8');
  } catch (er) { /* rien */ }
  return { ok: faits.length > 0, dossier: sortieDossier, faits: faits.length, erreurs, erreur: faits.length ? null : erreurs[0], aRevoir };
});
ipcMain.handle('ouvrir:dossier', (e, d) => shell.openPath(d));
ipcMain.handle('ouvrir:lien', (e, u) => { if (/^https:\/\//.test(u)) shell.openExternal(u); });
