/**
 * Native Seanime-style HTML/CSS/JS Webviews (v0.6.0):
 *  - `overflow: hidden !important` on BOTH html & body (fixes trapped mouse-wheel scrolling!)
 *  - Transparent background on anime page (`background: transparent !important` with `color-scheme: dark`)
 *  - Exact 7-column desktop poster grid matching Seanime's native `Recommendations` row
 *  - Inline `Search Inside This Anime` (timestamped scenes + grounded lore AI) right on every anime page
 *
 * Security: API keys never enter these iframes. Only sanitized metadata & display strings
 * are synced over Seanime's authenticated `window.webview` bridge.
 */

const BASE_CSS = `
:root, html, body {
  color-scheme: dark;
  --bg: #070707;
  --panel: #0f0f13;
  --card: #121218;
  --card-hover: #181822;
  --border: rgba(255, 255, 255, 0.085);
  --accent: #6152df;
  --accent-hover: #6d5ee8;
  --accent-soft: rgba(97, 82, 223, 0.18);
  --accent-border: rgba(129, 140, 248, 0.42);
  --accent-text: #d4d9ff;
  --card-min: 150px;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  color: #f4f4f5;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
  overflow: hidden !important;
  overscroll-behavior: auto;
  height: auto !important;
  padding: 2px 0;
}
body.bg-solid { background-color: var(--bg) !important; }
body.bg-transparent, html.bg-transparent { background: transparent !important; background-color: transparent !important; }
button, input { font-family: inherit; }
.hidden { display: none !important; }

/* Native Seanime pill toggle bar */
.bar {
  display: flex; align-items: center; justify-content: space-between;
  gap: 10px; flex-wrap: wrap; padding: 2px 0 6px 0;
}
.seg {
  display: inline-flex; align-items: center; gap: 3px; padding: 3px;
  border-radius: 999px; background: rgba(255, 255, 255, 0.045);
  border: 1px solid var(--border); flex-wrap: wrap;
}
.seg button {
  border: none; background: transparent; color: #a1a1aa;
  font-size: 12.5px; font-weight: 500; padding: 6px 13px; border-radius: 999px;
  cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
  transition: background 140ms ease, color 140ms ease; white-space: nowrap;
}
.seg button:hover { color: #f4f4f5; }
.seg button.active {
  background: #22222b; color: #ffffff;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);
}
.seg button.active.aar { background: var(--accent); color: #ffffff; }

.right-meta { display: inline-flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.pill-meta {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 11.5px; font-weight: 500; color: #6ee7b7;
  background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(52, 211, 153, 0.24);
  padding: 4px 10px; border-radius: 999px; font-variant-numeric: tabular-nums;
  white-space: nowrap; cursor: pointer;
}
.pill-meta.warn { color: #fcd34d; background: rgba(245, 158, 11, 0.1); border-color: rgba(251, 191, 36, 0.26); }
.pill-meta.scope { color: var(--accent-text); background: var(--accent-soft); border-color: var(--accent-border); }

.panel {
  margin-top: 8px; padding: 14px; border-radius: 14px;
  background: rgba(15, 15, 20, 0.72); border: 1px solid var(--border);
}
.search-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.input-wrap {
  flex: 1 1 260px; display: flex; align-items: center; gap: 8px;
  background: rgba(7, 7, 10, 0.8); border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px; padding: 0 12px; height: 38px;
}
.input-wrap:focus-within { border-color: var(--accent-border); box-shadow: 0 0 0 2px var(--accent-soft); }
.input-wrap input {
  flex: 1; background: transparent; border: none; outline: none;
  color: #fafafa; font-size: 13px; min-width: 0;
}
.input-wrap input::placeholder { color: #71717a; }
.btn {
  height: 38px; padding: 0 15px; border-radius: 10px; border: 1px solid transparent;
  font-size: 12.5px; font-weight: 500; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  transition: background 140ms ease, border-color 140ms ease, opacity 140ms ease; white-space: nowrap;
}
.btn-primary { background: var(--accent); color: #ffffff; }
.btn-primary:hover { background: var(--accent-hover); }
.btn-ghost {
  background: rgba(255, 255, 255, 0.06); border-color: rgba(255, 255, 255, 0.11); color: #e4e4e7;
}
.btn-ghost:hover { background: rgba(255, 255, 255, 0.11); }
.btn-sm { height: 30px; padding: 0 11px; border-radius: 8px; font-size: 12px; }
.btn:disabled { opacity: 0.55; cursor: not-allowed; }

.filters { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 10px; }
.chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.chip {
  border: 1px solid rgba(255, 255, 255, 0.09); background: rgba(255, 255, 255, 0.035);
  color: #d4d4d8; font-size: 11.5px; padding: 4px 10px; border-radius: 999px; cursor: pointer;
}
.chip:hover { background: rgba(255, 255, 255, 0.09); color: #ffffff; }
.chip.on { background: var(--accent-soft); border-color: var(--accent-border); color: var(--accent-text); }

.seed-box { display: flex; flex-direction: column; gap: 7px; }
.seed-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.seed-label { font-size: 11px; font-weight: 600; color: #9ca3af; min-width: 68px; }
.seed-chip { font-size: 11px; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }
.seed-pos { background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(52, 211, 153, 0.28); color: #6ee7b7; }
.seed-neg { background: rgba(244, 63, 94, 0.12); border: 1px solid rgba(251, 113, 133, 0.28); color: #fda4af; }

.answer-box {
  margin-top: 12px; padding: 12px 14px; border-radius: 10px;
  background: rgba(18, 18, 24, 0.85); border: 1px solid var(--accent-border);
  font-size: 12.5px; line-height: 1.55; color: #e4e4e7; white-space: pre-wrap;
}
.answer-title { font-size: 10.5px; font-weight: 600; color: var(--accent-text); margin-bottom: 5px; }

.status-line {
  font-size: 12px; color: #a1a1aa; margin-top: 10px;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.status-line.err {
  color: #fca5a5; background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(248, 113, 113, 0.25); padding: 8px 12px; border-radius: 9px;
}

/* Match Seanime's exact 7-column poster grid on desktop */
.grid {
  margin-top: 14px; display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 16px;
}
@media (min-width: 1024px) {
  .grid.grid-7 { grid-template-columns: repeat(7, minmax(0, 1fr)); }
}
body.compact .grid.grid-7 { grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 12px; }

.card { cursor: pointer; display: flex; flex-direction: column; gap: 7px; min-width: 0; color: inherit; }
.card.disabled { cursor: default; opacity: 0.72; }
.poster-wrap {
  position: relative; width: 100%; aspect-ratio: 2 / 3;
  border-radius: 10px; overflow: hidden; background: rgba(18, 18, 24, 0.9);
  border: 1px solid var(--border); transition: transform 150ms ease, border-color 150ms ease;
}
.card:not(.disabled):hover .poster-wrap { transform: translateY(-2px); border-color: var(--accent-border); }
.poster-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
.poster-fallback {
  width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
  font-size: 24px; font-weight: 600; color: #52525b;
}
.match-badge {
  position: absolute; top: 7px; right: 7px; font-size: 10.5px; font-weight: 600;
  padding: 2px 7px; border-radius: 999px; background: rgba(7, 7, 10, 0.85);
  border: 1px solid var(--accent-border); color: var(--accent-text); font-variant-numeric: tabular-nums;
}
.card-title {
  font-size: 13px; font-weight: 500; line-height: 1.32; color: #f4f4f5;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.card-sub {
  font-size: 11px; color: #a1a1aa; font-variant-numeric: tabular-nums;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}

.scene-grid {
  margin-top: 12px; display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px;
}
.scene-card {
  padding: 12px; border-radius: 10px; background: rgba(18, 18, 24, 0.82);
  border: 1px solid var(--border); cursor: pointer;
  display: flex; flex-direction: column; gap: 5px;
}
.scene-card:hover { border-color: var(--accent-border); }
.scene-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.scene-ep {
  font-size: 10.5px; color: #d4d4d8; background: rgba(255, 255, 255, 0.08);
  padding: 2px 7px; border-radius: 999px; white-space: nowrap;
}
.scene-ts {
  font-size: 11px; color: var(--accent-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums;
}
.scene-desc {
  font-size: 11.5px; color: #a1a1aa; line-height: 1.45;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}

.section-wrap { padding: 14px 0 8px 0; }
.section-head {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; flex-wrap: wrap; margin-bottom: 12px;
}
.section-title {
  display: inline-flex; align-items: center; gap: 9px;
  font-size: 20px; font-weight: 700; letter-spacing: -0.02em; color: #fafafa;
}
.section-title .tag {
  font-size: 10.5px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
  background: var(--accent-soft); border: 1px solid var(--accent-border); color: var(--accent-text);
}
.section-actions { display: flex; align-items: center; gap: 6px; }
.empty-row {
  padding: 13px 15px; border-radius: 11px;
  background: rgba(255, 255, 255, 0.035); border: 1px solid var(--border);
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; flex-wrap: wrap; font-size: 12.5px; color: #a1a1aa;
}
.skeleton-grid {
  display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 16px;
}
.skel {
  aspect-ratio: 2 / 3; border-radius: 10px;
  background: linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.04) 75%);
  background-size: 200% 100%; animation: pulse 1.3s ease-in-out infinite;
}
@keyframes pulse { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
`;

const THEME_APPLY_JS = `
function applyTheme(theme) {
  if (!theme) return;
  var r = document.documentElement.style;
  if (theme.bg) r.setProperty("--bg", theme.bg);
  if (theme.panel) r.setProperty("--panel", theme.panel);
  if (theme.card) r.setProperty("--card", theme.card);
  if (theme.cardHover) r.setProperty("--card-hover", theme.cardHover);
  if (theme.accent) r.setProperty("--accent", theme.accent);
  if (theme.accentHover) r.setProperty("--accent-hover", theme.accentHover);
  if (theme.accentSoft) r.setProperty("--accent-soft", theme.accentSoft);
  if (theme.accentBorder) r.setProperty("--accent-border", theme.accentBorder);
  if (theme.accentText) r.setProperty("--accent-text", theme.accentText);
  if (theme.compact) document.body.classList.add("compact");
  else document.body.classList.remove("compact");
}
`;

export function buildDiscoverWebviewHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="bg-transparent">
<head>
<meta charset="utf-8" />
<meta name="color-scheme" content="dark" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${BASE_CSS}</style>
</head>
<body class="bg-transparent">
  <div class="bar">
    <div class="seg" role="tablist">
      <button id="mode-foryou" class="active aar" type="button">For You</button>
      <button id="mode-semantic" type="button">Semantic</button>
      <button id="mode-scenes" type="button">Scene Lookup</button>
    </div>
    <div class="right-meta">
      <span id="scope-pill" class="pill-meta scope">Anime only</span>
      <span id="status-pill" class="pill-meta warn">Key Required</span>
    </div>
  </div>

  <div id="panel" class="panel hidden">
    <div id="search-controls">
      <div class="search-row">
        <div class="input-wrap">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#71717a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input id="q" type="text" placeholder="Describe a plot, vibe, or forgotten anime..." />
        </div>
        <button id="run-btn" class="btn btn-primary" type="button">Search</button>
      </div>
      <div class="filters">
        <div class="chips" id="toggles">
          <button id="tog-local" class="chip" type="button">Local only</button>
          <button id="tog-nsfw" class="chip" type="button">+18</button>
        </div>
        <div class="chips" id="examples"></div>
      </div>
    </div>

    <div id="foryou-controls" class="hidden">
      <div class="search-row" style="justify-content: space-between; margin-bottom: 10px;">
        <div style="display:flex; flex-direction:column; gap:2px;">
          <div style="font-size:13.5px; font-weight:600; color:#fafafa;">Watchlist Seed Recommendations</div>
          <div style="font-size:11.5px; color:#9ca3af;">Uses your AniList high-rated (+) and dropped/low-rated (−) titles with AAR semantic weights.</div>
        </div>
        <button id="foryou-btn" class="btn btn-primary btn-sm" type="button">Generate For You</button>
      </div>
      <div id="seed-display" class="seed-box"></div>
    </div>

    <div id="msg" class="status-line hidden"></div>
    <div id="answer-wrap"></div>
    <div id="results"></div>
  </div>

<script>
(function () {
  ${THEME_APPLY_JS}
  var state = {
    mode: "foryou", hasKey: false, badge: "Key Required", scope: "anime",
    localCount: 0, localOnly: false, nsfw: false, showMatchBadge: true,
    loading: false,
    // Isolated per-mode state so errors/results from For You NEVER leak onto Semantic or Scene Lookup!
    modeData: {
      foryou: { error: "", status: "", answer: "", results: [] },
      semantic: { error: "", status: "", answer: "", results: [] },
      scenes: { error: "", status: "", answer: "", results: [] }
    },
    positiveSeeds: [], negativeSeeds: [], excludedCount: 0, theme: null,
    tabs: { foryou: true, scenes: true, semantic: true }
  };
  var SCOPE_LABELS = { anime: "Anime only", manga: "Manga only", light_novel: "Light Novels", all: "All media" };
  var SEARCH_EX = ["Girl wakes up in walled town with halo and gray wings", "Time travel thriller saving friends", "Lazy magic teacher is overpowered assassin"];
  var SCENE_EX = ["Alchemists receive immortality elixir on a ship in 1711", "Onizuka talks about breaking a wall separating parents"];

  function esc(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function safeUrl(u) { return typeof u === "string" && /^https?:\\/\\//i.test(u) ? u : ""; }
  function pct(v) { if (typeof v !== "number" || !isFinite(v)) return ""; return (v > 1 ? Math.min(100, Math.round(v)) : Math.round(Math.max(0, Math.min(1, v)) * 100)) + "%"; }

  var btnSemantic = document.getElementById("mode-semantic");
  var btnScenes = document.getElementById("mode-scenes");
  var btnForYou = document.getElementById("mode-foryou");
  var scopePill = document.getElementById("scope-pill");
  var pill = document.getElementById("status-pill");
  var panel = document.getElementById("panel");
  var searchControls = document.getElementById("search-controls");
  var foryouControls = document.getElementById("foryou-controls");
  var foryouBtn = document.getElementById("foryou-btn");
  var seedDisplay = document.getElementById("seed-display");
  var input = document.getElementById("q");
  var runBtn = document.getElementById("run-btn");
  var togLocal = document.getElementById("tog-local");
  var togNsfw = document.getElementById("tog-nsfw");
  var examplesEl = document.getElementById("examples");
  var msgEl = document.getElementById("msg");
  var answerWrap = document.getElementById("answer-wrap");
  var resultsEl = document.getElementById("results");

  function renderCards(list) {
    return '<div class="grid grid-7">' + list.map(function (item) {
      var title = item.title || item.title_english || item.title_romaji || "Untitled";
      var year = item.release_year || item.year || "";
      var fmt = String(item.format || item.type || "").toUpperCase();
      var sc = typeof item.score === "number" && item.score > 1 ? "★ " + item.score.toFixed(1) : "";
      var sub = [fmt, year, sc].filter(Boolean).join(" · ");
      var match = state.showMatchBadge ? pct(item.final_score != null ? item.final_score : (item.rerank_score != null ? item.rerank_score : item.score)) : "";
      var img = safeUrl(item.image_url);
      var aid = Number(item.anilist_id || 0);
      return '<div class="card' + (aid > 0 ? '' : ' disabled') + '" data-aid="' + (aid > 0 ? aid : "") + '">' +
        '<div class="poster-wrap">' + (img ? '<img src="' + esc(img) + '" alt="' + esc(title) + '" loading="lazy" />' : '<div class="poster-fallback">' + esc(title.slice(0, 1).toUpperCase()) + '</div>') + (match ? '<span class="match-badge">' + esc(match) + '</span>' : '') + '</div>' +
        '<div class="card-title">' + esc(title) + '</div>' + (sub ? '<div class="card-sub">' + esc(sub) + '</div>' : '') + '</div>';
    }).join("") + '</div>';
  }

  function getModeBucket(m) {
    if (!state.modeData) state.modeData = { foryou: { error: "", status: "", answer: "", results: [] }, semantic: { error: "", status: "", answer: "", results: [] }, scenes: { error: "", status: "", answer: "", results: [] } };
    if (!state.modeData[m]) state.modeData[m] = { error: "", status: "", answer: "", results: [] };
    return state.modeData[m];
  }

  function render() {
    applyTheme(state.theme);
    var tabs = state.tabs || { foryou: true, scenes: true, semantic: true };
    btnForYou.className = (tabs.foryou === false ? "hidden" : (state.mode === "foryou" ? "active aar" : ""));
    btnSemantic.className = (tabs.semantic === false ? "hidden" : (state.mode === "semantic" ? "active aar" : ""));
    btnScenes.className = (tabs.scenes === false ? "hidden" : (state.mode === "scenes" ? "active aar" : ""));
    if ((state.mode === "foryou" && tabs.foryou === false) || (state.mode === "semantic" && tabs.semantic === false) || (state.mode === "scenes" && tabs.scenes === false)) {
      if (tabs.semantic !== false) state.mode = "semantic";
      else if (tabs.scenes !== false) state.mode = "scenes";
      else if (tabs.foryou !== false) state.mode = "foryou";
    }
    scopePill.textContent = SCOPE_LABELS[state.scope] || "Anime only";
    pill.textContent = state.hasKey ? state.badge : "Connect key";
    pill.className = "pill-meta" + (state.hasKey ? "" : " warn");

    var active = state.mode;
    var bucket = getModeBucket(active);
    panel.classList.remove("hidden");

    if (active === "foryou") {
      searchControls.classList.add("hidden");
      foryouControls.classList.remove("hidden");
      foryouBtn.disabled = !!state.loading;
      foryouBtn.textContent = state.loading ? "Computing..." : "Refresh For You";
      var pos = Array.isArray(state.positiveSeeds) ? state.positiveSeeds : [];
      var neg = Array.isArray(state.negativeSeeds) ? state.negativeSeeds : [];
      var html = "";
      if (pos.length > 0) html += '<div class="seed-row"><span class="seed-label">+ Positive</span>' + pos.map(function (s) { return '<span class="seed-chip seed-pos">' + esc(s.title) + (s.score ? ' · ' + esc(s.score) : '') + '</span>'; }).join("") + '</div>';
      if (neg.length > 0) html += '<div class="seed-row"><span class="seed-label">− Negative</span>' + neg.map(function (s) { return '<span class="seed-chip seed-neg">' + esc(s.title) + (s.label ? ' · ' + esc(s.label) : '') + '</span>'; }).join("") + '</div>';
      if (!pos.length && !neg.length) html = '<div style="font-size:11.5px; color:#71717a;">Click "Refresh For You" to read your AniList ratings & dropped titles.</div>';
      else if (state.excludedCount > 0) html += '<div style="font-size:11px; color:#71717a;">Excluding ' + esc(state.excludedCount) + ' watched / watching / dropped title(s).</div>';
      seedDisplay.innerHTML = html;
    } else {
      searchControls.classList.remove("hidden");
      foryouControls.classList.add("hidden");
      input.placeholder = active === "scenes" ? "Describe a scene across 834k+ indexed scenes..." : "Describe a plot or vibe (" + (SCOPE_LABELS[state.scope] || "Anime only") + ")...";
      runBtn.textContent = state.loading ? "Searching..." : active === "scenes" ? "Find Scenes" : "Semantic Search";
      runBtn.disabled = !!state.loading;
      if (active === "scenes") { togLocal.classList.add("hidden"); togNsfw.classList.add("hidden"); }
      else {
        togLocal.classList.remove("hidden"); togNsfw.classList.remove("hidden");
        togLocal.textContent = state.localCount > 0 ? "Local (" + state.localCount + ")" : "Local only";
        togLocal.className = "chip" + (state.localOnly ? " on" : "");
        togNsfw.className = "chip" + (state.nsfw ? " on" : "");
      }
      var exList = active === "scenes" ? SCENE_EX : SEARCH_EX;
      examplesEl.innerHTML = exList.map(function (t) { return '<button class="chip" type="button" data-ex="' + esc(t) + '">' + esc(t) + '</button>'; }).join("");
      Array.prototype.forEach.call(examplesEl.querySelectorAll("[data-ex]"), function (b) { b.onclick = function () { input.value = b.getAttribute("data-ex") || ""; triggerSearch(); }; });
    }

    if (bucket.error) { msgEl.className = "status-line err"; msgEl.textContent = bucket.error; }
    else if (bucket.status) { msgEl.className = "status-line"; msgEl.textContent = bucket.status; }
    else { msgEl.className = "status-line hidden"; }

    answerWrap.innerHTML = bucket.answer && active === "semantic" ? '<div class="answer-box"><div class="answer-title">Grounded AI Answer</div>' + esc(bucket.answer) + '</div>' : "";

    if (state.loading) { resultsEl.innerHTML = '<div class="skeleton-grid"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>'; return; }
    var list = Array.isArray(bucket.results) ? bucket.results : [];
    if (list.length === 0) { resultsEl.innerHTML = ""; return; }

    if (active === "scenes") {
      resultsEl.innerHTML = '<div class="scene-grid">' + list.map(function (s) {
        var title = s.title || s.title_english || "Unknown Anime";
        var ep = s.episode_number != null ? s.episode_number : (s.episode != null ? s.episode : "?");
        var sc = s.scene_number != null ? s.scene_number : s.scene;
        var ts = s.timestamp_range || "";
        var summ = s.summary || s.raw_summary || "";
        var aid = Number(s.anilist_id || 0);
        return '<div class="scene-card" data-aid="' + (aid > 0 ? aid : "") + '"><div class="scene-top"><div class="card-title">' + esc(title) + '</div><span class="scene-ep">Ep ' + esc(ep) + (sc ? ' · Sc ' + esc(sc) : '') + '</span></div>' + (ts ? '<div class="scene-ts">' + esc(ts) + '</div>' : '') + (summ ? '<div class="scene-desc">' + esc(summ) + '</div>' : '') + '</div>';
      }).join("") + '</div>';
    } else {
      resultsEl.innerHTML = renderCards(list);
    }
    Array.prototype.forEach.call(resultsEl.querySelectorAll("[data-aid]"), function (el) {
      var aid = el.getAttribute("data-aid");
      if (aid) el.onclick = function () { window.webview.send("open-entry", { id: aid }); };
    });
  }

  function triggerSearch() {
    var active = state.mode;
    var bucket = getModeBucket(active);
    var q = (input.value || "").trim();
    if (!q) { bucket.error = active === "scenes" ? "Describe a scene to locate." : "Enter a query."; bucket.status = ""; render(); return; }
    if (!state.hasKey) { window.webview.send("open-settings", { tab: "account" }); return; }
    bucket.error = ""; bucket.status = ""; bucket.answer = ""; state.loading = true; render();
    window.webview.send("run-discover", { mode: active, query: q, localOnly: state.localOnly, nsfw: state.nsfw });
  }
  function triggerForYou() {
    if (!state.hasKey) { window.webview.send("open-settings", { tab: "account" }); return; }
    var bucket = getModeBucket("foryou");
    bucket.error = ""; bucket.status = ""; bucket.answer = ""; state.loading = true; render();
    window.webview.send("run-foryou", {});
  }

  btnSemantic.onclick = function () { state.mode = "semantic"; getModeBucket("semantic").error = ""; render(); setTimeout(function () { input.focus(); }, 20); };
  btnScenes.onclick = function () { state.mode = "scenes"; getModeBucket("scenes").error = ""; render(); setTimeout(function () { input.focus(); }, 20); };
  btnForYou.onclick = function () { state.mode = "foryou"; getModeBucket("foryou").error = ""; render(); };
  scopePill.onclick = function () { window.webview.send("open-settings", { tab: "search" }); };
  pill.onclick = function () { window.webview.send("open-settings", { tab: "account" }); };
  runBtn.onclick = triggerSearch;
  foryouBtn.onclick = triggerForYou;
  input.onkeydown = function (e) { if (e.key === "Enter") triggerSearch(); };
  togLocal.onclick = function () { state.localOnly = !state.localOnly; render(); };
  togNsfw.onclick = function () { state.nsfw = !state.nsfw; render(); };

  if (window.webview) {
    window.webview.on("discover-state", function (next) {
      if (!next || typeof next !== "object") return;
      var targetMode = next.resultMode || next.mode || state.mode;
      if (next.fallbackToMode) {
        state.mode = next.fallbackToMode;
        getModeBucket("foryou").error = "";
        getModeBucket("foryou").status = "";
      }
      if (next.resultMode) {
        var b = getModeBucket(next.resultMode);
        if (next.error !== undefined) b.error = next.error;
        if (next.status !== undefined) b.status = next.status;
        if (next.answer !== undefined) b.answer = next.answer;
        if (next.results !== undefined) b.results = next.results;
      }
      for (var k in next) {
        if (!Object.prototype.hasOwnProperty.call(next, k)) continue;
        if (k === "error" || k === "status" || k === "answer" || k === "results" || k === "resultMode" || k === "fallbackToMode") continue;
        state[k] = next[k];
      }
      render();
    });
    window.webview.send("discover-ready", {});
  }
  render();
})();
</script>
</body>
</html>`;
}

export function buildAnimeRecsWebviewHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="bg-transparent">
<head>
<meta charset="utf-8" />
<meta name="color-scheme" content="dark" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${BASE_CSS}</style>
</head>
<body class="bg-transparent">
  <div id="root" class="section-wrap">
    <div class="section-head">
      <div class="section-title">
        <span>AAR Recommendations</span>
        <span id="scope-tag" class="tag">Anime</span>
      </div>
      <div class="section-actions">
        <button id="toggle-search-btn" class="btn btn-ghost btn-sm" type="button">Search Inside Anime</button>
        <button id="refresh-btn" class="btn btn-ghost btn-sm" type="button">Load</button>
      </div>
    </div>

    <div id="in-anime-panel" class="panel hidden" style="margin-bottom: 14px;">
      <div class="search-row">
        <div class="input-wrap">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#71717a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input id="ia-q" type="text" placeholder="Search scenes or ask lore inside this anime..." />
        </div>
        <button id="ia-lore-btn" class="btn btn-ghost btn-sm" type="button" style="height:38px;">Ask Lore</button>
        <button id="ia-find-btn" class="btn btn-primary btn-sm" type="button" style="height:38px;">Find Scenes</button>
      </div>
      <div id="ia-msg" class="status-line hidden"></div>
      <div id="ia-answer"></div>
      <div id="ia-scenes"></div>
    </div>

    <div id="content"></div>
  </div>

<script>
(function () {
  ${THEME_APPLY_JS}
  var state = {
    mediaId: 0, kind: "anime", title: "", hasKey: false, autoLoad: false, scope: "anime",
    showMatchBadge: true, showSearchButton: true, loaded: false, loading: false, error: "", items: [], theme: null,
    showInAnimeSearch: false, iaLoading: false, iaError: "", iaAnswer: "", iaScenes: []
  };
  var SCOPE_TAG = { anime: "Anime", manga: "Manga", light_novel: "LN", all: "All" };

  function esc(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function safeUrl(u) { return typeof u === "string" && /^https?:\\/\\//i.test(u) ? u : ""; }
  function pct(v) { if (typeof v !== "number" || !isFinite(v)) return ""; return (v > 1 ? Math.min(100, Math.round(v)) : Math.round(Math.max(0, Math.min(1, v)) * 100)) + "%"; }

  var content = document.getElementById("content");
  var scopeTag = document.getElementById("scope-tag");
  var refreshBtn = document.getElementById("refresh-btn");
  var toggleSearchBtn = document.getElementById("toggle-search-btn");
  var iaPanel = document.getElementById("in-anime-panel");
  var iaInput = document.getElementById("ia-q");
  var iaFindBtn = document.getElementById("ia-find-btn");
  var iaLoreBtn = document.getElementById("ia-lore-btn");
  var iaMsg = document.getElementById("ia-msg");
  var iaAnswer = document.getElementById("ia-answer");
  var iaScenes = document.getElementById("ia-scenes");

  function render() {
    applyTheme(state.theme);
    scopeTag.textContent = SCOPE_TAG[state.scope] || "Anime";
    refreshBtn.disabled = !!state.loading || !state.mediaId;
    refreshBtn.textContent = state.loading ? "Loading..." : state.loaded ? "Refresh" : "Load";
    var canShowSearchBtn = state.kind !== "manga" && state.showSearchButton !== false;
    if (canShowSearchBtn) {
      toggleSearchBtn.classList.remove("hidden");
      toggleSearchBtn.textContent = state.showInAnimeSearch ? "Hide Search" : "Search Inside Anime";
    } else {
      toggleSearchBtn.classList.add("hidden");
      state.showInAnimeSearch = false;
    }

    if (state.showInAnimeSearch) {
      iaPanel.classList.remove("hidden");
      iaFindBtn.disabled = !!state.iaLoading;
      iaLoreBtn.disabled = !!state.iaLoading;
      if (state.iaError) { iaMsg.className = "status-line err"; iaMsg.textContent = state.iaError; }
      else if (state.iaLoading) { iaMsg.className = "status-line"; iaMsg.textContent = "Searching inside this anime..."; }
      else { iaMsg.className = "status-line hidden"; }
      iaAnswer.innerHTML = state.iaAnswer ? '<div class="answer-box"><div class="answer-title">Grounded Lore Answer</div>' + esc(state.iaAnswer) + '</div>' : "";
      var scs = Array.isArray(state.iaScenes) ? state.iaScenes : [];
      iaScenes.innerHTML = scs.length ? '<div class="scene-grid">' + scs.map(function (s) {
        var ep = s.episode_number != null ? s.episode_number : (s.episode != null ? s.episode : "?");
        var sc = s.scene_number != null ? s.scene_number : s.scene;
        return '<div class="scene-card">' +
          '<div class="scene-top"><span class="card-title">' + esc(s.title || state.title || "Scene") + '</span><span class="scene-ep">Ep ' + esc(ep) + (sc ? ' · Sc ' + esc(sc) : '') + '</span></div>' +
          (s.timestamp_range ? '<div class="scene-ts">' + esc(s.timestamp_range) + '</div>' : '') +
          (s.summary ? '<div class="scene-desc">' + esc(s.summary) + '</div>' : '') +
        '</div>';
      }).join("") + '</div>' : "";
    } else {
      iaPanel.classList.add("hidden");
    }

    if (!state.hasKey) {
      content.innerHTML = '<div class="empty-row"><span>Connect your AAR API key in the tray icon to load semantic recommendations.</span><button id="connect-btn" class="btn btn-primary btn-sm" type="button">Connect Key</button></div>';
      var cb = document.getElementById("connect-btn");
      if (cb) cb.onclick = function () { window.webview.send("open-settings", { tab: "account" }); };
      return;
    }

    if (state.loading) {
      content.innerHTML = '<div class="skeleton-grid"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
      return;
    }

    if (state.error) {
      content.innerHTML = '<div class="status-line err"><span>' + esc(state.error) + '</span><button id="retry-btn" class="btn btn-ghost btn-sm" type="button">Retry</button></div>';
      var rb = document.getElementById("retry-btn");
      if (rb) rb.onclick = function () { window.webview.send("load-recs", { force: true }); };
      return;
    }

    if (!state.loaded) {
      var hintTxt = state.autoLoad
        ? "Loads automatically when you scroll here (or click Load now)."
        : "Auto-load is OFF to protect your quota. Click Load Recommendations when ready.";
      content.innerHTML = '<div class="empty-row"><span>' + hintTxt + '</span><button id="load-now-btn" class="btn btn-primary btn-sm" type="button">Load Recommendations</button></div>';
      var lb = document.getElementById("load-now-btn");
      if (lb) lb.onclick = function () { window.webview.send("load-recs", { force: true }); };
      return;
    }

    var items = Array.isArray(state.items) ? state.items : [];
    if (items.length === 0) {
      content.innerHTML = '<div class="empty-row"><span>No semantic recommendations returned for this anime yet.</span></div>';
      return;
    }

    content.innerHTML = '<div class="grid grid-7">' + items.map(function (item) {
      var title = item.title || item.title_english || "Untitled";
      var year = item.release_year || item.year || "";
      var fmt = String(item.format || item.type || "").toUpperCase();
      var sub = [fmt, year].filter(Boolean).join(" · ");
      var match = state.showMatchBadge ? pct(item.final_score != null ? item.final_score : item.score) : "";
      var img = safeUrl(item.image_url);
      var aid = Number(item.anilist_id || 0);
      var tip = Array.isArray(item.shared_tags) && item.shared_tags.length ? ' title="' + esc("Shared: " + item.shared_tags.slice(0, 5).join(", ")) + '"' : "";
      return '<div class="card' + (aid > 0 ? '' : ' disabled') + '" data-aid="' + (aid > 0 ? aid : "") + '"' + tip + '>' +
        '<div class="poster-wrap">' + (img ? '<img src="' + esc(img) + '" alt="' + esc(title) + '" loading="lazy" />' : '<div class="poster-fallback">' + esc(title.slice(0, 1).toUpperCase()) + '</div>') + (match ? '<span class="match-badge">' + esc(match) + '</span>' : '') + '</div>' +
        '<div class="card-title">' + esc(title) + '</div>' + (sub ? '<div class="card-sub">' + esc(sub) + '</div>' : '') + '</div>';
    }).join("") + '</div>';

    Array.prototype.forEach.call(content.querySelectorAll("[data-aid]"), function (el) {
      var aid = el.getAttribute("data-aid");
      if (aid) el.onclick = function () { window.webview.send("open-entry", { id: aid }); };
    });
  }

  function runInAnime(kind) {
    var q = (iaInput.value || "").trim();
    if (!q) { state.iaError = "Enter a scene or question to search inside this anime."; render(); return; }
    if (!state.hasKey) { window.webview.send("open-settings", { tab: "account" }); return; }
    state.iaError = ""; state.iaAnswer = ""; state.iaLoading = true; render();
    window.webview.send("in-anime-search", { kind: kind, query: q });
  }

  refreshBtn.onclick = function () { window.webview.send("load-recs", { force: true }); };
  toggleSearchBtn.onclick = function () {
    state.showInAnimeSearch = !state.showInAnimeSearch;
    render();
    if (state.showInAnimeSearch) setTimeout(function () { iaInput.focus(); }, 20);
  };
  iaFindBtn.onclick = function () { runInAnime("scenes"); };
  iaLoreBtn.onclick = function () { runInAnime("lore"); };
  iaInput.onkeydown = function (e) { if (e.key === "Enter") runInAnime("scenes"); };

  if (window.webview) {
    window.webview.on("recs-state", function (next) {
      if (!next || typeof next !== "object") return;
      for (var k in next) { if (Object.prototype.hasOwnProperty.call(next, k)) state[k] = next[k]; }
      render();
    });
    window.webview.send("recs-ready", {});
  }
  render();
})();
</script>
</body>
</html>`;
}
