"""Stdlib HTTP server exposing an AAR V2-compatible local API on 127.0.0.1:43220.

Because this server mirrors AAR's exact REST paths & JSON schemas, the official
`aarecords` JS/Python/Rust SDKs connect directly by setting `baseUrl` — zero forks!
"""

from __future__ import annotations

import json
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, Optional

from .config import LocalEngineConfig
from .embeddings import EMBED_REPO, RERANK_REPO, LocalModelManager, download_variant_dir
from .hardware import choose_torch_install_spec, evaluate_model_fit
from .indexer import LocalIndexer
from .search_engine import LocalSearchEngine
from .store import create_vector_store


class LocalAppState:
    def __init__(self, cfg: LocalEngineConfig) -> None:
        self.cfg = cfg
        self.models = LocalModelManager(cfg)
        self.store = create_vector_store(cfg)
        self.indexer = LocalIndexer(cfg, self.models, self.store)
        self.engine = LocalSearchEngine(cfg, self.models, self.store)
        self._lock = threading.RLock()

    def reconfigure(self, patch: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            prev_vdb = self.cfg.vector_backend
            prev_qurl = self.cfg.qdrant_url
            prev_qcol = self.cfg.qdrant_collection
            prev_embed_sig = (self.cfg.model_backend, self.cfg.embed_size, self.cfg.embed_precision, self.cfg.embed_dim, self.cfg.device)
            self.cfg.update_from_dict(patch)
            self.cfg.save()

            new_embed_sig = (self.cfg.model_backend, self.cfg.embed_size, self.cfg.embed_precision, self.cfg.embed_dim, self.cfg.device)
            if new_embed_sig != prev_embed_sig:
                self.models.unload()

            if (self.cfg.vector_backend, self.cfg.qdrant_url, self.cfg.qdrant_collection) != (prev_vdb, prev_qurl, prev_qcol):
                self.store.close()
                self.store = create_vector_store(self.cfg)
                self.indexer = LocalIndexer(self.cfg, self.models, self.store)
                self.engine = LocalSearchEngine(self.cfg, self.models, self.store)
            return self.status()

    def status(self) -> Dict[str, Any]:
        return {
            "status": "ok",
            "mode": "local_offline",
            "version": "0.1.0",
            "config": self.cfg.to_public_dict(),
            "models": self.models.status(),
            "store": self.store.stats(),
        }

    def close(self) -> None:
        self.models.unload()
        self.store.close()


def _make_handler(state: LocalAppState):
    class AARLocalHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            return  # keep output clean; override for verbose debugging if needed

        def _cors_headers(self) -> None:
            origin = self.headers.get("Origin") or ""
            if origin and (
                origin in state.cfg.allowed_origins
                or origin.startswith("http://127.0.0.1")
                or origin.startswith("http://localhost")
            ):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-API-Key, Authorization")

        def _send_json(self, code: int, payload: Dict[str, Any]) -> None:
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self._cors_headers()
            self.end_headers()
            self.wfile.write(raw)

        def _read_json(self) -> Dict[str, Any]:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0:
                return {}
            if length > 25 * 1024 * 1024:
                raise ValueError("Request body too large (max 25MB).")
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))

        def do_OPTIONS(self) -> None:
            self.send_response(204)
            self._cors_headers()
            self.end_headers()

        def do_GET(self) -> None:
            state.models.maybe_idle_unload()
            parsed = urllib.parse.urlparse(self.path)
            path = parsed.path.rstrip("/") or "/"
            qs = urllib.parse.parse_qs(parsed.query)
            try:
                if path == "/health":
                    return self._send_json(200, {"status": "ok", "mode": "local_offline"})
                if path in ("/balance", "/v2/balance"):
                    st = state.store.stats()
                    return self._send_json(
                        200,
                        {
                            "tier": "local",
                            "tier_name": f"Local Offline ({st['works_count']} indexed)",
                            "subscription_status": "local",
                            "quota_tracked": False,
                            "quota_cost": 0,
                            "normal_quota_remaining": 0,
                            "normal_quota_max": 0,
                            "total_normal_available": 0,
                            "advanced_quota_remaining": 0,
                            "advanced_quota_max": 0,
                            "total_advanced_available": 0,
                            "payg_balance_usd": 0.0,
                            "bonus_normal_remaining": 0,
                            "local_store": st,
                        },
                    )
                if path == "/local/status":
                    return self._send_json(200, state.status())
                if path == "/local/hardware":
                    refresh = ((qs.get("refresh") or ["false"])[0]).lower() == "true"
                    hw = state.models.get_hardware(refresh=refresh)
                    fit = evaluate_model_fit(
                        state.cfg.embed_size,
                        state.cfg.embed_precision,
                        hw,
                        rerank_enabled=state.cfg.rerank_enabled,
                        rerank_size=state.cfg.rerank_size,
                        rerank_precision=state.cfg.rerank_precision,
                        device_pref=state.cfg.device,
                    )
                    return self._send_json(200, {"hardware": hw, "model_fit": fit, "install_spec": choose_torch_install_spec(hw)})
                if path == "/local/config":
                    return self._send_json(200, state.cfg.to_public_dict())
                if path == "/advanced-search":
                    q = (qs.get("q") or [""])[0]
                    work_id = (qs.get("work_id") or [None])[0]
                    ep_raw = (qs.get("episode_number") or [None])[0]
                    ep_num = int(ep_raw) if ep_raw not in (None, "") else None
                    lim = int((qs.get("limit") or ["8"])[0])
                    res = state.engine.advanced_search_scenes(q, work_id=work_id, episode_number=ep_num, limit=lim)
                    return self._send_json(200, res)
                if path.startswith("/v2/recommend/"):
                    wid = urllib.parse.unquote(path[len("/v2/recommend/") :])
                    lim = int((qs.get("limit") or ["14"])[0])
                    scope_t = (qs.get("target_scope") or [None])[0]
                    req_ids = (qs.get("required_ids") or [None])[0]
                    body: Dict[str, Any] = {
                        "seed_work_ids": [wid],
                        "limit": lim,
                        "target_scope": scope_t,
                        "use_tags": ((qs.get("use_tags") or ["false"])[0]).lower() == "true",
                        "include_adult": ((qs.get("adult") or ["false"])[0]).lower() == "true",
                    }
                    if req_ids:
                        body["required_ids"] = [x.strip() for x in req_ids.split(",") if x.strip()]
                    return self._send_json(200, state.engine.recommend(body))
                return self._send_json(404, {"detail": f"Unknown endpoint: {path}"})
            except ValueError as e:
                return self._send_json(400, {"detail": str(e)})
            except Exception as e:
                return self._send_json(500, {"detail": str(e)})

        def do_POST(self) -> None:
            state.models.maybe_idle_unload()
            parsed = urllib.parse.urlparse(self.path)
            path = parsed.path.rstrip("/") or "/"
            try:
                body = self._read_json()
                if path == "/v2/search":
                    return self._send_json(200, state.engine.search(body))
                if path in ("/v2/recommend", "/advanced-recommend"):
                    return self._send_json(200, state.engine.recommend(body))
                if path in ("/lore-ask", "/lore_ask"):
                    q = str(body.get("query") or body.get("question") or body.get("q") or "").strip()
                    wid = body.get("work_id")
                    ep = body.get("episode_number")
                    lim = int(body.get("limit") or 6)
                    res = state.engine.advanced_search_scenes(q, work_id=wid, episode_number=ep, limit=lim)
                    if res["results"]:
                        snippets = [f"- Ep {r.get('episode_number') or '?'} ({r.get('timestamp_range') or ''}): {r.get('summary','')}" for r in res["results"][:3]]
                        res["answer"] = "Local scene matches (no cloud LLM used):\n" + "\n".join(snippets)
                    else:
                        res["answer"] = "No local scenes indexed yet. Import scene JSONL via POST /local/index/scenes or switch to Cloud API for full 834k+ scene RAG."
                    return self._send_json(200, res)
                if path == "/local/index":
                    works = body.get("works") if isinstance(body, dict) else []
                    force = bool(body.get("force", False))
                    return self._send_json(200, state.indexer.index_works(works or [], force=force))
                if path == "/local/index/scenes":
                    scenes = body.get("scenes") if isinstance(body, dict) else []
                    return self._send_json(200, state.indexer.index_scenes(scenes or []))
                if path == "/local/index/anilist":
                    ids = body.get("anilist_ids") or []
                    mtype = str(body.get("type") or "ANIME")
                    return self._send_json(200, state.indexer.sync_from_anilist_ids(ids, media_type=mtype))
                if path == "/local/config":
                    return self._send_json(200, state.reconfigure(body))
                if path == "/local/config/reset":
                    defaults = LocalEngineConfig(data_dir=state.cfg.data_dir, host=state.cfg.host, port=state.cfg.port)
                    return self._send_json(200, state.reconfigure(defaults.to_public_dict()))
                if path == "/local/unload":
                    return self._send_json(200, state.models.unload())
                if path == "/local/shutdown":
                    freed = state.models.unload()
                    srv = self.server
                    def _stop() -> None:
                        import time as _t
                        _t.sleep(0.15)
                        try:
                            srv.shutdown()
                        except Exception:
                            pass
                    threading.Thread(target=_stop, daemon=True).start()
                    return self._send_json(200, {"shutting_down": True, **freed})
                if path == "/local/download":
                    kind = str(body.get("kind") or "embed").lower()
                    size = str(body.get("size") or state.cfg.embed_size).lower()
                    prec = str(body.get("precision") or state.cfg.embed_precision).lower()
                    repo = RERANK_REPO if kind == "rerank" else EMBED_REPO
                    vdir = download_variant_dir(
                        repo,
                        size,
                        prec,
                        cache_dir=state.models._cache_dir(),
                        hf_token=state.cfg.hf_token or None,
                    )
                    return self._send_json(200, {"downloaded": True, "repo": repo, "variant": f"{size}/{prec}", "path": str(vdir)})
                if path == "/local/clear":
                    state.store.clear()
                    return self._send_json(200, {"cleared": True, "store": state.store.stats()})
                return self._send_json(404, {"detail": f"Unknown endpoint: {path}"})
            except ValueError as e:
                return self._send_json(400, {"detail": str(e)})
            except RuntimeError as e:
                return self._send_json(503, {"detail": str(e)})
            except Exception as e:
                return self._send_json(500, {"detail": str(e)})

    return AARLocalHandler


def create_server(cfg: LocalEngineConfig) -> tuple[ThreadingHTTPServer, LocalAppState]:
    state = LocalAppState(cfg)
    httpd = ThreadingHTTPServer((cfg.host, int(cfg.port)), _make_handler(state))
    return httpd, state
