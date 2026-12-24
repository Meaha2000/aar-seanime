/**
 * Native Seanime DOM integrations (v0.7.0):
 *  - Uses `ctx.setTimeout` exclusively (Goja has NO global `setTimeout`).
 *  - NEVER overwrites `id` on elements created with `ctx.dom.createElement(...)`!
 *    (Seanime tracks created elements by their internal `id` via `document.getElementById(id)`).
 *  - Syncs `/discover` tabs by observing Seanime's exact conditional containers:
 *      [data-discover-page-anime-container]
 *      [data-discover-page-schedule-container]
 *      [data-discover-page-manga-container]
 *  - Injects `[ Normal | ✦ AAR Semantic | Scene Lookup ]` directly into `/search`
 *    above `[data-media-card-grid]` reading live left-sidebar filters.
 *  - Smoothly scrolls `document.documentElement` for `Similar (AAR)`.
 */

export interface SearchFilterSnapshot {
  query: string;
  mediaType?: "anime" | "manga";
  adult?: boolean;
  minScore?: number;
  genres?: string[];
  tags?: string[];
}

export interface SearchDomCallbacks {
  isEnabled(): boolean;
  isScenesEnabled(): boolean;
  hasKey(): boolean;
  getShowMatchBadge(): boolean;
  getAccentColor(): { accent: string; accentBorder: string; accentText: string };
  onRequireKey(): void;
  onRunSemantic(filters: SearchFilterSnapshot): Promise<{
    items: any[];
    status?: string;
    error?: string;
  }>;
  onRunScenes(query: string): Promise<{
    items: any[];
    status?: string;
    error?: string;
  }>;
  onOpenEntry(anilistId: number, typeHint?: string): void;
}

export interface DiscoverTabCallbacks {
  onTabChange(tab: "anime" | "manga" | "schedule"): void;
}

function esc(v: unknown): string {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(u: unknown): string {
  return typeof u === "string" && /^https?:\/\//i.test(u) ? u : "";
}

function pct(v: unknown): string {
  if (typeof v !== "number" || !Number.isFinite(v)) return "";
  return (v > 1 ? Math.min(100, Math.round(v)) : Math.round(Math.max(0, Math.min(1, v)) * 100)) + "%";
}

function normPath(p: string): string {
  const s = (p || "").split("?")[0].split("#")[0].replace(/\/+$/, "");
  return s || "/";
}

/**
 * Watches Seanime's native Discover page conditional containers (`Anime | Schedule | Manga`).
 * Much more reliable than inspecting CSS classes on tab buttons.
 */
/**
 * Watches Seanime's native Discover tabs (`Anime | Schedule | Manga`) using Seanime's
 * exact StaticTabs active attribute: `[data-discover-page-header-tabs-inner-container] [data-current="true"]`.
 * React flips `data-current="true"` immediately on the first frame (no Framer Motion lag!).
 */
export function attachDiscoverTabSync(
  ctx: $ui.Context,
  cb: DiscoverTabCallbacks
): { checkNow(): void; stop(): void } {
  let lastTab = "";
  const stops: (() => void)[] = [];
  let clickBound = false;

  const parseTab = (raw: string): "anime" | "manga" | "schedule" | null => {
    const t = (raw || "").trim().toLowerCase();
    if (t.includes("schedule")) return "schedule";
    if (t.includes("manga")) return "manga";
    if (t.includes("anime")) return "anime";
    return null;
  };

  const emit = (tab: "anime" | "manga" | "schedule", force = false): void => {
    if (force || tab !== lastTab) {
      lastTab = tab;
      cb.onTabChange(tab);
    }
  };

  const checkNow = (force = false): void => {
    void (async () => {
      try {
        const cur = await ctx.dom.queryOne(
          '[data-discover-page-header-tabs-inner-container] [data-current="true"], [data-discover-page-header-tabs-container] [aria-current="page"]'
        );
        if (cur) {
          const tab = parseTab((await cur.getText()) || "");
          if (tab) emit(tab, force);
        }
      } catch {}
    })();
  };

  // Observe the exact active tab element (`data-current="true"`) directly
  try {
    const [stop] = ctx.dom.observe(
      '[data-discover-page-header-tabs-inner-container] [data-current="true"]',
      (els) => {
        if (!els || els.length === 0) return;
        void (async () => {
          try {
            const tab = parseTab((await els[0].getText()) || "");
            if (tab) emit(tab);
          } catch {}
        })();
      },
      { withInnerHTML: false }
    );
    stops.push(stop);
  } catch {}

  // Also bind clicks on the tab header bar for immediate sync on every click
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
  } catch {}

  return {
    checkNow: () => {
      lastTab = "";
      checkNow(true);
      ctx.setTimeout(() => checkNow(true), 150);
    },
    stop: () => {
      for (const s of stops) {
        try { s(); } catch {}
      }
    },
  };
}

/**
 * Triggers a callback when the anime/manga page bottom webview actually scrolls into view.
 */
export function attachAnimeBottomLazyObserver(
  ctx: $ui.Context,
  onVisible: () => void
): () => void {
  const stops: (() => void)[] = [];
  for (const sel of [
    "[data-anime-entry-page-content] iframe",
    "[data-manga-entry-page-content-container] iframe",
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
    } catch {}
  }
  return () => {
    for (const s of stops) {
      try { s(); } catch {}
    }
  };
}

/**
 * Smoothly scrolls `document.documentElement` (verified real scroll container in Seanime)
 * down to the `AAR Recommendations` section.
 */
export async function scrollToAnimePageBottom(ctx: $ui.Context): Promise<void> {
  try {
    const html = await ctx.dom.queryOne("html");
    if (html) {
      const prevBehavior = ((await html.getStyle("scroll-behavior")) as string) || "";
      html.setStyle("scroll-behavior", "smooth");
      const sh = Number((await html.getProperty("scrollHeight")) || 0);
      const ch = Number((await html.getProperty("clientHeight")) || 0);
      if (sh > 0) {
        // Align the bottom `AAR Recommendations` section nicely inside the viewport (not overshot!)
        const target = ch > 0 ? Math.max(0, sh - ch) : sh;
        html.setProperty("scrollTop", target);
      }
      ctx.setTimeout(() => {
        try {
          if (prevBehavior) html.setStyle("scroll-behavior", prevBehavior);
          else html.removeStyle("scroll-behavior");
        } catch {}
      }, 650);
    }
  } catch {
    // ignore
  }
}

/**
 * Hides or restores Seanime's built-in `Recommendations` heading + poster grid
 * on Anime and Manga entry pages (leaving `Relations` 100% untouched).
 */
export function attachNativeRecsController(
  ctx: $ui.Context,
  shouldHideNative: () => boolean
): { apply(): void; stop(): void } {
  const stops: (() => void)[] = [];

  const applyToContainer = async (selector: string): Promise<void> => {
    try {
      const container = await ctx.dom.queryOne(selector);
      if (!container) return;
      const headings = await container.query("h2");
      for (let i = 0; i < headings.length; i++) {
        const h = headings[i];
        const txt = String((await h.getText()) || "").trim().toLowerCase();
        if (txt !== "recommendations") continue;
        const parent = await h.getParent();
        if (!parent) continue;
        const children = await parent.getChildren();
        const hide = shouldHideNative();
        let targetIdx = -1;
        for (let j = 0; j < children.length; j++) {
          const ct = String((await children[j].getText()) || "").trim().toLowerCase();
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
    } catch {}
  };

  const apply = (): void => {
    void applyToContainer("[data-anime-entry-page-content]");
    void applyToContainer("[data-manga-entry-page-content-container]");
  };

  for (const sel of [
    "[data-anime-entry-page-content] h2",
    "[data-manga-entry-page-content-container] h2",
  ]) {
    try {
      const [stop] = ctx.dom.observe(sel, () => { apply(); }, { withInnerHTML: false });
      stops.push(stop);
    } catch {}
  }

  return {
    apply,
    stop: () => {
      for (const s of stops) {
        try { s(); } catch {}
      }
    },
  };
}

type SearchBarMode = "normal" | "semantic" | "scenes";

interface SavedSearchSession {
  mode: SearchBarMode;
  query: string;
  items: any[];
  status: string;
  isErr: boolean;
}

/**
 * Injects `[ Normal | ✦ AAR Semantic | Scene Lookup ]` into Seanime's `/search` page
 * right inside `[data-search-page-list]` — works EVEN when Seanime renders "Nothing to see"
 * (0 native AniList results!) AND restores the last AAR session on Back navigation (0 extra quota).
 *
 * CRITICAL: Never call `setAttribute("id", ...)` on created DOMElements because Seanime's
 * frontend looks up elements by their internal auto-assigned `id` (`document.getElementById`).
 */
export function attachSearchPageIntegration(ctx: $ui.Context, cb: SearchDomCallbacks): {
  onRouteChange(pathname: string): void;
  refresh(): void;
} {
  let mode: SearchBarMode = "normal";
  let currentPath = "/";
  let injectedBar: $ui.DOMElement | null = null;
  let injectedGrid: $ui.DOMElement | null = null;
  let listContainer: $ui.DOMElement | null = null;
  let titleInput: $ui.DOMElement | null = null;
  let barMountAttempts = 0;
  let mounting = false;
  let lastStatus = "";
  let lastErr = false;
  let savedSession: SavedSearchSession | null = null;

  async function readFiltersFromSidebar(): Promise<SearchFilterSnapshot> {
    const snap: SearchFilterSnapshot = { query: "" };
    try {
      const inp = titleInput || (await ctx.dom.queryOne('input[placeholder="Title"]'));
      if (inp) snap.query = String((await inp.getProperty("value")) || "").trim();
    } catch {}

    try {
      const selects = await ctx.dom.query("[data-advanced-search-options-content] select, select");
      for (let i = 0; i < selects.length; i++) {
        const val = String((await selects[i].getProperty("value")) || "").toLowerCase();
        if (val === "anime" || val === "manga") {
          snap.mediaType = val;
          break;
        }
      }
    } catch {}

    try {
      const switches = await ctx.dom.query('button[role="switch"], input[type="checkbox"]');
      for (let i = 0; i < switches.length; i++) {
        const el = switches[i];
        const parent = await el.getParent();
        const txt = String((await parent?.getText()) || "").toLowerCase();
        if (txt.includes("adult")) {
          const checked =
            (await el.getAttribute("aria-checked")) === "true" ||
            (await el.getAttribute("data-state")) === "checked" ||
            String(await el.getProperty("checked")) === "true";
          snap.adult = checked;
          break;
        }
      }
    } catch {}

    try {
      const scoreEl = await ctx.dom.queryOne("[data-advanced-search-options-score]");
      if (scoreEl) {
        const m = String((await scoreEl.getText()) || "").trim().match(/(\d+(?:\.\d+)?)/);
        if (m) {
          const n = Number(m[1]);
          if (Number.isFinite(n) && n > 0) snap.minScore = n > 10 ? n / 10 : n;
        }
      }
    } catch {}

    return snap;
  }

  async function setNativeVisible(show: boolean): Promise<void> {
    try {
      const list = listContainer || (await ctx.dom.queryOne("[data-search-page-list]"));
      if (list) {
        const children = await list.getChildren();
        for (let i = 0; i < children.length; i++) {
          const role = await children[i].getDataAttribute("aarRole");
          if (role === "search-mode-bar" || role === "search-results-grid") continue;
          if (show) children[i].removeStyle("display");
          else children[i].setStyle("display", "none");
        }
      }
      const lm = await ctx.dom.queryOne("[data-advanced-search-list-load-more-container]");
      if (lm) {
        if (show) lm.removeStyle("display");
        else lm.setStyle("display", "none");
      }
    } catch {}
  }

  function renderBarHtml(activeMode: SearchBarMode, statusText: string, isErr: boolean): string {
    const acc = cb.getAccentColor();
    const showScenes = cb.isScenesEnabled();
    const btnStyle = (isOn: boolean, isAar: boolean) =>
      `border:none;border-radius:999px;padding:6px 14px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background 140ms ease,color 140ms ease;background:${
        isOn ? (isAar ? acc.accent : "#252532") : "transparent"
      };color:${isOn ? "#ffffff" : "#a1a1aa"};`;
    const runLabel = activeMode === "scenes" ? "Find Scenes" : "Search with AAR";
    const hint = activeMode === "normal" ? "Switch to ✦ AAR Semantic to search by plot or vibe" : "";
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:6px 10px;margin-bottom:14px;border-radius:12px;background:rgba(15,15,22,0.72);border:1px solid ${activeMode !== "normal" ? acc.accentBorder : "rgba(255,255,255,0.09)"};">
        <div style="display:inline-flex;align-items:center;gap:4px;">
          <button data-aar-btn="normal" type="button" style="${btnStyle(activeMode === "normal", false)}">Normal</button>
          <button data-aar-btn="semantic" type="button" style="${btnStyle(activeMode === "semantic", true)}">✦ AAR Semantic</button>
          ${showScenes ? `<button data-aar-btn="scenes" type="button" style="${btnStyle(activeMode === "scenes", true)}">Scene Lookup</button>` : ""}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${statusText ? `<span style="font-size:12px;color:${isErr ? "#fca5a5" : "#d4d4d8"};">${esc(statusText)}</span>` : hint ? `<span style="font-size:11.5px;color:#71717a;">${esc(hint)}</span>` : ""}
          ${
            activeMode !== "normal"
              ? `<button data-aar-btn="run" type="button" style="border:1px solid ${acc.accentBorder};background:${acc.accent};color:#ffffff;border-radius:8px;padding:5px 13px;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;">${runLabel}</button>`
              : ""
          }
        </div>
      </div>
    `;
  }

  function renderPosterGridHtml(items: any[]): string {
    const showMatch = cb.getShowMatchBadge();
    const acc = cb.getAccentColor();
    if (!items || items.length === 0) {
      return `<div style="padding:18px;border-radius:12px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);color:#a1a1aa;font-size:13px;">Type a plot, vibe, or forgotten anime description in the <b>Title</b> box on the left and press <b>Enter</b> or click <b>Search with AAR</b>. Sidebar filters (Anime/Manga, Score, Adult) apply automatically.</div>`;
    }
    const cards = items
      .map((item) => {
        const title = String(item?.title || item?.title_english || "Untitled");
        const year = item?.release_year || item?.year || "";
        const fmt = String(item?.format || item?.type || "").toUpperCase();
        const sc = typeof item?.score === "number" && item.score > 1 ? `★ ${item.score.toFixed(1)}` : "";
        const sub = [fmt, year, sc].filter(Boolean).join(" · ");
        const match = showMatch ? pct(item?.final_score ?? item?.rerank_score ?? item?.score) : "";
        const img = safeUrl(item?.image_url);
        const aid = Number(item?.anilist_id || 0);
        const tp = String(item?.type || item?.format || "").toLowerCase();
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
      })
      .join("");
    return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px;width:100%;padding-bottom:24px;">${cards}</div>`;
  }

  function renderScenesGridHtml(items: any[]): string {
    const acc = cb.getAccentColor();
    if (!items || items.length === 0) {
      return `<div style="padding:18px;border-radius:12px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);color:#a1a1aa;font-size:13px;">Describe any scene in the <b>Title</b> box on the left and press <b>Enter</b> or click <b>Find Scenes</b> to search across 834k+ timestamped anime scenes.</div>`;
    }
    const cards = items
      .map((s) => {
        const title = String(s?.title || s?.title_english || "Unknown Anime");
        const ep = s?.episode_number ?? s?.episode ?? "?";
        const sc = s?.scene_number ?? s?.scene;
        const ts = String(s?.timestamp_range || "");
        const summ = String(s?.summary || s?.raw_summary || "");
        const aid = Number(s?.anilist_id || 0);
        return `
          <div data-aar-aid="${aid > 0 ? aid : ""}" data-aar-type="anime" style="cursor:${aid > 0 ? "pointer" : "default"};padding:13px;border-radius:11px;background:rgba(18,18,24,0.88);border:1px solid rgba(255,255,255,0.085);display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
              <span style="font-size:13px;font-weight:600;color:#fafafa;line-height:1.3;">${esc(title)}</span>
              <span style="font-size:10.5px;color:#d4d4d8;background:rgba(255,255,255,0.08);padding:2px 7px;border-radius:999px;white-space:nowrap;">Ep ${esc(ep)}${sc ? ` · Sc ${esc(sc)}` : ""}</span>
            </div>
            ${ts ? `<div style="font-size:11px;color:${acc.accentText};font-family:ui-monospace,monospace;">${esc(ts)}</div>` : ""}
            ${summ ? `<div style="font-size:11.5px;color:#a1a1aa;line-height:1.45;">${esc(summ)}</div>` : ""}
          </div>
        `;
      })
      .join("");
    return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;width:100%;padding-bottom:24px;">${cards}</div>`;
  }

  async function bindBarEvents(): Promise<void> {
    if (!injectedBar) return;
    const bNorm = await injectedBar.queryOne('[data-aar-btn="normal"]');
    const bSem = await injectedBar.queryOne('[data-aar-btn="semantic"]');
    const bScenes = await injectedBar.queryOne('[data-aar-btn="scenes"]');
    const bRun = await injectedBar.queryOne('[data-aar-btn="run"]');

    if (bNorm) {
      bNorm.addEventListener("click", () => {
        mode = "normal";
        lastStatus = "";
        lastErr = false;
        savedSession = null;
        void setNativeVisible(true);
        if (injectedGrid) injectedGrid.setStyle("display", "none");
        injectedBar?.setInnerHTML(renderBarHtml("normal", "", false));
        void bindBarEvents();
      });
    }
    if (bSem) {
      bSem.addEventListener("click", () => {
        if (!cb.hasKey()) { cb.onRequireKey(); return; }
        mode = "semantic";
        void runInlineSearch();
      });
    }
    if (bScenes) {
      bScenes.addEventListener("click", () => {
        if (!cb.hasKey()) { cb.onRequireKey(); return; }
        mode = "scenes";
        void runInlineSearch();
      });
    }
    if (bRun) {
      bRun.addEventListener("click", () => { void runInlineSearch(); });
    }
  }

  async function bindResultCards(): Promise<void> {
    if (!injectedGrid) return;
    const cards = await injectedGrid.query("[data-aar-aid]");
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const aid = Number((await card.getAttribute("data-aar-aid")) || 0);
      const tp = String((await card.getAttribute("data-aar-type")) || "");
      if (aid > 0) {
        card.addEventListener("click", () => cb.onOpenEntry(aid, tp));
      }
    }
  }

  async function runInlineSearch(): Promise<void> {
    if (!injectedBar || !injectedGrid || mode === "normal") return;
    const runMode = mode;
    const filters = await readFiltersFromSidebar();

    void setNativeVisible(false);
    injectedGrid.setStyle("display", "block");

    if (!filters.query) {
      lastStatus = runMode === "scenes" ? "Describe a scene in Title on the left" : "Type a description in Title on the left";
      lastErr = false;
      injectedBar.setInnerHTML(renderBarHtml(runMode, lastStatus, false));
      injectedGrid.setInnerHTML(runMode === "scenes" ? renderScenesGridHtml([]) : renderPosterGridHtml([]));
      await bindBarEvents();
      return;
    }

    lastStatus = runMode === "scenes" ? "Searching 834k+ scenes..." : "Searching semantically...";
    lastErr = false;
    injectedBar.setInnerHTML(renderBarHtml(runMode, lastStatus, false));
    injectedGrid.setInnerHTML(`<div style="padding:18px;color:#9ca3af;font-size:13px;">Querying Anime Akashic Records...</div>`);
    await bindBarEvents();

    const resp =
      runMode === "scenes"
        ? await cb.onRunScenes(filters.query)
        : await cb.onRunSemantic(filters);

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
      await bindResultCards();
    }
    await bindBarEvents();
  }

  function teardown(): void {
    try {
      void setNativeVisible(true);
      injectedBar?.remove();
      injectedGrid?.remove();
    } catch {}
    injectedBar = null;
    injectedGrid = null;
    mode = "normal";
  }

  async function restoreSavedSessionIfAny(): Promise<void> {
    if (!savedSession || savedSession.mode === "normal" || !injectedBar || !injectedGrid) return;
    mode = savedSession.mode;
    lastStatus = savedSession.status;
    lastErr = savedSession.isErr;
    try {
      if (titleInput && savedSession.query) {
        titleInput.setProperty("value", savedSession.query);
      }
    } catch {}
    await setNativeVisible(false);
    injectedGrid.setStyle("display", "block");
    injectedBar.setInnerHTML(renderBarHtml(mode, lastStatus, lastErr));
    injectedGrid.setInnerHTML(
      mode === "scenes" ? renderScenesGridHtml(savedSession.items) : renderPosterGridHtml(savedSession.items)
    );
    await bindResultCards();
    await bindBarEvents();
  }

  async function tryMountSearchPage(): Promise<void> {
    if (normPath(currentPath) !== "/search") return;
    if (!cb.isEnabled()) {
      teardown();
      return;
    }
    if (mounting) return;
    mounting = true;
    try {
      const list = await ctx.dom.queryOne("[data-search-page-list]");
      if (!list) {
        barMountAttempts++;
        if (barMountAttempts < 18) {
          ctx.setTimeout(() => { void tryMountSearchPage(); }, 220);
        }
        return;
      }
      listContainer = list;

      const existingBar = await ctx.dom.queryOne('[data-aar-role="search-mode-bar"]');
      if (existingBar) {
        injectedBar = existingBar;
        injectedGrid = await ctx.dom.queryOne('[data-aar-role="search-results-grid"]');
        if (savedSession && savedSession.mode !== "normal" && mode === "normal") {
          await restoreSavedSessionIfAny();
        } else {
          injectedBar.setInnerHTML(renderBarHtml(mode, lastStatus, lastErr));
          await bindBarEvents();
        }
        return;
      }

      titleInput = await ctx.dom.queryOne('input[placeholder="Title"]');
      if (titleInput) {
        titleInput.addEventListener("keydown", (ev: any) => {
          if (mode !== "normal" && ev?.key === "Enter") {
            void runInlineSearch();
          }
        });
      }

      // IMPORTANT: Do NOT overwrite `id`! Seanime uses its internal id for before/append/setInnerHTML.
      const bar = await ctx.dom.createElement("div");
      bar.setDataAttribute("aarRole", "search-mode-bar");
      bar.setInnerHTML(renderBarHtml(mode, lastStatus, lastErr));

      const resContainer = await ctx.dom.createElement("div");
      resContainer.setDataAttribute("aarRole", "search-results-grid");
      resContainer.setStyle("display", mode !== "normal" ? "block" : "none");

      // Anchor inside [data-search-page-list] so bar mounts even when Seanime renders "Nothing to see"!
      const kids = await list.getChildren();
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
        await restoreSavedSessionIfAny();
      } else {
        await bindBarEvents();
      }
    } catch {
      // safe no-op
    } finally {
      mounting = false;
    }
  }

  return {
    onRouteChange(pathname: string) {
      currentPath = pathname;
      if (normPath(pathname) === "/search") {
        barMountAttempts = 0;
        injectedBar = null;
        injectedGrid = null;
        listContainer = null;
        ctx.setTimeout(() => { void tryMountSearchPage(); }, 180);
      } else {
        // Keep savedSession alive so Back button restores exact AAR results!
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
        injectedGrid?.setStyle("display", "none");
      }
      if (injectedBar) {
        injectedBar.setInnerHTML(renderBarHtml(mode, lastStatus, lastErr));
        void bindBarEvents();
      } else {
        barMountAttempts = 0;
        void tryMountSearchPage();
      }
    },
  };
}
