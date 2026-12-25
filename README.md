# Anime Akashic Records (AAR) — Seanime Plugin

Official semantic discovery, timestamped scene/lore finder, and watchlist-powered recommendation plugin for **Seanime** — built **100% on the official [`aarecords`](https://www.npmjs.com/package/aarecords) JavaScript SDK (`v0.1.1`)**.

## What's New in `v0.9.0`
- **Optional Local Offline AI Mode (`local-engine/`):**
  Run open-weight **`AAR-AnimeEmbed`** (`0.6B` / `4B`, `FP16` / `FP8`, Matryoshka `512 / 1024 / 2560`) and **`AAR-AnimeRerank`** (`0.6B` / `4B`, toggleable ON/OFF) completely offline on your own machine — zero API quota used!
- **Universal GPU Detection & Automatic CPU Fallback:**
  Detects **NVIDIA CUDA**, **AMD / Intel Windows DirectML** (auto-uses `float32` for exact Qwen3 stability), **AMD Linux ROCm**, **Apple Silicon MPS**, and **CPU**. Checks real GPU VRAM before loading and automatically falls back to CPU on insufficient VRAM, OOM, or `NaN`.
- **Self-Contained Setup & Full Server Control Inside the Plugin:**
  - **`Detect GPU`** & auto-discovery of `local-engine` directory
  - **`Auto-Setup Env & Model`** (reuses existing `.venv`/cached models and installs only what is missing via `bootstrap.py`)
  - **`Start / Stop Server`** (managed via `bootstrap.py serve` + graceful `POST /local/shutdown`)
  - **`Free VRAM (Unload)`**, **`Auto-Free VRAM When Idle`**, **`Reset AI Defaults`**, **`Download Model`** (`Embed` + optional `Rerank`)
  - **Embedded Qdrant (`qdrant-client`)** default with automatic lightweight fallback to **SQLite + FTS5**
- **Full AI Tuning Controls:**
  Model backend (`Auto / Neural / Instant Hash`), model size/precision/Matryoshka dim, rerank ON/OFF + size/precision/top-K, context/query limits (`pad_to_multiple_of=8` safe), batch size, hybrid fusion mode & dense/keyword weights.

## Core Features
- **Native `/search` Integration (`Normal | ✦ AAR Semantic | Scene Lookup`):**
  Searches by plot, vibe, or scene directly inside Seanime's `/search` page using live sidebar filters (`Anime`/`Manga`, `Score`, `Adult`). Preserves your last AAR results when navigating back from an entry — even when Seanime's native search returns `"Nothing to see"`.
- **Discover Bar (`For You | Semantic | Scene Lookup`):**
  Defaults to **`For You`** powered by your AniList ratings & dropped titles (`+ Positive` / `− Negative` seeds) with automatic fallback to **`Semantic`**. Automatically hides on `Schedule` and syncs scope between `Anime` and `Manga`.
- **Anime & Manga `AAR Recommendations`:**
  Dedicated 7-column transparent grids on both `/entry` (Anime only) and `/manga/entry` (Manga only) using `required_ids: ["anilist"]` so every card is clickable. Auto-load is **OFF by default** to protect your quota.
- **In-Anime & Current-Episode Search:**
  `Search in Anime (AAR)` modal + inline panel on anime pages, `Search This Episode (AAR)` context menus on episode cards/grids, and **`Ctrl/Cmd + Shift + A`** Command Palette with `Jump to Timestamp` seeking during playback.
- **Full Control Center Tray (`Account | Modules | Search | Seeds | Theme`):**
  Live API balance check, **`Primary Recommendations Source`** (`Both` | `AAR Only` | `Seanime Only`), instant show/hide toggles for every module/button/tab, vector weight presets (`Vibe-First`, `Vibe+Plot 6/4`, `Balanced`, `Plot-First`, `Craft`), themes, and accent colors.

## Install in Seanime
1. Open **Seanime → Extensions → Add extension**
2. Paste this manifest URL:
   ```text
   https://raw.githubusercontent.com/Meaha2000/aar-seanime/main/manifest.json
   ```
3. **Cloud Mode:** Sign up at **https://aarecords.tech/signup**, copy your API key (`aar_live_...`) from **https://aarecords.tech/dashboard**, and paste it under **AAR Control Center → Account**.
4. **Local Offline Mode (optional):** Switch **Engine Mode** to **`Local Offline`**, point **Local Engine Dir** to `local-engine/`, click **`Detect GPU`** → **`Auto-Setup Env & Model`** → **`Start Server`** → **`Sync AniList → Local`**. See [`local-engine/README.md`](local-engine/README.md) for details.

## Build from Source
```bash
npm install
npm run typecheck
npm run build
```
This bundles `src/plugin.ts` + the official `aarecords` npm package into the Goja-isolated `dist/plugin.js`.
