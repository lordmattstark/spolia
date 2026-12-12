// Vérification d'un clip avant de le poster (idée reprise du « rule-check » de gtavi-claudecode).
// Contrôle le fichier vidéo et le texte TikTok, et renvoie la liste des problèmes trouvés.
const fs = require('fs');
const O = require('./outils');

// Mots qui font retirer une vidéo ou bannir un compte (fuites, triche, piratage).
const INTERDITS = /\b(leak|fuite|crack|cheat|triche|hack|aimbot|wallhack|mod menu|money glitch|t[ée]l[ée]chargement gratuit|free download)\b/i;
const MAX_OCTETS = 287 * 1024 * 1024; // limite TikTok (ordinateur)

function controler({ sonAttendu, info, texte, chaine }) {
  const pb = [];
  const v = (info.streams || []).find(s => s.codec_type === 'video');
  const a = (info.streams || []).find(s => s.codec_type === 'audio');
  const duree = +(info.format && info.format.duration) || 0;
  if (!v) pb.push('pas d\'image');
  else if (v.width !== 1080 || v.height !== 1920) pb.push(`format ${v.width}x${v.height} au lieu de 1080x1920`);
  if (sonAttendu && !a) pb.push('pas de son');
  if (duree < 7) pb.push(`trop court (${duree.toFixed(0)} s)`);
  if (duree > 61) pb.push(`plus de 60 s (${duree.toFixed(0)} s) : trop long pour un Short`);
  const taille = +(info.format && info.format.size) || 0;
  if (taille > MAX_OCTETS) pb.push('fichier trop lourd pour TikTok');
  if (texte !== null) {
    if (INTERDITS.test(texte)) pb.push('mot à risque dans le texte (' + texte.match(INTERDITS)[0] + ')');
    if (chaine && !texte.toLowerCase().includes('twitch.tv/' + chaine.toLowerCase())) pb.push('lien Twitch absent du texte');
  }
  return { ok: pb.length === 0, problemes: pb, duree: Math.round(duree) };
}

async function verifier({ fichier, sonAttendu, chaine }) {
  const info = JSON.parse(await O.lancer('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration,size', '-of', 'json', fichier]));
  const ftxt = fichier.replace(/\.mp4$/i, '.txt');
  const texte = fs.existsSync(ftxt) ? fs.readFileSync(ftxt, 'utf8') : null;
  return controler({ sonAttendu, info, texte, chaine });
}

module.exports = { verifier, controler, INTERDITS };
