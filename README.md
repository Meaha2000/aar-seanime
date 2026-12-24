# Anime Akashic Records (AAR) — Seanime Plugin

Official semantic discovery, timestamped scene/lore finder, and watchlist-powered recommendation plugin for **Seanime** — built **100% on the official [`aarecords`](https://www.npmjs.com/package/aarecords) JavaScript SDK (`v0.1.1`)**.

## Features (`v0.8.2`)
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

## API Key Required
1. Sign up at **https://aarecords.tech/signup**
2. Copy your API key (`aar_live_...`) from **https://aarecords.tech/dashboard**
3. Open the **AAR** tray icon in Seanime → **Account** → paste your key and click **Connect**.

## Install in Seanime
1. Open **Seanime → Extensions → Add extension**
2. Paste this manifest URL:
   ```
   https://raw.githubusercontent.com/Meaha2000/aar-seanime/main/manifest.json
   ```

## Build from Source
```bash
npm install
npm run typecheck
npm run build
```
This bundles `src/plugin.ts` + the official `aarecords` npm package into the Goja-isolated `dist/plugin.js`.
