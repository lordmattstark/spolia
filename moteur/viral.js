// « Montage viral IA » : ce que font les outils connus (OpusClip, Submagic, CapCut, Eklipse)
// pour retenir les gens sur TikTok, fait automatiquement et hors ligne :
//  - titre accroche les 3 premières secondes (écrit selon le moment : ACE, triple kill, réaction…) ;
//  - temps morts coupés (jump cuts) ;
//  - zoom « punch » + secousse + flash blanc sur chaque kill, petit zoom sur les cris ;
//  - sous-titres animés mot par mot, mots forts en couleur ;
//  - barre de progression en bas, rappel de la chaîne Twitch, « Abonne-toi » à la fin ;
//  - titre, description et hashtags prêts à coller pour chaque clip.
const fs = require('fs');
const O = require('./outils');

const W = 1080, H = 1920;
const tc = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = (s % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${x}`; };
const echap = s => String(s).replace(/[{}\\]/g, '').replace(/\n/g, ' ');
const choix = (liste, graine) => liste[Math.abs(graine) % liste.length];

// ---------- Accroche ----------
const ACCROCHES = {
  ace: ['ACE ! ILS ÉTAIENT 5', 'LE ROUND PARFAIT', '5 KILLS. 1 ROUND.', 'PERSONNE N\'A SURVÉCU'],
  k4: ['4 KILLS D\'AFFILÉE', 'IL EN RESTAIT UN SEUL…', 'QUADRA KILL EN LIVE'],
  k3: ['TRIPLE KILL !', 'ILS N\'ONT RIEN VU VENIR', '3 KILLS EN 10 SECONDES'],
  k2: ['DOUBLE KILL PROPRE', 'DEUX D\'UN COUP', 'TROP RAPIDE POUR EUX'],
  k1: ['REGARDE CE TIR', 'LE TIR DE LA SOIRÉE ?', 'ATTENDS LA FIN…'],
  reac: ['J\'AI CRAQUÉ EN LIVE', 'REGARDE MA RÉACTION…', 'IL S\'EST PASSÉ QUOI LÀ ?!'],
  chat: ['LE CHAT A EXPLOSÉ', 'MON CHAT EN PLS', 'TOUT LE CHAT A SPAM'],
  // Minecraft (journaux du serveur)
  boss: ['LE BOSS EST TOMBÉ', 'ON L\'A FAIT EN LIVE', 'LE COMBAT DE LA SAISON'],
  pvp: ['IL N\'AURAIT PAS DÛ ME CHERCHER', 'DUEL SUR LE SERVEUR', 'UN DE MOINS SUR L\'ÎLE'],
  defi: ['DÉFI RÉUSSI EN LIVE', 'DES HEURES POUR ÇA…', 'PERSONNE NE L\'AVAIT FAIT'],
  'pvp-mort': ['IL M\'A EU…', 'TRAHI SUR LE SERVEUR', 'LA REVANCHE ARRIVE'],
  'boss-mort': ['LE BOSS M\'A DÉTRUIT', 'J\'AURAIS PAS DÛ Y ALLER', 'TROP CONFIANT…'],
  mort: ['TOUT MON STUFF…', 'LA MORT LA PLUS BÊTE ?', 'J\'AI PAS VU VENIR ÇA'],
  succes: ['NOUVEAU SUCCÈS DÉBLOQUÉ', 'ENFIN !', 'ÇA M\'A PRIS TOUTE LA SOIRÉE'],
  autre: ['MOMENT LÉGENDAIRE EN LIVE', 'PERSONNE NE M\'A CRU', 'ÇA A DÉGÉNÉRÉ…']
};
const FORTS = /^(oh+|non+|quoi|wow+|putain|pute|bordel|merde|incroyable|mais|attends|regarde|ace|clutch|one|tap|go+|allez|yes+|ouais+|ah+|wesh|frère|frérot|dingue|fou|jamais)$/i;
const KILL = /^(kill|kills|ace|clutch|headshot|hs|one|tap|onetap|frag|mort|tué|dead|double|triple|quadra|awp|deagle)$/i;

function accroche(m, mots) {
  const k = m.kills || 0;
  let type = k >= 5 ? 'ace' : k === 4 ? 'k4' : k === 3 ? 'k3' : k === 2 ? 'k2' : k === 1 && !(m.reaction >= 3) ? 'k1'
    : m.reaction >= 3 ? 'reac' : m.chat >= 4 ? 'chat' : k === 1 ? 'k1' : 'autre';
  const ordreMc = ['boss', 'pvp', 'defi', 'pvp-mort', 'boss-mort', 'mort', 'succes'];
  const tMc = ordreMc.find(t => (m.mc || []).some(x => x.type === t));
  if (tMc && !(tMc === 'succes' && m.reaction >= 3)) type = tMc;
  const titre = choix(ACCROCHES[type], m.id * 7 + Math.round(m.debut));
  // Une phrase criée au micro fait une très bonne 2e ligne : « OH MON DIEU »
  let citation = null;
  for (let i = 0; i < mots.length && !citation; i++) {
    if (!FORTS.test(mots[i].mot.replace(/[^\p{L}]/gu, ''))) continue;
    const g = [mots[i]];
    for (let j = i + 1; j < mots.length && g.length < 4 && mots[j].d - g[g.length - 1].f < 0.5 && !/[.!?,;:]$/.test(g[g.length - 1].mot); j++) g.push(mots[j]);
    const txt = g.map(x => x.mot).join(' ').replace(/[,;:.]+$/, '').toUpperCase();
    if (txt.length >= 3 && txt.length <= 26) citation = txt;
  }
  return { titre, citation, type };
}

// ---------- Temps morts ----------
async function silences(wav) {
  let moyen = -30;
  await O.lancer('ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', 'volumedetect', '-f', 'null', '-'], {
    onLigne: l => { const m = l.match(/mean_volume:\s*(-?[\d.]+)/); if (m) moyen = +m[1]; }
  });
  const seuil = Math.max(-60, Math.min(-18, moyen - 9));
  const s = []; let deb = null;
  await O.lancer('ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', `silencedetect=n=${seuil}dB:d=0.8`, '-f', 'null', '-'], {
    onLigne: l => {
      let m = l.match(/silence_start:\s*(-?[\d.]+)/); if (m) deb = Math.max(0, +m[1]);
      m = l.match(/silence_end:\s*([\d.]+)/); if (m && deb !== null) { s.push([deb, +m[1]]); deb = null; }
    }
  });
  return s;
}
// Segments gardés : on enlève les silences de plus de 0,8 s (en gardant 0,2 s de chaque côté),
// jamais autour d'un kill, et jamais plus de 35 % du clip.
function segments(duree, sil, proteges) {
  const coupes = [];
  for (const [a0, b0] of sil) {
    let a = a0 + 0.2, b = Math.min(duree, b0) - 0.2;
    if (b - a < 0.4) continue;
    if (proteges.some(t => a < t + 1.2 && b > t - 2)) continue;
    coupes.push([a, b]);
  }
  coupes.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]));
  const garde = []; let total = 0;
  for (const c of coupes) { if (total + (c[1] - c[0]) > duree * 0.35) continue; garde.push(c); total += c[1] - c[0]; }
  garde.sort((x, y) => x[0] - y[0]);
  const seg = []; let t = 0;
  for (const [a, b] of garde) { if (a - t >= 0.3) seg.push([t, a]); t = b; }
  if (duree - t >= 0.3) seg.push([t, duree]);
  return seg.length ? seg : [[0, duree]];
}
// Temps d'origine → temps dans le clip monté (null si coupé).
function carte(seg) {
  return t => {
    let acc = 0;
    for (const [a, b] of seg) { if (t < a) return null; if (t <= b) return acc + t - a; acc += b - a; }
    return null;
  };
}

// ---------- Sous-titres et textes ----------
function groupes(mots) {
  const g = []; let cur = [];
  for (const m of mots) {
    const prev = cur[cur.length - 1];
    if (cur.length && (cur.length >= 2 || m.d - prev.f > 0.5 || /[.!?,;:]$/.test(prev.mot) || cur.map(x => x.mot).join(' ').length + m.mot.length > 14)) { g.push(cur); cur = []; }
    cur.push(m);
  }
  if (cur.length) g.push(cur);
  return g;
}
function couleurMot(mot) {
  const nu = mot.replace(/[^\p{L}\p{N}]/gu, '');
  if (KILL.test(nu)) return '&H8A5CFF&';   // rose
  if (FORTS.test(nu)) return '&HA0D32F&';  // vert
  return null;
}
function fichierAss({ mots, duree, posST, posTitre, acc, chaine, dest }) {
  let ev = '';
  // Titre accroche (0 → 3,2 s), qui « pop »
  const pop = '{\\fscx30\\fscy30\\t(0,160,\\fscx112\\fscy112)\\t(160,280,\\fscx100\\fscy100)\\fad(0,250)}';
  const finTitre = Math.min(3.2, duree);
  ev += `Dialogue: 2,${tc(0)},${tc(finTitre)},Titre,,0,0,0,,{\\an5\\pos(540,${posTitre})}${pop}${echap(acc.titre)}\n`;
  if (acc.citation) ev += `Dialogue: 2,${tc(0.25)},${tc(finTitre)},Citation,,0,0,0,,{\\an5\\pos(540,${posTitre + 118})}${pop}« ${echap(acc.citation)} »\n`;
  // Sous-titres mot par mot
  for (const g of groupes(mots)) {
    for (let i = 0; i < g.length; i++) {
      const d = g[i].d, f = i + 1 < g.length ? g[i + 1].d : Math.max(g[i].f, g[i].d + 0.3);
      if (f <= d) continue;
      const anim = i === 0 ? '{\\fscx70\\fscy70\\t(0,90,\\fscx106\\fscy106)\\t(90,160,\\fscx100\\fscy100)}' : '';
      const txt = g.map((m, k) => {
        const mot = echap(m.mot.toUpperCase()); const c = couleurMot(m.mot);
        if (k === i) return '{\\c&H3CD2FF&\\fscx115\\fscy115}' + mot + '{\\c&HFFFFFF&\\fscx100\\fscy100}';
        return c ? `{\\c${c}}${mot}{\\c&HFFFFFF&}` : mot;
      }).join(' ');
      ev += `Dialogue: 1,${tc(d)},${tc(f)},Mot,,0,0,0,,{\\an5\\pos(540,${posST})}${anim}${txt}\n`;
    }
  }
  // Rappel de la chaîne et « Abonne-toi » à la fin
  if (chaine) ev += `Dialogue: 0,${tc(finTitre)},${tc(duree)},Chaine,,0,0,0,,{\\an5\\pos(540,${posTitre - 120})\\fad(300,0)}twitch.tv/${echap(chaine)}\n`;
  if (duree > 8) ev += `Dialogue: 2,${tc(duree - 2.2)},${tc(duree)},Titre,,0,0,0,,{\\an5\\pos(540,${posTitre})}${pop}ABONNE-TOI POUR LA SUITE\n`;
  fs.writeFileSync(dest, `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Mot,Bricolage Grotesque 96pt ExtraBold,98,&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,-1,0,0,0,100,100,1,0,1,8,4,5,50,50,0,1
Style: Titre,Bricolage Grotesque 96pt ExtraBold,82,&H00FFFFFF,&H00FFFFFF,&H00FF5C7C,&H00FF5C7C,-1,0,0,0,100,100,1,0,3,22,0,5,60,60,0,1
Style: Citation,Bricolage Grotesque 96pt ExtraBold,58,&H00000000,&H00000000,&H003CD2FF,&H003CD2FF,-1,0,0,0,100,100,0,0,3,16,0,5,60,60,0,1
Style: Chaine,Bricolage Grotesque 96pt ExtraBold,40,&H00FFFFFF,&H00FFFFFF,&H64000000,&H64000000,-1,0,0,0,100,100,1,0,3,12,0,5,60,60,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev}`, 'utf8');
}

// ---------- Effets vidéo ----------
// Zoom « punch » sur le jeu : 1 → 1,18 en 0,1 s au kill, tient 0,6 s, redescend en 0,3 s ; 1,08 sur les cris.
function exprZoom(kills, pics) {
  const env = (t0, amp) => `${amp}*clip((it-${(t0 - 0.05).toFixed(2)})/0.1,0,1)*clip((${(t0 + 0.95).toFixed(2)}-it)/0.3,0,1)`;
  const e = [...kills.map(t => env(t, 0.18)), ...pics.filter(p => !kills.some(k => Math.abs(k - p) < 2)).map(t => env(t, 0.08))].slice(0, 40);
  if (!e.length) return null;
  return '1+' + e.reduce((a, b) => `max(${a},${b})`);
}
function exprSecousse(kills) {
  if (!kills.length) return '0';
  return '(' + kills.slice(0, 40).map(t => `between(it,${t.toFixed(2)},${(t + 0.25).toFixed(2)})`).join('+') + ')*14*sin(it*90)';
}
function exprFlash(kills) {
  return kills.slice(0, 40).map(t => `between(t,${t.toFixed(2)},${(t + 0.07).toFixed(2)})`).join('+');
}

// ---------- Texte TikTok ----------
function texteTikTok({ acc, m, jeu, chaine }) {
  const typesMc = (m.mc || []).map(x => x.type);
  const tags = jeu === 'cs2'
    ? ['#cs2', '#counterstrike2', '#counterstrike', '#csgo', ...(m.kills >= 5 ? ['#ace'] : m.kills >= 3 ? ['#clutch'] : []), '#fps']
    : jeu === 'minecraft'
      ? ['#minecraft', '#minecraftfr', '#serveurminecraft', '#survie', ...(typesMc.some(t => /pvp/.test(t)) ? ['#pvp'] : []), ...(typesMc.some(t => /boss/.test(t)) ? ['#boss'] : [])]
      : ['#gaming', '#streamer', '#drole'];
  const descMc = { boss: 'Le boss est enfin tombé 🐉', pvp: 'Il n\'aurait pas dû me chercher ⚔️', defi: 'Défi réussi en live 🏆', 'pvp-mort': 'Je vais me venger… ⚔️', 'boss-mort': 'Le boss a gagné cette fois 🐉', mort: 'RIP mon stuff 💀', succes: 'Nouveau succès débloqué ⭐' };
  const tMc = ['boss', 'pvp', 'defi', 'pvp-mort', 'boss-mort', 'mort', 'succes'].find(t => typesMc.includes(t));
  const desc = acc.citation ? `« ${acc.citation.toLowerCase()} » 😂` : tMc ? descMc[tMc] : m.kills >= 3 ? 'Ils ne l\'ont pas vu venir 😳' : m.reaction >= 3 ? 'Ma réaction en live 😭' : 'Moment fort du live 🔥';
  return [
    'TITRE : ' + acc.titre.charAt(0) + acc.titre.slice(1).toLowerCase(),
    '',
    'DESCRIPTION :',
    `${desc} ${chaine ? 'Live sur twitch.tv/' + chaine + ' ' : ''}${[...tags, '#twitch', '#clip', '#pourtoi', '#fyp'].join(' ')}`,
    '',
    'CONSEIL : poste entre 18 h et 21 h, et réponds aux premiers commentaires dans l\'heure.'
  ].join('\n');
}

module.exports = { accroche, silences, segments, carte, fichierAss, exprZoom, exprSecousse, exprFlash, texteTikTok };
