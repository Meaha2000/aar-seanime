/// <reference path="../types/plugin.d.ts" />
/// <reference path="../types/app.d.ts" />
/// <reference path="../types/core.d.ts" />

import {
  AARClient,
  AARAuthError,
  AARForbiddenError,
  AARRateLimitError,
  AARError,
} from "aarecords";
import { buildDiscoverWebviewHtml, buildAnimeRecsWebviewHtml } from "./webviews";
import {
  attachDiscoverTabSync,
  attachAnimeBottomLazyObserver,
  scrollToAnimePageBottom,
  attachSearchPageIntegration,
  attachNativeRecsController,
} from "./dom-hooks";

const STORAGE_API_KEY = "aar_api_key";
const STORAGE_PREFS = "aar_plugin_prefs";
const SIGNUP_URL = "https://aarecords.tech/signup";
const DASHBOARD_URL = "https://aarecords.tech/dashboard";
const PRICING_URL = "https://aarecords.tech/pricing";
const ICON_URL = "https://aarecords.tech/assets/img/icon-192.png";
const MAX_INCLUDE_IDS = 5000;

type ScopeOption = "anime" | "manga" | "light_novel" | "all";
type SearchModeOption = "hybrid" | "vector" | "keyword";
type ThemeOption = "seanime" | "amoled" | "slate" | "midnight";
type AccentOption = "indigo" | "rose" | "emerald" | "cyan";
type WeightPresetOption = "vibe" | "vibe_plot" | "balanced" | "plot" | "strengths";

const WEIGHT_PRESETS: Record<WeightPresetOption, { label: string; story: number; vibe: number; strengths: number }> = {
  vibe: { label: "Vibe 6/2.5/1.5", story: 2.5, vibe: 6.0, strengths: 1.5 },
  vibe_plot: { label: "Vibe+Plot 6/4", story: 4.0, vibe: 6.0, strengths: 0.0 },
  balanced: { label: "Balanced 4/4/2", story: 4.0, vibe: 4.0, strengths: 2.0 },
  plot: { label: "Plot 6/2.5/1.5", story: 6.0, vibe: 2.5, strengths: 1.5 },
  strengths: { label: "Craft 5.5", story: 2.0, vibe: 2.5, strengths: 5.5 },
};

type RecsModeOption = "both" | "aar_only" | "seanime_only";

interface PluginPrefs {
  prefsVersion?: number;
  // Module / Feature Visibility Controls
  recsMode: RecsModeOption;
  enableSearchPage: boolean;
  enableDiscoverBar: boolean;
  discoverShowForYou: boolean;
  discoverShowScenes: boolean;
  discoverShowSemantic: boolean;
  enableAnimeRecs: boolean;
  enableMangaRecs: boolean;
  enableSimilarButton: boolean;
  enableInAnimeSearch: boolean;
  enableEpisodeMenu: boolean;
  enableCommandPalette: boolean;
  // Search
  searchScope: ScopeOption;
  searchMode: SearchModeOption;
  searchLimit: number;
  defaultLocalOnly: boolean;
  includeNsfw: boolean;
  useRerank: boolean;
  includeAnswer: boolean;
  expandFranchise: boolean;
  // Recommendations
  autoLoadAnimeRecs: boolean;
  recScope: ScopeOption;
  recLimit: number;
  posMinScore: number;
  negMaxScore: number;
  useDroppedAsNegative: boolean;
  excludeWatched: boolean;
  excludeSameFranchise: boolean;
  useTags: boolean;
  weightPreset: WeightPresetOption;
  recMinScore: number;
  cacheTtlMinutes: number;
  // Theme
  themePreset: ThemeOption;
  accentPreset: AccentOption;
  showMatchBadge: boolean;
  compactCards: boolean;
}

const PREFS_VERSION = 3;

const DEFAULT_PREFS: PluginPrefs = {
  prefsVersion: PREFS_VERSION,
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
  recMinScore: 7.0,
  cacheTtlMinutes: 30,
  themePreset: "seanime",
  accentPreset: "indigo",
  showMatchBadge: true,
  compactCards: false,
};

const THEME_PRESETS: Record<ThemeOption, { label: string; bg: string; panel: string; card: string; cardHover: string }> = {
  seanime: { label: "Seanime", bg: "#070707", panel: "#0f0f13", card: "#121218", cardHover: "#181822" },
  amoled: { label: "AMOLED", bg: "#000000", panel: "#09090c", card: "#0e0e13", cardHover: "#16161d" },
  slate: { label: "Slate", bg: "#0b0e14", panel: "#111622", card: "#161c2a", cardHover: "#1d2536" },
  midnight: { label: "Midnight", bg: "#080b14", panel: "#0e1320", card: "#131929", cardHover: "#1a2238" },
};

const ACCENT_PRESETS: Record<AccentOption, { label: string; accent: string; accentHover: string; accentSoft: string; accentBorder: string; accentText: string }> = {
  indigo: { label: "Indigo", accent: "#6152df", accentHover: "#6d5ee8", accentSoft: "rgba(97,82,223,0.18)", accentBorder: "rgba(129,140,248,0.42)", accentText: "#d4d9ff" },
  rose: { label: "Rose", accent: "#e11d48", accentHover: "#f43f5e", accentSoft: "rgba(225,29,72,0.18)", accentBorder: "rgba(251,113,133,0.42)", accentText: "#fecdd3" },
  emerald: { label: "Emerald", accent: "#059669", accentHover: "#10b981", accentSoft: "rgba(16,185,129,0.16)", accentBorder: "rgba(52,211,153,0.4)", accentText: "#a7f3d0" },
  cyan: { label: "Cyan", accent: "#0891b2", accentHover: "#06b6d4", accentSoft: "rgba(6,182,212,0.16)", accentBorder: "rgba(34,211,238,0.4)", accentText: "#a5f3fc" },
};

const TRAY_CSS = `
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

function fmtNum(val: unknown): string {
  const n = Math.floor(Number(val) || 0);
  return (n < 0 ? "-" : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function loadPrefs(): PluginPrefs {
  try {
    const saved = $storage.get<Partial<PluginPrefs>>(STORAGE_PREFS);
    if (saved && typeof saved === "object") {
      const merged: PluginPrefs = { ...DEFAULT_PREFS, ...saved };
      // Migrations: keep auto-recommendations OFF and reset any Discover-polluted manga scope back to anime.
      if (saved.prefsVersion !== PREFS_VERSION) {
        merged.autoLoadAnimeRecs = false;
        merged.recScope = "anime";
        merged.searchScope = "anime";
        merged.prefsVersion = PREFS_VERSION;
        $storage.set(STORAGE_PREFS, merged);
      }
      return merged;
    }
  } catch {}
  return { ...DEFAULT_PREFS };
}

function savePrefs(p: PluginPrefs): void { $storage.set(STORAGE_PREFS, p); }

function buildThemePayload(p: PluginPrefs): Record<string, any> {
  return { ...(THEME_PRESETS[p.themePreset] || THEME_PRESETS.seanime), ...(ACCENT_PRESETS[p.accentPreset] || ACCENT_PRESETS.indigo), compact: p.compactCards };
}

function parseTimestampToSeconds(tsRange: string): number | null {
  const m = String(tsRange || "").match(/(\d+):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  if (m[3] !== undefined) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return Number(m[1]) * 60 + Number(m[2]);
}

function ensureGojaPolyfills(): void {
  const g = typeof globalThis !== "undefined" ? (globalThis as any) : ({} as any);
  if (typeof g.URLSearchParams === "undefined") {
    g.URLSearchParams = class MiniURLSearchParams {
      private pairs: [string, string][] = [];
      constructor(init?: Record<string, string>) {
        if (init && typeof init === "object") {
          for (const k of Object.keys(init)) this.pairs.push([k, String(init[k])]);
        }
      }
      set(k: string, v: string): void {
        const key = String(k), val = String(v);
        const idx = this.pairs.findIndex(([pk]) => pk === key);
        if (idx >= 0) this.pairs[idx] = [key, val]; else this.pairs.push([key, val]);
      }
      append(k: string, v: string): void { this.pairs.push([String(k), String(v)]); }
      toString(): string { return this.pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&"); }
    };
  }
}

function createSeanimeFetchAdapter(ctx: $ui.Context): typeof fetch {
  return (async (url: string, init?: any) => {
    const method = init?.method || "GET";
    const headers: Record<string, string> = {};
    if (init?.headers && typeof init.headers === "object") {
      for (const k of Object.keys(init.headers)) headers[k] = String(init.headers[k]);
    }
    const fetchOpts: $ui.FetchOptions = { method, headers, timeout: 15 };
    if (init?.body !== undefined) fetchOpts.body = init.body;
    const res = await ctx.fetch(String(url), fetchOpts);
    const plainHeaders: Record<string, string> = res.headers || {};
    const rawBody =
      typeof (res as any).text === "function"
        ? await (res as any).text()
        : typeof (res as any).body === "string"
        ? (res as any).body
        : JSON.stringify((res as any).body ?? {});
    return {
      ok: Boolean(res.ok ?? (res.status >= 200 && res.status < 300)),
      status: res.status,
      statusText: res.statusText || "",
      headers: {
        get(name: string) {
          const lower = name.toLowerCase();
          for (const k of Object.keys(plainHeaders)) { if (k.toLowerCase() === lower) return plainHeaders[k]; }
          return null;
        },
        forEach(cb: (value: string, key: string) => void) {
          for (const k of Object.keys(plainHeaders)) cb(plainHeaders[k], k);
        },
      },
      async text() { return rawBody; },
      async json() { return rawBody ? JSON.parse(rawBody) : {}; },
    } as any;
  }) as unknown as typeof fetch;
}

function getStoredApiKey(): string {
  try {
    const v = $storage.get<string>(STORAGE_API_KEY);
    return typeof v === "string" ? v.trim() : "";
  } catch { return ""; }
}

function getLocalAniListIds(): { rawIds: number[]; prefixed: string[] } {
  try {
    const files = $database.localFiles.getAll() || [];
    const seen: Record<string, boolean> = {};
    const rawIds: number[] = [];
    const prefixed: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const mid = (files[i] as any)?.mediaId;
      if (typeof mid === "number" && mid > 0 && !seen[String(mid)]) {
        seen[String(mid)] = true;
        rawIds.push(mid);
        prefixed.push(`anilist:${mid}`);
        if (prefixed.length >= MAX_INCLUDE_IDS) break;
      }
    }
    return { rawIds, prefixed };
  } catch { return { rawIds: [], prefixed: [] }; }
}

function extractWatchlistSeeds(prefs: PluginPrefs) {
  const empty = { positiveIds: [] as string[], negativeIds: [] as string[], excludeIds: [] as string[], positiveDisplay: [] as any[], negativeDisplay: [] as any[] };
  try {
    const col = $anilist.getAnimeCollection(false);
    const lists = col?.MediaListCollection?.lists;
    if (!Array.isArray(lists) || lists.length === 0) return empty;
    const all: { id: number; title: string; status: string; rawScore: number }[] = [];
    const seen: Record<string, boolean> = {};
    let maxScore = 0;
    for (let i = 0; i < lists.length; i++) {
      const list = lists[i];
      if (list?.isCustomList) continue;
      for (const e of list?.entries || []) {
        const mid = Number(e?.media?.id || 0);
        if (!mid || seen[String(mid)]) continue;
        seen[String(mid)] = true;
        const rs = Number(e?.score || 0);
        if (rs > maxScore) maxScore = rs;
        all.push({
          id: mid,
          title: String(e?.media?.title?.userPreferred || e?.media?.title?.english || e?.media?.title?.romaji || `#${mid}`),
          status: String(e?.status || list?.status || "").toUpperCase(),
          rawScore: rs,
        });
      }
    }
    const scale = maxScore > 10 ? 10 : maxScore > 0 && maxScore <= 5 ? 0.5 : 1;
    const pos: any[] = [], fb: any[] = [], neg: any[] = [], excl: string[] = [];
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
    const posSet: Record<string, boolean> = {};
    chosenPos.forEach((x) => { posSet[String(x.id)] = true; });
    const chosenNeg = neg.filter((x) => !posSet[String(x.id)]).sort((a, b) => a.score - b.score).slice(0, 8);
    return {
      positiveIds: chosenPos.map((x) => `anilist:${x.id}`),
      negativeIds: chosenNeg.map((x) => `anilist:${x.id}`),
      excludeIds: excl.slice(0, 500),
      positiveDisplay: chosenPos.map((x) => ({ id: x.id, title: truncateText(x.title, 26), score: x.score > 0 ? `${x.score.toFixed(x.score % 1 ? 1 : 0)}/10` : "" })),
      negativeDisplay: chosenNeg.map((x) => ({ id: x.id, title: truncateText(x.title, 24), label: x.label })),
    };
  } catch { return empty; }
}

function buildSearchScope(scopeOpt: ScopeOption, nsfw: boolean, localWorkIds?: string[]): Record<string, any> {
  // Always require anilist_id inside Seanime so every card is clickable and avoids orphan duplicates
  const scope: Record<string, any> = { adult: nsfw, required_ids: ["anilist"] };
  if (scopeOpt !== "all") scope.types = [scopeOpt];
  if (localWorkIds && localWorkIds.length > 0) scope.work_ids = localWorkIds;
  return scope;
}

function extractAniListId(item: any): number | null {
  const n = Number(item?.anilist_id ?? item?.external_ids?.anilist ?? item?.ids?.anilist ?? item?.id_map?.anilist);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function extractPosterUrl(item: any): string {
  const url = item?.image_url || item?.cover_image || item?.poster_url || item?.thumbnail || "";
  return typeof url === "string" && /^https?:\/\//i.test(url) ? url : "";
}

function shortTierName(tierName: string): string {
  return String(tierName || "Connected").replace(/^Custom\s+/i, "").replace(/\s+Sandbox$/i, "");
}

function formatSdkError(err: unknown): string {
  if (err instanceof AARAuthError) return `Invalid or missing API key (401). Sign up at ${SIGNUP_URL}`;
  if (err instanceof AARForbiddenError) return `Access restricted (403): ${err.message}. Upgrade at ${PRICING_URL}`;
  if (err instanceof AARRateLimitError) return `Rate limit reached (429).${err.retryAfter ? ` Retry in ${err.retryAfter}s.` : ""}`;
  if (err instanceof AARError) return err.message;
  return err instanceof Error ? err.message : String(err);
}

function truncateText(text: unknown, max: number): string {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "…";
}

function sanitizeCardItem(item: any): any {
  return {
    title: item?.title || item?.title_english || item?.title_romaji || "Untitled",
    title_english: item?.title_english || "",
    release_year: item?.release_year || item?.year || "",
    format: item?.format || item?.type || item?.media_type || "",
    type: item?.type || "",
    score: typeof item?.score === "number" ? item.score : undefined,
    final_score: typeof item?.final_score === "number" ? item.final_score : undefined,
    rerank_score: typeof item?.rerank_score === "number" ? item.rerank_score : undefined,
    image_url: extractPosterUrl(item),
    anilist_id: extractAniListId(item) || 0,
    shared_tags: Array.isArray(item?.shared_tags) ? item.shared_tags.slice(0, 6) : [],
    synopsis: truncateText(item?.synopsis || item?.description || "", 120),
  };
}

function sanitizeSceneItem(s: any): any {
  return {
    title: s?.title || s?.title_english || "Unknown Anime",
    episode_number: s?.episode_number ?? s?.episode ?? "?",
    scene_number: s?.scene_number ?? s?.scene ?? "",
    timestamp_range: s?.timestamp_range || "",
    summary: truncateText(s?.summary || s?.raw_summary || "", 180),
    anilist_id: extractAniListId(s) || 0,
  };
}

export function registerUI(ctx: $ui.Context): void {
  ensureGojaPolyfills();
  {
    const adaptedFetch = createSeanimeFetchAdapter(ctx);

    function makeClient(overrideKey?: string): AARClient | null {
      const key = (overrideKey !== undefined ? overrideKey : getStoredApiKey()).trim();
      if (!key) return null;
      return new AARClient({ apiKey: key, timeoutMs: 0, fetch: adaptedFetch });
    }

    // ---------- Shared State ----------
    const prefsState = ctx.state<PluginPrefs>(loadPrefs());
    const apiKeyState = ctx.state<string>(getStoredApiKey());
    const settingsSubTab = ctx.state<"account" | "modules" | "search" | "seeds" | "theme">("account");
    const loading = ctx.state<boolean>(false);
    const errorMsg = ctx.state<string>("");
    const statusMsg = ctx.state<string>("");
    const balanceInfo = ctx.state<any>(null);
    const apiKeyInput = ctx.fieldRef<string>(getStoredApiKey());

    // Scoped Episode / Anime Search Modal state
    const modalTargetMediaId = ctx.state<number>(0);
    const modalTargetTitle = ctx.state<string>("");
    const modalTargetEpisode = ctx.state<number | null>(null);
    const modalLoading = ctx.state<boolean>(false);
    const modalError = ctx.state<string>("");
    const modalAnswer = ctx.state<string>("");
    const modalScenes = ctx.state<any[]>([]);
    const modalQueryRef = ctx.fieldRef<string>("");

    // Track active playback for instant "Search Current Episode" + Seek-to-Timestamp
    let playingMediaId = 0;
    let playingMediaTitle = "";
    let playingEpisodeNumber = 0;
    let isCurrentlyPlaying = false;

    try {
      ctx.playback.registerEventListener((ev) => {
        if (ev?.isVideoStarted || ev?.isStreamStarted) isCurrentlyPlaying = true;
        if (ev?.isVideoStopped || ev?.isStreamStopped || ev?.isVideoCompleted || ev?.isStreamCompleted) isCurrentlyPlaying = false;
        if (ev?.state?.mediaId) playingMediaId = Number(ev.state.mediaId);
        if (ev?.state?.mediaTitle) playingMediaTitle = String(ev.state.mediaTitle);
        if (ev?.state?.episodeNumber) playingEpisodeNumber = Number(ev.state.episodeNumber);
      });
    } catch {}

    let activeMediaId = 0;
    let activeMediaKind: "anime" | "manga" = "anime";
    let activeMediaTitle = "";
    let activeMediaLoaded = false;
    let discoverActiveTab: "anime" | "manga" | "schedule" = "anime";
    let balanceInFlight = false;
    let lastBalanceAt = 0;
    let discoverVisible = true;
    let animeRecsVisible = true;
    let mangaRecsVisible = true;
    const mountedFlags: Record<string, boolean> = {};

    function setWebviewVisible(wv: $ui.Webview, current: boolean, next: boolean): boolean {
      if (current === next) return current;
      try { next ? wv.show() : wv.hide(); } catch {}
      return next;
    }

    function setActionMounted(key: string, action: { mount(): void; unmount(): void }, next: boolean): void {
      if (mountedFlags[key] === next) return;
      mountedFlags[key] = next;
      try { next ? action.mount() : action.unmount(); } catch {}
    }

    const initPrefs = prefsState.get();
    let latestRecsState: any = {
      mediaId: 0, kind: "anime", title: "", hasKey: Boolean(getStoredApiKey()),
      autoLoad: initPrefs.autoLoadAnimeRecs, scope: initPrefs.recScope,
      showMatchBadge: initPrefs.showMatchBadge, showSearchButton: initPrefs.enableInAnimeSearch,
      loaded: false, loading: false,
      error: "", items: [], theme: buildThemePayload(initPrefs),
      showInAnimeSearch: false, iaLoading: false, iaError: "", iaAnswer: "", iaScenes: [],
    };
    let latestDiscoverState: any = {
      hasKey: Boolean(getStoredApiKey()), badge: "Key Required", scope: initPrefs.searchScope,
      localCount: getLocalAniListIds().rawIds.length, localOnly: initPrefs.defaultLocalOnly,
      nsfw: initPrefs.includeNsfw, showMatchBadge: initPrefs.showMatchBadge,
      tabs: { foryou: initPrefs.discoverShowForYou, scenes: initPrefs.discoverShowScenes, semantic: initPrefs.discoverShowSemantic },
      theme: buildThemePayload(initPrefs),
    };

    // ---------- Pure Control Hub Tray ----------
    const tray = ctx.newTray({
      iconUrl: ICON_URL,
      withContent: true,
      width: "468px",
      minHeight: "180px",
    });

    // ---------- Native Episode/Anime Search Modal ----------
    const episodeModal = ctx.newModal({
      title: "AAR Scene & Lore Search",
      description: "Search inside the current anime or episode with timestamped results.",
    });

    // ---------- Native Webviews (Transparent, Wheel-Scroll Safe) ----------
    const discoverWebview = ctx.newWebview({
      slot: "after-discover-screen-header",
      fullWidth: true,
      autoHeight: true,
      style: "background: transparent; color-scheme: dark; border: none;",
    });
    discoverWebview.setContent(() => buildDiscoverWebviewHtml());

    const animeRecsWebview = ctx.newWebview({
      slot: "anime-screen-bottom",
      fullWidth: true,
      autoHeight: true,
      style: "background: transparent; color-scheme: dark; border: none;",
    });
    animeRecsWebview.setContent(() => buildAnimeRecsWebviewHtml());

    const mangaRecsWebview = ctx.newWebview({
      slot: "manga-entry-screen-bottom",
      fullWidth: true,
      autoHeight: true,
      style: "background: transparent; color-scheme: dark; border: none;",
    });
    mangaRecsWebview.setContent(() => buildAnimeRecsWebviewHtml());

    let applyModulesFn: ((p: PluginPrefs) => void) | null = null;
    let refreshSearchPageFn: (() => void) | null = null;

    function updatePrefs(patch: Partial<PluginPrefs>): void {
      const next: PluginPrefs = { ...prefsState.get(), ...patch, prefsVersion: PREFS_VERSION };
      prefsState.set(next);
      savePrefs(next);
      const themePayload = buildThemePayload(next);
      pushDiscoverPatch({
        scope: next.searchScope,
        localOnly: next.defaultLocalOnly,
        nsfw: next.includeNsfw,
        showMatchBadge: next.showMatchBadge,
        tabs: { foryou: next.discoverShowForYou, scenes: next.discoverShowScenes, semantic: next.discoverShowSemantic },
        theme: themePayload,
      });
      pushRecsPatch({
        autoLoad: next.autoLoadAnimeRecs,
        scope: activeMediaKind === "manga" ? "manga" : "anime",
        showMatchBadge: next.showMatchBadge,
        showSearchButton: next.enableInAnimeSearch,
        theme: themePayload,
      });
      if (applyModulesFn) applyModulesFn(next);
      if (refreshSearchPageFn) refreshSearchPageFn();
      tray.update();
    }

    function formatBalanceBadge(b: any): string {
      if (!b) return "Connected";
      if (b.quota_tracked === false) return `${shortTierName(b.tier_name || "Admin")} · Unlimited`;
      const norm = fmtNum(b.total_normal_available ?? b.normal_quota_remaining ?? 0);
      const usd = Number(b.payg_balance_usd ?? 0);
      return `${shortTierName(b.tier_name || b.tier)} · ${norm}${usd > 0 ? ` · $${usd.toFixed(2)}` : ""}`;
    }

    function pushDiscoverPatch(patch: Record<string, any>): void {
      latestDiscoverState = { ...latestDiscoverState, ...patch };
      try { discoverWebview.channel.send("discover-state", latestDiscoverState); } catch {}
    }

    function pushRecsPatch(patch: Record<string, any>): void {
      latestRecsState = { ...latestRecsState, ...patch };
      try { animeRecsWebview.channel.send("recs-state", latestRecsState); } catch {}
      try { mangaRecsWebview.channel.send("recs-state", latestRecsState); } catch {}
    }

    function openMediaRoute(id: number, typeHint?: string): void {
      const t = String(typeHint || "").toLowerCase();
      const isManga = t === "manga" || t === "manhwa" || t === "manhua" || t === "light_novel" || t === "novel" || t === "one_shot" || (t === "" && activeMediaKind === "manga");
      ctx.screen.navigateTo(isManga ? "/manga/entry" : "/entry", { id: String(id) });
    }

    function openSettingsInTray(subTab?: "account" | "modules" | "search" | "seeds" | "theme"): void {
      if (subTab) settingsSubTab.set(subTab);
      errorMsg.set("");
      tray.open();
      tray.update();
    }

    function openScopedModal(mediaId: number, title: string, episodeNumber: number | null): void {
      if (!getStoredApiKey()) {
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
    }

    async function runModalSearch(kind: "scenes" | "lore"): Promise<void> {
      const client = makeClient();
      if (!client) { openSettingsInTray("account"); return; }
      const q = (modalQueryRef.current || "").trim();
      if (!q) { modalError.set("Enter a scene description or question."); episodeModal.update(); return; }
      const mid = modalTargetMediaId.get();
      const ep = modalTargetEpisode.get();
      modalLoading.set(true); modalError.set(""); modalAnswer.set("");
      episodeModal.update();
      try {
        const opts: Record<string, any> = { limit: 8, granularity: "scene" };
        if (mid > 0) opts.work_id = `anilist:${mid}`;
        if (ep !== null && ep > 0) opts.episode_number = ep;
        if (kind === "lore") {
          const data: any = await client.loreAsk(q, opts);
          modalAnswer.set(String(data?.answer || "No grounded answer found."));
          modalScenes.set((Array.isArray(data?.results) ? data.results : []).map(sanitizeSceneItem));
        } else {
          const data: any = await client.advancedSearch(q, opts);
          modalScenes.set((Array.isArray(data?.results) ? data.results : []).map(sanitizeSceneItem));
        }
        void refreshBalance(true);
      } catch (err) {
        modalError.set(formatSdkError(err));
      } finally {
        modalLoading.set(false);
        episodeModal.update();
      }
    }

    // ---------- Core SDK Actions (deduplicated & throttled — ZERO storms!) ----------
    async function refreshBalance(silent = true): Promise<any | null> {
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
      if (silent && now - lastBalanceAt < 10000) return balanceInfo.get();
      balanceInFlight = true;
      lastBalanceAt = now;
      try {
        const snap = await client.getBalance();
        balanceInfo.set(snap);
        const badge = formatBalanceBadge(snap);
        pushDiscoverPatch({ hasKey: true, badge, localCount: getLocalAniListIds().rawIds.length });
        pushRecsPatch({ hasKey: true });
        if (!silent) statusMsg.set("Balance refreshed.");
        return snap;
      } catch (err) {
        if (!silent) { errorMsg.set(formatSdkError(err)); }
        return null;
      } finally {
        balanceInFlight = false;
        tray.update();
      }
    }

    async function loadInlineAnimeRecs(mediaId: number, force = false): Promise<void> {
      if (!mediaId || mediaId <= 0) return;
      if (!force && activeMediaLoaded && activeMediaId === mediaId) return;
      const client = makeClient();
      if (!client) {
        pushRecsPatch({ mediaId, hasKey: false, loaded: false, loading: false, items: [], error: "" });
        return;
      }
      const p = prefsState.get();
      const wp = WEIGHT_PRESETS[p.weightPreset] || WEIGHT_PRESETS.vibe;
      // Strict per-page media type: Anime pages ALWAYS recommend Anime; Manga pages ALWAYS recommend Manga!
      const effectiveScope: "anime" | "manga" = activeMediaKind === "manga" ? "manga" : "anime";
      const cacheKey = `aar_recs_v4_${activeMediaKind}_${mediaId}_${effectiveScope}_${p.recLimit}_${p.useTags}_${p.recMinScore}_${p.weightPreset}`;
      if (!force && p.cacheTtlMinutes > 0) {
        const cached = ctx.cache.get<any[]>(cacheKey);
        if (Array.isArray(cached) && cached.length > 0) {
          activeMediaLoaded = true;
          pushRecsPatch({ mediaId, kind: activeMediaKind, title: activeMediaTitle, scope: effectiveScope, hasKey: true, loaded: true, loading: false, error: "", items: cached });
          return;
        }
      }
      activeMediaLoaded = true;
      pushRecsPatch({ mediaId, kind: activeMediaKind, title: activeMediaTitle, scope: effectiveScope, hasKey: true, loading: true, error: "" });
      try {
        const recBody: Record<string, any> = {
          seed_work_ids: [`anilist:${mediaId}`],
          exclude_same_franchise: p.excludeSameFranchise,
          include_adult: p.includeNsfw,
          use_tags: p.useTags,
          required_ids: ["anilist"],
          target_scope: effectiveScope,
          weights: { story: wp.story, vibe: wp.vibe, strengths: wp.strengths },
          limit: p.recLimit,
        };
        if (activeMediaKind === "manga") recBody.catalog = "all_sfw";
        if (p.recMinScore > 0) recBody.scope = { min_score: p.recMinScore, required_ids: ["anilist"] };
        const data = await client.request("POST", "/v2/recommend", { body: recBody });
        const raw = Array.isArray(data?.recommendations) ? data.recommendations : Array.isArray(data?.results) ? data.results : [];
        const items = raw.map(sanitizeCardItem).filter((x: any) => Number(x?.anilist_id || 0) > 0);
        if (p.cacheTtlMinutes > 0) ctx.cache.set(cacheKey, items, { ttl: p.cacheTtlMinutes * 60 * 1000 });
        if (activeMediaId === mediaId) {
          pushRecsPatch({ mediaId, kind: activeMediaKind, title: activeMediaTitle, scope: effectiveScope, hasKey: true, loaded: true, loading: false, error: "", items });
          // Re-align scroll smoothly after recommendations expand
          ctx.setTimeout(() => { void scrollToAnimePageBottom(ctx); }, 120);
        }
        void refreshBalance(true);
      } catch (err) {
        activeMediaLoaded = false;
        if (activeMediaId === mediaId) {
          pushRecsPatch({ mediaId, kind: activeMediaKind, title: activeMediaTitle, hasKey: Boolean(getStoredApiKey()), loaded: false, loading: false, error: formatSdkError(err) });
        }
      }
    }

    async function runForYouSeedsInDiscover(autoFallback = true): Promise<void> {
      const client = makeClient();
      if (!client) {
        pushDiscoverPatch({ hasKey: false, loading: false, resultMode: "foryou", error: `API key required. Sign up at ${SIGNUP_URL}` });
        return;
      }
      const p = prefsState.get();
      const wp = WEIGHT_PRESETS[p.weightPreset] || WEIGHT_PRESETS.vibe;
      const effectiveScope: "anime" | "manga" = discoverActiveTab === "manga" ? "manga" : "anime";
      const seeds = extractWatchlistSeeds(p);
      if (seeds.positiveIds.length === 0) {
        if (autoFallback && p.discoverShowSemantic) {
          pushDiscoverPatch({ loading: false, positiveSeeds: [], negativeSeeds: [], excludedCount: 0, fallbackToMode: "semantic" });
        } else {
          pushDiscoverPatch({ loading: false, resultMode: "foryou", positiveSeeds: [], negativeSeeds: [], excludedCount: 0, results: [], error: "No AniList ratings found yet. Log into AniList or adjust 'Positive Min Score' in Settings → Seeds." });
        }
        return;
      }
      pushDiscoverPatch({ loading: true, resultMode: "foryou", error: "", status: "", positiveSeeds: seeds.positiveDisplay, negativeSeeds: seeds.negativeDisplay, excludedCount: seeds.excludeIds.length });
      try {
        const body: Record<string, any> = {
          seed_work_ids: seeds.positiveIds,
          exclude_same_franchise: p.excludeSameFranchise,
          include_adult: p.includeNsfw,
          use_tags: p.useTags,
          required_ids: ["anilist"],
          target_scope: effectiveScope,
          weights: { story: wp.story, vibe: wp.vibe, strengths: wp.strengths },
          limit: p.recLimit,
        };
        if (seeds.negativeIds.length > 0) body.negative_work_ids = seeds.negativeIds;
        if (seeds.excludeIds.length > 0 && p.excludeWatched) body.exclude_ids = seeds.excludeIds;
        if (effectiveScope === "manga") body.catalog = "all_sfw";
        if (p.recMinScore > 0) body.scope = { min_score: p.recMinScore, required_ids: ["anilist"] };
        const data = await client.request("POST", "/v2/recommend", { body });
        const raw = Array.isArray(data?.recommendations) ? data.recommendations : Array.isArray(data?.results) ? data.results : [];
        const items = raw.map(sanitizeCardItem).filter((x: any) => Number(x?.anilist_id || 0) > 0);
        if (items.length === 0 && autoFallback && p.discoverShowSemantic) {
          pushDiscoverPatch({ loading: false, resultMode: "foryou", results: [], status: "", error: "", fallbackToMode: "semantic" });
          return;
        }
        pushDiscoverPatch({ loading: false, resultMode: "foryou", results: items, error: "", status: `${items.length} personalized pick${items.length === 1 ? "" : "s"} (+${seeds.positiveIds.length} / −${seeds.negativeIds.length} seeds)` });
        void refreshBalance(true);
      } catch (err) {
        if (autoFallback && p.discoverShowSemantic) {
          pushDiscoverPatch({ loading: false, resultMode: "foryou", error: "", fallbackToMode: "semantic" });
        } else {
          pushDiscoverPatch({ loading: false, resultMode: "foryou", error: formatSdkError(err) });
        }
      }
    }

    let checkDiscoverTabsFn: (() => void) | null = null;

    function syncActiveRoute(pathname: string, searchParams?: Record<string, string>): void {
      const cleanPath = (pathname || "").split("?")[0].replace(/\/+$/, "") || "/";
      const p = prefsState.get();
      if ((cleanPath === "/entry" || cleanPath === "/manga/entry") && searchParams?.id) {
        const kind: "anime" | "manga" = cleanPath === "/manga/entry" ? "manga" : "anime";
        const mid = Number(searchParams.id);
        if (Number.isFinite(mid) && mid > 0) {
          if (kind === "anime") {
            animeRecsVisible = setWebviewVisible(animeRecsWebview, animeRecsVisible, p.recsMode !== "seanime_only" && p.enableAnimeRecs);
          } else {
            mangaRecsVisible = setWebviewVisible(mangaRecsWebview, mangaRecsVisible, p.recsMode !== "seanime_only" && p.enableMangaRecs);
          }
          if (nativeRecsCtrl) ctx.setTimeout(() => nativeRecsCtrl?.apply(), 250);
          const changed = mid !== activeMediaId || kind !== activeMediaKind;
          if (changed) {
            activeMediaId = mid;
            activeMediaKind = kind;
            activeMediaTitle = "";
            activeMediaLoaded = false;
            const effectiveScope: ScopeOption = kind === "manga" ? "manga" : "anime";
            const cached = p.cacheTtlMinutes > 0
              ? ctx.cache.get<any[]>(`aar_recs_v4_${kind}_${mid}_${effectiveScope}_${p.recLimit}_${p.useTags}_${p.recMinScore}_${p.weightPreset}`)
              : null;
            const hasCached = Array.isArray(cached) && cached.length > 0;
            if (hasCached) activeMediaLoaded = true;
            pushRecsPatch({
              mediaId: mid, kind, title: "", hasKey: Boolean(getStoredApiKey()),
              autoLoad: p.autoLoadAnimeRecs, scope: effectiveScope,
              showSearchButton: p.enableInAnimeSearch,
              loaded: hasCached, loading: false, error: "",
              items: hasCached ? cached : [],
              showInAnimeSearch: false, iaLoading: false, iaError: "", iaAnswer: "", iaScenes: [],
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
          hasKey: Boolean(getStoredApiKey()),
          badge: balanceInfo.get() ? formatBalanceBadge(balanceInfo.get()) : (getStoredApiKey() ? "Connected" : "Key Required"),
          scope: p.searchScope, localCount: getLocalAniListIds().rawIds.length,
          tabs: { foryou: p.discoverShowForYou, scenes: p.discoverShowScenes, semantic: p.discoverShowSemantic },
          theme: buildThemePayload(p),
        });
        if (checkDiscoverTabsFn) checkDiscoverTabsFn();
      }
    }

    // ---------- Wire Discover Webview ----------
    discoverWebview.channel.on("discover-ready", () => {
      const p = prefsState.get();
      discoverVisible = setWebviewVisible(
        discoverWebview,
        discoverVisible,
        p.enableDiscoverBar && discoverActiveTab !== "schedule"
      );
      const effectiveDiscoverScope: ScopeOption = discoverActiveTab === "manga" ? "manga" : "anime";
      const localSeeds = extractWatchlistSeeds(p);
      // Always default to For You FIRST; if user has NO AniList ratings, fall back cleanly to Semantic (0 quota spent!)
      const shouldFallback = localSeeds.positiveIds.length === 0 && p.discoverShowSemantic;
      pushDiscoverPatch({
        hasKey: Boolean(getStoredApiKey()),
        badge: balanceInfo.get() ? formatBalanceBadge(balanceInfo.get()) : (getStoredApiKey() ? "Connected" : "Key Required"),
        scope: effectiveDiscoverScope,
        localCount: getLocalAniListIds().rawIds.length,
        localOnly: p.defaultLocalOnly, nsfw: p.includeNsfw, showMatchBadge: p.showMatchBadge,
        positiveSeeds: localSeeds.positiveDisplay,
        negativeSeeds: localSeeds.negativeDisplay,
        excludedCount: localSeeds.excludeIds.length,
        fallbackToMode: shouldFallback ? "semantic" : undefined,
        tabs: { foryou: p.discoverShowForYou, scenes: p.discoverShowScenes, semantic: p.discoverShowSemantic },
        theme: buildThemePayload(p),
      });
      if (getStoredApiKey() && !balanceInfo.get()) void refreshBalance(true);
    });
    discoverWebview.channel.on("open-settings", (payload: any) => openSettingsInTray(payload?.tab || "account"));
    discoverWebview.channel.on("open-entry", (payload: any) => { const id = Number(payload?.id || 0); if (id > 0) openMediaRoute(id, discoverActiveTab === "manga" ? "manga" : "anime"); });
    discoverWebview.channel.on("run-foryou", () => { void runForYouSeedsInDiscover(true); });
    discoverWebview.channel.on("run-discover", async (payload: any) => {
      const client = makeClient();
      const mode: "scenes" | "semantic" = payload?.mode === "scenes" ? "scenes" : "semantic";
      if (!client) { pushDiscoverPatch({ hasKey: false, loading: false, resultMode: mode, error: `API key required. Sign up at ${SIGNUP_URL}` }); return; }
      const p = prefsState.get();
      const effectiveDiscoverScope: ScopeOption = discoverActiveTab === "manga" ? "manga" : "anime";
      const q = String(payload?.query || "").trim();
      const localOnly = Boolean(payload?.localOnly);
      const nsfw = Boolean(payload?.nsfw);
      if (!q) { pushDiscoverPatch({ loading: false, resultMode: mode, error: "Please enter a query." }); return; }
      pushDiscoverPatch({ loading: true, resultMode: mode, error: "", status: "", answer: "" });
      try {
        if (mode === "scenes") {
          const data = await client.advancedSearch(q, { limit: p.searchLimit, granularity: "scene" });
          const raw = Array.isArray(data?.results) ? data.results : [];
          const items = raw.map(sanitizeSceneItem).filter((x: any) => Number(x?.anilist_id || 0) > 0);
          pushDiscoverPatch({ loading: false, resultMode: "scenes", results: items, error: "", status: `${items.length} timestamped scene${items.length === 1 ? "" : "s"} found` });
        } else {
          let workIds: string[] | undefined;
          if (localOnly) {
            const lib = getLocalAniListIds();
            if (lib.prefixed.length === 0) { pushDiscoverPatch({ loading: false, resultMode: "semantic", error: "No matched local anime in Seanime yet." }); return; }
            workIds = lib.prefixed;
          }
          const data = await client.request("POST", "/v2/search", {
            body: { question: q, limit: p.searchLimit, mode: p.searchMode, nsfw, rerank: p.useRerank, answer: p.includeAnswer, expand_franchise: p.expandFranchise, scope: buildSearchScope(effectiveDiscoverScope, nsfw, workIds) },
          });
          const raw = Array.isArray(data?.results) ? data.results : [];
          const items = raw.map(sanitizeCardItem).filter((x: any) => Number(x?.anilist_id || 0) > 0);
          pushDiscoverPatch({
            loading: false, resultMode: "semantic", results: items, error: "",
            answer: typeof data?.answer === "string" ? data.answer : "",
            status: `${items.length} ${effectiveDiscoverScope} match${items.length === 1 ? "" : "es"}${localOnly ? " (local library)" : ""}`,
          });
        }
        void refreshBalance(true);
      } catch (err) {
        pushDiscoverPatch({ loading: false, resultMode: mode, error: formatSdkError(err) });
      }
    });

    function wireRecsWebview(wv: $ui.Webview): void {
      wv.channel.on("recs-ready", () => {
        try { const st = ctx.screen.state().get(); if (st?.pathname) syncActiveRoute(st.pathname, st.searchParams); } catch {}
        const p = prefsState.get();
        pushRecsPatch({
          ...latestRecsState,
          hasKey: Boolean(getStoredApiKey()),
          autoLoad: p.autoLoadAnimeRecs,
          showSearchButton: p.enableInAnimeSearch,
          theme: buildThemePayload(p),
        });
      });
      wv.channel.on("open-settings", (payload: any) => openSettingsInTray(payload?.tab || "account"));
      wv.channel.on("open-entry", (payload: any) => { const id = Number(payload?.id || 0); if (id > 0) openMediaRoute(id); });
      wv.channel.on("load-recs", (payload: any) => { if (activeMediaId > 0) void loadInlineAnimeRecs(activeMediaId, Boolean(payload?.force)); });
      wv.channel.on("in-anime-search", async (payload: any) => {
        const client = makeClient();
        if (!client || activeMediaId <= 0) return;
        const kind = payload?.kind === "lore" ? "lore" : "scenes";
        const q = String(payload?.query || "").trim();
        if (!q) return;
        pushRecsPatch({ iaLoading: true, iaError: "", iaAnswer: "", iaScenes: [] });
        try {
          const opts = { limit: 6, granularity: "scene", work_id: `anilist:${activeMediaId}` };
          if (kind === "lore") {
            const data: any = await client.loreAsk(q, opts);
            pushRecsPatch({ iaLoading: false, iaAnswer: String(data?.answer || "No grounded answer found."), iaScenes: (Array.isArray(data?.results) ? data.results : []).map(sanitizeSceneItem) });
          } else {
            const data: any = await client.advancedSearch(q, opts);
            pushRecsPatch({ iaLoading: false, iaScenes: (Array.isArray(data?.results) ? data.results : []).map(sanitizeSceneItem) });
          }
          void refreshBalance(true);
        } catch (err) {
          pushRecsPatch({ iaLoading: false, iaError: formatSdkError(err) });
        }
      });
    }
    wireRecsWebview(animeRecsWebview);
    wireRecsWebview(mangaRecsWebview);

    // ---------- DOM Integrations (ZERO global setTimeout!) ----------
    const discoverSync = attachDiscoverTabSync(ctx, {
      onTabChange(tab) {
        discoverActiveTab = tab;
        const p = prefsState.get();
        const shouldShow = tab !== "schedule" && p.enableDiscoverBar;
        discoverVisible = setWebviewVisible(discoverWebview, discoverVisible, shouldShow);
        if (tab !== "schedule") {
          pushDiscoverPatch({ scope: tab });
        }
      },
    });
    checkDiscoverTabsFn = () => discoverSync.checkNow();

    // Auto-load AAR Recommendations ONLY if user explicitly enabled it in Settings → Seeds
    attachAnimeBottomLazyObserver(ctx, () => {
      const p = prefsState.get();
      const sectionEnabled = p.recsMode !== "seanime_only" && (activeMediaKind === "manga" ? p.enableMangaRecs : p.enableAnimeRecs);
      if (activeMediaId > 0 && p.autoLoadAnimeRecs && sectionEnabled && !activeMediaLoaded && getStoredApiKey()) {
        void loadInlineAnimeRecs(activeMediaId, false);
      }
    });

    const searchIntegration = attachSearchPageIntegration(ctx, {
      isEnabled: () => prefsState.get().enableSearchPage,
      isScenesEnabled: () => prefsState.get().discoverShowScenes,
      hasKey: () => Boolean(getStoredApiKey()),
      getShowMatchBadge: () => prefsState.get().showMatchBadge,
      getAccentColor: () => ACCENT_PRESETS[prefsState.get().accentPreset] || ACCENT_PRESETS.indigo,
      onRequireKey: () => openSettingsInTray("account"),
      onOpenEntry: (aid, typeHint) => openMediaRoute(aid, typeHint),
      async onRunSemantic(filters) {
        const client = makeClient();
        if (!client) return { items: [], error: `API key required. Sign up at ${SIGNUP_URL}` };
        const p = prefsState.get();
        const scopeType: ScopeOption = filters.mediaType || p.searchScope;
        const nsfw = filters.adult !== undefined ? filters.adult : p.includeNsfw;
        const scope = buildSearchScope(scopeType, nsfw);
        if (filters.minScore && filters.minScore > 0) scope.min_score = filters.minScore;
        if (filters.genres && filters.genres.length > 0) scope.genres = filters.genres;
        if (filters.tags && filters.tags.length > 0) scope.tags = filters.tags;
        try {
          const data = await client.request("POST", "/v2/search", {
            body: { question: filters.query, limit: p.searchLimit, mode: p.searchMode, nsfw, rerank: p.useRerank, answer: false, expand_franchise: p.expandFranchise, scope },
          });
          const raw = Array.isArray(data?.results) ? data.results : [];
          const items = raw.map(sanitizeCardItem).filter((x: any) => Number(x?.anilist_id || 0) > 0);
          void refreshBalance(true);
          return { items, status: `${items.length} ${scopeType === "all" ? "" : scopeType + " "}semantic match${items.length === 1 ? "" : "es"}` };
        } catch (err) {
          return { items: [], error: formatSdkError(err) };
        }
      },
      async onRunScenes(query) {
        const client = makeClient();
        if (!client) return { items: [], error: `API key required. Sign up at ${SIGNUP_URL}` };
        const p = prefsState.get();
        try {
          const data = await client.advancedSearch(query, { limit: p.searchLimit, granularity: "scene" });
          const raw = Array.isArray(data?.results) ? data.results : [];
          const items = raw.map(sanitizeSceneItem).filter((x: any) => Number(x?.anilist_id || 0) > 0);
          void refreshBalance(true);
          return { items, status: `${items.length} timestamped scene${items.length === 1 ? "" : "s"}` };
        } catch (err) {
          return { items: [], error: formatSdkError(err) };
        }
      },
    });
    refreshSearchPageFn = () => searchIntegration.refresh();

    try {
      ctx.screen.onNavigate((ev) => { syncActiveRoute(ev.pathname, ev.searchParams); searchIntegration.onRouteChange(ev.pathname); });
      const initial = ctx.screen.state().get();
      if (initial?.pathname) { syncActiveRoute(initial.pathname, initial.searchParams); searchIntegration.onRouteChange(initial.pathname); }
    } catch {}

    tray.onOpen(() => { if (getStoredApiKey()) void refreshBalance(true); });

    // ---------- Native Actions: Anime Page Buttons + Episode Menus ----------
    const similarBtn = ctx.action.newAnimePageButton({ label: "Similar (AAR)", intent: "primary-subtle", tooltipText: "Load & scroll to AAR Recommendations" });
    similarBtn.onClick(({ media }) => {
      if (!getStoredApiKey()) { openSettingsInTray("account"); return; }
      const title = media?.title?.userPreferred || media?.title?.english || media?.title?.romaji || `AniList #${media.id}`;
      activeMediaId = media.id;
      activeMediaKind = "anime";
      activeMediaTitle = title;
      if (prefsState.get().enableAnimeRecs) {
        animeRecsVisible = setWebviewVisible(animeRecsWebview, animeRecsVisible, true);
      }
      void loadInlineAnimeRecs(media.id, false);
      void scrollToAnimePageBottom(ctx);
      ctx.setTimeout(() => { void scrollToAnimePageBottom(ctx); }, 450);
    });

    const searchAnimeBtn = ctx.action.newAnimePageButton({ label: "Search in Anime (AAR)", intent: "gray-subtle", tooltipText: "Find timestamped scenes or ask lore inside this anime" });
    searchAnimeBtn.onClick(({ media }) => {
      const title = media?.title?.userPreferred || media?.title?.english || media?.title?.romaji || `AniList #${media.id}`;
      openScopedModal(media.id, title, null);
    });

    const mangaSimilarBtn = ctx.action.newMangaPageButton({ label: "Similar (AAR)", intent: "primary-subtle", tooltipText: "Load & scroll to AAR Manga Recommendations" });
    mangaSimilarBtn.onClick(({ media }) => {
      if (!getStoredApiKey()) { openSettingsInTray("account"); return; }
      const title = media?.title?.userPreferred || media?.title?.english || media?.title?.romaji || `AniList #${media.id}`;
      activeMediaId = media.id;
      activeMediaKind = "manga";
      activeMediaTitle = title;
      if (prefsState.get().enableMangaRecs) {
        mangaRecsVisible = setWebviewVisible(mangaRecsWebview, mangaRecsVisible, true);
      }
      void loadInlineAnimeRecs(media.id, false);
      void scrollToAnimePageBottom(ctx);
      ctx.setTimeout(() => { void scrollToAnimePageBottom(ctx); }, 450);
    });

    // Episode Card right-click/menu -> Search inside THIS episode!
    const epCardAction = ctx.action.newEpisodeCardContextMenuItem({ label: "Search This Episode (AAR)" });
    epCardAction.onClick(({ episode }) => {
      const mid = Number(episode?.baseAnime?.id || activeMediaId || 0);
      const title = episode?.baseAnime?.title?.userPreferred || episode?.baseAnime?.title?.english || activeMediaTitle || "";
      const epNum = Number(episode?.episodeNumber || 0);
      openScopedModal(mid, title, epNum > 0 ? epNum : null);
    });

    const gridActions: any[] = [];
    for (const gridType of ["library", "onlinestream", "torrentstream"] as const) {
      const gridItem = ctx.action.newEpisodeGridItemMenuItem({ label: "Search This Episode (AAR)", type: gridType });
      gridItem.onClick(({ episode }) => {
        const epAny = episode as any;
        const mid = Number(epAny?.baseAnime?.id || activeMediaId || 0);
        const title = epAny?.baseAnime?.title?.userPreferred || activeMediaTitle || "";
        const epNum = Number(epAny?.episodeNumber || 0);
        openScopedModal(mid, title, epNum > 0 ? epNum : null);
      });
      gridActions.push(gridItem);
    }

    // ---------- Command Palette (Ctrl+Shift+A) ----------
    const palette = ctx.newCommandPalette({ placeholder: "AAR Discovery & Episode Search...", keyboardShortcut: "mod+shift+a" });
    const paletteItems = [
      { label: "AAR: Search Current Episode (While Watching)", value: "aar-cur-ep", heading: "Anime Akashic Records", filterType: "includes" as const, onSelect: () => { palette.close(); openScopedModal(playingMediaId || activeMediaId, playingMediaTitle || activeMediaTitle, playingEpisodeNumber || null); } },
      { label: "AAR: Open /search (Semantic + Filters)", value: "aar-go-search", heading: "Anime Akashic Records", filterType: "includes" as const, onSelect: () => { palette.close(); ctx.screen.navigateTo("/search"); } },
      { label: "AAR: Open Discover (For You / Scenes)", value: "aar-go-discover", heading: "Anime Akashic Records", filterType: "includes" as const, onSelect: () => { palette.close(); ctx.screen.navigateTo("/discover"); } },
      { label: "AAR: Control Center & Settings", value: "aar-settings", heading: "Anime Akashic Records", filterType: "includes" as const, onSelect: () => { palette.close(); openSettingsInTray("account"); } },
    ];

    let paletteEnabledState: boolean | null = null;

    let nativeRecsCtrl: { apply(): void; stop(): void } | null = null;
    const isAarRecsAllowed = (kind: "anime" | "manga", p: PluginPrefs) =>
      p.recsMode !== "seanime_only" && (kind === "manga" ? p.enableMangaRecs : p.enableAnimeRecs);

    function applyModules(p: PluginPrefs): void {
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
        try { palette.setItems(p.enableCommandPalette ? paletteItems : []); } catch {}
      }
    }
    nativeRecsCtrl = attachNativeRecsController(ctx, () => prefsState.get().recsMode === "aar_only");
    applyModulesFn = applyModules;
    // Defer initial hide/unmount slightly so webview iframe content renders without racing Goja init
    ctx.setTimeout(() => { applyModules(prefsState.get()); }, 50);

    // ---------- Episode / Anime Search Modal Render ----------
    const onModalFind = ctx.eventHandler("aar-modal-find", () => { void runModalSearch("scenes"); });
    const onModalLore = ctx.eventHandler("aar-modal-lore", () => { void runModalSearch("lore"); });

    episodeModal.render(() => {
      const title = modalTargetTitle.get() || "Anime";
      const ep = modalTargetEpisode.get();
      const headerTxt = ep ? `${title} · Episode ${ep}` : `${title} · All Episodes`;
      const scenes = modalScenes.get();

      const sceneNodes = scenes.map((s, idx) => {
        const secs = parseTimestampToSeconds(s.timestamp_range);
        const canSeek = secs !== null && isCurrentlyPlaying && playingMediaId === modalTargetMediaId.get() && (!ep || playingEpisodeNumber === ep);
        const seekHandler = canSeek ? ctx.eventHandler(`aar-seek-${idx}`, () => {
          try { ctx.playback.seekTo(secs); ctx.toast.success(`Jumped to ${s.timestamp_range.split("-")[0].trim()}`); episodeModal.close(); } catch { ctx.toast.warning("Could not seek current player."); }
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
                    episodeModal.text({ text: `Ep ${s.episode_number}${s.scene_number ? ` · Sc ${s.scene_number}` : ""}`, style: { fontSize: "11.5px", fontWeight: "600", color: "#fafafa" } }),
                    episodeModal.text({ text: s.timestamp_range || "", style: { fontSize: "11px", fontFamily: "ui-monospace, monospace", color: "#a5b4fc" } }),
                  ],
                }),
                ...(s.summary ? [episodeModal.text({ text: s.summary, style: { fontSize: "11.5px", color: "#a1a1aa", lineHeight: "1.45" } })] : []),
                ...(canSeek ? [episodeModal.flex({ direction: "row", style: { justifyContent: "flex-end", marginTop: "3px" }, items: [episodeModal.button({ label: "Jump to Timestamp", size: "xs", intent: "primary", onClick: seekHandler })] })] : []),
              ],
            }),
          ],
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
              episodeModal.button({ label: modalLoading.get() ? "Searching..." : "Find Scenes", size: "sm", intent: "primary", loading: modalLoading.get(), onClick: onModalFind }),
            ],
          }),
          ...(modalError.get() ? [episodeModal.text({ text: modalError.get(), style: { fontSize: "12px", color: "#fca5a5" } })] : []),
          ...(modalAnswer.get() ? [episodeModal.div({ style: { padding: "10px 12px", borderRadius: "9px", backgroundColor: "#14141b", border: "1px solid rgba(129,140,248,0.3)" }, items: [episodeModal.text({ text: truncateText(modalAnswer.get(), 1600), style: { fontSize: "12px", color: "#e4e4e7", lineHeight: "1.55", whiteSpace: "pre-wrap" } })] })] : []),
          ...sceneNodes,
        ],
      });
    });

    // ---------- Tray Control Hub Handlers & Render ----------
    async function verifyAndSaveKey(): Promise<void> {
      const key = (apiKeyInput.current || "").trim();
      if (!key) { errorMsg.set(`Paste your API key from ${DASHBOARD_URL}`); tray.update(); return; }
      loading.set(true); errorMsg.set(""); statusMsg.set("");
      try {
        const client = new AARClient({ apiKey: key, timeoutMs: 0, fetch: adaptedFetch });
        const snap = await client.getBalance();
        $storage.set(STORAGE_API_KEY, key);
        apiKeyState.set(key);
        balanceInfo.set(snap);
        const badge = formatBalanceBadge(snap);
        statusMsg.set(`Connected — ${badge}`);
        ctx.toast.success(`AAR connected (${badge}).`);
        pushDiscoverPatch({ hasKey: true, badge, localCount: getLocalAniListIds().rawIds.length });
        pushRecsPatch({ hasKey: true });
      } catch (err) {
        errorMsg.set(formatSdkError(err));
        ctx.toast.error("Failed to verify AAR API key.");
      } finally { loading.set(false); tray.update(); }
    }

    function clearApiKey(): void {
      $storage.set(STORAGE_API_KEY, "");
      apiKeyState.set(""); apiKeyInput.setValue(""); balanceInfo.set(null);
      statusMsg.set("API key removed."); errorMsg.set("");
      pushDiscoverPatch({ hasKey: false, badge: "Key Required", results: [] });
      pushRecsPatch({ hasKey: false, loaded: false, items: [], error: "" });
      tray.update();
    }

    const onSubAccount = ctx.eventHandler("aar-sub-account", () => { settingsSubTab.set("account"); tray.update(); });
    const onSubModules = ctx.eventHandler("aar-sub-modules", () => { settingsSubTab.set("modules"); tray.update(); });
    const onSubSearch = ctx.eventHandler("aar-sub-search", () => { settingsSubTab.set("search"); tray.update(); });
    const onSubSeeds = ctx.eventHandler("aar-sub-seeds", () => { settingsSubTab.set("seeds"); tray.update(); });
    const onSubTheme = ctx.eventHandler("aar-sub-theme", () => { settingsSubTab.set("theme"); tray.update(); });
    const onSaveKey = ctx.eventHandler("aar-save-key", () => { void verifyAndSaveKey(); });
    const onClearKey = ctx.eventHandler("aar-clear-key", () => { clearApiKey(); });
    const onRefreshBalance = ctx.eventHandler("aar-refresh-balance", () => { void refreshBalance(false); });
    const onClearCache = ctx.eventHandler("aar-clear-cache", () => { ctx.cache.clear(); activeMediaLoaded = false; statusMsg.set("Cache cleared."); ctx.toast.success("AAR cache cleared."); tray.update(); });
    const onResetPrefs = ctx.eventHandler("aar-reset-prefs", () => { updatePrefs({ ...DEFAULT_PREFS }); statusMsg.set("Defaults restored."); });
    const onJumpDiscover = ctx.eventHandler("aar-jump-discover", () => { ctx.screen.navigateTo("/discover"); tray.close(); });
    const onJumpSearch = ctx.eventHandler("aar-jump-search", () => { ctx.screen.navigateTo("/search"); tray.close(); });
    const onJumpEpisode = ctx.eventHandler("aar-jump-ep", () => { tray.close(); openScopedModal(playingMediaId || activeMediaId, playingMediaTitle || activeMediaTitle, playingEpisodeNumber || null); });

    function pillGroup(keyPrefix: string, label: string, options: { label: string; value: any }[], current: any, onPick: (val: any) => void): any {
      return tray.stack({
        gap: 1, style: { gap: "4px" },
        items: [
          tray.text({ text: label, style: { fontSize: "11px", color: "#9ca3af", fontWeight: "500" } }),
          tray.flex({
            direction: "row", style: { gap: "4px", flexWrap: "wrap" },
            items: options.map((opt, idx) => {
              const active = current === opt.value;
              return tray.button({
                label: opt.label, size: "xs", intent: "gray-subtle",
                onClick: ctx.eventHandler(`aar-opt-${keyPrefix}-${idx}`, () => onPick(opt.value)),
                style: {
                  height: "24px", padding: "0 9px", fontSize: "11px", borderRadius: "6px", boxShadow: "none",
                  backgroundColor: active ? "rgba(97,82,223,0.22)" : "#121218",
                  border: active ? "1px solid rgba(129,140,248,0.5)" : "1px solid rgba(255,255,255,0.08)",
                  color: active ? "#e0e7ff" : "#a1a1aa",
                },
              });
            }),
          }),
        ],
      });
    }

    function prefSwitch(key: string, label: string, value: boolean, onToggle: () => void): any {
      return tray.switch({ label, size: "sm", side: "left", value, onChange: ctx.eventHandler(`aar-sw-${key}`, onToggle) });
    }

    function renderMetricTile(label: string, value: string, sub?: string, accentColor?: string): any {
      return tray.div({
        style: { flex: "1 1 0%", minWidth: "0", padding: "8px 10px", borderRadius: "8px", backgroundColor: "#0c0c10", border: "1px solid rgba(255,255,255,0.06)" },
        items: [
          tray.text({ text: label, style: { fontSize: "10.5px", color: "#9ca3af", marginBottom: "2px" } }),
          tray.text({ text: value, style: { fontSize: "13.5px", fontWeight: "600", color: accentColor || "#f4f4f5", fontVariantNumeric: "tabular-nums", lineHeight: "1.2" } }),
          ...(sub ? [tray.text({ text: sub, style: { fontSize: "10px", color: "#71717a", marginTop: "2px", fontVariantNumeric: "tabular-nums" } })] : []),
        ],
      });
    }

    tray.render(() => {
      const p = prefsState.get();
      const hasKey = Boolean(apiKeyState.get());
      const sub = settingsSubTab.get();
      const libCount = getLocalAniListIds().rawIds.length;
      const bal = balanceInfo.get();

      const header = tray.flex({
        direction: "row", gap: 2,
        style: { alignItems: "center", justifyContent: "space-between" },
        items: [
          tray.flex({
            direction: "row", gap: 2, style: { alignItems: "center", gap: "8px" },
            items: [
              tray.img({ src: ICON_URL, alt: "AAR", style: { width: "22px", height: "22px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.12)" } }),
              tray.text({ text: "AAR Control Center", style: { fontSize: "13.5px", fontWeight: "600", color: "#fafafa" } }),
            ],
          }),
          tray.span({
            text: hasKey ? formatBalanceBadge(bal) : "Key Required",
            style: hasKey
              ? { fontSize: "10.5px", fontWeight: "500", fontVariantNumeric: "tabular-nums", padding: "3px 8px", borderRadius: "999px", backgroundColor: "rgba(16,185,129,0.12)", border: "1px solid rgba(52,211,153,0.25)", color: "#6ee7b7", whiteSpace: "nowrap" }
              : { fontSize: "10.5px", fontWeight: "500", padding: "3px 8px", borderRadius: "999px", backgroundColor: "rgba(245,158,11,0.12)", border: "1px solid rgba(251,191,36,0.28)", color: "#fcd34d", whiteSpace: "nowrap" },
          }),
        ],
      });

      const quickLinks = tray.flex({
        direction: "row", style: { gap: "6px" },
        items: [
          tray.button({ label: "Search Page", size: "xs", intent: "gray-subtle", onClick: onJumpSearch, style: { flex: "1", height: "28px", borderRadius: "7px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)", fontSize: "11px" } }),
          tray.button({ label: "Discover", size: "xs", intent: "gray-subtle", onClick: onJumpDiscover, style: { flex: "1", height: "28px", borderRadius: "7px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)", fontSize: "11px" } }),
          tray.button({ label: playingEpisodeNumber > 0 ? `Ep ${playingEpisodeNumber} Search` : "Anime Search", size: "xs", intent: "primary-subtle", onClick: onJumpEpisode, style: { flex: "1", height: "28px", borderRadius: "7px", fontSize: "11px" } }),
        ],
      });

      const subNav = tray.flex({
        direction: "row",
        style: { gap: "3px", padding: "3px", borderRadius: "9px", backgroundColor: "#0c0c10", border: "1px solid rgba(255,255,255,0.07)" },
        items: [
          tray.button({ label: "Account", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "account" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubAccount }),
          tray.button({ label: "Modules", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "modules" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubModules }),
          tray.button({ label: "Search", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "search" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubSearch }),
          tray.button({ label: "Seeds", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "seeds" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubSeeds }),
          tray.button({ label: "Theme", size: "xs", intent: "gray-subtle", className: `aar-tab-btn ${sub === "theme" ? "aar-tab-active" : "aar-tab-inactive"}`, onClick: onSubTheme }),
        ],
      });

      const notices: any[] = [];
      if (errorMsg.get()) notices.push(tray.div({ style: { padding: "8px 10px", borderRadius: "8px", backgroundColor: "rgba(239,68,68,0.1)", border: "1px solid rgba(248,113,113,0.28)" }, items: [tray.text({ text: errorMsg.get(), style: { fontSize: "11.5px", color: "#fca5a5" } })] }));
      else if (statusMsg.get()) notices.push(tray.text({ text: statusMsg.get(), style: { fontSize: "11px", color: "#6ee7b7" } }));

      let subBody: any[] = [];
      if (sub === "account") {
        const balanceBlock: any[] = bal
          ? bal.quota_tracked === false
            ? [tray.div({ style: { padding: "11px 12px", borderRadius: "10px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)" }, items: [tray.flex({ direction: "row", style: { alignItems: "center", justifyContent: "space-between" }, items: [tray.text({ text: `${bal.tier_name || "Admin"} · Unlimited`, style: { fontSize: "12.5px", fontWeight: "600", color: "#6ee7b7" } }), tray.button({ label: "Refresh", size: "xs", intent: "gray-subtle", onClick: onRefreshBalance })] })] })]
            : [
                tray.div({
                  style: { padding: "11px 12px", borderRadius: "10px", backgroundColor: "#14141b", border: "1px solid rgba(255,255,255,0.08)" },
                  items: [
                    tray.stack({
                      gap: 2, style: { gap: "8px" },
                      items: [
                        tray.flex({ direction: "row", style: { alignItems: "center", justifyContent: "space-between" }, items: [tray.flex({ direction: "row", style: { alignItems: "center", gap: "7px" }, items: [tray.text({ text: String(bal.tier_name || bal.tier), style: { fontSize: "12.5px", fontWeight: "600", color: "#fafafa" } }), tray.span({ text: String(bal.subscription_status || "active"), style: { fontSize: "10px", fontWeight: "500", padding: "1px 6px", borderRadius: "999px", backgroundColor: "rgba(16,185,129,0.14)", color: "#6ee7b7" } })] }), tray.button({ label: "Refresh", size: "xs", intent: "gray-subtle", style: { height: "24px", fontSize: "11px", padding: "0 9px", borderRadius: "6px", backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }, onClick: onRefreshBalance })] }),
                        tray.flex({ direction: "row", style: { gap: "7px" }, items: [renderMetricTile("Normal Quota", fmtNum(bal.total_normal_available ?? bal.normal_quota_remaining), `of ${fmtNum(bal.normal_quota_max)}`), renderMetricTile("Advanced / Lore", fmtNum(bal.total_advanced_available ?? bal.advanced_quota_remaining), `of ${fmtNum(bal.advanced_quota_max)}`)] }),
                        tray.flex({ direction: "row", style: { gap: "7px" }, items: [renderMetricTile("PAYG Wallet", `$${Number(bal.payg_balance_usd || 0).toFixed(2)}`, `~${fmtNum(bal.payg_equivalent_normal_requests)} Normal`, Number(bal.payg_balance_usd || 0) > 0 ? "#6ee7b7" : "#f4f4f5"), Number(bal.bonus_normal_remaining || 0) > 0 ? renderMetricTile("Bonus Credits", fmtNum(bal.bonus_normal_remaining), "Normal pool", "#fcd34d") : renderMetricTile("Reset Window", bal.days_remaining != null ? `${bal.days_remaining}d` : "Never", bal.rate_limits ? `${bal.rate_limits.rps} rps · ${bal.rate_limits.rpm} rpm` : "Live balance")] }),
                      ],
                    }),
                  ],
                }),
              ]
          : [];
        subBody = [
          ...balanceBlock,
          tray.div({ className: "aar-input", items: [tray.input({ label: "API Key", placeholder: "aar_live_...", fieldRef: apiKeyInput })] }),
          tray.flex({
            direction: "row", style: { alignItems: "center", justifyContent: "space-between", gap: "8px" },
            items: [
              tray.text({ text: `${fmtNum(libCount)} local anime matched`, style: { fontSize: "11px", color: "#71717a" } }),
              tray.flex({ direction: "row", style: { gap: "6px" }, items: [...(hasKey ? [tray.button({ label: "Clear", size: "sm", intent: "gray-subtle", onClick: onClearKey, style: { height: "30px", padding: "0 12px", borderRadius: "7px", backgroundColor: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "#a1a1aa" } })] : []), tray.button({ label: loading.get() ? "Verifying..." : hasKey ? "Update Key" : "Connect", size: "sm", intent: "primary", loading: loading.get(), onClick: onSaveKey, style: { height: "30px", padding: "0 14px", borderRadius: "7px" } })] }),
            ],
          }),
          tray.div({
            style: { borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "8px" },
            items: [tray.flex({ direction: "row", style: { justifyContent: "space-between" }, items: [tray.anchor({ text: "Get free key", href: SIGNUP_URL, target: "_blank", style: { fontSize: "11px", color: "#a5b4fc", textDecoration: "none" } }), tray.anchor({ text: "Dashboard", href: DASHBOARD_URL, target: "_blank", style: { fontSize: "11px", color: "#9ca3af", textDecoration: "none" } }), tray.anchor({ text: "Plans & Pro+", href: PRICING_URL, target: "_blank", style: { fontSize: "11px", color: "#9ca3af", textDecoration: "none" } })] })],
          }),
        ];
      } else if (sub === "modules") {
        subBody = [
          tray.div({
            style: { padding: "9px 11px", borderRadius: "9px", backgroundColor: "rgba(97,82,223,0.1)", border: "1px solid rgba(129,140,248,0.25)" },
            items: [tray.text({ text: "Show or hide individual AAR parts across Seanime. Changes apply instantly with no restart.", style: { fontSize: "11px", color: "#c7d2fe", lineHeight: "1.4" } })],
          }),
          pillGroup("mod-recmode", "Primary Recommendations Source", [
            { label: "Both", value: "both" },
            { label: "AAR Only (Hide Seanime)", value: "aar_only" },
            { label: "Seanime Only", value: "seanime_only" },
          ], p.recsMode, (v) => updatePrefs({ recsMode: v })),
          tray.text({ text: "Page Integrations", style: { fontSize: "11px", color: "#9ca3af", fontWeight: "600", marginTop: "2px" } }),
          tray.stack({
            gap: 1, style: { gap: "6px" },
            items: [
              prefSwitch("mod-search", "Show AAR modes on /search page", p.enableSearchPage, () => updatePrefs({ enableSearchPage: !p.enableSearchPage })),
              prefSwitch("mod-discover", "Show AAR bar on /discover page", p.enableDiscoverBar, () => updatePrefs({ enableDiscoverBar: !p.enableDiscoverBar })),
              prefSwitch("mod-anime-recs", "Show AAR Recs on Anime pages", p.enableAnimeRecs, () => updatePrefs({ enableAnimeRecs: !p.enableAnimeRecs })),
              prefSwitch("mod-manga-recs", "Show AAR Recs on Manga pages", p.enableMangaRecs, () => updatePrefs({ enableMangaRecs: !p.enableMangaRecs })),
              prefSwitch("auto-recs-mod", "Auto-load recs on scroll (uses quota!)", p.autoLoadAnimeRecs, () => updatePrefs({ autoLoadAnimeRecs: !p.autoLoadAnimeRecs })),
            ],
          }),
          tray.text({ text: "Discover Tabs", style: { fontSize: "11px", color: "#9ca3af", fontWeight: "600", marginTop: "4px" } }),
          tray.stack({
            gap: 1, style: { gap: "6px" },
            items: [
              prefSwitch("mod-d-fy", "Show 'For You (Seeds)' tab", p.discoverShowForYou, () => updatePrefs({ discoverShowForYou: !p.discoverShowForYou })),
              prefSwitch("mod-d-sc", "Show 'Scene Lookup' tab", p.discoverShowScenes, () => updatePrefs({ discoverShowScenes: !p.discoverShowScenes })),
              prefSwitch("mod-d-sm", "Show 'Semantic' tab", p.discoverShowSemantic, () => updatePrefs({ discoverShowSemantic: !p.discoverShowSemantic })),
            ],
          }),
          tray.text({ text: "Buttons & Shortcuts", style: { fontSize: "11px", color: "#9ca3af", fontWeight: "600", marginTop: "4px" } }),
          tray.stack({
            gap: 1, style: { gap: "6px" },
            items: [
              prefSwitch("mod-btn-sim", "Show 'Similar (AAR)' button", p.enableSimilarButton, () => updatePrefs({ enableSimilarButton: !p.enableSimilarButton })),
              prefSwitch("mod-btn-in", "Show 'Search in Anime (AAR)' button & panel", p.enableInAnimeSearch, () => updatePrefs({ enableInAnimeSearch: !p.enableInAnimeSearch })),
              prefSwitch("mod-ep-menu", "Show 'Search This Episode (AAR)' menus", p.enableEpisodeMenu, () => updatePrefs({ enableEpisodeMenu: !p.enableEpisodeMenu })),
              prefSwitch("mod-palette", "Enable Ctrl+Shift+A Command Palette", p.enableCommandPalette, () => updatePrefs({ enableCommandPalette: !p.enableCommandPalette })),
            ],
          }),
        ];
      } else if (sub === "search") {
        subBody = [
          pillGroup("s-scope", "Default Media Scope (auto-synced on Discover)", [{ label: "Anime", value: "anime" }, { label: "Manga", value: "manga" }, { label: "Light Novel", value: "light_novel" }, { label: "All", value: "all" }], p.searchScope, (v) => updatePrefs({ searchScope: v })),
          pillGroup("s-mode", "Search Mode", [{ label: "Hybrid", value: "hybrid" }, { label: "Vector", value: "vector" }, { label: "Keyword", value: "keyword" }], p.searchMode, (v) => updatePrefs({ searchMode: v })),
          pillGroup("s-lim", "Results Per Search", [{ label: "8", value: 8 }, { label: "14", value: 14 }, { label: "20", value: 20 }, { label: "30", value: 30 }], p.searchLimit, (v) => updatePrefs({ searchLimit: v })),
          tray.stack({
            gap: 1, style: { gap: "6px", paddingTop: "4px" },
            items: [
              prefSwitch("def-local", "Default to local library only", p.defaultLocalOnly, () => updatePrefs({ defaultLocalOnly: !p.defaultLocalOnly })),
              prefSwitch("nsfw", "Include +18 / adult catalog", p.includeNsfw, () => updatePrefs({ includeNsfw: !p.includeNsfw })),
              prefSwitch("rerank", "Enable AI Reranker (higher precision)", p.useRerank, () => updatePrefs({ useRerank: !p.useRerank })),
              prefSwitch("answer", "Include Grounded AI Answer", p.includeAnswer, () => updatePrefs({ includeAnswer: !p.includeAnswer })),
              prefSwitch("expand", "Expand same franchise", p.expandFranchise, () => updatePrefs({ expandFranchise: !p.expandFranchise })),
            ],
          }),
        ];
      } else if (sub === "seeds") {
        subBody = [
          pillGroup("r-weights", "Vector Weights (0–10: Vibe / Story / Strengths)", [{ label: "Vibe-First (Default)", value: "vibe" }, { label: "Vibe+Plot (6/4)", value: "vibe_plot" }, { label: "Balanced (4/4/2)", value: "balanced" }, { label: "Plot-First (6/2.5)", value: "plot" }, { label: "Craft (5.5)", value: "strengths" }], p.weightPreset, (v) => updatePrefs({ weightPreset: v })),
          pillGroup("r-scope", "Recommendation Scope", [{ label: "Anime", value: "anime" }, { label: "Manga", value: "manga" }, { label: "Light Novel", value: "light_novel" }, { label: "All", value: "all" }], p.recScope, (v) => updatePrefs({ recScope: v })),
          pillGroup("r-lim", "Recommendations Count", [{ label: "7", value: 7 }, { label: "14", value: 14 }, { label: "21", value: 21 }], p.recLimit, (v) => updatePrefs({ recLimit: v })),
          pillGroup("r-minsc", "Minimum Score Filter (Optional)", [{ label: "Off", value: 0 }, { label: "6.5+", value: 6.5 }, { label: "7.0+", value: 7.0 }, { label: "7.5+", value: 7.5 }, { label: "8.0+", value: 8.0 }], p.recMinScore, (v) => updatePrefs({ recMinScore: v })),
          pillGroup("r-pos", "Positive Seed Min Rating", [{ label: "7+", value: 7 }, { label: "8+", value: 8 }, { label: "9+", value: 9 }, { label: "10", value: 10 }], p.posMinScore, (v) => updatePrefs({ posMinScore: v })),
          pillGroup("r-neg", "Negative Seed Max Rating", [{ label: "≤ 3", value: 3 }, { label: "≤ 4", value: 4 }, { label: "≤ 5", value: 5 }, { label: "≤ 6", value: 6 }], p.negMaxScore, (v) => updatePrefs({ negMaxScore: v })),
          pillGroup("r-ttl", "Anime Page Cache TTL", [{ label: "Off", value: 0 }, { label: "15m", value: 15 }, { label: "30m", value: 30 }, { label: "2h", value: 120 }], p.cacheTtlMinutes, (v) => updatePrefs({ cacheTtlMinutes: v })),
          tray.stack({
            gap: 1, style: { gap: "6px", paddingTop: "4px" },
            items: [
              prefSwitch("auto-recs", "Lazy-load AAR Recs when scrolling down", p.autoLoadAnimeRecs, () => updatePrefs({ autoLoadAnimeRecs: !p.autoLoadAnimeRecs })),
              prefSwitch("neg-drop", "Use Dropped anime as negative seeds", p.useDroppedAsNegative, () => updatePrefs({ useDroppedAsNegative: !p.useDroppedAsNegative })),
              prefSwitch("excl-watched", "Exclude watched / watching / dropped", p.excludeWatched, () => updatePrefs({ excludeWatched: !p.excludeWatched })),
              prefSwitch("excl-fran", "Exclude same franchise", p.excludeSameFranchise, () => updatePrefs({ excludeSameFranchise: !p.excludeSameFranchise })),
              prefSwitch("use-tags", "Blend tag overlap (off = pure semantic)", p.useTags, () => updatePrefs({ useTags: !p.useTags })),
            ],
          }),
          tray.flex({ direction: "row", style: { justifyContent: "flex-end" }, items: [tray.button({ label: "Clear Cache", size: "xs", intent: "gray-subtle", onClick: onClearCache })] }),
        ];
      } else {
        subBody = [
          pillGroup("th-bg", "Panel Theme", [{ label: "Seanime Dark", value: "seanime" }, { label: "AMOLED", value: "amoled" }, { label: "Slate", value: "slate" }, { label: "Midnight", value: "midnight" }], p.themePreset, (v) => updatePrefs({ themePreset: v })),
          pillGroup("th-acc", "Accent Color", [{ label: "Indigo", value: "indigo" }, { label: "Rose", value: "rose" }, { label: "Emerald", value: "emerald" }, { label: "Cyan", value: "cyan" }], p.accentPreset, (v) => updatePrefs({ accentPreset: v })),
          tray.stack({
            gap: 1, style: { gap: "6px", paddingTop: "4px" },
            items: [
              prefSwitch("show-match", "Show Match % badge on posters", p.showMatchBadge, () => updatePrefs({ showMatchBadge: !p.showMatchBadge })),
              prefSwitch("compact", "Compact poster grid density", p.compactCards, () => updatePrefs({ compactCards: !p.compactCards })),
            ],
          }),
          tray.flex({ direction: "row", style: { justifyContent: "flex-end", paddingTop: "6px", borderTop: "1px solid rgba(255,255,255,0.06)" }, items: [tray.button({ label: "Reset All Defaults", size: "xs", intent: "gray-subtle", style: { color: "#fda4af" }, onClick: onResetPrefs })] }),
        ];
      }

      return tray.div({
        className: "aar-root",
        style: { padding: "2px 0" },
        items: [
          tray.css({ css: TRAY_CSS }),
          tray.stack({
            gap: 2, style: { gap: "10px" },
            items: [header, quickLinks, subNav, ...notices, tray.div({ className: "aar-scroll", items: [tray.stack({ gap: 2, style: { gap: "10px", padding: "2px 0" }, items: subBody })] })],
          }),
        ],
      });
    });
  }
}

export function init(): void {
  $ui.register((ctx) => {
    registerUI(ctx);
  });
}
