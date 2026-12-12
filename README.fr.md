<p align="center">
  <img src="build/icon.png" width="112" alt="Logo de Spolia">
</p>

<h1 align="center">Spolia</h1>

<p align="center">
  <b>Transforme une VOD Twitch en clips verticaux prêts à poster. 100 % local, gratuit et open source.</b><br>
  <i>Spolia</i> veut dire « le butin » en latin : les plus belles pièces rapportées après la bataille.
</p>

<p align="center"><a href="README.md">🇬🇧 Read in English</a></p>

<p align="center">
  <img src="docs/screenshot-home.png" width="820" alt="Écran d'accueil de Spolia">
</p>

## Ce que fait Spolia

Colle le lien d'une VOD Twitch (ou choisis un enregistrement sur ton PC). Spolia note chaque seconde du live, choisit les meilleurs moments et les monte en clips 1080×1920 pour TikTok, YouTube Shorts et Instagram Reels : facecam en haut, jeu en bas, sous-titres incrustés.

Pas de compte, pas d'envoi en ligne, pas d'abonnement : tout se passe sur ton ordinateur.

## Fonctions

- **VOD Twitch ou fichier du PC** (OBS : `mp4`, `mkv`, `mov`, `flv`, `ts`, `webm`).
- **Détection des meilleurs moments**
  - 🎤 **Son** : cris et réactions au micro.
  - 💬 **Chat** : rafales de messages et mots « hype » (`POG`, `KEKW`, `mdr`, `💀`…).
  - 🔫 **Fil des kills de CS2** : tes kills encadrés en rouge en haut à droite.
  - ⛏️ **Journaux d'un serveur Minecraft** : morts, PvP, boss et succès, recalés sur l'heure du live.
- **Vérification avant export** : revois chaque moment, ajuste début et fin de ±5 s, décoche ce que tu ne veux pas.
- **Mise en page verticale** : place le cadre sur ta facecam une seule fois, le réglage est gardé.
- **Sous-titres hors ligne** mot à mot avec whisper.cpp.
- **Montage viral** (option) : titre accroche, temps morts coupés, zoom / secousse / flash sur les kills, sous-titres animés, barre de progression et un `.txt` avec titre, description et hashtags.
- **Contrôle qualité automatique** après export (`verification.txt`).

## Installation

Il faut [Node.js](https://nodejs.org) 20 ou plus récent.

```bash
git clone https://github.com/lordmattstark/spolia.git
cd spolia
npm install
npm start
```

Sous **Windows**, les outils (yt-dlp, FFmpeg, TwitchDownloaderCLI, whisper.cpp et son modèle, environ 400 Mo) se téléchargent au premier lancement depuis leurs pages officielles. Sous **Linux / macOS**, installe-les toi-même (voir le [README anglais](README.md#install)).

Paquet Windows : `npm run build` (le zip portable arrive dans `dist/`).

## Utilisation

1. Colle le lien de la VOD ou choisis une vidéo du PC.
2. Choisis le nombre de clips, la durée maximum et le jeu.
3. Revois les moments trouvés.
4. Place le cadre de la facecam et la partie du jeu à garder.
5. Clique sur **Exporter** : les clips arrivent dans `Vidéos/Spolia/<titre du live>/`.

## Contribuer

Les issues et pull requests sont les bienvenues : lis [CONTRIBUTING.md](CONTRIBUTING.md). La traduction de l'interface en anglais est la priorité.

## Utilisation responsable

Ne fais des clips que de tes propres lives ou de contenus que tu as le droit de réutiliser.

## Licence

[MIT](LICENSE) © 2026 lordmattstark. Les outils tiers gardent leur propre licence : voir [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
