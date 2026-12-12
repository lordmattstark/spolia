# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.3.0] - 2026-12-12

First public, open source release.

### Added
- Minecraft mode: reads server logs (`latest.log`, `*.log.gz`) to find deaths, PvP kills, boss fights and advancements, synced to the VOD start time.
- Automatic quality check after export (`verification.txt`): 1080×1920, audio present, duration, file size.
- "Hype" chat words (`lmao`, `💀`, `no way`, …) count double in chat scoring.
- Viral edit mode: hook title, jump cuts on silences, zoom/shake/flash on kills, animated word-by-word subtitles, progress bar, ready-to-paste title/description/hashtags.
- Analysis from a Twitch VOD link or a local recording (OBS, …).
- Moment detection from audio peaks, chat activity and the CS2 kill feed.
- Vertical 1080×1920 render with facecam on top and gameplay below, offline subtitles with whisper.cpp.
