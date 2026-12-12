// Outils externes utilisés par Spolia. Ils sont téléchargés une seule fois
// au premier lancement (dossier « outils » du logiciel), depuis leurs sites officiels :
//  - yt-dlp : télécharge la VOD Twitch (licence Unlicense)
//  - FFmpeg : lit, découpe et encode les vidéos (LGPL/GPL)
//  - TwitchDownloaderCLI : récupère le chat de la VOD (MIT)
//  - whisper.cpp + modèle « small » : sous-titres automatiques, hors ligne (MIT)
const fs = require('fs');
const path = require('path');
const https = require('https');
const { spawn, spawnSync } = require('child_process');

const WIN = process.platform === 'win32';
const exe = n => (WIN ? n + '.exe' : n);

let DOSSIER = null;
function init(dossier) { DOSSIER = dossier; fs.mkdirSync(DOSSIER, { recursive: true }); }

// Chemin de chaque outil. Sur Linux/Mac (tests), on prend ceux installés sur le système.
function chemin(nom) {
  const env = process.env['NC_' + nom.toUpperCase()];
  if (env) return env;
  if (!WIN) return { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe', ytdlp: 'yt-dlp', twitchdl: 'TwitchDownloaderCLI', whisper: 'whisper-cli', modele: path.join(DOSSIER, 'ggml-small-q5_1.bin') }[nom];
  return {
    ffmpeg: path.join(DOSSIER, 'ffmpeg', 'ffmpeg.exe'),
    ffprobe: path.join(DOSSIER, 'ffmpeg', 'ffprobe.exe'),
    ytdlp: path.join(DOSSIER, 'yt-dlp.exe'),
    twitchdl: path.join(DOSSIER, 'twitchdl', 'TwitchDownloaderCLI.exe'),
    whisper: trouverWhisper(),
    modele: path.join(DOSSIER, 'ggml-small-q5_1.bin')
  }[nom];
}
function trouverWhisper() {
  const d = path.join(DOSSIER, 'whisper');
  for (const n of ['whisper-cli.exe', 'Release/whisper-cli.exe', 'main.exe', 'Release/main.exe']) {
    const p = path.join(d, n);
    if (fs.existsSync(p)) return p;
  }
  return path.join(d, 'whisper-cli.exe');
}

// Liste des outils à installer (Windows).
const OUTILS = [
  { nom: 'yt-dlp', fichier: () => chemin('ytdlp'), taille: 18,
    url: async () => 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe' },
  { nom: 'FFmpeg', fichier: () => chemin('ffmpeg'), taille: 140, zip: 'ffmpeg', aplatir: /\/bin\/(ffmpeg|ffprobe)\.exe$/i,
    url: async () => 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip' },
  { nom: 'TwitchDownloader', fichier: () => chemin('twitchdl'), taille: 40, zip: 'twitchdl',
    url: async () => {
      const r = JSON.parse(await texte('https://api.github.com/repos/lay295/TwitchDownloader/releases/latest'));
      const a = r.assets.find(x => /CLI.*Windows.*x64.*\.zip$/i.test(x.name));
      if (!a) throw new Error('fichier TwitchDownloaderCLI introuvable');
      return a.browser_download_url;
    } },
  { nom: 'Whisper (sous-titres)', fichier: () => trouverWhisper(), taille: 5, zip: 'whisper', aplatir: /\.(exe|dll)$/i,
    url: async () => {
      // La dernière version publiée n'a pas toujours les fichiers Windows : on prend la plus récente qui les a.
      try {
        const liste = JSON.parse(await texte('https://api.github.com/repos/ggml-org/whisper.cpp/releases?per_page=30'));
        for (const r of liste) {
          const a = (r.assets || []).find(x => /^whisper-bin-x64\.zip$/i.test(x.name));
          if (a) return a.browser_download_url;
        }
      } catch (e) { /* API indisponible : version connue ci-dessous */ }
      return 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.2/whisper-bin-x64.zip';
    } },
  { nom: 'Modèle de voix (français)', fichier: () => chemin('modele'), taille: 190,
    url: async () => 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin' }
];

function manquants() { return WIN ? OUTILS.filter(o => !fs.existsSync(o.fichier())) : []; }

function requete(url, n = 0) {
  return new Promise((ok, ko) => {
    if (n > 8) return ko(new Error('trop de redirections'));
    https.get(url, { headers: { 'User-Agent': 'Spolia', Accept: '*/*' } }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
        r.resume(); return ok(requete(new URL(r.headers.location, url).toString(), n + 1));
      }
      if (r.statusCode !== 200) { r.resume(); return ko(new Error('HTTP ' + r.statusCode + ' pour ' + url)); }
      ok(r);
    }).on('error', ko);
  });
}
async function texte(url) {
  const r = await requete(url); let s = '';
  for await (const c of r) s += c;
  return s;
}
async function telecharger(url, dest, prog) {
  const r = await requete(url);
  const total = +r.headers['content-length'] || 0; let recu = 0;
  const tmp = dest + '.part';
  await new Promise((ok, ko) => {
    const f = fs.createWriteStream(tmp);
    r.on('data', c => { recu += c.length; if (total) prog(recu / total); });
    r.pipe(f); f.on('finish', ok); f.on('error', ko); r.on('error', ko);
  });
  fs.renameSync(tmp, dest);
}
function dezipper(zip, dossier) {
  return new Promise((ok, ko) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-Command',
      `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dossier.replace(/'/g, "''")}' -Force`], { windowsHide: true });
    p.on('close', c => (c === 0 ? ok() : ko(new Error('décompression impossible'))));
    p.on('error', ko);
  });
}
// Remonte les fichiers utiles (ex. ffmpeg/…/bin/ffmpeg.exe) à la racine du dossier de l'outil.
function aplatir(dossier, motif) {
  const pile = [dossier];
  while (pile.length) {
    const d = pile.pop();
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) pile.push(p);
      else if (d !== dossier && motif.test(p.replace(/\\/g, '/'))) fs.copyFileSync(p, path.join(dossier, e.name));
    }
  }
}

async function installer(prog) {
  const liste = manquants();
  for (let i = 0; i < liste.length; i++) {
    const o = liste[i];
    const p = f => prog({ outil: o.nom, i, n: liste.length, f });
    p(0);
    const url = await o.url();
    if (o.zip) {
      const dossier = path.join(DOSSIER, o.zip);
      fs.mkdirSync(dossier, { recursive: true });
      const zip = path.join(DOSSIER, o.zip + '.zip');
      await telecharger(url, zip, p);
      await dezipper(zip, dossier);
      fs.unlinkSync(zip);
      if (o.aplatir) aplatir(dossier, o.aplatir);
    } else {
      await telecharger(url, o.fichier(), p);
    }
    if (!fs.existsSync(o.fichier())) throw new Error(o.nom + ' : fichier introuvable après installation');
    p(1);
  }
}

// Lance un outil et renvoie sa sortie. onLigne reçoit chaque ligne (progression).
const ENCOURS = new Set();
// Options ajoutées automatiquement :
//  - yt-dlp doit savoir où est notre FFmpeg (fusion des morceaux de la VOD, découpe des clips) ;
//  - FFmpeg récent s'arrête si plus de 2/3 des images ont une erreur de décodage : une VOD Twitch
//    abîmée par endroits (passages coupés, coupures réseau) ne doit pas bloquer l'analyse.
let tolerant = null;
function argsAuto(nom, args) {
  if (nom === 'ytdlp') {
    const f = chemin('ffmpeg');
    if (path.isAbsolute(f) && fs.existsSync(f)) return ['--ffmpeg-location', path.dirname(f), ...args];
  }
  if (nom === 'ffmpeg') {
    if (tolerant === null) {
      try { tolerant = spawnSync(chemin('ffmpeg'), ['-hide_banner', '-max_error_rate', '1', '-f', 'lavfi', '-i', 'anullsrc', '-t', '0.1', '-f', 'null', '-'], { windowsHide: true, timeout: 15000 }).status === 0; }
      catch (e) { tolerant = false; }
    }
    if (tolerant) return ['-max_error_rate', '1', ...args];
  }
  return args;
}
function lancer(nom, args, { onLigne, binaire = false, cwd } = {}) {
  args = argsAuto(nom, args);
  return new Promise((ok, ko) => {
    const p = spawn(chemin(nom), args, { windowsHide: true, cwd });
    ENCOURS.add(p);
    const out = []; let err = ''; let tamp = '';
    p.stdout.on('data', d => {
      out.push(d);
      if (onLigne && !binaire) { tamp += d; const l = tamp.split(/\r|\n/); tamp = l.pop(); l.forEach(x => x && onLigne(x)); }
    });
    p.stderr.on('data', d => {
      err += d; if (err.length > 20000) err = err.slice(-10000);
      if (onLigne) String(d).split(/\r|\n/).forEach(x => x && onLigne(x));
    });
    p.on('error', e => { ENCOURS.delete(p); ko(new Error(nom + ' : ' + e.message)); });
    p.on('close', c => {
      ENCOURS.delete(p);
      if (p.arrete) return ko(new Error('ARRET'));
      if (c !== 0) return ko(new Error(nom + ' a échoué (code ' + c + ') : ' + err.trim().split('\n').slice(-3).join(' ')));
      ok(binaire ? Buffer.concat(out) : Buffer.concat(out).toString('utf8'));
    });
  });
}
// Lit la sortie binaire d'un outil en flux (gros volumes : audio, images).
function flux(nom, args, onData) {
  args = argsAuto(nom, args);
  return new Promise((ok, ko) => {
    const p = spawn(chemin(nom), args, { windowsHide: true });
    ENCOURS.add(p);
    let err = '';
    p.stdout.on('data', onData);
    p.stderr.on('data', d => { err += d; if (err.length > 20000) err = err.slice(-10000); });
    p.on('error', e => { ENCOURS.delete(p); ko(e); });
    p.on('close', c => { ENCOURS.delete(p); if (p.arrete) return ko(new Error('ARRET')); c === 0 ? ok() : ko(new Error(nom + ' a échoué : ' + err.trim().split('\n').slice(-2).join(' '))); });
  });
}
function toutArreter() { for (const p of ENCOURS) { p.arrete = true; try { p.kill(); } catch (e) { /* déjà fini */ } } }

module.exports = { init, chemin, manquants, installer, lancer, flux, toutArreter, OUTILS };
