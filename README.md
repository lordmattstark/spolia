<p align="center">
  <img src="build/icon.png" width="112" alt="Spolia logo">
</p>

<h1 align="center">Spolia</h1>

<p align="center">
  <b>Turn a Twitch VOD into ready-to-post vertical clips. Fully local, free and open source.</b><br>
  <i>Spolia</i> is Latin for “the spoils”: the best pieces taken home after the battle.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-7c5cff"></a>
  <img alt="Platform: Windows" src="https://img.shields.io/badge/platform-Windows%2010%2F11-2ed3c6">
  <img alt="Electron 44" src="https://img.shields.io/badge/electron-44-47848f">
  <a href="https://github.com/lordmattstark/spolia/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/lordmattstark/spolia/actions/workflows/ci.yml/badge.svg"></a>
</p>

<p align="center"><a href="README.fr.md">🇫🇷 Lire en français</a></p>

<p align="center">
  <img src="docs/screenshot-home.png" width="820" alt="Spolia home screen">
</p>

## What it does

Paste the link of a Twitch VOD (or pick a recording from your PC). Spolia scores every second of the stream, picks the best moments and renders them as 1080×1920 clips for TikTok, YouTube Shorts and Instagram Reels, with your facecam on top, the game below and burned-in subtitles.

No account, no upload, no subscription: everything runs on your computer.

## Features

- **Twitch VOD or local file** – works from a `twitch.tv/videos/…` link or any OBS recording (`mp4`, `mkv`, `mov`, `flv`, `ts`, `webm`).
- **Multi-signal highlight detection**
  - 🎤 **Audio peaks** – shouts and reactions, measured relative to the rest of the stream.
  - 💬 **Chat hype** – message bursts and hype words (`POG`, `KEKW`, `LUL`, `lmao`, `💀`, `no way`…).
  - 🔫 **CS2 kill feed** – reads your highlighted kills in the top-right kill feed.
  - ⛏️ **Minecraft server logs** – deaths, PvP kills, boss fights and advancements from `latest.log` / `*.log.gz`, synced to the stream start time.
- **Review before export** – preview every moment, nudge start and end by ±5 s, untick what you don't want.
- **Vertical layout editor** – drag a box over your facecam once; the setting is remembered.
- **Offline subtitles** – word-by-word captions generated locally with whisper.cpp.
- **Viral edit mode** (optional) – hook title, jump cuts on silences, zoom / shake / flash on kills, animated captions, progress bar, and a `.txt` with a ready-to-paste title, description and hashtags.
- **Automatic quality check** – every export is verified (resolution, audio, duration, size) and summarised in `verification.txt`.

## How it works

```
Twitch VOD / local file
        │
        ▼
  Low-res preview (480p) ──► audio loudness curve ─┐
  Chat replay (JSON) ──────► chat activity score ──┼──► moment scoring ──► top N moments
  CS2 kill feed / MC logs ─► game events ──────────┘
                                                            │
                                                            ▼
                     HD download of each moment ──► FFmpeg layout + whisper.cpp subtitles
                                                            │
                                                            ▼
                                         Videos/Spolia/<stream title>/clip-01-….mp4
```

| File | Role |
|---|---|
| `main.js` | Electron main process: window, IPC, analysis and export pipeline |
| `preload.js` | Safe bridge between the UI and the main process (`contextIsolation`, sandbox) |
| `app/` | User interface (HTML, CSS, vanilla JS) |
| `moteur/outils.js` | Downloads and runs the external tools |
| `moteur/analyse.js` | VOD download, audio / chat / kill-feed signals, moment detection |
| `moteur/minecraft.js` | Minecraft server log parser |
| `moteur/rendu.js` | Vertical render and subtitles |
| `moteur/viral.js` | Viral edit effects and post text |
| `moteur/verif.js` | Post-export quality check |

## Install

### From source

Requirements: [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/lordmattstark/spolia.git
cd spolia
npm install
npm start
```

On **Windows**, Spolia downloads its tools on first launch (about 400 MB, once), from their official release pages: yt-dlp, FFmpeg, TwitchDownloaderCLI, whisper.cpp and the `ggml-small-q5_1` model.

On **Linux / macOS** the tools are not downloaded automatically. Install `ffmpeg`, `yt-dlp`, `TwitchDownloaderCLI` and `whisper-cli` so they are on your `PATH`, or set their paths with environment variables:

| Variable | Tool |
|---|---|
| `NC_FFMPEG`, `NC_FFPROBE` | FFmpeg |
| `NC_YTDLP` | yt-dlp |
| `NC_TWITCHDL` | TwitchDownloaderCLI |
| `NC_WHISPER` | whisper.cpp CLI |
| `NC_MODELE` | whisper model file (`.bin`) |

### Build a Windows package

```bash
npm run build
```

The portable zip is written to `dist/`.

## Usage

1. Paste a Twitch VOD link, or click *choose a video on your PC*.
2. Pick the number of clips, the max duration and the game mode (CS2, Minecraft, other).
3. Wait for the analysis, then review the moments.
4. Place the facecam box and choose which part of the game to keep.
5. Click **Export**. Clips land in `Videos/Spolia/<stream title>/`.

> Twitch keeps VODs for 14 days (60 days for Turbo / Partners), so make your clips before they disappear.

## Language

The user interface is currently in **French**. An English UI is the first item on the roadmap, and contributions are very welcome.

## Roadmap

- [ ] English UI (i18n)
- [ ] Kill feed detection for more games (Valorant, Apex, Fortnite…)
- [ ] Automatic tool setup on Linux and macOS
- [ ] Signed Windows installer

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## Responsible use

Only clip streams you own or have permission to reuse, and respect Twitch's and each platform's terms of service.

## License

[MIT](LICENSE) © 2026 lordmattstark. Third-party tools keep their own licenses, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
