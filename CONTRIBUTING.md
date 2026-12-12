# Contributing to Spolia

Thanks for taking the time to contribute!

## Getting started

```bash
git clone https://github.com/lordmattstark/spolia.git
cd spolia
npm install
npm start
```

On Windows the external tools (yt-dlp, FFmpeg, TwitchDownloaderCLI, whisper.cpp and its model) are downloaded on first launch.
On Linux and macOS, install them yourself and make sure they are on your `PATH` (see the README), or point to them with the `NC_FFMPEG`, `NC_FFPROBE`, `NC_YTDLP`, `NC_TWITCHDL`, `NC_WHISPER` and `NC_MODELE` environment variables.

## Before opening a pull request

- Run `npm run check` (syntax check of every JavaScript file).
- Keep pull requests focused: one feature or fix per PR.
- Describe how you tested the change (VOD length, game, Windows version…).
- The code and UI are written in French. New code can be in French or English, but keep a file consistent with itself.

## Good first contributions

- English (and other languages) for the user interface.
- Kill feed detection for other games (Valorant, Apex, Fortnite…).
- Linux and macOS packaging.
- Better calibration of the CS2 kill feed detection on real VODs.

## Reporting bugs

Open an issue with the bug report template. Never paste personal tokens, keys or private links in an issue.
