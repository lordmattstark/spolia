// Fabrique un clip vertical 1080×1920 pour TikTok / Shorts / Reels :
// facecam en haut, jeu en bas, sous-titres automatiques (whisper.cpp, hors ligne).
const fs = require('fs');
const path = require('path');
const O = require('./outils');
const V = require('./viral');

const W = 1080, H = 1920, CAM_H = 730, JEU_H = H - CAM_H; // 38 % facecam, 62 % jeu
const RATIO_CAM = W / CAM_H; // largeur / hauteur du cadre facecam (en pixels de la vidéo)

const pair = v => Math.max(2, Math.round(v / 2) * 2);
const tc = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = (s % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${x}`; };

async function dimensions(fichier) {
  const j = JSON.parse(await O.lancer('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'json', fichier]));
  const v = j.streams.find(x => x.codec_type === 'video');
  return { w: v.width, h: v.height, son: j.streams.some(x => x.codec_type === 'audio') };
}

// ---------- Sous-titres ----------
async function transcrire(wav, dossier) {
  const base = path.join(dossier, 'voix');
  await O.lancer('whisper', ['-m', O.chemin('modele'), '-f', wav, '-l', 'fr', '-ml', '1', '-sow', '-oj', '-of', base, '-np']);
  const j = JSON.parse(fs.readFileSync(base + '.json', 'utf8'));
  const mots = (j.transcription || []).map(s => ({ d: s.offsets.from / 1000, f: s.offsets.to / 1000, mot: s.text.trim() }))
    .filter(m => m.mot && !/^\[.*\]$|^\(.*\)$/.test(m.mot));
  return nettoyerMots(mots);
}
// Whisper « invente » des phrases quand il n'entend que le jeu ou la musique
// (« Sous-titres réalisés par la communauté d'Amara.org », « Merci d'avoir regardé »…) : on les retire.
const HALLU = /sous-?titr|soustitr|amara|merci d'avoir regard|abonnez-vous|n'oubliez pas de vous abonner|♪|^\*|\*$/i;
function nettoyerMots(mots) {
  const out = [];
  for (let i = 0; i < mots.length; i++) {
    const m = mots[i];
    if (HALLU.test(m.mot)) {
      // enlève aussi les quelques mots autour qui font partie de la même phrase inventée
      const prev = out[out.length - 1];
      if (prev && m.d - prev.f < 0.3 && prev.mot.length <= 2 && !/[.!?,]$/.test(prev.mot)) out.pop(); // « de *Sous-titres »
      let j = i + 1;
      while (j < mots.length && j - i <= 8 && !/[.!?]$/.test(mots[j - 1].mot) && mots[j].d - mots[j - 1].f < 0.3) j++;
      i = j - 1; continue;
    }
    const mot = m.mot.replace(/[*♪#]/g, '').trim();
    if (!mot) continue;
    out.push({ ...m, mot, f: Math.min(m.f, m.d + 1.2) });
  }
  // Un même mot répété en boucle (autre invention typique) : on garde la première fois.
  return out.filter((m, k) => !(k >= 2 && m.mot.toLowerCase() === out[k - 1].mot.toLowerCase() && m.mot.toLowerCase() === out[k - 2].mot.toLowerCase()));
}
// Groupes de 1 à 3 mots, coupés aux pauses et à la ponctuation.
function groupes(mots) {
  const g = []; let cur = [];
  for (const m of mots) {
    const prev = cur[cur.length - 1];
    if (cur.length && (cur.length >= 3 || m.d - prev.f > 0.6 || /[.!?,;:]$/.test(prev.mot) || cur.map(x => x.mot).join(' ').length + m.mot.length > 18)) { g.push(cur); cur = []; }
    cur.push(m);
  }
  if (cur.length) g.push(cur);
  return g;
}
const echap = s => s.replace(/[{}\\]/g, '').replace(/\n/g, ' ');
function fichierAss(mots, posY, dest) {
  const st = '{\\an5\\pos(540,' + posY + ')}';
  let ev = '';
  for (const g of groupes(mots)) {
    for (let i = 0; i < g.length; i++) {
      const d = g[i].d, f = i + 1 < g.length ? g[i + 1].d : Math.max(g[i].f, g[i].d + 0.25);
      const txt = g.map((m, k) => (k === i ? '{\\c&H3CE6FF&\\fscx108\\fscy108}' + echap(m.mot.toUpperCase()) + '{\\c&HFFFFFF&\\fscx100\\fscy100}' : echap(m.mot.toUpperCase()))).join(' ');
      ev += `Dialogue: 0,${tc(d)},${tc(f)},Mot,,0,0,0,,${st}${txt}\n`;
    }
  }
  fs.writeFileSync(dest, `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Mot,Bricolage Grotesque 96pt ExtraBold,86,&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,-1,0,0,0,100,100,1,0,1,7,3,5,60,60,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev}`, 'utf8');
}

// ---------- Clip ----------
// clip : { debut, fin } en secondes dans la VOD
// page : { facecam: { x, y, w, h } en fraction de l'image, ou null ; jeuX : 0 (gauche) → 1 (droite) ; sousTitres }
async function fabriquer({ src, clip, page, dossierTmp, sortie, prog = () => {}, moment = {}, chaine = '', jeu = 'cs2' }) {
  fs.mkdirSync(dossierTmp, { recursive: true });
  const duree = clip.fin - clip.debut;
  let entree, ss = 0;
  prog(0.02, 'Téléchargement en HD');
  if (src.type === 'twitch') {
    entree = path.join(dossierTmp, 'hd.mp4');
    try { fs.unlinkSync(entree); } catch (e) { /* rien */ }
    await O.lancer('ytdlp', ['-f', 'best[height<=1080]/best', '--download-sections', `*${clip.debut}-${clip.fin}`, '--no-part', '--force-overwrites', '--newline', '--no-warnings', '-o', entree, src.url], {
      onLigne: l => { const m = l.match(/time=(\d+):(\d+):([\d.]+)/); if (m) prog(0.02 + 0.3 * Math.min(1, (+m[1] * 3600 + +m[2] * 60 + +m[3]) / duree), 'Téléchargement en HD'); }
    });
  } else { entree = src.fichier; ss = clip.debut; }
  const dim = await dimensions(entree);

  // Son de la voix (sous-titres, temps morts)
  const viral = !!page.viral;
  const wav = path.join(dossierTmp, 'voix.wav');
  let mots = [];
  if ((page.sousTitres || viral) && dim.son) {
    await O.lancer('ffmpeg', ['-v', 'error', '-y', ...(ss ? ['-ss', String(ss)] : []), '-i', entree, '-t', String(duree), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  }
  if (page.sousTitres && dim.son) {
    prog(0.35, 'Sous-titres automatiques');
    mots = await transcrire(wav, dossierTmp);
  }

  // Montage viral : temps morts, accroche, zooms
  let seg = [[0, duree]], kills = [], pics = [], dureeFinale = duree, acc = null;
  if (viral) {
    prog(0.45, 'Montage viral : coupe des temps morts');
    const rel = a => (a || []).map(t => t - clip.debut).filter(t => t >= 0 && t <= duree);
    const k0 = rel(moment.tKills), p0 = rel(moment.tPics);
    if (dim.son) seg = V.segments(duree, await V.silences(wav), k0);
    const c = V.carte(seg);
    dureeFinale = seg.reduce((x, [a, b]) => x + b - a, 0);
    kills = k0.map(c).filter(t => t !== null); pics = p0.map(c).filter(t => t !== null);
    mots = mots.map(m => { const d = c(m.d); if (d === null) return null; const f = c(m.f); return { ...m, d, f: f === null ? d + 0.3 : f }; }).filter(Boolean);
    acc = V.accroche(moment, mots);
  }
  let ass = null;
  if (mots.length || viral) {
    ass = 'soustitres.ass';
    const posST = page.facecam ? (viral ? CAM_H + 330 : 1330) : 1480;
    if (viral) V.fichierAss({ mots, duree: dureeFinale, posST, posTitre: page.facecam ? 330 : 420, acc, chaine, dest: path.join(dossierTmp, ass) });
    else fichierAss(mots, posST, path.join(dossierTmp, ass));
    fs.copyFileSync(path.join(__dirname, 'Bricolage-Bold.ttf'), path.join(dossierTmp, 'Bricolage-Bold.ttf'));
  }

  // Mise en page
  prog(0.55, viral ? 'Montage viral' : 'Montage vertical');
  const garde = seg.map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`).join('+');
  const coupe = seg.length > 1;
  let f = `[0:v]fps=60${coupe ? `,select='${garde}',setpts=N/60/TB` : ''},split=2[s1][s2];`;
  if (dim.son) f += `[0:a]${coupe ? `aselect='${garde}',asetpts=N/SR/TB` : 'anull'}[a];`;
  const zoom = viral ? V.exprZoom(kills, pics) : null;
  const zp = (w, h) => zoom ? `,zoompan=z='${zoom}':x='iw/2-(iw/zoom/2)+${V.exprSecousse(kills)}':y='ih/2-(ih/zoom/2)':d=1:s=${w}x${h}:fps=60` : '';
  if (page.facecam) {
    const c = page.facecam;
    let cw = c.w * dim.w, ch = cw / RATIO_CAM; // on garde le bon rapport pour ne pas déformer
    if (ch > c.h * dim.h * 1.001) { ch = c.h * dim.h; cw = ch * RATIO_CAM; }
    const cx = Math.min(dim.w - cw, Math.max(0, c.x * dim.w + (c.w * dim.w - cw) / 2));
    const cy = Math.min(dim.h - ch, Math.max(0, c.y * dim.h + (c.h * dim.h - ch) / 2));
    const gw = Math.min(dim.w, dim.h * W / JEU_H), gx = (dim.w - gw) * (page.jeuX ?? 0.5);
    f += `[s1]crop=${pair(cw)}:${pair(ch)}:${Math.round(cx)}:${Math.round(cy)},scale=${W}:${CAM_H}:flags=lanczos,setsar=1[c];` +
        `[s2]crop=${pair(gw)}:${pair(dim.h)}:${Math.round(gx)}:0,scale=${W}:${JEU_H}:flags=lanczos${zp(W, JEU_H)},setsar=1[g];` +
        `[c][g]vstack=inputs=2,drawbox=x=0:y=${CAM_H - 3}:w=${W}:h=6:color=0x7c5cff@1:t=fill[v0]`;
  } else {
    const jh = pair(W * dim.h / dim.w);
    f += `[s1]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=28:2,eq=brightness=-0.12[fond];` +
        `[s2]scale=${W}:${jh}:flags=lanczos${zp(W, jh)}[jeu];[fond][jeu]overlay=0:(H-h)/2-120,setsar=1[v0]`;
  }
  if (viral && kills.length) f += `;[v0]drawbox=x=0:y=0:w=iw:h=ih:color=white@0.4:t=fill:enable='${V.exprFlash(kills)}'[v1]`;
  else f += ';[v0]null[v1]';
  f += ass ? `;[v1]subtitles=${ass}:fontsdir=.[v2]` : ';[v1]null[v2]';
  if (viral) f += `;color=c=0xffd23c:s=${W}x14:r=60[pb];[v2][pb]overlay=x='-w+w*t/${dureeFinale.toFixed(3)}':y=H-14:shortest=1[v]`;
  else f += ';[v2]null[v]';
  const args = ['-v', 'error', '-stats', '-y', ...(ss ? ['-ss', String(ss)] : []), '-t', String(duree), '-i', entree,
    '-filter_complex', f + ';[v]format=yuv420p[vf]', '-map', '[vf]', ...(dim.son ? ['-map', '[a]'] : []),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', '60', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-movflags', '+faststart', sortie];
  await O.lancer('ffmpeg', args, {
    cwd: dossierTmp,
    onLigne: l => { const m = l.match(/time=(\d+):(\d+):([\d.]+)/); if (m) prog(0.55 + 0.45 * Math.min(1, (+m[1] * 3600 + +m[2] * 60 + +m[3]) / dureeFinale), viral ? 'Montage viral' : 'Montage vertical'); }
  });
  if (viral) fs.writeFileSync(sortie.replace(/\.mp4$/i, '.txt'), V.texteTikTok({ acc, m: moment, jeu, chaine }), 'utf8');
  prog(1, 'Terminé');
  return sortie;
}

module.exports = { nettoyerMots, fabriquer, fichierAss, groupes, RATIO_CAM, CAM_H, JEU_H };
