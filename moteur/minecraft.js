// Mode Minecraft : les journaux du serveur (logs/latest.log, logs/AAAA-MM-JJ-N.log.gz) disent
// à la seconde près quand tu meurs, quand tu tues un joueur, quand tu fais un succès ou un défi,
// et quand le chat du jeu s'emballe. On recale ces heures sur la vidéo du live.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---------- Lecture des fichiers ----------
function lireTexte(fichier) {
  const b = fs.readFileSync(fichier);
  const gz = b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;
  return (gz ? zlib.gunzipSync(b) : b).toString('utf8');
}

const LIGNE = /^\[(\d{2}):(\d{2}):(\d{2})\] \[[^\]]*\]: (.*)$/;

// Renvoie [{ ms, msg }] : heure exacte (heure locale du PC = heure du serveur) de chaque ligne.
function lignesDatees(fichier) {
  const texte = lireTexte(fichier);
  const brutes = [];
  for (const l of texte.split(/\r?\n/)) {
    const m = l.match(LIGNE);
    if (m) brutes.push({ s: +m[1] * 3600 + +m[2] * 60 + +m[3], msg: m[4] });
  }
  if (!brutes.length) return [];
  // Passage de minuit : l'heure recule de plus d'une heure.
  let jours = 0, prec = brutes[0].s;
  for (const b of brutes) { if (b.s < prec - 3600) jours++; b.j = jours; prec = b.s; }
  // Jour de la première ligne : dans le nom (2026-11-19-2.log.gz), sinon date du fichier (latest.log).
  let j0;
  const n = path.basename(fichier).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (n) j0 = new Date(+n[1], +n[2] - 1, +n[3]);
  else {
    const mt = fs.statSync(fichier).mtime;
    j0 = new Date(mt.getFullYear(), mt.getMonth(), mt.getDate() - jours);
  }
  return brutes.map(b => ({ ms: new Date(j0.getFullYear(), j0.getMonth(), j0.getDate() + b.j, 0, 0, b.s).getTime(), msg: b.msg }));
}

// ---------- Reconnaissance des événements ----------
// Messages de mort de Minecraft (Java) : « <victime> <cause> [by <tueur>] [using <arme>] ».
const MORT = /^([A-Za-z0-9_.*]{2,32}) (was (?:slain|shot|killed|fireballed|blown up|struck by lightning|squashed|squished|pummeled|pricked|impaled|poked|stung|obliterated|skewered|doomed to fall|frozen to death|roasted in dragon's breath|burned to a crisp|knocked into the void|sniped)|died|drowned|blew up|hit the ground too hard|fell |went up in flames|went off with a bang|walked into|burned to death|tried to swim in lava|suffocated|starved to death|froze to death|experienced kinetic energy|withered away|didn't want to live|discovered the floor was lava|left the confines of this world|was killed)(.*)$/;
const PAR = / (?:by|fighting|escaping|whilst fighting|while fighting|trying to escape) (.+?)(?: using \[?(.+?)\]?)?$/;
const SUCCES = /^([A-Za-z0-9_.*]{2,32}) has (made the advancement|reached the goal|completed the challenge) \[(.+)\]$/;
const CHAT = /^(?:\[Not Secure\] )?<([^>]{2,40})> (.*)$/;
const BOSS = /ender dragon|wither|warden|elder guardian|dragon d'ender|gardien/i;
const SUCCES_BOSS = /^(Free the End|The Next Generation|Withering Heights|Return to Sender|The End\?|Sky's the Limit|Beaconator|Bring Home the Beacon|Hero of the Village|It Spreads|Monsters Hunted|Arbalistic|Sniper Duel|Two by Two|A Balanced Diet|Serious Dedication|How Did We Get Here\?|Cover Me in Debris|Smells Interesting|Uneasy Alliance)$/;

function memePseudo(a, b) {
  const n = s => String(s || '').replace(/^\.|\*/g, '').toLowerCase();
  return n(a) && n(a) === n(b);
}

// Transforme les lignes en événements { ms, type, pts, txt }. pseudo = ton pseudo sur le serveur.
function evenements(lignes, pseudo) {
  const ev = [];
  // Joueurs vus sur le serveur : pour savoir si on a été tué par un joueur ou par un monstre.
  const joueurs = new Set();
  for (const { msg } of lignes) { const j = msg.match(/^([A-Za-z0-9_.*]{2,32}) joined the game$/); if (j) joueurs.add(j[1].replace(/^\.|\*/g, '').toLowerCase()); }
  const estJoueur = n => joueurs.has(String(n || '').replace(/^\.|\*/g, '').toLowerCase());
  for (const { ms, msg } of lignes) {
    if (/ was kicked| lost connection| left the game| joined the game| issued server command/.test(msg)) continue;
    let m = msg.match(SUCCES);
    if (m) {
      if (!memePseudo(m[1], pseudo)) continue;
      const defi = m[2] === 'completed the challenge', but = m[2] === 'reached the goal';
      const boss = SUCCES_BOSS.test(m[3]);
      ev.push({ ms, type: boss || defi ? 'defi' : 'succes', pts: defi ? 10 : boss ? 9 : but ? 7 : 4, txt: m[3] });
      continue;
    }
    m = msg.match(CHAT);
    if (m) { ev.push({ ms, type: 'chat', pts: 0, txt: m[2], joueur: m[1] }); continue; }
    // Boss nommé tué par toi (plugins, entités nommées) : « Ender Dragon was slain by <toi> ».
    m = msg.match(/^(Ender Dragon|Wither|Warden|Elder Guardian|Dragon d'Ender|Gardien ancien|Wither Skeleton King|[A-Z][\w' ]{2,30} \(boss\)) was (?:slain|killed|shot|blown up) by (.+?)(?: using .*)?$/);
    if (m) { if (memePseudo(m[2], pseudo)) ev.push({ ms, type: 'boss', pts: 10, txt: msg }); continue; }
    m = msg.match(MORT);
    if (m) {
      const victime = m[1], suite = m[3] || '';
      const p = (' ' + m[2].trim() + suite).match(PAR);
      const tueur = p ? p[1] : '';
      if (memePseudo(victime, pseudo)) {
        const parBoss = BOSS.test(tueur);
        ev.push({ ms, type: parBoss ? 'boss-mort' : (estJoueur(tueur) ? 'pvp-mort' : 'mort'), pts: parBoss ? 8 : 6, txt: msg });
      } else if (memePseudo(tueur, pseudo)) {
        ev.push({ ms, type: 'pvp', pts: 9, txt: msg });
      } else if (BOSS.test(victime)) {
        ev.push({ ms, type: 'boss', pts: 10, txt: msg });
      }
    }
  }
  return ev;
}

// Lit tous les journaux choisis et garde ce qui tombe pendant la vidéo.
// debutMs = heure de début du live ; decalage (s) = correction manuelle (+ si les clips tombent trop tôt).
function charger({ fichiers, pseudo, debutMs, duree, decalage = 0 }) {
  const vus = new Set(), tous = [];
  for (const f of fichiers || []) {
    let lignes;
    try { lignes = lignesDatees(f); } catch (e) { continue; }
    for (const e of evenements(lignes, pseudo)) {
      const cle = e.ms + '|' + e.txt;
      if (vus.has(cle)) continue;
      vus.add(cle); tous.push(e);
    }
  }
  const garde = tous
    .map(e => ({ ...e, t: (e.ms - debutMs) / 1000 + (+decalage || 0) }))
    .filter(e => e.t >= 0 && e.t <= duree)
    .sort((a, b) => a.t - b.t);
  return {
    actions: garde.filter(e => e.type !== 'chat'),
    chat: garde.filter(e => e.type === 'chat').map(e => ({ t: e.t, txt: e.txt })),
    total: tous.length
  };
}

// Heure de début de la vidéo : VOD Twitch = heure de lancement du live ;
// vidéo du PC (OBS) = date de fin d'écriture du fichier moins sa durée.
function debutVideo({ src, infos, fichierStat }) {
  if (src.type === 'twitch' && infos.debut) return infos.debut;
  if (fichierStat) return fichierStat.mtimeMs - infos.duree * 1000;
  return null;
}

const ETIQUETTE = { pvp: '⚔️ PvP', 'pvp-mort': '⚔️ PvP perdu', mort: '💀 mort', 'boss-mort': '🐉 boss', boss: '🐉 boss vaincu', defi: '🏆 défi', succes: '⭐ succès' };

module.exports = { lireTexte, lignesDatees, evenements, charger, debutVideo, ETIQUETTE };
