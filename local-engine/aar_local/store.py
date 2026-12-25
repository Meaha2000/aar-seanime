"""Pluggable Local Vector Store:
  - `SQLiteVectorStore` (default): Zero-Docker portable SQLite + FTS5 BM25 + float32 BLOB cosine vectors.
    Also stores timestamped scenes for local `/advanced-search` support.
  - `QdrantVectorStore` (optional): Connects to a local Qdrant server (`http://127.0.0.1:6333`)
    or embedded disk Qdrant (`qdrant_client.QdrantClient(path=...)`).
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import sqlite3
import struct
import threading
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .config import LocalEngineConfig

try:
    import numpy as _np  # type: ignore
except Exception:
    _np = None


def _pack_vec(vec: Sequence[float]) -> bytes:
    return struct.pack(f"<{len(vec)}f", *(float(x) for x in vec))


def _unpack_vec(blob: bytes) -> List[float]:
    n = len(blob) // 4
    return list(struct.unpack(f"<{n}f", blob))


def _cosine_dot(a: Sequence[float], b: Sequence[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    if _np is not None:
        va = _np.asarray(a, dtype=_np.float32)
        vb = _np.asarray(b, dtype=_np.float32)
        return float(_np.dot(va, vb))
    return float(sum(x * y for x, y in zip(a, b)))


def _safe_fts_query(q: str) -> str:
    toks = re.findall(r"[a-zA-Z0-9\u3040-\u30ff\u4e00-\u9fff\u0600-\u06ff]+", q or "")
    toks = [t for t in toks if len(t) >= 2][:16]
    if not toks:
        return ""
    return " OR ".join(f'"{t}"*' for t in toks)


def _normalize_id_tokens(work: Dict[str, Any]) -> set[str]:
    out: set[str] = set()
    wid = str(work.get("work_id") or "").strip().lower()
    if wid:
        out.add(wid)
    al = work.get("anilist_id")
    if al:
        out.add(f"anilist:{int(al)}")
        out.add(f"al:{int(al)}")
        out.add(str(int(al)))
    mal = work.get("mal_id")
    if mal:
        out.add(f"mal:{int(mal)}")
        out.add(str(int(mal)))
    return out


def matches_scope(work: Dict[str, Any], scope: Optional[Dict[str, Any]], include_adult: bool) -> bool:
    is_adult = bool(work.get("is_adult", False))
    if not include_adult and is_adult:
        return False
    if not scope:
        return True

    # Media type filter
    types = scope.get("types") or ([scope["type"]] if scope.get("type") else None)
    if types:
        allowed = {str(t).strip().lower() for t in (types if isinstance(types, list) else [types])}
        wt = str(work.get("type") or work.get("media_type") or "anime").strip().lower()
        fmt = str(work.get("format") or "").strip().lower()
        if wt not in allowed and fmt not in allowed:
            return False

    # Required external IDs (e.g. ["anilist"])
    req_ids = scope.get("required_ids") or []
    if isinstance(req_ids, str):
        req_ids = [x.strip().lower() for x in re.split(r"[,+\s]+", req_ids) if x.strip()]
    for r in req_ids:
        rk = str(r).strip().lower().removesuffix("_id")
        if rk in ("anilist", "al") and not work.get("anilist_id"):
            return False
        if rk == "mal" and not work.get("mal_id"):
            return False

    # Adult flag inside scope
    if scope.get("adult") is False and is_adult:
        return False
    if scope.get("adult") is True and not is_adult:
        return False

    # work_ids / include_ids
    inc = scope.get("work_ids") or scope.get("include_ids")
    if inc:
        inc_set = {str(x).strip().lower() for x in inc}
        if not (_normalize_id_tokens(work) & inc_set):
            return False

    # exclude_ids
    exc = scope.get("exclude_ids") or scope.get("exclude_work_ids")
    if exc:
        exc_set = {str(x).strip().lower() for x in exc}
        if _normalize_id_tokens(work) & exc_set:
            return False

    # score / year
    min_sc = scope.get("min_score")
    if min_sc is not None:
        wsc = work.get("score")
        if wsc is None or float(wsc) < float(min_sc):
            return False
    yr = work.get("release_year") or work.get("year")
    if scope.get("min_year") is not None and (yr is None or int(yr) < int(scope["min_year"])):
        return False
    if scope.get("max_year") is not None and (yr is None or int(yr) > int(scope["max_year"])):
        return False

    # genres / tags
    genres = scope.get("genres")
    if genres:
        req_g = {str(g).strip().lower() for g in (genres if isinstance(genres, list) else [genres])}
        wg = {str(g).lower() for g in (work.get("genres") or [])}
        wt = {str(t).lower() for t in (work.get("tags") or [])}
        if req_g and not (req_g & (wg | wt)):
            return False

    tags = scope.get("tags")
    if tags:
        req_t = {str(t).strip().lower() for t in (tags if isinstance(tags, list) else [tags])}
        wt = {str(t).lower() for t in (work.get("tags") or [])} | {str(g).lower() for g in (work.get("genres") or [])}
        if req_t and not (req_t & wt):
            return False

    return True


def _work_row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    d = dict(row)
    for col in ("genres_json", "tags_json"):
        target = col.replace("_json", "")
        try:
            d[target] = json.loads(d.pop(col) or "[]")
        except Exception:
            d[target] = []
    d["is_adult"] = bool(d.get("is_adult", 0))
    return d


class SQLiteVectorStore:
    """Zero-Docker portable SQLite + FTS5 + float32 cosine vector store."""

    backend_name = "sqlite"

    def __init__(self, cfg: LocalEngineConfig) -> None:
        self.cfg = cfg
        self.path = cfg.sqlite_path()
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(self.path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL")
            self._conn.execute("PRAGMA synchronous=NORMAL")
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS local_works (
                    work_id TEXT PRIMARY KEY,
                    anilist_id INTEGER,
                    mal_id INTEGER,
                    type TEXT NOT NULL DEFAULT 'anime',
                    format TEXT DEFAULT '',
                    title TEXT NOT NULL,
                    title_english TEXT DEFAULT '',
                    synopsis TEXT DEFAULT '',
                    genres_json TEXT DEFAULT '[]',
                    tags_json TEXT DEFAULT '[]',
                    release_year INTEGER,
                    score REAL,
                    popularity INTEGER DEFAULT 0,
                    is_adult INTEGER DEFAULT 0,
                    image_url TEXT DEFAULT '',
                    document_text TEXT DEFAULT '',
                    content_hash TEXT DEFAULT '',
                    vec_dim INTEGER DEFAULT 0,
                    vec_blob BLOB,
                    updated_at REAL NOT NULL
                )
                """
            )
            self._conn.execute("CREATE INDEX IF NOT EXISTS idx_lw_al ON local_works(anilist_id)")
            self._conn.execute("CREATE INDEX IF NOT EXISTS idx_lw_type ON local_works(type)")
            self._conn.execute(
                """
                CREATE VIRTUAL TABLE IF NOT EXISTS local_works_fts USING fts5(
                    work_id UNINDEXED,
                    title,
                    title_english,
                    genres_text,
                    tags_text,
                    synopsis
                )
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS local_scenes (
                    scene_id TEXT PRIMARY KEY,
                    work_id TEXT NOT NULL,
                    anilist_id INTEGER,
                    title TEXT NOT NULL,
                    episode_number INTEGER,
                    scene_number INTEGER,
                    timestamp_range TEXT DEFAULT '',
                    summary TEXT DEFAULT '',
                    vec_dim INTEGER DEFAULT 0,
                    vec_blob BLOB,
                    updated_at REAL NOT NULL
                )
                """
            )
            self._conn.execute("CREATE INDEX IF NOT EXISTS idx_ls_al ON local_scenes(anilist_id)")
            self._conn.execute("CREATE INDEX IF NOT EXISTS idx_ls_wid ON local_scenes(work_id)")
            self._conn.execute(
                """
                CREATE VIRTUAL TABLE IF NOT EXISTS local_scenes_fts USING fts5(
                    scene_id UNINDEXED,
                    title,
                    summary
                )
                """
            )
            self._conn.commit()

    def get_existing_hashes(self, work_ids: Sequence[str]) -> Dict[str, Tuple[str, int]]:
        if not work_ids:
            return {}
        out: Dict[str, Tuple[str, int]] = {}
        with self._lock:
            for i in range(0, len(work_ids), 400):
                chunk = list(work_ids[i : i + 400])
                ph = ",".join("?" for _ in chunk)
                for r in self._conn.execute(
                    f"SELECT work_id, content_hash, vec_dim FROM local_works WHERE work_id IN ({ph})",
                    chunk,
                ).fetchall():
                    out[str(r["work_id"])] = (str(r["content_hash"] or ""), int(r["vec_dim"] or 0))
        return out

    def upsert_works(self, items: Sequence[Dict[str, Any]], vectors: Sequence[Sequence[float]]) -> int:
        now = time.time()
        count = 0
        with self._lock:
            for item, vec in zip(items, vectors):
                wid = str(item["work_id"])
                genres = list(item.get("genres") or [])
                tags = list(item.get("tags") or [])
                blob = _pack_vec(vec)
                self._conn.execute(
                    """
                    INSERT OR REPLACE INTO local_works (
                        work_id, anilist_id, mal_id, type, format, title, title_english,
                        synopsis, genres_json, tags_json, release_year, score, popularity,
                        is_adult, image_url, document_text, content_hash, vec_dim, vec_blob, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        wid,
                        int(item["anilist_id"]) if item.get("anilist_id") else None,
                        int(item["mal_id"]) if item.get("mal_id") else None,
                        str(item.get("type") or "anime").lower(),
                        str(item.get("format") or ""),
                        str(item.get("title") or "Untitled"),
                        str(item.get("title_english") or ""),
                        str(item.get("synopsis") or ""),
                        json.dumps(genres, ensure_ascii=False),
                        json.dumps(tags, ensure_ascii=False),
                        int(item["release_year"]) if item.get("release_year") else None,
                        float(item["score"]) if item.get("score") is not None else None,
                        int(item.get("popularity") or 0),
                        1 if item.get("is_adult") else 0,
                        str(item.get("image_url") or ""),
                        str(item.get("document_text") or ""),
                        str(item.get("content_hash") or ""),
                        len(vec),
                        blob,
                        now,
                    ),
                )
                self._conn.execute("DELETE FROM local_works_fts WHERE work_id = ?", (wid,))
                self._conn.execute(
                    "INSERT INTO local_works_fts(work_id, title, title_english, genres_text, tags_text, synopsis) VALUES (?, ?, ?, ?, ?, ?)",
                    (
                        wid,
                        str(item.get("title") or ""),
                        str(item.get("title_english") or ""),
                        " ".join(str(g) for g in genres),
                        " ".join(str(t) for t in tags),
                        str(item.get("synopsis") or ""),
                    ),
                )
                count += 1
            self._conn.commit()
        return count

    def upsert_scenes(self, scenes: Sequence[Dict[str, Any]], vectors: Sequence[Sequence[float]]) -> int:
        now = time.time()
        count = 0
        with self._lock:
            for sc, vec in zip(scenes, vectors):
                sid = str(sc["scene_id"])
                blob = _pack_vec(vec)
                self._conn.execute(
                    """
                    INSERT OR REPLACE INTO local_scenes (
                        scene_id, work_id, anilist_id, title, episode_number, scene_number,
                        timestamp_range, summary, vec_dim, vec_blob, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        sid,
                        str(sc.get("work_id") or ""),
                        int(sc["anilist_id"]) if sc.get("anilist_id") else None,
                        str(sc.get("title") or "Unknown"),
                        int(sc["episode_number"]) if sc.get("episode_number") is not None else None,
                        int(sc["scene_number"]) if sc.get("scene_number") is not None else None,
                        str(sc.get("timestamp_range") or ""),
                        str(sc.get("summary") or ""),
                        len(vec),
                        blob,
                        now,
                    ),
                )
                self._conn.execute("DELETE FROM local_scenes_fts WHERE scene_id = ?", (sid,))
                self._conn.execute(
                    "INSERT INTO local_scenes_fts(scene_id, title, summary) VALUES (?, ?, ?)",
                    (sid, str(sc.get("title") or ""), str(sc.get("summary") or "")),
                )
                count += 1
            self._conn.commit()
        return count

    def get_all_works(self, *, with_vectors: bool = False) -> List[Tuple[Dict[str, Any], Optional[List[float]]]]:
        cols = (
            "work_id, anilist_id, mal_id, type, format, title, title_english, synopsis, "
            "genres_json, tags_json, release_year, score, popularity, is_adult, image_url, document_text, vec_dim"
        )
        if with_vectors:
            cols += ", vec_blob"
        with self._lock:
            rows = self._conn.execute(f"SELECT {cols} FROM local_works").fetchall()
        out: List[Tuple[Dict[str, Any], Optional[List[float]]]] = []
        for r in rows:
            blob = r["vec_blob"] if with_vectors else None
            d = _work_row_to_dict(r)
            d.pop("vec_blob", None)
            vec = _unpack_vec(blob) if blob else None
            out.append((d, vec))
        return out

    def keyword_search_works(self, query: str, limit: int = 80) -> List[Tuple[str, float]]:
        fts_q = _safe_fts_query(query)
        if not fts_q:
            return []
        with self._lock:
            rows = self._conn.execute(
                "SELECT work_id, bm25(local_works_fts) AS rank FROM local_works_fts WHERE local_works_fts MATCH ? ORDER BY rank LIMIT ?",
                (fts_q, int(limit)),
            ).fetchall()
        # FTS5 bm25() is lower-is-better (often negative); invert nicely
        return [(str(r["work_id"]), -float(r["rank"])) for r in rows]

    def resolve_works_by_tokens(self, raw_ids: Sequence[str]) -> List[Tuple[Dict[str, Any], Optional[List[float]]]]:
        want = {str(x).strip().lower() for x in raw_ids if str(x).strip()}
        if not want:
            return []
        out: List[Tuple[Dict[str, Any], Optional[List[float]]]] = []
        for work, vec in self.get_all_works(with_vectors=True):
            if _normalize_id_tokens(work) & want:
                out.append((work, vec))
        return out

    def search_scenes(
        self,
        query_vec: Sequence[float],
        query_text: str,
        *,
        work_id: Optional[str] = None,
        episode_number: Optional[int] = None,
        limit: int = 10,
    ) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT scene_id, work_id, anilist_id, title, episode_number, scene_number, timestamp_range, summary, vec_dim, vec_blob FROM local_scenes"
            ).fetchall()
            kw_scores: Dict[str, float] = {}
            fts_q = _safe_fts_query(query_text)
            if fts_q:
                for kr in self._conn.execute(
                    "SELECT scene_id, bm25(local_scenes_fts) AS rank FROM local_scenes_fts WHERE local_scenes_fts MATCH ? LIMIT 200",
                    (fts_q,),
                ).fetchall():
                    kw_scores[str(kr["scene_id"])] = -float(kr["rank"])

        want_wid = str(work_id or "").strip().lower()
        scored: List[Tuple[float, Dict[str, Any]]] = []
        for r in rows:
            d = dict(r)
            blob = d.pop("vec_blob", None)
            if want_wid:
                toks = {str(d.get("work_id") or "").lower()}
                if d.get("anilist_id"):
                    toks.add(f"anilist:{int(d['anilist_id'])}")
                    toks.add(str(int(d["anilist_id"])))
                if want_wid not in toks:
                    continue
            if episode_number is not None and int(d.get("episode_number") or -1) != int(episode_number):
                continue
            vsim = _cosine_dot(query_vec, _unpack_vec(blob)) if blob and len(blob) // 4 == len(query_vec) else 0.0
            kw = kw_scores.get(str(d["scene_id"]), 0.0)
            comb = vsim + (0.08 * min(kw, 5.0) if kw > 0 else 0.0)
            d["score"] = round(comb, 4)
            scored.append((comb, d))
        scored.sort(key=lambda x: x[0], reverse=True)
        return [d for _, d in scored[:limit]]

    def stats(self) -> Dict[str, Any]:
        with self._lock:
            wc = self._conn.execute("SELECT count(*) FROM local_works").fetchone()[0]
            sc = self._conn.execute("SELECT count(*) FROM local_scenes").fetchone()[0]
            by_type = {
                str(r[0]): int(r[1])
                for r in self._conn.execute("SELECT type, count(*) FROM local_works GROUP BY type").fetchall()
            }
            dims = [
                int(r[0])
                for r in self._conn.execute("SELECT DISTINCT vec_dim FROM local_works WHERE vec_dim > 0").fetchall()
            ]
        size_mb = round(self.path.stat().st_size / 1_048_576, 2) if self.path.exists() else 0.0
        return {
            "vector_backend": "sqlite",
            "db_path": str(self.path),
            "db_size_mb": size_mb,
            "works_count": int(wc),
            "scenes_count": int(sc),
            "by_type": by_type,
            "vector_dims": dims,
            **({"fallback_reason": self._fallback_reason} if getattr(self, "_fallback_reason", "") else {}),
        }

    def clear(self) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM local_works")
            self._conn.execute("DELETE FROM local_works_fts")
            self._conn.execute("DELETE FROM local_scenes")
            self._conn.execute("DELETE FROM local_scenes_fts")
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()


class QdrantVectorStore:
    """Optional Qdrant-backed store (connects to local Qdrant URL or embedded disk path).

    Uses SQLite metadata table alongside Qdrant for fast FTS5 hybrid keyword search
    and exact ID/hash lookups.
    """

    backend_name = "qdrant"

    def __init__(self, cfg: LocalEngineConfig) -> None:
        try:
            from qdrant_client import QdrantClient
            from qdrant_client.models import Distance, VectorParams
        except ImportError as exc:
            raise ImportError(
                "Qdrant backend requires qdrant-client. Install with: pip install qdrant-client"
            ) from exc

        self.cfg = cfg
        self._meta = SQLiteVectorStore(cfg)
        self._Distance = Distance
        self._VectorParams = VectorParams
        self._collection = cfg.qdrant_collection or "aar_local_works"
        if cfg.qdrant_url:
            self._client = QdrantClient(url=cfg.qdrant_url, api_key=cfg.qdrant_api_key or None, timeout=20.0)
        else:
            self._client = QdrantClient(path=str(cfg.qdrant_local_path()))
        self._ensure_collection(cfg.embed_dim)

    def _point_id(self, work_id: str) -> int:
        digest = hashlib.blake2b(work_id.encode("utf-8"), digest_size=8).digest()
        return int.from_bytes(digest, "little") & ((1 << 63) - 1)

    def _ensure_collection(self, dim: int) -> None:
        existing = {c.name for c in self._client.get_collections().collections}
        if self._collection in existing:
            try:
                info = self._client.get_collection(self._collection)
                cfg_vec = getattr(getattr(info, "config", None), "params", None)
                vecs = getattr(cfg_vec, "vectors", None)
                cur_size = getattr(vecs, "size", None)
                if cur_size is not None and int(cur_size) != int(dim):
                    raise ValueError(
                        f"Qdrant collection '{self._collection}' has dim={cur_size}, "
                        f"but current model outputs dim={dim}. Click 'Clear Index' to rebuild with the new dimension."
                    )
            except ValueError:
                raise
            except Exception:
                pass
            return
        self._client.create_collection(
            collection_name=self._collection,
            vectors_config=self._VectorParams(size=dim, distance=self._Distance.COSINE),
        )

    def get_existing_hashes(self, work_ids: Sequence[str]) -> Dict[str, Tuple[str, int]]:
        return self._meta.get_existing_hashes(work_ids)

    def upsert_works(self, items: Sequence[Dict[str, Any]], vectors: Sequence[Sequence[float]]) -> int:
        from qdrant_client.models import PointStruct

        if not items:
            return 0
        self._ensure_collection(len(vectors[0]))
        pts = [
            PointStruct(
                id=self._point_id(str(item["work_id"])),
                vector=[float(x) for x in vec],
                payload={
                    "work_id": str(item["work_id"]),
                    "anilist_id": int(item["anilist_id"]) if item.get("anilist_id") else None,
                    "type": str(item.get("type") or "anime").lower(),
                    "is_adult": bool(item.get("is_adult", False)),
                },
            )
            for item, vec in zip(items, vectors)
        ]
        self._client.upsert(collection_name=self._collection, points=pts)
        return self._meta.upsert_works(items, vectors)

    def upsert_scenes(self, scenes: Sequence[Dict[str, Any]], vectors: Sequence[Sequence[float]]) -> int:
        return self._meta.upsert_scenes(scenes, vectors)

    def get_all_works(self, *, with_vectors: bool = False) -> List[Tuple[Dict[str, Any], Optional[List[float]]]]:
        return self._meta.get_all_works(with_vectors=with_vectors)

    def keyword_search_works(self, query: str, limit: int = 80) -> List[Tuple[str, float]]:
        return self._meta.keyword_search_works(query, limit=limit)

    def resolve_works_by_tokens(self, raw_ids: Sequence[str]) -> List[Tuple[Dict[str, Any], Optional[List[float]]]]:
        return self._meta.resolve_works_by_tokens(raw_ids)

    def search_scenes(
        self,
        query_vec: Sequence[float],
        query_text: str,
        *,
        work_id: Optional[str] = None,
        episode_number: Optional[int] = None,
        limit: int = 10,
    ) -> List[Dict[str, Any]]:
        return self._meta.search_scenes(query_vec, query_text, work_id=work_id, episode_number=episode_number, limit=limit)

    def query_dense(self, query_vec: Sequence[float], limit: int = 120) -> List[Tuple[str, float]]:
        hits = self._client.query_points(
            collection_name=self._collection,
            query=[float(x) for x in query_vec],
            limit=int(limit),
            with_payload=["work_id"],
        ).points
        return [(str((p.payload or {}).get("work_id") or ""), float(p.score)) for p in hits]

    def stats(self) -> Dict[str, Any]:
        st = self._meta.stats()
        st["vector_backend"] = "qdrant"
        st["qdrant_collection"] = self._collection
        st["qdrant_mode"] = "server" if self.cfg.qdrant_url else "embedded_disk"
        return st

    def clear(self) -> None:
        self._meta.clear()
        try:
            self._client.delete_collection(collection_name=self._collection)
        except Exception:
            pass
        self._ensure_collection(self.cfg.embed_dim)

    def close(self) -> None:
        self._meta.close()
        try:
            self._client.close()
        except Exception:
            pass


def create_vector_store(cfg: LocalEngineConfig) -> SQLiteVectorStore | QdrantVectorStore:
    if cfg.vector_backend == "qdrant":
        try:
            return QdrantVectorStore(cfg)
        except Exception as exc:
            # Smart fallback: never crash if qdrant-client isn't installed or Qdrant URL is offline
            fb = SQLiteVectorStore(cfg)
            fb._fallback_reason = f"Qdrant unavailable ({exc}); auto-switched to lightweight SQLite+FTS5."
            return fb
    return SQLiteVectorStore(cfg)
