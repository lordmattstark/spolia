// Analyse d'une VOD : trouve les meilleurs moments à partir de trois signaux.
//  1. Le fil des kills de CS2 (en haut à droite) : tes kills y sont encadrés en rouge.
//  2. Le son : cris et réactions au micro (pics de volume par rapport au reste du live).
//  3. Le chat Twitch : quand les messages s'emballent (et les « POG », « KEKW », « mdr »…).
const fs = require('fs');
const path = require('path');
const O = require('./outils');

// ---------- Source ----------
function lireSource(entree) {
  entree = String(entree || '').trim().replace(/^"|"$/g, '');
  const m = entree.match(/twitch\.tv\/(?:[\w-]+\/)?(?:videos?|v)\/(\d+)/i) || entree.match(/^(\d{6,})$/);
  if (m) return { type: 'twitch', id: m[1], url: 'https://www.twitch.tv/videos/' + m[1] };
  if (fs.existsSync(entree)) return { type: 'fichier', fichier: entree };
  throw new Error('Colle le lien d\'une VOD Twitch (twitch.tv/videos/…) ou choisis une vidéo sur ton PC.');
}

async function infos(src) {
  if (src.type === 'twitch') {
    const j = JSON.parse(await O.lancer('ytdlp', ['-J', '--no-warnings', src.url]));
    return { titre: j.title || ('VOD ' + src.id), duree: j.duration || 0, chaine: j.uploader || '', debut: j.timestamp ? j.timestamp * 1000 : null };
  }
  const j = JSON.parse(await O.lancer('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', src.fichier]));
  return { titre: path.basename(src.fichier).replace(/\.[^.]+$/, ''), duree: +j.format.duration || 0, chaine: '' };
}

// Version légère de la VOD (480p) : sert à l'analyse et à l'aperçu.
async function telechargerApercu(src, dest, prog) {
  if (src.type === 'fichier') return src.fichier;
  if (fs.existsSync(dest)) return dest;
  await O.lancer('ytdlp', ['-f', 'best[height<=480]/worst', '--no-part', '--newline', '--no-warnings', '-o', dest + '.tmp.mp4', src.url], {
    onLigne: l => { const m = l.match(/\[download\]\s+([\d.]+)%/); if (m) prog(+m[1] / 100); }
  });
  // Vérifie que la vidéo se lit (sinon on la retélécharge la prochaine fois).
  try { await O.lancer('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dest + '.tmp.mp4']); }
  catch (e) { try { fs.unlinkSync(dest + '.tmp.mp4'); } catch (x) { /* rien */ } throw new Error('La VOD téléchargée est illisible. Réessaie (connexion coupée ?).'); }
  fs.renameSync(dest + '.tmp.mp4', dest);
  return dest;
}

// Chat de la VOD (facultatif : si ça échoue, on continue sans).
async function telechargerChat(src, dest) {
  if (src.type !== 'twitch') return [];
  try {
    if (!fs.existsSync(dest)) {
      try { await O.lancer('twitchdl', ['chatdownload', '--id', src.id, '-o', dest, '--collision', 'Overwrite']); }
      catch (e) { if (e.message === 'ARRET') throw e; await O.lancer('twitchdl', ['chatdownload', '--id', src.id, '-o', dest]); }
    }
    const j = JSON.parse(fs.readFileSync(dest, 'utf8').replace(/^﻿/, ''));
    return (j.comments || []).map(c => ({ t: +c.content_offset_seconds || 0, txt: (c.message && c.message.body) || '' }));
  } catch (e) {
    if (e.message === 'ARRET') throw e;
    return null; // chat indisponible
  }
}

// ---------- Signaux ----------
// Volume (dB) toutes les 0,5 s.
async function serieAudio(fichier, duree, prog) {
  const SR = 8000, PAS = SR / 2; // 0,5 s
  const db = []; let somme = 0, n = 0, reste = null;
  await O.flux('ffmpeg', ['-v', 'error', '-i', fichier, '-vn', '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], buf => {
    if (reste) { buf = Buffer.concat([reste, buf]); reste = null; }
    const nb = buf.length >> 1;
    if (buf.length & 1) reste = buf.subarray(buf.length - 1);
    for (let i = 0; i < nb; i++) {
      const v = buf.readInt16LE(i * 2) / 32768; somme += v * v; n++;
      if (n === PAS) { db.push(10 * Math.log10(somme / n + 1e-10)); somme = 0; n = 0; if (duree && db.length % 120 === 0) prog(Math.min(1, db.length / 2 / duree)); }
    }
  });
  return db; // index i = temps i * 0,5 s
}

// Fil des kills : nombre de lignes horizontales rouges (bords des encadrés) en haut à droite, 2 images/s.
const ZONE_KILLS = { x: 0.70, y: 0.03, w: 0.30, h: 0.30 };
async function serieKills(fichier, duree, prog, zone = ZONE_KILLS) {
  const W = 192, H = 240, T = W * H * 3; // assez de hauteur pour garder les fins bords rouges des encadrés
  const lignes = []; let tamp = Buffer.alloc(0);
  const vf = `fps=2,crop=iw*${zone.w}:ih*${zone.h}:iw*${zone.x}:ih*${zone.y},scale=${W}:${H}:flags=area`;
  await O.flux('ffmpeg', ['-v', 'error', '-i', fichier, '-an', '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], buf => {
    tamp = tamp.length ? Buffer.concat([tamp, buf]) : buf;
    while (tamp.length >= T) {
      lignes.push(lignesRouges(tamp.subarray(0, T), W, H));
      tamp = tamp.subarray(T);
      if (duree && lignes.length % 240 === 0) prog(Math.min(1, lignes.length / 2 / duree));
    }
  });
  return lignes; // index i = temps i * 0,5 s
}
function estRouge(r, g, b) { return r > 130 && g < 90 && b < 90 && r > g * 2 && r > b * 2; }
function lignesRouges(img, W, H) {
  let n = 0;
  for (let y = 0; y < H; y++) {
    let run = 0, best = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      if (estRouge(img[i], img[i + 1], img[i + 2])) { run++; if (run > best) best = run; } else run = 0;
    }
    if (best >= W * 0.22) n++;
  }
  return n;
}

// ---------- Détection ----------
const mediane = a => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };

// Moments où un nouvel encadré rouge apparaît = tes kills.
function eventsKills(L) {
  if (!L || !L.length) return [];
  // Une grande zone rouge (écran de mort, « MANCHE PERDUE », flash de dégâts, carte rouge)
  // n'est pas le fil des kills : on garde la valeur d'avant.
  const MAX = 16; let dern = 0;
  const P = L.map(v => { if (v > MAX) return dern; dern = v; return v; });
  const s = P.map((v, i) => mediane([P[i - 1] ?? v, v, P[i + 1] ?? v]));
  const hausses = [];
  for (let i = 1; i < s.length; i++) { const d = s[i] - s[i - 1]; if (d >= 2 && d <= 8) hausses.push(d); }
  if (hausses.length < 2) return [];
  const parKill = Math.min(6, Math.max(2, mediane(hausses)));
  const ev = [];
  for (let i = 1; i < s.length; i++) {
    const d = s[i] - s[i - 1];
    if (d >= 2 && d <= 8) { const k = Math.min(2, Math.max(1, Math.round(d / parKill))); for (let j = 0; j < k; j++) ev.push(i * 0.5); }
  }
  // Fil rouge permanent (mur rouge, autre jeu…) : trop d'événements = pas fiable.
  const duree = L.length * 0.5;
  if (ev.length > duree / 6) return [];
  return ev;
}

// Score « réaction » par seconde : son fort par rapport aux 2 minutes autour.
function scoreAudio(db) {
  const N = Math.ceil(db.length / 2), s = new Float64Array(N);
  const BLOC = 120; const base = [], disp = [];
  for (let i = 0; i < db.length; i += BLOC) {
    const b = db.slice(Math.max(0, i - BLOC), i + 2 * BLOC).filter(v => v > -80);
    const m = mediane(b); base.push(m); disp.push(1.4826 * mediane(b.map(v => Math.abs(v - m))) + 1);
  }
  for (let t = 0; t < N; t++) {
    const v = Math.max(db[2 * t] ?? -99, db[2 * t + 1] ?? -99);
    const k = Math.floor((2 * t) / BLOC);
    const z = (v - base[k]) / disp[k];
    s[t] = Math.max(0, z - 1.8);
  }
  return s;
}

const MOTS = /\b(pog\w*|kekw|lul+|omegalul|xd+|mdr+|ptdr+|jpp|wtf|omg|ace|clip+|gg+|incroyable|insane|ez|fou|dingue|oh+|wow+|ratio|bien jou[ée]|lmao|lol|no way|holy|w+|clutch|masterclass|dinguerie|chaud|abus[ée]?|pas possible|nan+)\b|😂|🤣|🔥|😱|💀|😭/gi;
// Un message « hype » compte double dans l'emballement du chat (idée reprise de gtavi-claudecode).
const HYPE = new RegExp(MOTS.source, 'i');
function scoreChat(chat, N) {
  const s = new Float64Array(N); if (!chat || !chat.length) return { s, mots: new Float64Array(N) };
  const c = new Float64Array(N), m = new Float64Array(N);
  for (const x of chat) { const t = Math.floor(x.t); if (t >= 0 && t < N) { c[t] += HYPE.test(x.txt) ? 2 : 1; m[t] += Math.min(3, (x.txt.match(MOTS) || []).length); } }
  const F = 15, fen = new Float64Array(N), fm = new Float64Array(N);
  let a = 0, b = 0;
  for (let t = 0; t < N; t++) { a += c[t]; b += m[t]; if (t >= F) { a -= c[t - F]; b -= m[t - F]; } fen[t] = a; fm[t] = b; }
  const BLOC = 300;
  for (let t = 0; t < N; t++) {
    const k = Math.floor(t / BLOC) * BLOC;
    if (t === k || t === 0) { s.base = mediane(Array.from(fen.subarray(Math.max(0, k - BLOC), Math.min(N, k + 2 * BLOC)))); }
    const base = s.base;
    s[t] = fen[t] >= 4 ? Math.max(0, (fen[t] - base) / Math.sqrt(base + 1) - 1.5) + 0.4 * fm[t] : 0;
  }
  return { s, mots: fm };
}

const PTS_KILLS = [0, 3, 7, 12, 18, 26];
function detecter({ duree, db, kills, chat, mc = null, nombre = 10, dureeMax = 60 }) {
  const N = Math.max(1, Math.ceil(duree || (db.length / 2)));
  const A = scoreAudio(db || []);
  const { s: C } = scoreChat(chat, N);
  const ev = eventsKills(kills);
  const somme = (arr, a, b) => { let x = 0; for (let t = Math.max(0, Math.floor(a)); t < Math.min(arr.length, Math.ceil(b)); t++) x += arr[t] || 0; return x; };
  const cands = [];

  // 1. Séries de kills (écart ≤ 15 s entre deux kills).
  for (let i = 0; i < ev.length;) {
    let j = i; while (j + 1 < ev.length && ev[j + 1] - ev[j] <= 15) j++;
    const k = j - i + 1, d = ev[i], f = ev[j];
    const a = d - 7, b = f + 5;
    const reac = somme(A, a, b + 4), ch = somme(C, a, b + 12);
    cands.push({ debut: a, fin: b, kills: k, reaction: reac, chat: ch,
      score: PTS_KILLS[Math.min(k, 5)] + Math.min(8, reac * 0.8) + Math.min(8, ch * 0.3) });
    i = j + 1;
  }
  // 1 bis. Minecraft : morts, PvP, boss, succès lus dans les journaux du serveur (écart ≤ 20 s = un seul moment).
  const evMc = (mc || []).filter(e => e.pts > 0);
  for (let i = 0; i < evMc.length;) {
    let j = i; while (j + 1 < evMc.length && evMc[j + 1].t - evMc[j].t <= 20) j++;
    const g = evMc.slice(i, j + 1), d = g[0].t, f = g[g.length - 1].t;
    // Une mort ou un combat se prépare : on garde plus d'avant ; un succès arrive au bout de l'action.
    const a = d - (g.some(e => /mort|pvp|boss/.test(e.type)) ? 18 : 12), b = f + 6;
    const reac = somme(A, a, b + 4), ch = somme(C, a, b + 12);
    const pts = Math.min(26, g.reduce((x, e) => x + e.pts, 0));
    cands.push({ debut: a, fin: b, kills: 0, mc: g.map(e => ({ t: e.t, type: e.type, txt: e.txt })), reaction: reac, chat: ch,
      score: pts + Math.min(8, reac * 0.8) + Math.min(8, ch * 0.3) });
    i = j + 1;
  }
  // 2. Réactions au micro et emballement du chat.
  const S = new Float64Array(N);
  for (let t = 0; t < N; t++) S[t] = somme(A, t - 2, t + 3) * 0.8 + (C[t] || 0) * 0.35;
  for (let t = 3; t < N - 3; t++) {
    if (S[t] < 2.5) continue;
    let max = true; for (let u = t - 10; u <= t + 10; u++) if (u !== t && (S[u] || 0) > S[t]) { max = false; break; }
    if (!max) continue;
    const aud = somme(A, t - 3, t + 4), ch = (C[t] || 0);
    const chatSurtout = ch * 0.35 > aud * 0.8;
    const a = chatSurtout ? t - 28 : t - 20, b = chatSurtout ? t + 3 : t + 8;
    cands.push({ debut: a, fin: b, kills: 0, reaction: aud, chat: somme(C, a, b + 10), score: Math.min(10, S[t]) });
  }
  // Tri, limites, et pas deux clips qui se chevauchent.
  cands.sort((x, y) => y.score - x.score);
  const pris = [];
  for (const c of cands) {
    if (c.fin - c.debut < 15) c.debut = c.fin - 15;
    if (c.fin - c.debut > dureeMax) c.debut = c.fin - dureeMax;
    c.debut = Math.max(0, Math.round(c.debut)); c.fin = Math.min(N, Math.round(c.fin));
    if (c.fin - c.debut < 5) continue;
    if (pris.some(p => c.debut < p.fin + 5 && c.fin > p.debut - 5)) continue;
    pris.push(c);
    if (pris.length >= nombre) break;
  }
  return {
    moments: pris.sort((a, b) => a.debut - b.debut).map((c, i) => ({ ...c, id: i + 1, score: Math.round(c.score * 10) / 10, etiquettes: etiquettes(c),
      // Pour le montage viral : instants des kills et des cris (en secondes dans la VOD), un peu au-delà du clip
      // pour suivre les réglages ±5 s.
      tKills: [...ev, ...evMc.map(e => e.t)].filter(t => t >= c.debut - 12 && t <= c.fin + 12).sort((x, y) => x - y),
      tPics: picsAudio(A, c.debut - 12, c.fin + 12) })),
    stats: { kills: ev.length, chat: chat ? chat.length : null, mc: mc ? evMc.length : null }
  };
}
// Cris au micro : pics du score audio, au moins 4 s d'écart.
function picsAudio(A, a, b) {
  const p = [];
  for (let t = Math.max(1, Math.floor(a)); t < Math.min(A.length - 1, b); t++) {
    if (A[t] >= 2 && A[t] >= A[t - 1] && A[t] >= A[t + 1] && (!p.length || t - p[p.length - 1] >= 4)) p.push(t);
  }
  return p;
}
function etiquettes(c) {
  const e = [];
  const M = require('./minecraft').ETIQUETTE;
  for (const t of [...new Set((c.mc || []).map(x => x.type))]) {
    if (t === 'succes' || t === 'defi') { const x = c.mc.find(y => y.type === t); e.push(M[t] + ' ' + x.txt); } else e.push(M[t]);
  }
  if (c.kills >= 5) e.push('🔥 ACE'); else if (c.kills >= 2) e.push('🔫 ' + c.kills + ' kills'); else if (c.kills === 1) e.push('🔫 1 kill');
  if (c.reaction >= 3) e.push('🎤 réaction');
  if (c.chat >= 4) e.push('💬 chat en feu');
  if (!e.length) e.push('⭐ moment fort');
  if (e.length > 4) e.length = 4;
  return e;
}

async function vignette(fichier, t, dest) {
  await O.lancer('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', fichier, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', dest]);
  return dest;
}

module.exports = { scoreChat, lireSource, infos, telechargerApercu, telechargerChat, serieAudio, serieKills, detecter, vignette, eventsKills, lignesRouges, ZONE_KILLS };
