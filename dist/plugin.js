function init() {
  $ui.register(function (ctx) {
var __AAR_PLUGIN__ = (() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      if (__hasOwnProp.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b)) {
        if (__propIsEnum.call(b, prop))
          __defNormalProp(a, prop, b[prop]);
      }
    return a;
  };
  var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
  var __objRest = (source, exclude) => {
    var target = {};
    for (var prop in source)
      if (__hasOwnProp.call(source, prop) && exclude.indexOf(prop) < 0)
        target[prop] = source[prop];
    if (source != null && __getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(source)) {
        if (exclude.indexOf(prop) < 0 && __propIsEnum.call(source, prop))
          target[prop] = source[prop];
      }
    return target;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __async = (__this, __arguments, generator) => {
    return new Promise((resolve, reject) => {
      var fulfilled = (value) => {
        try {
          step(generator.next(value));
        } catch (e) {
          reject(e);
        }
      };
      var rejected = (value) => {
        try {
          step(generator.throw(value));
        } catch (e) {
          reject(e);
        }
      };
      var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
      step((generator = generator.apply(__this, __arguments)).next());
    });
  };

  // src/plugin.ts
  var plugin_exports = {};
  __export(plugin_exports, {
    init: () => init,
    registerUI: () => registerUI
  });

  // aar-node-fs:node_modules\aarecords\dist\index.js
  var AARError = class extends Error {
    constructor(message, { statusCode = null, payload = null, headers = {} } = {}) {
      super(message);
      this.name = "AARError";
      this.statusCode = statusCode;
      this.payload = payload;
      this.headers = headers;
    }
  };
  var AARAuthError = class extends AARError {
    constructor(message, opts) {
      super(message, opts);
      this.name = "AARAuthError";
    }
  };
  var AARForbiddenError = class extends AARError {
    constructor(message, opts) {
      super(message, opts);
      this.name = "AARForbiddenError";
    }
  };
  var AARNotFoundError = class extends AARError {
    constructor(message, opts) {
      super(message, opts);
      this.name = "AARNotFoundError";
    }
  };
  var AARValidationError = class extends AARError {
    constructor(message, opts) {
      super(message, opts);
      this.name = "AARValidationError";
    }
  };
  var AARRateLimitError = class extends AARError {
    constructor(message, opts = {}) {
      super(message, opts);
      this.name = "AARRateLimitError";
      const hdrs = opts.headers || {};
      const retryAfter = hdrs["retry-after"] || hdrs["Retry-After"];
      this.retryAfter = retryAfter ? Number(retryAfter) : null;
      this.rateLimit = Object.fromEntries(
        Object.entries(hdrs).filter(([k]) => k.toLowerCase().startsWith("x-ratelimit-"))
      );
    }
  };
  function throwForStatus(statusCode, payload, headers = {}) {
    if (statusCode >= 200 && statusCode < 300) return;
    const msg = (payload && typeof payload === "object" ? payload.detail || payload.error || payload.message : payload) || `HTTP ${statusCode}`;
    const opts = { statusCode, payload, headers };
    if (statusCode === 401) throw new AARAuthError(String(msg), opts);
    if (statusCode === 403) throw new AARForbiddenError(String(msg), opts);
    if (statusCode === 404) throw new AARNotFoundError(String(msg), opts);
    if (statusCode === 400 || statusCode === 422) throw new AARValidationError(String(msg), opts);
    if (statusCode === 429) throw new AARRateLimitError(String(msg), opts);
    throw new AARError(String(msg), opts);
  }
  var DEFAULT_BASE_URL = "https://api.aarecords.tech";
  function cleanParams(params = {}) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v === void 0 || v === null) continue;
      if (Array.isArray(v)) {
        sp.set(k, v.join(","));
      } else if (typeof v === "boolean") {
        sp.set(k, v ? "true" : "false");
      } else {
        sp.set(k, String(v));
      }
    }
    return sp.toString();
  }
  function cleanBody(body = {}) {
    const out = {};
    for (const [k, v] of Object.entries(body)) {
      if (v !== void 0 && v !== null) out[k] = v;
    }
    return out;
  }
  var AARClient = class {
    /**
     * @param {object} [options]
     * @param {string} [options.apiKey]
     * @param {string} [options.baseUrl]
     * @param {number} [options.timeoutMs]
     * @param {typeof fetch} [options.fetch]
     */
    constructor(options = {}) {
      var _a, _b;
      const envKey = typeof process !== "undefined" && process.env ? process.env.AAR_API_KEY || "" : "";
      this.apiKey = String((_a = options.apiKey) != null ? _a : envKey).trim();
      this.baseUrl = String(options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
      this.timeoutMs = (_b = options.timeoutMs) != null ? _b : 3e4;
      this.maxRetries = Math.max(0, Number(options.maxRetries || 0));
      this.retryBackoffMs = Number(options.retryBackoffMs || 500);
      this.defaultHeaders = __spreadValues({}, options.defaultHeaders || {});
      this._fetch = options.fetch || globalThis.fetch;
      if (typeof this._fetch !== "function") {
        throw new Error("AARClient requires global fetch (Node 18+, browser, Deno, Bun, or pass options.fetch).");
      }
      this.lastHeaders = {};
    }
    _request(_0, _1) {
      return __async(this, arguments, function* (method, path, { params, body, headers } = {}) {
        const qs = params ? cleanParams(params) : "";
        const url = `${this.baseUrl}${path}${qs ? `?${qs}` : ""}`;
        const reqHeaders = __spreadValues(__spreadValues({ Accept: "application/json" }, this.defaultHeaders), headers);
        if (this.apiKey) reqHeaders["X-API-Key"] = this.apiKey;
        const init2 = { method, headers: reqHeaders };
        if (body !== void 0) {
          reqHeaders["Content-Type"] = "application/json";
          init2.body = JSON.stringify(cleanBody(body));
        }
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        let timer = null;
        if (controller && this.timeoutMs > 0) {
          init2.signal = controller.signal;
          timer = setTimeout(() => controller.abort(), this.timeoutMs);
        }
        try {
          const resp = yield this._fetch(url, init2);
          const respHeaders = {};
          resp.headers.forEach((v, k) => {
            respHeaders[k] = v;
          });
          this.lastHeaders = respHeaders;
          const text = yield resp.text();
          let payload;
          try {
            payload = text ? JSON.parse(text) : {};
          } catch (e) {
            payload = text;
          }
          throwForStatus(resp.status, payload, respHeaders);
          return payload;
        } catch (err) {
          if (err instanceof AARError) throw err;
          throw new AARError(err && err.message ? err.message : String(err));
        } finally {
          if (timer) clearTimeout(timer);
        }
      });
    }
    request(method, path, options = {}) {
      return this._request(method, path, options);
    }
    /** Free (0-quota) API key balance, remaining quotas, rate limits, and tier info (GET /v2/balance). */
    getBalance() {
      return this._request("GET", "/v2/balance");
    }
    balance() {
      return this.getBalance();
    }
    health() {
      return this._request("GET", "/health");
    }
    stats() {
      return this._request("GET", "/v2/stats");
    }
    search(query, options = {}) {
      return this._request("GET", "/v2/search", { params: __spreadValues({ q: query }, options) });
    }
    ask(question, options = {}) {
      const _a = options, { catalog } = _a, rest = __objRest(_a, ["catalog"]);
      return this._request("POST", "/v2/ask", {
        body: __spreadValues(__spreadValues({ question }, catalog ? { scope: catalog } : {}), rest)
      });
    }
    recommend(seedWorkIds, options = {}) {
      return this._request("POST", "/v2/recommend", {
        body: __spreadValues({ seed_work_ids: seedWorkIds }, options)
      });
    }
    recommendById(workId, options = {}) {
      return this._request("GET", `/v2/recommend/${encodeURIComponent(workId)}`, { params: options });
    }
    autocomplete(query, options = {}) {
      return this._request("GET", "/v2/autocomplete", { params: __spreadValues({ q: query }, options) });
    }
    autocompleteCharacters(query = "", options = {}) {
      return this._request("GET", "/autocomplete/characters", { params: __spreadValues({ q: query }, options) });
    }
    resolve(name, options = {}) {
      return this._request("GET", "/v2/resolve", { params: __spreadValues({ name }, options) });
    }
    resolveBatch(ids, options = {}) {
      return this._request("POST", "/v2/resolve", { body: __spreadValues({ ids }, options) });
    }
    advancedSearch(query, options = {}) {
      return this._request("GET", "/advanced-search", { params: __spreadValues({ q: query, granularity: "scene" }, options) });
    }
    advancedRecommend(body = {}) {
      return this._request("POST", "/advanced-recommend", { body });
    }
    loreAsk(query, options = {}) {
      return this._request("POST", "/lore_ask", { body: __spreadValues({ query }, options) });
    }
    characterSearch(query, options = {}) {
      return this._request("POST", "/character/search", { body: __spreadValues({ q: query }, options) });
    }
    characterSimilar(malId, options = {}) {
      return this._request("GET", `/character/${encodeURIComponent(malId)}/similar`, { params: options });
    }
    characterVisual(malId, options = {}) {
      return this._request("GET", `/character/${encodeURIComponent(malId)}/visual`, { params: options });
    }
    characterPersona(malId, options = {}) {
      return this._request("GET", `/character/${encodeURIComponent(malId)}/persona`, { params: options });
    }
    importList(username, options = {}) {
      return this._request("GET", "/utility/import-list", {
        params: __spreadProps(__spreadValues({ source: "mal", media_type: "anime" }, options), { username })
      });
    }
  };

  // src/webviews.ts
  var BASE_CSS = `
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
  var THEME_APPLY_JS = `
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
  function buildDiscoverWebviewHtml() {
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
          <div style="font-size:11.5px; color:#9ca3af;">Uses your AniList high-rated (+) and dropped/low-rated (\u2212) titles with AAR semantic weights.</div>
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
      var sc = typeof item.score === "number" && item.score > 1 ? "\u2605 " + item.score.toFixed(1) : "";
      var sub = [fmt, year, sc].filter(Boolean).join(" \xB7 ");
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
      if (pos.length > 0) html += '<div class="seed-row"><span class="seed-label">+ Positive</span>' + pos.map(function (s) { return '<span class="seed-chip seed-pos">' + esc(s.title) + (s.score ? ' \xB7 ' + esc(s.score) : '') + '</span>'; }).join("") + '</div>';
      if (neg.length > 0) html += '<div class="seed-row"><span class="seed-label">\u2212 Negative</span>' + neg.map(function (s) { return '<span class="seed-chip seed-neg">' + esc(s.title) + (s.label ? ' \xB7 ' + esc(s.label) : '') + '</span>'; }).join("") + '</div>';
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
        return '<div class="scene-card" data-aid="' + (aid > 0 ? aid : "") + '"><div class="scene-top"><div class="card-title">' + esc(title) + '</div><span class="scene-ep">Ep ' + esc(ep) + (sc ? ' \xB7 Sc ' + esc(sc) : '') + '</span></div>' + (ts ? '<div class="scene-ts">' + esc(ts) + '</div>' : '') + (summ ? '<div class="scene-desc">' + esc(summ) + '</div>' : '') + '</div>';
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
  function buildAnimeRecsWebviewHtml() {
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
          '<div class="scene-top"><span class="card-title">' + esc(s.title || state.title || "Scene") + '</span><span class="scene-ep">Ep ' + esc(ep) + (sc ? ' \xB7 Sc ' + esc(sc) : '') + '</span></div>' +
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
      var sub = [fmt, year].filter(Boolean).join(" \xB7 ");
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

  // src/dom-hooks.ts
  function esc(v) {
    return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function safeUrl(u) {
    return typeof u === "string" && /^https?:\/\//i.test(u) ? u : "";
  }
  function pct(v) {
    if (typeof v !== "number" || !Number.isFinite(v)) return "";
    return (v > 1 ? Math.min(100, Math.round(v)) : Math.round(Math.max(0, Math.min(1, v)) * 100)) + "%";
  }
  function normPath(p) {
    const s = (p || "").split("?")[0].split("#")[0].replace(/\/+$/, "");
    return s || "/";
  }
  function attachDiscoverTabSync(ctx, cb) {
    let lastTab = "";
    const stops = [];
    let clickBound = false;
    const parseTab = (raw) => {
      const t = (raw || "").trim().toLowerCase();
      if (t.includes("schedule")) return "schedule";
      if (t.includes("manga")) return "manga";
      if (t.includes("anime")) return "anime";
      return null;
    };
    const emit = (tab, force = false) => {
      if (force || tab !== lastTab) {
        lastTab = tab;
        cb.onTabChange(tab);
      }
    };
    const checkNow = (force = false) => {
      void (() => __async(null, null, function* () {
        try {
          const cur = yield ctx.dom.queryOne(
            '[data-discover-page-header-tabs-inner-container] [data-current="true"], [data-discover-page-header-tabs-container] [aria-current="page"]'
          );
          if (cur) {
            const tab = parseTab((yield cur.getText()) || "");
            if (tab) emit(tab, force);
          }
        } catch (e) {
        }
      }))();
    };
    try {
      const [stop] = ctx.dom.observe(
        '[data-discover-page-header-tabs-inner-container] [data-current="true"]',
        (els) => {
          if (!els || els.length === 0) return;
          void (() => __async(null, null, function* () {
            try {
              const tab = parseTab((yield els[0].getText()) || "");
              if (tab) emit(tab);
            } catch (e) {
            }
          }))();
        },
        { withInnerHTML: false }
      );
      stops.push(stop);
    } catch (e) {
    }
    try {
      const [stopTabs] = ctx.dom.observe(
        "[data-discover-page-header-tabs-container]",
        (els) => {
          if (!els || els.length === 0) return;
          if (!clickBound) {
            clickBound = true;
            els[0].addEventListener("click", () => {
              ctx.setTimeout(() => checkNow(true), 25);
              ctx.setTimeout(() => checkNow(true), 120);
            });
          }
          checkNow(true);
        },
        { withInnerHTML: false }
      );
      stops.push(stopTabs);
    } catch (e) {
    }
    return {
      checkNow: () => {
        lastTab = "";
        checkNow(true);
        ctx.setTimeout(() => checkNow(true), 150);
      },
      stop: () => {
        for (const s of stops) {
          try {
            s();
          } catch (e) {
          }
        }
      }
    };
  }
  function attachAnimeBottomLazyObserver(ctx, onVisible) {
    const stops = [];
    for (const sel of [
      "[data-anime-entry-page-content] iframe",
      "[data-manga-entry-page-content-container] iframe"
    ]) {
      try {
        const [stop] = ctx.dom.observeInView(
          sel,
          (els) => {
            if (els && els.length > 0) onVisible();
          },
          { margin: "180px" }
        );
        stops.push(stop);
      } catch (e) {
      }
    }
    return () => {
      for (const s of stops) {
        try {
          s();
        } catch (e) {
        }
      }
    };
  }
  function scrollToAnimePageBottom(ctx) {
    return __async(this, null, function* () {
      try {
        const html = yield ctx.dom.queryOne("html");
        if (html) {
          const prevBehavior = (yield html.getStyle("scroll-behavior")) || "";
          html.setStyle("scroll-behavior", "smooth");
          const sh = Number((yield html.getProperty("scrollHeight")) || 0);
          const ch = Number((yield html.getProperty("clientHeight")) || 0);
          if (sh > 0) {
            const target = ch > 0 ? Math.max(0, sh - ch) : sh;
            html.setProperty("scrollTop", target);
          }
          ctx.setTimeout(() => {
            try {
              if (prevBehavior) html.setStyle("scroll-behavior", prevBehavior);
              else html.removeStyle("scroll-behavior");
            } catch (e) {
            }
          }, 650);
        }
      } catch (e) {
      }
    });
  }
  function attachNativeRecsController(ctx, shouldHideNative) {
    const stops = [];
    const applyToContainer = (selector) => __async(null, null, function* () {
      try {
        const container = yield ctx.dom.queryOne(selector);
        if (!container) return;
        const headings = yield container.query("h2");
        for (let i = 0; i < headings.length; i++) {
          const h = headings[i];
          const txt = String((yield h.getText()) || "").trim().toLowerCase();
          if (txt !== "recommendations") continue;
          const parent = yield h.getParent();
          if (!parent) continue;
          const children = yield parent.getChildren();
          const hide = shouldHideNative();
          let targetIdx = -1;
          for (let j = 0; j < children.length; j++) {
            const ct = String((yield children[j].getText()) || "").trim().toLowerCase();
            if (ct === "recommendations") {
              targetIdx = j;
              break;
            }
          }
          if (targetIdx >= 0) {
            if (hide) {
              children[targetIdx].setStyle("display", "none");
              if (children[targetIdx + 1]) children[targetIdx + 1].setStyle("display", "none");
            } else {
              children[targetIdx].removeStyle("display");
              if (children[targetIdx + 1]) children[targetIdx + 1].removeStyle("display");
            }
          }
        }
      } catch (e) {
      }
    });
    const apply = () => {
      void applyToContainer("[data-anime-entry-page-content]");
      void applyToContainer("[data-manga-entry-page-content-container]");
    };
    for (const sel of [
      "[data-anime-entry-page-content] h2",
      "[data-manga-entry-page-content-container] h2"
    ]) {
      try {
        const [stop] = ctx.dom.observe(sel, () => {
          apply();
        }, { withInnerHTML: false });
        stops.push(stop);
      } catch (e) {
      }
    }
    return {
      apply,
      stop: () => {
        for (const s of stops) {
          try {
            s();
          } catch (e) {
          }
        }
      }
    };
  }
  function attachSearchPageIntegration(ctx, cb) {
    let mode = "normal";
    let currentPath = "/";
    let injectedBar = null;
    let injectedGrid = null;
    let listContainer = null;
    let titleInput = null;
    let barMountAttempts = 0;
    let mounting = false;
    let lastStatus = "";
    let lastErr = false;
    let savedSession = null;
    function readFiltersFromSidebar() {
      return __async(this, null, function* () {
        const snap = { query: "" };
        try {
          const inp = titleInput || (yield ctx.dom.queryOne('input[placeholder="Title"]'));
          if (inp) snap.query = String((yield inp.getProperty("value")) || "").trim();
        } catch (e) {
        }
        try {
          const selects = yield ctx.dom.query("[data-advanced-search-options-content] select, select");
          for (let i = 0; i < selects.length; i++) {
            const val = String((yield selects[i].getProperty("value")) || "").toLowerCase();
            if (val === "anime" || val === "manga") {
              snap.mediaType = val;
              break;
            }
          }
        } catch (e) {
        }
        try {
          const switches = yield ctx.dom.query('button[role="switch"], input[type="checkbox"]');
          for (let i = 0; i < switches.length; i++) {
            const el = switches[i];
            const parent = yield el.getParent();
            const txt = String((yield parent == null ? void 0 : parent.getText()) || "").toLowerCase();
            if (txt.includes("adult")) {
              const checked = (yield el.getAttribute("aria-checked")) === "true" || (yield el.getAttribute("data-state")) === "checked" || String(yield el.getProperty("checked")) === "true";
              snap.adult = checked;
              break;
            }
          }
        } catch (e) {
        }
        try {
          const scoreEl = yield ctx.dom.queryOne("[data-advanced-search-options-score]");
          if (scoreEl) {
            const m = String((yield scoreEl.getText()) || "").trim().match(/(\d+(?:\.\d+)?)/);
            if (m) {
              const n = Number(m[1]);
              if (Number.isFinite(n) && n > 0) snap.minScore = n > 10 ? n / 10 : n;
            }
          }
        } catch (e) {
        }
        return snap;
      });
    }
    function setNativeVisible(show) {
      return __async(this, null, function* () {
        try {
          const list = listContainer || (yield ctx.dom.queryOne("[data-search-page-list]"));
          if (list) {
            const children = yield list.getChildren();
            for (let i = 0; i < children.length; i++) {
              const role = yield children[i].getDataAttribute("aarRole");
              if (role === "search-mode-bar" || role === "search-results-grid") continue;
              if (show) children[i].removeStyle("display");
              else children[i].setStyle("display", "none");
            }
          }
          const lm = yield ctx.dom.queryOne("[data-advanced-search-list-load-more-container]");
          if (lm) {
            if (show) lm.removeStyle("display");
            else lm.setStyle("display", "none");
          }
        } catch (e) {
        }
      });
    }
    function renderBarHtml(activeMode, statusText, isErr) {
      const acc = cb.getAccentColor();
      const showScenes = cb.isScenesEnabled();
      const btnStyle = (isOn, isAar) => `border:none;border-radius:999px;padding:6px 14px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background 140ms ease,color 140ms ease;background:${isOn ? isAar ? acc.accent : "#252532" : "transparent"};color:${isOn ? "#ffffff" : "#a1a1aa"};`;
      const runLabel = activeMode === "scenes" ? "Find Scenes" : "Search with AAR";
      const hint = activeMode === "normal" ? "Switch to \u2726 AAR Semantic to search by plot or vibe" : "";
      return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:6px 10px;margin-bottom:14px;border-radius:12px;background:rgba(15,15,22,0.72);border:1px solid ${activeMode !== "normal" ? acc.accentBorder : "rgba(255,255,255,0.09)"};">
        <div style="display:inline-flex;align-items:center;gap:4px;">
          <button data-aar-btn="normal" type="button" style="${btnStyle(activeMode === "normal", false)}">Normal</button>
          <button data-aar-btn="semantic" type="button" style="${btnStyle(activeMode === "semantic", true)}">\u2726 AAR Semantic</button>
          ${showScenes ? `<button data-aar-btn="scenes" type="button" style="${btnStyle(activeMode === "scenes", true)}">Scene Lookup</button>` : ""}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${statusText ? `<span style="font-size:12px;color:${isErr ? "#fca5a5" : "#d4d4d8"};">${esc(statusText)}</span>` : hint ? `<span style="font-size:11.5px;color:#71717a;">${esc(hint)}</span>` : ""}
          ${activeMode !== "normal" ? `<button data-aar-btn="run" type="button" style="border:1px solid ${acc.accentBorder};background:${acc.accent};color:#ffffff;border-radius:8px;padding:5px 13px;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;">${runLabel}</button>` : ""}
        </div>
      </div>
    `;
    }
    function renderPosterGridHtml(items) {
      const showMatch = cb.getShowMatchBadge();
      const acc = cb.getAccentColor();
      if (!items || items.length === 0) {
        return `<div style="padding:18px;border-radius:12px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);color:#a1a1aa;font-size:13px;">Type a plot, vibe, or forgotten anime description in the <b>Title</b> box on the left and press <b>Enter</b> or click <b>Search with AAR</b>. Sidebar filters (Anime/Manga, Score, Adult) apply automatically.</div>`;
      }
      const cards = items.map((item) => {
        var _a, _b;
        const title = String((item == null ? void 0 : item.title) || (item == null ? void 0 : item.title_english) || "Untitled");
        const year = (item == null ? void 0 : item.release_year) || (item == null ? void 0 : item.year) || "";
        const fmt = String((item == null ? void 0 : item.format) || (item == null ? void 0 : item.type) || "").toUpperCase();
        const sc = typeof (item == null ? void 0 : item.score) === "number" && item.score > 1 ? `\u2605 ${item.score.toFixed(1)}` : "";
        const sub = [fmt, year, sc].filter(Boolean).join(" \xB7 ");
        const match = showMatch ? pct((_b = (_a = item == null ? void 0 : item.final_score) != null ? _a : item == null ? void 0 : item.rerank_score) != null ? _b : item == null ? void 0 : item.score) : "";
        const img = safeUrl(item == null ? void 0 : item.image_url);
        const aid = Number((item == null ? void 0 : item.anilist_id) || 0);
        const tp = String((item == null ? void 0 : item.type) || (item == null ? void 0 : item.format) || "").toLowerCase();
        return `
          <div data-aar-aid="${aid > 0 ? aid : ""}" data-aar-type="${esc(tp)}" style="cursor:${aid > 0 ? "pointer" : "default"};display:flex;flex-direction:column;gap:6px;min-width:0;">
            <div style="position:relative;width:100%;aspect-ratio:2/3;border-radius:10px;overflow:hidden;background:#121218;border:1px solid rgba(255,255,255,0.08);">
              ${img ? `<img src="${esc(img)}" alt="${esc(title)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;" />` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#52525b;font-size:22px;font-weight:600;">${esc(title.slice(0, 1).toUpperCase())}</div>`}
              ${match ? `<span style="position:absolute;top:7px;right:7px;font-size:10.5px;font-weight:600;padding:2px 7px;border-radius:999px;background:rgba(7,7,10,0.85);border:1px solid ${acc.accentBorder};color:${acc.accentText};">${esc(match)}</span>` : ""}
            </div>
            <div style="font-size:12.5px;font-weight:500;line-height:1.3;color:#f4f4f5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${esc(title)}</div>
            ${sub ? `<div style="font-size:11px;color:#71717a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(sub)}</div>` : ""}
          </div>
        `;
      }).join("");
      return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px;width:100%;padding-bottom:24px;">${cards}</div>`;
    }
    function renderScenesGridHtml(items) {
      const acc = cb.getAccentColor();
      if (!items || items.length === 0) {
        return `<div style="padding:18px;border-radius:12px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);color:#a1a1aa;font-size:13px;">Describe any scene in the <b>Title</b> box on the left and press <b>Enter</b> or click <b>Find Scenes</b> to search across 834k+ timestamped anime scenes.</div>`;
      }
      const cards = items.map((s) => {
        var _a, _b, _c;
        const title = String((s == null ? void 0 : s.title) || (s == null ? void 0 : s.title_english) || "Unknown Anime");
        const ep = (_b = (_a = s == null ? void 0 : s.episode_number) != null ? _a : s == null ? void 0 : s.episode) != null ? _b : "?";
        const sc = (_c = s == null ? void 0 : s.scene_number) != null ? _c : s == null ? void 0 : s.scene;
        const ts = String((s == null ? void 0 : s.timestamp_range) || "");
        const summ = String((s == null ? void 0 : s.summary) || (s == null ? void 0 : s.raw_summary) || "");
        const aid = Number((s == null ? void 0 : s.anilist_id) || 0);
        return `
          <div data-aar-aid="${aid > 0 ? aid : ""}" data-aar-type="anime" style="cursor:${aid > 0 ? "pointer" : "default"};padding:13px;border-radius:11px;background:rgba(18,18,24,0.88);border:1px solid rgba(255,255,255,0.085);display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
              <span style="font-size:13px;font-weight:600;color:#fafafa;line-height:1.3;">${esc(title)}</span>
              <span style="font-size:10.5px;color:#d4d4d8;background:rgba(255,255,255,0.08);padding:2px 7px;border-radius:999px;white-space:nowrap;">Ep ${esc(ep)}${sc ? ` \xB7 Sc ${esc(sc)}` : ""}</span>
            </div>
            ${ts ? `<div style="font-size:11px;color:${acc.accentText};font-family:ui-monospace,monospace;">${esc(ts)}</div>` : ""}
            ${summ ? `<div style="font-size:11.5px;color:#a1a1aa;line-height:1.45;">${esc(summ)}</div>` : ""}
          </div>
        `;
      }).join("");
      return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;width:100%;padding-bottom:24px;">${cards}</div>`;
    }
    function bindBarEvents() {
      return __async(this, null, function* () {
        if (!injectedBar) return;
        const bNorm = yield injectedBar.queryOne('[data-aar-btn="normal"]');
        const bSem = yield injectedBar.queryOne('[data-aar-btn="semantic"]');
        const bScenes = yield injectedBar.queryOne('[data-aar-btn="scenes"]');
        const bRun = yield injectedBar.queryOne('[data-aar-btn="run"]');
        if (bNorm) {
          bNorm.addEventListener("click", () => {
            mode = "normal";
            lastStatus = "";
            lastErr = false;
            savedSession = null;
            void setNativeVisible(true);
            if (injectedGrid) injectedGrid.setStyle("display", "none");
            injectedBar == null ? void 0 : injectedBar.setInnerHTML(renderBarHtml("normal", "", false));
            void bindBarEvents();
          });
        }
        if (bSem) {
          bSem.addEventListener("click", () => {
            if (!cb.hasKey()) {
              cb.onRequireKey();
              return;
            }
            mode = "semantic";
            void runInlineSearch();
          });
        }
        if (bScenes) {
          bScenes.addEventListener("click", () => {
            if (!cb.hasKey()) {
              cb.onRequireKey();
              return;
            }
            mode = "scenes";
            void runInlineSearch();
          });
        }
        if (bRun) {
          bRun.addEventListener("click", () => {
            void runInlineSearch();
          });
        }
      });
    }
    function bindResultCards() {
      return __async(this, null, function* () {
        if (!injectedGrid) return;
        const cards = yield injectedGrid.query("[data-aar-aid]");
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          const aid = Number((yield card.getAttribute("data-aar-aid")) || 0);
          const tp = String((yield card.getAttribute("data-aar-type")) || "");
          if (aid > 0) {
            card.addEventListener("click", () => cb.onOpenEntry(aid, tp));
          }
        }
      });
    }
    function runInlineSearch() {
      return __async(this, null, function* () {
        if (!injectedBar || !injectedGrid || mode === "normal") return;
        const runMode = mode;
        const filters = yield readFiltersFromSidebar();
        void setNativeVisible(false);
        injectedGrid.setStyle("display", "block");
        if (!filters.query) {
          lastStatus = runMode === "scenes" ? "Describe a scene in Title on the left" : "Type a description in Title on the left";
          lastErr = false;
          injectedBar.setInnerHTML(renderBarHtml(runMode, lastStatus, false));
          injectedGrid.setInnerHTML(runMode === "scenes" ? renderScenesGridHtml([]) : renderPosterGridHtml([]));
          yield bindBarEvents();
          return;
        }
        lastStatus = runMode === "scenes" ? "Searching 834k+ scenes..." : "Searching semantically...";
        lastErr = false;
        injectedBar.setInnerHTML(renderBarHtml(runMode, lastStatus, false));
        injectedGrid.setInnerHTML(`<div style="padding:18px;color:#9ca3af;font-size:13px;">Querying Anime Akashic Records...</div>`);
        yield bindBarEvents();
        const resp = runMode === "scenes" ? yield cb.onRunScenes(filters.query) : yield cb.onRunSemantic(filters);
        if (mode !== runMode) return;
        if (resp.error) {
          lastStatus = resp.error;
          lastErr = true;
          savedSession = { mode: runMode, query: filters.query, items: [], status: resp.error, isErr: true };
          injectedBar.setInnerHTML(renderBarHtml(runMode, resp.error, true));
          injectedGrid.setInnerHTML("");
        } else {
          lastStatus = resp.status || `${resp.items.length} matches`;
          lastErr = false;
          savedSession = { mode: runMode, query: filters.query, items: resp.items, status: lastStatus, isErr: false };
          injectedBar.setInnerHTML(renderBarHtml(runMode, lastStatus, false));
          injectedGrid.setInnerHTML(
            runMode === "scenes" ? renderScenesGridHtml(resp.items) : renderPosterGridHtml(resp.items)
          );
          yield bindResultCards();
        }
        yield bindBarEvents();
      });
    }
    function teardown() {
      try {
        void setNativeVisible(true);
        injectedBar == null ? void 0 : injectedBar.remove();
        injectedGrid == null ? void 0 : injectedGrid.remove();
      } catch (e) {
      }
      injectedBar = null;
      injectedGrid = null;
      mode = "normal";
    }
    function restoreSavedSessionIfAny() {
      return __async(this, null, function* () {
        if (!savedSession || savedSession.mode === "normal" || !injectedBar || !injectedGrid) return;
        mode = savedSession.mode;
        lastStatus = savedSession.status;
        lastErr = savedSession.isErr;
        try {
          if (titleInput && savedSession.query) {
            titleInput.setProperty("value", savedSession.query);
          }
        } catch (e) {
        }
        yield setNativeVisible(false);
        injectedGrid.setStyle("display", "block");
        injectedBar.setInnerHTML(renderBarHtml(mode, lastStatus, lastErr));
        injectedGrid.setInnerHTML(
          mode === "scenes" ? renderScenesGridHtml(savedSession.items) : renderPosterGridHtml(savedSession.items)
        );
        yield bindResultCards();
        yield bindBarEvents();
      });
    }
    function tryMountSearchPage() {
      return __async(this, null, function* () {
        if (normPath(currentPath) !== "/search") return;
        if (!cb.isEnabled()) {
          teardown();
          return;
        }
        if (mounting) return;
        mounting = true;
        try {
          const list = yield ctx.dom.queryOne("[data-search-page-list]");
          if (!list) {
            barMountAttempts++;
            if (barMountAttempts < 18) {
              ctx.setTimeout(() => {
                void tryMountSearchPage();
              }, 220);
            }
            return;
          }
          listContainer = list;
          const existingBar = yield ctx.dom.queryOne('[data-aar-role="search-mode-bar"]');
          if (existingBar) {
            injectedBar = existingBar;
            injectedGrid = yield ctx.dom.queryOne('[data-aar-role="search-results-grid"]');
            if (savedSession && savedSession.mode !== "normal" && mode === "normal") {
              yield restoreSavedSessionIfAny();
            } else {
              injectedBar.setInnerHTML(renderBarHtml(mode, lastStatus, lastErr));
              yield bindBarEvents();
            }
            return;
          }
          titleInput = yield ctx.dom.queryOne('input[placeholder="Title"]');
          if (titleInput) {
            titleInput.addEventListener("keydown", (ev) => {
              if (mode !== "normal" && (ev == null ? void 0 : ev.key) === "Enter") {
                void runInlineSearch();
              }
            });
          }
          const bar = yield ctx.dom.createElement("div");
          bar.setDataAttribute("aarRole", "search-mode-bar");
          bar.setInnerHTML(renderBarHtml(mode, lastStatus, lastErr));
          const resContainer = yield ctx.dom.createElement("div");
          resContainer.setDataAttribute("aarRole", "search-results-grid");
          resContainer.setStyle("display", mode !== "normal" ? "block" : "none");
          const kids = yield list.getChildren();
          if (kids && kids.length > 0) {
            kids[0].before(bar);
            kids[0].before(resContainer);
          } else {
            list.append(bar);
            list.append(resContainer);
          }
          injectedBar = bar;
          injectedGrid = resContainer;
          if (savedSession && savedSession.mode !== "normal") {
            yield restoreSavedSessionIfAny();
          } else {
            yield bindBarEvents();
          }
        } catch (e) {
        } finally {
          mounting = false;
        }
      });
    }
    return {
      onRouteChange(pathname) {
        currentPath = pathname;
        if (normPath(pathname) === "/search") {
          barMountAttempts = 0;
          injectedBar = null;
          injectedGrid = null;
          listContainer = null;
          ctx.setTimeout(() => {
            void tryMountSearchPage();
          }, 180);
        } else {
          injectedBar = null;
          injectedGrid = null;
          listContainer = null;
          titleInput = null;
        }
      },
      refresh() {
        if (normPath(currentPath) !== "/search") return;
        if (!cb.isEnabled()) {
          teardown();
          return;
        }
        if (mode === "scenes" && !cb.isScenesEnabled()) {
          mode = "normal";
          void setNativeVisible(true);
          injectedGrid == null ? void 0 : injectedGrid.setStyle("display", "none");
        }
        if (injectedBar) {
          injectedBar.setInnerHTML(renderBarHtml(mode, lastStatus, lastErr));
          void bindBarEvents();
        } else {
          barMountAttempts = 0;
          void tryMountSearchPage();
        }
      }
    };
  }

  // src/plugin.ts
  var STORAGE_API_KEY = "aar_api_key";
  var STORAGE_PREFS = "aar_plugin_prefs";
  var SIGNUP_URL = "https://aarecords.tech/signup";
  var DASHBOARD_URL = "https://aarecords.tech/dashboard";
  var PRICING_URL = "https://aarecords.tech/pricing";
  var ICON_URL = "https://aarecords.tech/assets/img/icon-192.png";
  var MAX_INCLUDE_IDS = 5e3;
  var WEIGHT_PRESETS = {
    vibe: { label: "Vibe 6/2.5/1.5", story: 2.5, vibe: 6, strengths: 1.5 },
    vibe_plot: { label: "Vibe+Plot 6/4", story: 4, vibe: 6, strengths: 0 },
    balanced: { label: "Balanced 4/4/2", story: 4, vibe: 4, strengths: 2 },
    plot: { label: "Plot 6/2.5/1.5", story: 6, vibe: 2.5, strengths: 1.5 },
    strengths: { label: "Craft 5.5", story: 2, vibe: 2.5, strengths: 5.5 }
  };
  var PREFS_VERSION = 3;
  var DEFAULT_PREFS = {
    prefsVersion: PREFS_VERSION,
    engineMode: "cloud",
    localServerUrl: "http://127.0.0.1:43220",
    localInstallDir: "",
    localModelBackend: "auto",
    localEmbedSize: "0.6b",
    localEmbedPrecision: "fp16",
    localEmbedDim: 512,
    localMaxContextChars: 1024,
    localMaxQueryChars: 384,
    localBatchSize: 8,
    localIdleUnloadSeconds: 600,
    localDefaultMode: "hybrid",
    localDenseWeight: 0.72,
    localVectorBackend: "qdrant",
    localRerankEnabled: false,
    localRerankSize: "0.6b",
    localRerankPrecision: "fp16",
    localRerankTopK: 20,
    localDevice: "auto",
    localAutoGpuFallback: true,
    recsMode: "both",
    enableSearchPage: true,
    enableDiscoverBar: true,
    discoverShowForYou: true,
    discoverShowScenes: true,
    discoverShowSemantic: true,
    enableAnimeRecs: true,
    enableMangaRecs: true,
    enableSimilarButton: true,
    enableInAnimeSearch: true,
    enableEpisodeMenu: true,
    enableCommandPalette: true,
    searchScope: "anime",
    searchMode: "hybrid",
    searchLimit: 14,
    defaultLocalOnly: false,
    includeNsfw: false,
    useRerank: true,
    includeAnswer: false,
    expandFranchise: false,
    autoLoadAnimeRecs: false,
    recScope: "anime",
    recLimit: 14,
    posMinScore: 8,
    negMaxScore: 5,
    useDroppedAsNegative: true,
    excludeWatched: true,
    excludeSameFranchise: true,
    useTags: false,
    weightPreset: "vibe",
    recMinScore: 7,
    cacheTtlMinutes: 30,
    themePreset: "seanime",
    accentPreset: "indigo",
    showMatchBadge: true,
    compactCards: false
  };
  var THEME_PRESETS = {
    seanime: { label: "Seanime", bg: "#070707", panel: "#0f0f13", card: "#121218", cardHover: "#181822" },
    amoled: { label: "AMOLED", bg: "#000000", panel: "#09090c", card: "#0e0e13", cardHover: "#16161d" },
    slate: { label: "Slate", bg: "#0b0e14", panel: "#111622", card: "#161c2a", cardHover: "#1d2536" },
    midnight: { label: "Midnight", bg: "#080b14", panel: "#0e1320", card: "#131929", cardHover: "#1a2238" }
  };
  var ACCENT_PRESETS = {
    indigo: { label: "Indigo", accent: "#6152df", accentHover: "#6d5ee8", accentSoft: "rgba(97,82,223,0.18)", accentBorder: "rgba(129,140,248,0.42)", accentText: "#d4d9ff" },
    rose: { label: "Rose", accent: "#e11d48", accentHover: "#f43f5e", accentSoft: "rgba(225,29,72,0.18)", accentBorder: "rgba(251,113,133,0.42)", accentText: "#fecdd3" },
    emerald: { label: "Emerald", accent: "#059669", accentHover: "#10b981", accentSoft: "rgba(16,185,129,0.16)", accentBorder: "rgba(52,211,153,0.4)", accentText: "#a7f3d0" },
    cyan: { label: "Cyan", accent: "#0891b2", accentHover: "#06b6d4", accentSoft: "rgba(6,182,212,0.16)", accentBorder: "rgba(34,211,238,0.4)", accentText: "#a5f3fc" }
  };
  var TRAY_CSS = `
.aar-root { color: #f4f4f5; font-feature-settings: "cv02", "cv03", "cv04", "cv11"; }
.aar-root * { box-sizing: border-box; }
.aar-scroll { max-height: 410px; overflow-y: auto; padding-right: 3px; }
.aar-scroll::-webkit-scrollbar { width: 5px; }
.aar-scroll::-webkit-scrollbar-track { background: transparent; }
.aar-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 999px; }
.aar-tab-btn { flex: 1 1 0%; justify-content: center; border-radius: 7px !important; font-weight: 500 !important; font-size: 11.5px !important; height: 27px !important; min-width: 0 !important; padding: 0 5px !important; box-shadow: none !important; }
.aar-tab-active { background-color: #24242f !important; color: #ffffff !important; border: 1px solid rgba(255,255,255,0.1) !important; }
.aar-tab-inactive { background-color: transparent !important; color: #a1a1aa !important; border: 1px solid transparent !important; }
.aar-tab-inactive:hover { color: #e4e4e7 !important; background-color: rgba(255,255,255,0.04) !important; }
.aar-input input, .aar-input textarea { background-color: #0a0a0e !important; border-color: rgba(255,255,255,0.1) !important; border-radius: 8px !important; color: #f4f4f5 !important; font-size: 12.5px !important; }
.aar-input label { font-size: 11.5px !important; font-weight: 500 !important; color: #a1a1aa !important; margin-bottom: 4px !important; }
`;
  function fmtNum(val) {
    const n = Math.floor(Number(val) || 0);
    return (n < 0 ? "-" : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function loadPrefs() {
    try {
      const saved = $storage.get(STORAGE_PREFS);
      if (saved && typeof saved === "object") {
        const merged = __spreadValues(__spreadValues({}, DEFAULT_PREFS), saved);
        if (saved.prefsVersion !== PREFS_VERSION) {
          merged.autoLoadAnimeRecs = false;
          merged.recScope = "anime";
          merged.searchScope = "anime";
          merged.prefsVersion = PREFS_VERSION;
          $storage.set(STORAGE_PREFS, merged);
        }
        return merged;
      }
    } catch (e) {
    }
    return __spreadValues({}, DEFAULT_PREFS);
  }
  function savePrefs(p) {
    $storage.set(STORAGE_PREFS, p);
  }
  function buildThemePayload(p) {
    return __spreadProps(__spreadValues(__spreadValues({}, THEME_PRESETS[p.themePreset] || THEME_PRESETS.seanime), ACCENT_PRESETS[p.accentPreset] || ACCENT_PRESETS.indigo), { compact: p.compactCards });
  }
  function parseTimestampToSeconds(tsRange) {
    const m = String(tsRange || "").match(/(\d+):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    if (m[3] !== void 0) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    return Number(m[1]) * 60 + Number(m[2]);
  }
  function ensureGojaPolyfills() {
    const g = typeof globalThis !== "undefined" ? globalThis : {};
    if (typeof g.URLSearchParams === "undefined") {
      g.URLSearchParams = class MiniURLSearchParams {
        constructor(init2) {
          this.pairs = [];
          if (init2 && typeof init2 === "object") {
            for (const k of Object.keys(init2)) this.pairs.push([k, String(init2[k])]);
          }
        }
        set(k, v) {
          const key = String(k), val = String(v);
          const idx = this.pairs.findIndex(([pk]) => pk === key);
          if (idx >= 0) this.pairs[idx] = [key, val];
          else this.pairs.push([key, val]);
        }
        append(k, v) {
          this.pairs.push([String(k), String(v)]);
        }
        toString() {
          return this.pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
        }
      };
    }
  }
  function createSeanimeFetchAdapter(ctx) {
    return ((url, init2) => __async(null, null, function* () {
      var _a, _b;
      const method = (init2 == null ? void 0 : init2.method) || "GET";
      const headers = {};
      if ((init2 == null ? void 0 : init2.headers) && typeof init2.headers === "object") {
        for (const k of Object.keys(init2.headers)) headers[k] = String(init2.headers[k]);
      }
      const fetchOpts = { method, headers, timeout: 15 };
      if ((init2 == null ? void 0 : init2.body) !== void 0) fetchOpts.body = init2.body;
      const res = yield ctx.fetch(String(url), fetchOpts);
      const plainHeaders = res.headers || {};
      const rawBody = typeof res.text === "function" ? yield res.text() : typeof res.body === "string" ? res.body : JSON.stringify((_a = res.body) != null ? _a : {});
      return {
        ok: Boolean((_b = res.ok) != null ? _b : res.status >= 200 && res.status < 300),
        status: res.status,
        statusText: res.statusText || "",
        headers: {
          get(name) {
            const lower = name.toLowerCase();
            for (const k of Object.keys(plainHeaders)) {
              if (k.toLowerCase() === lower) return plainHeaders[k];
            }
            return null;
          },
          forEach(cb) {
            for (const k of Object.keys(plainHeaders)) cb(plainHeaders[k], k);
          }
        },
        text() {
          return __async(this, null, function* () {
            return rawBody;
          });
        },
        json() {
          return __async(this, null, function* () {
            return rawBody ? JSON.parse(rawBody) : {};
          });
        }
      };
    }));
  }
  function getStoredApiKey() {
    try {
      const v = $storage.get(STORAGE_API_KEY);
      return typeof v === "string" ? v.trim() : "";
    } catch (e) {
      return "";
    }
  }
  function getLocalAniListIds() {
    var _a;
    try {
      const files = $database.localFiles.getAll() || [];
      const seen = {};
      const rawIds = [];
      const prefixed = [];
      for (let i = 0; i < files.length; i++) {
        const mid = (_a = files[i]) == null ? void 0 : _a.mediaId;
        if (typeof mid === "number" && mid > 0 && !seen[String(mid)]) {
          seen[String(mid)] = true;
          rawIds.push(mid);
          prefixed.push(`anilist:${mid}`);
          if (prefixed.length >= MAX_INCLUDE_IDS) break;
        }
      }
      return { rawIds, prefixed };
    } catch (e) {
      return { rawIds: [], prefixed: [] };
    }
  }
  function extractWatchlistSeeds(prefs) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const empty = { positiveIds: [], negativeIds: [], excludeIds: [], positiveDisplay: [], negativeDisplay: [] };
    try {
      const col = $anilist.getAnimeCollection(false);
      const lists = (_a = col == null ? void 0 : col.MediaListCollection) == null ? void 0 : _a.lists;
      if (!Array.isArray(lists) || lists.length === 0) return empty;
      const all = [];
      const seen = {};
      let maxScore = 0;
      for (let i = 0; i < lists.length; i++) {
        const list = lists[i];
        if (list == null ? void 0 : list.isCustomList) continue;
        for (const e of (list == null ? void 0 : list.entries) || []) {
          const mid = Number(((_b = e == null ? void 0 : e.media) == null ? void 0 : _b.id) || 0);
          if (!mid || seen[String(mid)]) continue;
          seen[String(mid)] = true;
          const rs = Number((e == null ? void 0 : e.score) || 0);
          if (rs > maxScore) maxScore = rs;
          all.push({
            id: mid,
            title: String(((_d = (_c = e == null ? void 0 : e.media) == null ? void 0 : _c.title) == null ? void 0 : _d.userPreferred) || ((_f = (_e = e == null ? void 0 : e.media) == null ? void 0 : _e.title) == null ? void 0 : _f.english) || ((_h = (_g = e == null ? void 0 : e.media) == null ? void 0 : _g.title) == null ? void 0 : _h.romaji) || `#${mid}`),
            status: String((e == null ? void 0 : e.status) || (list == null ? void 0 : list.status) || "").toUpperCase(),
            rawScore: rs
          });
        }
      }
      const scale = maxScore > 10 ? 10 : maxScore > 0 && maxScore <= 5 ? 0.5 : 1;
      const pos = [], fb = [], neg = [], excl = [];
      for (const e of all) {
        const sc = e.rawScore > 0 ? e.rawScore / scale : 0;
        if (prefs.excludeWatched && (e.status === "COMPLETED" || e.status === "CURRENT" || e.status === "REPEATING" || e.status === "DROPPED")) excl.push(`anilist:${e.id}`);
        if (e.status === "DROPPED" && prefs.useDroppedAsNegative) neg.push({ id: e.id, title: e.title, score: sc, label: sc > 0 ? `Dropped (${sc.toFixed(sc % 1 ? 1 : 0)})` : "Dropped" });
        else if (sc > 0 && sc <= prefs.negMaxScore && e.status !== "PLANNING") neg.push({ id: e.id, title: e.title, score: sc, label: `${sc.toFixed(sc % 1 ? 1 : 0)}/10` });
        if (sc >= prefs.posMinScore && e.status !== "DROPPED" && e.status !== "PLANNING") pos.push({ id: e.id, title: e.title, score: sc });
        else if (e.status === "COMPLETED" || e.status === "CURRENT" || e.status === "REPEATING") fb.push({ id: e.id, title: e.title, score: sc });
      }
      pos.sort((a, b) => b.score - a.score);
      const chosenPos = (pos.length > 0 ? pos : fb).slice(0, 10);
      const posSet = {};
      chosenPos.forEach((x) => {
        posSet[String(x.id)] = true;
      });
      const chosenNeg = neg.filter((x) => !posSet[String(x.id)]).sort((a, b) => a.score - b.score).slice(0, 8);
      return {
        positiveIds: chosenPos.map((x) => `anilist:${x.id}`),
        negativeIds: chosenNeg.map((x) => `anilist:${x.id}`),
        excludeIds: excl.slice(0, 500),
        positiveDisplay: chosenPos.map((x) => ({ id: x.id, title: truncateText(x.title, 26), score: x.score > 0 ? `${x.score.toFixed(x.score % 1 ? 1 : 0)}/10` : "" })),
        negativeDisplay: chosenNeg.map((x) => ({ id: x.id, title: truncateText(x.title, 24), label: x.label }))
      };
    } catch (e) {
      return empty;
    }
  }
  function buildSearchScope(scopeOpt, nsfw, localWorkIds) {
    const scope = { adult: nsfw, required_ids: ["anilist"] };
    if (scopeOpt !== "all") scope.types = [scopeOpt];
    if (localWorkIds && localWorkIds.length > 0) scope.work_ids = localWorkIds;
    return scope;
  }
  function extractAniListId(item) {
    var _a, _b, _c, _d, _e, _f;
    const n = Number((_f = (_d = (_b = item == null ? void 0 : item.anilist_id) != null ? _b : (_a = item == null ? void 0 : item.external_ids) == null ? void 0 : _a.anilist) != null ? _d : (_c = item == null ? void 0 : item.ids) == null ? void 0 : _c.anilist) != null ? _f : (_e = item == null ? void 0 : item.id_map) == null ? void 0 : _e.anilist);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function extractPosterUrl(item) {
    const url = (item == null ? void 0 : item.image_url) || (item == null ? void 0 : item.cover_image) || (item == null ? void 0 : item.poster_url) || (item == null ? void 0 : item.thumbnail) || "";
    return typeof url === "string" && /^https?:\/\//i.test(url) ? url : "";
  }
  function shortTierName(tierName) {
    return String(tierName || "Connected").replace(/^Custom\s+/i, "").replace(/\s+Sandbox$/i, "");
  }
  function formatSdkError(err) {
    if (err instanceof AARAuthError) return `Invalid or missing API key (401). Sign up at ${SIGNUP_URL}`;
    if (err instanceof AARForbiddenError) return `Access restricted (403): ${err.message}. Upgrade at ${PRICING_URL}`;
    if (err instanceof AARRateLimitError) return `Rate limit reached (429).${err.retryAfter ? ` Retry in ${err.retryAfter}s.` : ""}`;
    if (err instanceof AARError) return err.message;
    return err instanceof Error ? err.message : String(err);
  }
  function truncateText(text, max) {
    const s = String(text || "").replace(/\s+/g, " ").trim();
    return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "\u2026";
  }
  function sanitizeCardItem(item) {
    return {
      title: (item == null ? void 0 : item.title) || (item == null ? void 0 : item.title_english) || (item == null ? void 0 : item.title_romaji) || "Untitled",
      title_english: (item == null ? void 0 : item.title_english) || "",
      release_year: (item == null ? void 0 : item.release_year) || (item == null ? void 0 : item.year) || "",
      format: (item == null ? void 0 : item.format) || (item == null ? void 0 : item.type) || (item == null ? void 0 : item.media_type) || "",
      type: (item == null ? void 0 : item.type) || "",
      score: typeof (item == null ? void 0 : item.score) === "number" ? item.score : void 0,
      final_score: typeof (item == null ? void 0 : item.final_score) === "number" ? item.final_score : void 0,
      rerank_score: typeof (item == null ? void 0 : item.rerank_score) === "number" ? item.rerank_score : void 0,
      image_url: extractPosterUrl(item),
      anilist_id: extractAniListId(item) || 0,
      shared_tags: Array.isArray(item == null ? void 0 : item.shared_tags) ? item.shared_tags.slice(0, 6) : [],
      synopsis: truncateText((item == null ? void 0 : item.synopsis) || (item == null ? void 0 : item.description) || "", 120)
    };
  }
  function sanitizeSceneItem(s) {
    var _a, _b, _c, _d;
    return {
      title: (s == null ? void 0 : s.title) || (s == null ? void 0 : s.title_english) || "Unknown Anime",
      episode_number: (_b = (_a = s == null ? void 0 : s.episode_number) != null ? _a : s == null ? void 0 : s.episode) != null ? _b : "?",
      scene_number: (_d = (_c = s == null ? void 0 : s.scene_number) != null ? _c : s == null ? void 0 : s.scene) != null ? _d : "",
      timestamp_range: (s == null ? void 0 : s.timestamp_range) || "",
      summary: truncateText((s == null ? void 0 : s.summary) || (s == null ? void 0 : s.raw_summary) || "", 180),
      anilist_id: extractAniListId(s) || 0
    };
  }
  function registerUI(ctx) {
    ensureGojaPolyfills();
    {
      let normalizeLocalUrl = function(raw) {
        const u = String(raw || "http://127.0.0.1:43220").trim().replace(/\/+$/, "");
        return /^https?:\/\//i.test(u) ? u : `http://${u}`;
      }, isLocalMode = function() {
        return prefsState.get().engineMode === "local";
      }, hasBackendReady = function() {
        return isLocalMode() || Boolean(getStoredApiKey());
      }, makeClient = function(overrideKey) {
        const p = prefsState.get();
        if (p.engineMode === "local") {
          return new AARClient({
            baseUrl: normalizeLocalUrl(p.localServerUrl),
            apiKey: "aar_local",
            timeoutMs: 0,
            fetch: adaptedFetch
          });
        }
        const key = (overrideKey !== void 0 ? overrideKey : getStoredApiKey()).trim();
        if (!key) return null;
        return new AARClient({ apiKey: key, timeoutMs: 0, fetch: adaptedFetch });
      }, setWebviewVisible = function(wv, current, next) {
        if (current === next) return current;
        try {
          next ? wv.show() : wv.hide();
        } catch (e) {
        }
        return next;
      }, setActionMounted = function(key, action, next) {
        if (mountedFlags[key] === next) return;
        mountedFlags[key] = next;
        try {
          next ? action.mount() : action.unmount();
        } catch (e) {
        }
      }, updatePrefs = function(patch) {
        const next = __spreadProps(__spreadValues(__spreadValues({}, prefsState.get()), patch), { prefsVersion: PREFS_VERSION });
        prefsState.set(next);
        savePrefs(next);
        const themePayload = buildThemePayload(next);
        pushDiscoverPatch({
          scope: next.searchScope,
          localOnly: next.defaultLocalOnly,
          nsfw: next.includeNsfw,
          showMatchBadge: next.showMatchBadge,
          tabs: { foryou: next.discoverShowForYou, scenes: next.discoverShowScenes, semantic: next.discoverShowSemantic },
          theme: themePayload
        });
        pushRecsPatch({
          autoLoad: next.autoLoadAnimeRecs,
          scope: activeMediaKind === "manga" ? "manga" : "anime",
          showMatchBadge: next.showMatchBadge,
          showSearchButton: next.enableInAnimeSearch,
          theme: themePayload
        });
        if (applyModulesFn) applyModulesFn(next);
        if (refreshSearchPageFn) refreshSearchPageFn();
        tray.update();
      }, formatBalanceBadge = function(b) {
        var _a2, _b, _c;
        if (!b) return "Connected";
        if (b.quota_tracked === false) return `${shortTierName(b.tier_name || "Admin")} \xB7 Unlimited`;
        const norm = fmtNum((_b = (_a2 = b.total_normal_available) != null ? _a2 : b.normal_quota_remaining) != null ? _b : 0);
        const usd = Number((_c = b.payg_balance_usd) != null ? _c : 0);
        return `${shortTierName(b.tier_name || b.tier)} \xB7 ${norm}${usd > 0 ? ` \xB7 $${usd.toFixed(2)}` : ""}`;
      }, pushDiscoverPatch = function(patch) {
        latestDiscoverState = __spreadValues(__spreadValues({}, latestDiscoverState), patch);
        try {
          discoverWebview.channel.send("discover-state", latestDiscoverState);
        } catch (e) {
        }
      }, pushRecsPatch = function(patch) {
        latestRecsState = __spreadValues(__spreadValues({}, latestRecsState), patch);
        try {
          animeRecsWebview.channel.send("recs-state", latestRecsState);
        } catch (e) {
        }
        try {
          mangaRecsWebview.channel.send("recs-state", latestRecsState);
        } catch (e) {
        }
      }, openMediaRoute = function(id, typeHint) {
        const t = String(typeHint || "").toLowerCase();
        const isManga = t === "manga" || t === "manhwa" || t === "manhua" || t === "light_novel" || t === "novel" || t === "one_shot" || t === "" && activeMediaKind === "manga";
        ctx.screen.navigateTo(isManga ? "/manga/entry" : "/entry", { id: String(id) });
      }, openSettingsInTray = function(subTab) {
        if (subTab) settingsSubTab.set(subTab);
        errorMsg.set("");
        tray.open();
        tray.update();
      }, openScopedModal = function(mediaId, title, episodeNumber) {
        if (!hasBackendReady()) {
          openSettingsInTray("account");
          ctx.toast.warning("Please connect your AAR API key first.");
          return;
        }
        modalTargetMediaId.set(mediaId);
        modalTargetTitle.set(title || (mediaId > 0 ? `AniList #${mediaId}` : "Anime"));
        modalTargetEpisode.set(episodeNumber && episodeNumber > 0 ? episodeNumber : null);
        modalError.set("");
        modalAnswer.set("");
        modalScenes.set([]);
        modalQueryRef.setValue("");
        episodeModal.open();
        episodeModal.update();
      }, syncActiveRoute = function(pathname, searchParams) {
        var _a2, _b;
        const cleanPath = (pathname || "").split("?")[0].replace(/\/+$/, "") || "/";
        const p = prefsState.get();
        if ((cleanPath === "/entry" || cleanPath === "/manga/entry") && (searchParams == null ? void 0 : searchParams.id)) {
          const kind = cleanPath === "/manga/entry" ? "manga" : "anime";
          const mid = Number(searchParams.id);
          if (Number.isFinite(mid) && mid > 0) {
            if (kind === "anime") {
              animeRecsVisible = setWebviewVisible(animeRecsWebview, animeRecsVisible, p.recsMode !== "seanime_only" && p.enableAnimeRecs);
            } else {
              mangaRecsVisible = setWebviewVisible(mangaRecsWebview, mangaRecsVisible, p.recsMode !== "seanime_only" && p.enableMangaRecs);
            }
            if (nativeRecsCtrl) ctx.setTimeout(() => nativeRecsCtrl == null ? void 0 : nativeRecsCtrl.apply(), 250);
            const changed = mid !== activeMediaId || kind !== activeMediaKind;
            if (changed) {
              activeMediaId = mid;
              activeMediaKind = kind;
              activeMediaTitle = "";
              activeMediaLoaded = false;
              const effectiveScope = kind === "manga" ? "manga" : "anime";
              const cached = p.cacheTtlMinutes > 0 ? ctx.cache.get(`aar_recs_v4_${kind}_${mid}_${effectiveScope}_${p.recLimit}_${p.useTags}_${p.recMinScore}_${p.weightPreset}`) : null;
              const hasCached = Array.isArray(cached) && cached.length > 0;
              if (hasCached) activeMediaLoaded = true;
              pushRecsPatch({
                mediaId: mid,
                kind,
                title: "",
                hasKey: hasBackendReady(),
                autoLoad: p.autoLoadAnimeRecs,
                scope: effectiveScope,
                showSearchButton: p.enableInAnimeSearch,
                loaded: hasCached,
                loading: false,
                error: "",
                items: hasCached ? cached : [],
                showInAnimeSearch: false,
                iaLoading: false,
                iaError: "",
                iaAnswer: "",
                iaScenes: []
              });
            }
          }
        } else if (cleanPath === "/discover") {
          discoverVisible = setWebviewVisible(
            discoverWebview,
            discoverVisible,
            p.enableDiscoverBar && discoverActiveTab !== "schedule"
          );
          pushDiscoverPatch({
            hasKey: hasBackendReady(),
            badge: isLocalMode() ? localStatusInfo.get() ? `Local \xB7 ${fmtNum(((_b = (_a2 = localStatusInfo.get()) == null ? void 0 : _a2.store) == null ? void 0 : _b.works_count) || 0)} works` : "Local Offline" : balanceInfo.get() ? formatBalanceBadge(balanceInfo.get()) : getStoredApiKey() ? "Connected" : "Key Required",
            scope: p.searchScope,
            localCount: getLocalAniListIds().rawIds.length,
            tabs: { foryou: p.discoverShowForYou, scenes: p.discoverShowScenes, semantic: p.discoverShowSemantic },
            theme: buildThemePayload(p)
          });
          if (checkDiscoverTabsFn) checkDiscoverTabsFn();
        }
      }, wireRecsWebview = function(wv) {
        wv.channel.on("recs-ready", () => {
          try {
            const st = ctx.screen.state().get();
            if (st == null ? void 0 : st.pathname) syncActiveRoute(st.pathname, st.searchParams);
          } catch (e) {
          }
          const p = prefsState.get();
          pushRecsPatch(__spreadProps(__spreadValues({}, latestRecsState), {
            hasKey: hasBackendReady(),
            autoLoad: p.autoLoadAnimeRecs,
            showSearchButton: p.enableInAnimeSearch,
            theme: buildThemePayload(p)
          }));
        });
        wv.channel.on("open-settings", (payload) => openSettingsInTray((payload == null ? void 0 : payload.tab) || "account"));
        wv.channel.on("open-entry", (payload) => {
          const id = Number((payload == null ? void 0 : payload.id) || 0);
          if (id > 0) openMediaRoute(id);
        });
        wv.channel.on("load-recs", (payload) => {
          if (activeMediaId > 0) void loadInlineAnimeRecs(activeMediaId, Boolean(payload == null ? void 0 : payload.force));
        });
        wv.channel.on("in-anime-search", (payload) => __async(null, null, function* () {
          const client = makeClient();
          if (!client || activeMediaId <= 0) return;
          const kind = (payload == null ? void 0 : payload.kind) === "lore" ? "lore" : "scenes";
          const q = String((payload == null ? void 0 : payload.query) || "").trim();
          if (!q) return;
          pushRecsPatch({ iaLoading: true, iaError: "", iaAnswer: "", iaScenes: [] });
          try {
            const opts = { limit: 6, granularity: "scene", work_id: `anilist:${activeMediaId}` };
            if (kind === "lore") {
              const data = yield client.loreAsk(q, opts);
              pushRecsPatch({ iaLoading: false, iaAnswer: String((data == null ? void 0 : data.answer) || "No grounded answer found."), iaScenes: (Array.isArray(data == null ? void 0 : data.results) ? data.results : []).map(sanitizeSceneItem) });
            } else {
              const data = yield client.advancedSearch(q, opts);
              pushRecsPatch({ iaLoading: false, iaScenes: (Array.isArray(data == null ? void 0 : data.results) ? data.results : []).map(sanitizeSceneItem) });
            }
            void refreshBalance(true);
          } catch (err) {
            pushRecsPatch({ iaLoading: false, iaError: formatSdkError(err) });
          }
        }));
      }, applyModules = function(p) {
        const allowAnimeAar = isAarRecsAllowed("anime", p);
        const allowMangaAar = isAarRecsAllowed("manga", p);
        setActionMounted("similar", similarBtn, p.enableSimilarButton && allowAnimeAar);
        setActionMounted("mangaSimilar", mangaSimilarBtn, p.enableSimilarButton && allowMangaAar);
        setActionMounted("searchAnime", searchAnimeBtn, p.enableInAnimeSearch);
        setActionMounted("epCard", epCardAction, p.enableEpisodeMenu);
        for (let i = 0; i < gridActions.length; i++) {
          setActionMounted(`grid-${i}`, gridActions[i], p.enableEpisodeMenu);
        }
        discoverVisible = setWebviewVisible(discoverWebview, discoverVisible, p.enableDiscoverBar && discoverActiveTab !== "schedule");
        animeRecsVisible = setWebviewVisible(animeRecsWebview, animeRecsVisible, allowAnimeAar);
        mangaRecsVisible = setWebviewVisible(mangaRecsWebview, mangaRecsVisible, allowMangaAar);
        if (nativeRecsCtrl) nativeRecsCtrl.apply();
        if (paletteEnabledState !== p.enableCommandPalette) {
          paletteEnabledState = p.enableCommandPalette;
          try {
            palette.setItems(p.enableCommandPalette ? paletteItems : []);
          } catch (e) {
          }
        }
      }, clearApiKey = function() {
        $storage.set(STORAGE_API_KEY, "");
        apiKeyState.set("");
        apiKeyInput.setValue("");
        balanceInfo.set(null);
        statusMsg.set("API key removed.");
        errorMsg.set("");
        pushDiscoverPatch({ hasKey: false, badge: "Key Required", results: [] });
        pushRecsPatch({ hasKey: false, loaded: false, items: [], error: "" });
        tray.update();
      }, collectAniListWorksForLocalIndex = function() {
        var _a2, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
        const out = [];
        const seen = {};
        try {
          const col = $anilist.getAnimeCollection(false);
          const lists = ((_a2 = col == null ? void 0 : col.MediaListCollection) == null ? void 0 : _a2.lists) || [];
          for (let i = 0; i < lists.length; i++) {
            const entries = ((_b = lists[i]) == null ? void 0 : _b.entries) || [];
            for (let j = 0; j < entries.length; j++) {
              const m = (_c = entries[j]) == null ? void 0 : _c.media;
              const id = Number((m == null ? void 0 : m.id) || 0);
              if (!id || seen[String(id)]) continue;
              seen[String(id)] = true;
              out.push({
                anilist_id: id,
                mal_id: (m == null ? void 0 : m.idMal) || null,
                type: "anime",
                format: (m == null ? void 0 : m.format) || "TV",
                title: ((_d = m == null ? void 0 : m.title) == null ? void 0 : _d.userPreferred) || ((_e = m == null ? void 0 : m.title) == null ? void 0 : _e.romaji) || ((_f = m == null ? void 0 : m.title) == null ? void 0 : _f.english) || `#${id}`,
                title_english: ((_g = m == null ? void 0 : m.title) == null ? void 0 : _g.english) || "",
                description: (m == null ? void 0 : m.description) || "",
                genres: Array.isArray(m == null ? void 0 : m.genres) ? m.genres : [],
                release_year: (m == null ? void 0 : m.seasonYear) || ((_h = m == null ? void 0 : m.startDate) == null ? void 0 : _h.year) || null,
                score: (_j = (_i = m == null ? void 0 : m.averageScore) != null ? _i : m == null ? void 0 : m.meanScore) != null ? _j : null,
                popularity: (m == null ? void 0 : m.popularity) || 0,
                is_adult: Boolean(m == null ? void 0 : m.isAdult),
                image_url: ((_k = m == null ? void 0 : m.coverImage) == null ? void 0 : _k.large) || ((_l = m == null ? void 0 : m.coverImage) == null ? void 0 : _l.medium) || ""
              });
            }
          }
        } catch (e) {
        }
        return out;
      }, localSidecarCall = function(method, path, body, timeoutSec = 30) {
        const url = normalizeLocalUrl(localUrlInput.current || prefsState.get().localServerUrl) + path;
        const opts = { method, headers: { "Content-Type": "application/json" }, timeout: timeoutSec };
        if (body !== void 0) opts.body = JSON.stringify(body);
        return ctx.fetch(url, opts).then((res) => {
          const rawP = typeof res.text === "function" ? Promise.resolve(res.text()) : Promise.resolve(String(res.body || "{}"));
          return rawP.then((txt) => {
            let parsed = {};
            if (txt) {
              try {
                parsed = JSON.parse(txt);
              } catch (e) {
                throw new Error(`Invalid JSON from local server (HTTP ${res.status}): ${String(txt).slice(0, 120)}`);
              }
            }
            if (!res.ok) throw new Error((parsed == null ? void 0 : parsed.detail) || `Local server HTTP ${res.status}`);
            return parsed;
          });
        });
      }, refreshLocalStatus = function(silent = false) {
        const url = normalizeLocalUrl(localUrlInput.current || prefsState.get().localServerUrl);
        if (url !== prefsState.get().localServerUrl) updatePrefs({ localServerUrl: url });
        localBusy.set(true);
        errorMsg.set("");
        if (!silent) statusMsg.set("");
        return localSidecarCall("GET", "/local/status").then(
          (st) => {
            var _a2, _b, _c, _d, _e;
            localStatusInfo.set(st);
            const wc = (_b = (_a2 = st == null ? void 0 : st.store) == null ? void 0 : _a2.works_count) != null ? _b : 0;
            pushDiscoverPatch({ hasKey: true, badge: `Local \xB7 ${fmtNum(wc)} works` });
            pushRecsPatch({ hasKey: true });
            if ((_c = st == null ? void 0 : st.models) == null ? void 0 : _c.hardware) {
              localHwInfo.set({ hardware: st.models.hardware, model_fit: st.models.model_fit, install_spec: st.models.install_spec });
            }
            if (!silent) statusMsg.set(`Local server online (${((_d = st == null ? void 0 : st.models) == null ? void 0 : _d.active_embed_backend) || ((_e = st == null ? void 0 : st.models) == null ? void 0 : _e.configured_model_backend) || "auto"}, ${wc} works).`);
          },
          (err) => {
            localStatusInfo.set(null);
            if (!silent) errorMsg.set(`Local server unreachable at ${url}: ${formatSdkError(err)}`);
          }
        ).then(() => {
          localBusy.set(false);
          tray.update();
        });
      }, syncLibraryToLocalIndex = function() {
        localBusy.set(true);
        errorMsg.set("");
        statusMsg.set("Indexing AniList library locally...");
        tray.update();
        const works = collectAniListWorksForLocalIndex();
        if (works.length === 0) {
          errorMsg.set("No AniList anime found in Seanime yet.");
          localBusy.set(false);
          tray.update();
          return Promise.resolve();
        }
        return localSidecarCall("POST", "/local/index", { works }, 300).then(
          (res) => {
            statusMsg.set(`Indexed ${(res == null ? void 0 : res.indexed) || 0} works locally (${(res == null ? void 0 : res.skipped_unchanged) || 0} unchanged, ${(res == null ? void 0 : res.total_in_store) || 0} total).`);
            ctx.toast.success(`Local index updated: ${(res == null ? void 0 : res.total_in_store) || 0} works.`);
            return refreshLocalStatus(true);
          },
          (err) => {
            errorMsg.set(`Local index failed: ${formatSdkError(err)}`);
            localBusy.set(false);
            tray.update();
          }
        );
      }, applyConfigToLocalServer = function(patch) {
        const p = patch ? __spreadValues(__spreadValues({}, prefsState.get()), patch) : prefsState.get();
        if (patch) updatePrefs(patch);
        if (p.engineMode !== "local") return Promise.resolve();
        if (!localStatusInfo.get() && !localServerRunning.get()) {
          statusMsg.set(`Saved locally (${p.localEmbedSize}/${p.localEmbedPrecision}, dim=${p.localEmbedDim}, dev=${p.localDevice}). Will apply when server starts.`);
          tray.update();
          return Promise.resolve();
        }
        return localSidecarCall("POST", "/local/config", {
          model_backend: p.localModelBackend,
          embed_size: p.localEmbedSize,
          embed_precision: p.localEmbedPrecision,
          embed_dim: p.localEmbedDim,
          max_context_chars: p.localMaxContextChars,
          max_query_chars: p.localMaxQueryChars,
          batch_size: p.localBatchSize,
          idle_unload_seconds: p.localIdleUnloadSeconds,
          default_mode: p.localDefaultMode,
          dense_weight: p.localDenseWeight,
          keyword_weight: Number((1 - p.localDenseWeight).toFixed(2)),
          vector_backend: p.localVectorBackend,
          rerank_enabled: p.localRerankEnabled,
          rerank_size: p.localRerankSize,
          rerank_precision: p.localRerankPrecision,
          rerank_top_k: p.localRerankTopK,
          device: p.localDevice,
          auto_gpu_fallback: p.localAutoGpuFallback
        }).then(
          (st) => {
            var _a2;
            localStatusInfo.set(st);
            if ((_a2 = st == null ? void 0 : st.models) == null ? void 0 : _a2.hardware) {
              localHwInfo.set({ hardware: st.models.hardware, model_fit: st.models.model_fit, install_spec: st.models.install_spec });
            }
            statusMsg.set(`Local config saved (${p.localEmbedSize}/${p.localEmbedPrecision}, dim=${p.localEmbedDim}, ctx=${p.localMaxContextChars}, dev=${p.localDevice}).`);
          },
          (err) => {
            errorMsg.set(`Could not update local server config: ${formatSdkError(err)}`);
          }
        ).then(() => {
          tray.update();
        });
      }, decodeBytes = function(raw) {
        if (!raw || raw.length === 0) return "";
        try {
          if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(raw);
        } catch (e) {
        }
        let out = "";
        for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw[i]);
        return out;
      }, cmdOutputText = function(raw) {
        if (!raw) return "";
        if (typeof raw === "string") return raw.trim();
        if (raw.length !== void 0) return decodeBytes(raw).trim();
        return String(raw).trim();
      }, discoverLocalEngineDir = function() {
        const isWin = ($os.platform || "").toLowerCase() === "windows";
        const candidates = [];
        const typed = String(localInstallDirInput.current || "").trim();
        const saved = String(prefsState.get().localInstallDir || "").trim();
        if (typed) candidates.push(typed);
        if (saved) candidates.push(saved);
        candidates.push($filepath.join("..", "aar-seanime", "local-engine"));
        candidates.push($filepath.join(".", "aar-seanime", "local-engine"));
        candidates.push($filepath.join(".", "local-engine"));
        try {
          const c = $os.cacheDir();
          if (c) candidates.push($filepath.join(c, "aar-local"));
        } catch (e) {
        }
        try {
          const h = $os.homeDir();
          if (h) candidates.push($filepath.join(h, "aar-local"));
        } catch (e) {
        }
        for (const cand of candidates) {
          if (!cand) continue;
          if (findBootstrapScript(cand)) {
            try {
              if (isWin && !/^[a-zA-Z]:[\\/]/.test(cand) && !cand.startsWith("\\\\")) {
                const raw = $os.cmd("powershell", "-NoProfile", "-Command", `(Resolve-Path -LiteralPath '${cand.replace(/'/g, "''")}').Path`).output();
                const abs = cmdOutputText(raw);
                if (abs && /^[a-zA-Z]:[\\/]/.test(abs) && findBootstrapScript(abs)) return abs;
              }
            } catch (e) {
            }
            return cand;
          }
        }
        if (typed) return typed;
        try {
          const base = $os.cacheDir() || $os.homeDir() || ".";
          return $filepath.join(base, "aar-local");
        } catch (e) {
          return "aar-local";
        }
      }, resolveInstallDir = function() {
        const resolved = discoverLocalEngineDir();
        if (resolved && findBootstrapScript(resolved) && resolved !== String(localInstallDirInput.current || "").trim()) {
          try {
            localInstallDirInput.setValue(resolved);
          } catch (e) {
          }
        }
        return resolved;
      }, pathExists = function(p) {
        try {
          $os.stat(p);
          return true;
        } catch (e) {
          return false;
        }
      }, findBootstrapScript = function(installDir) {
        const candidates = [
          $filepath.join(installDir, "aar_local", "bootstrap.py"),
          $filepath.join(installDir, "local-engine", "aar_local", "bootstrap.py")
        ];
        for (const c of candidates) {
          if (pathExists(c)) return c;
        }
        return "";
      }, findVenvPython = function(installDir) {
        const isWin = ($os.platform || "").toLowerCase() === "windows";
        const candidates = isWin ? [
          $filepath.join(installDir, ".venv", "Scripts", "python.exe"),
          $filepath.join(installDir, "local-engine", ".venv", "Scripts", "python.exe")
        ] : [
          $filepath.join(installDir, ".venv", "bin", "python"),
          $filepath.join(installDir, "local-engine", ".venv", "bin", "python")
        ];
        for (const c of candidates) {
          if (pathExists(c)) return c;
        }
        return "";
      }, findSystemPython = function() {
        const isWin = ($os.platform || "").toLowerCase() === "windows";
        const trials = isWin ? [{ cmd: "py", preArgs: ["-3.12"] }, { cmd: "py", preArgs: ["-3"] }, { cmd: "python3", preArgs: [] }, { cmd: "python", preArgs: [] }] : [{ cmd: "python3", preArgs: [] }, { cmd: "python", preArgs: [] }];
        for (const t of trials) {
          try {
            const out = cmdOutputText($os.cmd(t.cmd, ...t.preArgs, "-c", "import sys; print(sys.version_info[0])").output());
            if (out.startsWith("3")) return t;
          } catch (e) {
          }
        }
        return { cmd: isWin ? "py" : "python3", preArgs: isWin ? ["-3"] : [] };
      }, parseLocalPort = function(urlStr) {
        const m = String(urlStr || "").match(/:(\d+)/);
        return m ? m[1] : "43220";
      }, detectLocalHardware = function() {
        const typedDir = String(localInstallDirInput.current || "").trim();
        const dir = typedDir || resolveInstallDir();
        localBusy.set(true);
        errorMsg.set("");
        statusMsg.set("Probing GPU, VRAM, RAM & disk...");
        tray.update();
        const finish = () => {
          localBusy.set(false);
          tray.update();
        };
        localSidecarCall("GET", "/local/hardware?refresh=true").then(
          (hwResp) => {
            var _a2;
            if (hwResp && hwResp.hardware) {
              localHwInfo.set(hwResp);
              statusMsg.set(((_a2 = hwResp.model_fit) == null ? void 0 : _a2.reason) || "Hardware detected via live sidecar.");
              finish();
              return;
            }
            runColdProbe(dir, finish);
          },
          () => {
            runColdProbe(dir, finish);
          }
        );
      }, runColdProbe = function(dir, finish) {
        try {
          const boot = findBootstrapScript(dir);
          if (!boot) {
            errorMsg.set(`bootstrap.py not found in "${dir}". Paste your local-engine folder path in 'Local Engine Dir' above and click Detect GPU.`);
            finish();
            return;
          }
          if (dir !== prefsState.get().localInstallDir) updatePrefs({ localInstallDir: dir });
          const p = prefsState.get();
          const venvPy = findVenvPython(dir);
          const py = venvPy ? { cmd: venvPy, preArgs: [] } : findSystemPython();
          const args = [
            ...py.preArgs,
            boot,
            "probe",
            "--install-dir",
            dir,
            "--embed-size",
            p.localEmbedSize,
            "--embed-precision",
            p.localEmbedPrecision,
            "--device",
            p.localDevice
          ];
          if (p.localRerankEnabled) args.push("--with-rerank");
          const buf = [];
          const ac = $osExtra.asyncCmd(py.cmd, ...args);
          ac.run((data, err, exitCode) => {
            var _a2;
            if (data) buf.push(decodeBytes(data));
            if (err) buf.push(decodeBytes(err));
            if (exitCode !== void 0) {
              try {
                const joined = buf.join("").trim();
                const jStart = joined.indexOf("{");
                if (jStart >= 0) {
                  const parsed = JSON.parse(joined.slice(jStart));
                  const normalized = {
                    hardware: parsed.hardware,
                    model_fit: parsed.model_fit || parsed.fit,
                    install_spec: parsed.install_spec
                  };
                  localHwInfo.set(normalized);
                  statusMsg.set(((_a2 = normalized.model_fit) == null ? void 0 : _a2.reason) || "Hardware probe complete.");
                } else {
                  errorMsg.set(`Probe failed (exit ${exitCode}): ${joined.slice(0, 220)}`);
                }
              } catch (e) {
                errorMsg.set(`Probe parse error: ${formatSdkError(e)}`);
              }
              finish();
            }
          });
        } catch (err) {
          errorMsg.set(`Hardware detection failed: ${formatSdkError(err)}`);
          finish();
        }
      }, autoSetupLocalEngine = function() {
        const dir = resolveInstallDir();
        const boot = findBootstrapScript(dir);
        if (!boot) {
          errorMsg.set(`Cannot auto-setup: bootstrap.py not found in "${dir}". Paste your local-engine folder path in 'Local Engine Dir' first.`);
          tray.update();
          return;
        }
        if (dir !== prefsState.get().localInstallDir) updatePrefs({ localInstallDir: dir });
        const p = prefsState.get();
        const venvPy = findVenvPython(dir);
        const py = venvPy ? { cmd: venvPy, preArgs: [] } : findSystemPython();
        const args = [
          ...py.preArgs,
          boot,
          "setup",
          "--install-dir",
          dir,
          "--embed-size",
          p.localEmbedSize,
          "--embed-precision",
          p.localEmbedPrecision,
          "--device",
          p.localDevice,
          "--flavor",
          "auto"
        ];
        if (p.localRerankEnabled) args.push("--with-rerank");
        localBusy.set(true);
        errorMsg.set("");
        localSetupPct.set(3);
        localSetupStage.set("starting");
        localSetupLog.set("Starting automatic environment setup...");
        tray.update();
        let lineBuf = "";
        try {
          const ac = $osExtra.asyncCmd(py.cmd, ...args);
          ac.run((data, err, exitCode) => {
            const chunk = decodeBytes(data) + decodeBytes(err);
            if (chunk) {
              lineBuf += chunk;
              const lines = lineBuf.split(/\r?\n/);
              lineBuf = lines.pop() || "";
              for (const ln of lines) {
                const t = ln.trim();
                if (!t) continue;
                if (t.startsWith("{") && t.endsWith("}")) {
                  try {
                    const ev = JSON.parse(t);
                    if (typeof ev.pct === "number") localSetupPct.set(ev.pct);
                    if (ev.stage) localSetupStage.set(String(ev.stage));
                    if (ev.msg) localSetupLog.set(String(ev.msg));
                    if (ev.hardware && (ev.model_fit || ev.fit)) {
                      localHwInfo.set({ hardware: ev.hardware, model_fit: ev.model_fit || ev.fit, install_spec: ev.install_spec });
                    }
                    tray.update();
                    continue;
                  } catch (e) {
                  }
                }
                localSetupLog.set(t.slice(0, 180));
              }
            }
            if (exitCode !== void 0) {
              if (exitCode === 0) {
                localSetupPct.set(100);
                localSetupStage.set("done");
                statusMsg.set("Environment & model installed! Click 'Start Server' to run locally.");
                ctx.toast.success("AAR Local Engine is ready!");
              } else {
                errorMsg.set(`Auto-setup exited with code ${exitCode}: ${localSetupLog.get()}`);
              }
              localBusy.set(false);
              tray.update();
            }
          });
        } catch (err) {
          errorMsg.set(`Auto-setup failed: ${formatSdkError(err)}`);
          localBusy.set(false);
          tray.update();
        }
      }, startManagedLocalServer = function() {
        if (localServerRunning.get() && localStatusInfo.get()) {
          statusMsg.set("Local server is already online.");
          tray.update();
          return;
        }
        const dir = resolveInstallDir();
        const venvPy = findVenvPython(dir);
        const boot = findBootstrapScript(dir);
        if (!venvPy || !boot) {
          errorMsg.set("Environment not installed yet. Click 'Auto-Setup Env & Model' first.");
          tray.update();
          return;
        }
        const p = prefsState.get();
        const port = parseLocalPort(localUrlInput.current || p.localServerUrl);
        const args = [
          boot,
          "serve",
          "--install-dir",
          dir,
          "--host",
          "127.0.0.1",
          "--port",
          port,
          "--model-backend",
          p.localModelBackend,
          "--embed-size",
          p.localEmbedSize,
          "--embed-precision",
          p.localEmbedPrecision,
          "--embed-dim",
          String(p.localEmbedDim),
          "--max-context-chars",
          String(p.localMaxContextChars),
          "--vector-backend",
          p.localVectorBackend,
          "--device",
          p.localDevice,
          ...p.localRerankEnabled ? ["--rerank"] : []
        ];
        let ac;
        try {
          ac = $osExtra.asyncCmd(venvPy, ...args);
        } catch (err) {
          errorMsg.set(`Failed to prepare server command: ${formatSdkError(err)}`);
          tray.update();
          return;
        }
        localServerProc = ac.getCommand();
        localServerRunning.set(true);
        errorMsg.set("");
        localSetupStage.set("booting");
        localSetupLog.set(`Launching ${venvPy}...`);
        statusMsg.set(`Starting local engine on 127.0.0.1:${port}...`);
        tray.update();
        try {
          ac.run((data, err, exitCode) => {
            const outMsg = decodeBytes(data).trim();
            const errMsg = decodeBytes(err).trim();
            if (errMsg) localSetupLog.set(errMsg.slice(0, 180));
            else if (outMsg) localSetupLog.set(outMsg.slice(0, 180));
            if (exitCode !== void 0) {
              localServerProc = null;
              localServerRunning.set(false);
              localStatusInfo.set(null);
              if (exitCode !== 0) {
                errorMsg.set(`Local server exited (${exitCode}): ${localSetupLog.get() || "no output"}`);
              } else {
                statusMsg.set("Local server stopped cleanly.");
              }
              tray.update();
            }
          });
        } catch (err) {
          localServerProc = null;
          localServerRunning.set(false);
          errorMsg.set(`Could not launch server: ${formatSdkError(err)}`);
          tray.update();
          return;
        }
        const checkOnline = (attempt) => {
          if (!localServerRunning.get() && attempt > 0) return;
          localSidecarCall("GET", "/local/status", void 0, 10).then(
            (st) => {
              var _a2, _b, _c, _d, _e, _f;
              localStatusInfo.set(st);
              localServerRunning.set(true);
              localSetupStage.set("online");
              if ((_a2 = st == null ? void 0 : st.models) == null ? void 0 : _a2.hardware) {
                localHwInfo.set({ hardware: st.models.hardware, model_fit: st.models.model_fit, install_spec: st.models.install_spec });
              }
              pushDiscoverPatch({ hasKey: true, badge: `Local \xB7 ${fmtNum(((_b = st == null ? void 0 : st.store) == null ? void 0 : _b.works_count) || 0)} works` });
              pushRecsPatch({ hasKey: true });
              statusMsg.set(`Local server online (${((_c = st == null ? void 0 : st.store) == null ? void 0 : _c.vector_backend) || "qdrant"}, ${((_f = (_e = (_d = st == null ? void 0 : st.models) == null ? void 0 : _d.model_fit) == null ? void 0 : _e.recommended_device) == null ? void 0 : _f.toUpperCase()) || "AUTO"}).`);
              void applyConfigToLocalServer();
              tray.update();
            },
            () => {
              if (attempt < 8 && localServerRunning.get()) {
                ctx.setTimeout(() => checkOnline(attempt + 1), 1500);
              } else if (localServerRunning.get() && !localStatusInfo.get()) {
                errorMsg.set(`Server didn't respond on 127.0.0.1:${port}. Last log: ${localSetupLog.get()}`);
                tray.update();
              }
            }
          );
        };
        ctx.setTimeout(() => checkOnline(0), 1500);
      }, stopManagedLocalServer = function() {
        localSidecarCall("POST", "/local/shutdown", {}).then(() => null, () => null).then(() => {
          var _a2;
          try {
            (_a2 = localServerProc == null ? void 0 : localServerProc.process) == null ? void 0 : _a2.kill();
          } catch (e) {
          }
          localServerProc = null;
          localServerRunning.set(false);
          localStatusInfo.set(null);
          statusMsg.set("Background server stopped & VRAM released.");
          tray.update();
        });
      }, resetLocalAiDefaults = function() {
        const defaults = {
          localModelBackend: DEFAULT_PREFS.localModelBackend,
          localEmbedSize: DEFAULT_PREFS.localEmbedSize,
          localEmbedPrecision: DEFAULT_PREFS.localEmbedPrecision,
          localEmbedDim: DEFAULT_PREFS.localEmbedDim,
          localMaxContextChars: DEFAULT_PREFS.localMaxContextChars,
          localMaxQueryChars: DEFAULT_PREFS.localMaxQueryChars,
          localBatchSize: DEFAULT_PREFS.localBatchSize,
          localIdleUnloadSeconds: DEFAULT_PREFS.localIdleUnloadSeconds,
          localDefaultMode: DEFAULT_PREFS.localDefaultMode,
          localDenseWeight: DEFAULT_PREFS.localDenseWeight,
          localVectorBackend: DEFAULT_PREFS.localVectorBackend,
          localRerankEnabled: DEFAULT_PREFS.localRerankEnabled,
          localRerankSize: DEFAULT_PREFS.localRerankSize,
          localRerankPrecision: DEFAULT_PREFS.localRerankPrecision,
          localRerankTopK: DEFAULT_PREFS.localRerankTopK,
          localDevice: DEFAULT_PREFS.localDevice,
          localAutoGpuFallback: DEFAULT_PREFS.localAutoGpuFallback
        };
        updatePrefs(defaults);
        localSidecarCall("POST", "/local/config/reset", {}).then((r) => {
          if (r) localStatusInfo.set(r);
        }, () => null).then(() => {
          statusMsg.set("Local AI settings reset to smart defaults.");
          ctx.toast.success("AI settings reset to defaults.");
          tray.update();
        });
      }, pillGroup = function(keyPrefix, label, options, current, onPick) {
        return tray.stack({
          gap: 1,
          style: { gap: "4px" },
          items: [
            tray.text({ text: label, style: { fontSize: "11px", color: "#9ca3af", fontWeight: "500" } }),
            tray.flex({
              direction: "row",
              style: { gap: "4px", flexWrap: "wrap" },
              items: options.map((opt, idx) => {
                const active = current === opt.value;
                return tray.button({
                  label: opt.label,
                  size: "xs",
                  intent: "gray-subtle",
                  onClick: ctx.eventHandler(`aar-opt-${keyPrefix}-${idx}`, () => onPick(opt.value)),
                  style: {
                    height: "24px",
                    padding: "0 9px",
                    fontSize: "11px",
                    borderRadius: "6px",
                    boxShadow: "none",
                    backgroundColor: active ? "rgba(97,82,223,0.22)" : "#121218",
                    border: active ? "1px solid rgba(129,140,248,0.5)" : "1px solid rgba(255,255,255,0.08)",
                    color: active ? "#e0e7ff" : "#a1a1aa"
                  }
                });
              })
            })
          ]
        });
      }, prefSwitch = function(key, label, value, onToggle) {
        return tray.switch({ label, size: "sm", side: "left", value, onChange: ctx.eventHandler(`aar-sw-${key}`, onToggle) });
      }, renderMetricTile = function(label, value, sub, accentColor) {
        return tray.div({
          style: { flex: "1 1 0%", minWidth: "0", padding: "8px 10px", borderRadius: "8px", backgroundColor: "#0c0c10", border: "1px solid rgba(255,255,255,0.06)" },
          items: [
            tray.text({ text: label, style: { fontSize: "10.5px", color: "#9ca3af", marginBottom: "2px" } }),
            tray.text({ text: value, style: { fontSize: "13.5px", fontWeight: "600", color: accentColor || "#f4f4f5", fontVariantNumeric: "tabular-nums", lineHeight: "1.2" } }),
            ...sub ? [tray.text({ text: sub, style: { fontSize: "10px", color: "#71717a", marginTop: "2px", fontVariantNumeric: "tabular-nums" } })] : []
          ]
        });
      };
      let _a;
      const adaptedFetch = createSeanimeFetchAdapter(ctx);
      const prefsState = ctx.state(loadPrefs());
      const apiKeyState = ctx.state(getStoredApiKey());
      const settingsSubTab = ctx.state("account");
      const loading = ctx.state(false);
      const localBusy = ctx.state(false);
      const localStatusInfo = ctx.state(null);
      const localHwInfo = ctx.state(null);
      const localSetupPct = ctx.state(0);
      const localSetupStage = ctx.state("");
      const localSetupLog = ctx.state("");
      const localServerRunning = ctx.state(false);
      let localServerProc = null;
      const errorMsg = ctx.state("");
      const statusMsg = ctx.state("");
      const balanceInfo = ctx.state(null);
      const apiKeyInput = ctx.fieldRef(getStoredApiKey());
      const localUrlInput = ctx.fieldRef(prefsState.get().localServerUrl || "http://127.0.0.1:43220");
      const localInstallDirInput = ctx.fieldRef(prefsState.get().localInstallDir || "");
      const modalTargetMediaId = ctx.state(0);
      const modalTargetTitle = ctx.state("");
      const modalTargetEpisode = ctx.state(null);
      const modalLoading = ctx.state(false);
      const modalError = ctx.state("");
      const modalAnswer = ctx.state("");
      const modalScenes = ctx.state([]);
      const modalQueryRef = ctx.fieldRef("");
      let playingMediaId = 0;
      let playingMediaTitle = "";
      let playingEpisodeNumber = 0;
      let isCurrentlyPlaying = false;
      try {
        ctx.playback.registerEventListener((ev) => {
          var _a2, _b, _c;
          if ((ev == null ? void 0 : ev.isVideoStarted) || (ev == null ? void 0 : ev.isStreamStarted)) isCurrentlyPlaying = true;
          if ((ev == null ? void 0 : ev.isVideoStopped) || (ev == null ? void 0 : ev.isStreamStopped) || (ev == null ? void 0 : ev.isVideoCompleted) || (ev == null ? void 0 : ev.isStreamCompleted)) isCurrentlyPlaying = false;
          if ((_a2 = ev == null ? void 0 : ev.state) == null ? void 0 : _a2.mediaId) playingMediaId = Number(ev.state.mediaId);
          if ((_b = ev == null ? void 0 : ev.state) == null ? void 0 : _b.mediaTitle) playingMediaTitle = String(ev.state.mediaTitle);
          if ((_c = ev == null ? void 0 : ev.state) == null ? void 0 : _c.episodeNumber) playingEpisodeNumber = Number(ev.state.episodeNumber);
        });
      } catch (e) {
      }
      let activeMediaId = 0;
      let activeMediaKind = "anime";
      let activeMediaTitle = "";
      let activeMediaLoaded = false;
      let discoverActiveTab = "anime";
      let balanceInFlight = false;
      let lastBalanceAt = 0;
      let discoverVisible = true;
      let animeRecsVisible = true;
      let mangaRecsVisible = true;
      const mountedFlags = {};
      const initPrefs = prefsState.get();
      let latestRecsState = {
        mediaId: 0,
        kind: "anime",
        title: "",
        hasKey: hasBackendReady(),
        autoLoad: initPrefs.autoLoadAnimeRecs,
        scope: initPrefs.recScope,
        showMatchBadge: initPrefs.showMatchBadge,
        showSearchButton: initPrefs.enableInAnimeSearch,
        loaded: false,
        loading: false,
        error: "",
        items: [],
        theme: buildThemePayload(initPrefs),
        showInAnimeSearch: false,
        iaLoading: false,
        iaError: "",
        iaAnswer: "",
        iaScenes: []
      };
      let latestDiscoverState = {
        hasKey: hasBackendReady(),
        badge: isLocalMode() ? "Local Offline" : "Key Required",
        scope: initPrefs.searchScope,
        localCount: getLocalAniListIds().rawIds.length,
        localOnly: initPrefs.defaultLocalOnly,
        nsfw: initPrefs.includeNsfw,
        showMatchBadge: initPrefs.showMatchBadge,
        tabs: { foryou: initPrefs.discoverShowForYou, scenes: initPrefs.discoverShowScenes, semantic: initPrefs.discoverShowSemantic },
        theme: buildThemePayload(initPrefs)
      };
      const tray = ctx.newTray({
        iconUrl: ICON_URL,
        withContent: true,
        width: "468px",
        minHeight: "180px"
      });
      const episodeModal = ctx.newModal({
        title: "AAR Scene & Lore Search",
        description: "Search inside the current anime or episode with timestamped results."
      });
      const discoverWebview = ctx.newWebview({
        slot: "after-discover-screen-header",
        fullWidth: true,
        autoHeight: true,
        style: "background: transparent; color-scheme: dark; border: none;"
      });
      discoverWebview.setContent(() => buildDiscoverWebviewHtml());
      const animeRecsWebview = ctx.newWebview({
        slot: "anime-screen-bottom",
        fullWidth: true,
        autoHeight: true,
        style: "background: transparent; color-scheme: dark; border: none;"
      });
      animeRecsWebview.setContent(() => buildAnimeRecsWebviewHtml());
      const mangaRecsWebview = ctx.newWebview({
        slot: "manga-entry-screen-bottom",
        fullWidth: true,
        autoHeight: true,
        style: "background: transparent; color-scheme: dark; border: none;"
      });
      mangaRecsWebview.setContent(() => buildAnimeRecsWebviewHtml());
      let applyModulesFn = null;
      let refreshSearchPageFn = null;
      function runModalSearch(kind) {
        return __async(this, null, function* () {
          const client = makeClient();
          if (!client) {
            openSettingsInTray("account");
            return;
          }
          const q = (modalQueryRef.current || "").trim();
          if (!q) {
            modalError.set("Enter a scene description or question.");
            episodeModal.update();
            return;
          }
          const mid = modalTargetMediaId.get();
          const ep = modalTargetEpisode.get();
          modalLoading.set(true);
          modalError.set("");
          modalAnswer.set("");
          episodeModal.update();
          try {
            const opts = { limit: 8, granularity: "scene" };
            if (mid > 0) opts.work_id = `anilist:${mid}`;
            if (ep !== null && ep > 0) opts.episode_number = ep;
            if (kind === "lore") {
              const data = yield client.loreAsk(q, opts);
              modalAnswer.set(String((data == null ? void 0 : data.answer) || "No grounded answer found."));
              modalScenes.set((Array.isArray(data == null ? void 0 : data.results) ? data.results : []).map(sanitizeSceneItem));
            } else {
              const data = yield client.advancedSearch(q, opts);
              modalScenes.set((Array.isArray(data == null ? void 0 : data.results) ? data.results : []).map(sanitizeSceneItem));
            }
            void refreshBalance(true);
          } catch (err) {
            modalError.set(formatSdkError(err));
          } finally {
            modalLoading.set(false);
            episodeModal.update();
          }
        });
      }
      function refreshBalance(silent = true) {
        return __async(this, null, function* () {
          if (isLocalMode()) {
            yield refreshLocalStatus(silent);
            return null;
          }
          const key = getStoredApiKey();
          const client = makeClient(key);
          if (!client) {
            balanceInfo.set(null);
            pushDiscoverPatch({ hasKey: false, badge: "Key Required", localCount: getLocalAniListIds().rawIds.length });
            pushRecsPatch({ hasKey: false });
            return null;
          }
          if (balanceInFlight) return balanceInfo.get();
          const now = Date.now();
          if (silent && now - lastBalanceAt < 1e4) return balanceInfo.get();
          balanceInFlight = true;
          lastBalanceAt = now;
          try {
            const snap = yield client.getBalance();
            balanceInfo.set(snap);
            const badge = formatBalanceBadge(snap);
            pushDiscoverPatch({ hasKey: true, badge, localCount: getLocalAniListIds().rawIds.length });
            pushRecsPatch({ hasKey: true });
            if (!silent) statusMsg.set("Balance refreshed.");
            return snap;
          } catch (err) {
            if (!silent) {
              errorMsg.set(formatSdkError(err));
            }
            return null;
          } finally {
            balanceInFlight = false;
            tray.update();
          }
        });
      }
      function loadInlineAnimeRecs(mediaId, force = false) {
        return __async(this, null, function* () {
          if (!mediaId || mediaId <= 0) return;
          if (!force && activeMediaLoaded && activeMediaId === mediaId) return;
          const client = makeClient();
          if (!client) {
            pushRecsPatch({ mediaId, hasKey: false, loaded: false, loading: false, items: [], error: "" });
            return;
          }
          const p = prefsState.get();
          const wp = WEIGHT_PRESETS[p.weightPreset] || WEIGHT_PRESETS.vibe;
          const effectiveScope = activeMediaKind === "manga" ? "manga" : "anime";
          const cacheKey = `aar_recs_v4_${activeMediaKind}_${mediaId}_${effectiveScope}_${p.recLimit}_${p.useTags}_${p.recMinScore}_${p.weightPreset}`;
          if (!force && p.cacheTtlMinutes > 0) {
            const cached = ctx.cache.get(cacheKey);
            if (Array.isArray(cached) && cached.length > 0) {
              activeMediaLoaded = true;
              pushRecsPatch({ mediaId, kind: activeMediaKind, title: activeMediaTitle, scope: effectiveScope, hasKey: true, loaded: true, loading: false, error: "", items: cached });
              return;
            }
          }
          activeMediaLoaded = true;
          pushRecsPatch({ mediaId, kind: activeMediaKind, title: activeMediaTitle, scope: effectiveScope, hasKey: true, loading: true, error: "" });
          try {
            const recBody = {
              seed_work_ids: [`anilist:${mediaId}`],
              exclude_same_franchise: p.excludeSameFranchise,
              include_adult: p.includeNsfw,
              use_tags: p.useTags,
              required_ids: ["anilist"],
              target_scope: effectiveScope,
              weights: { story: wp.story, vibe: wp.vibe, strengths: wp.strengths },
              limit: p.recLimit
            };
            if (activeMediaKind === "manga") recBody.catalog = "all_sfw";
            if (p.recMinScore > 0) recBody.scope = { min_score: p.recMinScore, required_ids: ["anilist"] };
            const data = yield client.request("POST", "/v2/recommend", { body: recBody });
            const raw = Array.isArray(data == null ? void 0 : data.recommendations) ? data.recommendations : Array.isArray(data == null ? void 0 : data.results) ? data.results : [];
            const items = raw.map(sanitizeCardItem).filter((x) => Number((x == null ? void 0 : x.anilist_id) || 0) > 0);
            if (p.cacheTtlMinutes > 0) ctx.cache.set(cacheKey, items, { ttl: p.cacheTtlMinutes * 60 * 1e3 });
            if (activeMediaId === mediaId) {
              pushRecsPatch({ mediaId, kind: activeMediaKind, title: activeMediaTitle, scope: effectiveScope, hasKey: true, loaded: true, loading: false, error: "", items });
              ctx.setTimeout(() => {
                void scrollToAnimePageBottom(ctx);
              }, 120);
            }
            void refreshBalance(true);
          } catch (err) {
            activeMediaLoaded = false;
            if (activeMediaId === mediaId) {
              pushRecsPatch({ mediaId, kind: activeMediaKind, title: activeMediaTitle, hasKey: hasBackendReady(), loaded: false, loading: false, error: formatSdkError(err) });
            }
          }
        });
      }
      function runForYouSeedsInDiscover(autoFallback = true) {
        return __async(this, null, function* () {
          const client = makeClient();
          if (!client) {
            pushDiscoverPatch({ hasKey: false, loading: false, resultMode: "foryou", error: `API key required. Sign up at ${SIGNUP_URL}` });
            return;
          }
          const p = prefsState.get();
          const wp = WEIGHT_PRESETS[p.weightPreset] || WEIGHT_PRESETS.vibe;
          const effectiveScope = discoverActiveTab === "manga" ? "manga" : "anime";
          const seeds = extractWatchlistSeeds(p);
          if (seeds.positiveIds.length === 0) {
            if (autoFallback && p.discoverShowSemantic) {
              pushDiscoverPatch({ loading: false, positiveSeeds: [], negativeSeeds: [], excludedCount: 0, fallbackToMode: "semantic" });
            } else {
              pushDiscoverPatch({ loading: false, resultMode: "foryou", positiveSeeds: [], negativeSeeds: [], excludedCount: 0, results: [], error: "No AniList ratings found yet. Log into AniList or adjust 'Positive Min Score' in Settings \u2192 Seeds." });
            }
            return;
          }
          pushDiscoverPatch({ loading: true, resultMode: "foryou", error: "", status: "", positiveSeeds: seeds.positiveDisplay, negativeSeeds: seeds.negativeDisplay, excludedCount: seeds.excludeIds.length });
          try {
            const body = {
              seed_work_ids: seeds.positiveIds,
              exclude_same_franchise: p.excludeSameFranchise,
              include_adult: p.includeNsfw,
              use_tags: p.useTags,
              required_ids: ["anilist"],
              target_scope: effectiveScope,
              weights: { story: wp.story, vibe: wp.vibe, strengths: wp.strengths },
              limit: p.recLimit
            };
            if (seeds.negativeIds.length > 0) body.negative_work_ids = seeds.negativeIds;
            if (seeds.excludeIds.length > 0 && p.excludeWatched) body.exclude_ids = seeds.excludeIds;
            if (effectiveScope === "manga") body.catalog = "all_sfw";
            if (p.recMinScore > 0) body.scope = { min_score: p.recMinScore, required_ids: ["anilist"] };
            const data = yield client.request("POST", "/v2/recommend", { body });
            const raw = Array.isArray(data == null ? void 0 : data.recommendations) ? data.recommendations : Array.isArray(data == null ? void 0 : data.results) ? data.results : [];
            const items = raw.map(sanitizeCardItem).filter((x) => Number((x == null ? void 0 : x.anilist_id) || 0) > 0);
            if (items.length === 0 && autoFallback && p.discoverShowSemantic) {
              pushDiscoverPatch({ loading: false, resultMode: "foryou", results: [], status: "", error: "", fallbackToMode: "semantic" });
              return;
            }
            pushDiscoverPatch({ loading: false, resultMode: "foryou", results: items, error: "", status: `${items.length} personalized pick${items.length === 1 ? "" : "s"} (+${seeds.positiveIds.length} / \u2212${seeds.negativeIds.length} seeds)` });
            void refreshBalance(true);
          } catch (err) {
            if (autoFallback && p.discoverShowSemantic) {
              pushDiscoverPatch({ loading: false, resultMode: "foryou", error: "", fallbackToMode: "semantic" });
            } else {
              pushDiscoverPatch({ loading: false, resultMode: "foryou", error: formatSdkError(err) });
            }
          }
        });
      }
      let checkDiscoverTabsFn = null;
      discoverWebview.channel.on("discover-ready", () => {
        var _a2, _b;
        const p = prefsState.get();
        discoverVisible = setWebviewVisible(
          discoverWebview,
          discoverVisible,
          p.enableDiscoverBar && discoverActiveTab !== "schedule"
        );
        const effectiveDiscoverScope = discoverActiveTab === "manga" ? "manga" : "anime";
        const localSeeds = extractWatchlistSeeds(p);
        const shouldFallback = localSeeds.positiveIds.length === 0 && p.discoverShowSemantic;
        pushDiscoverPatch({
          hasKey: hasBackendReady(),
          badge: isLocalMode() ? localStatusInfo.get() ? `Local \xB7 ${fmtNum(((_b = (_a2 = localStatusInfo.get()) == null ? void 0 : _a2.store) == null ? void 0 : _b.works_count) || 0)} works` : "Local Offline" : balanceInfo.get() ? formatBalanceBadge(balanceInfo.get()) : getStoredApiKey() ? "Connected" : "Key Required",
          scope: effectiveDiscoverScope,
          localCount: getLocalAniListIds().rawIds.length,
          localOnly: p.defaultLocalOnly,
          nsfw: p.includeNsfw,
          showMatchBadge: p.showMatchBadge,
          positiveSeeds: localSeeds.positiveDisplay,
          negativeSeeds: localSeeds.negativeDisplay,
          excludedCount: localSeeds.excludeIds.length,
          fallbackToMode: shouldFallback ? "semantic" : void 0,
          tabs: { foryou: p.discoverShowForYou, scenes: p.discoverShowScenes, semantic: p.discoverShowSemantic },
          theme: buildThemePayload(p)
        });
        if (isLocalMode() && !localStatusInfo.get()) void refreshLocalStatus(true);
        else if (getStoredApiKey() && !balanceInfo.get()) void refreshBalance(true);
      });
      discoverWebview.channel.on("open-settings", (payload) => openSettingsInTray((payload == null ? void 0 : payload.tab) || "account"));
      discoverWebview.channel.on("open-entry", (payload) => {
        const id = Number((payload == null ? void 0 : payload.id) || 0);
        if (id > 0) openMediaRoute(id, discoverActiveTab === "manga" ? "manga" : "anime");
      });
      discoverWebview.channel.on("run-foryou", () => {
        void runForYouSeedsInDiscover(true);
      });
      discoverWebview.channel.on("run-discover", (payload) => __async(null, null, function* () {
        const client = makeClient();
        const mode = (payload == null ? void 0 : payload.mode) === "scenes" ? "scenes" : "semantic";
        if (!client) {
          pushDiscoverPatch({ hasKey: false, loading: false, resultMode: mode, error: `API key required. Sign up at ${SIGNUP_URL}` });
          return;
        }
        const p = prefsState.get();
        const effectiveDiscoverScope = discoverActiveTab === "manga" ? "manga" : "anime";
        const q = String((payload == null ? void 0 : payload.query) || "").trim();
        const localOnly = Boolean(payload == null ? void 0 : payload.localOnly);
        const nsfw = Boolean(payload == null ? void 0 : payload.nsfw);
        if (!q) {
          pushDiscoverPatch({ loading: false, resultMode: mode, error: "Please enter a query." });
          return;
        }
        pushDiscoverPatch({ loading: true, resultMode: mode, error: "", status: "", answer: "" });
        try {
          if (mode === "scenes") {
            const data = yield client.advancedSearch(q, { limit: p.searchLimit, granularity: "scene" });
            const raw = Array.isArray(data == null ? void 0 : data.results) ? data.results : [];
            const items = raw.map(sanitizeSceneItem).filter((x) => Number((x == null ? void 0 : x.anilist_id) || 0) > 0);
            pushDiscoverPatch({ loading: false, resultMode: "scenes", results: items, error: "", status: `${items.length} timestamped scene${items.length === 1 ? "" : "s"} found` });
          } else {
            let workIds;
            if (localOnly) {
              const lib = getLocalAniListIds();
              if (lib.prefixed.length === 0) {
                pushDiscoverPatch({ loading: false, resultMode: "semantic", error: "No matched local anime in Seanime yet." });
                return;
              }
              workIds = lib.prefixed;
            }
            const data = yield client.request("POST", "/v2/search", {
              body: { question: q, limit: p.searchLimit, mode: p.searchMode, nsfw, rerank: p.engineMode === "local" ? p.localRerankEnabled : p.useRerank, answer: p.includeAnswer, expand_franchise: p.expandFranchise, scope: buildSearchScope(effectiveDiscoverScope, nsfw, workIds) }
            });
            const raw = Array.isArray(data == null ? void 0 : data.results) ? data.results : [];
            const items = raw.map(sanitizeCardItem).filter((x) => Number((x == null ? void 0 : x.anilist_id) || 0) > 0);
            pushDiscoverPatch({
              loading: false,
              resultMode: "semantic",
              results: items,
              error: "",
              answer: typeof (data == null ? void 0 : data.answer) === "string" ? data.answer : "",
              status: `${items.length} ${effectiveDiscoverScope} match${items.length === 1 ? "" : "es"}${localOnly ? " (local library)" : ""}`
            });
          }
          void refreshBalance(true);
        } catch (err) {
          pushDiscoverPatch({ loading: false, resultMode: mode, error: formatSdkError(err) });
        }
      }));
      wireRecsWebview(animeRecsWebview);
      wireRecsWebview(mangaRecsWebview);
      const discoverSync = attachDiscoverTabSync(ctx, {
        onTabChange(tab) {
          discoverActiveTab = tab;
          const p = prefsState.get();
          const shouldShow = tab !== "schedule" && p.enableDiscoverBar;
          discoverVisible = setWebviewVisible(discoverWebview, discoverVisible, shouldShow);
          if (tab !== "schedule") {
            pushDiscoverPatch({ scope: tab });
          }
        }
      });
      checkDiscoverTabsFn = () => discoverSync.checkNow();
      attachAnimeBottomLazyObserver(ctx, () => {
        const p = prefsState.get();
        const sectionEnabled = p.recsMode !== "seanime_only" && (activeMediaKind === "manga" ? p.enableMangaRecs : p.enableAnimeRecs);
        if (activeMediaId > 0 && p.autoLoadAnimeRecs && sectionEnabled && !activeMediaLoaded && hasBackendReady()) {
          void loadInlineAnimeRecs(activeMediaId, false);
        }
      });
      const searchIntegration = attachSearchPageIntegration(ctx, {
        isEnabled: () => prefsState.get().enableSearchPage,
        isScenesEnabled: () => prefsState.get().discoverShowScenes,
        hasKey: () => hasBackendReady(),
        getShowMatchBadge: () => prefsState.get().showMatchBadge,
        getAccentColor: () => ACCENT_PRESETS[prefsState.get().accentPreset] || ACCENT_PRESETS.indigo,
        onRequireKey: () => openSettingsInTray("account"),
        onOpenEntry: (aid, typeHint) => openMediaRoute(aid, typeHint),
        onRunSemantic(filters) {
          return __async(this, null, function* () {
            const client = makeClient();
            if (!client) return { items: [], error: `API key required. Sign up at ${SIGNUP_URL}` };
            const p = prefsState.get();
            const scopeType = filters.mediaType || p.searchScope;
            const nsfw = filters.adult !== void 0 ? filters.adult : p.includeNsfw;
            const scope = buildSearchScope(scopeType, nsfw);
            if (filters.minScore && filters.minScore > 0) scope.min_score = filters.minScore;
            if (filters.genres && filters.genres.length > 0) scope.genres = filters.genres;
            if (filters.tags && filters.tags.length > 0) scope.tags = filters.tags;
            try {
              const data = yield client.request("POST", "/v2/search", {
                body: { question: filters.query, limit: p.searchLimit, mode: p.searchMode, nsfw, rerank: p.engineMode === "local" ? p.localRerankEnabled : p.useRerank, answer: false, expand_franchise: p.expandFranchise, scope }
              });
              const raw = Array.isArray(data == null ? void 0 : data.results) ? data.results : [];
              const items = raw.map(sanitizeCardItem).filter((x) => Number((x == null ? void 0 : x.anilist_id) || 0) > 0);
              void refreshBalance(true);
              return { items, status: `${items.length} ${scopeType === "all" ? "" : scopeType + " "}semantic match${items.length === 1 ? "" : "es"}` };
            } catch (err) {
              return { items: [], error: formatSdkError(err) };
            }
          });
        },
        onRunScenes(query) {
          return __async(this, null, function* () {
            const client = makeClient();
            if (!client) return { items: [], error: `API key required. Sign up at ${SIGNUP_URL}` };
            const p = prefsState.get();
            try {
              const data = yield client.advancedSearch(query, { limit: p.searchLimit, granularity: "scene" });
              const raw = Array.isArray(data == null ? void 0 : data.results) ? data.results : [];
              const items = raw.map(sanitizeSceneItem).filter((x) => Number((x == null ? void 0 : x.anilist_id) || 0) > 0);
              void refreshBalance(true);
              return { items, status: `${items.length} timestamped scene${items.length === 1 ? "" : "s"}` };
            } catch (err) {
              return { items: [], error: formatSdkError(err) };
            }
          });
        }
      });
      refreshSearchPageFn = () => searchIntegration.refresh();
      try {
        ctx.screen.onNavigate((ev) => {
          syncActiveRoute(ev.pathname, ev.searchParams);
          searchIntegration.onRouteChange(ev.pathname);
        });
        const initial = ctx.screen.state().get();
        if (initial == null ? void 0 : initial.pathname) {
          syncActiveRoute(initial.pathname, initial.searchParams);
          searchIntegration.onRouteChange(initial.pathname);
        }
      } catch (e) {
      }
      tray.onOpen(() => {
        if (isLocalMode()) {
          const autoDir = resolveInstallDir();
          if (autoDir && findBootstrapScript(autoDir) && autoDir !== prefsState.get().localInstallDir) {
            updatePrefs({ localInstallDir: autoDir });
          }
          void refreshLocalStatus(true);
          if (autoDir && findBootstrapScript(autoDir) && !localHwInfo.get()) {
            detectLocalHardware();
          }
        } else if (getStoredApiKey()) {
          void refreshBalance(true);
        }
      });
      const similarBtn = ctx.action.newAnimePageButton({ label: "Similar (AAR)", intent: "primary-subtle", tooltipText: "Load & scroll to AAR Recommendations" });
      similarBtn.onClick(({ media }) => {
        var _a2, _b, _c;
        if (!hasBackendReady()) {
          openSettingsInTray("account");
          return;
        }
        const title = ((_a2 = media == null ? void 0 : media.title) == null ? void 0 : _a2.userPreferred) || ((_b = media == null ? void 0 : media.title) == null ? void 0 : _b.english) || ((_c = media == null ? void 0 : media.title) == null ? void 0 : _c.romaji) || `AniList #${media.id}`;
        activeMediaId = media.id;
        activeMediaKind = "anime";
        activeMediaTitle = title;
        if (prefsState.get().enableAnimeRecs) {
          animeRecsVisible = setWebviewVisible(animeRecsWebview, animeRecsVisible, true);
        }
        void loadInlineAnimeRecs(media.id, false);
        void scrollToAnimePageBottom(ctx);
        ctx.setTimeout(() => {
          void scrollToAnimePageBottom(ctx);
        }, 450);
      });
      const searchAnimeBtn = ctx.action.newAnimePageButton({ label: "Search in Anime (AAR)", intent: "gray-subtle", tooltipText: "Find timestamped scenes or ask lore inside this anime" });
      searchAnimeBtn.onClick(({ media }) => {
        var _a2, _b, _c;
        const title = ((_a2 = media == null ? void 0 : media.title) == null ? void 0 : _a2.userPreferred) || ((_b = media == null ? void 0 : media.title) == null ? void 0 : _b.english) || ((_c = media == null ? void 0 : media.title) == null ? void 0 : _c.romaji) || `AniList #${media.id}`;
        openScopedModal(media.id, title, null);
      });
      const mangaSimilarBtn = ctx.action.newMangaPageButton({ label: "Similar (AAR)", intent: "primary-subtle", tooltipText: "Load & scroll to AAR Manga Recommendations" });
      mangaSimilarBtn.onClick(({ media }) => {
        var _a2, _b, _c;
        if (!hasBackendReady()) {
          openSettingsInTray("account");
          return;
        }
        const title = ((_a2 = media == null ? void 0 : media.title) == null ? void 0 : _a2.userPreferred) || ((_b = media == null ? void 0 : media.title) == null ? void 0 : _b.english) || ((_c = media == null ? void 0 : media.title) == null ? void 0 : _c.romaji) || `AniList #${media.id}`;
        activeMediaId = media.id;
        activeMediaKind = "manga";
        activeMediaTitle = title;
        if (prefsState.get().enableMangaRecs) {
          mangaRecsVisible = setWebviewVisible(mangaRecsWebview, mangaRecsVisible, true);
        }
        void loadInlineAnimeRecs(media.id, false);
        void scrollToAnimePageBottom(ctx);
        ctx.setTimeout(() => {
          void scrollToAnimePageBottom(ctx);
        }, 450);
      });
      const epCardAction = ctx.action.newEpisodeCardContextMenuItem({ label: "Search This Episode (AAR)" });
      epCardAction.onClick(({ episode }) => {
        var _a2, _b, _c, _d, _e;
        const mid = Number(((_a2 = episode == null ? void 0 : episode.baseAnime) == null ? void 0 : _a2.id) || activeMediaId || 0);
        const title = ((_c = (_b = episode == null ? void 0 : episode.baseAnime) == null ? void 0 : _b.title) == null ? void 0 : _c.userPreferred) || ((_e = (_d = episode == null ? void 0 : episode.baseAnime) == null ? void 0 : _d.title) == null ? void 0 : _e.english) || activeMediaTitle || "";
        const epNum = Number((episode == null ? void 0 : episode.episodeNumber) || 0);
        openScopedModal(mid, title, epNum > 0 ? epNum : null);
      });
      const gridActions = [];
      for (const gridType of ["library", "onlinestream", "torrentstream"]) {
        const gridItem = ctx.action.newEpisodeGridItemMenuItem({ label: "Search This Episode (AAR)", type: gridType });
        gridItem.onClick(({ episode }) => {
          var _a2, _b, _c;
          const epAny = episode;
          const mid = Number(((_a2 = epAny == null ? void 0 : epAny.baseAnime) == null ? void 0 : _a2.id) || activeMediaId || 0);
          const title = ((_c = (_b = epAny == null ? void 0 : epAny.baseAnime) == null ? void 0 : _b.title) == null ? void 0 : _c.userPreferred) || activeMediaTitle || "";
          const epNum = Number((epAny == null ? void 0 : epAny.episodeNumber) || 0);
          openScopedModal(mid, title, epNum > 0 ? epNum : null);
        });
        gridActions.push(gridItem);
      }
      const palette = ctx.newCommandPalette({ placeholder: "AAR Discovery & Episode Search...", keyboardShortcut: "mod+shift+a" });
      const paletteItems = [
        { label: "AAR: Search Current Episode (While Watching)", value: "aar-cur-ep", heading: "Anime Akashic Records", filterType: "includes", onSelect: () => {
          palette.close();
          openScopedModal(playingMediaId || activeMediaId, playingMediaTitle || activeMediaTitle, playingEpisodeNumber || null);
        } },
        { label: "AAR: Open /search (Semantic + Filters)", value: "aar-go-search", heading: "Anime Akashic Records", filterType: "includes", onSelect: () => {
          palette.close();
          ctx.screen.navigateTo("/search");
        } },
        { label: "AAR: Open Discover (For You / Scenes)", value: "aar-go-discover", heading: "Anime Akashic Records", filterType: "includes", onSelect: () => {
          palette.close();
          ctx.screen.navigateTo("/discover");
        } },
        { label: "AAR: Control Center & Settings", value: "aar-settings", heading: "Anime Akashic Records", filterType: "includes", onSelect: () => {
          palette.close();
          openSettingsInTray("account");
        } }
      ];
      let paletteEnabledState = null;
      let nativeRecsCtrl = null;
      const isAarRecsAllowed = (kind, p) => p.recsMode !== "seanime_only" && (kind === "manga" ? p.enableMangaRecs : p.enableAnimeRecs);
      nativeRecsCtrl = attachNativeRecsController(ctx, () => prefsState.get().recsMode === "aar_only");
      applyModulesFn = applyModules;
      ctx.setTimeout(() => {
        applyModules(prefsState.get());
      }, 50);
      const onModalFind = ctx.eventHandler("aar-modal-find", () => {
        void runModalSearch("scenes");
      });
      const onModalLore = ctx.eventHandler("aar-modal-lore", () => {
        void runModalSearch("lore");
      });
      episodeModal.render(() => {
        const title = modalTargetTitle.get() || "Anime";
        const ep = modalTargetEpisode.get();
        const headerTxt = ep ? `${title} \xB7 Episode ${ep}` : `${title} \xB7 All Episodes`;
        const scenes = modalScenes.get();
        const sceneNodes = scenes.map((s, idx) => {
          const secs = parseTimestampToSeconds(s.timestamp_range);
          const canSeek = secs !== null && isCurrentlyPlaying && playingMediaId === modalTargetMediaId.get() && (!ep || playingEpisodeNumber === ep);
          const seekHandler = canSeek ? ctx.eventHandler(`aar-seek-${idx}`, () => {
            try {
              ctx.playback.seekTo(secs);
              ctx.toast.success(`Jumped to ${s.timestamp_range.split("-")[0].trim()}`);
              episodeModal.close();
            } catch (e) {
              ctx.toast.warning("Could not seek current player.");
            }
          }) : "";
          return episodeModal.div({
            style: { padding: "10px 12px", borderRadius: "9px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)" },
            items: [
              episodeModal.stack({
                gap: 1,
                style: { gap: "4px" },
                items: [
                  episodeModal.flex({
                    direction: "row",
                    style: { justifyContent: "space-between", alignItems: "center", gap: "8px" },
                    items: [
                      episodeModal.text({ text: `Ep ${s.episode_number}${s.scene_number ? ` \xB7 Sc ${s.scene_number}` : ""}`, style: { fontSize: "11.5px", fontWeight: "600", color: "#fafafa" } }),
                      episodeModal.text({ text: s.timestamp_range || "", style: { fontSize: "11px", fontFamily: "ui-monospace, monospace", color: "#a5b4fc" } })
                    ]
                  }),
                  ...s.summary ? [episodeModal.text({ text: s.summary, style: { fontSize: "11.5px", color: "#a1a1aa", lineHeight: "1.45" } })] : [],
                  ...canSeek ? [episodeModal.flex({ direction: "row", style: { justifyContent: "flex-end", marginTop: "3px" }, items: [episodeModal.button({ label: "Jump to Timestamp", size: "xs", intent: "primary", onClick: seekHandler })] })] : []
                ]
              })
            ]
          });
        });
        return episodeModal.stack({
          gap: 3,
          items: [
            episodeModal.text({ text: headerTxt, style: { fontSize: "13px", fontWeight: "600", color: "#c7d2fe" } }),
            episodeModal.input({ label: ep ? `Search inside Episode ${ep}` : "Search inside this anime", placeholder: "e.g. confrontation in the rain or plot reveal...", fieldRef: modalQueryRef }),
            episodeModal.flex({
              direction: "row",
              style: { justifyContent: "flex-end", gap: "8px" },
              items: [
                episodeModal.button({ label: ep ? `Ask About Ep ${ep}` : "Ask Lore AI", size: "sm", intent: "gray-subtle", loading: modalLoading.get(), onClick: onModalLore }),
                episodeModal.button({ label: modalLoading.get() ? "Searching..." : "Find Scenes", size: "sm", intent: "primary", loading: modalLoading.get(), onClick: onModalFind })
              ]
            }),
            ...modalError.get() ? [episodeModal.text({ text: modalError.get(), style: { fontSize: "12px", color: "#fca5a5" } })] : [],
            ...modalAnswer.get() ? [episodeModal.div({ style: { padding: "10px 12px", borderRadius: "9px", backgroundColor: "#14141b", border: "1px solid rgba(129,140,248,0.3)" }, items: [episodeModal.text({ text: truncateText(modalAnswer.get(), 1600), style: { fontSize: "12px", color: "#e4e4e7", lineHeight: "1.55", whiteSpace: "pre-wrap" } })] })] : [],
            ...sceneNodes
          ]
        });
      });
      function verifyAndSaveKey() {
        return __async(this, null, function* () {
          const key = (apiKeyInput.current || "").trim();
          if (!key) {
            errorMsg.set(`Paste your API key from ${DASHBOARD_URL}`);
            tray.update();
            return;
          }
          loading.set(true);
          errorMsg.set("");
          statusMsg.set("");
          try {
            const client = new AARClient({ apiKey: key, timeoutMs: 0, fetch: adaptedFetch });
            const snap = yield client.getBalance();
            $storage.set(STORAGE_API_KEY, key);
            apiKeyState.set(key);
            balanceInfo.set(snap);
            const badge = formatBalanceBadge(snap);
            statusMsg.set(`Connected \u2014 ${badge}`);
            ctx.toast.success(`AAR connected (${badge}).`);
            pushDiscoverPatch({ hasKey: true, badge, localCount: getLocalAniListIds().rawIds.length });
            pushRecsPatch({ hasKey: true });
          } catch (err) {
            errorMsg.set(formatSdkError(err));
            ctx.toast.error("Failed to verify AAR API key.");
          } finally {
            loading.set(false);
            tray.update();
          }
        });
      }
      const onLocalCheck = ctx.eventHandler("aar-local-check", () => {
        void refreshLocalStatus(false);
      });
      const onLocalSync = ctx.eventHandler("aar-local-sync", () => {
        void syncLibraryToLocalIndex();
      });
      const onLocalProbe = ctx.eventHandler("aar-local-probe", () => {
        void detectLocalHardware();
      });
      const onLocalSetup = ctx.eventHandler("aar-local-setup", () => {
        void autoSetupLocalEngine();
      });
      const onLocalStart = ctx.eventHandler("aar-local-start", () => {
        startManagedLocalServer();
      });
      const onLocalStop = ctx.eventHandler("aar-local-stop", () => {
        void stopManagedLocalServer();
      });
      const onLocalResetAi = ctx.eventHandler("aar-local-reset-ai", () => {
        void resetLocalAiDefaults();
      });
      const onLocalUnload = ctx.eventHandler("aar-local-unload", () => {
        localSidecarCall("POST", "/local/unload", {}).then(
          () => {
            statusMsg.set("Local model unloaded from RAM/VRAM.");
            return refreshLocalStatus(true);
          },
          (err) => {
            errorMsg.set(formatSdkError(err));
            tray.update();
          }
        );
      });
      const onLocalDownload = ctx.eventHandler("aar-local-dl", () => {
        const p = prefsState.get();
        localBusy.set(true);
        errorMsg.set("");
        statusMsg.set(`Downloading Embed ${p.localEmbedSize}/${p.localEmbedPrecision}${p.localRerankEnabled ? " + Rerank" : ""}...`);
        tray.update();
        localSidecarCall("POST", "/local/download", { kind: "embed", size: p.localEmbedSize, precision: p.localEmbedPrecision }, 600).then(
          (r) => {
            if (!p.localRerankEnabled) {
              statusMsg.set(`Downloaded Embed ${(r == null ? void 0 : r.variant) || p.localEmbedSize} to local cache.`);
              return null;
            }
            return localSidecarCall("POST", "/local/download", { kind: "rerank", size: p.localRerankSize, precision: p.localRerankPrecision }, 600).then(
              (rr) => {
                statusMsg.set(`Downloaded Embed ${r == null ? void 0 : r.variant} + Rerank ${rr == null ? void 0 : rr.variant} to local cache.`);
              }
            );
          },
          (err) => {
            errorMsg.set(`Model download failed: ${formatSdkError(err)}`);
          }
        ).then(() => {
          localBusy.set(false);
          tray.update();
        });
      });
      const onLocalClear = ctx.eventHandler("aar-local-clear", () => {
        localSidecarCall("POST", "/local/clear", {}).then(
          () => {
            statusMsg.set("Local index cleared.");
            return refreshLocalStatus(true);
          },
          (err) => {
            errorMsg.set(formatSdkError(err));
            tray.update();
          }
        );
      });
      const onSubAccount = ctx.eventHandler("aar-sub-account", () => {
        settingsSubTab.set("account");
        tray.update();
      });
      const onSubModules = ctx.eventHandler("aar-sub-modules", () => {
        settingsSubTab.set("modules");
        tray.update();
      });
      const onSubSearch = ctx.eventHandler("aar-sub-search", () => {
        settingsSubTab.set("search");
        tray.update();
      });
      const onSubSeeds = ctx.eventHandler("aar-sub-seeds", () => {
        settingsSubTab.set("seeds");
        tray.update();
      });
      const onSubTheme = ctx.eventHandler("aar-sub-theme", () => {
        settingsSubTab.set("theme");
        tray.update();
      });
      const onSaveKey = ctx.eventHandler("aar-save-key", () => {
        void verifyAndSaveKey();
      });
      const onClearKey = ctx.eventHandler("aar-clear-key", () => {
        clearApiKey();
      });
      const onRefreshBalance = ctx.eventHandler("aar-refresh-balance", () => {
        void refreshBalance(false);
      });
      const onClearCache = ctx.eventHandler("aar-clear-cache", () => {
        ctx.cache.clear();
        activeMediaLoaded = false;
        statusMsg.set("Cache cleared.");
        ctx.toast.success("AAR cache cleared.");
        tray.update();
      });
      const onResetPrefs = ctx.eventHandler("aar-reset-prefs", () => {
        updatePrefs(__spreadValues({}, DEFAULT_PREFS));
        statusMsg.set("Defaults restored.");
      });
      const onJumpDiscover = ctx.eventHandler("aar-jump-discover", () => {
        ctx.screen.navigateTo("/discover");
        tray.close();
      });
      const onJumpSearch = ctx.eventHandler("aar-jump-search", () => {
        ctx.screen.navigateTo("/search");
        tray.close();
      });
      const onJumpEpisode = ctx.eventHandler("aar-jump-ep", () => {
        tray.close();
        openScopedModal(playingMediaId || activeMediaId, playingMediaTitle || activeMediaTitle, playingEpisodeNumber || null);
      });
      tray.render(() => {
        var _a2, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
        const p = prefsState.get();
        const hasKey = Boolean(apiKeyState.get());
        const sub = settingsSubTab.get();
        const libCount = getLocalAniListIds().rawIds.length;
        const bal = balanceInfo.get();
        const header = tray.flex({
          direction: "row",
          gap: 2,
          style: { alignItems: "center", justifyContent: "space-between" },
          items: [
            tray.flex({
              direction: "row",
              gap: 2,
              style: { alignItems: "center", gap: "8px" },
              items: [
                tray.img({ src: ICON_URL, alt: "AAR", style: { width: "22px", height: "22px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.12)" } }),
                tray.text({ text: "AAR Control Center", style: { fontSize: "13.5px", fontWeight: "600", color: "#fafafa" } })
              ]
            }),
            tray.span({
              text: hasKey ? formatBalanceBadge(bal) : "Key Required",
              style: hasKey ? { fontSize: "10.5px", fontWeight: "500", fontVariantNumeric: "tabular-nums", padding: "3px 8px", borderRadius: "999px", backgroundColor: "rgba(16,185,129,0.12)", border: "1px solid rgba(52,211,153,0.25)", color: "#6ee7b7", whiteSpace: "nowrap" } : { fontSize: "10.5px", fontWeight: "500", padding: "3px 8px", borderRadius: "999px", backgroundColor: "rgba(245,158,11,0.12)", border: "1px solid rgba(251,191,36,0.28)", color: "#fcd34d", whiteSpace: "nowrap" }
            })
          ]
        });
        const quickLinks = tray.flex({
          direction: "row",
          style: { gap: "6px" },
          items: [
            tray.button({ label: "Search Page", size: "xs", intent: "gray-subtle", onClick: onJumpSearch, style: { flex: "1", height: "28px", borderRadius: "7px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)", fontSize: "11px" } }),
            tray.button({ label: "Discover", size: "xs", intent: "gray-subtle", onClick: onJumpDiscover, style: { flex: "1", height: "28px", borderRadius: "7px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)", fontSize: "11px" } }),
            tray.button({ label: playingEpisodeNumber > 0 ? `Ep ${playingEpisodeNumber} Search` : "Anime Search", size: "xs", intent: "primary-subtle", onClick: onJumpEpisode, style: { flex: "1", height: "28px", borderRadius: "7px", fontSize: "11px" } })
          ]
        });
        const subNav = tray.flex({
          direction: "row",
          style: { gap: "3px", padding: "3px", borderRadius: "9px", backgroundColor: "#0c0c10", border: "1px solid rgba(255,255,255,0.07)" },
          items: [
            tray.button({ label: "Account", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "account" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubAccount }),
            tray.button({ label: "Modules", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "modules" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubModules }),
            tray.button({ label: "Search", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "search" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubSearch }),
            tray.button({ label: "Seeds", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "seeds" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubSeeds }),
            tray.button({ label: "Theme", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "theme" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubTheme })
          ]
        });
        const notices = [];
        if (errorMsg.get()) notices.push(tray.div({ style: { padding: "8px 10px", borderRadius: "8px", backgroundColor: "rgba(239,68,68,0.1)", border: "1px solid rgba(248,113,113,0.28)" }, items: [tray.text({ text: errorMsg.get(), style: { fontSize: "11.5px", color: "#fca5a5" } })] }));
        else if (statusMsg.get()) notices.push(tray.text({ text: statusMsg.get(), style: { fontSize: "11px", color: "#6ee7b7" } }));
        let subBody = [];
        if (sub === "account") {
          const modePicker = pillGroup("engine-mode", "Engine Mode (Official aarecords SDK)", [
            { label: "Cloud API", value: "cloud" },
            { label: "Local Offline", value: "local" }
          ], p.engineMode, (v) => {
            updatePrefs({ engineMode: v });
            errorMsg.set("");
            if (v === "local") {
              const autoDir = resolveInstallDir();
              if (autoDir && findBootstrapScript(autoDir) && autoDir !== prefsState.get().localInstallDir) {
                updatePrefs({ localInstallDir: autoDir });
              }
              pushDiscoverPatch({ hasKey: true, badge: "Local Offline" });
              pushRecsPatch({ hasKey: true });
              void refreshLocalStatus(true);
              if (autoDir && findBootstrapScript(autoDir) && !localHwInfo.get()) {
                detectLocalHardware();
              }
            } else {
              const hk = Boolean(getStoredApiKey());
              pushDiscoverPatch({ hasKey: hk, badge: hk ? "Connected" : "Key Required" });
              pushRecsPatch({ hasKey: hk });
              if (hk) void refreshBalance(true);
            }
          });
          if (p.engineMode === "local") {
            const lst = localStatusInfo.get();
            const hwPkg = localHwInfo.get() || (((_a2 = lst == null ? void 0 : lst.models) == null ? void 0 : _a2.hardware) ? { hardware: lst.models.hardware, model_fit: lst.models.model_fit, install_spec: lst.models.install_spec } : null);
            const fit = (hwPkg == null ? void 0 : hwPkg.model_fit) || (hwPkg == null ? void 0 : hwPkg.fit);
            const hw = hwPkg == null ? void 0 : hwPkg.hardware;
            const setupPct = localSetupPct.get();
            const setupLogTxt = localSetupLog.get();
            const fbReason = String(((_b = lst == null ? void 0 : lst.models) == null ? void 0 : _b.fallback_reason) || "");
            const dimOpts = p.localEmbedSize === "4b" ? [{ label: "1024", value: 1024 }, { label: "2560", value: 2560 }] : [{ label: "512", value: 512 }, { label: "1024", value: 1024 }];
            const hwCards = [];
            if (hw) {
              hwCards.push(
                tray.div({
                  style: { padding: "8px 10px", borderRadius: "8px", backgroundColor: "#0c0c10", border: (fit == null ? void 0 : fit.fits_gpu) ? "1px solid rgba(52,211,153,0.28)" : "1px solid rgba(251,191,36,0.28)" },
                  items: [
                    tray.stack({
                      gap: 1,
                      style: { gap: "3px" },
                      items: [
                        tray.text({ text: `GPU: ${(fit == null ? void 0 : fit.gpu_name) || "None"} (${(_c = fit == null ? void 0 : fit.available_vram_gb) != null ? _c : 0} GB VRAM) \xB7 RAM: ${(_d = hw == null ? void 0 : hw.ram_gb) != null ? _d : 0} GB \xB7 Free: ${(_e = hw == null ? void 0 : hw.disk_free_gb) != null ? _e : 0} GB`, style: { fontSize: "10.5px", color: "#e4e4e7", fontWeight: "500" } }),
                        tray.text({ text: `Decision: ${(fit == null ? void 0 : fit.fits_gpu) ? "GPU Ready (" + String((fit == null ? void 0 : fit.recommended_device) || "").toUpperCase() + ")" : "CPU Fallback"} \xB7 Wheel: ${String(((_f = hwPkg == null ? void 0 : hwPkg.install_spec) == null ? void 0 : _f.flavor) || "cpu").toUpperCase()}`, style: { fontSize: "10px", color: (fit == null ? void 0 : fit.fits_gpu) ? "#6ee7b7" : "#fcd34d" } }),
                        ...(fit == null ? void 0 : fit.reason) ? [tray.text({ text: String(fit.reason), style: { fontSize: "9.5px", color: "#9ca3af" } })] : []
                      ]
                    })
                  ]
                })
              );
            }
            if (fbReason) {
              hwCards.push(tray.text({ text: `Auto-fallback active: ${fbReason}`, style: { fontSize: "10px", color: "#fcd34d" } }));
            }
            subBody = [
              modePicker,
              tray.div({
                style: { padding: "10px 12px", borderRadius: "10px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)" },
                items: [
                  tray.stack({
                    gap: 2,
                    style: { gap: "6px" },
                    items: [
                      tray.flex({
                        direction: "row",
                        style: { alignItems: "center", justifyContent: "space-between" },
                        items: [
                          tray.text({ text: lst ? `Online \xB7 ${fmtNum(((_g = lst == null ? void 0 : lst.store) == null ? void 0 : _g.works_count) || 0)} works` : localServerRunning.get() ? "Starting Server..." : "Local Sidecar Offline", style: { fontSize: "12px", fontWeight: "600", color: lst ? "#6ee7b7" : "#fcd34d" } }),
                          tray.text({ text: ((_h = lst == null ? void 0 : lst.models) == null ? void 0 : _h.active_embed_backend) || p.localVectorBackend.toUpperCase(), style: { fontSize: "10.5px", color: "#9ca3af" } })
                        ]
                      }),
                      ...setupPct > 0 || setupLogTxt ? [
                        tray.text({ text: `[${setupPct}% ${localSetupStage.get() || "setup"}] ${setupLogTxt}`, style: { fontSize: "9.5px", color: setupPct >= 100 ? "#6ee7b7" : "#a5b4fc", fontFamily: "ui-monospace, monospace" } })
                      ] : []
                    ]
                  })
                ]
              }),
              ...hwCards,
              tray.div({ className: "aar-input", items: [tray.input({ label: "Local Engine Dir (venv + models stored here, away from C:)", placeholder: "e.g. O:\\aar-local or aar-seanime\\local-engine", fieldRef: localInstallDirInput })] }),
              tray.flex({
                direction: "row",
                style: { gap: "6px" },
                items: [
                  tray.button({ label: "Detect GPU", size: "xs", intent: "gray-subtle", loading: localBusy.get(), onClick: onLocalProbe, style: { flex: "1", height: "28px", borderRadius: "7px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.1)" } }),
                  tray.button({ label: "Auto-Setup Env & Model", size: "xs", intent: "primary", loading: localBusy.get(), onClick: onLocalSetup, style: { flex: "1.4", height: "28px", borderRadius: "7px" } })
                ]
              }),
              tray.flex({
                direction: "row",
                style: { gap: "6px" },
                items: [
                  localServerRunning.get() || Boolean(lst) ? tray.button({ label: "Stop Server", size: "xs", intent: "alert-subtle", onClick: onLocalStop, style: { flex: "1", height: "28px", borderRadius: "7px" } }) : tray.button({ label: "Start Server", size: "xs", intent: "primary-subtle", onClick: onLocalStart, style: { flex: "1", height: "28px", borderRadius: "7px" } }),
                  tray.button({ label: "Download Model", size: "xs", intent: "gray-subtle", loading: localBusy.get(), onClick: onLocalDownload, style: { flex: "1", height: "28px", borderRadius: "7px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.1)" } })
                ]
              }),
              tray.div({ className: "aar-input", items: [tray.input({ label: "Local Sidecar URL", placeholder: "http://127.0.0.1:43220", fieldRef: localUrlInput })] }),
              tray.flex({
                direction: "row",
                style: { gap: "6px" },
                items: [
                  tray.button({ label: "Check Status", size: "xs", intent: "gray-subtle", loading: localBusy.get(), onClick: onLocalCheck, style: { flex: "1", height: "28px", borderRadius: "7px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.1)" } }),
                  tray.button({ label: "Sync AniList \u2192 Local", size: "xs", intent: "primary", loading: localBusy.get(), onClick: onLocalSync, style: { flex: "1", height: "28px", borderRadius: "7px" } })
                ]
              }),
              pillGroup("loc-mb", "AI Backend", [{ label: "Auto", value: "auto" }, { label: "Neural (AAR)", value: "aar_local" }, { label: "Instant Hash (0MB)", value: "lexical_hash" }], p.localModelBackend, (v) => {
                void applyConfigToLocalServer({ localModelBackend: v });
              }),
              pillGroup("loc-sz", "Embed Model Size (AAR-AnimeEmbed)", [{ label: "0.6B (Fast)", value: "0.6b" }, { label: "4B (6.5GB+ VRAM)", value: "4b" }], p.localEmbedSize, (v) => {
                const nextDim = v === "4b" ? p.localEmbedDim === 2560 ? 2560 : 1024 : p.localEmbedDim === 1024 ? 1024 : 512;
                void applyConfigToLocalServer({ localEmbedSize: v, localEmbedDim: nextDim });
              }),
              pillGroup("loc-pr", "Embed Precision", [{ label: "FP16", value: "fp16" }, { label: "FP8", value: "fp8" }], p.localEmbedPrecision, (v) => {
                void applyConfigToLocalServer({ localEmbedPrecision: v });
              }),
              pillGroup("loc-dim", "Vector Dimension (Matryoshka)", dimOpts, p.localEmbedDim, (v) => {
                void applyConfigToLocalServer({ localEmbedDim: v });
              }),
              pillGroup("loc-ctx", "Context Length Limit (chars)", [{ label: "512", value: 512 }, { label: "1024", value: 1024 }, { label: "2048", value: 2048 }, { label: "4096", value: 4096 }], p.localMaxContextChars, (v) => {
                void applyConfigToLocalServer({ localMaxContextChars: v });
              }),
              pillGroup("loc-qctx", "Query Length Limit (chars)", [{ label: "192", value: 192 }, { label: "384", value: 384 }, { label: "768", value: 768 }], p.localMaxQueryChars, (v) => {
                void applyConfigToLocalServer({ localMaxQueryChars: v });
              }),
              pillGroup("loc-bs", "Batch Size", [{ label: "2", value: 2 }, { label: "4", value: 4 }, { label: "8", value: 8 }, { label: "16", value: 16 }, { label: "32", value: 32 }], p.localBatchSize, (v) => {
                void applyConfigToLocalServer({ localBatchSize: v });
              }),
              pillGroup("loc-idle", "Auto-Free VRAM When Idle", [{ label: "Off", value: 0 }, { label: "2m", value: 120 }, { label: "5m", value: 300 }, { label: "10m", value: 600 }, { label: "30m", value: 1800 }], p.localIdleUnloadSeconds, (v) => {
                void applyConfigToLocalServer({ localIdleUnloadSeconds: v });
              }),
              pillGroup("loc-mode", "Search Fusion Mode", [{ label: "Hybrid", value: "hybrid" }, { label: "Vector", value: "vector" }, { label: "Keyword", value: "keyword" }], p.localDefaultMode, (v) => {
                void applyConfigToLocalServer({ localDefaultMode: v });
              }),
              pillGroup("loc-dw", "Semantic / Keyword Weight", [{ label: "90/10", value: 0.9 }, { label: "72/28", value: 0.72 }, { label: "50/50", value: 0.5 }], p.localDenseWeight, (v) => {
                void applyConfigToLocalServer({ localDenseWeight: v });
              }),
              pillGroup("loc-vdb", "Local Vector DB", [{ label: "Qdrant (Embedded)", value: "qdrant" }, { label: "SQLite + FTS5", value: "sqlite" }], p.localVectorBackend, (v) => {
                void applyConfigToLocalServer({ localVectorBackend: v });
              }),
              ...((_i = lst == null ? void 0 : lst.store) == null ? void 0 : _i.fallback_reason) ? [tray.text({ text: String(lst.store.fallback_reason), style: { fontSize: "9.5px", color: "#fcd34d" } })] : [],
              pillGroup("loc-dev", "Device (AMD DirectML / NVIDIA CUDA / MPS / CPU)", [{ label: "Auto", value: "auto" }, { label: "CUDA", value: "cuda" }, { label: "AMD/DML", value: "dml" }, { label: "MPS", value: "mps" }, { label: "CPU", value: "cpu" }], p.localDevice, (v) => {
                void applyConfigToLocalServer({ localDevice: v });
              }),
              prefSwitch("loc-fb", "Auto-fallback to CPU if GPU VRAM insufficient or errors", p.localAutoGpuFallback, () => {
                void applyConfigToLocalServer({ localAutoGpuFallback: !p.localAutoGpuFallback });
              }),
              prefSwitch("loc-rr", "Enable Local Cross-Encoder Rerank", p.localRerankEnabled, () => {
                void applyConfigToLocalServer({ localRerankEnabled: !p.localRerankEnabled });
              }),
              ...p.localRerankEnabled ? [
                pillGroup("loc-rrsz", "Rerank Model Size", [{ label: "0.6B", value: "0.6b" }, { label: "4B", value: "4b" }], p.localRerankSize, (v) => {
                  void applyConfigToLocalServer({ localRerankSize: v });
                }),
                pillGroup("loc-rrpr", "Rerank Precision", [{ label: "FP16", value: "fp16" }, { label: "FP8", value: "fp8" }], p.localRerankPrecision, (v) => {
                  void applyConfigToLocalServer({ localRerankPrecision: v });
                }),
                pillGroup("loc-rrk", "Rerank Top-K", [{ label: "5", value: 5 }, { label: "10", value: 10 }, { label: "20", value: 20 }, { label: "40", value: 40 }], p.localRerankTopK, (v) => {
                  void applyConfigToLocalServer({ localRerankTopK: v });
                })
              ] : [],
              tray.flex({
                direction: "row",
                style: { gap: "6px", flexWrap: "wrap", justifyContent: "space-between", paddingTop: "6px", borderTop: "1px solid rgba(255,255,255,0.06)" },
                items: [
                  tray.button({ label: "Free VRAM (Unload)", size: "xs", intent: "gray-subtle", onClick: onLocalUnload, style: { backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.1)" } }),
                  tray.button({ label: "Reset AI Defaults", size: "xs", intent: "gray-subtle", onClick: onLocalResetAi, style: { backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.1)" } }),
                  tray.button({ label: "Stop Server", size: "xs", intent: "alert-subtle", onClick: onLocalStop }),
                  tray.button({ label: "Clear Index", size: "xs", intent: "gray-subtle", style: { color: "#fda4af" }, onClick: onLocalClear })
                ]
              })
            ];
          } else {
            const balanceBlock = bal ? bal.quota_tracked === false ? [tray.div({ style: { padding: "11px 12px", borderRadius: "10px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)" }, items: [tray.flex({ direction: "row", style: { alignItems: "center", justifyContent: "space-between" }, items: [tray.text({ text: `${bal.tier_name || "Admin"} \xB7 Unlimited`, style: { fontSize: "12.5px", fontWeight: "600", color: "#6ee7b7" } }), tray.button({ label: "Refresh", size: "xs", intent: "gray-subtle", onClick: onRefreshBalance })] })] })] : [
              tray.div({
                style: { padding: "11px 12px", borderRadius: "10px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)" },
                items: [
                  tray.stack({
                    gap: 2,
                    style: { gap: "8px" },
                    items: [
                      tray.flex({ direction: "row", style: { alignItems: "center", justifyContent: "space-between" }, items: [tray.flex({ direction: "row", style: { alignItems: "center", gap: "7px" }, items: [tray.text({ text: String(bal.tier_name || bal.tier), style: { fontSize: "12.5px", fontWeight: "600", color: "#fafafa" } }), tray.span({ text: String(bal.subscription_status || "active"), style: { fontSize: "10px", fontWeight: "500", padding: "1px 6px", borderRadius: "999px", backgroundColor: "rgba(16,185,129,0.14)", color: "#6ee7b7" } })] }), tray.button({ label: "Refresh", size: "xs", intent: "gray-subtle", style: { height: "24px", fontSize: "11px", padding: "0 9px", borderRadius: "6px", backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }, onClick: onRefreshBalance })] }),
                      tray.flex({ direction: "row", style: { gap: "7px" }, items: [renderMetricTile("Normal Quota", fmtNum((_j = bal.total_normal_available) != null ? _j : bal.normal_quota_remaining), `of ${fmtNum(bal.normal_quota_max)}`), renderMetricTile("Advanced / Lore", fmtNum((_k = bal.total_advanced_available) != null ? _k : bal.advanced_quota_remaining), `of ${fmtNum(bal.advanced_quota_max)}`)] }),
                      tray.flex({ direction: "row", style: { gap: "7px" }, items: [renderMetricTile("PAYG Wallet", `$${Number(bal.payg_balance_usd || 0).toFixed(2)}`, `~${fmtNum(bal.payg_equivalent_normal_requests)} Normal`, Number(bal.payg_balance_usd || 0) > 0 ? "#6ee7b7" : "#f4f4f5"), Number(bal.bonus_normal_remaining || 0) > 0 ? renderMetricTile("Bonus Credits", fmtNum(bal.bonus_normal_remaining), "Normal pool", "#fcd34d") : renderMetricTile("Reset Window", bal.days_remaining != null ? `${bal.days_remaining}d` : "Never", bal.rate_limits ? `${bal.rate_limits.rps} rps \xB7 ${bal.rate_limits.rpm} rpm` : "Live balance")] })
                    ]
                  })
                ]
              })
            ] : [];
            subBody = [
              modePicker,
              ...balanceBlock,
              tray.div({ className: "aar-input", items: [tray.input({ label: "API Key", placeholder: "aar_live_...", fieldRef: apiKeyInput })] }),
              tray.flex({
                direction: "row",
                style: { alignItems: "center", justifyContent: "space-between", gap: "8px" },
                items: [
                  tray.text({ text: `${fmtNum(libCount)} local anime matched`, style: { fontSize: "11px", color: "#71717a" } }),
                  tray.flex({ direction: "row", style: { gap: "6px" }, items: [...hasKey ? [tray.button({ label: "Clear", size: "sm", intent: "gray-subtle", onClick: onClearKey, style: { height: "30px", padding: "0 12px", borderRadius: "7px", backgroundColor: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "#a1a1aa" } })] : [], tray.button({ label: loading.get() ? "Verifying..." : hasKey ? "Update Key" : "Connect", size: "sm", intent: "primary", loading: loading.get(), onClick: onSaveKey, style: { height: "30px", padding: "0 14px", borderRadius: "7px" } })] })
                ]
              }),
              tray.div({
                style: { borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "8px" },
                items: [tray.flex({ direction: "row", style: { justifyContent: "space-between" }, items: [tray.anchor({ text: "Get free key", href: SIGNUP_URL, target: "_blank", style: { fontSize: "11px", color: "#a5b4fc", textDecoration: "none" } }), tray.anchor({ text: "Dashboard", href: DASHBOARD_URL, target: "_blank", style: { fontSize: "11px", color: "#9ca3af", textDecoration: "none" } }), tray.anchor({ text: "Plans & Pro+", href: PRICING_URL, target: "_blank", style: { fontSize: "11px", color: "#9ca3af", textDecoration: "none" } })] })]
              })
            ];
          }
        } else if (sub === "modules") {
          subBody = [
            tray.div({
              style: { padding: "9px 11px", borderRadius: "9px", backgroundColor: "rgba(97,82,223,0.1)", border: "1px solid rgba(129,140,248,0.25)" },
              items: [tray.text({ text: "Show or hide individual AAR parts across Seanime. Changes apply instantly with no restart.", style: { fontSize: "11px", color: "#c7d2fe", lineHeight: "1.4" } })]
            }),
            pillGroup("mod-recmode", "Primary Recommendations Source", [
              { label: "Both", value: "both" },
              { label: "AAR Only (Hide Seanime)", value: "aar_only" },
              { label: "Seanime Only", value: "seanime_only" }
            ], p.recsMode, (v) => updatePrefs({ recsMode: v })),
            tray.text({ text: "Page Integrations", style: { fontSize: "11px", color: "#9ca3af", fontWeight: "600", marginTop: "2px" } }),
            tray.stack({
              gap: 1,
              style: { gap: "6px" },
              items: [
                prefSwitch("mod-search", "Show AAR modes on /search page", p.enableSearchPage, () => updatePrefs({ enableSearchPage: !p.enableSearchPage })),
                prefSwitch("mod-discover", "Show AAR bar on /discover page", p.enableDiscoverBar, () => updatePrefs({ enableDiscoverBar: !p.enableDiscoverBar })),
                prefSwitch("mod-anime-recs", "Show AAR Recs on Anime pages", p.enableAnimeRecs, () => updatePrefs({ enableAnimeRecs: !p.enableAnimeRecs })),
                prefSwitch("mod-manga-recs", "Show AAR Recs on Manga pages", p.enableMangaRecs, () => updatePrefs({ enableMangaRecs: !p.enableMangaRecs })),
                prefSwitch("auto-recs-mod", "Auto-load recs on scroll (uses quota!)", p.autoLoadAnimeRecs, () => updatePrefs({ autoLoadAnimeRecs: !p.autoLoadAnimeRecs }))
              ]
            }),
            tray.text({ text: "Discover Tabs", style: { fontSize: "11px", color: "#9ca3af", fontWeight: "600", marginTop: "4px" } }),
            tray.stack({
              gap: 1,
              style: { gap: "6px" },
              items: [
                prefSwitch("mod-d-fy", "Show 'For You (Seeds)' tab", p.discoverShowForYou, () => updatePrefs({ discoverShowForYou: !p.discoverShowForYou })),
                prefSwitch("mod-d-sc", "Show 'Scene Lookup' tab", p.discoverShowScenes, () => updatePrefs({ discoverShowScenes: !p.discoverShowScenes })),
                prefSwitch("mod-d-sm", "Show 'Semantic' tab", p.discoverShowSemantic, () => updatePrefs({ discoverShowSemantic: !p.discoverShowSemantic }))
              ]
            }),
            tray.text({ text: "Buttons & Shortcuts", style: { fontSize: "11px", color: "#9ca3af", fontWeight: "600", marginTop: "4px" } }),
            tray.stack({
              gap: 1,
              style: { gap: "6px" },
              items: [
                prefSwitch("mod-btn-sim", "Show 'Similar (AAR)' button", p.enableSimilarButton, () => updatePrefs({ enableSimilarButton: !p.enableSimilarButton })),
                prefSwitch("mod-btn-in", "Show 'Search in Anime (AAR)' button & panel", p.enableInAnimeSearch, () => updatePrefs({ enableInAnimeSearch: !p.enableInAnimeSearch })),
                prefSwitch("mod-ep-menu", "Show 'Search This Episode (AAR)' menus", p.enableEpisodeMenu, () => updatePrefs({ enableEpisodeMenu: !p.enableEpisodeMenu })),
                prefSwitch("mod-palette", "Enable Ctrl+Shift+A Command Palette", p.enableCommandPalette, () => updatePrefs({ enableCommandPalette: !p.enableCommandPalette }))
              ]
            })
          ];
        } else if (sub === "search") {
          subBody = [
            pillGroup("s-scope", "Default Media Scope (auto-synced on Discover)", [{ label: "Anime", value: "anime" }, { label: "Manga", value: "manga" }, { label: "Light Novel", value: "light_novel" }, { label: "All", value: "all" }], p.searchScope, (v) => updatePrefs({ searchScope: v })),
            pillGroup("s-mode", "Search Mode", [{ label: "Hybrid", value: "hybrid" }, { label: "Vector", value: "vector" }, { label: "Keyword", value: "keyword" }], p.searchMode, (v) => updatePrefs({ searchMode: v })),
            pillGroup("s-lim", "Results Per Search", [{ label: "8", value: 8 }, { label: "14", value: 14 }, { label: "20", value: 20 }, { label: "30", value: 30 }], p.searchLimit, (v) => updatePrefs({ searchLimit: v })),
            tray.stack({
              gap: 1,
              style: { gap: "6px", paddingTop: "4px" },
              items: [
                prefSwitch("def-local", "Default to local library only", p.defaultLocalOnly, () => updatePrefs({ defaultLocalOnly: !p.defaultLocalOnly })),
                prefSwitch("nsfw", "Include +18 / adult catalog", p.includeNsfw, () => updatePrefs({ includeNsfw: !p.includeNsfw })),
                prefSwitch("rerank", "Enable AI Reranker (higher precision)", p.useRerank, () => updatePrefs({ useRerank: !p.useRerank })),
                prefSwitch("answer", "Include Grounded AI Answer", p.includeAnswer, () => updatePrefs({ includeAnswer: !p.includeAnswer })),
                prefSwitch("expand", "Expand same franchise", p.expandFranchise, () => updatePrefs({ expandFranchise: !p.expandFranchise }))
              ]
            })
          ];
        } else if (sub === "seeds") {
          subBody = [
            pillGroup("r-weights", "Vector Weights (0\u201310: Vibe / Story / Strengths)", [{ label: "Vibe-First (Default)", value: "vibe" }, { label: "Vibe+Plot (6/4)", value: "vibe_plot" }, { label: "Balanced (4/4/2)", value: "balanced" }, { label: "Plot-First (6/2.5)", value: "plot" }, { label: "Craft (5.5)", value: "strengths" }], p.weightPreset, (v) => updatePrefs({ weightPreset: v })),
            pillGroup("r-scope", "Recommendation Scope", [{ label: "Anime", value: "anime" }, { label: "Manga", value: "manga" }, { label: "Light Novel", value: "light_novel" }, { label: "All", value: "all" }], p.recScope, (v) => updatePrefs({ recScope: v })),
            pillGroup("r-lim", "Recommendations Count", [{ label: "7", value: 7 }, { label: "14", value: 14 }, { label: "21", value: 21 }], p.recLimit, (v) => updatePrefs({ recLimit: v })),
            pillGroup("r-minsc", "Minimum Score Filter (Optional)", [{ label: "Off", value: 0 }, { label: "6.5+", value: 6.5 }, { label: "7.0+", value: 7 }, { label: "7.5+", value: 7.5 }, { label: "8.0+", value: 8 }], p.recMinScore, (v) => updatePrefs({ recMinScore: v })),
            pillGroup("r-pos", "Positive Seed Min Rating", [{ label: "7+", value: 7 }, { label: "8+", value: 8 }, { label: "9+", value: 9 }, { label: "10", value: 10 }], p.posMinScore, (v) => updatePrefs({ posMinScore: v })),
            pillGroup("r-neg", "Negative Seed Max Rating", [{ label: "\u2264 3", value: 3 }, { label: "\u2264 4", value: 4 }, { label: "\u2264 5", value: 5 }, { label: "\u2264 6", value: 6 }], p.negMaxScore, (v) => updatePrefs({ negMaxScore: v })),
            pillGroup("r-ttl", "Anime Page Cache TTL", [{ label: "Off", value: 0 }, { label: "15m", value: 15 }, { label: "30m", value: 30 }, { label: "2h", value: 120 }], p.cacheTtlMinutes, (v) => updatePrefs({ cacheTtlMinutes: v })),
            tray.stack({
              gap: 1,
              style: { gap: "6px", paddingTop: "4px" },
              items: [
                prefSwitch("auto-recs", "Lazy-load AAR Recs when scrolling down", p.autoLoadAnimeRecs, () => updatePrefs({ autoLoadAnimeRecs: !p.autoLoadAnimeRecs })),
                prefSwitch("neg-drop", "Use Dropped anime as negative seeds", p.useDroppedAsNegative, () => updatePrefs({ useDroppedAsNegative: !p.useDroppedAsNegative })),
                prefSwitch("excl-watched", "Exclude watched / watching / dropped", p.excludeWatched, () => updatePrefs({ excludeWatched: !p.excludeWatched })),
                prefSwitch("excl-fran", "Exclude same franchise", p.excludeSameFranchise, () => updatePrefs({ excludeSameFranchise: !p.excludeSameFranchise })),
                prefSwitch("use-tags", "Blend tag overlap (off = pure semantic)", p.useTags, () => updatePrefs({ useTags: !p.useTags }))
              ]
            }),
            tray.flex({ direction: "row", style: { justifyContent: "flex-end" }, items: [tray.button({ label: "Clear Cache", size: "xs", intent: "gray-subtle", onClick: onClearCache })] })
          ];
        } else {
          subBody = [
            pillGroup("th-bg", "Panel Theme", [{ label: "Seanime Dark", value: "seanime" }, { label: "AMOLED", value: "amoled" }, { label: "Slate", value: "slate" }, { label: "Midnight", value: "midnight" }], p.themePreset, (v) => updatePrefs({ themePreset: v })),
            pillGroup("th-acc", "Accent Color", [{ label: "Indigo", value: "indigo" }, { label: "Rose", value: "rose" }, { label: "Emerald", value: "emerald" }, { label: "Cyan", value: "cyan" }], p.accentPreset, (v) => updatePrefs({ accentPreset: v })),
            tray.stack({
              gap: 1,
              style: { gap: "6px", paddingTop: "4px" },
              items: [
                prefSwitch("show-match", "Show Match % badge on posters", p.showMatchBadge, () => updatePrefs({ showMatchBadge: !p.showMatchBadge })),
                prefSwitch("compact", "Compact poster grid density", p.compactCards, () => updatePrefs({ compactCards: !p.compactCards }))
              ]
            }),
            tray.flex({ direction: "row", style: { justifyContent: "flex-end", paddingTop: "6px", borderTop: "1px solid rgba(255,255,255,0.06)" }, items: [tray.button({ label: "Reset All Defaults", size: "xs", intent: "gray-subtle", style: { color: "#fda4af" }, onClick: onResetPrefs })] })
          ];
        }
        return tray.div({
          className: "aar-root",
          style: { padding: "2px 0" },
          items: [
            tray.css({ css: TRAY_CSS }),
            tray.stack({
              gap: 2,
              style: { gap: "10px" },
              items: [header, quickLinks, subNav, ...notices, tray.div({ className: "aar-scroll", items: [tray.stack({ gap: 2, style: { gap: "10px", padding: "2px 0" }, items: subBody })] })]
            })
          ]
        });
      });
    }
  }
  function init() {
    $ui.register((ctx) => {
      registerUI(ctx);
    });
  }
  return __toCommonJS(plugin_exports);
})();

    return __AAR_PLUGIN__.registerUI(ctx);
  });
}
