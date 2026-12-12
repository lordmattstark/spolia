# Third-party software

Spolia itself is released under the MIT License (see `LICENSE`).

## Bundled in this repository

| Component | Files | License |
|---|---|---|
| Bricolage Grotesque (font, by Mathieu Triay) | `app/fonts/*.woff2`, `moteur/Bricolage-Bold.ttf` | SIL Open Font License 1.1 |

## Downloaded at first launch (not included in this repository)

These tools are downloaded from their official release pages, on the user's machine, the first time Spolia starts on Windows. Each one keeps its own license.

| Tool | Used for | License |
|---|---|---|
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Downloading Twitch VODs | Unlicense |
| [FFmpeg](https://ffmpeg.org) ([BtbN builds](https://github.com/BtbN/FFmpeg-Builds)) | Decoding, cutting and encoding video | GPL (these builds) / LGPL |
| [TwitchDownloader](https://github.com/lay295/TwitchDownloader) | Downloading VOD chat | MIT |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | Offline speech-to-text for subtitles | MIT |
| [Whisper model `ggml-small-q5_1`](https://huggingface.co/ggerganov/whisper.cpp) | Speech recognition model | MIT |

## Runtime

| Component | License |
|---|---|
| [Electron](https://www.electronjs.org) | MIT |
